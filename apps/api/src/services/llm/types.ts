import type { RequirementType } from '../../db/schema.js';

export interface JobRequirementForAnalysis {
  index: number;
  text: string;
  type: RequirementType;
}

export interface JobForAnalysis {
  id: string;
  title: string;
  description: string;
  requirements: JobRequirementForAnalysis[];
}

export interface AnalyzeInput {
  job: JobForAnalysis;
  resumeText: string;
}

/**
 * A thin adapter around a single LLM call. Implementations must:
 *  - return the parsed JSON value (not a string);
 *  - throw `LlmError` (with `retryable`) on transport/parse problems.
 * Structural validation of the returned object is handled by the caller.
 */
export interface LlmProvider {
  readonly name: string;
  generate(input: AnalyzeInput, signal: AbortSignal): Promise<unknown>;
}
