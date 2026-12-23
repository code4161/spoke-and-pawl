import { To } from '@/components/Language.tsx';
import { searchParts } from '@/domain/catalog.ts';
import { hrefOf, partName, priceOf } from '@/i18n/locales.ts';
import { language } from '@/i18n/server.ts';
import { runtime } from '@/server/runtime.ts';

export default async function Parts({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const { locale, words } = await language();
  const query = (typeof q === 'string' ? q : '').slice(0, 80);
  const parts = await searchParts((await runtime()).db, query, false, 25, words.partNames);
  return (
    <>
      <h1>{words.parts}</h1>
      <form className="actions" action={hrefOf(locale, '/parts')} role="search">
        <label>{words.partsFind} <input name="q" type="search" maxLength={80} defaultValue={query} /></label><button type="submit">{words.search}</button>
      </form>
      {parts.length === 0 ? <p>{words.noMatch}</p> : (
        <ul className="parts">{parts.map((part) => (
          <li key={part.sku}>
            <To href={`/parts/${part.sku}`}>{partName(words, part)}</To>
            <span>{priceOf(locale, part.price_cents)}</span><span>{part.stock > 0 ? words.inStock : words.outOfStock}</span>
          </li>))}
        </ul>)}
    </>
  );
}
