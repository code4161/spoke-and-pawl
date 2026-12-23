import { Orders, Repairs } from '@/components/Forms.tsx';
import { PasskeyAccount } from '@/components/Shop.tsx';
import { language } from '@/i18n/server.ts';

export default async function Account() {
  const { words } = await language();
  return <><div className="title"><h1>{words.accountTitle}</h1><p>{words.accountText}</p></div><PasskeyAccount /><Orders /><Repairs /></>;
}
