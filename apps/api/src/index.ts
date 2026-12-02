import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { createDb, migrateDb } from './db/index.js';
import {
  assertHrAdminConfigured,
  assertProviderConfigured,
  assertResumeStorageConfigured,
  env,
  requireDatabaseUrl,
} from './env.js';
import { analyzeCandidate, type AnalysisDeps } from './services/analyze.js';
import { createLlmProvider } from './services/llm/index.js';
import { createResumeStorage } from './services/resume-storage.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(here, '../drizzle-pg');

const llmConfig = {
  provider: env.LLM_PROVIDER,
  geminiApiKey: env.GEMINI_API_KEY,
  geminiModel: env.GEMINI_MODEL,
  openrouterApiKey: env.OPENROUTER_API_KEY,
  openrouterModel: env.OPENROUTER_MODEL,
  openrouterBaseUrl: env.OPENROUTER_BASE_URL,
} as const;

assertProviderConfigured(env);
assertHrAdminConfigured(env);
assertResumeStorageConfigured(env);

const databaseUrl = requireDatabaseUrl(env);
const { db, pool } = createDb(databaseUrl);
await migrateDb(db, migrationsFolder);

const llm = createLlmProvider(llmConfig);
const analysis: AnalysisDeps = {
  db,
  llm,
  timeoutMs: env.LLM_TIMEOUT_MS,
  maxRetries: env.LLM_MAX_RETRIES,
  logger: console,
};

const app = createApp({
  db,
  analysis,
  corsOrigin: env.CORS_ORIGIN,
  secureCookies: env.NODE_ENV === 'production',
  maxUploadBytes: env.MAX_UPLOAD_BYTES,
  hrAdminEmail: env.HR_ADMIN_EMAIL,
  hrAdminPassword: env.HR_ADMIN_PASSWORD,
  resumeStorage: createResumeStorage(env.RESUME_STORAGE_PROVIDER, env.RESUME_STORAGE_PATH),
  logRequests: env.NODE_ENV !== 'test',
});

const server = serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  console.log(`[api] listening on http://localhost:${info.port}`);
  console.log(`[api] llm=${llm.name} db=postgresql storage=${env.RESUME_STORAGE_PROVIDER}`);
});

function shutdown(signal: string): void {
  console.log(`[api] ${signal} received, shutting down...`);
  server.close(() => {
    void pool.end().then(() => process.exit(0));
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// Referenced so bundlers/tsc keep the import; used by scheduled jobs in future.
export { analyzeCandidate };
