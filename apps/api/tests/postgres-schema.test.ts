import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { candidateAccounts, candidateSessions, candidates, jobs, requirementAnalyses, requirements } from '../src/db/postgres-schema.js';

describe('ATS Postgres schema', () => {
  it('defines the tables and columns used by the approved migration', () => {
    const expected = [
      [jobs, ['id', 'title', 'description', 'responsibilities', 'additional_conditions', 'benefits', 'is_demo', 'created_at']],
      [candidateAccounts, ['email', 'name', 'password_hash', 'is_demo', 'created_at']],
      [candidateSessions, ['token_hash', 'account_email', 'expires_at']],
      [requirements, ['id', 'job_id', 'text', 'type', 'position']],
      [candidates, ['id', 'job_id', 'name', 'email', 'resume_file_name', 'resume_text', 'is_demo', 'status', 'analysis_status', 'analysis_error', 'analysis_attempts', 'score', 'summary', 'profile', 'created_at', 'updated_at', 'analyzed_at']],
      [requirementAnalyses, ['id', 'candidate_id', 'requirement_id', 'verdict', 'evidence', 'created_at']],
    ] as const;
    for (const [table, columns] of expected) {
      expect(getTableConfig(table).columns.map((column) => column.name)).toEqual(columns);
    }
  });

  it('marks demo records explicitly and keeps them disabled by default', () => {
    for (const table of [jobs, candidateAccounts, candidates]) {
      expect(table.isDemo.notNull).toBe(true);
      expect(table.isDemo.default).toBe(false);
    }
  });
});
