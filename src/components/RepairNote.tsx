'use client';
import { useAiConnect } from '@tensorpass/aiconnect-react';
import { useState } from 'react';
import type { RefObject } from 'react';
import { LANGUAGE_NAMES } from '@/i18n/locales.ts';
import { useLanguage } from './Language.tsx';
import { useVisit } from './Shop.tsx';

const LIMIT = 300;
// The OpenAI SDK as a site already using it would: its requests go to the visitor's own AI through the wallet, and the
// shop holds no key. The suggestion stands apart, so the rider's own words stay until they choose it.
export function RepairNote({ field }: { field: RefObject<HTMLInputElement | null> }) {
  const { client, state, openPicker } = useAiConnect();
  const { locale, words } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  if (useVisit()?.arm !== 'assistant') return null;
  const write = async () => {
    const rough = field.current?.value.trim();
    if (!rough) { field.current?.focus(); return; }
    if (state.status !== 'connected') { openPicker(); return; }
    setBusy(true); setProblem(''); setText('');
    try {
      const { default: OpenAI } = await import('openai');
      const answer = await new OpenAI(client.sdkOptions).chat.completions.create({
        model: 'visitor', max_tokens: 200,
        messages: [
          { role: 'system', content: `Rewrite a rider's words as one clear note for a bike mechanic, in ${LANGUAGE_NAMES[locale]}, under 40 words. Keep every fact and add none: no cause, no part and no price the rider did not name. Answer with the note alone.` },
          { role: 'user', content: rough }],
      });
      const note = answer.choices[0]?.message.content?.trim().slice(0, LIMIT);
      if (!note) throw new Error('The answer was empty.');
      setText(note);
    } catch (error) { console.error('repair note', error); setProblem(words.errors.failed); }
    setBusy(false);
  };
  return (
    <div className="note-help">
      <button type="button" className="quiet" disabled={busy} onClick={() => void write()}>{busy ? words.noteBusy : words.noteHelp}</button>
      {text ? <div role="status"><p dir="auto">{text}</p>
        <button type="button" className="quiet" onClick={() => { if (field.current) field.current.value = text; setText(''); field.current?.focus(); }}>{words.noteUse}</button></div> : null}
      {problem ? <p role="alert">{problem}</p> : null}
    </div>
  );
}
