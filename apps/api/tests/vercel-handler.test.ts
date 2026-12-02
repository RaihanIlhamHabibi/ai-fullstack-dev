import { describe, expect, it } from 'vitest';
import { dispatchApiRequest } from '../src/vercel.js';
import { makeTestApp } from './helpers.js';

describe('Vercel API request dispatch', () => {
  it('serves both server-component API paths and the browser proxy path', async () => {
    const { app } = await makeTestApp();

    const serverComponentResponse = await dispatchApiRequest(
      app,
      new Request('https://ats.internal/api/health'),
    );
    const proxyResponse = await dispatchApiRequest(
      app,
      new Request('https://ats.internal/api/backend/health'),
    );

    expect(serverComponentResponse.status).toBe(200);
    expect(proxyResponse.status).toBe(200);
    expect(await proxyResponse.json()).toMatchObject({ ok: true, llm: 'mock' });
  });
});
