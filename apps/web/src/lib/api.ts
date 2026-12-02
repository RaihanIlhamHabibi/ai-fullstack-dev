import { headers } from 'next/headers';
import { backend } from './backend';
import type {
  CandidateDetail,
  CandidateListItem,
  CandidateStatus,
  JobDetail,
  JobListItem,
} from './types';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    const outgoingHeaders = new Headers(init.headers);
    if (!outgoingHeaders.has('cookie')) {
      const cookie = (await headers()).get('cookie');
      if (cookie) outgoingHeaders.set('cookie', cookie);
    }
    response = await backend.fetch(new Request(`http://localhost${path}`, { ...init, headers: outgoingHeaders, cache: 'no-store' }));
  } catch {
    throw new ApiError(
      'Tidak dapat terhubung ke server API. Coba lagi nanti.',
      503,
    );
  }

  const text = await response.text();
  let body: unknown = {};
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = {};
    }
  }

  if (!response.ok) {
    const message =
      (body as { error?: { message?: string } })?.error?.message ??
      `Permintaan gagal (HTTP ${response.status})`;
    throw new ApiError(message, response.status);
  }

  return ((body as { data?: T }).data ?? body) as T;
}

export const getJobs = (): Promise<JobListItem[]> => request<JobListItem[]>('/api/jobs');

export const getJob = (id: string): Promise<JobDetail> =>
  request<JobDetail>(`/api/jobs/${encodeURIComponent(id)}`);

export const getJobCandidates = (
  id: string,
  status?: CandidateStatus,
): Promise<CandidateListItem[]> =>
  request<CandidateListItem[]>(
    `/api/jobs/${encodeURIComponent(id)}/candidates${status ? `?status=${status}` : ''}`,
  );

export const getCandidate = (id: string): Promise<CandidateDetail> =>
  request<CandidateDetail>(`/api/candidates/${encodeURIComponent(id)}`);

export const getCandidateAccount = (token: string): Promise<{ email: string; name: string }> =>
  request<{ email: string; name: string }>('/api/candidate-auth/me', {
    headers: { cookie: `ats_candidate_session=${token}` },
  });
