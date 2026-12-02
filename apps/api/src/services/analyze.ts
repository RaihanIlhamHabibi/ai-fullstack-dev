import { asc, eq } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { candidates, jobs, requirementAnalyses, requirements } from '../db/schema.js';
import { LlmError, NotFoundError } from '../lib/errors.js';
import { analyzeResume, type LlmProvider } from './llm/index.js';
import type { JobForAnalysis } from './llm/types.js';

export interface Logger {
  info: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
}

export interface AnalysisDeps {
  db: Db;
  llm: LlmProvider;
  timeoutMs: number;
  maxRetries: number;
  logger?: Logger;
  defer?: (work: Promise<void>) => void;
}

export interface AnalysisOutcome {
  ok: boolean;
  candidateId: string;
  score?: number;
  error?: string;
}

const MAX_ERROR_LENGTH = 1000;

function truncate(value: string, length = MAX_ERROR_LENGTH): string {
  return value.length > length ? `${value.slice(0, length - 3)}...` : value;
}

/**
 * Run AI analysis for one candidate: load the application + job requirements,
 * call the LLM, then persist the score/summary/profile and per-requirement
 * results. Failures are recorded on the candidate (never thrown) so that HR can
 * simply re-run the analysis later.
 */
export async function analyzeCandidate(
  deps: AnalysisDeps,
  candidateId: string,
): Promise<AnalysisOutcome> {
  const { db, llm, logger } = deps;

  const [candidate] = await db.select().from(candidates).where(eq(candidates.id, candidateId));
  if (!candidate) throw new NotFoundError('Kandidat tidak ditemukan');

  const [job] = await db.select().from(jobs).where(eq(jobs.id, candidate.jobId));
  if (!job) throw new NotFoundError('Lowongan untuk kandidat ini tidak ditemukan');

  const jobRequirements = await db
    .select()
    .from(requirements)
    .where(eq(requirements.jobId, job.id))
    .orderBy(asc(requirements.position));

  await db
    .update(candidates)
    .set({
      analysisStatus: 'pending',
      analysisAttempts: candidate.analysisAttempts + 1,
      analysisError: null,
      updatedAt: new Date(),
    })
    .where(eq(candidates.id, candidateId));

  const fail = async (message: string): Promise<AnalysisOutcome> => {
    const error = truncate(message);
    await db
      .update(candidates)
      .set({ analysisStatus: 'failed', analysisError: error, updatedAt: new Date() })
      .where(eq(candidates.id, candidateId));
    logger?.warn?.(`[analysis] candidate=${candidateId} failed: ${error}`);
    return { ok: false, candidateId, error };
  };

  const resumeText = candidate.resumeText?.trim();
  if (!resumeText) {
    return fail('Teks CV tidak tersedia untuk dianalisis.');
  }

  const jobForAnalysis: JobForAnalysis = {
    id: job.id,
    title: job.title,
    description: job.description,
    requirements: jobRequirements.map((r, index) => ({ index, text: r.text, type: r.type })),
  };

  try {
    const result = await analyzeResume(
      llm,
      { job: jobForAnalysis, resumeText },
      {
        timeoutMs: deps.timeoutMs,
        maxRetries: deps.maxRetries,
        onAttempt: (attempt, total) =>
          logger?.info?.(`[analysis] candidate=${candidateId} attempt ${attempt}/${total} (${llm.name})`),
      },
    );

    const rows = result.requirements
      .map((r) => {
        if (typeof r.index !== 'number') return null;
        const requirement = jobRequirements[r.index];
        if (!requirement) return null;
        return {
          candidateId,
          requirementId: requirement.id,
          verdict: r.verdict,
          evidence: r.evidence,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    // Persist atomically: result fields + per-requirement verdicts.
    await db.transaction(async (tx) => {
      await tx.update(candidates)
        .set({
          score: result.score,
          summary: result.summary,
          profile: result.profile,
          analysisStatus: 'success',
          analysisError: null,
          analyzedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(candidates.id, candidateId));

      await tx.delete(requirementAnalyses)
        .where(eq(requirementAnalyses.candidateId, candidateId));

      if (rows.length > 0) {
        await tx.insert(requirementAnalyses).values(rows);
      }
    });

    logger?.info?.(`[analysis] candidate=${candidateId} success score=${result.score}`);
    return { ok: true, candidateId, score: result.score };
  } catch (error) {
    if (error instanceof NotFoundError) throw error;
    const message = error instanceof LlmError ? error.message : error instanceof Error ? error.message : String(error);
    const suffix = error instanceof LlmError ? ` (kode: ${error.code})` : '';
    return fail(`${message}${suffix}`);
  }
}

/**
 * Fire-and-forget analysis used by the API request handlers so that uploading a
 * CV responds immediately. Errors are already persisted on the candidate.
 */
export function scheduleAnalysis(deps: AnalysisDeps, candidateId: string, onComplete?: () => void): void {
  const work = analyzeCandidate(deps, candidateId).then(() => undefined).catch(async (error) => {
    deps.logger?.error?.(`[analysis] candidate=${candidateId} crashed`, error);
    try {
      await deps.db.update(candidates).set({ analysisStatus: 'failed', analysisError: 'Analisis tidak dapat diselesaikan. Coba analisis ulang.', updatedAt: new Date() }).where(eq(candidates.id, candidateId));
    } catch (persistError) {
      deps.logger?.error?.(`[analysis] candidate=${candidateId} could not persist failure`, persistError);
    }
  }).finally(() => onComplete?.());
  if (deps.defer) deps.defer(work);
  else void work;
}
