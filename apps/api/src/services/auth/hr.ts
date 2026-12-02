import { createMiddleware } from 'hono/factory';
import { and, eq, gt } from 'drizzle-orm';
import type { Db } from '../../db/index.js';
import { hrSessions } from '../../db/schema.js';
import { AppError } from '../../lib/errors.js';
import { hashSessionToken, readCookie } from './session.js';

export const HR_SESSION_COOKIE = 'ats_hr_session';
export const HR_SESSION_TTL_SECONDS = 8 * 60 * 60;

export async function getAuthenticatedHrEmail(
  db: Db,
  cookieHeader: string | undefined,
  configuredEmail: string | undefined,
): Promise<string | null> {
  const token = readCookie(cookieHeader, HR_SESSION_COOKIE);
  if (!token || !configuredEmail) return null;

  const [session] = await db
    .select({ email: hrSessions.accountEmail })
    .from(hrSessions)
    .where(
      and(
        eq(hrSessions.tokenHash, hashSessionToken(token)),
        eq(hrSessions.accountEmail, configuredEmail.toLowerCase()),
        gt(hrSessions.expiresAt, new Date()),
      ),
    );

  return session?.email ?? null;
}

export function requireHrAuth(
  db: Db,
  configuredEmail: string | undefined,
  configuredPassword: string | undefined,
) {
  return createMiddleware(async (c, next) => {
    if (!configuredEmail || !configuredPassword) {
      throw new AppError('Login HR belum dikonfigurasi pada server.', {
        status: 503,
        code: 'hr_auth_not_configured',
      });
    }

    const email = await getAuthenticatedHrEmail(
      db,
      c.req.header('cookie'),
      configuredEmail,
    );
    if (!email) {
      throw new AppError('Silakan login sebagai HR untuk mengakses data ini.', {
        status: 401,
        code: 'unauthorized',
      });
    }

    await next();
  });
}
