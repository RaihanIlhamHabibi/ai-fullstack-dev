import { z } from 'zod';

/**
 * Schema + tolerant coercions for the **LLM output**.
 *
 * Models occasionally return `"MET"`, `"partially met"`, `"3 years"` or a
 * comma-separated skills string. Instead of rejecting the whole analysis we
 * normalise these values, and only fall back to a retry when the shape is
 * fundamentally wrong (missing verdicts, no summary, etc.).
 */

const VERDICTS = ['met', 'partial', 'not_met'] as const;

function normalizeVerdict(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const v = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  const met = new Set(['met', 'match', 'matched', 'yes', 'fulfilled', 'terpenuhi', 'memenuhi']);
  const partial = new Set(['partial', 'partially_met', 'partial_match', 'partially', 'sebagian', 'sebagian_terpenuhi']);
  const notMet = new Set(['not_met', 'unmet', 'not_matched', 'no', 'not', 'tidak', 'tidak_terpenuhi', 'tidak_memenuhi']);
  if (met.has(v)) return 'met';
  if (partial.has(v)) return 'partial';
  if (notMet.has(v)) return 'not_met';
  return v;
}

const verdictSchema = z.preprocess(normalizeVerdict, z.enum(VERDICTS));

const numberFromString = (v: unknown): unknown => {
  if (typeof v !== 'string') return v;
  const n = Number.parseFloat(v.replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : v;
};

const nullableNumber = z.preprocess((v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = numberFromString(v);
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}, z.number().nullable());

const skillsSchema = z.preprocess((v) => {
  if (typeof v === 'string') {
    return v.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
  }
  if (Array.isArray(v)) {
    return v.map((s) => (typeof s === 'string' ? s.trim() : s)).filter((s) => s !== '');
  }
  return v;
}, z.array(z.string().min(1)).default([]));

const nullableText = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.string().nullable().default(null),
);

const scoreSchema = z.preprocess((v) => {
  const n = numberFromString(v);
  if (typeof n !== 'number' || !Number.isFinite(n)) return n;
  return Math.max(0, Math.min(100, n));
}, z.number().min(0).max(100));

export const analysisProfileSchema = z.object({
  name: z.string().trim().min(1).default('Tidak diketahui'),
  years_experience: nullableNumber.default(null),
  skills: skillsSchema,
  education: nullableText,
});

export const analysisRequirementSchema = z.object({
  // `index` links a verdict back to a job requirement; optional for tolerance.
  index: z.preprocess((v) => {
    if (v === null || v === undefined || v === '') return undefined;
    const n = numberFromString(v);
    return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
  }, z.number().int().min(0).optional()),
  requirement: z.string().default(''),
  verdict: verdictSchema,
  evidence: z.preprocess((v) => (v === null || v === undefined ? '' : v), z.string()).default(''),
});

export const analysisResultSchema = z.object({
  profile: analysisProfileSchema,
  requirements: z.array(analysisRequirementSchema).min(1, 'Analisis tidak memuat requirement'),
  summary: z.string().trim().min(1, 'Ringkasan tidak boleh kosong'),
  score: scoreSchema,
});

export type AnalysisResult = z.infer<typeof analysisResultSchema>;
export type AnalysisProfile = z.infer<typeof analysisProfileSchema>;
export type LlmRequirementResult = z.infer<typeof analysisRequirementSchema>;
