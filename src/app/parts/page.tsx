import Link from 'next/link';
import { searchParts } from '@/domain/catalog.ts';
import { runtime } from '@/server/runtime.ts';

export default async function Parts({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const query = (typeof q === 'string' ? q : '').slice(0, 80);
  const parts = await searchParts((await runtime()).db, query, false, 25);
  return (
    <>
      <h1>Parts</h1>
      <form className="actions" action="/parts" role="search">
        <label>Find a part <input name="q" type="search" maxLength={80} defaultValue={query} /></label><button type="submit">Search</button>
      </form>
      {parts.length === 0 ? <p>Nothing matches. Try fewer words.</p> : (
        <ul className="parts">{parts.map((part) => (
          <li key={part.sku}>
            <Link href={`/parts/${part.sku}`}>{part.name}</Link>
            <span>€{(part.price_cents / 100).toFixed(2)}</span><span>{part.stock > 0 ? 'In stock' : 'Out of stock'}</span>
          </li>))}
        </ul>)}
    </>
  );
}
