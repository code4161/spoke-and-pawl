'use client';
import type { ChatTurn } from '@tensorpass/aiconnect-react';
import { partName, priceOf } from '@/i18n/locales.ts';
import { PartDrawing } from './drawings.tsx';
import { checkedParts } from './fitResults.ts';
import { To, useLanguage } from './Language.tsx';

// The shop's own verdict under the assistant's words, so the visitor sees the check itself and not only its retelling.
function FitCards({ turn }: { turn: ChatTurn }) {
  const { locale, words } = useLanguage();
  const parts = checkedParts(turn.tools);
  if (parts.length === 0) return null;
  return <ul className="fit-cards">{parts.map((part) => (
    <li key={part.sku} data-verdict={part.verdict}>
      <PartDrawing sku={part.sku} />
      <strong>{words.chat[part.verdict]}</strong>
      <To href={`/parts/${encodeURIComponent(part.sku)}`}>{partName(words, part)}</To>
      <span>{priceOf(locale, part.priceCents)}, {part.inStock ? words.inStock : words.outOfStock}</span>
    </li>))}</ul>;
}
export const fitCards = (turn: ChatTurn) => <FitCards turn={turn} />;
