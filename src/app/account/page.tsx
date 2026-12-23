import { headers } from 'next/headers';
import { AccountDoor } from '@/components/Account.tsx';
import { Orders, Repairs } from '@/components/Forms.tsx';
import { sessionOf } from '@/server/http.ts';
import { runtime } from '@/server/runtime.ts';

// Where someone may be sent back to: the pages that ask for an account, and nowhere outside the shop.
const BACK = /^\/(?:workshop|parts\/[\w-]{1,40})$/;

export default async function Account({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const run = await runtime();
  const cookie = (await headers()).get('cookie') ?? '';
  const signedIn = sessionOf(new Request(run.siteUrl, { headers: { cookie } }), run)?.role === 'customer';
  const known = /(?:^|;\s*)known_here=1(?:;|$)/.test(cookie);
  return <><AccountDoor signedIn={signedIn} known={known} next={typeof next === 'string' && BACK.test(next) ? next : null} />{signedIn ? <div className="duo"><Orders /><Repairs /></div> : null}</>;
}
