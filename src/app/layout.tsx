import '@tensorpass/aiconnect-react/styles.css';
import './shop.css';
import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Assistant, Shop } from '@/components/Shop.tsx';

export const metadata: Metadata = {
  title: 'Will this part fit my bike? | Spoke & Pawl',
  description: 'Show your worn part, find out what fits your bike, then order it or book the workshop. A demonstration shop.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default async function Layout({ children }: { children: ReactNode }) {
  await headers(); // Each page carries its own nonce, so none is built ahead.
  return (
    <html lang="en">
      <body>
        <Shop>
          <p className="notice">Demonstration shop. Nothing here is sold or shipped.</p>
          <header>
            <Link href="/" className="name">Spoke &amp; Pawl</Link>
            <nav aria-label="Main">
              <Link href="/parts">Parts</Link><Link href="/workshop">Workshop</Link><Link href="/account">Account</Link>
            </nav>
          </header>
          <main>{children}</main>
          <Assistant form="popup" />
        </Shop>
      </body>
    </html>
  );
}
