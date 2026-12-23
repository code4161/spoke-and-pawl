import { serveMcp } from '@/server/http.ts';
import { runtime } from '@/server/runtime.ts';

// For the search bar and partner sites: the same server, which here never reads who is signed in.
const answer = async (request: Request) => serveMcp(request, await runtime(), 'public');
export { answer as DELETE, answer as GET, answer as POST };
