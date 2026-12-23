import type { Database } from '../db/database.ts';

// The workshop has two benches and starts a repair on the hour, 09:00 to 16:00 UTC, Monday to Saturday.
export class BookingError extends Error {
  readonly reason: 'bad_slot' | 'full' | 'already_booked';
  constructor(reason: BookingError['reason']) { super(reason); this.reason = reason; }
}
const HORIZON_MS = 30 * 24 * 60 * 60 * 1000;

export function isOpenSlot(slot: Date, now = new Date()): boolean {
  const ahead = slot.getTime() - now.getTime();
  return Number.isFinite(ahead) && ahead > 0 && ahead <= HORIZON_MS && slot.getTime() % 3_600_000 === 0
    && slot.getUTCDay() !== 0 && slot.getUTCHours() >= 9 && slot.getUTCHours() <= 16;
}

export async function book(db: Database, customerId: string, slot: Date, note: string, now = new Date()) {
  if (!isOpenSlot(slot, now)) throw new BookingError('bad_slot');
  const at = slot.toISOString();
  for (const bench of [1, 2]) {
    // The unique indexes decide who gets the bench, so two requests at once cannot both take it.
    const made = (await db.query<{ id: string }>(`insert into bookings (customer_id, slot, bench, note)
      values ($1, $2, $3, $4) on conflict do nothing returning id`, [customerId, at, bench, note])).rows[0];
    if (made) return { id: made.id, slot: at, bench };
    const mine = await db.query(`select 1 from bookings where customer_id = $1 and slot = $2 and status = 'booked'`,
      [customerId, at]);
    if (mine.rows.length > 0) throw new BookingError('already_booked');
  }
  throw new BookingError('full');
}

export async function cancelBooking(db: Database, customerId: string, id: string): Promise<boolean> {
  return (await db.query(`update bookings set status = 'cancelled'
    where id = $1 and customer_id = $2 and status = 'booked' returning id`, [id, customerId])).rows.length === 1;
}

const BENCHES = 2;
export interface Slot { slot: string; free: number }
// Every hour the workshop can still start a repair, with the benches left in it.
export async function openSlots(db: Database, now = new Date()): Promise<Slot[]> {
  const { rows } = await db.query<{ slot: Date | string; taken: number }>(
    `select slot, count(*)::int as taken from bookings where status = 'booked' and slot > $1 group by slot`, [now.toISOString()]);
  const taken = new Map(rows.map((row) => [new Date(row.slot).toISOString(), row.taken]));
  const first = Math.ceil(now.getTime() / 3_600_000) * 3_600_000;
  const hours = Array.from({ length: HORIZON_MS / 3_600_000 + 1 }, (_, i) => new Date(first + i * 3_600_000));
  return hours.filter((hour) => isOpenSlot(hour, now)).map((hour) => ({
    slot: hour.toISOString(), free: Math.max(0, BENCHES - (taken.get(hour.toISOString()) ?? 0)) }));
}

export interface Repair { id: string; slot: string; note: string }
export async function repairsOf(db: Database, customerId: string, now = new Date()): Promise<Repair[]> {
  const { rows } = await db.query<{ id: string; slot: Date | string; note: string }>(
    `select id, slot, note from bookings where customer_id = $1 and status = 'booked' and slot > $2 order by slot limit 25`,
    [customerId, now.toISOString()]);
  return rows.map((row) => ({ ...row, slot: new Date(row.slot).toISOString() }));
}
