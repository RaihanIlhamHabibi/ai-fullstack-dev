import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { del, get, put } from '@vercel/blob';
import { NotFoundError } from '../lib/errors.js';

const RESUME_KEY_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.pdf$/i;

export interface ResumeStorage {
  saveResume(candidateId: string, data: ArrayBuffer | Uint8Array): Promise<string>;
  readResume(key: string): Promise<Buffer>;
  deleteResume(key: string): Promise<void>;
}

export type ResumeStorageProvider = 'local' | 'vercel_blob';

function storedPath(storageDirectory: string, key: string): string {
  if (!RESUME_KEY_PATTERN.test(key)) throw new NotFoundError('Berkas CV tidak ditemukan');
  return path.join(storageDirectory, key);
}

export function createResumeStorage(
  provider: ResumeStorageProvider,
  storageDirectory: string,
): ResumeStorage {
  if (provider === 'vercel_blob') {
    return {
      async saveResume(candidateId, data) {
        const key = `${candidateId}.pdf`;
        if (!RESUME_KEY_PATTERN.test(key)) throw new Error('Invalid candidate ID for resume storage.');
        const contents = Buffer.from(data instanceof ArrayBuffer ? new Uint8Array(data) : data);
        await put(`resumes/${key}`, contents, {
          access: 'private',
          addRandomSuffix: false,
          contentType: 'application/pdf',
        });
        return key;
      },
      async readResume(key) {
        if (!RESUME_KEY_PATTERN.test(key)) throw new NotFoundError('Berkas CV tidak ditemukan');
        const result = await get(`resumes/${key}`, { access: 'private' });
        if (!result || result.statusCode !== 200) {
          throw new NotFoundError('Berkas CV asli tidak ditemukan');
        }
        return Buffer.from(await new Response(result.stream).arrayBuffer());
      },
      async deleteResume(key) {
        if (!RESUME_KEY_PATTERN.test(key)) throw new NotFoundError('Berkas CV tidak ditemukan');
        await del(`resumes/${key}`);
      },
    };
  }

  return {
    async saveResume(candidateId, data) {
      const key = `${candidateId}.pdf`;
      const filePath = storedPath(storageDirectory, key);
      await mkdir(storageDirectory, { recursive: true });
      const contents = data instanceof ArrayBuffer ? new Uint8Array(data) : data;
      await writeFile(filePath, contents, { flag: 'wx', mode: 0o600 });
      return key;
    },
    async readResume(key) {
      const filePath = storedPath(storageDirectory, key);
      try {
        return await readFile(filePath);
      } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
          throw new NotFoundError('Berkas CV asli tidak ditemukan');
        }
        throw error;
      }
    },
    async deleteResume(key) {
      const filePath = storedPath(storageDirectory, key);
      try {
        await unlink(filePath);
      } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return;
        throw error;
      }
    },
  };
}

export function resumeContentDisposition(
  fileName: string,
  disposition: 'attachment' | 'inline' = 'attachment',
): string {
  const safeName = fileName.replace(/[\\/\r\n"]/g, '_').slice(0, 180) || 'cv.pdf';
  const asciiName = safeName.replace(/[^\x20-\x7e]/g, '_');
  const encodedName = encodeURIComponent(safeName).replace(/[!'()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodedName}`;
}
