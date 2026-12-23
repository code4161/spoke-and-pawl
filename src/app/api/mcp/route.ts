import { serveMcp } from '@/server/http.ts';
import { runtime } from '@/server/runtime.ts';

const answer = async (request: Request) => serveMcp(request, await runtime());
export { answer as DELETE, answer as GET, answer as POST };
