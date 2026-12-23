'use client';
import { useState } from 'react';
import type { CSSProperties } from 'react';
import type { Locale } from '@/i18n/locales.ts';
import { fill } from '@/i18n/locales.ts';
import { useLanguage } from './Language.tsx';

export interface Slot { slot: string; free: number }
const DAY = 86_400_000;
// Weeks open on the day the reader's own calendars do: Sunday in Hebrew, Saturday in Arabic, Monday elsewhere.
const FIRST: Record<Locale, number> = { en: 1, fr: 1, zh: 1, he: 0, ar: 6 };
const BENCH_HOURS = 16;

// One month of the workshop. A day without hours is closed, past or too far ahead, and cannot be chosen.
export function Calendar({ slots, day, onDay }: { slots: Slot[]; day: string; onDay: (day: string) => void }) {
  const { locale, words } = useLanguage();
  const months = [...new Set(slots.map((one) => one.slot.slice(0, 7)))];
  const [chosen, setChosen] = useState<string | null>(null);
  const month = chosen ?? (day.slice(0, 7) || months[0]);
  if (!month) return <div className="calendar" />;
  const free = new Map<string, number>();
  for (const one of slots) free.set(one.slot.slice(0, 10), (free.get(one.slot.slice(0, 10)) ?? 0) + one.free);
  const name = (date: Date | string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(date));
  const first = new Date(`${month}-01T00:00:00Z`), lead = (first.getUTCDay() - FIRST[locale] + 7) % 7;
  const start = first.getTime() - lead * DAY, length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const at = months.indexOf(month);
  const turn = (to: string | undefined, back: boolean) => (to
    ? <button type="button" className="quiet" data-back={back || undefined} aria-label={name(`${to}-01`, { month: 'long', year: 'numeric' })} onClick={() => setChosen(to)}>{name(`${to}-01`, { month: 'long' })}</button> : <span />);
  return (
    <div className="calendar">
      <div className="month"><h2 aria-live="polite">{name(first, { month: 'long', year: 'numeric' })}</h2>{turn(months[at - 1], true)}{turn(months[at + 1], false)}</div>
      <div className="days">
        {Array.from({ length: 7 }, (_, i) => <small key={i} aria-hidden="true">{name(new Date(start + i * DAY), { weekday: 'short' })}</small>)}
        {Array.from({ length: lead }, (_, i) => <i key={i} />)}
        {Array.from({ length }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, '0')}`, left = free.get(date), number = name(date, { day: 'numeric' }).replace('日', '');
          if (left === undefined) return <span key={date} className="closed">{number}</span>;
          return (
            <label key={date}><input type="radio" name="day" value={date} checked={date === day} disabled={left === 0} onChange={() => onDay(date)}
              aria-label={`${name(date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${left === 0 ? words.benchFull : fill(words.benches, { n: left })}`} />
              <span><b>{number}</b><i style={{ '--left': left / BENCH_HOURS } as CSSProperties} /></span></label>
          );
        })}
      </div>
    </div>
  );
}
