'use client';
import { PROPERTIES, LABELS } from '@/domain/fit.ts';
import type { Property } from '@/domain/fit.ts';
import { Assistant, useVisit } from './Shop.tsx';

// Everyone gets the measuring guide. Only the assistant's group also gets the chat.
export function AskPage() {
  const arm = useVisit()?.arm;
  return (
    <>
      {arm === 'assistant' ? <><p>Send a photo, or say what is on the wheel.</p><Assistant form="inline" /></> : null}
      <h2>How to measure it yourself</h2>
      <dl>{(Object.keys(PROPERTIES) as Property[]).filter((name) => name !== 'padShape').map((name) => (
        <div key={name}><dt>{LABELS[name]}</dt><dd>{PROPERTIES[name]}</dd></div>))}</dl>
    </>
  );
}
