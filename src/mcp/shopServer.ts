// The shop's MCP server for one request. A visitor who is not signed in gets the read only tools alone. Anyone can
// call this server without the page, so every input is bounded and every right is checked here.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { APPROVAL_TOKEN_META, ApprovalTokenError } from '@tensorpass/aiconnect/approval-token';
import { z } from 'zod';
import type { Database } from '../db/database.ts';
import { partOf, searchParts } from '../domain/catalog.ts';
import type { Part } from '../domain/catalog.ts';
import { checkFit, CHOICES, PROPERTIES } from '../domain/fit.ts';
import type { Bike } from '../domain/fit.ts';
import { book, BookingError, cancelBooking, repairsOf } from '../domain/bookings.ts';
import { record } from '../domain/measurement.ts';
import { confirmedOrder } from '../domain/confirmedOrder.ts';
import { OrderError, ordersOf } from '../domain/orders.ts';

export interface ShopContext { db: Database; customerId: string | null; visitorId: string | null; approvalKey: Buffer; siteUrl: string }

const text = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value) }] });
const refusal = (reason: string) => ({ isError: true, content: [{ type: 'text' as const, text: reason }] });
const READ = { readOnlyHint: true, openWorldHint: false };
const sku = z.string().min(1).max(40).describe('The part\'s sku, from search_parts.');

export const bike = z.object({
  speeds: z.number().int().min(1).max(14).optional().describe(PROPERTIES.speeds),
  freehub: z.enum(CHOICES.freehub).optional().describe(PROPERTIES.freehub),
  bbShell: z.enum(CHOICES.bbShell).optional().describe(PROPERTIES.bbShell),
  brakeMount: z.enum(CHOICES.brakeMount).optional().describe(PROPERTIES.brakeMount),
  rimDiameterMm: z.number().int().min(200).max(700).optional().describe(PROPERTIES.rimDiameterMm),
  maxTyreMm: z.number().min(15).max(130).optional().describe(PROPERTIES.maxTyreMm),
}).strict().describe('What is known of the bike. Leave out every value nobody has confirmed.');

export const REFUSALS: Record<OrderError['reason'], string> = {
  unknown_part: 'No part has this sku. Search again.',
  out_of_stock: 'The shop does not have that many in stock. Nothing was ordered.',
  bad_quantity: 'Order between 1 and 10.',
  key_reused: 'This approval was already used for another order.',
  too_many_attempts: 'Too many failed orders. Try again in 10 minutes.',
};

export function shopServer({ db, customerId, visitorId, approvalKey, siteUrl }: ShopContext): McpServer {
  const server = new McpServer({ name: 'spoke-and-pawl', version: '0.1.0' });
  const shown = (part: Part) => ({
    sku: part.sku, name: part.name, priceCents: part.price_cents, inStock: part.stock > 0,
    url: new URL(`/parts/${encodeURIComponent(part.sku)}`, siteUrl).href,
  });

  server.registerTool('search_parts', {
    title: 'Search parts',
    description: 'Search the shop by words of a part\'s name. Returns [] when nothing matches: try fewer words. '
      + 'A result is not proof of fit, so call check_fit before recommending a part.',
    inputSchema: {
      query: z.string().max(80).describe('Such as "11-speed chain". Empty lists the range.'),
      inStock: z.boolean().default(false).describe('Set true only when the visitor needs it now.'),
      limit: z.number().int().min(1).max(25).default(12).describe('How many parts to return.'),
    },
    annotations: READ,
  }, async (args) => text((await searchParts(db, args.query, args.inStock, args.limit)).map(shown)));

  server.registerTool('check_fit', {
    title: 'Check the fit',
    description: 'Check one part against what is known of the visitor\'s bike. Send only values the visitor gave or a '
      + 'photo clearly shows. On "unknown", ask for the measurements in measureNext. Never say a part fits unless the '
      + 'verdict is "fits".',
    inputSchema: { sku, bike },
    annotations: READ,
  }, async (args) => {
    const part = await partOf(db, args.sku);
    if (part && visitorId) await record(db, visitorId, 'fit_checked', part.sku);
    return part ? text({ part: shown(part), ...checkFit(part.rules, args.bike as Bike) }) : refusal(REFUSALS.unknown_part);
  });

  if (customerId === null) return server;

  server.registerTool('list_my_orders', {
    title: 'My orders', description: 'List the signed in customer\'s own orders, newest first.', annotations: READ,
  }, async () => text(await ordersOf(db, customerId)));

  server.registerTool('place_order', {
    title: 'Place an order',
    description: 'Order one part for the signed in customer. Call it only when the customer asks to buy.',
    inputSchema: { sku, quantity: z.number().int().min(1).max(10).describe('How many the customer asked for.') },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, async (args, extra) => {
    const token = extra._meta?.[APPROVAL_TOKEN_META];
    if (typeof token !== 'string') return refusal('This order needs the customer\'s confirmation.');
    try {
      return text(await confirmedOrder({ db, customerId, visitorId, approvalKey }, args, token));
    } catch (error) {
      if (error instanceof OrderError) return refusal(REFUSALS[error.reason]);
      if (error instanceof ApprovalTokenError) return refusal('The confirmation is not valid for this order. Nothing was ordered.');
      throw error;
    }
  });

  server.registerTool('request_refund', {
    title: 'Ask for a refund',
    description: 'Ask the workshop manager to refund one of the customer\'s orders. Call it only when the customer asks.',
    inputSchema: {
      orderId: z.string().uuid().describe('The order\'s id, from list_my_orders.'),
      reason: z.string().min(1).max(300).describe('The customer\'s own reason.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async () => refusal('A refund waits for the workshop manager. Nothing was refunded.'));

  server.registerTool('book_repair', {
    title: 'Book a repair',
    description: 'Book a workshop bench for the signed in customer. Repairs start on the hour, 09:00 to 16:00 UTC, '
      + 'Monday to Saturday, up to 30 days ahead. Call it only when the customer agreed to the time.',
    inputSchema: {
      slot: z.string().datetime().describe('The start in UTC, such as 2027-01-05T10:00:00Z.'),
      note: z.string().max(300).default('').describe('What needs repair, in the customer\'s words.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const booking = await book(db, customerId, new Date(args.slot), args.note);
      if (visitorId) await record(db, visitorId, 'booking_made', booking.id);
      return text(booking);
    } catch (error) {
      if (!(error instanceof BookingError)) throw error;
      return refusal({ bad_slot: 'The workshop is not open then.', full: 'Both benches are taken then.',
        already_booked: 'The customer already has a booking then.' }[error.reason]);
    }
  });

  server.registerTool('list_my_repairs', {
    title: 'My repairs', description: 'List the signed in customer\'s coming repairs, soonest first, with the id cancel_repair needs.', annotations: READ,
  }, async () => text(await repairsOf(db, customerId)));

  server.registerTool('cancel_repair', {
    title: 'Cancel a repair', description: 'Cancel one of the customer\'s own bookings, when they ask.',
    inputSchema: { bookingId: z.string().uuid().describe('The booking\'s id, from book_repair or list_my_repairs.') },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  }, async (args) => (await cancelBooking(db, customerId, args.bookingId)
    ? text({ cancelled: true }) : refusal('No such booking.')));
  return server;
}
