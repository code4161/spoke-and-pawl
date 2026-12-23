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
