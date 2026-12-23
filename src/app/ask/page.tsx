import { AskPage } from '@/components/AskPage.tsx';
import { language } from '@/i18n/server.ts';

export default async function Ask() { return <><h1>{(await language()).words.askTitle}</h1><AskPage /></>; }
