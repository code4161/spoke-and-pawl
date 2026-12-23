// Many people at once, on a real Postgres with many connections. Two pools stand for two server processes.
// Set TEST_DATABASE_URL to an empty database made for this test, or run scripts/test-postgres.sh.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { issueApprovalToken } from '@tensorpass/aiconnect/approval-token';
import { pooled } from '../src/db/pool.ts';
import { SCHEMA } from '../src/db/schema.ts';
import { book, cancelBooking } from '../src/domain/bookings.ts';
import { confirmedOrder } from '../src/domain/confirmedOrder.ts';
import { assign, results } from '../src/domain/measurement.ts';
import { placeOrder } from '../src/domain/orders.ts';
import { decideRefund, requestRefund } from '../src/domain/refunds.ts';
import { takeRequest } from '../src/server/rateLimit.ts';

const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'TEST_DATABASE_URL is not set';
const pools = url ? [pooled(url, 20), pooled(url, 20)] : [];
const db = (i: number) => pools[i % pools.length]!;
const times = <T>(n: number, work: (i: number) => Promise<T>) =>
  Promise.allSettled(Array.from({ length: n }, (_, i) => work(i)));
const won = (all: PromiseSettledResult<unknown>[]) => all.filter((one) => one.status === 'fulfilled').length;
// Every loser must lose for the shop's own reason. A deadlock or a lost connection fails the test.
function lostOnlyTo(all: PromiseSettledResult<unknown>[], ...reasons: string[]) {
  for (const one of all) {
    if (one.status === 'rejected') assert.ok(reasons.includes(one.reason.reason), String(one.reason.stack ?? one.reason));
  }
}
const part = (sku: string, stock: number) =>
  db(0).query('insert into parts values ($1, $2, $3, $4, $5)', [sku, sku, 1000, stock, '[]']);
const stockOf = async (sku: string) =>
  (await db(0).query<{ stock: number }>('select stock from parts where sku = $1', [sku])).rows[0]!.stock;
const count = async (sql: string, params: unknown[]) =>
  (await db(0).query<{ n: number }>(`select count(*)::int as n from ${sql}`, params)).rows[0]!.n;

before(async () => {
  if (!url) return;
  await db(0).query(SCHEMA);
  assert.equal(await count('parts', []), 0, 'the test database must be empty');
});
after(() => Promise.all(pools.map((pool) => pool.close())));

