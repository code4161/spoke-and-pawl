import { PartDrawing } from '@/components/drawings.tsx';
import { To } from '@/components/Language.tsx';
import { language } from '@/i18n/server.ts';

export default async function NotFound() {
  const { words } = await language();
  return <div className="product"><PartDrawing sku="CH-11" /><div><h1>{words.notFound}</h1><p className="actions"><To href="/parts" className="button">{words.browse}</To></p></div></div>;
}
