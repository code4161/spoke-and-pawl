import { language } from '@/i18n/server.ts';

export default async function NotFound() { return <h1>{(await language()).words.notFound}</h1>; }
