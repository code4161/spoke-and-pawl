import { serveRefund } from '@/server/http.ts';
import { runtime } from '@/server/runtime.ts';

export async function POST(request: Request, { params }: { params: Promise<{ step: string }> }) {
  return serveRefund(request, (await params).step, await runtime());
}
