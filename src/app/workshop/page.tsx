import { BookingForm } from '@/components/Forms.tsx';
import { language } from '@/i18n/server.ts';

export default async function Workshop() {
  const { words } = await language();
  return <><div className="title"><h1>{words.workshop}</h1><p>{words.workshopText}</p></div><BookingForm /></>;
}