test('200 buyers, 20 parts: 20 are sold', { skip }, async () => {
  await part('RUSH', 20);
  const all = await times(200, (i) => placeOrder(db(i), { customerId: `c${i}`, requestKey: 'k', sku: 'RUSH', quantity: 1 }));
  lostOnlyTo(all, 'out_of_stock');
  assert.equal(won(all), 20);
  assert.equal(await stockOf('RUSH'), 0);
  assert.equal(await count('orders where sku = $1', ['RUSH']), 20);
});
test('one request sent 50 times at once makes one order', { skip }, async () => {
  await part('TWICE', 50);
  const all = await times(50, (i) => placeOrder(db(i), { customerId: 'ana', requestKey: 'same', sku: 'TWICE', quantity: 1 }));
  assert.equal(won(all), 50);
  assert.equal(new Set(all.map((one) => (one as PromiseFulfilledResult<{ id: string }>).value.id)).size, 1);
  assert.equal(await stockOf('TWICE'), 49);
});
test('one passkey approval used 30 times at once buys once', { skip }, async () => {
  await part('TOKEN', 30);
  const approvalKey = randomBytes(32), args = { sku: 'TOKEN', quantity: 1 };
  const token = issueApprovalToken({ toolName: 'place_order', arguments: args, visitorId: 'ben', expiresAt: Date.now() + 60_000 }, approvalKey);
  const all = await times(30, (i) => confirmedOrder({ db: db(i), customerId: 'ben', visitorId: null, approvalKey }, args, token));
  assert.equal(won(all), 1);
  assert.equal(await stockOf('TOKEN'), 29);
});
test('60 people want one hour: two get a bench, and a cancelled bench is given once', { skip }, async () => {
  const now = new Date('2027-03-01T08:00:00Z'), slot = new Date('2027-03-01T10:00:00Z');
  const all = await times(60, (i) => book(db(i), `w${i}`, slot, 'brakes', now));
  lostOnlyTo(all, 'full');
  assert.equal(won(all), 2);
  const first = all.findIndex((one) => one.status === 'fulfilled');
  const { id } = (all[first] as PromiseFulfilledResult<{ id: string }>).value;
  assert.equal(await cancelBooking(db(0), `w${first}`, id), true);
  const again = await times(30, (i) => book(db(i), `v${i}`, slot, 'brakes', now));
  lostOnlyTo(again, 'full');
  assert.equal(won(again), 1);
});
test('one person booking one hour 30 times at once gets one bench', { skip }, async () => {
  const now = new Date('2027-03-01T08:00:00Z');
  const all = await times(30, (i) => book(db(i), 'eva', new Date('2027-03-01T11:00:00Z'), 'gears', now));
  lostOnlyTo(all, 'already_booked');
  assert.equal(won(all), 1);
});
test('refunds asked and decided at the same moment settle once', { skip }, async () => {
  await part('BACK', 40);
  await Promise.all(Array.from({ length: 20 }, async (_, n) => {
    const customerId = `r${n}`;
    const order = await placeOrder(db(n), { customerId, requestKey: 'k', sku: 'BACK', quantity: 1 });
    const asked = await times(5, (i) => requestRefund(db(i), customerId, order.id, 'wrong size', Date.now() + 60_000));
    lostOnlyTo(asked, 'already_requested');
    assert.equal(won(asked), 1);
    const { id } = (asked.find((one) => one.status === 'fulfilled') as PromiseFulfilledResult<{ id: string }>).value;
    const mixed = await Promise.all([
      times(6, (i) => decideRefund(db(i), id, i % 2 ? 'approved' : 'refused', 'staff:kim')),
      times(4, (i) => requestRefund(db(i), customerId, order.id, 'again', Date.now() + 60_000)),
    ]);
    lostOnlyTo(mixed[0], 'not_waiting');
    lostOnlyTo(mixed[1], 'already_requested', 'no_such_order');
    assert.equal(won(mixed[0]), 1);
  }));
  assert.equal(await count(`orders o where sku = 'BACK' and (status = 'refunded') <> exists (
    select 1 from refund_requests r where r.order_id = o.id and r.status = 'approved')`, []), 0);
});
test('the request limit and the measurement group hold across processes', { skip }, async () => {
  const taken = await times(100, (i) => takeRequest(db(i), 'shared', 30, 60_000, 1_000_000));
  assert.equal(taken.filter((one) => one.status === 'fulfilled' && one.value.ok).length, 30);
  const key = randomBytes(32);
  const arms = await times(40, (i) => assign(db(i), 'one-visitor', key, i % 2));
  assert.equal(new Set(arms.map((one) => (one as PromiseFulfilledResult<string>).value)).size, 1);
  const { assistant, control } = await results(db(0));
  assert.equal(assistant.visitors + control.visitors, 1);
});
test('losing the database connections does not end the process', { skip }, async () => {
  const own = pooled(url!, 3);
  await Promise.all([1, 2, 3].map(() => own.query('select pg_sleep(0.05)')));
  const inUse = own.transaction((tx) => tx.query('select pg_sleep(5)'));
  const failed = assert.rejects(inUse, /terminat/i);
  await new Promise((done) => setTimeout(done, 200));
  await db(0).query(`select pg_terminate_backend(pid) from pg_stat_activity
    where datname = current_database() and pid <> pg_backend_pid()
      and (query like '%pg_sleep%')`);
  await failed;
  await new Promise((done) => setTimeout(done, 200));
  assert.equal((await own.query<{ n: number }>('select 1 as n')).rows[0]!.n, 1);
  await own.close();
});
