import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { ApprovalTokenError } from '@tensorpass/aiconnect/approval-token';
import { z } from 'zod';
import { book, BookingError, cancelBooking, openSlots, repairsOf } from '../domain/bookings.ts';
import { partOf, searchParts } from '../domain/catalog.ts';
import { confirmedOrder } from '../domain/confirmedOrder.ts';
import { checkFit } from '../domain/fit.ts';
import type { Bike } from '../domain/fit.ts';
import { OrderError, ordersOf } from '../domain/orders.ts';
import { assign, isBot, record, preview } from '../domain/measurement.ts';
import { decideRefund, refundState, RefundError, requestRefund, withdrawRefund } from '../domain/refunds.ts';
import type { ErrorCode } from '../i18n/messages.ts';
import { bike, shopServer } from '../mcp/shopServer.ts';
import { approveCall, confirm, confirmationOptions, purposeOf, register, registrationOptions } from './passkeys.ts';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Call } from './passkeys.ts';
import { takeRequest } from './rateLimit.ts';
import type { Runtime } from './runtime.ts';
import { isOwnOrigin, openSession, sealSession } from './session.ts';
import type { Session } from './session.ts';

export const COOKIE = 'shop-session';
const WEEK_S = 7 * 24 * 60 * 60;
const MAX_BODY = 16 * 1024;

// The code is worded on the page, in the visitor's language.
const refuse = (status: number, error: ErrorCode, headers = {}) => Response.json({ error }, { status, headers });
export const addressOf = (request: Request) => request.headers.get('x-real-ip')?.trim() || 'unknown';

export function sessionOf(request: Request, run: Runtime): Session | null {
  const pair = request.headers.get('cookie')?.split(/;\s*/).find((part) => part.startsWith(`${COOKIE}=`));
  return openSession(pair?.slice(COOKIE.length + 1), run.sessionKey);
}
export function cookieFor(session: Session, run: Runtime): string {
  const secure = run.siteUrl.startsWith('https:') ? '; Secure' : '';
  return `${COOKIE}=${sealSession(session, run.sessionKey)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${WEEK_S}${secure}`;
}
export const fresh = (id: string, role: Session['role'], visitor = id): Session => ({ id, visitor, role, expiresAt: Date.now() + WEEK_S * 1000 });

// Reads at most the limit, whatever length the request declares.
async function bodyOf(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks).toString('utf8');
    size += value.byteLength;
    if (size > MAX_BODY) { await reader.cancel(); return null; }
    chunks.push(value);
  }
}

export async function serveMcp(request: Request, run: Runtime, offer: 'account' | 'public' = 'account'): Promise<Response> {
  if (request.method !== 'POST') return refuse(405, 'not_allowed', { Allow: 'POST' });
  const limit = await takeRequest(run.db, `mcp:${addressOf(request)}`, 60);
  if (!limit.ok) return refuse(429, 'too_many_requests', { 'Retry-After': String(limit.retryAfterSeconds) });
  // A client with no Origin header is no browser, so it is served as signed out whatever cookie it sends.
  const own = isOwnOrigin(request.headers.get('origin'), run.siteUrl);
  if (request.headers.has('origin') && !own) return refuse(403, 'not_allowed');
  const body = await bodyOf(request);
  if (body === null) return refuse(413, 'bad_input');
  const session = own && offer === 'account' ? sessionOf(request, run) : null;
  const server = shopServer({
    db: run.db, customerId: session?.role === 'customer' ? session.id : null, visitorId: session?.visitor ?? null, approvalKey: run.approvalKey,
    siteUrl: run.siteUrl });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await server.connect(transport);
  return transport.handleRequest(new Request(request.url, { method: 'POST', headers: request.headers, body }));
}

