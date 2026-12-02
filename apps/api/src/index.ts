import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { createDb } from './db/index.js';
import { env } from './env.js';
import { analyzeCandidate, type AnalysisDeps } from './services/analyze.js';
import { createAvailableLlmProvider } from './services/llm/index.js';

const llmConfig = {
  provider: env.LLM_PROVIDER,
  geminiApiKey: env.GEMINI_API_KEY,
  geminiModel: env.GEMINI_MODEL,
  openrouterApiKey: env.OPENROUTER_API_KEY,
  openrouterModel: env.OPENROUTER_MODEL,
  openrouterBaseUrl: env.OPENROUTER_BASE_URL,
} as const;

const { db, pool } = createDb(env.DATABASE_URL);

const llm = createAvailableLlmProvider(llmConfig);
if (llm.name.includes('(not configured)')) {
  console.warn(`[api] ${llm.name}: analisis AI tidak tersedia sampai API key dikonfigurasi`);
}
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
  logRequests: env.NODE_ENV !== 'test',
});

const server = serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  console.log(`[api] listening on http://localhost:${info.port}`);
  console.log(`[api] llm=${llm.name} db=postgres`);
});

function shutdown(signal: string): void {
  console.log(`[api] ${signal} received, shutting down...`);
  server.close(() => {
    void pool.end().finally(() => process.exit(0));
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// Referenced so bundlers/tsc keep the import; used by scheduled jobs in future.
export { analyzeCandidate };
