import { query, tx } from '../db.js';
import { HttpError } from '../http.js';
import { requireSession } from '../session.js';

/* 인증기가 스스로 알린 식별자(AAGUID)로 저장소 이름을 보여 준다. 참고용이며 인증 판단에는 쓰지 않는다 */
const STORES = {
  'ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4': '구글 비밀번호 관리자',
  'fbfc3007-154e-4ecc-8c0b-6e020557d7bd': 'iCloud 키체인',
  '08987058-cadc-4b81-b6e1-30de50dcbe96': 'Windows Hello(이 기기)',
  '9ddd1817-af5a-4672-a2b9-3e3dd95000a9': 'Windows Hello(이 기기)',
  '6028b017-b1d4-4c02-b4b3-afcdafc96bb2': 'Windows Hello(이 기기)',
  '53414d53-554e-4700-0000-000000000000': 'Samsung Pass',
};
const storeOf = p => STORES[p.aaguid]
  ?? (p.transports.some(t => t === 'usb' || t === 'nfc') ? '보안 키'
    : p.backed_up ? '동기화되는 비밀번호 관리자' : '기기 자체');

/** GET /api/passkeys — 내 패스키 목록 */
export async function listPasskeys(req) {
  const me = await requireSession(req);
  const rows = await query('select * from passkeys where account_id = $1 order by created_at', [me.id]);
  return {
    passkeys: rows.map(p => ({
      id: p.id, name: p.name, store: storeOf(p), createdAt: p.created_at, lastUsedAt: p.last_used_at,
      current: p.id === me.passkey_id,
    })),
  };
}

/** DELETE /api/passkeys/:id — 내 것만, 그리고 마지막 하나는 지울 수 없다 */
export async function deletePasskey(req, res, body, id) {
  const me = await requireSession(req);
  return tx(async q => {
    // 계정 행을 잠가, 두 개를 동시에 지워 0개가 되는 일을 막는다.
    await q('select 1 from accounts where id = $1 for update', [me.id]);
    const mine = await q('select id from passkeys where account_id = $1', [me.id]);
    if (!mine.some(p => p.id === id)) throw new HttpError(403, 'NOT_YOURS', '내 패스키가 아니거나 없는 패스키입니다.');
    if (mine.length === 1) throw new HttpError(409, 'LAST_PASSKEY', '마지막 패스키는 지울 수 없습니다. 먼저 다른 패스키를 등록해 주세요.');
    await q('delete from passkeys where id = $1', [id]);
    return { deleted: true, left: mine.length - 1, loggedOut: id === me.passkey_id };
  });
}
