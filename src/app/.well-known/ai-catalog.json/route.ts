import { aiCatalog } from '@/server/discovery.ts';
import { runtime } from '@/server/runtime.ts';

export const dynamic = 'force-dynamic';
export const GET = async () => aiCatalog((await runtime()).siteUrl);
