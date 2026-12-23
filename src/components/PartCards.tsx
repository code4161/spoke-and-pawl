'use client';
import { partName, priceOf } from '@/i18n/locales.ts';
import { PartDrawing } from './drawings.tsx';
import { To, useLanguage } from './Language.tsx';

export interface Shown { sku: string; name: string; priceCents: number; inStock: boolean }
export function PartCards({ parts }: { parts: Shown[] }) {
  const { locale, words } = useLanguage();
  return (
    <ul className="cards">{parts.map((part) => (
      <li key={part.sku}>
        <To href={`/parts/${part.sku}`}>
          <PartDrawing sku={part.sku} />
          <strong>{partName(words, part)}</strong>
          <span className="facts"><b>{priceOf(locale, part.priceCents)}</b><span data-out={part.inStock ? undefined : ''}>{part.inStock ? words.inStock : words.outOfStock}</span></span>
        </To>
      </li>))}
    </ul>
  );
}
