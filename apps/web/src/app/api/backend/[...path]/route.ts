import { backend } from '@/lib/backend';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

type RouteContext = { params: Promise<{ path: string[] }> };

async function handle(request: Request, context: RouteContext): Promise<Response> {
  const { path } = await context.params;
  const url = new URL(request.url);
  url.pathname = `/api/${path.map(encodeURIComponent).join('/')}`;
  return backend.fetch(new Request(url, request));
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const DELETE = handle;
