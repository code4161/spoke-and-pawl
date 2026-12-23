import type { Database } from './database.ts';

// Spends an approval token once across every server process. Only the insert that took the id returns true.
export function tokenStore(db: Database) {
  return {
    async consume(id: string, expiresAt: number): Promise<boolean> {
      const { rows } = await db.query(
        'insert into spent_tokens (id, expires_at) values ($1, $2) on conflict (id) do nothing returning id',
        [id, new Date(expiresAt).toISOString()]);
      return rows.length === 1;
    },
  };
}
