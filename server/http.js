import { createHash, randomBytes } from 'node:crypto';
import { ORIGIN } from './config.js';

export class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

export const token = () => randomBytes(32).toString('base64url');
export const sha256 = s => createHash('sha256').update(s).digest('hex');

export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.end(JSON.stringify(body));
}

/* __Host- 접두사: HTTPS(개발은 localhost) 전용, 하위 도메인과 공유 불가 */
export function getCookie(req, name) {
  const hit = (req.headers.cookie ?? '').split(/; */).find(c => c.startsWith(`__Host-${name}=`));
  return hit?.slice(hit.indexOf('=') + 1);
}
export function setCookie(res, name, value, maxAge) {
  res.appendHeader('Set-Cookie', `__Host-${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`);
}

/** 상태를 바꾸는 요청은 이 사이트 화면에서 온 것만 받는다(CSRF). */
export function checkOrigin(req) {
  if (req.headers.origin !== ORIGIN) throw new HttpError(403, 'BAD_ORIGIN', '이 사이트에서 보낸 요청이 아닙니다.');
}

export async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    if ((size += c.length) > 64 * 1024) throw new HttpError(413, 'TOO_LARGE', '요청이 너무 큽니다.');
    chunks.push(c);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { /* 아래에서 처리 */ }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'BAD_JSON', '요청 형식이 올바르지 않습니다.');
  return body;
}
