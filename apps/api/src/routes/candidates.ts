import { zValidator } from '@hono/zod-validator';
import { and, asc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import type { Db } from '../db/index.js';
import { candidates, jobs, requirementAnalyses, requirements } from '../db/schema.js';
import { ConflictError, NotFoundError } from '../lib/errors.js';
import { zodErrorHook } from '../lib/validation.js';
import { idParamSchema, updateStatusSchema } from '../schemas/job.js';
import { scheduleAnalysis, type AnalysisDeps } from '../services/analyze.js';
import { requireHrAuth } from '../services/auth/hr.js';
import { shouldRecommendRejection } from '../services/recommendation.js';
import { resumeContentDisposition, type ResumeStorage } from '../services/resume-storage.js';

export interface CandidatesRouterDeps {
  db: Db;
  analysis: AnalysisDeps;
  hrAdminEmail?: string;
  hrAdminPassword?: string;
  resumeStorage: ResumeStorage;
}

export function createCandidatesRouter(deps: CandidatesRouterDeps): Hono {
  const { db } = deps;
  const app = new Hono();
  app.use('*', requireHrAuth(db, deps.hrAdminEmail, deps.hrAdminPassword));

  // GET /api/candidates/:id — full application detail for HR.
  app.get('/:id', zValidator('param', idParamSchema, zodErrorHook('ID kandidat tidak valid')), async (c) => {
    const { id } = c.req.valid('param');

    const [candidate] = await db.select().from(candidates).where(eq(candidates.id, id));
    if (!candidate) throw new NotFoundError('Kandidat tidak ditemukan');

    const [job] = await db.select().from(jobs).where(eq(jobs.id, candidate.jobId));
    const reqs = await db
      .select()
      .from(requirements)
      .where(eq(requirements.jobId, candidate.jobId))
      .orderBy(asc(requirements.position));
    const analyses = await db
      .select()
      .from(requirementAnalyses)
      .where(eq(requirementAnalyses.candidateId, id));

    const byRequirement = new Map(analyses.map((a) => [a.requirementId, a]));
    const notMetMustRequirementCount = reqs.filter(
      (requirement) =>
        requirement.type === 'must' &&
        byRequirement.get(requirement.id)?.verdict === 'not_met',
    ).length;

    return c.json({
      data: {
        id: candidate.id,
        jobId: candidate.jobId,
        name: candidate.name,
        email: candidate.email,
        status: candidate.status,
        analysisStatus: candidate.analysisStatus,
        analysisError: candidate.analysisError,
        analysisAttempts: candidate.analysisAttempts,
        score: candidate.score,
        summary: candidate.summary,
        profile: candidate.profile,
        resumeFileName: candidate.resumeFileName,
        hasResumeFile: Boolean(candidate.resumeStorageKey),
        createdAt: candidate.createdAt,
        updatedAt: candidate.updatedAt,
        analyzedAt: candidate.analyzedAt,
        notMetMustRequirementCount,
        aiRejectRecommendation: shouldRecommendRejection(
          candidate.analysisStatus,
          notMetMustRequirementCount,
        ),
        job: job ? { id: job.id, title: job.title } : null,
        requirements: reqs.map((r) => {
          const analysis = byRequirement.get(r.id);
          return {
            id: r.id,
            text: r.text,
            type: r.type,
            position: r.position,
            verdict: analysis?.verdict ?? null,
            evidence: analysis?.evidence ?? null,
          };
        }),
      },
    });
  });

  app.get(
    '/:id/resume',
    zValidator('param', idParamSchema, zodErrorHook('ID kandidat tidak valid')),
    async (c) => {
      const { id } = c.req.valid('param');
      const [candidate] = await db
        .select({
          resumeStorageKey: candidates.resumeStorageKey,
          resumeFileName: candidates.resumeFileName,
        })
        .from(candidates)
        .where(eq(candidates.id, id));
      if (!candidate) throw new NotFoundError('Kandidat tidak ditemukan');
      if (!candidate.resumeStorageKey) {
        throw new NotFoundError('Berkas CV asli tidak tersedia untuk lamaran ini');
      }

      const data = await deps.resumeStorage.readResume(candidate.resumeStorageKey);
      c.header('Content-Type', 'application/pdf');
      c.header(
        'Content-Disposition',
        resumeContentDisposition(
          candidate.resumeFileName || 'cv.pdf',
          c.req.query('disposition') === 'inline' ? 'inline' : 'attachment',
        ),
      );
      c.header('X-Content-Type-Options', 'nosniff');
      return c.body(new Uint8Array(data));
    },
  );

  // PATCH /api/candidates/:id/status — HR moves a candidate forward/rejects.
  app.patch(
    '/:id/status',
    zValidator('param', idParamSchema, zodErrorHook('ID kandidat tidak valid')),
    zValidator('json', updateStatusSchema, zodErrorHook('Status tidak valid')),
    async (c) => {
      const { id } = c.req.valid('param');
      const { status } = c.req.valid('json');

      const [candidate] = await db.select().from(candidates).where(eq(candidates.id, id));
      if (!candidate) throw new NotFoundError('Kandidat tidak ditemukan');

      await db
        .update(candidates)
        .set({ status, updatedAt: new Date() })
        .where(eq(candidates.id, id));

      return c.json({ data: { id, status } });
    },
  );

  // POST /api/candidates/:id/reanalyze — re-run analysis (e.g. after a failure).
  app.post(
    '/:id/reanalyze',
    zValidator('param', idParamSchema, zodErrorHook('ID kandidat tidak valid')),
    async (c) => {
      const { id } = c.req.valid('param');

      const [candidate] = await db.select().from(candidates).where(eq(candidates.id, id));
      if (!candidate) throw new NotFoundError('Kandidat tidak ditemukan');

      const update = await db
        .update(candidates)
        .set({ analysisStatus: 'pending', analysisError: null, updatedAt: new Date() })
        .where(and(eq(candidates.id, id), eq(candidates.analysisStatus, 'failed')))
        .returning({ id: candidates.id });

      if (update.length === 0) {
        throw new ConflictError('Analisis ulang hanya tersedia jika analisis sebelumnya gagal.');
      }

      scheduleAnalysis(deps.analysis, id);

      return c.json(
        {
          message: 'Analisis ulang sedang dijalankan. Muat ulang halaman beberapa saat lagi.',
          data: { id, analysisStatus: 'pending' },
        },
        202,
      );
    },
  );

  return app;
}
