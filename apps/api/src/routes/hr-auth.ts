import { randomBytes } from 'node:crypto';
import { zValidator } from '@hono/zod-validator';
import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Db } from '../db/index.js';
import { hrSessions } from '../db/schema.js';
import { AppError } from '../lib/errors.js';
import { zodErrorHook } from '../lib/validation.js';
import { getAuthenticatedHrEmail, HR_SESSION_COOKIE, HR_SESSION_TTL_SECONDS } from '../services/auth/hr.js';
import {
  createExpiredSessionCookie,
  createSessionCookie,
  hashSessionToken,
  readCookie,
  secretsMatch,
} from '../services/auth/session.js';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(128),
});

export interface HrAuthRouterDeps {
  db: Db;
  email?: string;
  password?: string;
  secureCookies?: boolean;
}

export function createHrAuthRouter(deps: HrAuthRouterDeps): Hono {
  const app = new Hono();
  const { db, email, password } = deps;
  const secureCookies = deps.secureCookies ?? false;

  app.post(
    '/login',
    zValidator('json', loginSchema, zodErrorHook('Email atau password tidak valid')),
    async (c) => {
      if (!email || !password) {
        throw new AppError('Login HR belum dikonfigurasi pada server.', {
          status: 503,
          code: 'hr_auth_not_configured',
        });
      }

      const input = c.req.valid('json');
      if (input.email !== email.toLowerCase() || !secretsMatch(input.password, password)) {
        throw new AppError('Email atau password HR salah.', {
          status: 401,
          code: 'unauthorized',
        });
      }

      const token = randomBytes(32).toString('base64url');
      await db.insert(hrSessions).values({
        tokenHash: hashSessionToken(token),
        accountEmail: email.toLowerCase(),
        expiresAt: new Date(Date.now() + HR_SESSION_TTL_SECONDS * 1000),
      });

      c.header(
        'Set-Cookie',
        createSessionCookie(HR_SESSION_COOKIE, token, secureCookies, HR_SESSION_TTL_SECONDS),
      );
      return c.json({ data: { email: email.toLowerCase() } });
    },
  );

  app.get('/me', async (c) => {
    if (!email || !password) {
      throw new AppError('Login HR belum dikonfigurasi pada server.', {
        status: 503,
        code: 'hr_auth_not_configured',
      });
    }

    const authenticatedEmail = await getAuthenticatedHrEmail(
      db,
      c.req.header('cookie'),
      email,
    );
    if (!authenticatedEmail) {
      throw new AppError('Silakan login sebagai HR.', {
        status: 401,
        code: 'unauthorized',
      });
    }
    return c.json({ data: { email: authenticatedEmail } });
  });

  app.post('/logout', async (c) => {
    const token = readCookie(c.req.header('cookie'), HR_SESSION_COOKIE);
    if (token) {
      await db.delete(hrSessions).where(eq(hrSessions.tokenHash, hashSessionToken(token)));
    }
    c.header('Set-Cookie', createExpiredSessionCookie(HR_SESSION_COOKIE, secureCookies));
    return c.json({ data: { ok: true } });
  });

  return app;
}
