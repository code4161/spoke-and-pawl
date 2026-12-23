'use client';
import { startAuthentication } from '@simplewebauthn/browser';
import type { ApprovalPolicy, CosignTicket } from '@tensorpass/aiconnect';
import { AiChatInline, AiChatPage, AiChatPanel, AiChatPopup, AiConnectProvider, AiSearch, useAiConnect } from '@tensorpass/aiconnect-react';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { priceOf, splitPath } from '@/i18n/locales.ts';
import type { Locale } from '@/i18n/locales.ts';
import type { ErrorCode, Words } from '@/i18n/messages.ts';
import { actionDetails } from './ActionDetails.tsx';
import { aiClient } from './aiClient.ts';
import { chatPolicy, PUBLIC_MCP, publicGuards } from './chatPolicy.ts';
import { PartDrawing } from './drawings.tsx';
import { fitCards } from './FitCards.tsx';
import { shopTools } from './shopTools.ts';
import { LanguageProvider, useLanguage } from './Language.tsx';

// The message is a code the page words in its language, see wordsOf.
export class ShopError extends Error {
  readonly code: string;
  constructor(code: string) { super(code); this.code = code; }
}
export function wordsOf(words: Words, error: unknown): string {
  if (error instanceof ShopError) return words.errors[error.code as ErrorCode] ?? words.errors.failed;
  // The browser's own name for a passkey prompt that was closed or timed out.
  if (error instanceof Error && error.name === 'NotAllowedError') return words.errors.passkey_cancelled;
  return words.errors.failed;
}

export async function send<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal,
  }).catch((error: unknown) => { throw signal?.aborted ? error : new ShopError('no_answer'); });
  const answer = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!response.ok || answer === null) throw new ShopError(answer?.error ?? 'no_answer');
  return answer;
}
const track = (kind: string) => navigator.sendBeacon('/api/track', kind);

export interface Visit { arm: 'assistant' | 'control'; signedIn: boolean; staff?: boolean }
const VisitContext = createContext<Visit | null>(null);
export const useVisit = () => useContext(VisitContext);

const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
});

// Asks the customer's passkey to confirm one exact call, and gives the token the server signs for it.
export async function confirmCall(call: { name: string; arguments: Record<string, unknown> }, signal?: AbortSignal) {
  const optionsJSON = await send<Parameters<typeof startAuthentication>[0]['optionsJSON']>(
    '/api/passkey/approve-options', { call }, signal);
  const response = await startAuthentication({ optionsJSON });
  return (await send<{ token: string }>('/api/passkey/approve', { call, response }, signal)).token;
}

const approval: ApprovalPolicy = {
  mode: 'ask',
  factor: 'passkey',
  rules: [
    { tool: 'place_order', effect: 'verify' },
    { tool: 'request_refund', effect: 'cosign' },
    { tool: 'book_repair', effect: 'ask' },
    { tool: 'cancel_repair', effect: 'ask' },
  ],
  async verifyAction({ call, signal }) {
    return confirmCall({ name: call.name, arguments: call.arguments }, signal);
  },
  requestCosign: ({ call, expiresAt }) =>
    send<CosignTicket>('/api/refund/request', { call: { name: call.name, arguments: call.arguments }, expiresAt }),
  async cosignOutcome(ticket, signal) {
    for (;;) {
      const { state } = await send<{ state: string }>('/api/refund/state', { id: ticket.id }, signal);
      if (state === 'approved') return { status: 'approved', result: 'The order is refunded.' };
      if (state === 'refused') return { status: 'refused' };
      if (state !== 'waiting') return { status: 'expired' };
      await pause(4000, signal);
    }
  },
  async withdrawCosign(ticket) { await send('/api/refund/withdraw', { id: ticket.id }); },
};

