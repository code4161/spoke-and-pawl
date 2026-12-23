import { BookingForm } from '@/components/Forms.tsx';

export default function Workshop() {
  return (
    <>
      <h1>Workshop</h1>
      <p>Two benches, Monday to Saturday. Repairs start on the hour from 09:00 to 16:00 UTC.</p>
      <BookingForm />
    </>
  );
}
