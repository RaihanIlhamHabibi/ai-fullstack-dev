import type { AnalysisResult, LlmRequirementResult } from '../../schemas/analysis.js';
import type { RequirementType } from '../../db/schema.js';
import type { AnalyzeInput, JobRequirementForAnalysis, LlmProvider } from './types.js';

/**
 * Offline, deterministic provider used for demos and tests.
 *
 * It scores each requirement with a keyword-overlap heuristic against the CV
 * text. It is NOT meant to replace a real LLM — it exists so the whole app can
 * be run and tested end-to-end without an API key (set `LLM_PROVIDER=mock`).
 */

const STOPWORDS = new Set([
  // Indonesian
  'yang', 'dan', 'atau', 'dengan', 'untuk', 'pada', 'dari', 'dalam', 'ini', 'itu', 'adalah', 'akan',
  'tidak', 'bisa', 'dapat', 'harus', 'minimal', 'pengalaman', 'menguasai', 'memahami', 'terbiasa',
  'pernah', 'memiliki', 'mampu', 'menggunakan', 'bidang', 'kerja', 'serta', 'para', 'kami', 'oleh',
  'sebagai', 'agar', 'telah', 'sudah', 'nilai', 'tambah', 'wajib', 'tahun', 'lebih', 'kurang', 'satu',
  'dua', 'tiga', 'proses', 'aplikasi', 'mengenai', 'terkait', 'seperti', 'misalnya',
  // English
  'the', 'and', 'or', 'with', 'for', 'of', 'to', 'in', 'on', 'is', 'are', 'be', 'at', 'by', 'from',
  'using', 'use', 'used', 'must', 'have', 'has', 'experience', 'years', 'year', 'ability', 'able',
  'good', 'strong', 'plus', 'nice', 'required', 'preferred', 'knowledge', 'understanding', 'work',
  'working', 'team', 'role', 'level', 'least', 'such', 'as', 'into',
]);

const SKILL_TERMS = [
  'react', 'next js', 'nextjs', 'typescript', 'javascript', 'tailwind', 'css', 'html', 'rest',
  'restful', 'api', 'node js', 'nodejs', 'graphql', 'jest', 'vitest', 'playwright', 'testing',
  'automated testing', 'a11y', 'accessibility', 'figma', 'git', 'redux', 'vue', 'angular', 'sql',
  'postgres', 'mysql', 'database', 'rekrutmen', 'recruitment', 'sourcing', 'offering', 'onboarding',
  'bpjs', 'ketenagakerjaan', 'cipta kerja', 'hubungan industrial', 'hris', 'payroll', 'kompensasi',
  'employee relations', 'human resource', 'bnsp', 'sertifikasi', 'performance management', 'training',
];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsTerm(haystack: string, term: string): boolean {
  return new RegExp(`\\b${escapeRegExp(term)}\\b`).test(haystack);
}

function keywordsOf(text: string): string[] {
  const norm = normalize(text);
  const phrases = SKILL_TERMS.filter((term) => containsTerm(norm, term));
  const tokens = norm
    .split(' ')
    .filter((t) => t.length >= 4 && !STOPWORDS.has(t) && !/^\d+$/.test(t));
  return [...new Set([...phrases, ...tokens])];
}

function requiredYears(text: string): number | null {
  const match = normalize(text).match(/(\d+)\s*(?:tahun|year)/);
  return match ? Number.parseInt(match[1]!, 10) : null;
}

function candidateYears(resume: string): number | null {
  const match = normalize(resume).match(/(\d+)\s*(?:\+)?\s*(?:tahun|year)/);
  return match ? Number.parseInt(match[1]!, 10) : null;
}

