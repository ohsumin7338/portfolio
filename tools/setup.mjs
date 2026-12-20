// DB에 표를 만들고, 비공개 내용을 넣고, 패스키를 등록할 일회용 링크를 만든다.
//   npm run setup                      처음 준비(계정마다 등록 링크 하나)
//   npm run setup -- --recover sumin-a 패스키를 모두 잃은 계정의 등록 링크를 새로 발급
// DB 주소는 실행할 때 물어보고, 화면이나 파일에 남기지 않는다.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { pgDb } from '../server/db.js';
import { sha256, token } from '../server/http.js';

const ENROLL_MINUTES = 60;
const SITE = 'https://portfolio-t08.vercel.app';
const rows = async (db, text, params) => (await db.query(text, params)).rows;

export async function migrate(db) {
  await db.exec(readFileSync(new URL('../server/schema.sql', import.meta.url), 'utf8'));
}

/** 계정을 만들고 비공개 자료를 파일 내용으로 바꾼다. 패스키와 세션은 건드리지 않는다. */
export async function seed(db, accounts) {
  for (const a of accounts) {
    const [{ id }] = await rows(db,
      'insert into accounts (slug, name) values ($1, $2) on conflict (slug) do update set name = excluded.name returning id', [a.slug, a.name]);
    await db.tx(async c => {
      await c.query('delete from notes where account_id = $1', [id]);
      for (const [i, n] of a.notes.entries()) {
        await c.query('insert into notes (account_id, position, category, title, body) values ($1, $2, $3, $4, $5)', [id, i, n.category, n.title, n.body]);
      }
    });
  }
}

/** 일회용 등록 링크. 새로 만들면 같은 계정의 쓰지 않은 예전 링크는 사라진다. */
export async function enrollLink(db, slug, origin) {
  const [account] = await rows(db, 'select id from accounts where slug = $1', [slug]);
  if (!account) throw new Error(`계정을 찾을 수 없습니다: ${slug}`);
  const value = token();
  await db.query('delete from enrollments where account_id = $1 and used_at is null', [account.id]);
  await db.query('insert into enrollments (token_hash, account_id, expires_at) values ($1, $2, now() + make_interval(mins => $3))',
    [sha256(value), account.id, ENROLL_MINUTES]);
  return `${origin}/#enroll=${value}`;
}

/**
 * DB 주소를 보이지 않게 입력받는다. Neon 화면에서 복사한 여러 줄(DATABASE_URL=… 등)을 통째로 붙여 넣어도
 * 첫 주소만 골라 쓰고, 남은 줄이 터미널로 새지 않도록 입력이 잠잠해질 때까지 모두 받아 버린다.
 */
export function askDbUrl(question) {
  if (!process.stdin.isTTY) throw new Error('터미널에서 직접 실행해 주세요.');
  return new Promise((resolve, reject) => {
    process.stdout.write(question);
    process.stdin.setRawMode(true).setEncoding('utf8').resume();
    let value = '', timer;
    const finish = (done, result) => { clearTimeout(timer); process.stdin.off('data', onData).setRawMode(false).pause(); process.stdout.write('\n'); done(result); };
    const onData = chunk => {
      if (chunk.includes('\u0003')) return finish(reject, new Error('취소했습니다.'));
      for (const ch of chunk) value = ch === '\b' || ch === '\u007f' ? value.slice(0, -1) : value + ch;
      clearTimeout(timer);
      if (!/[\r\n]/.test(value)) return;
      timer = setTimeout(() => {
        const url = value.match(/postgres(?:ql)?:\/\/[^\s'"]+/)?.[0];
        if (url) return finish(resolve, url);
        value = '';
        process.stdout.write('\npostgres로 시작하는 주소를 찾지 못했습니다. 다시 붙여 넣고 Enter: ');
      }, 500);
    };
    process.stdin.on('data', onData);
  });
}

/** 운영 주소와 DB 주소를 받아 확인한다. */
export async function askTarget() {
  const { createInterface } = await import('node:readline/promises');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const origin = new URL((await rl.question(`사이트 주소 (그냥 Enter를 누르면 ${SITE}): `)).trim() || SITE).origin;
  rl.close();
  if (!origin.startsWith('https://')) throw new Error('https 주소를 넣어 주세요.');
  const url = await askDbUrl('Neon DB 주소를 붙여 넣고 Enter (화면에 보이지 않습니다): ');
  let host;
  try { host = new URL(url).hostname; } catch { throw new Error('DB 주소 형식이 아닙니다.'); }
  if (!host.endsWith('.neon.tech')) throw new Error('neon.tech 주소가 아닙니다.');
  return { origin, db: pgDb(url) };
}

async function main() {
  const at = process.argv.indexOf('--recover');
  const { origin, db } = await askTarget();
  try {
    await migrate(db);
    let slugs;
    if (at > 0) slugs = [process.argv[at + 1]];
    else {
      const accounts = JSON.parse(readFileSync('private-seed.json', 'utf8'));
      await seed(db, accounts);
      console.log(`계정 ${accounts.length}개와 비공개 자료를 넣었습니다.`);
      const empty = await rows(db, 'select slug from accounts a where slug = any($1) and not exists (select 1 from passkeys p where p.account_id = a.id) order by slug', [accounts.map(a => a.slug)]);
      slugs = empty.map(a => a.slug);
      if (!slugs.length) console.log('모든 계정에 패스키가 있어 등록 링크를 만들지 않았습니다.');
    }
    for (const s of slugs) console.log(`\n[${s}] 등록 링크, ${ENROLL_MINUTES}분 안에 한 번만 쓸 수 있습니다. 다른 사람에게 보내지 마세요.\n${await enrollLink(db, s, origin)}`);
  } finally { await db.close(); }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(e => { console.error('멈췄습니다:', e.message); process.exitCode = 1; });
