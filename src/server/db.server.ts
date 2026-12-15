import pg from "pg";

import { env } from "./env.server";

// Return numeric/date types in friendly JS shapes.
pg.types.setTypeParser(20, (v) => Number(v)); // int8 / bigint
pg.types.setTypeParser(1700, (v) => Number(v)); // numeric
pg.types.setTypeParser(1082, (v) => v); // date  -> 'YYYY-MM-DD' (no timezone shifts)
pg.types.setTypeParser(1083, (v) => v.slice(0, 5)); // time  -> 'HH:MM'

type Queryable = Pick<pg.Pool, "query">;
export type Db = {
  query: <T extends pg.QueryResultRow = any>(text: string, params?: unknown[]) => Promise<pg.QueryResult<T>>;
};

const globalForPool = globalThis as unknown as { __hajjeasePool?: pg.Pool };

function pool(): pg.Pool {
  if (!globalForPool.__hajjeasePool) {
    const url = env.databaseUrl();
    globalForPool.__hajjeasePool = new pg.Pool({
      connectionString: url,
      max: Number(process.env["DATABASE_POOL_MAX"] ?? 10),
      ssl: env.databaseSsl ? { rejectUnauthorized: false } : undefined,
    });
    globalForPool.__hajjeasePool.on("error", (error) => console.error("Postgres pool error", error));
  }
  return globalForPool.__hajjeasePool;
}

const wrap = (client: Queryable): Db => ({
  query: (text, params) => client.query(text, params as unknown[]) as never,
});

/** Run a single query on the shared pool. */
export const db: Db = {
  query: (text, params) => pool().query(text, params as unknown[]) as never,
};

/** Run several statements in one transaction. Rolls back if the callback throws. */
export async function tx<T>(fn: (client: Db) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("begin");
    const result = await fn(wrap(client));
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool() {
  await globalForPool.__hajjeasePool?.end();
  delete globalForPool.__hajjeasePool;
}
