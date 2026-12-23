import { serverCard } from '@/server/discovery.ts';
import { runtime } from '@/server/runtime.ts';

export const dynamic = 'force-dynamic';
export const GET = async () => serverCard((await runtime()).siteUrl);
