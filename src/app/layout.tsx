import '@tensorpass/aiconnect-react/styles.css';
import './shop.css';
import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { LanguageLinks, To } from '@/components/Language.tsx';
import { Assistant, Shop } from '@/components/Shop.tsx';
import { directionOf, hrefOf, LOCALES } from '@/i18n/locales.ts';
import { language } from '@/i18n/server.ts';

export async function generateMetadata(): Promise<Metadata> {
  const { locale, words } = await language();
  const path = (await headers()).get('x-path') ?? '/';
  return {
    metadataBase: new URL(process.env.SITE_URL ?? 'http://localhost:4610'),
    title: words.metaTitle, description: words.metaDescription,
    alternates: { canonical: hrefOf(locale, path), languages: Object.fromEntries(LOCALES.map((one) => [one, hrefOf(one, path)])) },
  };
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

// Reading the headers also keeps every page out of the build, so each carries its own nonce.
export default async function Layout({ children }: { children: ReactNode }) {
  const { locale, words } = await language();
  return (
    <html lang={locale} dir={directionOf(locale)}>
      <head><link rel="mcp" type="application/mcp-server-card+json" href="/api/mcp/server-card" /></head>
      <body>
        <Shop locale={locale} words={words}>
          <p className="notice">{words.notice}</p>
          <header>
            <To href="/" className="name">Spoke &amp; Pawl</To>
            <nav aria-label={words.mainNav}>
              <To href="/parts">{words.parts}</To><To href="/workshop">{words.workshop}</To><To href="/account">{words.account}</To>
            </nav>
          </header>
          <main>{children}</main>
          <footer><LanguageLinks /><To href="/results">{words.results}</To></footer>
          <Assistant form="popup" />
        </Shop>
      </body>
    </html>
  );
}
