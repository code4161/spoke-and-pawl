import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { APPROVAL_TOKEN_META, issueApprovalToken } from '@tensorpass/aiconnect/approval-token';
import type { Database } from '../src/db/database.ts';
import { SCHEMA } from '../src/db/schema.ts';
import { seed } from '../src/domain/catalog.ts';
import { shopServer } from '../src/mcp/shopServer.ts';

const approvalKey = randomBytes(32);
let db: Database;
const lite = new PGlite();
after(() => lite.close());
before(async () => {
  await lite.exec(SCHEMA);
  db = lite as unknown as Database;
  await seed(db);
});

async function connect(customerId: string | null): Promise<Client> {
  const [near, far] = InMemoryTransport.createLinkedPair();
  await shopServer({ db, customerId, visitorId: null, approvalKey, siteUrl: 'https://shop.example' }).connect(far);
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(near);
  return client;
}
async function call(client: Client, name: string, args: Record<string, unknown>, token?: string) {
  const result = await client.callTool({
    name, arguments: args, ...(token ? { _meta: { [APPROVAL_TOKEN_META]: token } } : {}) });
  return { error: result.isError === true, text: (result.content as { text: string }[])[0]!.text };
}
const approve = (visitorId: string, args: Record<string, unknown>) =>
  issueApprovalToken({ toolName: 'place_order', arguments: args, visitorId, expiresAt: Date.now() + 60_000 }, approvalKey);

test('a visitor who is not signed in is offered only read only tools', async () => {
  const { tools } = await (await connect(null)).listTools();
  assert.deepEqual(tools.map((tool) => tool.name).sort(), ['check_fit', 'search_parts']);
  assert.ok(tools.every((tool) => tool.annotations?.readOnlyHint === true));
});
test('calling the order tool while signed out orders nothing', async () => {
  const args = { sku: 'CH-11', quantity: 1 };
  assert.equal((await call(await connect(null), 'place_order', args, approve('ana', args))).error, true);
  assert.equal((await db.query('select 1 from orders')).rows.length, 0);
});
test('search narrows by every word and hides the stock count', async () => {
  const hits = JSON.parse((await call(await connect(null), 'search_parts', { query: '11-speed chain' })).text);
  assert.deepEqual(hits.map((hit: { sku: string }) => hit.sku), ['CH-11']);
  assert.equal('stock' in hits[0], false);
});
test('the refund tool never refunds by itself', async () => {
  const answer = await call(await connect('ana'), 'request_refund', { orderId: crypto.randomUUID(), reason: 'worn' });
  assert.equal(answer.error, true);
  assert.equal((await db.query('select 1 from refund_requests')).rows.length, 0);
});
test('wildcards in a search are read as plain text', async () => {
  assert.equal((await call(await connect(null), 'search_parts', { query: '%' })).text, '[]');
});
test('a fit check reads the stored rules', async () => {
  const client = await connect(null);
  const verdict = async (bike: object) => JSON.parse((await call(client, 'check_fit', { sku: 'CS-MS12', bike })).text).verdict;
  assert.equal(await verdict({ speeds: 12, freehub: 'Micro Spline' }), 'fits');
  assert.equal(await verdict({ speeds: 12, freehub: 'XD' }), 'does_not_fit');
  assert.equal(await verdict({ speeds: 12 }), 'unknown');
});
test('inputs past their bounds are refused', async () => {
  const client = await connect(null);
  assert.equal((await call(client, 'search_parts', { query: 'x'.repeat(81) })).error, true);
  assert.equal((await call(client, 'search_parts', { query: '', limit: 26 })).error, true);
});
test('an order runs once, with a token for that order and customer', async () => {
  const client = await connect('ana');
  const args = { sku: 'CH-11', quantity: 2 };
  assert.equal((await call(client, 'place_order', args)).error, true);
  assert.equal((await call(client, 'place_order', args, approve('ben', args))).error, true);
  assert.equal((await call(client, 'place_order', { ...args, quantity: 3 }, approve('ana', args))).error, true);
  const token = approve('ana', args);
  const placed = await call(client, 'place_order', args, token);
  assert.equal(placed.error, false, placed.text);
  assert.equal(JSON.parse(placed.text).total_cents, 5800);
  assert.equal((await call(client, 'place_order', args, token)).error, true);
  assert.equal((await db.query('select 1 from orders')).rows.length, 1);
  assert.equal(JSON.parse((await call(await connect('ben'), 'list_my_orders', {})).text).length, 0);
});
