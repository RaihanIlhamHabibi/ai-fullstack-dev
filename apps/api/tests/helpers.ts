import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterEach } from 'vitest';
import { createApp } from '../src/app.js';
import type { Db } from '../src/db/index.js';
import * as schema from '../src/db/schema.js';
import { candidateAccounts, candidateSessions, hrSessions } from '../src/db/schema.js';
import type { AnalysisDeps } from '../src/services/analyze.js';
import { hashSessionToken } from '../src/services/auth/session.js';
import type { LlmProvider } from '../src/services/llm/index.js';
import { createMockProvider } from '../src/services/llm/mock.js';
import { createResumeStorage } from '../src/services/resume-storage.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const migrationsFolder = path.resolve(here, '../drizzle-pg');
export const datasetDir = path.resolve(here, '../../../dataset');
export const cvPath = (file: string): string => path.join(datasetDir, 'cvs', file);

const silentLogger = { info() {}, warn() {}, error() {} };
const testDatabases: PGlite[] = [];
export const TEST_HR_EMAIL = 'hr@example.com';
export const TEST_HR_PASSWORD = 'test-hr-password';
export const TEST_HR_COOKIE = 'ats_hr_session=test-hr-session-token';
export const TEST_CANDIDATE_EMAIL = 'raka@example.com';
export const TEST_CANDIDATE_NAME = 'Raka Pratama';
export const TEST_CANDIDATE_COOKIE = 'ats_candidate_session=test-candidate-session-token';
const testStorageDirectories = new Set<string>();

afterEach(async () => {
  await Promise.all(testDatabases.splice(0).map((database) => database.close()));
  for (const directory of testStorageDirectories) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
  testStorageDirectories.clear();
});

export interface TestAppOptions {
  llm?: LlmProvider;
  maxRetries?: number;
  timeoutMs?: number;
}

/** Build the app against a fresh in-memory PostgreSQL DB (schema applied). */
export async function makeTestApp(options: TestAppOptions = {}) {
  const client = new PGlite();
  testDatabases.push(client);
  const pgliteDb = drizzle(client, { schema });
  await migrate(pgliteDb, { migrationsFolder });
  const db = pgliteDb as unknown as Db;
  const resumeStoragePath = fs.mkdtempSync(path.join(os.tmpdir(), 'ats-resume-test-'));
  testStorageDirectories.add(resumeStoragePath);
  await db.insert(hrSessions)
    .values({
      tokenHash: hashSessionToken('test-hr-session-token'),
      accountEmail: TEST_HR_EMAIL,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });
  await db.insert(candidateAccounts)
    .values({
      email: TEST_CANDIDATE_EMAIL,
      name: TEST_CANDIDATE_NAME,
      passwordHash: 'not-used-by-session-auth-tests',
    });
  await db.insert(candidateSessions)
    .values({
      tokenHash: hashSessionToken('test-candidate-session-token'),
      accountEmail: TEST_CANDIDATE_EMAIL,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });

  const analysis: AnalysisDeps = {
    db,
    llm: options.llm ?? createMockProvider(),
    timeoutMs: options.timeoutMs ?? 1000,
    maxRetries: options.maxRetries ?? 2,
    logger: silentLogger,
  };

  const app = createApp({
    db,
    analysis,
    hrAdminEmail: TEST_HR_EMAIL,
    hrAdminPassword: TEST_HR_PASSWORD,
    resumeStorage: createResumeStorage('local', resumeStoragePath),
    logRequests: false,
  });
  return { app, db, analysis, resumeStoragePath };
}

export function readCv(file: string): Buffer {
  return fs.readFileSync(cvPath(file));
}

export function hrRequest(
  app: { request: (input: string, init?: RequestInit) => Promise<Response> },
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('cookie', TEST_HR_COOKIE);
  return app.request(input, { ...init, headers });
}

export function candidateRequest(
  app: { request: (input: string, init?: RequestInit) => Promise<Response> },
  input: string,
  init: RequestInit = {},
  cookie = TEST_CANDIDATE_COOKIE,
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('cookie', cookie);
  return app.request(input, { ...init, headers });
}

export async function createTestCandidateSession(
  db: Db,
  email: string,
  name: string,
  token: string,
): Promise<string> {
  await db.insert(candidateAccounts)
    .values({ email, name, passwordHash: 'not-used-by-session-auth-tests' });
  await db.insert(candidateSessions)
    .values({
      tokenHash: hashSessionToken(token),
      accountEmail: email,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });
  return `ats_candidate_session=${token}`;
}

/** Poll the candidate detail endpoint until the background analysis settles. */
export async function waitForAnalysis(
  app: { request: (input: string, init?: RequestInit) => Promise<Response> },
  candidateId: string,
): Promise<Record<string, any>> {
  for (let i = 0; i < 200; i++) {
    const res = await hrRequest(app, `/api/candidates/${candidateId}`);
    const body = (await res.json()) as { data: Record<string, any> };
    if (body.data.analysisStatus !== 'pending') return body.data;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Analisis untuk kandidat ${candidateId} tidak selesai tepat waktu`);
}
