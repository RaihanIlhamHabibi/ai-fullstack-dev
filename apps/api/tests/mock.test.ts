import { describe, expect, it } from 'vitest';
import { mockAnalyze } from '../src/services/llm/mock.js';
import type { AnalyzeInput } from '../src/services/llm/types.js';

function makeInput(
  requirements: AnalyzeInput['job']['requirements'],
  resumeText: string,
): AnalyzeInput {
  return {
    job: {
      id: 'job-1',
      title: 'Frontend Developer',
      description: 'Membangun aplikasi web.',
      requirements,
    },
    resumeText,
  };
}

describe('mockAnalyze requirement priorities', () => {
  it('weights must above preferred and optional requirements', () => {
    const requirements = [
      { index: 0, text: 'Menguasai React', type: 'must' },
      { index: 1, text: 'Menguasai TypeScript', type: 'preferred' },
      { index: 2, text: 'Menguasai Tailwind', type: 'optional' },
    ] as const;

    const mustMet = mockAnalyze(makeInput(requirements, 'React'));
    const preferredMet = mockAnalyze(makeInput(requirements, 'TypeScript'));

    expect(mustMet.score).toBeGreaterThan(preferredMet.score);
  });

  it('adds points for a met bonus requirement without penalizing an unmet one', () => {
    const coreRequirements = [
      { index: 0, text: 'Menguasai React', type: 'must' },
      { index: 1, text: 'Menguasai TypeScript', type: 'preferred' },
    ] as const;
    const withBonus = [
      ...coreRequirements,
      { index: 2, text: 'Menguasai GraphQL', type: 'bonus' },
    ] as const;

    const baseScore = mockAnalyze(makeInput(coreRequirements, 'React')).score;
    const unmetBonusScore = mockAnalyze(makeInput(withBonus, 'React')).score;
    const metBonusScore = mockAnalyze(makeInput(withBonus, 'React GraphQL')).score;

    expect(unmetBonusScore).toBe(baseScore);
    expect(metBonusScore).toBeGreaterThan(baseScore);
  });
});
