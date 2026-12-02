import { zValidator } from '@hono/zod-validator';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import type { Db } from '../db/index.js';
import { candidates, jobs, requirementAnalyses, requirements } from '../db/schema.js';
import { AppError, NotFoundError, UnsupportedFileError, ValidationError } from '../lib/errors.js';
import { zodErrorHook } from '../lib/validation.js';
import { createJobSchema, idParamSchema, listCandidatesQuerySchema } from '../schemas/job.js';
import { scheduleAnalysis, type AnalysisDeps } from '../services/analyze.js';
import { getAuthenticatedCandidateAccount } from '../services/auth/candidate.js';
import { getAuthenticatedHrEmail, requireHrAuth } from '../services/auth/hr.js';
import { shouldRecommendRejection } from '../services/recommendation.js';
import { extractPdfText, isPdfFile } from '../services/pdf.js';
import type { ResumeStorage } from '../services/resume-storage.js';

export interface JobsRouterDeps {
  db: Db;
  analysis: AnalysisDeps;
  maxUploadBytes: number;
  hrAdminEmail?: string;
  hrAdminPassword?: string;
  resumeStorage: ResumeStorage;
}

const requirementDto = (r: { id: string; text: string; type: string; position: number }) => ({
  id: r.id,
  text: r.text,
  type: r.type,
  position: r.position,
});

