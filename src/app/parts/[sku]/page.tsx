import { notFound } from 'next/navigation';
import { OrderForm } from '@/components/Forms.tsx';
import { Assistant } from '@/components/Shop.tsx';
import { partOf } from '@/domain/catalog.ts';
import { fill, partName, priceOf } from '@/i18n/locales.ts';
import { language } from '@/i18n/server.ts';
import { runtime } from '@/server/runtime.ts';

export default async function PartPage({ params }: { params: Promise<{ sku: string }> }) {
  const part = await partOf((await runtime()).db, decodeURIComponent((await params).sku).slice(0, 40));
  if (!part) notFound();
  const { locale, words } = await language();
  return (
    <>
      <h1>{partName(words, part)}</h1>
      <p className="price">{priceOf(locale, part.price_cents)} · {part.stock > 0 ? words.inStock : words.outOfStock}</p>
      <OrderForm sku={part.sku} stock={part.stock > 0} />
      <h2>{words.fitsWhen}</h2>
      <ul>{part.rules.map((rule) => (
        <li key={rule.property}>{words.labels[rule.property]}: <strong><bdi>{'oneOf' in rule ? rule.oneOf.join(' / ') : fill(words.orMore, { n: rule.atLeast })}</bdi></strong>. {words.measure[rule.property]}</li>))}
      </ul>
      <Assistant form="inline" about={`${part.name}, sku ${part.sku}`} />
    </>
  );
}
