import { and, eq, gt } from 'drizzle-orm';
import type { Db } from '../../db/index.js';
import { candidateAccounts, candidateSessions } from '../../db/schema.js';
import { hashSessionToken, readCookie } from './session.js';

export const CANDIDATE_SESSION_COOKIE = 'ats_candidate_session';

export async function getAuthenticatedCandidateAccount(
  db: Db,
  cookieHeader: string | undefined,
) {
  const token = readCookie(cookieHeader, CANDIDATE_SESSION_COOKIE);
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
