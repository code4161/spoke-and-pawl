import { serveVisit } from '@/server/http.ts';
import { runtime } from '@/server/runtime.ts';

export const POST = async (request: Request) => serveVisit(request, await runtime());
