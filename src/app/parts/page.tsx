import { PartCards } from '@/components/PartCards.tsx';
import { Assistant } from '@/components/Shop.tsx';
import { searchParts } from '@/domain/catalog.ts';
import { hrefOf } from '@/i18n/locales.ts';
import { language } from '@/i18n/server.ts';
import { runtime } from '@/server/runtime.ts';

export default async function Parts({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const { locale, words } = await language();
  const query = (typeof q === 'string' ? q : '').slice(0, 80);
  const parts = await searchParts((await runtime()).db, query, false, 25, words.partNames);
  return (
    <>
      <div className="title"><h1>{words.parts}</h1>
      <form className="actions" action={hrefOf(locale, '/parts')} role="search">
        <label>{words.partsFind} <input name="q" type="search" maxLength={80} defaultValue={query} /></label><button type="submit">{words.search}</button>
      </form></div>
      {parts.length === 0 ? <><p>{words.noMatch}</p><Assistant form="search" looked={query} /></> : (
        <PartCards parts={parts.map((part) => ({ sku: part.sku, name: part.name, priceCents: part.price_cents, inStock: part.stock > 0 }))} />)}
    </>
  );
}
