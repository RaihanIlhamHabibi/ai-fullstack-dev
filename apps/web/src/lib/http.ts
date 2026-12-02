/**
 * Browser-side helper for mutations. All requests go to this app's own
 * `/api/backend/*` proxy route handler, which forwards them to the Hono API —
 * so the browser stays same-origin and the backend URL is never exposed.
 */
export async function requestJson<T = unknown>(
  path: string,
  init: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new Error('Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.');
  }

  const text = await response.text();
  let body: unknown = {};
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = {};
    }
  }

  if (!response.ok) {
    const message =
      (body as { error?: { message?: string } })?.error?.message ??
      `Permintaan gagal (HTTP ${response.status})`;
    throw new Error(message);
  }

  return ((body as { data?: T }).data ?? body) as T;
}
