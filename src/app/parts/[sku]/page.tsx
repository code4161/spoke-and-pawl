import { notFound } from 'next/navigation';
import { MeasureDrawing, PartDrawing } from '@/components/drawings.tsx';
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
      <div className="product">
        <PartDrawing sku={part.sku} label={partName(words, part)} />
        <div>
          <h1>{partName(words, part)}</h1>
          <p className="price"><b>{priceOf(locale, part.price_cents)}</b> <span data-out={part.stock > 0 ? undefined : ''}>{part.stock > 0 ? words.inStock : words.outOfStock}</span></p>
          <OrderForm sku={part.sku} stock={part.stock > 0} />
        </div>
      </div>
      <div className="duo"><section><h2>{words.fitsWhen}</h2>
        <dl className="measures">{part.rules.map((rule) => (
          <div key={rule.property}><MeasureDrawing property={rule.property} />
            <dt>{words.labels[rule.property]}: <bdi>{'oneOf' in rule ? rule.oneOf.join(' / ') : fill(words.orMore, { n: rule.atLeast })}</bdi></dt>
            <dd>{words.measure[rule.property]}</dd></div>))}</dl>
      </section>
      <Assistant form="inline" about={`${part.name}, sku ${part.sku}`} /></div>
    </>
  );
}
