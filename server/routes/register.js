import { generateRegistrationOptions, verifyRegistrationResponse } from '@simplewebauthn/server';
import { query, tx } from '../db.js';
import { ALGORITHMS, CHALLENGE_SECONDS, ORIGIN, RP_ID, RP_NAME } from '../config.js';
import { HttpError, sha256 } from '../http.js';
import { saveChallenge, takeChallenge, dropChallenge } from '../challenge.js';
import { requireSession } from '../session.js';

const BAD_LINK = () => new HttpError(403, 'BAD_ENROLL_LINK', '등록 링크가 이미 쓰였거나 시간이 지났습니다.');

/** 등록 자격: 사이트 주인이 발급한 일회용 링크, 또는 이미 패스키로 들어온 세션. */
async function whoMayRegister(req, enroll) {
  if (enroll === undefined) return { account: await requireSession(req), enrollHash: null };
  const enrollHash = sha256(String(enroll));
  const [account] = await query(
    `select a.id, a.slug, a.name from enrollments e join accounts a on a.id = e.account_id
      where e.token_hash = $1 and e.used_at is null and e.expires_at > now()`,
    [enrollHash],
  );
  if (!account) throw BAD_LINK();
  return { account, enrollHash };
}

/** POST /api/register/options — 등록용 일회용 챌린지 발급 */
export async function registerOptions(req, res, body) {
  const { account, enrollHash } = await whoMayRegister(req, body.enroll);
  const existing = await query('select id, transports from passkeys where account_id = $1', [account.id]);
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: RP_ID,
    userID: new Uint8Array(Buffer.from(account.id)),
    userName: account.slug,
    userDisplayName: account.name,
    timeout: CHALLENGE_SECONDS * 1000,
    attestationType: 'none',
    excludeCredentials: existing,
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    supportedAlgorithmIDs: ALGORITHMS,
  });
  await saveChallenge(res, 'register', options.challenge, { accountId: account.id, enrollHash });
  return options;
}

/** POST /api/register/verify — 등록 응답을 검증하고 공개키를 저장 */
export async function registerVerify(req, res, body) {
  const saved = await takeChallenge(req, 'register');
  // 로그인 상태로 시작한 등록은 끝날 때도 같은 계정의 세션이 살아 있어야 한다.
  if (!saved.enroll_hash && (await requireSession(req)).id !== saved.account_id) {
    throw new HttpError(403, 'ACCOUNT_CHANGED', '등록을 시작한 계정과 다릅니다.');
  }
  const name = String(body.name ?? '').trim();
  if (!name || name.length > 30) throw new HttpError(400, 'BAD_NAME', '패스키 이름을 1~30자로 적어 주세요.');

  const result = await verifyRegistrationResponse({
    response: body.response,
    expectedChallenge: saved.challenge,
    expectedOrigin: ORIGIN,
    expectedRPID: RP_ID,
    requireUserVerification: true,
    supportedAlgorithmIDs: ALGORITHMS,
  }).catch(() => ({ verified: false }));
  if (!result.verified) throw new HttpError(400, 'REGISTRATION_REJECTED', '등록 응답을 확인하지 못했습니다.');
  const { credential, aaguid, credentialBackedUp } = result.registrationInfo;

  await tx(async q => {
    if (saved.enroll_hash) {
      const used = await q(
        `update enrollments set used_at = now()
          where token_hash = $1 and used_at is null and expires_at > now() returning 1`,
        [saved.enroll_hash],
      );
      if (!used.length) throw BAD_LINK();
    }
    const added = await q(
      `insert into passkeys (id, account_id, name, public_key, counter, transports, aaguid, backed_up)
       values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict do nothing returning 1`,
      [credential.id, saved.account_id, name, Buffer.from(credential.publicKey), credential.counter,
        credential.transports ?? [], aaguid, credentialBackedUp],
    );
    if (!added.length) throw new HttpError(409, 'ALREADY_REGISTERED', '이미 등록된 패스키입니다.');
  });
  return { registered: true, name };
}

/** POST /api/register/cancel — 등록 창을 닫은 경우 */
export async function registerCancel(req, res) {
  await dropChallenge(req, res);
  return { cancelled: true };
}
