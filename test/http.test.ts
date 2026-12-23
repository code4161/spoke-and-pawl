import assert from 'node:assert/strict';
import { createHash, createSign, generateKeyPairSync, randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { APPROVAL_TOKEN_META } from '@tensorpass/aiconnect/approval-token';
import type { Database } from '../src/db/database.ts';
import { SCHEMA } from '../src/db/schema.ts';
import { seed } from '../src/domain/catalog.ts';
import { cookieFor, serveMcp, servePasskey, serveRefund, serveShop, serveTrack, serveVisit, sessionOf } from '../src/server/http.ts';
import { shareOf } from '../src/server/runtime.ts';
import type { Runtime } from '../src/server/runtime.ts';

const ORIGIN = 'http://localhost:4610';
const PHONE = 'Mozilla/5.0 (iPhone) Safari/604.1';
const lite = new PGlite();
let run: Runtime;
before(async () => {
  await lite.exec(SCHEMA);
  const db = lite as unknown as Database;
  await seed(db);
  run = { db, siteUrl: ORIGIN, sessionKey: randomBytes(32), approvalKey: randomBytes(32), armKey: randomBytes(32), staffCode: 'right-code', controlShare: 0.2 };
});
after(() => lite.close());

let caller = 0;
const post = (path: string, body: unknown, headers: Record<string, string> = {}) => new Request(`${ORIGIN}${path}`, {
  method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
  headers: { origin: ORIGIN, 'content-type': 'application/json', accept: 'application/json, text/event-stream',
    'user-agent': PHONE, 'x-real-ip': `10.0.0.${caller}`, ...headers } });
const rpc = (method: string, params: object = {}) => ({ jsonrpc: '2.0', id: 1, method, params });
const answerOf = async (response: Response) => JSON.parse((await response.text()).split('data: ')[1]!);
const cookieOf = (response: Response) => response.headers.get('set-cookie')!.split(';')[0]!;
const toolsFor = async (headers: Record<string, string>) =>
  (await answerOf(await serveMcp(post('/api/mcp', rpc('tools/list'), headers), run))).result.tools
    .map((tool: { name: string }) => tool.name);

// A software passkey that signs as an authenticator does.
const cbor = (value: unknown): Buffer => {
  const head = (major: number, n: number) => (n < 24 ? Buffer.from([major << 5 | n])
    : n < 256 ? Buffer.from([major << 5 | 24, n]) : Buffer.from([major << 5 | 25, n >> 8, n & 255]));
  if (typeof value === 'number') return value < 0 ? head(1, -1 - value) : head(0, value);
  if (typeof value === 'string') return Buffer.concat([head(3, Buffer.byteLength(value)), Buffer.from(value)]);
  if (Buffer.isBuffer(value)) return Buffer.concat([head(2, value.length), value]);
  const pairs = [...(value as Map<unknown, unknown>)];
  return Buffer.concat([head(5, pairs.length), ...pairs.flatMap(([k, v]) => [cbor(k), cbor(v)])]);
};
function passkey() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' });
  const id = randomBytes(16);
  const client = (type: string, challenge: string) => Buffer.from(JSON.stringify({ type, challenge, origin: ORIGIN }));
  const data = (flags: number, count: number, rest = Buffer.alloc(0)) => Buffer.concat([
    createHash('sha256').update('localhost').digest(), Buffer.from([flags, 0, 0, 0, count]), rest]);
  const base = { id: id.toString('base64url'), rawId: id.toString('base64url'), type: 'public-key', clientExtensionResults: {} };
  let count = 0;
  return {
    create(challenge: string) {
      const cose = cbor(new Map<unknown, unknown>([[1, 2], [3, -7], [-1, 1],
        [-2, Buffer.from(jwk.x!, 'base64url')], [-3, Buffer.from(jwk.y!, 'base64url')]]));
      const auth = data(0x45, 0, Buffer.concat([Buffer.alloc(16), Buffer.from([0, 16]), id, cose]));
      const attestation = cbor(new Map<unknown, unknown>([['fmt', 'none'], ['attStmt', new Map()], ['authData', auth]]));
      return { ...base, response: { clientDataJSON: client('webauthn.create', challenge).toString('base64url'),
        attestationObject: attestation.toString('base64url') } };
    },
    get(challenge: string) {
      count += 1;
      const clientData = client('webauthn.get', challenge), auth = data(0x05, count);
      const signature = createSign('sha256').update(auth)
        .update(createHash('sha256').update(clientData).digest()).sign(privateKey);
      return { ...base, response: { clientDataJSON: clientData.toString('base64url'),
        authenticatorData: auth.toString('base64url'), signature: signature.toString('base64url') } };
    },
  };
}
const step = (name: string, body: object, cookie: string) => servePasskey(post(`/api/passkey/${name}`, body, { cookie }), name, run);
async function customer() {
  caller += 1;
  const visitor = cookieOf(await serveVisit(post('/api/visit', {}), run));
  const key = passkey();
  const { challenge } = await (await step('register-options', {}, visitor)).json();
  const done = await step('register', { response: key.create(challenge) }, visitor);
  assert.equal(done.status, 200, await done.clone().text());
  return { key, cookie: cookieOf(done), visitor };
}

