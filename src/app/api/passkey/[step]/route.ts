import { servePasskey } from '@/server/http.ts';
import { runtime } from '@/server/runtime.ts';

export async function POST(request: Request, { params }: { params: Promise<{ step: string }> }) {
  return servePasskey(request, (await params).step, await runtime());
}
