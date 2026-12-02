import { describe, expect, it } from 'vitest';
import { makeTestApp } from './helpers.js';
import { createApp } from '../src/app.js';

describe('HR authorization', () => {
  it('rejects missing sessions with the real authorization middleware', async () => {
    const { db, analysis } = await makeTestApp();
    const app = createApp({ db, analysis, logRequests: false });
    expect((await app.request('/api/candidates/123')).status).toBe(401);
    expect((await app.request('/api/jobs/123/candidates')).status).toBe(401);
  });
  it('rejects unauthenticated access to candidate data and job creation', async () => {
    const { app } = await makeTestApp({ authorizeHr: async () => false });
    for (const [path, method] of [
      ['/api/candidates/123', 'GET'],
      ['/api/candidates/123/cv', 'GET'],
      ['/api/jobs/123/candidates', 'GET'],
      ['/api/jobs', 'POST'],
    ] as const) {
      expect((await app.request(path, { method })).status).toBe(401);
    }
    expect((await app.request('/api/jobs')).status).toBe(200);
  });
});
