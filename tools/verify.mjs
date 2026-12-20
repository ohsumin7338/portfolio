// 실제 크롬과 크롬의 가상 인증기로 인증 흐름을 끝까지 돌리고, 요청과 응답을 docs/evidence 에 남긴다.
//   npm run verify              로컬: DATABASE_URL 의 빈 시험용 PostgreSQL 사용
//   npm run verify -- --prod    운영: 주소를 물어보고, 시험 계정 두 개를 만들었다가 끝나면 지운다
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { decodeAttestationObject, decodeCredentialPublicKey, parseAuthenticatorData } from '@simplewebauthn/server/helpers';
import { askTarget, enrollLink, migrate, seed } from './setup.mjs';

const prod = process.argv.includes('--prod');
let origin, db;
if (prod) ({ origin, db } = await askTarget());
else {
  if (!['127.0.0.1', 'localhost'].includes(new URL(process.env.DATABASE_URL).hostname)) throw new Error('로컬 검증에는 로컬 DB만 씁니다.');
  ({ ORIGIN: origin } = await import('../server/config.js'));
  db = (await import('../server/db.js')).pgDb(process.env.DATABASE_URL);
  await (await import('./server.mjs')).listen(Number(new URL(origin).port));
}
const name = prod ? 'prod' : 'local';
const shots = `docs/evidence/${name}`;
mkdirSync(shots, { recursive: true });

/* ---------- 기록 ---------- */
const out = [], results = [], secrets = new Set();
const mask = s => [...secrets].reduce((t, v) => t.replaceAll(v, '(가림)'), s);
const h = t => out.push(`\n## ${t}\n`);
const p = t => out.push(t + '\n');
const code = (v, lang = 'json') => out.push('```' + lang + '\n' + mask(typeof v === 'string' ? v : JSON.stringify(v, null, 2)) + '\n```\n');
function check(id, what, ok) {
  results.push({ id, what, ok: !!ok });
  console.log(ok ? '통과' : '실패', id, what);
}
const short = b => b.length > 3000 ? b.slice(0, 3000) + ' …(줄임)' : b;
function record(title, x) {
  out.push(`**${title}**\n`);
  code([`${x.method} ${x.path}`, x.cookie && `Cookie: ${x.cookie}`, x.body && short(x.body), '', `→ HTTP ${x.status}`, short(x.text)].filter(v => v !== undefined && v !== '' || v === '').join('\n'), 'http');
}

