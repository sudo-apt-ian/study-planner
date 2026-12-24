import mammoth from 'mammoth';
import JSZip from 'jszip';
import { AppError } from '../middleware/errorHandler.js';

export type DocumentKind = 'pdf' | 'docx' | 'pptx';

export type DocumentDetection =
  | { kind: DocumentKind }
  | { kind: 'unsupported'; message: string };

export interface ExtractedDocument {
  text: string;
  kind: DocumentKind;
  pages?: number;
}

const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const PPTX_MIME =
  'application/vnd.openxmlformats-officedocument.presentationml.presentation';

export function detectDocument(
  filename: string,
  mimetype: string,
): DocumentDetection {
  const extension = filename.split('.').pop()?.toLowerCase() ?? '';

  if (extension === 'pdf' || mimetype === 'application/pdf') {
    return { kind: 'pdf' };
  }
  if (extension === 'docx' || mimetype === DOCX_MIME) {
    return { kind: 'docx' };
  }
  if (extension === 'pptx' || mimetype === PPTX_MIME) {
    return { kind: 'pptx' };
  }
  if (extension === 'doc') {
    return {
      kind: 'unsupported',
      message:
        'Legacy .doc files are not supported. Open the file in Word/LibreOffice and save a copy as .docx first.',
    };
  }
  if (extension === 'ppt') {
    return {
      kind: 'unsupported',
      message:
        'Legacy .ppt files are not supported. Open the file in PowerPoint/LibreOffice and save a copy as .pptx first.',
    };
  }

  return {
    kind: 'unsupported',
    message: 'Unsupported file type. Upload a PDF, .docx, or .pptx file.',
  };
}

function normalizeText(text: string): string {
  return text
    .replace(/\u0000/g, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{4,}/g, '\n\n')
    .trim();
}

async function extractPdf(buffer: Buffer): Promise<{ text: string; pages: number }> {
  // unpdf is the serverless-safe PDF.js wrapper; load it lazily so non-PDF
  // routes never import the PDF engine.
  const { extractText } = await import('unpdf');
  const result = await extractText(new Uint8Array(buffer));
  return { text: result.text.join('\n'), pages: result.totalPages };
}

async function extractDocx(buffer: Buffer): Promise<string> {
  const result = await mammoth.extractRawText({ buffer });
  return result.value;
}

async function extractPptx(buffer: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const aNumber = Number(a.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
      const bNumber = Number(b.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
      return aNumber - bNumber;
    });

  const sections: string[] = [];
  for (const name of slideFiles) {
    const file = zip.file(name);
    if (!file) continue;
    const xml = await file.async('string');
    const paragraphs = [...xml.matchAll(/<a:p>[\s\S]*?<\/a:p>/g)]
      .map((match) =>
        [...match[0]!.matchAll(/<a:t>([^<]*)<\/a:t>/g)]
          .map((part) => part[1] ?? '')
          .join(' ')
          .trim(),
      )
      .filter(Boolean);
    if (paragraphs.length > 0) {
      sections.push(paragraphs.join('\n'));
    }
  }

  return sections.join('\n\n');
}

export async function extractDocumentText(
  buffer: Buffer,
  filename: string,
  mimetype = '',
): Promise<ExtractedDocument> {
  const detection = detectDocument(filename, mimetype);
  if (detection.kind === 'unsupported') {
    throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', detection.message);
  }

  let text: string;
  let pages: number | undefined;

  try {
    if (detection.kind === 'pdf') {
      const extracted = await extractPdf(buffer);
      text = extracted.text;
      pages = extracted.pages;
    } else if (detection.kind === 'docx') {
      text = await extractDocx(buffer);
    } else {
      text = await extractPptx(buffer);
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Document extraction failed', {
      filename,
      kind: detection.kind,
      error,
    });
    throw new AppError(
      422,
      'UNREADABLE_DOCUMENT',
      'This file could not be read. It may be corrupted, encrypted, or an unsupported format.',
    );
  }

  text = normalizeText(text);
  if (text.length < 100) {
    throw new AppError(
      422,
      'NO_EXTRACTABLE_TEXT',
      'No readable text was found in this file. It may be a scanned image or an unsupported layout.',
    );
  }

  return { text, kind: detection.kind, pages };
}