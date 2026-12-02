import type {
  CandidateDetail,
  CandidateListItem,
  CandidateStatus,
  JobDetail,
  JobListItem,
} from './types';

/**
 * Server-side API client. It calls Hono in-process on Vercel and uses API_URL
 * for local/Docker development. It is never imported by client components.
 */
const API_URL = process.env.API_URL ?? 'http://localhost:8787';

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
    if (process.env.VERCEL) {
      const api = await import('@ats/api/vercel');
      response = await api.handle(
        new Request(new URL(path, 'http://ats.internal'), { ...init, cache: 'no-store' }),
      );
    } else {
      response = await fetch(`${API_URL}${path}`, { ...init, cache: 'no-store' });
    }
  } catch {
    throw new ApiError(
      'Tidak dapat terhubung ke server API. Pastikan backend (apps/api) sudah berjalan.',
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

export const getJobs = (hrSessionToken?: string): Promise<JobListItem[]> =>
  request<JobListItem[]>(
    '/api/jobs',
    hrSessionToken
      ? { headers: { cookie: `ats_hr_session=${hrSessionToken}` } }
      : undefined,
  );

export const getJob = (id: string, hrSessionToken?: string): Promise<JobDetail> =>
  request<JobDetail>(`/api/jobs/${encodeURIComponent(id)}`, {
    headers: hrSessionToken ? { cookie: `ats_hr_session=${hrSessionToken}` } : undefined,
  });

export const getJobCandidates = (
  id: string,
  status?: CandidateStatus,
  hrSessionToken?: string,
): Promise<CandidateListItem[]> =>
  request<CandidateListItem[]>(
    `/api/jobs/${encodeURIComponent(id)}/candidates${status ? `?status=${status}` : ''}`,
    hrSessionToken
      ? { headers: { cookie: `ats_hr_session=${hrSessionToken}` } }
      : undefined,
  );

export const getCandidate = (id: string, hrSessionToken?: string): Promise<CandidateDetail> =>
  request<CandidateDetail>(`/api/candidates/${encodeURIComponent(id)}`, {
    headers: hrSessionToken ? { cookie: `ats_hr_session=${hrSessionToken}` } : undefined,
  });

export const getCandidateAccount = (token: string): Promise<{ email: string; name: string }> =>
  request<{ email: string; name: string }>('/api/candidate-auth/me', {
    headers: { cookie: `ats_candidate_session=${token}` },
  });

export const getHrAccount = (token: string): Promise<{ email: string }> =>
  request<{ email: string }>('/api/hr-auth/me', {
    headers: { cookie: `ats_hr_session=${token}` },
  });
