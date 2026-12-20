// 내 컴퓨터에서 열어 보기: npm run dev → http://localhost:3008
// 내장 DB(PGlite)를 .local-db 폴더에 두고, 처음이면 예시 내용과 등록 링크를 만든다. 운영 DB는 건드리지 않는다.
import { existsSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { useDb } from '../server/db.js';
import { ORIGIN } from '../server/config.js';
import { enrollLink, migrate, seed } from './setup.mjs';
import { listen } from './server.mjs';

const lite = await PGlite.create(process.env.LOCAL_DB ?? '.local-db');
const db = { query: (t, p) => lite.query(t, p), exec: t => lite.exec(t), tx: fn => lite.transaction(fn) };
useDb(db);
await migrate(db);
const accounts = JSON.parse(readFileSync(existsSync('private-seed.json') ? 'private-seed.json' : 'seed.example.json', 'utf8'));
await seed(db, accounts);
await listen(Number(new URL(ORIGIN).port));
console.log(`소개 페이지: ${ORIGIN}`);
for (const a of accounts) {
  const { rows } = await db.query('select 1 from passkeys p join accounts a on a.id = p.account_id where a.slug = $1', [a.slug]);
  if (!rows.length) console.log(`[${a.slug}] 등록 링크: ${await enrollLink(db, a.slug, ORIGIN)}`);
}
