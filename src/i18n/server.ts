import { headers } from 'next/headers';
import { isLocale } from './locales.ts';
import type { Locale } from './locales.ts';
import { MESSAGES } from './messages.ts';
import type { Words } from './messages.ts';

// The proxy reads the language from the address and always sets this header itself.
export async function language(): Promise<{ locale: Locale; words: Words }> {
  const value = (await headers()).get('x-locale');
  const locale = isLocale(value) ? value : 'en';
  return { locale, words: MESSAGES[locale] };
}
