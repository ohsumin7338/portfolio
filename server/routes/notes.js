import { query } from '../db.js';
import { HttpError } from '../http.js';
import { requireSession } from '../session.js';

/** GET /api/notes — 내 비공개 자료 목록. 주소에 다른 계정을 적어도 세션의 계정만 쓴다 */
export async function listNotes(req) {
  const me = await requireSession(req);
  const notes = await query(
    'select id, category, title, body from notes where account_id = $1 order by position', [me.id]);
  return { account: me.name, count: notes.length, notes };
}

/** GET /api/notes/:id — 남의 자료와 없는 자료를 같은 403 으로 답해 존재 여부도 알리지 않는다 */
export async function getNote(req, res, body, id) {
  const me = await requireSession(req);
  const [note] = await query(
    'select id, category, title, body from notes where id::text = $1 and account_id = $2', [id, me.id]);
  if (!note) throw new HttpError(403, 'NOT_YOURS', '내 자료가 아니거나 없는 자료입니다.');
  return note;
}
