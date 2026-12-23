import Link from 'next/link';
import { FitChecker } from '@/components/Forms.tsx';

export default function Home() {
  return (
    <section className="hero">
      <h1>Will this part fit my bike?</h1>
      <p>Fill in what you know. You leave with the part that fits, or a bench booked in the workshop.</p>
      <FitChecker />
      <div className="actions"><Link href="/ask">Not sure what you have?</Link><Link href="/parts">Browse the parts</Link></div>
    </section>
  );
}
