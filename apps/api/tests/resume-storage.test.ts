import { beforeEach, describe, expect, it, vi } from 'vitest';

const blob = vi.hoisted(() => ({
  put: vi.fn(),
  get: vi.fn(),
  del: vi.fn(),
}));

vi.mock('@vercel/blob', () => blob);

import { NotFoundError } from '../src/lib/errors.js';
import { createResumeStorage } from '../src/services/resume-storage.js';

describe('private Vercel Blob resume storage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('stores, reads, and deletes the PDF with private access', async () => {
    const storage = createResumeStorage('vercel_blob', './unused');
    const candidateId = '00000000-0000-4000-8000-000000000001';
    const content = Buffer.from('%PDF-test');
    blob.put.mockResolvedValue({ pathname: 'resumes/00000000-0000-4000-8000-000000000001.pdf' });
    blob.get.mockResolvedValue({
      statusCode: 200,
      stream: new Response(content).body,
    });

    const key = await storage.saveResume(candidateId, content);
    expect(key).toBe(`${candidateId}.pdf`);
    expect(blob.put).toHaveBeenCalledWith(
      `resumes/${key}`,
      content,
      expect.objectContaining({ access: 'private', contentType: 'application/pdf' }),
    );

    expect(await storage.readResume(key)).toEqual(content);
    expect(blob.get).toHaveBeenCalledWith(`resumes/${key}`, { access: 'private' });

    await storage.deleteResume(key);
    expect(blob.del).toHaveBeenCalledWith(`resumes/${key}`);
  });

  it('returns a not-found error when the private object is absent', async () => {
    blob.get.mockResolvedValue(null);
    const storage = createResumeStorage('vercel_blob', './unused');

    await expect(
      storage.readResume('00000000-0000-4000-8000-000000000001.pdf'),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
