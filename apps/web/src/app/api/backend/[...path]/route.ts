import { NextResponse, type NextRequest } from 'next/server';

/**
 * Thin same-origin proxy to the Hono API.
 *
 * The browser always calls `/api/backend/*` on this Next.js server; we forward
 * the request to `${API_URL}/api/*` using the server-side `API_URL` env var.
 * Benefits: no CORS configuration needed, and the backend address/config never
 * leaks into the client bundle.
 */
const API_URL = process.env.API_URL ?? 'http://localhost:8787';
const MAX_BODY_BYTES = 5 * 1024 * 1024 + 64 * 1024;

async function readLimitedBody(request: NextRequest): Promise<ArrayBuffer | null> {
  const length = Number(request.headers.get('content-length'));
  if (length > MAX_BODY_BYTES) return null;
  if (!request.body) return new ArrayBuffer(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      void reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body.buffer;
}

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ path: string[] }> };

async function proxy(request: NextRequest, context: RouteContext): Promise<Response> {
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
    const body = hasBody ? await readLimitedBody(request) : undefined;
    if (body === null) {
      return NextResponse.json({ error: { message: 'Ukuran permintaan terlalu besar.', code: 'file_too_large' } }, { status: 413 });
    }
    const upstream = await fetch(target, {
      method,
      headers,
      body,
      cache: 'no-store',
    });

    const payload = await upstream.arrayBuffer();
    const responseHeaders = new Headers({
      'content-type': upstream.headers.get('content-type') ?? 'application/json',
    });
    const setCookie = upstream.headers.get('set-cookie');
    if (setCookie) responseHeaders.set('set-cookie', setCookie);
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
