import { serveTrack } from '@/server/http.ts';
import { runtime } from '@/server/runtime.ts';

export const POST = async (request: Request) => serveTrack(request, await runtime());
