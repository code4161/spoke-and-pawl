// A signed cookie: who is signed in, the browser's visitor id, and when it ends. The visitor id never changes at a
// sign in, so nobody moves between the arms of the measurement.
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface Session { id: string; visitor: string; role: 'visitor' | 'customer' | 'staff'; expiresAt: number }
const ROLES = ['visitor', 'customer', 'staff'];
const sign = (body: string, key: Buffer) => createHmac('sha256', key).update(`session:${body}`).digest();

export function sealSession(session: Session, key: Buffer): string {
  const body = Buffer.from(JSON.stringify(session)).toString('base64url');
  return `${body}.${sign(body, key).toString('base64url')}`;
}

export function openSession(cookie: string | undefined, key: Buffer, now = Date.now()): Session | null {
  const [body, mark, extra] = cookie?.split('.') ?? [];
  if (!body || !mark || extra !== undefined) return null;
  const given = Buffer.from(mark, 'base64url'), wanted = sign(body, key);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null;
  const session = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Session;
  return typeof session.id === 'string' && typeof session.visitor === 'string'
    && ROLES.includes(session.role) && session.expiresAt > now ? session : null;
}

// Another site can post with the visitor's cookie, so a request that reads one must come from the shop's own pages.
export const isOwnOrigin = (origin: string | null, siteUrl: string): boolean => origin === new URL(siteUrl).origin;
