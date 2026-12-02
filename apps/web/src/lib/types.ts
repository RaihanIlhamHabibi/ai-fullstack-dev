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

export interface JobListItem {
  id: string;
  title: string;
  description: string;
  responsibilities: string | null;
  additionalConditions: string | null;
  benefits: string | null;
  createdAt: string;
  requirementCount: number;
  candidateCount?: number;
}

export interface JobRequirement {
  id: string;
  text: string;
  type: RequirementType;
  position: number;
}

export interface JobDetail {
  id: string;
  title: string;
  description: string;
  responsibilities: string | null;
  additionalConditions: string | null;
  benefits: string | null;
  createdAt: string;
  requirements: JobRequirement[];
  candidateCount?: number;
}

export interface CandidateListItem {
  id: string;
  jobId: string;
  name: string;
  email: string;
  status: CandidateStatus;
  analysisStatus: AnalysisStatus;
  analysisError: string | null;
  score: number | null;
  summary: string | null;
  aiRejectRecommendation: boolean;
  createdAt: string;
  analyzedAt: string | null;
}

export interface CandidateRequirement {
  id: string;
  text: string;
  type: RequirementType;
  position: number;
  verdict: Verdict | null;
  evidence: string | null;
}

export interface CandidateDetail {
  id: string;
  jobId: string;
  name: string;
  email: string;
  status: CandidateStatus;
  analysisStatus: AnalysisStatus;
  analysisError: string | null;
  analysisAttempts: number;
  score: number | null;
  summary: string | null;
  profile: CandidateProfile | null;
  resumeFileName: string | null;
  hasResumeFile: boolean;
  createdAt: string;
  updatedAt: string;
  analyzedAt: string | null;
  notMetMustRequirementCount: number;
  aiRejectRecommendation: boolean;
  job: { id: string; title: string } | null;
  requirements: CandidateRequirement[];
}

export interface CandidateApplicationsResponse {
  candidate: { email: string; name: string };
  applications: Array<{
    id: string;
    jobTitle: string;
    status: CandidateStatus;
    createdAt: string;
  }>;
}
