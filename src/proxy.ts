import { LOCAL_CONNECT_SOURCES } from '@tensorpass/aiconnect/local-connection';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { splitPath } from './i18n/locales.ts';

// The policy limits where a script planted in a page could send the conversation.
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  const policy = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self'", "worker-src 'self' blob:",
    `connect-src 'self' https://openrouter.ai https://plan.tensorpass.app ${LOCAL_CONNECT_SOURCES.join(' ')}`,
    "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; ');
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', policy);
  // /fr/parts is the page /parts in French. Set on every request, so a visitor's own header never decides it.
  const { locale, path } = splitPath(request.nextUrl.pathname);
  headers.set('x-locale', locale);
  headers.set('x-path', path);
  // next.config.ts maps the address to its page. A rewrite from here leaves the server when its host name differs.
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'microphone=(self), camera=(self), geolocation=()');
  return response;
}
export const config = { matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.svg$).*)'] };
