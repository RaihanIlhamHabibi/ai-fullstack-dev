export type RequirementType = 'must' | 'preferred' | 'optional' | 'bonus';
export type CandidateStatus = 'new' | 'shortlisted' | 'rejected';
export type AnalysisStatus = 'pending' | 'success' | 'failed';
export type Verdict = 'met' | 'partial' | 'not_met';

export interface CandidateProfile {
  name: string;
  years_experience: number | null;
  skills: string[];
  education: string | null;
}

export { jobs, candidateAccounts, candidateSessions, requirements, candidates, requirementAnalyses } from './postgres-schema.js';

import type { jobs, requirements, candidates, requirementAnalyses } from './postgres-schema.js';
export type Job = typeof jobs.$inferSelect;
export type Requirement = typeof requirements.$inferSelect;
export type Candidate = typeof candidates.$inferSelect;
export type RequirementAnalysis = typeof requirementAnalyses.$inferSelect;