// The first call of a page: gives the visitor an id and an arm. A bot gets neither, so it is never counted.
export async function serveVisit(request: Request, run: Runtime): Promise<Response> {
  if (!isOwnOrigin(request.headers.get('origin'), run.siteUrl)) return refuse(403, 'not_allowed');
  if (isBot(request.headers.get('user-agent'))) return Response.json({ arm: 'control', signedIn: false });
  const limit = await takeRequest(run.db, `visit:${addressOf(request)}`, 60);
  if (!limit.ok) return refuse(429, 'too_many_requests', { 'Retry-After': String(limit.retryAfterSeconds) });
  const session = sessionOf(request, run) ?? fresh(crypto.randomUUID(), 'visitor');
  if (await bodyOf(request) === '{"preview":true}') await preview(run.db, session.visitor);
  const arm = await assign(run.db, session.visitor, run.armKey, run.controlShare);
  return Response.json({ arm, signedIn: session.role === 'customer', staff: session.role === 'staff' }, { headers: { 'Set-Cookie': cookieFor(session, run) } });
}

type Step = (body: Record<string, unknown>, session: Session, run: Runtime) => Promise<Response>;
const SITE_NAME = 'Spoke & Pawl';
const siteOf = (run: Runtime) => ({ url: run.siteUrl, name: SITE_NAME });
function callOf(value: unknown): Call | null {
  const call = value as Call | null;
  return typeof call?.name === 'string' && typeof call.arguments === 'object' && call.arguments !== null
    && !Array.isArray(call.arguments) ? { name: call.name, arguments: call.arguments } : null;
}
const signIn = (id: string, visitor: string, run: Runtime) =>
  Response.json({ signedIn: true }, { headers: { 'Set-Cookie': cookieFor(fresh(id, 'customer', visitor), run) } });

const STEPS: Record<string, Step> = {
  'register-options': async (_body, session, run) =>
    Response.json(await registrationOptions(run.db, siteOf(run), session.id)),
  register: async (body, session, run) =>
    (await register(run.db, siteOf(run), session.id, body.response as RegistrationResponseJSON)
      ? signIn(session.id, session.visitor, run) : refuse(403, 'passkey_refused')),
  'sign-in-options': async (_body, session, run) =>
    Response.json(await confirmationOptions(run.db, siteOf(run), session.id, 'sign-in')),
  'sign-in': async (body, session, run) => {
    const id = await confirm(run.db, siteOf(run), session.id, 'sign-in', body.response as AuthenticationResponseJSON);
    return id ? signIn(id, session.visitor, run) : refuse(403, 'passkey_refused');
  },
  // A new id, so an account made after this one is another person's. The visitor id stays with the browser.
  'sign-out': async (_body, session, run) => Response.json({ signedIn: false },
    { headers: { 'Set-Cookie': cookieFor(fresh(crypto.randomUUID(), 'visitor', session.visitor), run) } }),
  'approve-options': async (body, session, run) => {
    const call = callOf(body.call);
    if (!call || session.role !== 'customer') return refuse(403, 'signed_out');
    return Response.json(await confirmationOptions(run.db, siteOf(run), session.id, purposeOf(call)));
  },
  approve: async (body, session, run) => {
    const call = callOf(body.call);
    if (!call || session.role !== 'customer') return refuse(403, 'signed_out');
    const token = await approveCall(run.db, siteOf(run), session.id, call, body.response as AuthenticationResponseJSON,
      run.approvalKey);
    return token ? Response.json({ token }) : refuse(403, 'passkey_refused');
  },
};

export async function servePasskey(request: Request, step: string, run: Runtime): Promise<Response> {
  if (!isOwnOrigin(request.headers.get('origin'), run.siteUrl)) return refuse(403, 'not_allowed');
  const work = Object.hasOwn(STEPS, step) ? STEPS[step] : undefined;
  if (!work) return refuse(404, 'not_allowed');
  const limit = await takeRequest(run.db, `passkey:${addressOf(request)}`, 30);
  if (!limit.ok) return refuse(429, 'too_many_requests', { 'Retry-After': String(limit.retryAfterSeconds) });
  const session = sessionOf(request, run);
  if (!session) return refuse(401, 'signed_out');
  const raw = await bodyOf(request);
  if (raw === null) return refuse(413, 'bad_input');
  try {
    const body: unknown = JSON.parse(raw || '{}');
    if (typeof body !== 'object' || body === null) return refuse(400, 'bad_input');
    return await work(body as Record<string, unknown>, session, run);
  } catch (error) {
    console.error('passkey step failed', step, error instanceof Error ? error.message : error);
    return refuse(400, 'passkey_refused');
  }
}

