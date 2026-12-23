import '@tensorpass/aiconnect-react/styles.css';
import './shop.css';
import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { Archivo, IBM_Plex_Sans_Arabic, Rubik } from 'next/font/google';
import type { ReactNode } from 'react';
import { Mark } from '@/components/drawings.tsx';
import { LanguageLinks, To } from '@/components/Language.tsx';
import { Assistant, Shop } from '@/components/Shop.tsx';
import { directionOf, hrefOf, LOCALES } from '@/i18n/locales.ts';
import { language } from '@/i18n/server.ts';

// Built into the site, so no visitor's browser asks a font service. Hebrew and Arabic load only where they are read.
const latin = Archivo({ subsets: ['latin', 'latin-ext'], axes: ['wdth'], variable: '--latin' });
const hebrew = Rubik({ subsets: ['hebrew'], variable: '--hebrew', preload: false });
const arabic = IBM_Plex_Sans_Arabic({ subsets: ['arabic'], weight: ['400', '600', '700'], variable: '--arabic', preload: false });

export async function generateMetadata(): Promise<Metadata> {
  const { locale, words } = await language();
  const path = (await headers()).get('x-path') ?? '/';
  return {
    metadataBase: new URL(process.env.SITE_URL ?? 'http://localhost:4610'),
    title: words.metaTitle, description: words.metaDescription,
    alternates: { canonical: hrefOf(locale, path), languages: Object.fromEntries(LOCALES.map((one) => [one, hrefOf(one, path)])) },
  };
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#8ed1c6', colorScheme: 'light' };

// Reading the headers also keeps every page out of the build, so each carries its own nonce.
export default async function Layout({ children }: { children: ReactNode }) {
  const { locale, words } = await language();
  return (
    <html lang={locale} dir={directionOf(locale)} className={`${latin.variable} ${hebrew.variable} ${arabic.variable}`}>
      <head><link rel="mcp" type="application/mcp-server-card+json" href="/api/mcp/server-card" /></head>
      <body>
        <Shop locale={locale} words={words}>
          <p className="notice">{words.notice}</p>
          <header>
            <To href="/" className="name"><Mark />Spoke &amp; Pawl</To>
            <nav aria-label={words.mainNav}>
              <To href="/parts">{words.parts}</To><To href="/workshop">{words.workshop}</To><To href="/account">{words.account}</To>
            </nav>
            <LanguageLinks />
          </header>
          <main>{children}</main>
          <footer><p><strong>Spoke &amp; Pawl</strong>{words.footer}</p><nav aria-label={words.askTitle}><To href="/ask">{words.askTitle}</To><To href="/results">{words.results}</To><a href="/club" hrefLang="en">{words.club}</a></nav></footer>
          <Assistant form="popup" />
        </Shop>
      </body>
    </html>
  );
}
