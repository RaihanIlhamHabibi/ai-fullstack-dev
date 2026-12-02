import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach } from 'vitest';
import type { Db } from '../src/db/index.js';
import * as schema from '../src/db/postgres-schema.js';
import type { AnalysisDeps } from '../src/services/analyze.js';
import type { LlmProvider } from '../src/services/llm/index.js';
import { createMockProvider } from '../src/services/llm/mock.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const migrationsFolder = path.resolve(here, '../drizzle');
export const datasetDir = path.resolve(here, '../../../dataset');
export const cvPath = (file: string): string => path.join(datasetDir, 'cvs', file);

const silentLogger = { info() {}, warn() {}, error() {} };

export interface TestAppOptions {
  llm?: LlmProvider;
  maxRetries?: number;
  timeoutMs?: number;
  authorizeHr?: (headers: Headers) => Promise<boolean>;
}

const testDatabases: PGlite[] = [];
afterEach(async () => {
  await Promise.all(testDatabases.splice(0).map((client) => client.close()));
});

/** Build the app against a fresh, isolated in-memory Postgres database. */
export async function makeTestApp(options: TestAppOptions = {}) {
  const client = new PGlite();
  testDatabases.push(client);
  await client.exec(`
    CREATE TABLE jobs (id text PRIMARY KEY, title text NOT NULL, description text NOT NULL, responsibilities text, additional_conditions text, benefits text, is_demo boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE candidate_accounts (email text PRIMARY KEY, name text NOT NULL, password_hash text NOT NULL, is_demo boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE candidate_sessions (token_hash text PRIMARY KEY, account_email text NOT NULL REFERENCES candidate_accounts(email) ON DELETE CASCADE, expires_at timestamptz NOT NULL);
    CREATE TABLE requirements (id text PRIMARY KEY, job_id text NOT NULL REFERENCES jobs(id) ON DELETE CASCADE, text text NOT NULL, type text NOT NULL, position integer NOT NULL DEFAULT 0);
    CREATE TABLE candidates (id text PRIMARY KEY, job_id text NOT NULL REFERENCES jobs(id) ON DELETE CASCADE, name text NOT NULL, email text NOT NULL, resume_file_name text, resume_text text, is_demo boolean NOT NULL DEFAULT false, status text NOT NULL DEFAULT 'new', analysis_status text NOT NULL DEFAULT 'pending', analysis_error text, analysis_attempts integer NOT NULL DEFAULT 0, score integer, summary text, profile jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), analyzed_at timestamptz);
    CREATE TABLE requirement_analyses (id text PRIMARY KEY, candidate_id text NOT NULL REFERENCES candidates(id) ON DELETE CASCADE, requirement_id text NOT NULL REFERENCES requirements(id) ON DELETE CASCADE, verdict text NOT NULL, evidence text, created_at timestamptz NOT NULL DEFAULT now());
  `);
  const db = drizzle(client, { schema }) as unknown as Db;

  const analysis: AnalysisDeps = {
    db,
    llm: options.llm ?? createMockProvider(),
    timeoutMs: options.timeoutMs ?? 1000,
    maxRetries: options.maxRetries ?? 2,
    logger: silentLogger,
  };

  const app = createApp({ db, analysis, logRequests: false, authorizeHr: options.authorizeHr ?? (async () => true) });
  return { app, db, analysis };
}

export function readCv(file: string): Buffer {
  return fs.readFileSync(cvPath(file));
}

/** Poll the candidate detail endpoint until the background analysis settles. */
export async function waitForAnalysis(
  app: { request: (input: string, init?: RequestInit) => Promise<Response> },
  candidateId: string,
): Promise<Record<string, any>> {
  for (let i = 0; i < 200; i++) {
    const res = await app.request(`/api/candidates/${candidateId}`);
    const body = (await res.json()) as { data: Record<string, any> };
    if (body.data.analysisStatus !== 'pending') return body.data;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Analisis untuk kandidat ${candidateId} tidak selesai tepat waktu`);
}
