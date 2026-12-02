import { randomBytes } from 'node:crypto';
import { zValidator } from '@hono/zod-validator';
import { and, desc, eq, gt } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Db } from '../db/index.js';
import { candidateAccounts, candidateSessions, candidates, jobs } from '../db/schema.js';
import { AppError } from '../lib/errors.js';
import { zodErrorHook } from '../lib/validation.js';
import { verifyPassword } from '../services/auth/password.js';
import {
  createExpiredSessionCookie,
  createSessionCookie,
  hashSessionToken,
  readCookie,
} from '../services/auth/session.js';

const SESSION_COOKIE = 'ats_candidate_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(128),
});

export function createCandidateAuthRouter(deps: { db: Db; secureCookies?: boolean }): Hono {
  const app = new Hono();
  const { db } = deps;
  const secureCookies = deps.secureCookies ?? false;

  async function getAuthenticatedAccount(cookieHeader: string | undefined) {
    const token = readCookie(cookieHeader, SESSION_COOKIE);
    if (!token) return null;

    const [session] = await db
      .select({ email: candidateSessions.accountEmail })
      .from(candidateSessions)
      .where(
        and(
          eq(candidateSessions.tokenHash, hashSessionToken(token)),
          gt(candidateSessions.expiresAt, new Date()),
        ),
      );
    if (!session) return null;

    const [account] = await db
      .select({ email: candidateAccounts.email, name: candidateAccounts.name })
      .from(candidateAccounts)
      .where(eq(candidateAccounts.email, session.email));
    return account ?? null;
  }

  app.post(
    '/login',
    zValidator('json', loginSchema, zodErrorHook('Email atau password tidak valid')),
    async (c) => {
      const { email, password } = c.req.valid('json');
      const [account] = await db
        .select()
        .from(candidateAccounts)
        .where(eq(candidateAccounts.email, email));

      if (!account || !verifyPassword(password, account.passwordHash)) {
        throw new AppError('Email atau password salah.', { status: 401, code: 'unauthorized' });
      }

      const token = randomBytes(32).toString('base64url');
      await db.insert(candidateSessions).values({
        tokenHash: hashSessionToken(token),
        accountEmail: account.email,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      });

      c.header(
        'Set-Cookie',
        createSessionCookie(SESSION_COOKIE, token, secureCookies, Math.floor(SESSION_TTL_MS / 1000)),
      );
      return c.json({ data: { email: account.email, name: account.name } });
    },
  );

  app.get('/me', async (c) => {
    const account = await getAuthenticatedAccount(c.req.header('cookie'));
    if (!account) {
      throw new AppError('Silakan login untuk membuka detail lowongan.', {
        status: 401,
        code: 'unauthorized',
      });
    }
    return c.json({ data: account });
  });

  app.get('/applications', async (c) => {
    const account = await getAuthenticatedAccount(c.req.header('cookie'));
    if (!account) {
      throw new AppError('Silakan login untuk melihat status lamaran.', {
        status: 401,
        code: 'unauthorized',
      });
    }

    const rows = await db
      .select({
        id: candidates.id,
        jobTitle: jobs.title,
        status: candidates.status,
        createdAt: candidates.createdAt,
      })
      .from(candidates)
      .innerJoin(jobs, eq(candidates.jobId, jobs.id))
      .where(eq(candidates.email, account.email))
      .orderBy(desc(candidates.createdAt));

    return c.json({
      data: {
        candidate: account,
        applications: rows,
      },
    });
  });

  app.post('/logout', async (c) => {
    const token = readCookie(c.req.header('cookie'), SESSION_COOKIE);
    if (token) {
      await db
        .delete(candidateSessions)
        .where(eq(candidateSessions.tokenHash, hashSessionToken(token)));
    }
    c.header('Set-Cookie', createExpiredSessionCookie(SESSION_COOKIE, secureCookies));
    return c.json({ data: { ok: true } });
  });

  return app;
}
