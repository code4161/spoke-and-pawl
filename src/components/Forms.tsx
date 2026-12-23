'use client';
import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { CHOICES } from '@/domain/fit.ts';
import { fill, partName, priceOf } from '@/i18n/locales.ts';
import { To, useLanguage } from './Language.tsx';
import { confirmCall, send, useVisit, wordsOf } from './Shop.tsx';

function useSubmit(work: (form: FormData) => Promise<string>) {
  const { words } = useLanguage();
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setNote(null);
    try { setNote({ text: await work(form), bad: false }); } catch (error) { setNote({ text: wordsOf(words, error), bad: true }); }
    setBusy(false);
  };
  return { onSubmit, busy, note: note ? <p role={note.bad ? 'alert' : 'status'}>{note.text}</p> : null };
}
function NeedsAccount({ children }: { children: ReactNode }) {
  const visit = useVisit();
  const { words } = useLanguage();
  if (!visit) return null;
  return visit.signedIn ? children : <p className="actions"><To href="/account">{words.needsAccount}</To></p>;
}

interface Fit { sku: string; name: string; priceCents: number; inStock: boolean }
export function FitChecker() {
  const { locale, words } = useLanguage();
  const ready = useVisit() !== null;
  const [fits, setFits] = useState<Fit[] | null>(null);
  const { onSubmit, busy, note } = useSubmit(async (form) => {
    const known: Record<string, string | number> = {};
    for (const [name, value] of form) {
      if (typeof value === 'string' && value) known[name] = name in CHOICES ? value : Number(value);
    }
    if (Object.keys(known).length === 0) return words.fillOne;
    const found = await send<Fit[]>('/api/shop/fit', { bike: known });
    setFits(found);
    return found.length === 0 ? words.noFit : fill(words.fitCount, { n: found.length });
  });
  return (
    <form className="checker" onSubmit={onSubmit}>
      <div className="fields">
        <label>{words.labels.speeds}<input name="speeds" type="number" min={1} max={14} inputMode="numeric" /></label>
        {(Object.keys(CHOICES) as (keyof typeof CHOICES)[]).map((name) => (
          <label key={name}>{words.labels[name]}<select name={name} defaultValue=""><option value="">{words.unsure}</option>{CHOICES[name].map((choice) => <option key={choice}>{choice}</option>)}</select></label>))}
        <label>{words.labels.rimDiameterMm}<input name="rimDiameterMm" type="number" min={200} max={700} inputMode="numeric" /></label>
        <label>{words.labels.maxTyreMm}<input name="maxTyreMm" type="number" min={15} max={130} inputMode="numeric" /></label>
      </div>
      <button type="submit" disabled={busy || !ready}>{words.showFits}</button>
      {note}
      {fits && fits.length > 0 ? <ul className="parts">{fits.map((item) => (
        <li key={item.sku}><To href={`/parts/${item.sku}`}>{partName(words, item)}</To><span>{priceOf(locale, item.priceCents)}</span><span>{item.inStock ? words.inStock : words.outOfStock}</span></li>))}</ul> : null}
    </form>
  );
}

export function OrderForm({ sku, stock }: { sku: string; stock: boolean }) {
  const { locale, words } = useLanguage();
  const { onSubmit, busy, note } = useSubmit(async (form) => {
    const order = { sku, quantity: Number(form.get('quantity')) };
    const token = await confirmCall({ name: 'place_order', arguments: order });
    const placed = await send<{ total_cents: number }>('/api/shop/order', { order, token });
    return fill(words.ordered, { total: priceOf(locale, placed.total_cents) });
  });
  if (!stock) return null;
  return <NeedsAccount><form className="actions" onSubmit={onSubmit}>
    <label>{words.quantity} <input name="quantity" type="number" min={1} max={10} defaultValue={1} required /></label>
    <button type="submit" disabled={busy}>{words.orderButton}</button>{note}
  </form></NeedsAccount>;
}

export function BookingForm() {
  const { words } = useLanguage();
  const { onSubmit, busy, note } = useSubmit(async (form) => {
    const slot = `${String(form.get('day'))}T${String(form.get('hour'))}:00:00Z`;
    await send('/api/shop/book', { slot, note: String(form.get('note') ?? '') });
    return fill(words.booked, { day: String(form.get('day')), hour: String(form.get('hour')) });
  });
  return <NeedsAccount><form className="checker" onSubmit={onSubmit}>
    <div className="fields">
      <label>{words.day}<input name="day" type="date" required /></label>
      <label>{words.start}<select name="hour">{[9, 10, 11, 12, 13, 14, 15, 16].map((hour) => <option key={hour} value={String(hour).padStart(2, '0')}>{hour}:00</option>)}</select></label>
      <label>{words.repair}<input name="note" maxLength={300} /></label>
    </div>
    <button type="submit" disabled={busy}>{words.bookButton}</button>{note}
  </form></NeedsAccount>;
}

interface Order { id: string; sku: string; quantity: number; total_cents: number; status: string }
export function Orders() {
  const { locale, words } = useLanguage();
  const signedIn = useVisit()?.signedIn === true;
  const [orders, setOrders] = useState<Order[]>([]);
  const [note, setNote] = useState('');
  useEffect(() => { if (signedIn) send<Order[]>('/api/shop/orders', {}).then(setOrders, (error) => setNote(wordsOf(words, error))); }, [signedIn]);
  if (!signedIn) return null;
  const refund = async (orderId: string) => {
    try {
      await send('/api/refund/request', { call: { name: 'request_refund', arguments: { orderId, reason: words.refundReason } }, expiresAt: Date.now() + 86_400_000 });
      setNote(words.refundWaits);
    } catch (error) { setNote(wordsOf(words, error)); }
  };
  return <><h2>{words.orders}</h2>{orders.length === 0 ? <p>{words.noOrders}</p> : <ul className="parts">{orders.map((order) => (
    <li key={order.id}><bdi>{order.quantity} × {order.sku}</bdi><span>{priceOf(locale, order.total_cents)}</span>
      {order.status === 'placed' ? <button type="button" className="quiet" onClick={() => void refund(order.id)}>{words.refund}</button> : <span>{words.refunded}</span>}</li>))}</ul>}
    {note ? <p role="status">{note}</p> : null}</>;
}
