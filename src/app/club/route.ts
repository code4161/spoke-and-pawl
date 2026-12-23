import { clubPage } from '@/server/clubPage.ts';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => (request.headers.get('x-locale') === 'en'
  ? new Response(clubPage(request.headers.get('x-nonce') ?? '', process.env.NEXT_PUBLIC_TENSORPASS_SITE_KEY ?? ''),
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
  : new Response(null, { status: 307, headers: { Location: '/club' } }));