// What the page alone can see. An order or a booking is recorded where it happens, on the server.
export async function serveTrack(request: Request, run: Runtime): Promise<Response> {
  if (!isOwnOrigin(request.headers.get('origin'), run.siteUrl)) return refuse(403, 'not_allowed');
  const session = sessionOf(request, run);
  const limit = await takeRequest(run.db, `track:${addressOf(request)}`, 60);
  const kind = await bodyOf(request);
  if (session && limit.ok && (kind === 'chat_opened' || kind === 'question_sent')) {
    await record(run.db, session.visitor, kind);
  }
  return new Response(null, { status: 204 });
}

const same = (a: string, b: string) => timingSafeEqual(
  createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
const uuid = (value: unknown) => typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value) ? value : null;

const REFUND_STEPS: Record<string, Step> = {
  request: async (body, session, run) => {
    const call = callOf(body.call), orderId = uuid(call?.arguments.orderId);
    if (session.role !== 'customer' || call?.name !== 'request_refund' || !orderId) return refuse(403, 'not_allowed');
    const reason = String(call.arguments.reason ?? '').slice(0, 300);
    return Response.json({ ...await requestRefund(run.db, session.id, orderId, reason, Number(body.expiresAt)),
      approver: 'the workshop manager' });
  },
  state: async (body, session, run) => {
    const id = uuid(body.id);
    return id ? Response.json({ state: await refundState(run.db, id, session.id) }) : refuse(400, 'not_allowed');
  },
  withdraw: async (body, session, run) => {
    const id = uuid(body.id);
    if (!id) return refuse(400, 'not_allowed');
    await withdrawRefund(run.db, id, session.id);
    return Response.json({ state: 'withdrawn' });
  },
  'staff-sign-in': async (body, session, run) => {
    // Counted on its own, before the check, so a refusal cannot undo the count.
    const tries = await takeRequest(run.db, 'staff-sign-in', 10, 15 * 60_000);
    if (!tries.ok) return refuse(429, 'too_many_requests');
    if (!run.staffCode || !same(String(body.code ?? ''), run.staffCode)) return refuse(403, 'wrong_code');
    return Response.json({ staff: true },
      { headers: { 'Set-Cookie': cookieFor(fresh(`staff:${session.id}`, 'staff', session.visitor), run) } });
  },
  waiting: async (_body, session, run) => (session.role !== 'staff' ? refuse(403, 'not_allowed') : Response.json(
    (await run.db.query(`select r.id, r.reason, r.expires_at, o.sku, o.quantity, o.total_cents from refund_requests r
      join orders o on o.id = r.order_id where r.status = 'waiting' and r.expires_at > now() and $1 <> 'staff:' || r.customer_id
      order by r.expires_at limit 50`, [session.id])).rows)),
  decide: async (body, session, run) => {
    const id = uuid(body.id);
    if (session.role !== 'staff' || !id) return refuse(403, 'not_allowed');
    if (body.decision !== 'approved' && body.decision !== 'refused') return refuse(400, 'bad_input');
    await decideRefund(run.db, id, body.decision, session.id);
    return Response.json({ state: body.decision });
  },
};

const part = z.object({ sku: z.string().min(1).max(40), quantity: z.number().int().min(1).max(10) }).strict();
const repair = z.object({ slot: z.string().datetime(), note: z.string().max(300) }).strict();
const fit = z.object({ bike }).strict();

