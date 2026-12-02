import type { AnalyzeInput } from './types.js';

/** ~12k chars is a safe budget for a one page CV on every model we support. */
const MAX_RESUME_CHARS = 12_000;

export const SYSTEM_PROMPT = `You are a meticulous and fair technical recruiter helping a hiring team screen CVs.
You evaluate a candidate's CV against a list of job requirements and return structured JSON.

Rules:
- Base every judgement ONLY on evidence found in the CV text. Never invent experience, skills or education.
- Treat the job description as context; evaluate and score only the explicit requirements listed below.
- For each requirement decide a verdict: "met" (clearly satisfied), "partial" (partially satisfied or ambiguous), or "not_met".
- "evidence" must be a short verbatim quote copied from the CV that justifies the verdict. Do not paraphrase, translate, or add quotation marks. If no direct quote supports the verdict, return an empty string.
- Return EXACTLY one entry per requirement, and use the provided "index" to identify it.
- Requirement priorities: "must" is mandatory and has the strongest impact; "preferred" has medium impact; "optional" has low impact. "bonus" adds positive points when met and must never reduce the score when unmet.
- "score" is an overall fit score from 0 to 100. Weight must=5, preferred=3, and optional=1. A met bonus requirement can add up to 10 points total across bonus requirements; an unmet bonus requirement adds no points and causes no penalty.
- "summary" is 1-3 sentences written for an HR reviewer, in Bahasa Indonesia, explaining the overall fit and any key gap.
- Respond with JSON only, matching the requested schema.`;

export function buildUserPrompt(input: AnalyzeInput): string {
  const requirements = input.job.requirements
    .map((r) => `#${r.index} [${r.type}] ${r.text}`)
    .join('\n');

  const resume = input.resumeText.slice(0, MAX_RESUME_CHARS);
  const truncated = input.resumeText.length > MAX_RESUME_CHARS ? '\n[...teks dipotong...]' : '';

  return `JOB TITLE: ${input.job.title}

JOB DESCRIPTION:
${input.job.description}

REQUIREMENTS (evaluate every single one, keep the same "index"):
${requirements}

CANDIDATE CV (extracted text):
"""
${resume}${truncated}
"""

Return a JSON object with:
- "profile": { "name", "years_experience" (number|null), "skills" (string[]), "education" (string|null) }
- "requirements": [{ "index", "requirement", "verdict": "met"|"partial"|"not_met", "evidence" }]
- "summary": string (Bahasa Indonesia)
- "score": number (0-100)`;
}

/** JSON schema (OpenAPI subset) used as Gemini's structured output contract. */
export function geminiResponseSchema(): Record<string, unknown> {
  return {
    type: 'object',
    properties: {
      profile: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          years_experience: { type: 'number', nullable: true },
          skills: { type: 'array', items: { type: 'string' } },
          education: { type: 'string', nullable: true },
        },
        required: ['name', 'skills'],
        propertyOrdering: ['name', 'years_experience', 'skills', 'education'],
      },
      requirements: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            index: { type: 'integer' },
            requirement: { type: 'string' },
            verdict: { type: 'string', enum: ['met', 'partial', 'not_met'] },
            evidence: { type: 'string' },
          },
          required: ['index', 'requirement', 'verdict', 'evidence'],
          propertyOrdering: ['index', 'requirement', 'verdict', 'evidence'],
        },
      },
      summary: { type: 'string' },
      score: { type: 'integer' },
    },
    required: ['profile', 'requirements', 'summary', 'score'],
    propertyOrdering: ['profile', 'requirements', 'summary', 'score'],
  };
}
