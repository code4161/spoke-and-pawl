'use client';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { AiConnect } from '@tensorpass/aiconnect';
import type { ApprovalPolicy, CosignTicket } from '@tensorpass/aiconnect';
import { AiChatInline, AiChatPopup, AiConnectProvider } from '@tensorpass/aiconnect-react';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { chatPolicy, toolLabels } from './chatPolicy.ts';

export async function send<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
  const answer = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(answer.error ?? 'The shop did not answer.');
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

export function Shop({ children }: { children: ReactNode }) {
  const [client] = useState(() => new AiConnect({
    siteKey: process.env.NEXT_PUBLIC_TENSORPASS_SITE_KEY, signInCallback: '/aiconnect/callback' }));
  const [visit, setVisit] = useState<Visit | null>(null);
  useEffect(() => { send<Visit>('/api/visit', {}).then(setVisit, () => setVisit({ arm: 'control', signedIn: false })); }, []);
  return (
    <AiConnectProvider client={client} locale="en">
      <VisitContext.Provider value={visit}>{children}</VisitContext.Provider>
    </AiConnectProvider>
  );
}

const shared = {
  system: chatPolicy.instructions, mcp: '/api/mcp', guards: chatPolicy, toolLabels, approval, attachments: {}, credit: true,
  placeholder: 'What broke, or what are you looking for?',
  suggestions: ['Will an 11-speed cassette fit my wheel?', 'My chain skips. What should I check?', 'Which tyre fits my frame?'],
};

// The control group sees the shop without the assistant, which is what the comparison measures.
export function Assistant({ form, about }: { form: 'popup' | 'inline'; about?: string }) {
  const visit = useVisit();
  const path = usePathname();
  if (visit?.arm !== 'assistant') return null;
  // A page with a chat of its own shows no second one.
  if (form === 'popup' && (path === '/ask' || path.startsWith('/parts/') || path === '/staff')) return null;
  const props = about ? { ...shared, system: `${shared.system}\nThe rider is looking at this part: ${about}` } : shared;
  const asked = () => track('question_sent');
  if (form === 'inline') return <div onSubmitCapture={asked}><AiChatInline {...props} title="Ask about the fit" /></div>;
  return (
    <div onSubmitCapture={asked}>
      <AiChatPopup {...props} title="Workshop bench" launcherLabel="Check a part"
        onOpenChange={(open, { restored }) => { if (open && !restored) track('chat_opened'); }} />
    </div>
  );
}

export function PasskeyAccount() {
  const visit = useVisit();
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const run = (work: () => Promise<unknown>) => async () => {
    setBusy(true); setProblem('');
    try { await work(); window.location.reload(); } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That did not work.'); setBusy(false);
    }
  };
  if (!visit) return <p>Opening your account…</p>;
  if (visit.signedIn) return <p>You are signed in. </p>;
  return (
    <div className="actions">
      <button type="button" disabled={busy} onClick={run(async () => {
        const optionsJSON = await send<Parameters<typeof startRegistration>[0]['optionsJSON']>('/api/passkey/register-options', {});
        await send('/api/passkey/register', { response: await startRegistration({ optionsJSON }) });
      })}>Create an account with a passkey</button>
      <button type="button" className="quiet" disabled={busy} onClick={run(async () => {
        const optionsJSON = await send<Parameters<typeof startAuthentication>[0]['optionsJSON']>('/api/passkey/sign-in-options', {});
        await send('/api/passkey/sign-in', { response: await startAuthentication({ optionsJSON }) });
      })}>Sign in</button>
      {problem ? <p role="alert">{problem}</p> : null}
    </div>
  );
}

interface Waiting { id: string; reason: string; sku: string; quantity: number; total_cents: number }
export function StaffDesk() {
  const visit = useVisit();
  const [code, setCode] = useState('');
  const [items, setItems] = useState<Waiting[] | null>(null);
  const [problem, setProblem] = useState('');
  const attempt = async (work: () => Promise<unknown>) => {
    setProblem('');
    try { await work(); setItems(await send<Waiting[]>('/api/refund/waiting', {})); } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That did not work.');
    }
  };
  const staff = visit?.staff === true;
  useEffect(() => { if (staff) void attempt(async () => undefined); }, [staff]);
  return (
    <>
      {items === null ? (
        <form className="actions" onSubmit={(event) => { event.preventDefault(); void attempt(() => send('/api/refund/staff-sign-in', { code })); }}>
          <label>Staff code <input type="password" autoComplete="off" value={code} onChange={(event) => setCode(event.target.value)} /></label>
          <button type="submit">Open the desk</button>
        </form>
      ) : items.length === 0 ? <p>No refund is waiting.</p> : (
        <ul className="parts">{items.map((item) => (
          <li key={item.id}>
            <strong>{item.quantity} × {item.sku}, €{(item.total_cents / 100).toFixed(2)}</strong><p>{item.reason}</p>
            <div className="actions">
              <button type="button" onClick={() => void attempt(() => send('/api/refund/decide', { id: item.id, decision: 'approved' }))}>Refund</button>
              <button type="button" className="quiet" onClick={() => void attempt(() => send('/api/refund/decide', { id: item.id, decision: 'refused' }))}>Refuse</button>
            </div>
          </li>))}
        </ul>)}
      {problem ? <p role="alert">{problem}</p> : null}
    </>
  );
}
