// Makes the shop's tables and parts in the database at DATABASE_URL. Safe to run again: what exists stays as it is.
import { pooled } from '../src/db/pool.ts';
import { SCHEMA } from '../src/db/schema.ts';
import { seed } from '../src/domain/catalog.ts';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set.');
const db = pooled(url, 1);
try {
  await db.query(SCHEMA);
  await seed(db);
  const { rows } = await db.query<{ count: number }>('select count(*)::int as count from parts');
  console.log(`Ready, with ${rows[0]!.count} parts.`);
} finally {
  await db.close();
}
