'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { CHOICES } from '@/domain/fit.ts';
import { fill, partName, priceOf } from '@/i18n/locales.ts';
import { BikeFigure } from './BikeFigure.tsx';
import type { Known } from './BikeFigure.tsx';
import { PartDrawing } from './drawings.tsx';
import { To, useLanguage } from './Language.tsx';
import { RepairNote } from './RepairNote.tsx';
import { PartCards } from './PartCards.tsx';
import type { Shown } from './PartCards.tsx';
import { confirmCall, send, ShopError, useVisit, wordsOf } from './Shop.tsx';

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

export function FitChecker({ title, text }: { title: string; text: string }) {
  const { words } = useLanguage();
  const ready = useVisit() !== null;
  const form = useRef<HTMLFormElement>(null);
  const [known, setKnown] = useState<Known>({});
  const [active, setActive] = useState<string | null>(null);
  const [fits, setFits] = useState<Shown[] | null>(null);
  const { onSubmit, busy, note } = useSubmit(async (data) => {
    const bike: Record<string, string | number> = {};
    for (const [name, value] of data) {
      if (typeof value === 'string' && value) bike[name] = name in CHOICES ? value : Number(value);
    }
    if (Object.keys(bike).length === 0) { setFits(null); return words.fillOne; }
    const found = await send<Shown[]>('/api/shop/fit', { bike });
    setFits(found);
    return found.length === 0 ? words.noFit : fill(words.fitCount, { n: found.length });
  });
  const pick = (property: string) => { (form.current?.elements.namedItem(property) as HTMLElement | null)?.focus(); };
  const number = (name: 'speeds' | 'rimDiameterMm' | 'maxTyreMm', min: number, max: number, hint: string) => (
    <label>{words.labels[name]}<input name={name} type="number" min={min} max={max} inputMode="numeric" placeholder={hint} /></label>);
  const choice = (name: keyof typeof CHOICES) => (
    <label>{words.labels[name]}<select name={name} defaultValue=""><option value="">{words.unsure}</option>{CHOICES[name].map((one) => <option key={one}>{one}</option>)}</select></label>);
  return (
    <>
      <div className="stage">
        <div className="stage-words"><h1>{title}</h1><p>{text}</p><p className="hint">{words.heroHint}</p></div>
        <BikeFigure known={known} active={active} onPick={pick} />
      </div>
      <form ref={form} className="spec" onSubmit={onSubmit}
        onChange={(event) => { const data = new FormData(event.currentTarget); setKnown(Object.fromEntries([...data].map(([name, value]) => [name, String(value)]))); }}
        onFocus={(event) => setActive((event.target as Element).getAttribute('name'))} onBlur={() => setActive(null)}>
        <div className="fields">
          {number('speeds', 1, 14, '11')}{choice('freehub')}{choice('bbShell')}{choice('brakeMount')}{number('rimDiameterMm', 200, 700, '622')}{number('maxTyreMm', 15, 130, '32')}
        </div>
        <button type="submit" disabled={busy || !ready}>{words.showFits}</button>
        {note}
      </form>
      {fits && fits.length > 0 ? <PartCards parts={fits} /> : null}
    </>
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

interface Slot { slot: string; free: number }
// The hours are the server's own, so a full bench shows as taken before anyone tries it.
export function BookingForm() {
  const { locale, words } = useLanguage();
  const ready = useVisit() !== null;
  const [slots, setSlots] = useState<Slot[]>([]);
  const noteField = useRef<HTMLInputElement>(null);
  const [day, setDay] = useState('');
  const [problem, setProblem] = useState('');
  const load = useCallback(() => send<Slot[]>('/api/shop/slots', {}).then((all) => {
    setSlots(all); setDay((current) => current || (all.find((one) => one.free > 0)?.slot.slice(0, 10) ?? ''));
  }, (error: unknown) => setProblem(wordsOf(words, error))), [words]);
  useEffect(() => { if (ready) void load(); }, [ready, load]);
  const { onSubmit, busy, note } = useSubmit(async (form) => {
    const slot = String(form.get('slot') ?? '');
    if (!slot) throw new ShopError('bad_slot');
    await send('/api/shop/book', { slot, note: String(form.get('note') ?? '') }).finally(load);
    return fill(words.booked, { day: slot.slice(0, 10), hour: slot.slice(11, 13) });
  });
  const days = [...new Set(slots.map((one) => one.slot.slice(0, 10)))];
  const name = (date: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(date));
  return <form className="booking" onSubmit={onSubmit}>
    <fieldset><legend>{words.pickDay}</legend><div className="days">{days.map((date) => (
      <label key={date}><input type="radio" name="day" value={date} checked={date === day} onChange={() => setDay(date)} />
        <span><small>{name(date, { weekday: 'short' })}</small><b>{name(date, { day: 'numeric' })}</b><small>{name(date, { month: 'short' })}</small></span></label>))}</div></fieldset>
    <fieldset><legend>{words.pickHour}</legend><div className="hours">{slots.filter((one) => one.slot.startsWith(day) && day).map((one) => (
      <label key={one.slot}><input type="radio" name="slot" value={one.slot} disabled={one.free === 0} />
        <span><b><bdi>{one.slot.slice(11, 16)}</bdi></b><small>{one.free === 0 ? words.benchFull : fill(words.benches, { n: one.free })}</small></span></label>))}</div></fieldset>
    <NeedsAccount>
      <label className="wide">{words.repair}<input ref={noteField} name="note" maxLength={300} /></label>
      <RepairNote field={noteField} />
      <button type="submit" disabled={busy}>{words.bookButton}</button>
    </NeedsAccount>{note}{problem ? <p role="alert">{problem}</p> : null}
  </form>;
}

interface Repair { id: string; slot: string; note: string }
export function Repairs() {
  const { locale, words } = useLanguage();
  const signedIn = useVisit()?.signedIn === true;
  const [repairs, setRepairs] = useState<Repair[] | null>(null);
  const [note, setNote] = useState('');
  const load = useCallback(() => send<Repair[]>('/api/shop/repairs', {}).then(setRepairs, (error: unknown) => setNote(wordsOf(words, error))), [words]);
  useEffect(() => { if (signedIn) void load(); }, [signedIn, load]);
  if (!signedIn) return null;
  const cancel = async (id: string) => {
    try { await send('/api/shop/cancel', { id }); setNote(words.cancelled); } catch (error) { setNote(wordsOf(words, error)); }
    await load();
  };
  const when = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short' });
  return <section><h2>{words.repairs}</h2>{repairs === null ? <p className="waiting" /> : repairs.length === 0
    ? <p className="empty"><span>{words.noRepairs}</span> <To href="/workshop">{words.workshop}</To></p>
    : <ul className="tickets">{repairs.map((one) => (
      <li key={one.id}><span><strong>{when.format(new Date(one.slot))}</strong><span dir="auto">{one.note}</span></span>
        <button type="button" className="quiet" onClick={() => void cancel(one.id)}>{words.cancel}</button></li>))}</ul>}
    {note ? <p role="status">{note}</p> : null}</section>;
}

interface Order { id: string; sku: string; quantity: number; total_cents: number; status: string }
export function Orders() {
  const { locale, words } = useLanguage();
  const signedIn = useVisit()?.signedIn === true;
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => { if (signedIn) send<Order[]>('/api/shop/orders', {}).then(setOrders, (error) => setNote(wordsOf(words, error))); }, [signedIn]);
  if (!signedIn) return null;
  const refund = async (orderId: string) => {
    try {
      await send('/api/refund/request', { call: { name: 'request_refund', arguments: { orderId, reason: words.refundReason } }, expiresAt: Date.now() + 86_400_000 });
      setNote(words.refundWaits);
    } catch (error) { setNote(wordsOf(words, error)); }
  };
  return <section><h2>{words.orders}</h2>{orders === null ? <p className="waiting" /> : orders.length === 0 ? <p className="empty"><span>{words.noOrders}</span> <To href="/parts">{words.browse}</To></p> : <ul className="tickets">{orders.map((order) => (
    <li key={order.id}><PartDrawing sku={order.sku} /><span><strong>{partName(words, { sku: order.sku, name: order.sku })}</strong><bdi>{order.quantity} × {order.sku}</bdi></span><b>{priceOf(locale, order.total_cents)}</b>
      {order.status === 'placed' ? <button type="button" className="quiet" onClick={() => void refund(order.id)}>{words.refund}</button> : <span>{words.refunded}</span>}</li>))}</ul>}
    {note ? <p role="status">{note}</p> : null}</section>;
}
