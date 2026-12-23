'use client';
import { PROPERTIES } from '@/domain/fit.ts';
import type { Property } from '@/domain/fit.ts';
import { MeasureDrawing } from './drawings.tsx';
import { useLanguage } from './Language.tsx';
import { Assistant, useVisit } from './Shop.tsx';

// Everyone gets the measuring guide. Only the assistant's group also gets the chat.
export function AskPage() {
  const arm = useVisit()?.arm;
  const { words } = useLanguage();
  return (
    <div className="duo">
      {arm === 'assistant' ? <div className="ask-chat"><Assistant form="inline" /><Assistant form="page" /></div> : null}
      <section><h2>{words.measureTitle}</h2>
      <dl className="measures">{(Object.keys(PROPERTIES) as Property[]).filter((name) => name !== 'padShape').map((name) => (
        <div key={name}><MeasureDrawing property={name} /><dt>{words.labels[name]}</dt><dd>{words.measure[name]}</dd></div>))}</dl></section>
    </div>
  );
}