test('another site cannot use a customer\'s cookie', async () => {
  caller += 1;
  const cookie = cookieFor({ id: 'ana', visitor: 'v', role: 'customer', expiresAt: Date.now() + 60_000 }, run).split(';')[0]!;
  assert.ok((await toolsFor({ cookie })).includes('place_order'));
  assert.equal((await serveMcp(post('/api/mcp', rpc('tools/list'), { cookie, origin: 'https://evil.example' }), run)).status, 403);
  const bare = post('/api/mcp', rpc('tools/list'), { cookie });
  bare.headers.delete('origin');
  assert.equal((await answerOf(await serveMcp(bare, run))).result.tools.length, 2);
});
test('a large body, a GET and a burst are refused', async () => {
  caller += 1;
  assert.equal((await serveMcp(post('/api/mcp', 'x'.repeat(17_000)), run)).status, 413);
  assert.equal((await serveMcp(new Request(`${ORIGIN}/api/mcp`), run)).status, 405);
  const codes = await Promise.all(Array.from({ length: 65 }, async () =>
    (await serveMcp(post('/api/mcp', rpc('tools/list')), run)).status));
  assert.equal(codes.filter((code) => code === 429).length, 6);
});
test('the control share is a number from 0 to 1', () => {
  assert.deepEqual([shareOf(undefined), shareOf('0'), shareOf('0.5')], [0.2, 0, 0.5]);
  for (const wrong of ['2', '-1', 'none']) assert.throws(() => shareOf(wrong));
});
test('a bot is not counted as a visitor', async () => {
  caller += 1;
  const count = async () => (await run.db.query('select 1 from visitors')).rows.length;
  const earlier = await count();
  const response = await serveVisit(post('/api/visit', {}, { 'user-agent': 'Googlebot/2.1' }), run);
  assert.equal(response.headers.has('set-cookie'), false);
  assert.equal(await count(), earlier);
});
test('a passkey signs a customer up, in again, and confirms one exact order', async () => {
  const { key, cookie, visitor } = await customer();
  const again = await (await step('sign-in-options', {}, visitor)).json();
  assert.equal((await step('sign-in', { response: key.get(again.challenge) }, visitor)).status, 200);
  const call = { name: 'place_order', arguments: { sku: 'CH-11', quantity: 1 } };
  const ask = async (asked: object) => (await (await step('approve-options', { call: asked }, cookie)).json()).challenge;
  // The passkey answered for one order, so it cannot confirm a larger one.
  const larger = { ...call, arguments: { sku: 'CH-11', quantity: 9 } };
  assert.notEqual((await step('approve', { call: larger, response: key.get(await ask(call)) }, cookie)).status, 200);
  const refund = { name: 'request_refund', arguments: { orderId: '1' } };
  assert.equal((await step('approve', { call: refund, response: key.get(await ask(refund)) }, cookie)).status, 403);
  const response = key.get(await ask(call));
  const { token } = await (await step('approve', { call, response }, cookie)).json();
  assert.notEqual((await step('approve', { call, response }, cookie)).status, 200);
  const placed = await answerOf(await serveMcp(post('/api/mcp', rpc('tools/call',
    { ...call, _meta: { [APPROVAL_TOKEN_META]: token } }), { cookie }), run));
  assert.equal(placed.result.isError ?? false, false, JSON.stringify(placed));
});
test('the public address offers a signed in customer the two public tools alone', async () => {
  const { cookie } = await customer();
  const names = async (offer: 'account' | 'public') => (await answerOf(await serveMcp(post('/api/mcp', rpc('tools/list'), { cookie }), run, offer)))
    .result.tools.map((tool: { name: string }) => tool.name).sort();
  assert.equal((await names('account')).length, 8);
  assert.deepEqual(await names('public'), ['check_fit', 'search_parts']);
  const tried = await answerOf(await serveMcp(post('/api/mcp', rpc('tools/call', { name: 'list_my_orders', arguments: {} }), { cookie }), run, 'public'));
  assert.ok(tried.error || tried.result.isError);
});
test('one customer\'s passkey cannot confirm for another', async () => {
  const ana = await customer(), ben = await customer();
  const call = { name: 'place_order', arguments: { sku: 'CH-12', quantity: 1 } };
  const { challenge } = await (await step('approve-options', { call }, ben.cookie)).json();
  assert.equal((await step('approve', { call, response: ana.key.get(challenge) }, ben.cookie)).status, 403);
});