function findEvidence(resume: string, terms: string[]): string {
  const sentences = resume.split(/\n|(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  const norm = (s: string) => normalize(s);
  for (const term of terms) {
    const sentence = sentences.find((s) => containsTerm(norm(s), term));
    if (sentence) return sentence.length > 240 ? `${sentence.slice(0, 237)}...` : sentence;
  }
  return '';
}

function evaluateRequirement(
  requirement: JobRequirementForAnalysis,
  resume: string,
  resumeNorm: string,
): LlmRequirementResult {
  const keywords = keywordsOf(requirement.text);
  const matched = keywords.filter((k) => containsTerm(resumeNorm, k));
  let score = keywords.length === 0 ? 0.5 : matched.length / keywords.length;

  const need = requiredYears(requirement.text);
  const have = candidateYears(resume);
  if (need !== null && have !== null) {
    score = have >= need ? Math.max(score, 0.8) : Math.min(score, 0.4);
  }

  const verdict = score >= 0.6 ? 'met' : score >= 0.3 ? 'partial' : 'not_met';
  const evidence =
    verdict === 'not_met' && matched.length === 0
      ? 'Tidak ditemukan bukti terkait di CV.'
      : findEvidence(resume, matched.length > 0 ? matched : keywords);

  return { index: requirement.index, requirement: requirement.text, verdict, evidence };
}

function extractName(resume: string): string {
  const firstLine = resume
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.length > 0);
  if (!firstLine) return 'Tidak diketahui';
  const cleaned = firstLine.replace(/[^A-Za-z .'-]/g, '').trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2 && words.length <= 5) return words.join(' ');
  return 'Tidak diketahui';
}

function extractEducation(resume: string): string | null {
  const line = resume
    .split('\n')
    .map((l) => l.trim())
    .find((l) => /(s1|s2|d3|d4|sarjana|magister|bachelor|master|diploma|universitas|university)/i.test(l));
  return line ? (line.length > 160 ? `${line.slice(0, 157)}...` : line) : null;
}

function extractSkills(resumeNorm: string): string[] {
  return SKILL_TERMS.filter((term) => containsTerm(resumeNorm, term)).map((term) =>
    term.replace(/\b\w/g, (c) => c.toUpperCase()),
  );
}

export function mockAnalyze(input: AnalyzeInput): AnalysisResult {
  const { job, resumeText } = input;
  const resumeNorm = normalize(resumeText);

  const requirements = job.requirements.map((r) => evaluateRequirement(r, resumeText, resumeNorm));

  const weights: Record<Exclude<RequirementType, 'bonus'>, number> = {
    must: 5,
    preferred: 3,
    optional: 1,
  };
  let weightTotal = 0;
  let weightScore = 0;
  let bonusScore = 0;
  let bonusCount = 0;
  for (const [i, r] of requirements.entries()) {
    const value = r.verdict === 'met' ? 1 : r.verdict === 'partial' ? 0.5 : 0;
    const type = job.requirements[i]!.type;
    if (type === 'bonus') {
      bonusCount += 1;
      bonusScore += value;
      continue;
    }

    const weight = weights[type];
    weightTotal += weight;
    weightScore += weight * value;
  }
  const baseScore =
    weightTotal > 0
      ? (weightScore / weightTotal) * 100
      : bonusCount > 0
        ? (bonusScore / bonusCount) * 100
        : 0;
  const bonusPoints = weightTotal > 0 && bonusCount > 0 ? (bonusScore / bonusCount) * 10 : 0;
  const score = Math.min(100, Math.round(baseScore + bonusPoints));

  const must = job.requirements.filter((r) => r.type === 'must');
  const mustMet = requirements.filter((r, i) => job.requirements[i]!.type === 'must' && r.verdict === 'met').length;

  const gaps = requirements
    .filter((r, i) => job.requirements[i]!.type === 'must' && r.verdict !== 'met')
    .map((r) => r.requirement);

  const gapText = gaps.length > 0 ? ` Gap utama: ${gaps.slice(0, 2).join('; ')}.` : '';

  return {
    profile: {
      name: extractName(resumeText),
      years_experience: candidateYears(resumeText),
      skills: extractSkills(resumeNorm),
      education: extractEducation(resumeText),
    },
    requirements,
    summary: `Analisis heuristik offline (mode mock): kandidat memenuhi ${mustMet}/${must.length} requirement wajib dengan skor keseluruhan ${score}/100.${gapText} Aktifkan provider LLM nyata untuk penilaian yang lebih akurat.`,
    score,
  };
}

export function createMockProvider(): LlmProvider {
  return {
    name: 'mock',
    async generate(input: AnalyzeInput): Promise<unknown> {
      return mockAnalyze(input);
    },
  };
}
