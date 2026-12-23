import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { issueApprovalToken, verifyApprovalToken } from '@tensorpass/aiconnect/approval-token';
import type { Database } from '../src/db/database.ts';
import { SCHEMA } from '../src/db/schema.ts';
import { tokenStore } from '../src/db/tokenStore.ts';
import { ordersOf, placeOrder } from '../src/domain/orders.ts';

const open: PGlite[] = [];
after(() => Promise.all(open.map((db) => db.close())));

async function shop(stock = 5): Promise<Database> {
  const db = new PGlite();
  open.push(db);
  await db.exec(SCHEMA);
  await db.query('insert into parts values ($1, $2, $3, $4, $5)', ['CS-11', 'Cassette', 4500, stock, '[]']);
  return db as unknown as Database;
}
const order = (requestKey: string, more = {}) => ({ customerId: 'ana', requestKey, sku: 'CS-11', quantity: 1, ...more });
const stockOf = async (db: Database) =>
  (await db.query<{ stock: number }>('select stock from parts')).rows[0]!.stock;

test('the same request placed twice makes one order', async () => {
  const db = await shop();
  const [first, second] = await Promise.all([placeOrder(db, order('a')), placeOrder(db, order('a'))]);
  assert.equal(first.id, second.id);
  assert.equal(await stockOf(db), 4);
});
test('the last part is sold once', async () => {
  const db = await shop(1);
  const results = await Promise.allSettled(['a', 'b', 'c'].map((key) => placeOrder(db, order(key))));
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(await stockOf(db), 0);
});
test('a failed order can be retried with its own key once stock returns', async () => {
  const db = await shop(0);
  await assert.rejects(placeOrder(db, order('a')), { reason: 'out_of_stock' });
  await db.query('update parts set stock = 1');
  assert.equal((await placeOrder(db, order('a'))).total_cents, 4500);
});
test('a key used again for another order is refused', async () => {
  const db = await shop();
  await placeOrder(db, order('a'));
  await assert.rejects(placeOrder(db, order('a', { quantity: 2 })), { reason: 'key_reused' });
});
test('failed attempts survive the rejection and reach the limit', async () => {
  const db = await shop();
  for (let i = 0; i < 10; i += 1) {
    await assert.rejects(placeOrder(db, order(`x${i}`, { sku: 'NONE' })), { reason: 'unknown_part' });
  }
  await assert.rejects(placeOrder(db, order('good')), { reason: 'too_many_attempts' });
});
test('a customer reads only their own orders', async () => {
  const db = await shop();
  await placeOrder(db, order('a'));
  assert.equal((await ordersOf(db, 'ben')).length, 0);
});
test('an approval token is spent once and only for its own call and customer', async () => {
  const store = tokenStore(await shop());
  const key = randomBytes(32);
  const call = { toolName: 'request_refund', arguments: { orderId: '1' }, visitorId: 'ana' };
  const issue = () => issueApprovalToken({ ...call, expiresAt: Date.now() + 60_000 }, key);
  await assert.rejects(verifyApprovalToken(issue(), { ...call, visitorId: 'ben' }, { key, store }));
  await assert.rejects(verifyApprovalToken(issue(), { ...call, arguments: { orderId: '2' } }, { key, store }));
  const token = issue();
  await verifyApprovalToken(token, call, { key, store });
  await assert.rejects(verifyApprovalToken(token, call, { key, store }));
});
