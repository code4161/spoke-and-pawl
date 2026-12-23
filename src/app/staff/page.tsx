import type { Metadata } from 'next';
import { StaffDesk } from '@/components/Shop.tsx';

export const metadata: Metadata = { title: 'Refund desk', robots: { index: false } };
export default function Staff() { return <><h1>Refund desk</h1><StaffDesk /></>; }
