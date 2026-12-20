// 로컬 웹 서버. vercel.json 의 헤더를 그대로 붙여 운영과 같은 조건으로 연다.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../server/app.js';

const root = fileURLToPath(new URL('../public/', import.meta.url));
const { headers: [{ headers }] } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.pdf': 'application/pdf', '.png': 'image/png' };

export const listen = port => new Promise(resolve => {
  const server = http.createServer(async (req, res) => {
    for (const h of headers) res.setHeader(h.key, h.value);
    if (req.url.startsWith('/api/')) return handle(req, res);
    try {
      const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
      if (!file.startsWith(root)) throw new Error('outside');
      const data = await readFile(file);
      res.setHeader('Content-Type', TYPES[path.extname(file)] ?? 'application/octet-stream');
      res.end(data);
    } catch { res.statusCode = 404; res.end('Not found'); }
  }).listen(port, '127.0.0.1', () => resolve(server));
});
