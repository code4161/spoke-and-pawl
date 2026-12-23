// What a request needs from the process: the database, the keys and the site's address. Production refuses to start
// without its settings. Local work uses PGlite on disk and keys made for the run.
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { Pool } from 'pg';
import type { Database, Queryable } from '../db/database.ts';
import { SCHEMA } from '../db/schema.ts';
import { seed } from '../domain/catalog.ts';

export interface Runtime { db: Database; siteUrl: string; sessionKey: Buffer; approvalKey: Buffer; armKey: Buffer; staffCode: string | undefined; controlShare: number }

function setting(name: string): string | undefined {
  const value = process.env[name];
  if (!value && process.env.NODE_ENV === 'production' && process.env.LOCAL_PRODUCTION !== '1') {
    throw new Error(`${name} is not set.`);
  }
  return value || undefined;
}
function keyOf(name: string): Buffer {
  const value = setting(name);
  const key = value ? Buffer.from(value, 'base64') : randomBytes(32);
  if (key.length < 32) throw new Error(`${name} needs 32 bytes in base64.`);
  return key;
}
// The share of visitors who see the shop without the assistant.
export function shareOf(value: string | undefined): number {
  const share = value ? Number(value) : 0.2;
  if (!(share >= 0 && share <= 1)) throw new Error('CONTROL_SHARE is a number from 0 to 1.');
  return share;
}
function pooled(url: string): Database {
  const pool = new Pool({ connectionString: url, max: 5 });
  const on = (client: { query: Pool['query'] }): Queryable => ({
    query: async <T>(sql: string, params: unknown[] = []) => ({ rows: (await client.query(sql, params)).rows as T[] }) });
  return {
    ...on(pool),
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const result = await work(on(client as unknown as { query: Pool['query'] }));
        await client.query('commit');
        return result;
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
async function start(): Promise<Runtime> {
  const url = setting('DATABASE_URL');
  let db: Database;
  if (url) {
    db = pooled(url);
  } else {
    const directory = process.env.DATA_DIR || '.data/shop';
    mkdirSync(directory, { recursive: true });
    const lite = new PGlite(directory);
    await lite.exec(SCHEMA);
    db = lite as unknown as Database;
    await seed(db);
  }
  return {
    db, siteUrl: setting('SITE_URL') ?? 'http://localhost:4610',
    sessionKey: keyOf('SESSION_KEY'), approvalKey: keyOf('APPROVAL_KEY'), armKey: keyOf('ARM_KEY'), staffCode: setting('STAFF_CODE'), controlShare: shareOf(process.env.CONTROL_SHARE),
  };
}
const held = globalThis as unknown as { shopRuntime?: Promise<Runtime> };
export const runtime = (): Promise<Runtime> => (held.shopRuntime ??= start());
