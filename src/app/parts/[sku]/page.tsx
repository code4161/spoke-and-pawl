import { notFound } from 'next/navigation';
import { OrderForm } from '@/components/Forms.tsx';
import { Assistant } from '@/components/Shop.tsx';
import { partOf } from '@/domain/catalog.ts';
import { LABELS, PROPERTIES } from '@/domain/fit.ts';
import { runtime } from '@/server/runtime.ts';

export default async function PartPage({ params }: { params: Promise<{ sku: string }> }) {
  const part = await partOf((await runtime()).db, decodeURIComponent((await params).sku).slice(0, 40));
  if (!part) notFound();
  return (
    <>
      <h1>{part.name}</h1>
      <p className="price">€{(part.price_cents / 100).toFixed(2)}, {part.stock > 0 ? 'in stock' : 'out of stock'}</p>
      <OrderForm sku={part.sku} stock={part.stock > 0} />
      <h2>It fits when</h2>
      <ul>{part.rules.map((rule) => (
        <li key={rule.property}>{LABELS[rule.property]}: <strong>{'oneOf' in rule ? rule.oneOf.join(' or ') : `${rule.atLeast} or more`}</strong>. {PROPERTIES[rule.property]}</li>))}
      </ul>
      <Assistant form="inline" about={`${part.name}, sku ${part.sku}`} />
    </>
  );
}
