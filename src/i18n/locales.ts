// Each language has its own address: /parts in English, /fr/parts in French. The address alone decides the language,
// so a link shows everyone the same page and nothing stored can disagree with it.
import type { Words } from './messages.ts';

export const LOCALES = ['en', 'fr', 'he', 'ar', 'zh'] as const;
export type Locale = (typeof LOCALES)[number];
export const LANGUAGE_NAMES: Record<Locale, string> = { en: 'English', fr: 'Français', he: 'עברית', ar: 'العربية', zh: '中文' };

export const isLocale = (value: unknown): value is Locale => LOCALES.includes(value as Locale);
export const directionOf = (locale: Locale) => (locale === 'he' || locale === 'ar' ? 'rtl' : 'ltr');

export function splitPath(pathname: string): { locale: Locale; path: string } {
  const [, first = ''] = pathname.split('/');
  // English has no prefix, so /en/parts is no page and never a second address for /parts.
  if (first === 'en' || !isLocale(first)) return { locale: 'en', path: pathname };
  return { locale: first, path: pathname.slice(first.length + 1) || '/' };
}
export const hrefOf = (locale: Locale, path: string) => (locale === 'en' ? path : `/${locale}${path === '/' ? '' : path}`);
export const priceOf = (locale: Locale, cents: number) =>
  new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(cents / 100);
export const fill = (words: string, values: Record<string, string | number>) =>
  words.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole));
// A word joiner after the hyphen keeps a size such as 10-51 on one line.
export const partName = (words: Words, part: { sku: string; name: string }) =>
  (words.partNames[part.sku] ?? part.name).replace(/(\d)-(?=\d)/g, '$1-\u2060');
