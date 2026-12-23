// Postgres for production: a pool shared by every request of this process.
import { Pool } from 'pg';
import type { Database, Queryable } from './database.ts';

type Client = { query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }> };
const on = (client: Client): Queryable => ({
  query: async <T>(sql: string, params: unknown[] = []) => ({ rows: (await client.query(sql, params)).rows as T[] }) });

export function pooled(url: string, max = 5): Database & { close(): Promise<void> } {
  const pool = new Pool({ connectionString: url, max, connectionTimeoutMillis: 10_000 });
  // A resting connection the server closed is dropped by the pool. Without a listener Node would end the process.
  pool.on('error', (error) => console.error('A resting database connection was lost:', error.message));
  return {
    ...on(pool),
    async transaction(work) {
      const client = await pool.connect();
      // The pool's listener covers resting connections only. One lost in use also fails its query, which reports it.
      const lost = () => {};
      client.on('error', lost);
      let broken = false;
      try {
        await client.query('begin');
        const result = await work(on(client));
        await client.query('commit');
        return result;
      } catch (error) {
        // The caller needs the first error, and a connection that cannot roll back must not serve another request.
        await client.query('rollback').catch(() => { broken = true; });
        throw error;
      } finally {
        client.off('error', lost);
        client.release(broken);
      }
    },
    close: () => pool.end(),
  };
}