export function Shop({ children, locale, words }: { children: ReactNode; locale: Locale; words: Words }) {
  const [visit, setVisit] = useState<Visit | null>(null);
  useEffect(() => {
    // ?preview=assistant always shows the assistant, for someone who came to look at it.
    const preview = new URLSearchParams(window.location.search).get('preview') === 'assistant';
    send<Visit>('/api/visit', preview ? { preview } : {}).then(setVisit, () => setVisit({ arm: 'control', signedIn: false }));
    // The customer may have signed in or out in another tab.
    const again = () => { if (document.visibilityState === 'visible') send<Visit>('/api/visit', {}).then(setVisit, () => undefined); };
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, []);
  const client = useMemo(aiClient, []);
  return (
    <LanguageProvider locale={locale} words={words}>
      <AiConnectProvider client={client} locale={locale}>
        <VisitContext.Provider value={visit}>{children}</VisitContext.Provider>
      </AiConnectProvider>
    </LanguageProvider>
  );
}

const shared = {
  system: chatPolicy.instructions, guards: chatPolicy, approval, attachments: {}, credit: true, renderToolResults: fitCards, approvalDetails: actionDetails,
};

// The control group sees the shop without the assistant, which is what the comparison measures.
export function Assistant({ form, about, looked }: { form: 'popup' | 'inline' | 'home' | 'search' | 'page'; about?: string; looked?: string }) {
  const visit = useVisit();
  const { client, state } = useAiConnect();
  const tools = useMemo(() => shopTools(client), [client]);
  const { path } = splitPath(usePathname());
  const { words } = useLanguage();
  if (visit?.arm !== 'assistant') return null;
  // A page with a chat of its own shows no second one.
  if (form === 'popup' && (path === '/' || path === '/ask' || path.startsWith('/parts/') || path === '/staff')) return null;
  const free = state.status === 'noWallet' && state.free !== undefined;
  const worded = { ...shared, tools, footer: free ? <span className="free-note">{words.chat.freeNote}</span> : undefined, toolLabels: words.tools, placeholder: words.chat.placeholder, suggestions: words.chat.suggestions };
  const props = about ? { ...worded, system: `${shared.system}\nThe rider is looking at this part: ${about}` } : worded;
  const asked = () => track('question_sent');
  if (form === 'home') return <section className="ask-band" onSubmitCapture={asked}><h2>{words.homeAsk}</h2><AiChatInline {...props} title={words.chat.inlineTitle} /></section>;
  // One question and one answer, for a rider whose words matched nothing in the list. The chat beside it takes the rest.
  if (form === 'search') return <section className="ask-band" onSubmitCapture={asked}><h2>{words.homeAsk}</h2>
    <AiSearch {...props} tools={undefined} mcp={PUBLIC_MCP} guards={publicGuards} footer={undefined} suggestions={looked ? [looked] : words.chat.suggestions} /></section>;
  if (form === 'page') return <div onSubmitCapture={asked}><AiChatPage {...props} title={words.chat.inlineTitle} launcherLabel={words.fullScreen} /></div>;
  if (form === 'inline') return <div onSubmitCapture={asked}><AiChatInline {...props} title={words.chat.inlineTitle} /></div>;
  // Beside the calendar and the orders the chat docks at the edge, so both stay in view. Elsewhere it floats.
  const Floating = path === '/workshop' || path === '/account' ? AiChatPanel : AiChatPopup;
  return (
    <div className={Floating === AiChatPanel ? 'docked' : undefined} onSubmitCapture={asked}>
      <Floating {...props} title={words.chat.popupTitle} launcherLabel={words.chat.launcher}
        onOpenChange={(open, { restored }) => { if (open && !restored) track('chat_opened'); }} />
    </div>
  );
}

interface Waiting { id: string; reason: string; sku: string; quantity: number; total_cents: number }
export function StaffDesk() {
  const { locale, words } = useLanguage();
  const visit = useVisit();
  const [code, setCode] = useState('');
  const [items, setItems] = useState<Waiting[] | null>(null);
  const [problem, setProblem] = useState('');
  const attempt = async (work: () => Promise<unknown>) => {
    setProblem('');
    try { await work(); setItems(await send<Waiting[]>('/api/refund/waiting', {})); } catch (error) {
      setProblem(wordsOf(words, error));
    }
  };
  const staff = visit?.staff === true;
  useEffect(() => { if (staff) void attempt(async () => undefined); }, [staff]);
  return (
    <>
      {items === null ? (
        <form className="actions" onSubmit={(event) => { event.preventDefault(); void attempt(() => send('/api/refund/staff-sign-in', { code })); }}>
          <label>{words.staffCode} <input type="password" autoComplete="off" value={code} onChange={(event) => setCode(event.target.value)} /></label>
          <button type="submit">{words.openDesk}</button>
        </form>
      ) : items.length === 0 ? <p>{words.noneWaiting}</p> : (
        <ul className="tickets">{items.map((item) => (
          <li key={item.id}>
            <PartDrawing sku={item.sku} /><span><strong>{item.quantity} × {item.sku}, {priceOf(locale, item.total_cents)}</strong><span dir="auto">{item.reason}</span></span>
            <div className="actions">
              <button type="button" onClick={() => void attempt(() => send('/api/refund/decide', { id: item.id, decision: 'approved' }))}>{words.refund}</button>
              <button type="button" className="quiet" onClick={() => void attempt(() => send('/api/refund/decide', { id: item.id, decision: 'refused' }))}>{words.refuse}</button>
            </div>
          </li>))}
        </ul>)}
      {problem ? <p role="alert">{problem}</p> : null}
    </>
  );
}
