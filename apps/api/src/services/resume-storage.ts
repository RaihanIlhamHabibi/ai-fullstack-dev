import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NotFoundError } from '../lib/errors.js';

const RESUME_KEY_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.pdf$/i;

function storedPath(storageDirectory: string, key: string): string {
  if (!RESUME_KEY_PATTERN.test(key)) throw new NotFoundError('Berkas CV tidak ditemukan');
  return path.join(storageDirectory, key);
}

export async function saveResume(
  storageDirectory: string,
  candidateId: string,
  data: ArrayBuffer | Uint8Array,
): Promise<string> {
  const key = `${candidateId}.pdf`;
  const filePath = storedPath(storageDirectory, key);
  await mkdir(storageDirectory, { recursive: true });
  const contents = data instanceof ArrayBuffer ? new Uint8Array(data) : data;
  await writeFile(filePath, contents, { flag: 'wx', mode: 0o600 });
  return key;
}

export async function readResume(storageDirectory: string, key: string): Promise<Buffer> {
  const filePath = storedPath(storageDirectory, key);
  try {
    return await readFile(filePath);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      throw new NotFoundError('Berkas CV asli tidak ditemukan');
    }
    throw error;
  }
}

export async function deleteResume(storageDirectory: string, key: string): Promise<void> {
  const filePath = storedPath(storageDirectory, key);
  try {
    await unlink(filePath);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return;
    throw error;
  }
}

export function resumeContentDisposition(fileName: string): string {
  const safeName = fileName.replace(/[\\/\r\n"]/g, '_').slice(0, 180) || 'cv.pdf';
  const asciiName = safeName.replace(/[^\x20-\x7e]/g, '_');
  const encodedName = encodeURIComponent(safeName).replace(/[!'()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${asciiName}"; filename*=UTF-8''${encodedName}`;
}
