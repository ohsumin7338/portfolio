import pg from 'pg';

/* 운영과 검증은 PostgreSQL(pg)을 쓴다. 로컬 개발은 tools/dev.mjs 가 useDb() 로 내장 DB를 끼운다. */
let db;
export const useDb = impl => { db = impl; };

export function pgDb(connectionString) {
  const pool = new pg.Pool({ connectionString, max: 3, connectionTimeoutMillis: 10_000, idleTimeoutMillis: 10_000 });
  pool.on('error', () => {}); // 쉬던 연결이 끊기면 다음 질의가 새로 연결한다
  return {
    query: (text, params) => pool.query(text, params),
    exec: text => pool.query(text),
    close: () => pool.end(),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const out = await fn(client);
        await client.query('commit');
        return out;
      } catch (e) {
        await client.query('rollback').catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
  };
}

function get() {
  if (!db) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL 이 없습니다.');
    db = pgDb(process.env.DATABASE_URL);
  }
  return db;
}
export const query = async (text, params) => (await get().query(text, params)).rows;
/** fn 에 트랜잭션 안에서 쓸 query 를 넘긴다. fn 이 던지면 모두 되돌린다. */
export const tx = fn => get().tx(c => fn(async (text, params) => (await c.query(text, params)).rows));
