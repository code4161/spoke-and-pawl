// Measures what the assistant brings. A visitor is put in an arm by a keyed hash of their id: most see the assistant,
// the rest see the shop without it. The two groups are compared on everyone assigned, whether or not they used the
// chat, since people who choose to chat may have been readier to buy. Events hold no conversation text.
import { createHmac } from 'node:crypto';
import type { Queryable } from '../db/database.ts';

export type Arm = 'assistant' | 'control';
export const EVENT_KINDS = ['chat_opened', 'question_sent', 'fit_checked', 'order_placed', 'booking_made'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|curl|wget|python-|node-fetch/i;

export const isBot = (userAgent: string | null): boolean => !userAgent || BOT.test(userAgent);

export function armOf(visitorId: string, key: Buffer, controlShare = 0.2): Arm {
  const draw = createHmac('sha256', key).update(`arm:${visitorId}`).digest().readUInt32BE(0) / 2 ** 32;
  return draw < controlShare ? 'control' : 'assistant';
}

// The arm stored at the first visit stands, so a later change of the share moves nobody.
export async function assign(db: Queryable, visitorId: string, key: Buffer, controlShare?: number): Promise<Arm> {
  const arm = armOf(visitorId, key, controlShare);
  return (await db.query<{ arm: Arm }>(`insert into visitors (id, arm) values ($1, $2)
    on conflict (id) do update set id = excluded.id
    returning case when previewed then 'assistant' else arm end as arm`, [visitorId, arm])).rows[0]!.arm;
}

// A visitor who asked to see the assistant did not come by chance, so the comparison leaves them out for good.
export async function preview(db: Queryable, visitorId: string): Promise<void> {
  await db.query(`insert into visitors (id, arm, previewed) values ($1, 'assistant', true)
    on conflict (id) do update set previewed = true`, [visitorId]);
}

export async function record(db: Queryable, visitorId: string, kind: EventKind, ref = ''): Promise<void> {
  await db.query(`insert into events (visitor_id, kind, ref) select id, $2, $3 from visitors where id = $1
    on conflict do nothing`, [visitorId, kind, ref.slice(0, 80)]);
}

export interface ArmResult { visitors: number; converted: number }
export interface Comparison {
  assistant: ArmResult; control: ArmResult;
  difference: number | null; low: number | null; high: number | null;
}

function wilson({ visitors: n, converted: x }: ArmResult): [number, number] {
  const z = 1.96, p = x / n, centre = p + z * z / (2 * n);
  const half = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)), scale = 1 + z * z / n;
  return [(centre - half) / scale, (centre + half) / scale];
}

// The difference in the share of visitors who ordered or booked, with Newcombe's 95 percent interval.
export function compare(assistant: ArmResult, control: ArmResult): Comparison {
  if (assistant.visitors === 0 || control.visitors === 0) {
    return { assistant, control, difference: null, low: null, high: null };
  }
  const a = assistant.converted / assistant.visitors, c = control.converted / control.visitors;
  const [aLow, aHigh] = wilson(assistant), [cLow, cHigh] = wilson(control);
  return {
    assistant, control, difference: a - c,
    low: a - c - Math.hypot(a - aLow, cHigh - c), high: a - c + Math.hypot(aHigh - a, c - cLow),
  };
}

// Fixed before the first visitor. A comparison read again and again until it looks good finds a winner in pure chance,
// so it is read once: on the first PLANNED visitors, each followed for the same number of days.
export const PLANNED = 2000;
export const FOLLOW_DAYS = 7;
export type Reading =
  | { state: 'collecting' | 'waiting'; seen: number }
  | { state: 'ready'; seen: number; comparison: Comparison };

export async function results(db: Queryable, planned = PLANNED, now = new Date()): Promise<Reading> {
  const { rows: [enrolled] } = await db.query<{ seen: number; done: boolean | null }>(
    `select count(*)::int as seen, max(first_seen) <= $2::timestamptz - make_interval(days => $3) as done
     from (select first_seen from visitors where not previewed order by first_seen, id limit $1) planned`,
    [planned, now.toISOString(), FOLLOW_DAYS]);
  const seen = enrolled!.seen;
  if (seen < planned) return { state: 'collecting', seen };
  if (!enrolled!.done) return { state: 'waiting', seen };
  const { rows } = await db.query<ArmResult & { arm: Arm }>(
    `select v.arm, count(*)::int as visitors, count(*) filter (where exists (
        select 1 from events e where e.visitor_id = v.id and e.kind in ('order_placed', 'booking_made')
          and e.created_at <= v.first_seen + make_interval(days => $2)))::int as converted
     from (select id, arm, first_seen from visitors where not previewed order by first_seen, id limit $1) v group by v.arm`,
    [planned, FOLLOW_DAYS]);
  const of = (arm: Arm): ArmResult => {
    const row = rows.find((entry) => entry.arm === arm);
    return { visitors: row?.visitors ?? 0, converted: row?.converted ?? 0 };
  };
  return { state: 'ready', seen, comparison: compare(of('assistant'), of('control')) };
}
