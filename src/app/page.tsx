import { CheckTable } from '@/components/CheckTable.tsx';
import { PartDrawing } from '@/components/drawings.tsx';
import { FitChecker } from '@/components/Forms.tsx';
import { To } from '@/components/Language.tsx';
import { Assistant } from '@/components/Shop.tsx';
import { RANGE } from '@/domain/catalog.ts';
import { checkFit } from '@/domain/fit.ts';
import { partName } from '@/i18n/locales.ts';
import { language } from '@/i18n/server.ts';

export default async function Home() {
  const { words } = await language();
  const example = RANGE.find((part) => part.sku === 'CS-MS12')!;
  const { checks } = checkFit(example.rules, { speeds: 11 });
  return (
    <div className="home">
      <FitChecker title={words.homeTitle} text={words.homeText} />
      <Assistant form="search" />
      <section className="proof">
        <PartDrawing sku={example.sku} label={partName(words, example)} />
        <div><h2>{words.checkTitle}</h2><p>{words.checkText}</p><CheckTable checks={checks} words={words} atLeast={{}} /></div>
      </section>
      <div className="actions"><To href="/parts" className="button">{words.browse}</To><To href="/ask">{words.notSure}</To></div>
    </div>
  );
}
