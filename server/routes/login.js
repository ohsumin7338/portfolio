import { generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server';
import { query, tx } from '../db.js';
import { CHALLENGE_SECONDS, ORIGIN, RP_ID } from '../config.js';
import { HttpError } from '../http.js';
import { saveChallenge, takeChallenge } from '../challenge.js';
import { createSession, endSession } from '../session.js';

/** POST /api/login/options — 로그인할 때마다 새 챌린지 발급 */
export async function loginOptions(req, res) {
  const options = await generateAuthenticationOptions({
    rpID: RP_ID,
    userVerification: 'required',
    timeout: CHALLENGE_SECONDS * 1000,
  });
  await saveChallenge(res, 'login', options.challenge);
  return options;
}

const unknown = () => new HttpError(401, 'PASSKEY_UNKNOWN', '등록되지 않았거나 삭제된 패스키입니다.');

/** POST /api/login/verify — 저장해 둔 공개키로 서명을 확인한 뒤에만 세션을 연다 */
export async function loginVerify(req, res, body) {
  const saved = await takeChallenge(req, 'login');
  const { response } = body;
  const [passkey] = await query('select * from passkeys where id = $1', [String(response?.id)]);
  if (!passkey) throw unknown();

  const result = await verifyAuthenticationResponse({
    response,
    expectedChallenge: saved.challenge,
    expectedOrigin: ORIGIN,
    expectedRPID: RP_ID,
    requireUserVerification: true,
    credential: {
      id: passkey.id,
      publicKey: new Uint8Array(passkey.public_key),
      counter: Number(passkey.counter),
      transports: passkey.transports,
    },
  }).catch(() => ({ verified: false }));
  const handle = response.response?.userHandle;
  const sameUser = !handle || Buffer.from(handle, 'base64url').toString() === passkey.account_id;
  if (!result.verified || !sameUser) throw new HttpError(401, 'SIGNATURE_REJECTED', '서명을 확인하지 못했습니다.');

  await tx(async q => {
    // 검증하는 사이에 지워졌거나, 같은 카운터로 먼저 들어온 요청이 있으면 멈춘다.
    const counter = result.authenticationInfo.newCounter;
    const alive = await q(
      `update passkeys set counter = $2::bigint, last_used_at = now()
        where id = $1 and (counter < $2::bigint or (counter = 0 and $2::bigint = 0)) returning 1`,
      [passkey.id, counter],
    );
    if (!alive.length) throw unknown();
    await createSession(q, res, passkey.account_id, passkey.id);
  });
  return { loggedIn: true };
}

/** POST /api/logout — 서버의 세션을 지운다. 같은 쿠키 값을 다시 보내도 통하지 않는다 */
export async function logout(req, res) {
  await endSession(req, res);
  return { loggedOut: true };
}