// The shop's own forms, for every visitor with or without the assistant.
const SHOP_STEPS: Record<string, Step> = {
  fit: async (body, session, run) => {
    const known = fit.parse(body).bike as Bike;
    await record(run.db, session.visitor, 'fit_checked', 'form');
    const found = (await searchParts(run.db, '', false, 25)).map((item) => ({
      sku: item.sku, name: item.name, priceCents: item.price_cents, inStock: item.stock > 0,
      verdict: checkFit(item.rules, known).verdict }));
    return Response.json(found.filter((item) => item.verdict === 'fits'));
  },
  quote: async (body, _session, run) => {
    const { sku, quantity } = part.parse(body.order);
    const found = await partOf(run.db, sku);
    return found ? Response.json({ sku, name: found.name, priceCents: found.price_cents, totalCents: found.price_cents * quantity }) : refuse(404, 'unknown_part');
  },
  order: async (body, session, run) => {
    if (session.role !== 'customer') return refuse(403, 'signed_out');
    const args = part.parse(body.order);
    return Response.json(await confirmedOrder({ db: run.db, customerId: session.id, visitorId: session.visitor,
      approvalKey: run.approvalKey }, args, String(body.token ?? '')));
  },
  orders: async (_body, session, run) =>
    Response.json(session.role === 'customer' ? await ordersOf(run.db, session.id) : []),
  slots: async (_body, _session, run) => Response.json(await openSlots(run.db)),
  repairs: async (_body, session, run) =>
    Response.json(session.role === 'customer' ? await repairsOf(run.db, session.id) : []),
  cancel: async (body, session, run) => {
    const id = uuid(body.id);
    if (session.role !== 'customer' || !id) return refuse(403, 'not_allowed');
    return await cancelBooking(run.db, session.id, id) ? Response.json({ cancelled: true }) : refuse(409, 'not_waiting');
  },
  book: async (body, session, run) => {
    if (session.role !== 'customer') return refuse(403, 'signed_out');
    const { slot, note } = repair.parse(body);
    const booking = await book(run.db, session.id, new Date(slot), note);
    await record(run.db, session.visitor, 'booking_made', booking.id);
    return Response.json(booking);
  },
};
export const serveShop = (request: Request, step: string, run: Runtime) => serveSteps(SHOP_STEPS, 'shop', request, step, run);
export const serveRefund = (request: Request, step: string, run: Runtime) => serveSteps(REFUND_STEPS, 'refund', request, step, run);

async function serveSteps(steps: Record<string, Step>, name: string, request: Request, step: string, run: Runtime): Promise<Response> {
  if (!isOwnOrigin(request.headers.get('origin'), run.siteUrl)) return refuse(403, 'not_allowed');
  const work = Object.hasOwn(steps, step) ? steps[step] : undefined;
  const session = sessionOf(request, run);
  if (!work || !session) return refuse(work ? 401 : 404, 'not_allowed');
  const limit = await takeRequest(run.db, `${name}:${addressOf(request)}`, 60);
  if (!limit.ok) return refuse(429, 'too_many_requests', { 'Retry-After': String(limit.retryAfterSeconds) });
  const raw = await bodyOf(request);
  if (raw === null) return refuse(413, 'bad_input');
  let body: unknown;
  try { body = JSON.parse(raw || '{}'); } catch { return refuse(400, 'bad_input'); }
  if (typeof body !== 'object' || body === null) return refuse(400, 'bad_input');
  try {
    return await work(body as Record<string, unknown>, session, run);
  } catch (error) {
    if (error instanceof RefundError) return refuse(409, error.reason);
    if (error instanceof OrderError) return refuse(409, error.reason);
    if (error instanceof BookingError) return refuse(409, error.reason);
    if (error instanceof ApprovalTokenError) return refuse(403, 'confirmation_invalid');
    if (error instanceof z.ZodError) return refuse(400, 'bad_input');
    throw error;
  }
}
