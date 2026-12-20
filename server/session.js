import { query } from './db.js';
import { SESSION_SECONDS } from './config.js';
import { HttpError, getCookie, setCookie, sha256, token } from './http.js';

/** 서명 검증이 끝난 뒤 login.js 에서만 부른다. q 는 트랜잭션의 query. */
export async function createSession(q, res, accountId, passkeyId) {
  const value = token();
  await q('delete from sessions where expires_at < now()');
  await q(
    `insert into sessions (token_hash, account_id, passkey_id, expires_at)
     values ($1, $2, $3, now() + make_interval(secs => $4))`,
    [sha256(value), accountId, passkeyId, SESSION_SECONDS],
  );
  setCookie(res, 'session', value, SESSION_SECONDS);
}

/** 로그인한 계정. 계정은 오직 세션에서만 정하고, 주소나 본문에 적힌 계정은 보지 않는다. */
export async function requireSession(req) {
  const value = getCookie(req, 'session');
  const [row] = value ? await query(
    `select a.id, a.slug, a.name, s.passkey_id from sessions s join accounts a on a.id = s.account_id
      where s.token_hash = $1 and s.expires_at > now()`,
    [sha256(value)],
  ) : [];
  if (!row) throw new HttpError(401, 'UNAUTHENTICATED', '패스키로 들어와야 볼 수 있습니다.');
  return row;
}

export async function endSession(req, res) {
  await query('delete from sessions where token_hash = $1', [sha256(getCookie(req, 'session') ?? '')]);
  setCookie(res, 'session', '', 0);
}
