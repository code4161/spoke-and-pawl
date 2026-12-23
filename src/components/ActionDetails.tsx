'use client';
import type { ToolCall } from '@tensorpass/aiconnect';
import { useEffect, useState } from 'react';
import { partName, priceOf } from '@/i18n/locales.ts';
import { PartDrawing } from './drawings.tsx';
import { useLanguage } from './Language.tsx';
import { send } from './Shop.tsx';

interface Quote { sku: string; name: string; priceCents: number; totalCents: number }
interface Order { id: string; sku: string; quantity: number; total_cents: number }
interface Shown { sku?: string; name?: string; line?: string; total?: number; slot?: string; note?: string }

// What an approval card says will happen, from the shop's own records and not from the assistant's words. When the
// shop cannot say, the card keeps the call's plain arguments, so nobody approves a blank.
async function shownFor({ name, arguments: args }: ToolCall): Promise<Shown | null> {
  if (name === 'place_order') {
    const quote = await send<Quote>('/api/shop/quote', { order: args });
    return { ...quote, line: `${String(args.quantity)} × ${quote.sku}`, total: quote.totalCents };
  }
  if (name === 'request_refund') {
    const order = (await send<Order[]>('/api/shop/orders', {})).find((one) => one.id === args.orderId);
    return order ? { sku: order.sku, name: order.sku, line: `${order.quantity} × ${order.sku}`, total: order.total_cents, note: String(args.reason ?? '') } : null;
  }
  if (name === 'book_repair') return { slot: String(args.slot), note: String(args.note ?? '') };
  if (name === 'cancel_repair') {
    return (await send<{ id: string; slot: string; note: string }[]>('/api/shop/repairs', {})).find((one) => one.id === args.bookingId) ?? null;
  }
  return null;
}

function ActionDetails({ call }: { call: ToolCall }) {
  const { locale, words } = useLanguage();
  const [shown, setShown] = useState<Shown | null | undefined>();
  const key = JSON.stringify([call.name, call.arguments]);
  useEffect(() => {
    let current = true;
    shownFor(call).then((found) => { if (current) setShown(found); }, () => { if (current) setShown(null); });
    return () => { current = false; };
  }, [key]);
  if (shown === undefined) return <p className="action-details waiting" />;
  const time = shown?.slot ? new Date(shown.slot) : null;
  if (!shown || (time && Number.isNaN(time.getTime()))) return <dl className="action-details">{Object.entries(call.arguments).map(([name, value]) => (
    <div key={name}><dt>{name}</dt><dd>{String(value)}</dd></div>))}</dl>;
  return <div className="action-details">
    {shown.sku ? <PartDrawing sku={shown.sku} /> : null}
    <p>{shown.sku ? <strong>{partName(words, { sku: shown.sku, name: shown.name ?? shown.sku })}</strong> : null}
      {time ? <strong>{new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short' }).format(time)}</strong> : null}
      {shown.line ? <bdi>{shown.line}</bdi> : null}
      {shown.note ? <span dir="auto">{shown.note}</span> : null}
      {shown.total === undefined ? null : <b>{priceOf(locale, shown.total)}</b>}</p>
  </div>;
}
export const actionDetails = (call: ToolCall) => <ActionDetails call={call} />;
