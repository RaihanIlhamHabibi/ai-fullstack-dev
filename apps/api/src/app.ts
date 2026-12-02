import './env.js';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { bodyLimit } from 'hono/body-limit';
import { logger } from 'hono/logger';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { ZodError } from 'zod';
import type { Db } from './db/index.js';
import { AppError } from './lib/errors.js';
import { auth, HR_EMAIL } from './lib/hr-auth.js';
import { createCandidateAuthRouter } from './routes/candidate-auth.js';
import { createCandidatesRouter } from './routes/candidates.js';
import { createJobsRouter } from './routes/jobs.js';
import type { AnalysisDeps } from './services/analyze.js';

export interface AppOptions {
  db: Db;
  analysis: AnalysisDeps;
  corsOrigin?: string;
  secureCookies?: boolean;
  maxUploadBytes?: number;
  logRequests?: boolean;
  authorizeHr?: (headers: Headers) => Promise<boolean>;
}

const DEFAULT_MAX_UPLOAD = 5 * 1024 * 1024;

/** Build the Hono application. Kept separate from `serve()` so tests can drive it. */
export function createApp(options: AppOptions): Hono {
  const app = new Hono();
  const corsOrigin = options.corsOrigin ?? '*';

  if (options.logRequests !== false) {
    app.use('*', logger());
  }

  app.use(
    '*',
    cors({
      origin: corsOrigin === '*' ? '*' : corsOrigin.split(',').map((o) => o.trim()),
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type'],
    }),
  );

  app.use('/api/*', bodyLimit({
    maxSize: (options.maxUploadBytes ?? DEFAULT_MAX_UPLOAD) + 64 * 1024,
    onError: (c) => c.json({ error: { message: 'Ukuran permintaan terlalu besar.', code: 'file_too_large' } }, 413),
  }));

  app.get('/api/health', (c) =>
    c.json({
      ok: true,
      llm: options.analysis.llm.name,
      time: new Date().toISOString(),
    }),
  );

  app.use('/api/*', async (c, next) => {
    const path = c.req.path;
    const protectedRoute = path === '/api/candidates' || path.startsWith('/api/candidates/') ||
      (c.req.method === 'POST' && (path === '/api/jobs' || path === '/api/jobs/')) ||
      /^\/api\/jobs\/[^/]+\/candidates\/?$/.test(path);
    if (!protectedRoute) return next();
    const authorized = options.authorizeHr
      ? await options.authorizeHr(c.req.raw.headers)
      : (await auth.api.getSession({ headers: c.req.raw.headers }))?.user.email === HR_EMAIL;
    if (!authorized) {
      return c.json({ error: { message: 'Silakan login sebagai HR.', code: 'unauthorized' } }, 401);
    }
    return next();
  });

  app.route(
    '/api/jobs',
    createJobsRouter({
      db: options.db,
      analysis: options.analysis,
      maxUploadBytes: options.maxUploadBytes ?? DEFAULT_MAX_UPLOAD,
    }),
  );
  app.route('/api/candidates', createCandidatesRouter({ db: options.db, analysis: options.analysis }));
  app.route(
    '/api/candidate-auth',
    createCandidateAuthRouter({ db: options.db, secureCookies: options.secureCookies }),
  );

  app.notFound((c) => c.json({ error: { message: 'Endpoint tidak ditemukan', code: 'not_found' } }, 404));

  app.onError((error, c) => {
    if (error instanceof AppError) {
      return c.json(
        { error: { message: error.message, code: error.code, details: error.details } },
        error.status as ContentfulStatusCode,
      );
    }
    if (error instanceof ZodError) {
      return c.json(
        { error: { message: 'Input tidak valid', code: 'validation_error', details: error.issues } },
        400,
      );
    }
    if (error instanceof HTTPException) {
      return c.json({ error: { message: error.message, code: 'http_error' } }, error.status);
    }

    console.error('[api] unhandled error:', error);
    return c.json({ error: { message: 'Terjadi kesalahan pada server', code: 'internal_error' } }, 500);
  });

  return app;
}
