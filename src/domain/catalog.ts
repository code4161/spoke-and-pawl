import type { Queryable } from '../db/database.ts';
import type { Rule } from './fit.ts';

export interface Part { sku: string; name: string; price_cents: number; stock: number; rules: Rule[] }

// The fictional shop's range. Prices and stock are invented; the fit rules use the bicycle trade's own size names.
export const RANGE: Part[] = [
  { sku: 'CS-HG11R', name: '11-speed road cassette 11-28', price_cents: 5400, stock: 6,
    rules: [{ property: 'speeds', oneOf: [11] }, { property: 'freehub', oneOf: ['HG 11-speed road'] }] },
  { sku: 'CS-MS12', name: '12-speed mountain cassette 10-51', price_cents: 11900, stock: 3,
    rules: [{ property: 'speeds', oneOf: [12] }, { property: 'freehub', oneOf: ['Micro Spline'] }] },
  { sku: 'CS-XD12', name: '12-speed mountain cassette 10-50', price_cents: 12900, stock: 2,
    rules: [{ property: 'speeds', oneOf: [12] }, { property: 'freehub', oneOf: ['XD'] }] },
  { sku: 'CH-11', name: '11-speed chain', price_cents: 2900, stock: 14, rules: [{ property: 'speeds', oneOf: [11] }] },
  { sku: 'CH-12', name: '12-speed chain', price_cents: 3900, stock: 9, rules: [{ property: 'speeds', oneOf: [12] }] },
  { sku: 'BB-BSA', name: 'Threaded bottom bracket, BSA 68/73', price_cents: 2600, stock: 8,
    rules: [{ property: 'bbShell', oneOf: ['BSA'] }] },
  { sku: 'BB-BB86', name: 'Press fit bottom bracket, BB86', price_cents: 3400, stock: 4,
    rules: [{ property: 'bbShell', oneOf: ['BB86'] }] },
  { sku: 'BR-FM', name: 'Flat mount brake caliper', price_cents: 7900, stock: 3,
    rules: [{ property: 'brakeMount', oneOf: ['Flat mount'] }] },
  { sku: 'TY-622-32', name: 'All-road tyre 32-622', price_cents: 4200, stock: 10,
    rules: [{ property: 'rimDiameterMm', oneOf: [622] }, { property: 'maxTyreMm', atLeast: 32 }] },
  { sku: 'TY-584-47', name: 'Gravel tyre 47-584', price_cents: 4600, stock: 5,
    rules: [{ property: 'rimDiameterMm', oneOf: [584] }, { property: 'maxTyreMm', atLeast: 47 }] },
];

export async function seed(db: Queryable): Promise<void> {
  for (const part of RANGE) {
    await db.query(`insert into parts (sku, name, price_cents, stock, rules) values ($1, $2, $3, $4, $5)
      on conflict (sku) do nothing`, [part.sku, part.name, part.price_cents, part.stock, JSON.stringify(part.rules)]);
  }
}

const COLUMNS = 'sku, name, price_cents, stock, rules';

export async function searchParts(db: Queryable, query: string, inStock: boolean, limit: number): Promise<Part[]> {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  return (await db.query<Part>(
    `select ${COLUMNS} from parts where (not $2 or stock > 0) and not exists (
       select 1 from unnest($1::text[]) word where strpos(lower(name || ' ' || sku), word) = 0
     ) order by name limit $3`, [words, inStock, limit])).rows;
}

export async function partOf(db: Queryable, sku: string): Promise<Part | undefined> {
  return (await db.query<Part>(`select ${COLUMNS} from parts where sku = $1`, [sku])).rows[0];
}
