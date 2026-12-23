// Passkeys for the shop's accounts and for confirming an order. A challenge serves once and is bound to its purpose:
// one made for an order names that exact order, so a passkey's answer cannot confirm a different one.
import { createHash } from 'node:crypto';
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
} from '@simplewebauthn/server';
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { issueApprovalToken } from '@tensorpass/aiconnect/approval-token';
import type { Database } from '../db/database.ts';

export interface Site { url: string; name: string }
export interface Call { name: string; arguments: Record<string, unknown> }
// A refund is absent on purpose: it waits for staff, and a passkey alone must never approve it.
const CONFIRMED_BY_PASSKEY = new Set(['place_order']);
const rpID = (site: Site) => new URL(site.url).hostname;
const origin = (site: Site) => new URL(site.url).origin;

function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)]));
}
export const purposeOf = (call: Call): string =>
  `call:${createHash('sha256').update(JSON.stringify([call.name, sorted(call.arguments)])).digest('hex')}`;

async function keep(db: Database, challenge: string, customerId: string, purpose: string): Promise<void> {
  await db.query(`insert into challenges values ($1, $2, $3, now() + interval '5 minutes')`,
    [challenge, customerId, purpose]);
}
// Deleting is the spending: only the request that removed the row goes on.
const spend = (db: Database, customerId: string, purpose: string) => async (challenge: string): Promise<boolean> =>
  (await db.query(`delete from challenges where challenge = $1 and customer_id = $2 and purpose = $3
    and expires_at > now() returning 1`, [challenge, customerId, purpose])).rows.length === 1;

export async function registrationOptions(db: Database, site: Site, customerId: string) {
  const options = await generateRegistrationOptions({
    rpName: site.name, rpID: rpID(site), userName: 'Spoke & Pawl customer', userID: new TextEncoder().encode(customerId),
    attestationType: 'none', authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  });
  await keep(db, options.challenge, customerId, 'register');
  return options;
}

export async function register(db: Database, site: Site, customerId: string, response: RegistrationResponseJSON):
Promise<boolean> {
  const { verified, registrationInfo } = await verifyRegistrationResponse({
    response, expectedChallenge: spend(db, customerId, 'register'), expectedOrigin: origin(site),
    expectedRPID: rpID(site), requireUserVerification: true,
  });
  if (!verified || !registrationInfo) return false;
  const { id, publicKey, counter } = registrationInfo.credential;
  return (await db.query(`insert into passkeys values ($1, $2, $3, $4) on conflict do nothing returning id`,
    [id, customerId, publicKey, counter])).rows.length === 1;
}

export async function confirmationOptions(db: Database, site: Site, customerId: string, purpose: string) {
  const own = purpose === 'sign-in' ? [] : (await db.query<{ id: string }>(
    'select id from passkeys where customer_id = $1', [customerId])).rows;
  const options = await generateAuthenticationOptions({
    rpID: rpID(site), userVerification: 'required', allowCredentials: own.map(({ id }) => ({ id })) });
  await keep(db, options.challenge, customerId, purpose);
  return options;
}

// The customer the passkey belongs to, or null when the answer does not hold.
export async function confirm(db: Database, site: Site, customerId: string, purpose: string,
  response: AuthenticationResponseJSON): Promise<string | null> {
  const stored = (await db.query<{ customer_id: string; public_key: Uint8Array; counter: number | string }>(
    'select customer_id, public_key, counter from passkeys where id = $1', [response.id])).rows[0];
  if (!stored || (purpose !== 'sign-in' && stored.customer_id !== customerId)) return null;
  const { verified, authenticationInfo } = await verifyAuthenticationResponse({
    response, expectedChallenge: spend(db, customerId, purpose), expectedOrigin: origin(site), expectedRPID: rpID(site),
    requireUserVerification: true,
    credential: { id: response.id, publicKey: new Uint8Array(stored.public_key), counter: Number(stored.counter) },
  });
  if (!verified) return null;
  await db.query('update passkeys set counter = $2 where id = $1', [response.id, authenticationInfo.newCounter]);
  return stored.customer_id;
}

export async function approveCall(db: Database, site: Site, customerId: string, call: Call,
  response: AuthenticationResponseJSON, key: Buffer): Promise<string | null> {
  if (!CONFIRMED_BY_PASSKEY.has(call.name)) return null;
  if (await confirm(db, site, customerId, purposeOf(call), response) !== customerId) return null;
  return issueApprovalToken({
    toolName: call.name, arguments: call.arguments, visitorId: customerId, expiresAt: Date.now() + 5 * 60_000 }, key);
}
