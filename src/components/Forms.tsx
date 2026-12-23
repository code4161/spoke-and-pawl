'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { CHOICES, LABELS } from '@/domain/fit.ts';
import { confirmCall, send, useVisit } from './Shop.tsx';

const euros = (cents: number) => `€${(cents / 100).toFixed(2)}`;
const WORDS: Record<string, string> = { already_requested: 'A refund is already waiting.', no_such_order: 'This order cannot be refunded.' };
const wordsOf = (error: unknown) => {
  const message = error instanceof Error ? error.message : '';
  return WORDS[message] ?? (message || 'That did not work. Try again.');
};

function useSubmit(work: (form: FormData) => Promise<string>) {
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setNote(null);
    try { setNote({ text: await work(form), bad: false }); } catch (error) { setNote({ text: wordsOf(error), bad: true }); }
    setBusy(false);
  };
  return { onSubmit, busy, note: note ? <p role={note.bad ? 'alert' : 'status'}>{note.text}</p> : null };
}
function NeedsAccount({ children }: { children: ReactNode }) {
  const visit = useVisit();
  if (!visit) return null;
  return visit.signedIn ? children : <p><Link href="/account">Sign in with a passkey</Link> to continue.</p>;
}

interface Fit { sku: string; name: string; priceCents: number; inStock: boolean }
export function FitChecker() {
  const ready = useVisit() !== null;
  const [fits, setFits] = useState<Fit[] | null>(null);
  const { onSubmit, busy, note } = useSubmit(async (form) => {
    const known: Record<string, string | number> = {};
    for (const [name, value] of form) {
      if (typeof value === 'string' && value) known[name] = name in CHOICES ? value : Number(value);
    }
    if (Object.keys(known).length === 0) throw new Error('Fill in at least one thing you know.');
    const found = await send<Fit[]>('/api/shop/fit', { bike: known });
    setFits(found);
    return found.length === 0 ? 'Nothing is a sure fit yet. Add another measurement.' : `${found.length} ${found.length === 1 ? 'part fits' : 'parts fit'} your bike.`;
  });
  return (
    <form className="checker" onSubmit={onSubmit}>
      <div className="fields">
        <label>{LABELS.speeds}<input name="speeds" type="number" min={1} max={14} inputMode="numeric" /></label>
        {(Object.keys(CHOICES) as (keyof typeof CHOICES)[]).map((name) => (
          <label key={name}>{LABELS[name]}<select name={name} defaultValue=""><option value="">Not sure</option>{CHOICES[name].map((choice) => <option key={choice}>{choice}</option>)}</select></label>))}
        <label>{LABELS.rimDiameterMm}<input name="rimDiameterMm" type="number" min={200} max={700} inputMode="numeric" /></label>
        <label>{LABELS.maxTyreMm}<input name="maxTyreMm" type="number" min={15} max={130} inputMode="numeric" /></label>
      </div>
      <button type="submit" disabled={busy || !ready}>Show what fits</button>
      {note}
      {fits && fits.length > 0 ? <ul className="parts">{fits.map((item) => (
        <li key={item.sku}><Link href={`/parts/${item.sku}`}>{item.name}</Link><span>{euros(item.priceCents)}</span><span>{item.inStock ? 'In stock' : 'Out of stock'}</span></li>))}</ul> : null}
    </form>
  );
}

export function OrderForm({ sku, stock }: { sku: string; stock: boolean }) {
  const { onSubmit, busy, note } = useSubmit(async (form) => {
    const order = { sku, quantity: Number(form.get('quantity')) };
    const token = await confirmCall({ name: 'place_order', arguments: order });
    const placed = await send<{ total_cents: number }>('/api/shop/order', { order, token });
    return `Ordered. The total is ${euros(placed.total_cents)}.`;
  });
  if (!stock) return null;
  return <NeedsAccount><form className="actions" onSubmit={onSubmit}>
    <label>Quantity <input name="quantity" type="number" min={1} max={10} defaultValue={1} required /></label>
    <button type="submit" disabled={busy}>Order with your passkey</button>{note}
  </form></NeedsAccount>;
}

export function BookingForm() {
  const { onSubmit, busy, note } = useSubmit(async (form) => {
    const slot = `${String(form.get('day'))}T${String(form.get('hour'))}:00:00Z`;
    await send('/api/shop/book', { slot, note: String(form.get('note') ?? '') });
    return `Booked for ${String(form.get('day'))} at ${String(form.get('hour'))}:00 UTC.`;
  });
  return <NeedsAccount><form className="checker" onSubmit={onSubmit}>
    <div className="fields">
      <label>Day<input name="day" type="date" required /></label>
      <label>Start, UTC<select name="hour">{[9, 10, 11, 12, 13, 14, 15, 16].map((hour) => <option key={hour} value={String(hour).padStart(2, '0')}>{hour}:00</option>)}</select></label>
      <label>What needs repair<input name="note" maxLength={300} /></label>
    </div>
    <button type="submit" disabled={busy}>Book the bench</button>{note}
  </form></NeedsAccount>;
}

interface Order { id: string; sku: string; quantity: number; total_cents: number; status: string }
export function Orders() {
  const signedIn = useVisit()?.signedIn === true;
  const [orders, setOrders] = useState<Order[]>([]);
  const [note, setNote] = useState('');
  useEffect(() => { if (signedIn) send<Order[]>('/api/shop/orders', {}).then(setOrders, (error) => setNote(wordsOf(error))); }, [signedIn]);
  if (!signedIn) return null;
  const refund = async (orderId: string) => {
    try {
      await send('/api/refund/request', { call: { name: 'request_refund', arguments: { orderId, reason: 'Asked from the account page' } }, expiresAt: Date.now() + 86_400_000 });
      setNote('The workshop manager will decide within a day.');
    } catch (error) { setNote(wordsOf(error)); }
  };
  return <><h2>Orders</h2>{orders.length === 0 ? <p>No orders yet.</p> : <ul className="parts">{orders.map((order) => (
    <li key={order.id}><span>{order.quantity} × {order.sku}</span><span>{euros(order.total_cents)}</span>
      {order.status === 'placed' ? <button type="button" className="quiet" onClick={() => void refund(order.id)}>Refund</button> : <span>Refunded</span>}</li>))}</ul>}
    {note ? <p role="status">{note}</p> : null}</>;
}
