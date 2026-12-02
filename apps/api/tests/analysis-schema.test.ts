import { describe, expect, it } from 'vitest';
import { analysisResultSchema } from '../src/schemas/analysis.js';

const valid = {
  profile: { name: 'Raka', years_experience: 3, skills: ['React'], education: 'S1 Informatika' },
  requirements: [{ index: 0, requirement: 'TypeScript', verdict: 'met', evidence: 'used TS' }],
  summary: 'Cocok',
  score: 87,
};

describe('analysisResultSchema', () => {
  it('accepts a well-formed result', () => {
    expect(analysisResultSchema.safeParse(valid).success).toBe(true);
  });

  it('normalizes noisy verdict strings', () => {
    const variants: Array<[string, string]> = [
      ['MET', 'met'],
      ['Partially met', 'partial'],
      ['partial match', 'partial'],
      ['NOT MET', 'not_met'],
      ['tidak terpenuhi', 'not_met'],
      ['memenuhi', 'met'],
    ];
    for (const [input, expected] of variants) {
      const result = analysisResultSchema.safeParse({
        ...valid,
        requirements: [{ index: 0, requirement: 'x', verdict: input, evidence: '' }],
      });
      expect(result.success, `verdict "${input}"`).toBe(true);
      if (result.success) {
        expect(result.data.requirements[0]!.verdict).toBe(expected);
      }
    }
  });

  it('coerces string numbers and clamps the score to 0-100', () => {
    const high = analysisResultSchema.parse({ ...valid, score: '180', profile: { ...valid.profile, years_experience: '4' } });
    expect(high.score).toBe(100);
    expect(high.profile.years_experience).toBe(4);

    const low = analysisResultSchema.parse({ ...valid, score: -20 });
    expect(low.score).toBe(0);
  });

  it('turns a comma-separated skills string into an array', () => {
    const parsed = analysisResultSchema.parse({
      ...valid,
      profile: { ...valid.profile, skills: 'React, Next.js ,TypeScript' },
    });
    expect(parsed.profile.skills).toEqual(['React', 'Next.js', 'TypeScript']);
  });

  it('treats empty education/years as null', () => {
    const parsed = analysisResultSchema.parse({
      ...valid,
      profile: { name: 'A', years_experience: '', skills: [], education: '' },
    });
    expect(parsed.profile.years_experience).toBeNull();
    expect(parsed.profile.education).toBeNull();
  });

  it('rejects output missing a verdict', () => {
    const result = analysisResultSchema.safeParse({
      ...valid,
      requirements: [{ index: 0, requirement: 'x', evidence: 'e' }],
    });
    expect(result.success).toBe(false);
  });

  it('rejects an empty summary', () => {
    expect(analysisResultSchema.safeParse({ ...valid, summary: '   ' }).success).toBe(false);
  });
});
