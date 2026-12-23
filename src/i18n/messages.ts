import type { Locale } from './locales.ts';
import { ar } from './ar.ts';
import { en } from './en.ts';
import { fr } from './fr.ts';
import { he } from './he.ts';
import { zh } from './zh.ts';

// English sets the shape. A language that misses a line does not compile.
export type Words = typeof en;
export type ErrorCode = keyof Words['errors'];

// Arabic text turns "11-28" into "28-11" on screen, which is another cassette. Sizes, dates and signed numbers are
// therefore wrapped in the invisible marks that keep them left to right.
const SIZES = /\{(?:day|difference|low|high)\}|\d+(?:[-/]\d+)+/g;
function steady<T>(value: T): T {
  if (typeof value === 'string') return value.replace(SIZES, '\u2066$&\u2069') as T;
  if (Array.isArray(value)) return value.map(steady) as T;
  return Object.fromEntries(Object.entries(value as object).map(([key, inner]) => [key, steady(inner)])) as T;
}
// A size such as 28-622 stays on one line.
function joined<T>(value: T): T {
  if (typeof value === 'string') return value.replace(/(\d)-(?=\d)/g, '$1-\u2060') as T;
  if (Array.isArray(value)) return value.map(joined) as T;
  return Object.fromEntries(Object.entries(value as object).map(([key, inner]) => [key, joined(inner)])) as T;
}
export const MESSAGES: Record<Locale, Words> = { en: joined(en), fr: joined(fr), he: joined(he), ar: joined(steady(ar)), zh: joined(zh) };
