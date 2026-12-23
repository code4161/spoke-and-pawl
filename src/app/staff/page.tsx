import type { Metadata } from 'next';
import { StaffDesk } from '@/components/Shop.tsx';
import { language } from '@/i18n/server.ts';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await language()).words.staffTitle, robots: { index: false } };
}
export default async function Staff() { return <><h1>{(await language()).words.staffTitle}</h1><StaffDesk /></>; }
