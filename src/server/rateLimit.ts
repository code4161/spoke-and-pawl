import type { Queryable } from '../db/database.ts';

// Counts in the database, so every server process shares one limit.
export async function takeRequest(db: Queryable, bucket: string, limit: number, windowMs = 60_000, now = Date.now()):
Promise<{ ok: boolean; retryAfterSeconds: number }> {
  const start = Math.floor(now / windowMs) * windowMs;
  const { count } = (await db.query<{ count: number }>(`insert into rate_windows (bucket, window_start, count)
    values ($1, $2, 1) on conflict (bucket, window_start) do update set count = rate_windows.count + 1
    returning count`, [bucket, start])).rows[0]!;
  return { ok: count <= limit, retryAfterSeconds: Math.ceil((start + windowMs - now) / 1000) };
}
