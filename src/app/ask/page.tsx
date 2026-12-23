import { AskPage } from '@/components/AskPage.tsx';
import { language } from '@/i18n/server.ts';

export default async function Ask() {
  const { words } = await language();
  return <><div className="title"><h1>{words.askTitle}</h1><p>{words.askText}</p></div><AskPage /></>;
}