test('signing in to an account from another browser keeps the browser\'s own arm', async () => {
  const { key } = await customer();
  caller += 1;
  const first = await serveVisit(post('/api/visit', {}), run);
  const cookie = cookieOf(first), { arm } = await first.json();
  const before = (await run.db.query('select 1 from visitors')).rows.length;
  const { challenge } = await (await step('sign-in-options', {}, cookie)).json();
  const signedIn = cookieOf(await step('sign-in', { response: key.get(challenge) }, cookie));
  assert.equal((await (await serveVisit(post('/api/visit', {}, { cookie: signedIn }), run)).json()).arm, arm);
  assert.equal((await run.db.query('select 1 from visitors')).rows.length, before);
});
test('a refund goes from the customer to staff, and nobody else can decide it', async () => {
  const { cookie } = await customer();
  const id = sessionOf(post('/', {}, { cookie }), run)!.id;
  const order = (await run.db.query<{ id: string }>(`insert into orders (customer_id, request_key, sku, quantity, total_cents)
    values ($1, 'k', 'CH-11', 1, 2900) returning id`, [id])).rows[0]!;
  const go = (name: string, body: object, as: string) => serveRefund(post(`/api/refund/${name}`, body, { cookie: as }), name, run);
  const call = { name: 'request_refund', arguments: { orderId: order.id, reason: 'worn' } };
  const ticket = await (await go('request', { call, expiresAt: Date.now() + 60_000 }, cookie)).json();
  assert.equal((await go('decide', { id: ticket.id, decision: 'approved' }, cookie)).status, 403);
  assert.equal((await go('waiting', {}, cookie)).status, 403);
  assert.equal((await go('staff-sign-in', { code: 'wrong' }, cookie)).status, 403);
  // The same browser signed in as staff is still the person who asked.
  const self = cookieOf(await go('staff-sign-in', { code: 'right-code' }, cookie));
  assert.equal((await go('decide', { id: ticket.id, decision: 'approved' }, self)).status, 409);
  const other = cookieOf(await go('staff-sign-in', { code: 'right-code' }, cookieOf(await serveVisit(post('/api/visit', {}), run))));
  assert.equal((await (await go('waiting', {}, other)).json()).length, 1);
  assert.equal((await go('decide', { id: ticket.id, decision: 'approved' }, other)).status, 200);
  assert.equal((await (await go('state', { id: ticket.id }, cookie)).json()).state, 'approved');
  const codes: number[] = [];
  for (let i = 0; i < 10; i += 1) codes.push((await go('staff-sign-in', { code: 'wrong' }, cookie)).status);
  assert.equal(codes.at(-1), 429);
});
test('the page cannot report an order it did not make', async () => {
  const { cookie } = await customer();
  await serveTrack(post('/api/track', 'order_placed', { cookie }), run);
  await serveTrack(post('/api/track', 'chat_opened', { cookie }), run);
  const kinds = (await run.db.query<{ kind: string }>('select kind from events where visitor_id = $1',
    [sessionOf(post('/', {}, { cookie }), run)!.visitor])).rows.map((row) => row.kind);
  assert.deepEqual(kinds, ['chat_opened']);
});

test('the price on an approval card is the shop\'s own', async () => {
  const { cookie } = await customer();
  const quote = (order: object) => serveShop(post('/api/shop/quote', { order }, { cookie }), 'quote', run);
  assert.deepEqual(await (await quote({ sku: 'CH-12', quantity: 2 })).json(),
    { sku: 'CH-12', name: '12-speed chain', priceCents: 3900, totalCents: 7800 });
  assert.equal((await quote({ sku: 'NONE', quantity: 1 })).status, 404);
  assert.notEqual((await quote({ sku: 'CH-12', quantity: 0 })).status, 200);
});

test('the preview link always shows the assistant and leaves the comparison', async () => {
  const everyone = { ...run, controlShare: 1 };
  const counted = async () => (await run.db.query<{ n: number }>('select count(*)::int as n from visitors where not previewed')).rows[0]!.n;
  const first = await serveVisit(post('/api/visit', {}, { 'x-real-ip': '10.9.9.9' }), everyone);
  const cookie = cookieOf(first), before = await counted();
  assert.equal((await first.json()).arm, 'control');
  const shown = await serveVisit(post('/api/visit', { preview: true }, { cookie, 'x-real-ip': '10.9.9.9' }), everyone);
  assert.equal((await shown.json()).arm, 'assistant');
  assert.equal(await counted(), before - 1);
  assert.equal((await (await serveVisit(post('/api/visit', {}, { cookie, 'x-real-ip': '10.9.9.9' }), everyone)).json()).arm, 'assistant', 'and it stays');
});

test('signing out closes the account and keeps the browser\'s own visitor id', async () => {
  const { cookie } = await customer();
  const left = cookieOf(await step('sign-out', {}, cookie));
  const [before, after] = [cookie, left].map((value) => sessionOf(post('/', {}, { cookie: value }), run)!);
  assert.equal(after!.role, 'visitor');
  assert.equal(after!.visitor, before!.visitor);
  assert.notEqual(after!.id, before!.id, 'the next account on this browser is another one');
  assert.equal((await toolsFor({ cookie: left })).length, 2);
});
