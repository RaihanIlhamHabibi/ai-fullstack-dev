import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extractPdfText, isPdfFile, normalizeResumeText } from '../src/services/pdf.js';
import { cvPath } from './helpers.js';

/** Minimal valid PDF with a single empty page (no text layer), like a scan. */
function emptyPdf(): Buffer {
  const body = [
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >> endobj',
    '4 0 obj << /Length 0 >> stream\n\nendstream endobj',
    'trailer << /Size 5 /Root 1 0 R >>',
    '%%EOF',
  ].join('\n');
  return Buffer.from(body, 'latin1');
}

describe('isPdfFile', () => {
  it('accepts a real PDF by its magic bytes', () => {
    expect(isPdfFile(fs.readFileSync(cvPath('fe-01-raka-pratama.pdf')))).toBe(true);
  });

  it('rejects non-PDF content', () => {
    expect(isPdfFile(new TextEncoder().encode('halo dunia'))).toBe(false);
  });

  it('rejects empty or truncated buffers', () => {
    expect(isPdfFile(new Uint8Array([]))).toBe(false);
    expect(isPdfFile(new Uint8Array([0x25, 0x50]))).toBe(false);
  });
});

describe('normalizeResumeText', () => {
  it('collapses whitespace and normalises line endings', () => {
    expect(normalizeResumeText('a\t b\r\n\r\n\r\nc  \u00a0d')).toBe('a b\n\nc d');
  });
});

describe('extractPdfText', () => {
  it('extracts text from a text-based PDF', async () => {
    const text = await extractPdfText(fs.readFileSync(cvPath('fe-01-raka-pratama.pdf')));
    expect(text.length).toBeGreaterThan(40);
  });

  it('rejects a non-PDF buffer with 415', async () => {
    await expect(extractPdfText(new TextEncoder().encode('ini bukan pdf'))).rejects.toMatchObject({
      status: 415,
    });
  });

  it('rejects a PDF without a usable text layer with 422', async () => {
    await expect(extractPdfText(emptyPdf())).rejects.toMatchObject({ status: 422 });
  });
});