export function createJobsRouter(deps: JobsRouterDeps): Hono {
  const { db } = deps;
  const app = new Hono();
  const hrAuth = requireHrAuth(db, deps.hrAdminEmail, deps.hrAdminPassword);

  // GET /api/jobs — list jobs with requirement/candidate counts.
  app.get('/', async (c) => {
    const rows = await db.select().from(jobs).orderBy(desc(jobs.createdAt));
    const hrEmail = await getAuthenticatedHrEmail(db, c.req.header('cookie'), deps.hrAdminEmail);

    const reqCounts = await db
      .select({ jobId: requirements.jobId, count: sql<number>`count(*)` })
      .from(requirements)
      .groupBy(requirements.jobId);
    const candCounts = hrEmail
      ? await db
          .select({ jobId: candidates.jobId, count: sql<number>`count(*)` })
          .from(candidates)
          .groupBy(candidates.jobId)
      : [];

    const reqMap = new Map(reqCounts.map((r) => [r.jobId, Number(r.count)]));
    const candMap = new Map(candCounts.map((r) => [r.jobId, Number(r.count)]));

    return c.json({
      data: rows.map((job) => ({
        id: job.id,
        title: job.title,
        description: job.description,
        responsibilities: job.responsibilities,
        additionalConditions: job.additionalConditions,
        benefits: job.benefits,
        createdAt: job.createdAt,
        requirementCount: reqMap.get(job.id) ?? 0,
        ...(hrEmail ? { candidateCount: candMap.get(job.id) ?? 0 } : {}),
      })),
    });
  });

  // POST /api/jobs — create a job with its requirements.
  app.post(
    '/',
    hrAuth,
    zValidator('json', createJobSchema, zodErrorHook('Data lowongan tidak valid')),
    async (c) => {
      const body = c.req.valid('json');
      const jobId = crypto.randomUUID();

      await db.transaction(async (tx) => {
        await tx.insert(jobs)
          .values({
            id: jobId,
            title: body.title,
            description: body.description,
            responsibilities: body.responsibilities || null,
            additionalConditions: body.additionalConditions || null,
            benefits: body.benefits || null,
          });
        await tx.insert(requirements)
          .values(
            body.requirements.map((r, position) => ({
              jobId,
              text: r.text,
              type: r.type,
              position,
            })),
          );
      });

      const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId));
      const reqs = await db
        .select()
        .from(requirements)
        .where(eq(requirements.jobId, jobId))
        .orderBy(asc(requirements.position));

      return c.json(
        { data: { ...job!, requirements: reqs.map(requirementDto) } },
        201,
      );
    },
  );

  // GET /api/jobs/:id — job detail.
  app.get('/:id', zValidator('param', idParamSchema, zodErrorHook('ID lowongan tidak valid')), async (c) => {
    const { id } = c.req.valid('param');
    const hrEmail = await getAuthenticatedHrEmail(db, c.req.header('cookie'), deps.hrAdminEmail);
    const [job] = await db.select().from(jobs).where(eq(jobs.id, id));
    if (!job) throw new NotFoundError('Lowongan tidak ditemukan');

    const reqs = await db
      .select()
      .from(requirements)
      .where(eq(requirements.jobId, id))
      .orderBy(asc(requirements.position));
    const counts = hrEmail
      ? await db
          .select({ count: sql<number>`count(*)` })
          .from(candidates)
          .where(eq(candidates.jobId, id))
      : [];

    return c.json({
      data: {
        id: job.id,
        title: job.title,
        description: job.description,
        responsibilities: job.responsibilities,
        additionalConditions: job.additionalConditions,
        benefits: job.benefits,
        createdAt: job.createdAt,
        requirements: reqs.map(requirementDto),
        ...(hrEmail ? { candidateCount: Number(counts[0]?.count ?? 0) } : {}),
      },
    });
  });

  // GET /api/jobs/:id/candidates — candidates for a job, best score first.
  app.get(
    '/:id/candidates',
    hrAuth,
    zValidator('param', idParamSchema, zodErrorHook('ID lowongan tidak valid')),
    zValidator('query', listCandidatesQuerySchema, zodErrorHook('Filter status tidak valid')),
    async (c) => {
      const { id } = c.req.valid('param');
      const { status } = c.req.valid('query');

      const [job] = await db.select().from(jobs).where(eq(jobs.id, id));
      if (!job) throw new NotFoundError('Lowongan tidak ditemukan');

      const filters = [eq(candidates.jobId, id)];
      if (status) filters.push(eq(candidates.status, status));

      const rows = await db
        .select()
        .from(candidates)
        .where(and(...filters))
        // Failed/pending analyses (score = null) go last, then highest score.
        .orderBy(sql`${candidates.score} IS NULL`, desc(candidates.score), desc(candidates.createdAt));

      const failedMustCounts = await db
        .select({
          candidateId: requirementAnalyses.candidateId,
          count: sql<number>`count(*)`,
        })
        .from(requirementAnalyses)
        .innerJoin(requirements, eq(requirementAnalyses.requirementId, requirements.id))
        .where(
          and(
            eq(requirements.jobId, id),
            eq(requirements.type, 'must'),
            eq(requirementAnalyses.verdict, 'not_met'),
          ),
        )
        .groupBy(requirementAnalyses.candidateId);
      const failedMustCountByCandidate = new Map(
        failedMustCounts.map((row) => [row.candidateId, Number(row.count)]),
      );

      return c.json({
        data: rows.map((c) => ({
          id: c.id,
          jobId: c.jobId,
          name: c.name,
          email: c.email,
          status: c.status,
          analysisStatus: c.analysisStatus,
          analysisError: c.analysisError,
          score: c.score,
          summary: c.summary,
          createdAt: c.createdAt,
          analyzedAt: c.analyzedAt,
          aiRejectRecommendation: shouldRecommendRejection(
            c.analysisStatus,
            failedMustCountByCandidate.get(c.id) ?? 0,
          ),
        })),
      });
    },
  );

  // POST /api/jobs/:id/apply — authenticated candidate uploads a PDF CV.
  app.post(
    '/:id/apply',
    zValidator('param', idParamSchema, zodErrorHook('ID lowongan tidak valid')),
    async (c) => {
      const account = await getAuthenticatedCandidateAccount(db, c.req.header('cookie'));
      if (!account) {
        throw new AppError('Silakan login untuk mengirim lamaran.', {
          status: 401,
          code: 'unauthorized',
        });
      }

      const { id } = c.req.valid('param');

      const [job] = await db.select().from(jobs).where(eq(jobs.id, id));
      if (!job) throw new NotFoundError('Lowongan tidak ditemukan');

      let body: Record<string, string | File>;
      try {
        body = await c.req.parseBody();
      } catch {
        throw new ValidationError('Format pengiriman form tidak valid');
      }

      const file = body['resume'];
      if (!(file instanceof File)) {
        throw new ValidationError('File CV (PDF) wajib diunggah pada field "resume"');
      }
      if (file.size === 0) {
        throw new ValidationError('File CV kosong');
      }
      if (file.size > deps.maxUploadBytes) {
        const limitMb = Math.round((deps.maxUploadBytes / (1024 * 1024)) * 10) / 10;
        throw new AppError(`Ukuran file melebihi batas ${limitMb}MB`, { status: 413, code: 'file_too_large' });
      }

      const buffer = await file.arrayBuffer();
      if (!isPdfFile(buffer)) {
        throw new UnsupportedFileError('Hanya file PDF yang diterima. Silakan unggah CV dalam format PDF.');
      }

      // Throws 422 with a clear message for scans / broken PDFs.
      // PDF parsing may detach its input buffer; retain the uploaded bytes for storage.
      const resumeText = await extractPdfText(buffer.slice(0));

      const candidateId = crypto.randomUUID();
      const resumeStorageKey = await deps.resumeStorage.saveResume(candidateId, buffer);
      try {
        await db.insert(candidates).values({
          id: candidateId,
          jobId: id,
          name: account.name,
          email: account.email,
          resumeFileName: file.name || 'cv.pdf',
          resumeStorageKey,
          resumeText,
          analysisStatus: 'pending',
        });
      } catch (error) {
        await deps.resumeStorage.deleteResume(resumeStorageKey);
        throw error;
      }

      // Analyse in the background so the HTTP response is immediate.
      scheduleAnalysis(deps.analysis, candidateId);

      return c.json(
        {
          message: 'Lamaran berhasil dikirim. Tim HR akan meninjau lamaranmu.',
          data: {
            id: candidateId,
            jobId: id,
            name: account.name,
            email: account.email,
            status: 'new',
            analysisStatus: 'pending',
          },
        },
        201,
      );
    },
  );

  return app;
}
