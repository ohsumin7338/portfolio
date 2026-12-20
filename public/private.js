/* 비공개 영역의 화면. 비공개 내용은 이 파일에도 페이지에도 없고, 로그인한 뒤 서버에서 받아 그린다 */
(() => {
  const { startRegistration, startAuthentication, browserSupportsWebAuthn } = SimpleWebAuthnBrowser;
  const $ = s => document.querySelector('#private ' + s);
  const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text ?? '', className: cls ?? '' });
  const say = (text = '', bad = false) => { const s = $('.say'); s.textContent = text; s.classList.toggle('bad', bad); };
  // 들어온 적이 있을 때만 서버에 물어본다. 값은 1 하나이고 로그인 정보가 아니다.
  const been = { get: () => localStorage.getItem('been-in'), on: () => localStorage.setItem('been-in', '1'), off: () => localStorage.removeItem('been-in') };

  async function api(method, path, body) {
    let r;
    try {
      r = await fetch('/api' + path, { method, headers: body && { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
    } catch { throw Object.assign(new Error('서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.'), { api: true }); }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error?.message ?? '잠시 뒤 다시 시도해 주세요.'), { api: true, code: data.error?.code });
    return data;
  }

  /* 화면 전환: locked(잠김), enroll(등록 링크로 온 경우), open(들어온 상태) */
  function view(name) {
    for (const v of ['locked', 'enroll', 'open']) $('.v-' + v).hidden = v !== name;
    if (name !== 'open') { $('.memo').replaceChildren(); $('.keys').replaceChildren(); $('.who').textContent = ''; }
  }
  function lock(text, bad) { been.off(); view('locked'); say(text, bad); }

  /** 버튼 하나의 작업을 실행한다. 도는 동안 버튼을 막고, 오류를 안내문으로 바꾼다 */
  async function run(btn, job) {
    btn.disabled = true; say();
    try { await job(); } catch (e) {
      if (e.code === 'UNAUTHENTICATED') lock('로그인 시간이 끝났습니다. 패스키로 다시 들어와 주세요.', true);
      else say(e.api ? e.message : '문제가 생겼습니다. 다시 시도해 주세요.', true);
    } finally { btn.disabled = false; }
  }

  const day = d => new Date(d).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });

  async function load() {
    const [mine, { passkeys }] = await Promise.all([api('GET', '/notes'), api('GET', '/passkeys')]);
    $('.who').textContent = mine.account;
    $('.memo').replaceChildren(...mine.notes.map(n => {
      const li = el('li'); li.append(el('small', n.category), el('h4', n.title), el('p', n.body)); return li;
    }));
    $('.keys').replaceChildren(...passkeys.map(p => keyRow(p, passkeys.length)));
    $('.one-left').hidden = passkeys.length > 1;
    been.on(); view('open');
  }

  function keyRow(p, total) {
    const li = el('li'), info = el('div'), btn = el('button', '삭제', 'p-btn line');
    info.append(el('b', p.name + (p.current ? ' (지금 쓰는 중)' : '')),
      el('span', `등록한 날짜 ${day(p.createdAt)}, 저장한 곳 ${p.store}`));
    btn.type = 'button';
    btn.setAttribute('aria-label', `${p.name} 삭제`);
    btn.disabled = total === 1;
    btn.onclick = () => {
      if (!btn.dataset.sure) { btn.dataset.sure = 1; btn.textContent = p.current ? '삭제하고 로그아웃' : '정말 삭제'; btn.removeAttribute('aria-label'); return; }
      run(btn, async () => {
        const r = await api('DELETE', '/passkeys/' + p.id);
        const tail = ' 기기나 비밀번호 관리자에 남은 항목은 거기서 따로 지워 주세요.';
        if (r.loggedOut) lock(`패스키 ‘${p.name}’ 삭제를 마쳤습니다. 남은 패스키로 들어와 주세요.${tail}`);
        else { await load(); say(`패스키 ‘${p.name}’ 삭제를 마쳤습니다. 이제 이 패스키로는 들어올 수 없습니다.${tail}`); }
      });
    };
    li.append(info, btn);
    return li;
  }

  /** 인증기 창을 띄우고 등록한다. enroll 이 없으면 로그인한 계정에 추가한다. 성공하면 true */
  async function register(name, enroll) {
    const optionsJSON = await api('POST', '/register/options', { enroll });
    let response;
    try { response = await startRegistration({ optionsJSON }); } catch (e) {
      await api('POST', '/register/cancel', {}).catch(() => {});
      if ((e.cause?.name ?? e.name) === 'InvalidStateError') say('이 저장소에는 이 계정의 패스키가 이미 있습니다. 휴대폰이나 보안 키처럼 다른 곳을 골라 주세요.', true);
      else say('등록을 마치지 않았습니다. 서버에는 아무것도 저장되지 않았으니 다시 시도할 수 있습니다.', true);
      return false;
    }
    await api('POST', '/register/verify', { name, response });
    return true;
  }

  $('.login').onclick = e => run(e.target, async () => {
    const optionsJSON = await api('POST', '/login/options', {});
    let response;
    try { response = await startAuthentication({ optionsJSON }); } catch {
      return say('패스키 확인을 마치지 않았습니다. 공개 내용은 그대로 볼 수 있습니다.', true);
    }
    await api('POST', '/login/verify', { response });
    await load();
    $('.in-head h3').focus();
  });

  $('.logout').onclick = e => run(e.target, async () => { await api('POST', '/logout', {}); lock('로그아웃했습니다.'); });

  $('.add').onsubmit = e => {
    e.preventDefault();
    const f = e.target;
    run(f.querySelector('button'), async () => {
      const name = f.elements.keyname.value.trim();
      if (await register(name)) { f.reset(); await load(); say(`패스키 ‘${name}’ 등록을 마쳤습니다.`); }
    });
  };

  /* 등록 링크(#enroll=…). # 뒤의 값은 서버 접속 기록에 남지 않고, 읽은 뒤 주소창에서도 지운다 */
  let enroll;
  function readLink() {
    const m = location.hash.match(/^#enroll=([\w-]+)$/);
    if (!m) return;
    enroll = m[1];
    history.replaceState(null, '', location.pathname);
    view('enroll');
    document.getElementById('private').scrollIntoView();
  }
  $('.first').onsubmit = e => {
    e.preventDefault();
    const f = e.target;
    run(f.querySelector('button'), async () => {
      const name = f.elements.keyname.value.trim();
      if (await register(name, enroll)) { enroll = undefined; lock(`패스키 ‘${name}’ 등록을 마쳤습니다. 이제 패스키로 들어올 수 있습니다.`); }
    });
  };

  if (!browserSupportsWebAuthn()) {
    say('이 브라우저는 패스키를 지원하지 않습니다. 최신 크롬, 엣지, 사파리에서 열어 주세요. 공개 내용은 그대로 볼 수 있습니다.');
    $('.login').disabled = true;
    return;
  }
  readLink();
  addEventListener('hashchange', readLink);
  if (!enroll && been.get()) load().catch(() => been.off());
})();
