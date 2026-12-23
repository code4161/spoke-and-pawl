'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useContext } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { directionOf, hrefOf, LANGUAGE_NAMES, LOCALES, splitPath } from '@/i18n/locales.ts';
import type { Locale } from '@/i18n/locales.ts';
import type { Words } from '@/i18n/messages.ts';

interface Language { locale: Locale; words: Words }
const LanguageContext = createContext<Language | null>(null);
export function useLanguage(): Language {
  const language = useContext(LanguageContext);
  if (!language) throw new Error('A component stands outside LanguageProvider.');
  return language;
}
export const LanguageProvider = ({ children, ...language }: Language & { children: ReactNode }) =>
  <LanguageContext.Provider value={language}>{children}</LanguageContext.Provider>;

// A link that stays in the page's language.
export function To({ href, ...rest }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  const { path } = splitPath(usePathname());
  return <Link href={hrefOf(useLanguage().locale, href)} aria-current={path === href ? 'page' : undefined} {...rest} />;
}

// Plain links: a new language loads a new page, so its direction and the assistant's words change with it.
export function LanguageLinks() {
  const { locale, words } = useLanguage();
  const { path } = splitPath(usePathname());
  return (
    <details className="languages"><summary aria-label={`${words.languageNav}: ${LANGUAGE_NAMES[locale]}`}>{LANGUAGE_NAMES[locale]}</summary><nav aria-label={words.languageNav}>{LOCALES.map((one) => (
      <a key={one} href={hrefOf(one, path)} lang={one} hrefLang={one} dir={directionOf(one)}
        aria-current={one === locale ? 'true' : undefined}>{LANGUAGE_NAMES[one]}</a>))}</nav></details>
  );
}
