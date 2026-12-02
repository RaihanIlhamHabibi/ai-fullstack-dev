import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { createDb, migrateDb } from '../src/db/index.js';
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

/** Build the app against a fresh in-memory SQLite DB (schema applied). */
export function makeTestApp(options: TestAppOptions = {}) {
  const { db } = createDb(':memory:');
  migrateDb(db, migrationsFolder);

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
