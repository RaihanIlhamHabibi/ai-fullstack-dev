import type { AnalysisStatus } from '../db/schema.js';

export const REJECTION_RECOMMENDATION_THRESHOLD = 3;

export function shouldRecommendRejection(
  analysisStatus: AnalysisStatus,
  notMetMustRequirementCount: number,
): boolean {
  return (
    analysisStatus === 'success' &&
    notMetMustRequirementCount >= REJECTION_RECOMMENDATION_THRESHOLD
  );
}
