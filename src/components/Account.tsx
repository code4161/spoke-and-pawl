'use client';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { useEffect, useState } from 'react';
import { hrefOf } from '@/i18n/locales.ts';
import { PasskeyDrawing } from './drawings.tsx';
import { To, useLanguage } from './Language.tsx';
import { send, useVisit, wordsOf } from './Shop.tsx';

type Doing = 'create' | 'open' | 'leave';
const STEPS: Record<Doing, () => Promise<unknown>> = {
  create: async () => {
    const optionsJSON = await send<Parameters<typeof startRegistration>[0]['optionsJSON']>('/api/passkey/register-options', {});
    await send('/api/passkey/register', { response: await startRegistration({ optionsJSON }) });
  },
  open: async () => {
    const optionsJSON = await send<Parameters<typeof startAuthentication>[0]['optionsJSON']>('/api/passkey/sign-in-options', {});
    await send('/api/passkey/sign-in', { response: await startAuthentication({ optionsJSON }) });
  },
  // The chat keeps its talk in the tab, and it may name orders the next person should not read.
  leave: async () => { await send('/api/passkey/sign-out', {}); window.sessionStorage.clear(); },
};

// The page knows who is signed in before it is drawn, so neither view flashes past on the way to the other.
// One door at a time: a browser that has opened this shop's account before signs in, any other creates one. Asking a new
// visitor to sign in would only bring up an empty passkey prompt.
export function AccountDoor({ signedIn, known, next }: { signedIn: boolean; known: boolean; next: string | null }) {
  const { locale, words } = useLanguage();
  const [returning, setReturning] = useState(known);
  useEffect(() => { if (signedIn) document.cookie = 'known_here=1; Path=/; Max-Age=31536000; SameSite=Lax'; }, [signedIn]);
  const ready = useVisit() !== null;
  const [doing, setDoing] = useState<Doing | null>(null);
  const [problem, setProblem] = useState('');
  const run = (what: Doing) => async () => {
    setDoing(what); setProblem('');
    try {
      await STEPS[what]();
      if (what !== 'leave') document.cookie = 'known_here=1; Path=/; Max-Age=31536000; SameSite=Lax';
      if (next && what !== 'leave') window.location.assign(hrefOf(locale, next)); else window.location.reload();
    } catch (error) { setProblem(wordsOf(words, error)); setDoing(null); }
  };
  const note = problem ? <p role="alert">{problem}</p> : null;
  if (signedIn) return (
    <div className="title"><h1>{words.accountTitle}</h1>
      <div className="actions"><p className="signed-in">{words.signedIn}</p>
        <button type="button" className="quiet" disabled={!ready || doing !== null} onClick={run('leave')}>{words.signOut}</button>{note}</div></div>
  );
  return <>
    <div className="stage key-stage">
      <div className="stage-words"><h1>{returning ? words.backHere : words.newHere}</h1><p>{returning ? words.backHereText : words.accountText}</p></div>
      <div className="key-figure"><PasskeyDrawing />
        <ul>{[words.keyKept, words.keyOpens, words.keyFits].map((text) => <li key={text}>{text}</li>)}</ul></div>
    </div>
    <div className="door">
      <button type="button" disabled={!ready || doing !== null} onClick={run(returning ? 'open' : 'create')}>
        {doing ? words.keyWaits : returning ? words.signIn : words.createAccount}</button>
      <p>{returning ? words.openHint : words.newHereText}</p>
      <p className="other">{returning ? words.noKey : words.haveKey} <button type="button" className="link" disabled={doing !== null}
        onClick={() => { setReturning(!returning); setProblem(''); }}>{returning ? words.createAccount : words.signIn}</button></p>
      {note}
    </div>
    <section><h2>{words.keyUses}</h2>
      <dl className="uses">
        <div><dt><To href="/parts">{words.orders}</To></dt><dd>{words.useOrders}</dd></div>
        <div><dt><To href="/workshop">{words.repairs}</To></dt><dd>{words.useRepairs}</dd></div>
        <div><dt>{words.refunds}</dt><dd>{words.useRefunds}</dd></div>
      </dl></section>
  </>;
}