/* ---------- 요청 ---------- */
/** 화면을 거치지 않고 서버에 직접 보내는 요청 */
async function raw(method, path, { cookie, body, from = origin } = {}) {
  const r = await fetch(origin + path, {
    method,
    headers: { ...(cookie && { cookie }), ...(from && method !== 'GET' && { origin: from }), ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  const set = Object.fromEntries(r.headers.getSetCookie().map(c => c.split(';')[0].split(/=(.*)/s)).filter(([, v]) => v));
  Object.values(set).forEach(v => secrets.add(v));
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { /* HTML */ }
  return { method, path, cookie, body: body && JSON.stringify(body), status: r.status, text, json, set };
}
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const countKeys = async slug => (await one('select count(*)::int n from passkeys p join accounts a on a.id = p.account_id where a.slug = $1', [slug])).n;
const countNotes = async slug => (await one('select count(*)::int n from notes n join accounts a on a.id = n.account_id where a.slug = $1', [slug])).n;

/* ---------- 브라우저와 가상 인증기 ---------- */
const browser = await chromium.launch({ channel: 'chrome' });
async function person() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', locale: 'ko-KR' });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const seen = [], errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => /Content Security Policy/.test(m.text()) && errors.push(m.text()));
  page.on('response', async r => {
    const u = new URL(r.url());
    if (u.origin !== origin || !u.pathname.startsWith('/api/')) return;
    const item = { method: r.request().method(), path: u.pathname, body: r.request().postData() ?? undefined, status: r.status(), text: '' };
    seen.push(item);
    item.text = await r.text().catch(() => '');
  });
  let current;
  const me = {
    page, seen, errors, cdp,
    /** 인증기를 바꿔 든다. key 는 그 인증기에 들어 있는 패스키 목록을 기억한다 */
    async hold(key) {
      if (current) {
        current.creds = (await cdp.send('WebAuthn.getCredentials', { authenticatorId: current.aid })).credentials;
        await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId: current.aid });
      }
      const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
        options: { protocol: 'ctap2', transport: key.transport, hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
      });
      key.aid = authenticatorId;
      for (const credential of key.creds ?? []) await cdp.send('WebAuthn.addCredential', { authenticatorId, credential });
      current = key;
    },
    allow: ok => cdp.send('WebAuthn.setUserVerified', { authenticatorId: current.aid, isUserVerified: ok }),
    async cookie(n) {
      const c = (await ctx.cookies(origin)).find(x => x.name === `__Host-${n}`);
      if (c) secrets.add(c.value);
      return c && `${c.name}=${c.value}`;
    },
    last: async path => { await page.waitForTimeout(150); return seen.findLast(x => x.path === path); },
    say: () => page.locator('#private .say').textContent(),
    shot: (file, sel = '#private') => page.locator(sel).screenshot({ path: `${shots}/${file}.png` }),
    async enroll(link, keyName) {
      await page.goto('about:blank'); await page.goto(link);
      await page.fill('.first input', keyName); await page.click('.first button');
      await page.waitForFunction(() => document.querySelector('#private .say').textContent);
    },
    async login() {
      await page.click('#private .login');
      await page.waitForFunction(() => !document.querySelector('.v-open').hidden || document.querySelector('#private .say').textContent);
    },
    /** 주어진 옵션에 인증기로 서명만 받아 온다(서버에는 보내지 않음) */
    sign: optionsJSON => page.evaluate(o => SimpleWebAuthnBrowser.startAuthentication({ optionsJSON: o }), optionsJSON),
  };
  return me;
}
const newLogin = async () => { const r = await raw('POST', '/api/login/options', { body: {} }); return { options: r.json, flow: `__Host-flow=${r.set['__Host-flow']}` }; };

