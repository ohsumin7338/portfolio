import { query } from './db.js';
import { CHALLENGE_SECONDS } from './config.js';
import { HttpError, getCookie, setCookie, sha256, token } from './http.js';

/** 챌린지를 서버에 보관하고, 어느 브라우저에 준 것인지는 HttpOnly 쿠키(flow)로 묶는다. */
export async function saveChallenge(res, kind, challenge, { accountId = null, enrollHash = null } = {}) {
  const flow = token();
  await query(`delete from challenges where expires_at < now() - interval '1 hour'`);
  await query(
    `insert into challenges (flow_hash, kind, challenge, account_id, enroll_hash, expires_at)
     values ($1, $2, $3, $4, $5, now() + make_interval(secs => $6))`,
    [sha256(flow), kind, challenge, accountId, enrollHash, CHALLENGE_SECONDS],
  );
  setCookie(res, 'flow', flow, CHALLENGE_SECONDS);
}

/**
 * 챌린지를 꺼내면서 동시에 사용 처리한다. 한 문장이라 요청 두 개가 겹쳐도 하나만 성공한다.
 * 서명 검증보다 먼저 부르므로 검증에 실패한 챌린지도 다시 쓸 수 없다.
 */
export async function takeChallenge(req, kind) {
  const hash = sha256(getCookie(req, 'flow') ?? '');
  const [row] = await query(
    `update challenges set used_at = now()
      where flow_hash = $1 and kind = $2 and used_at is null and expires_at > now() returning *`,
    [hash, kind],
  );
  if (row) return row;
  const [old] = await query('select used_at from challenges where flow_hash = $1 and kind = $2', [hash, kind]);
  if (old?.used_at) throw new HttpError(401, 'CHALLENGE_USED', '이미 사용한 챌린지입니다. 처음부터 다시 시도해 주세요.');
  throw new HttpError(401, 'CHALLENGE_EXPIRED', '챌린지가 없거나 시간이 지났습니다. 처음부터 다시 시도해 주세요.');
}

/** 사용자가 등록 창을 닫았을 때: 남은 챌린지까지 지워 서버에 아무것도 남기지 않는다. */
export async function dropChallenge(req, res) {
  await query('delete from challenges where flow_hash = $1 and used_at is null', [sha256(getCookie(req, 'flow') ?? '')]);
  setCookie(res, 'flow', '', 0);
}
