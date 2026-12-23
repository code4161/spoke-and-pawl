'use client';
import { PROPERTIES } from '@/domain/fit.ts';
import type { Property } from '@/domain/fit.ts';
import { useLanguage } from './Language.tsx';
import { Assistant, useVisit } from './Shop.tsx';

// Everyone gets the measuring guide. Only the assistant's group also gets the chat.
export function AskPage() {
  const arm = useVisit()?.arm;
  const { words } = useLanguage();
  return (
    <>
      {arm === 'assistant' ? <><p>{words.askText}</p><Assistant form="inline" /></> : null}
      <h2>{words.measureTitle}</h2>
      <dl>{(Object.keys(PROPERTIES) as Property[]).filter((name) => name !== 'padShape').map((name) => (
        <div key={name}><dt>{words.labels[name]}</dt><dd>{words.measure[name]}</dd></div>))}</dl>
    </>
  );
}