const data = JSON.parse(readFileSync('seed.example.json', 'utf8'));
const [A, B] = data.map(a => a.slug);
const started = new Date();
try {
  await migrate(db);
  await db.query('delete from accounts where slug = any($1)', [[A, B]]);
  await seed(db, data);
  const link = async slug => { const l = await enrollLink(db, slug, origin); secrets.add(l.split('=')[1]); return l; };
  const idOf = async slug => (await one('select n.id from notes n join accounts a on a.id = n.account_id where a.slug = $1 order by position', [slug])).id;
  const noteA = await idOf(A), noteB = await idOf(B);

  /* ---------- 1. 로그인 없이 ---------- */
  h('1. 로그인 없이 열기 (C15~C18)');
  const titles = data.flatMap(a => a.notes.flatMap(n => [n.title, n.body]));
  const pub = [];
  for (const f of ['/', '/private.js', '/private.css']) pub.push((await raw('GET', f)).text);
  check('C18', '로그인 없이 받은 HTML·JS·CSS에 비공개 내용 없음', pub[0].includes('id="private"') && !titles.some(t => pub.some(x => x.includes(t))));
  check('C35', '비밀번호 입력 칸 없음', !/type=["']?password/i.test(pub.join('')));
  let r = await raw('GET', '/api/notes'); record('거절: 쿠키 없이 목록 요청', r);
  check('C16·C17', '쿠키 없는 목록 요청 401', r.status === 401);
  r = await raw('GET', `/api/notes/${noteA}`); record('거절: 쿠키 없이 실제로 있는 자료 하나를 직접 요청', r);
  check('C16·C17', '쿠키 없는 자료 직접 요청 401', r.status === 401);
  check('-', '쿠키 없는 패스키 목록·삭제 401', (await raw('GET', '/api/passkeys')).status === 401 && (await raw('DELETE', '/api/passkeys/x')).status === 401);

  const a = await person(), b = await person();
  await a.page.goto(origin);
  check('C10', '첫 화면은 소개 페이지, API 요청 0건', await a.page.locator('h1').textContent() === 'Portfolio' && a.seen.length === 0);
  check('C13·C15', '경계가 보이고 비공개 구역은 잠김', await a.page.locator('.edge').isVisible() && await a.page.locator('.v-locked').isVisible() && !await a.page.locator('.v-open').isVisible());
  await a.shot('01-잠긴-비공개-영역');

  /* ---------- 2. 등록 ---------- */
  h('2. 패스키 등록 (C19~C25)');
  const linkA = await link(A), enroll = linkA.split('=')[1];
  const o1 = await raw('POST', '/api/register/options', { body: { enroll } }), o2 = await raw('POST', '/api/register/options', { body: { enroll } });
  p('등록 요청을 두 번 보내 받은 챌린지입니다. 서버는 이 값을 `challenges` 표에 보관했다가 검증할 때 꺼내 비교합니다.');
  code({ '첫 번째': o1.json.challenge, '두 번째': o2.json.challenge });
  check('C19', '등록 챌린지가 서버 DB에 보관됨', (await one('select count(*)::int n from challenges where challenge = any($1)', [[o1.json.challenge, o2.json.challenge]])).n === 2);
  check('C20', '등록 챌린지가 매번 다름', o1.json.challenge !== o2.json.challenge);

  const laptop = { transport: 'internal' }, usb = { transport: 'usb' }, other = { transport: 'internal' };
  await a.hold(laptop);
  await a.allow(false);
  const total = async () => ({ 패스키: (await one('select count(*)::int n from passkeys')).n, 챌린지: (await one('select count(*)::int n from challenges')).n });
  const before = await total();
  await a.enroll(linkA, '취소할 패스키');
  const after = await total();
  p(`등록을 중간에 멈췄을 때: 화면 안내 “${await a.say()}”`);
  code({ '멈추기 전 서버': before, '멈춘 뒤 서버': after });
  check('C25', '등록을 멈추면 안내가 나오고 서버에 아무것도 남지 않음', /아무것도 저장되지 않았/.test(await a.say()) && JSON.stringify(before) === JSON.stringify(after));
  await a.shot('02-등록-취소-안내');

  await a.allow(true);
  await a.enroll(linkA, '노트북');
  let reg = await a.last('/api/register/verify');
  record('등록 요청 본문과 응답', { ...reg, body: JSON.stringify(JSON.parse(reg.body), null, 2).slice(0, 4000) });
  const sent = JSON.parse(reg.body);
  const att = decodeAttestationObject(new Uint8Array(Buffer.from(sent.response.response.attestationObject, 'base64url')));
  const cose = decodeCredentialPublicKey(parseAuthenticatorData(att.get('authData')).credentialPublicKey);
  const NAMES = { 1: 'kty(키 종류)', 3: 'alg(알고리즘)', '-1': 'crv(곡선)', '-2': 'x(공개 좌표)', '-3': 'y(공개 좌표)', '-4': 'd(개인키)' };
  const decoded = Object.fromEntries([...cose].map(([k, v]) => [NAMES[k] ?? k, v instanceof Uint8Array ? Buffer.from(v).toString('base64url') : v]));
  p('위 본문의 `attestationObject`를 풀면 나오는 키입니다. 공개 좌표 x, y만 있고 개인키 자리(`d`, 번호 -4)는 없습니다.');
  code(decoded);
  const mine = (await a.cdp.send('WebAuthn.getCredentials', { authenticatorId: laptop.aid })).credentials[0].privateKey;
  const priv = Buffer.from(mine, 'base64');
  check('C23', '등록 본문에 개인키 없음(가상 인증기에서 꺼낸 개인키와 대조)', reg.status === 200 && !cose.has(-4)
    && !Buffer.from(att.get('authData')).includes(priv.subarray(36, 68)) && !a.seen.some(x => x.body?.includes(priv.toString('base64url').slice(0, 60))));
  const row = await one('select p.* from passkeys p join accounts a on a.id = p.account_id where a.slug = $1', [A]);
  p('서버의 `passkeys` 표에 저장된 행입니다. `public_key`는 **공개키이며 비밀번호가 아닙니다**. 서명을 확인하는 데만 쓰이고, 이 값으로 로그인하거나 개인키를 알아낼 수 없습니다.');
  code({ ...row, account_id: '(계정 A)', public_key: row.public_key.toString('hex') });
  check('C21·C22', '저장된 값이 등록 때 받은 공개키와 같음', decodeCredentialPublicKey(new Uint8Array(row.public_key)).get(-2).every((v, i) => v === cose.get(-2)[i]));
  check('C24', '패스키에 이름이 붙음', row.name === '노트북');
  r = await raw('POST', '/api/register/options', { body: { enroll } }); record('거절: 이미 쓴 등록 링크', r);
  check('-', '등록 링크는 한 번만 쓸 수 있음', r.status === 403);

  await b.hold(other);
  await b.enroll(await link(B), 'B의 노트북');
  check('C36', '두 계정에 각각 패스키, 서로 다른 내용', await countKeys(A) === 1 && await countKeys(B) === 1);

  /* ---------- 3. 로그인 ---------- */
  h('3. 로그인과 챌린지 (C27~C34)');
  await a.login(); await b.login();
  await a.shot('03-들어온-화면');
  check('C14', '들어오면 항목 세 개 이상이 보임', await a.page.locator('.memo li').count() >= 3);
  const l1 = await newLogin(), l2 = await newLogin();
  p('로그인 요청을 두 번 보내 받은 챌린지입니다.');
  code({ '첫 번째': l1.options.challenge, '두 번째': l2.options.challenge });
  check('C27·C28', '로그인 챌린지가 매번 다름', l1.options.challenge !== l2.options.challenge);

  const good = { cookie: l1.flow, body: { response: await a.sign(l1.options) } };
  r = await raw('POST', '/api/login/verify', good); record('성공: 올바른 서명', r);
  check('C29·C30', '올바른 서명은 200', r.status === 200 && r.set['__Host-session']);
  const forged = structuredClone(await a.sign(l2.options));
  const sig = Buffer.from(forged.response.signature, 'base64url'); sig[sig.length - 1] ^= 1;
  forged.response.signature = sig.toString('base64url');
  let bad = await raw('POST', '/api/login/verify', { cookie: l2.flow, body: { response: forged } }); record('거절: 서명의 마지막 한 비트만 바꿈', bad);
  check('C29·C30', '틀린 서명은 401이고 세션 쿠키 없음', bad.status === 401 && bad.json.error.code === 'SIGNATURE_REJECTED' && !bad.set['__Host-session']);
  bad = await raw('POST', '/api/login/verify', good); record('거절: 위에서 성공한 요청을 그대로 다시 보냄(사용한 챌린지)', bad);
  check('C31', '사용한 챌린지 재사용 401', bad.status === 401 && bad.json.error.code === 'CHALLENGE_USED');
  const l3 = await newLogin();
  bad = await raw('POST', '/api/login/verify', { cookie: l3.flow, body: good.body }); record('거절: 새 챌린지를 받고 예전 서명을 끼워 보냄', bad);
  check('C31', '예전 서명을 새 챌린지에 붙여도 401', bad.status === 401);
  const l4 = await newLogin(), resp4 = await a.sign(l4.options);
  await db.query(`update challenges set expires_at = now() - interval '1 second' where challenge = $1`, [l4.options.challenge]);
  check('-', '시간이 지난 챌린지 401', (await raw('POST', '/api/login/verify', { cookie: l4.flow, body: { response: resp4 } })).json.error.code === 'CHALLENGE_EXPIRED');
  const l5 = await newLogin(), same = { cookie: l5.flow, body: { response: await a.sign(l5.options) } };
  const race = await Promise.all([1, 2, 3, 4].map(() => raw('POST', '/api/login/verify', same)));
  check('-', '같은 로그인 요청 네 개를 동시에 보내면 하나만 성공', race.filter(x => x.status === 200).length === 1);
  check('-', '다른 사이트에서 온 로그인 요청 403', (await raw('POST', '/api/login/options', { body: {}, from: 'https://evil.example' })).status === 403);

  p('로그인 상태는 서버 세션으로 기억합니다. 쿠키에는 무작위 값만 있고 서버에는 그 값의 SHA-256 해시만 있습니다. 쿠키 값은 모두 가렸습니다.');
  const session = `__Host-session=${r.set['__Host-session']}`;
  const ok = await raw('GET', '/api/notes', { cookie: session }); record('성공: 로그아웃하기 전', ok);
  record('로그아웃', await raw('POST', '/api/logout', { cookie: session, body: {} }));
  bad = await raw('GET', '/api/notes', { cookie: session }); record('거절: 로그아웃한 뒤 같은 쿠키 값으로 다시 요청', bad);
  check('C33', '로그아웃한 쿠키 값은 200에서 401로', ok.status === 200 && bad.status === 401);

  /* ---------- 4. 다른 계정 ---------- */
  h('4. 다른 계정의 패스키로 열기 (C36~C41)');
  const sa = await a.cookie('session'), sb = await b.cookie('session');
  for (const [me, cookie, own, yours, slug] of [['A', sa, noteA, noteB, B], ['B', sb, noteB, noteA, A]]) {
    const you = me === 'A' ? 'B' : 'A', n0 = await countNotes(slug);
    const fine = await raw('GET', `/api/notes/${own}`, { cookie }); record(`성공: ${me}의 패스키로 ${me}의 자료`, fine);
    const no = await raw('GET', `/api/notes/${yours}`, { cookie }); record(`거절: ${me}의 패스키로 ${you}의 자료`, no);
    const n1 = await countNotes(slug);
    p(`${you}의 자료 건수: 거절 전 ${n0}건, 거절 뒤 ${n1}건`);
    check(me === 'A' ? 'C37' : 'C38', `${me} → ${you} 자료 403, ${me} 자신의 자료 200`, fine.status === 200 && no.status === 403);
    check('C39', `${you} 자료 건수 그대로(${n0}건)`, n0 === n1 && n0 > 0);
  }
  r = await raw('GET', `/api/notes?account=${B}&slug=${B}`, { cookie: sa }); record('주소에 B를 적어 보낸 A의 요청: A의 자료만 돌아옴', r);
  check('C40', '주소에 다른 계정을 적어도 내 자료만', r.status === 200 && r.json.account === data[0].name && r.json.notes.every(n => data[0].notes.some(x => x.title === n.title)));
  const keyB = (await one('select p.id from passkeys p join accounts a on a.id = p.account_id where a.slug = $1', [B])).id;
  r = await raw('DELETE', `/api/passkeys/${keyB}`, { cookie: sa }); record('거절: A가 B의 패스키를 지우려 함', r);
  check('-', '남의 패스키는 지울 수 없음', r.status === 403 && await countKeys(B) === 1);

  /* ---------- 5. 분실 대비 ---------- */
  h('5. 패스키 두 개와 삭제 (C42~C46)');
  await a.page.fill('.add input', '같은 곳에 하나 더'); await a.page.click('.add button');
  await a.page.waitForFunction(() => document.querySelector('#private .say').textContent);
  check('-', '같은 저장소에 두 번째 등록은 안내와 함께 거절', /이미 있습니다/.test(await a.say()) && await countKeys(A) === 1);
  await a.hold(usb);
  await a.page.fill('.add input', '보안 키'); await a.page.click('.add button');
  await a.page.waitForFunction(() => document.querySelectorAll('.keys li').length === 2);
  await a.shot('04-패스키-두-개', '.keys-box');
  const list = await a.last('/api/passkeys'); record('패스키 두 개가 보이는 목록', list);
  check('C42·C43', '한 계정에 두 개, 이름과 날짜가 보임', await countKeys(A) === 2 && /등록한 날짜 \d{4}년/.test(await a.page.locator('.keys').textContent()));

  const del = a.page.locator('.keys li', { hasText: '노트북' }).locator('button');
  await del.click(); await del.click();
  await a.page.waitForFunction(() => !document.querySelector('.v-locked').hidden);
  record('‘노트북’ 패스키 삭제', a.seen.findLast(x => x.method === 'DELETE'));
  check('-', '지운 패스키로 열었던 세션도 함께 끝남', (await raw('GET', '/api/notes', { cookie: sa })).status === 401);
  await a.hold(laptop); await a.login();
  r = await a.last('/api/login/verify'); record('거절: 지운 ‘노트북’ 패스키로 로그인', r);
  check('C45', '지운 패스키로는 401', r.status === 401 && JSON.parse(r.text).error.code === 'PASSKEY_UNKNOWN');
  await a.shot('05-지운-패스키-거절');
  await a.hold(usb); await a.login();
  r = await a.last('/api/login/verify'); record('성공: 남은 ‘보안 키’ 패스키로 로그인', r);
  check('C44', '남은 패스키로 200', r.status === 200 && await a.page.locator('.v-open').isVisible());
  await a.shot('06-남은-패스키로-들어옴');

  const lastKey = (await one('select p.id from passkeys p join accounts a on a.id = p.account_id where a.slug = $1', [A])).id;
  r = await raw('DELETE', `/api/passkeys/${lastKey}`, { cookie: await a.cookie('session') }); record('거절: 마지막 패스키 삭제', r);
  check('C46', '마지막 패스키는 지울 수 없고 화면에 안내', r.status === 409 && await a.page.locator('.one-left').isVisible() && await a.page.locator('.keys button').isDisabled());
  await db.query(`insert into passkeys (id, account_id, name, public_key, counter, transports, aaguid, backed_up) select 'race', account_id, 'race', public_key, 0, transports, aaguid, false from passkeys where id = $1`, [keyB]);
  await Promise.all([keyB, 'race'].map(k => raw('DELETE', `/api/passkeys/${k}`, { cookie: sb })));
  check('-', '두 개를 동시에 지워도 하나는 남음', await countKeys(B) === 1);

  /* 모두 잃은 경우: 주인이 새 링크를 발급해 복구 */
  const lostLink = await link(A);
  await a.hold({ transport: 'internal' });
  await a.page.evaluate(() => document.querySelector('.logout').click());
  await a.page.waitForFunction(() => !document.querySelector('.v-locked').hidden);
  await a.enroll(lostLink, '새 휴대폰'); await a.login();
  check('C46', '모두 잃으면 새 등록 링크로 복구', await a.page.locator('.v-open').isVisible() && await countKeys(A) === 2);
  check('-', '화면 오류와 보안 정책 위반 없음', [...a.errors, ...b.errors].length === 0);
  if (a.errors.length) console.log(a.errors);

  if (!prod) {
    const was = execFileSync('git', ['show', 'origin/main:index.html'], { encoding: 'utf8', maxBuffer: 1e8 }).split('\n');
    const now = readFileSync('public/index.html', 'utf8').split('\n');
    let i = 0; for (const line of now) if (line === was[i] || (was[i]?.includes('id="nav"') && line.replace('<a href="#private"><span data-ko="비공개">Private</span></a>', '') === was[i])) i++;
    check('C11', `1번 페이지 ${was.length}줄이 순서대로 모두 남음(메뉴 한 칸과 새 구역만 추가)`, i === was.length);
  }
} catch (e) {
  check('-', `중단: ${mask(String(e.stack))}`, false);
} finally {
  await db.query('delete from accounts where slug = any($1)', [[A, B]]).catch(() => {});
  await browser.close(); await db.close();
}

const pass = results.filter(x => x.ok).length;
const head = `# 검증 기록 (${prod ? '운영 주소 ' + origin : '로컬 ' + origin})

${started.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}에 \`npm run verify${prod ? ' -- --prod' : ''}\`가 자동으로 쓴 파일입니다. ${results.length}개 중 **${pass}개 통과**.

- 실제 크롬과 크롬의 **가상 인증기**로 실행했습니다. 사람이 쓰는 구글 비밀번호 관리자나 Windows Hello로 한 기록이 아닙니다.
- 시험 계정 두 개와 그 안의 내용은 모두 지어낸 것이고(\`seed.example.json\`), 검사가 끝나면 지웁니다.
- 쿠키 값과 등록 링크 값은 \`(가림)\`으로 바꿨습니다. 챌린지와 서명은 이미 쓴 일회용 값이라 그대로 두었습니다.

| 기준 | 확인한 것 | 결과 |
|---|---|---|
${results.map(x => `| ${x.id} | ${x.what.replaceAll('|', '\\|').replaceAll('\n', ' ')} | ${x.ok ? '통과' : '**실패**'} |`).join('\n')}
`;
writeFileSync(`docs/evidence/${name}.md`, mask(head + out.join('\n')));
console.log(`\n${results.length}개 중 ${pass}개 통과 → docs/evidence/${name}.md`);
process.exit(pass === results.length ? 0 : 1);
