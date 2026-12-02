import { AppError } from '../lib/errors.js';

const PDF_MAGIC = '%PDF-';
/** Some scanned PDFs still contain a text layer, but often only a few stray glyphs. */
const MIN_TEXT_CHARS = 40;

function toBytes(data: ArrayBuffer | Uint8Array): Uint8Array {
  return data instanceof Uint8Array ? data : new Uint8Array(data);
}

/** Check the `%PDF-` magic bytes — MIME types from browsers cannot be trusted. */
export function isPdfFile(data: ArrayBuffer | Uint8Array): boolean {
  const bytes = toBytes(data);
  if (bytes.length < 5) return false;
  return new TextDecoder('latin1').decode(bytes.subarray(0, 5)) === PDF_MAGIC;
}

/** Collapse whitespace so that downstream prompts/quotes stay clean. */
export function normalizeResumeText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Extract the text layer from a PDF buffer.
 * Throws a 422 AppError when the file is broken or is a scan without a text layer.
 */
export async function extractPdfText(data: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = toBytes(data);
  if (!isPdfFile(bytes)) {
    throw new AppError('File yang diunggah bukan PDF yang valid', {
      status: 415,
      code: 'unsupported_file',
    });
  }

  let raw: string;
  try {
    // Imported lazily so the (heavy) pdf.js bundle is only loaded when needed.
    const { extractText } = await import('unpdf');
    const result = await extractText(bytes, { mergePages: true });
    raw = Array.isArray(result.text) ? result.text.join('\n\n') : result.text;
  } catch (error) {
    throw new AppError(
      'PDF rusak atau tidak dapat dibaca. Coba unggah ulang file PDF lain.',
      { status: 422, code: 'pdf_unreadable', details: error instanceof Error ? error.message : error },
    );
  }

  const text = normalizeResumeText(raw);
  if (text.replace(/\s/g, '').length < MIN_TEXT_CHARS) {
    throw new AppError(
      'Teks pada CV tidak dapat diekstrak (kemungkinan hasil scan/gambar). Mohon unggah PDF berbasis teks.',
      { status: 422, code: 'pdf_no_text' },
    );
  }

  return text;
}
