import { NextResponse, type NextRequest } from 'next/server';

/**
 * Same-origin API entry point: Hono runs in-process on Vercel, and local
 * development proxies to the separately running API service.
 *
 * The browser never receives the backend address or server-side configuration.
 */
const API_URL = process.env.API_URL ?? 'http://localhost:8787';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

type RouteContext = { params: Promise<{ path: string[] }> };

async function proxy(request: NextRequest, context: RouteContext): Promise<Response> {
  if (process.env.VERCEL) {
    const api = await import('@ats/api/vercel');
    return api.handle(request);
  }

  const { path } = await context.params;
  const target = `${API_URL}/api/${path.map(encodeURIComponent).join('/')}${request.nextUrl.search}`;

  const headers = new Headers();
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  const cookie = request.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie);

  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';

  try {
    const upstream = await fetch(target, {
      method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      cache: 'no-store',
    });

    const payload = await upstream.arrayBuffer();
    const responseHeaders = new Headers({
      'content-type': upstream.headers.get('content-type') ?? 'application/json',
    });
    const setCookie = upstream.headers.get('set-cookie');
    if (setCookie) responseHeaders.set('set-cookie', setCookie);
    const contentDisposition = upstream.headers.get('content-disposition');
    if (contentDisposition) responseHeaders.set('content-disposition', contentDisposition);
    const nosniff = upstream.headers.get('x-content-type-options');
    if (nosniff) responseHeaders.set('x-content-type-options', nosniff);
    return new NextResponse(payload, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return NextResponse.json(
      { error: { message: 'Tidak dapat menghubungi server API.', code: 'upstream_unreachable' } },
      { status: 502 },
    );
  }
}

export async function GET(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function POST(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}
