import { FitChecker } from '@/components/Forms.tsx';
import { To } from '@/components/Language.tsx';
import { Assistant } from '@/components/Shop.tsx';
import { language } from '@/i18n/server.ts';

export default async function Home() {
  const { words } = await language();
  return (
    <section className="hero">
      <h1>{words.homeTitle}</h1>
      <p>{words.homeText}</p>
      <FitChecker />
      <Assistant form="search" />
      <div className="actions"><To href="/ask">{words.notSure}</To><To href="/parts">{words.browse}</To></div>
    </section>
  );
}
