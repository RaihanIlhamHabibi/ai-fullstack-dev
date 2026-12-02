import { createHash, randomBytes } from 'node:crypto';
import { zValidator } from '@hono/zod-validator';
import { and, desc, eq, gt } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Db } from '../db/index.js';
import { candidateAccounts, candidateSessions, candidates, jobs } from '../db/schema.js';
import { AppError } from '../lib/errors.js';
import { zodErrorHook } from '../lib/validation.js';
import { verifyPassword } from '../services/auth/password.js';

const SESSION_COOKIE = 'ats_candidate_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(128),
});

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function readCookie(header: string | undefined, cookieName: string): string | null {
  for (const pair of header?.split(';') ?? []) {
    const separator = pair.indexOf('=');
    if (separator < 0 || pair.slice(0, separator).trim() !== cookieName) continue;
    return pair.slice(separator + 1).trim() || null;
  }
  return null;
}

function sessionCookie(token: string, secure: boolean): string {
  return [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
    ...(secure ? ['Secure'] : []),
  ].join('; ');
}

function expiredCookie(secure: boolean): string {
  return [
    `${SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
    ...(secure ? ['Secure'] : []),
  ].join('; ');
}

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
          eq(candidateSessions.tokenHash, hashToken(token)),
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
        tokenHash: hashToken(token),
        accountEmail: account.email,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      });

      c.header('Set-Cookie', sessionCookie(token, secureCookies));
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
      await db.delete(candidateSessions).where(eq(candidateSessions.tokenHash, hashToken(token)));
    }
    c.header('Set-Cookie', expiredCookie(secureCookies));
    return c.json({ data: { ok: true } });
  });

  return app;
}
