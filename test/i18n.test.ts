import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { checkedParts } from '../src/components/fitResults.ts';
import type { Database } from '../src/db/database.ts';
import { SCHEMA } from '../src/db/schema.ts';
import { RANGE, searchParts, seed } from '../src/domain/catalog.ts';
import { PROPERTIES } from '../src/domain/fit.ts';
import { fill, hrefOf, LOCALES, splitPath } from '../src/i18n/locales.ts';
import { MESSAGES } from '../src/i18n/messages.ts';

const lite = new PGlite();
const db = lite as unknown as Database;
before(async () => { await lite.exec(SCHEMA); await seed(db); });
after(() => lite.close());

type Leaf = [string, string];
const leaves = (value: unknown, path = ''): Leaf[] => (typeof value === 'string' ? [[path, value]]
  : Object.entries(value as object).flatMap(([key, inner]) => leaves(inner, `${path}.${key}`)));
const slots = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join();

test('every language has every line, with the same places to fill in', () => {
  const english = leaves(MESSAGES.en);
  for (const locale of LOCALES) {
    const own = new Map(leaves(MESSAGES[locale]));
    assert.deepEqual([...own.keys()].sort(), english.map(([path]) => path).sort(), locale);
    for (const [path, text] of english) {
      const line = own.get(path)!;
      assert.ok(line.trim(), `${locale}${path} is empty`);
      assert.equal(slots(line), slots(text), `${locale}${path}`);
      assert.doesNotMatch(line, /[\u2014\u2013]/, `${locale}${path}`);
      if (locale !== 'en') assert.ok(line !== text, `${locale}${path} is still English`);
    }
  }
});
test('each part and measurement is named in every language, with its own sizes', () => {
  for (const locale of LOCALES) {
    assert.deepEqual(Object.keys(MESSAGES[locale].partNames).sort(), RANGE.map((part) => part.sku).sort());
    assert.deepEqual(Object.keys(MESSAGES[locale].measure).sort(), Object.keys(PROPERTIES).sort());
    for (const part of RANGE) {
      const numbers = (text: string) => (text.match(/\d+/g) ?? []).sort().join();
      assert.equal(numbers(MESSAGES[locale].partNames[part.sku]!), numbers(part.name), `${locale} ${part.sku}`);
    }
  }
});
test('the address alone names the language', () => {
  assert.deepEqual(splitPath('/fr/parts/CH-11'), { locale: 'fr', path: '/parts/CH-11' });
  assert.deepEqual(splitPath('/he'), { locale: 'he', path: '/' });
  assert.deepEqual(splitPath('/french'), { locale: 'en', path: '/french' });
  assert.deepEqual(splitPath('/en/parts'), { locale: 'en', path: '/en/parts' });
  for (const locale of LOCALES) for (const path of ['/', '/parts']) assert.deepEqual(splitPath(hrefOf(locale, path)), { locale, path });
  assert.equal(fill('{a} of {b}', { a: 1 }), '1 of {b}');
});
test('a visitor finds a part by its name in their language, with or without accents', async () => {
  const skus = async (query: string, locale: (typeof LOCALES)[number]) =>
    (await searchParts(db, query, false, 25, MESSAGES[locale].partNames)).map((part) => part.sku).sort();
  assert.deepEqual(await skus('chaîne', 'fr'), ['CH-11', 'CH-12']);
  assert.deepEqual(await skus('CHAINE 11', 'fr'), ['CH-11']);
  assert.deepEqual(await skus('שרשרת', 'he'), ['CH-11', 'CH-12']);
  assert.deepEqual(await skus('إطار', 'ar'), ['TY-584-47', 'TY-622-32']);
  assert.deepEqual(await skus('链条', 'zh'), ['CH-11', 'CH-12']);
  assert.deepEqual(await skus('chain', 'zh'), ['CH-11', 'CH-12']);
});
test('sizes and dates keep their order in Arabic, and stay searchable', async () => {
  for (const [path, line] of leaves(MESSAGES.ar)) {
    assert.doesNotMatch(line.replace(/\u2066[^\u2069]*\u2069/g, ''), /\d[-/]\d|\{(day|low|high|difference)\}/, path);
  }
  assert.deepEqual((await searchParts(db, 'كاسيت 11-28', false, 25, MESSAGES.ar.partNames)).map((part) => part.sku), ['CS-HG11R']);
});
test('a card shows only what the fit check itself answered', () => {
  const part = { sku: 'CH-11', name: '11-speed chain', priceCents: 2900, inStock: true };
  const result = (verdict: string) => JSON.stringify({ part, verdict });
  const check = (text: string | null, name = 'check_fit') => ({ call: { name }, result: text });
  assert.deepEqual(checkedParts([check(result('unknown')), check(result('fits'))]).map((one) => one.verdict), ['fits']);
  assert.deepEqual(checkedParts([check(null), check('No part has this sku.'), check('null'), check(result('perfect')), check(result('fits'), 'search_parts')]), []);
});
