import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import type { Database } from '../src/db/database.ts';
import { SCHEMA } from '../src/db/schema.ts';
import { seed } from '../src/domain/catalog.ts';
import { book, cancelBooking, isOpenSlot, openSlots, repairsOf } from '../src/domain/bookings.ts';
import { armOf, assign, compare, isBot, record, results } from '../src/domain/measurement.ts';
import { ordersOf, placeOrder } from '../src/domain/orders.ts';
import { decideRefund, refundState, requestRefund, withdrawRefund } from '../src/domain/refunds.ts';
import { takeRequest } from '../src/server/rateLimit.ts';
import { isOwnOrigin, openSession, sealSession } from '../src/server/session.ts';

const key = randomBytes(32);
let db: Database;
const lite = new PGlite();
after(() => lite.close());
before(async () => {
  await lite.exec(SCHEMA);
  db = lite as unknown as Database;
  await seed(db);
});
const later = () => Date.now() + 60_000;
const buy = (customerId: string) => placeOrder(db, { customerId, requestKey: crypto.randomUUID(), sku: 'CH-11', quantity: 1 });

test('a refund needs another person and refunds the order once', async () => {
  const order = await buy('ana');
  await assert.rejects(requestRefund(db, 'ben', order.id, 'worn', later()), { reason: 'no_such_order' });
  const { id } = await requestRefund(db, 'ana', order.id, 'worn', later());
  await assert.rejects(requestRefund(db, 'ana', order.id, 'again', later()), { reason: 'already_requested' });
  await assert.rejects(decideRefund(db, id, 'approved', 'ana'), { reason: 'own_request' });
  assert.equal(await refundState(db, id, 'ana'), 'waiting');
  await decideRefund(db, id, 'approved', 'dana');
  assert.equal((await ordersOf(db, 'ana'))[0]!.status, 'refunded');
  await assert.rejects(decideRefund(db, id, 'refused', 'dana'), { reason: 'not_waiting' });
  await assert.rejects(requestRefund(db, 'ana', order.id, 'twice', later()), { reason: 'no_such_order' });
});
test('an expired or withdrawn request cannot be approved, and the customer may ask again', async () => {
  const order = await buy('cy');
  const old = await requestRefund(db, 'cy', order.id, 'late', Date.now() - 1000);
  assert.equal(await refundState(db, old.id, 'cy'), 'expired');
  await assert.rejects(decideRefund(db, old.id, 'approved', 'dana'), { reason: 'not_waiting' });
  const fresh = await requestRefund(db, 'cy', order.id, 'again', later());
  assert.equal(await refundState(db, old.id, 'cy'), 'expired');
  await assert.rejects(withdrawRefund(db, fresh.id, 'ben'), { reason: 'not_waiting' });
  await withdrawRefund(db, fresh.id, 'cy');
  await assert.rejects(decideRefund(db, fresh.id, 'approved', 'dana'), { reason: 'not_waiting' });
  await assert.rejects(refundState(db, fresh.id, 'ben'), { reason: 'not_waiting' });
});
test('two benches take two bookings, and a cancelled one frees its bench', async () => {
  const now = new Date('2027-01-04T08:00:00Z'), slot = new Date('2027-01-05T10:00:00Z');
  const first = await book(db, 'ana', slot, '', now);
  await assert.rejects(book(db, 'ana', slot, '', now), { reason: 'already_booked' });
  await book(db, 'ben', slot, '', now);
  await assert.rejects(book(db, 'cy', slot, '', now), { reason: 'full' });
  assert.equal(await cancelBooking(db, 'ben', first.id), false);
  assert.equal(await cancelBooking(db, 'ana', first.id), true);
  assert.equal((await book(db, 'cy', slot, '', now)).bench, 1);
});
test('the calendar shows the benches left, and a customer sees only their own repairs', async () => {
  const now = new Date('2027-02-01T08:30:00Z'), slot = new Date('2027-02-01T09:00:00Z');
  const free = async () => (await openSlots(db, now)).find((one) => one.slot === slot.toISOString())?.free;
  assert.equal(await free(), 2);
  const { id } = await book(db, 'gil', slot, 'wheel', now);
  await book(db, 'hal', slot, 'chain', now);
  assert.equal(await free(), 0);
  assert.deepEqual(await repairsOf(db, 'gil', now), [{ id, slot: slot.toISOString(), note: 'wheel' }]);
  await cancelBooking(db, 'gil', id);
  assert.equal(await free(), 1);
  assert.deepEqual(await repairsOf(db, 'gil', now), []);
  assert.ok((await openSlots(db, now)).every((one) => isOpenSlot(new Date(one.slot), now)));
});
test('closed hours, Sundays, the past and broken dates are refused', () => {
  const now = new Date('2027-01-04T08:00:00Z');
  for (const slot of ['2027-01-05T08:00:00Z', '2027-01-05T17:00:00Z', '2027-01-10T10:00:00Z', '2027-01-03T10:00:00Z',
    '2027-01-05T10:30:00Z', '2027-03-05T10:00:00Z', 'nonsense']) assert.equal(isOpenSlot(new Date(slot), now), false, slot);
});
test('the arms split near the share, and an assigned visitor never moves', async () => {
  const control = Array.from({ length: 5000 }, (_, i) => armOf(`v${i}`, Buffer.alloc(32, 1))).filter((arm) => arm === 'control');
  assert.ok(Math.abs(control.length / 5000 - 0.2) < 0.03, String(control.length));
  assert.equal(await assign(db, 'v1', key, 1), 'control');
  assert.equal(await assign(db, 'v1', key, 0), 'control');
});
test('results count people once and ignore strangers', async () => {
  await assign(db, 'v2', key, 0);
  await record(db, 'v2', 'order_placed', '1');
  await record(db, 'v2', 'order_placed', '2');
  await record(db, 'v2', 'booking_made', '3');
  await record(db, 'nobody', 'order_placed', '4');
  const soon = new Date(Date.now() + 1000), later = new Date(Date.now() + 8 * 86_400_000);
  assert.deepEqual(await results(db, 3, later), { state: 'collecting', seen: 2 });
  assert.deepEqual(await results(db, 2, soon), { state: 'waiting', seen: 2 });
  const read = await results(db, 2, later);
  assert.ok(read.state === 'ready');
  assert.deepEqual([read.comparison.assistant, read.comparison.control],
    [{ visitors: 1, converted: 1 }, { visitors: 1, converted: 0 }]);
  // Neither a later visitor nor an order after the followed days changes what was read.
  await assign(db, 'v3', key, 1);
  await record(db, 'v3', 'order_placed', '5');
  await db.query(`insert into events (visitor_id, kind, ref, created_at) values ('v1', 'order_placed', '6', now() + interval '8 days')`);
  assert.deepEqual(await results(db, 2, later), read);
});
test('the interval matches Newcombe\'s published example', () => {
  const seen = compare({ visitors: 70, converted: 56 }, { visitors: 80, converted: 48 });
  assert.deepEqual([seen.low!.toFixed(4), seen.high!.toFixed(4)], ['0.0524', '0.3339']);
  assert.equal(compare({ visitors: 0, converted: 0 }, { visitors: 9, converted: 1 }).difference, null);
});
test('crawlers and empty user agents are bots', () => {
  assert.ok(isBot(null) && isBot('facebookexternalhit/1.1') && isBot('Googlebot/2.1'));
  assert.equal(isBot('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Safari/604.1'), false);
});
test('a session is refused when changed, expired or signed with another key', () => {
  const sealed = sealSession({ id: 'ana', visitor: 'v', role: 'customer', expiresAt: later() }, key);
  assert.equal(openSession(sealed, key)?.id, 'ana');
  const staff = Buffer.from(JSON.stringify({ id: 'ana', visitor: 'v', role: 'staff', expiresAt: later() })).toString('base64url');
  assert.equal(openSession(`${staff}.${sealed.split('.')[1]}`, key), null);
  assert.equal(openSession(sealed, randomBytes(32)), null);
  assert.equal(openSession(sealSession({ id: 'ana', visitor: 'v', role: 'customer', expiresAt: 1 }, key), key), null);
  for (const broken of [undefined, '', 'a', 'a.b', 'a.b.c']) assert.equal(openSession(broken, key), null);
});
test('only the shop\'s own origin passes', () => {
  assert.ok(isOwnOrigin('https://shop.example', 'https://shop.example/x'));
  for (const origin of [null, 'null', 'https://shop.example.evil.example', 'http://shop.example']) {
    assert.equal(isOwnOrigin(origin, 'https://shop.example'), false);
  }
});
test('the limit is shared, counts each caller apart and opens again', async () => {
  const take = (bucket: string, now: number) => takeRequest(db, bucket, 2, 60_000, now);
  const answers = await Promise.all([1, 2, 3].map(() => take('a', 1000)));
  assert.equal(answers.filter((answer) => answer.ok).length, 2);
  assert.equal((await take('b', 1000)).ok, true);
  assert.equal((await take('a', 61_000)).ok, true);
});
