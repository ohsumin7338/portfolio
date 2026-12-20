import { HttpError, checkOrigin, readJson, send } from './http.js';
import { registerOptions, registerVerify, registerCancel } from './routes/register.js';
import { loginOptions, loginVerify, logout } from './routes/login.js';
import { listNotes, getNote } from './routes/notes.js';
import { listPasskeys, deletePasskey } from './routes/passkeys.js';

/* 모든 API 주소는 이 표 하나에 있다. ':id' 자리의 값은 처리 함수의 네 번째 인자가 된다 */
const ROUTES = [
  ['POST', '/api/register/options', registerOptions],
  ['POST', '/api/register/verify', registerVerify],
  ['POST', '/api/register/cancel', registerCancel],
  ['POST', '/api/login/options', loginOptions],
  ['POST', '/api/login/verify', loginVerify],
  ['POST', '/api/logout', logout],
  ['GET', '/api/notes', listNotes],
  ['GET', '/api/notes/:id', getNote],
  ['GET', '/api/passkeys', listPasskeys],
  ['DELETE', '/api/passkeys/:id', deletePasskey],
];

function match(method, path) {
  for (const [m, pattern, handler] of ROUTES) {
    if (m !== method) continue;
    if (pattern === path) return { handler };
    const base = pattern.endsWith(':id') && pattern.slice(0, -3);
    if (base && path.startsWith(base) && /^[\w-]+$/.test(path.slice(base.length))) return { handler, id: path.slice(base.length) };
  }
  throw new HttpError(404, 'NOT_FOUND', '없는 주소입니다.');
}

export async function handle(req, res) {
  try {
    const { handler, id } = match(req.method, req.url.split('?')[0]);
    let body = {};
    if (req.method !== 'GET') {
      checkOrigin(req);
      if (req.method === 'POST') body = await readJson(req);
    }
    send(res, 200, await handler(req, res, body, id));
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: { code: e.code, message: e.message } });
    console.error(e.message); // 요청 본문이나 쿠키는 기록하지 않는다
    send(res, 500, { error: { code: 'SERVER_ERROR', message: '서버에서 문제가 생겼습니다. 잠시 뒤 다시 시도해 주세요.' } });
  }
}
