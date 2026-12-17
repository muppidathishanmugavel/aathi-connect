import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { detectLanguageFromText } from '../data/indianLanguages';
import type { LanguageCode, Opportunity, SourceDocument } from '../types/studio';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export function validateUploadFile(file: File): string | null {
  if (file.size <= 0) {
    return `"${file.name}" is empty.`;
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `"${file.name}" exceeds the 15 MB file size limit.`;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const allowedByExt = ['pdf', 'txt', 'md', 'csv', 'png', 'jpg', 'jpeg', 'webp'].includes(ext);
  if (!ALLOWED_MIME_TYPES.has(file.type) && !allowedByExt) {
    return `"${file.name}" has an unsupported format. Allowed: PDF, TXT, MD, CSV, PNG, JPG, WEBP.`;
  }
  return null;
}

async function extractPdfText(file: File): Promise<{ text: string; status: SourceDocument['extractionStatus'] }> {
  try {
    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
    const pdf = await loadingTask.promise;
    const maxPages = Math.min(pdf.numPages, 25);
    const pages: string[] = [];

    for (let pageNo = 1; pageNo <= maxPages; pageNo++) {
      const page = await pdf.getPage(pageNo);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (pageText) {
        pages.push(pageText);
      }
    }

    const joined = pages.join('\n\n').trim();
    if (!joined) {
      return { text: '', status: 'partial' };
    }
    return {
      text: joined,
      status: pdf.numPages > maxPages ? 'partial' : 'extracted',
    };
  } catch {
    return { text: '', status: 'failed' };
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export async function processUploadedDocument(file: File): Promise<SourceDocument> {
  const error = validateUploadFile(file);
  if (error) {
    throw new Error(error);
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const isPdf = file.type === 'application/pdf' || ext === 'pdf';
  const isImage = file.type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(ext);
  const isText = file.type.startsWith('text/') || ['txt', 'md', 'csv'].includes(ext);

  let extractedText = '';
  let extractionStatus: SourceDocument['extractionStatus'] = 'none';
  let previewDataUrl: string | undefined;

  if (isPdf) {
    const res = await extractPdfText(file);
    extractedText = res.text;
    extractionStatus = res.status;
  } else if (isText) {
    try {
      extractedText = (await file.text()).trim();
      extractionStatus = extractedText ? 'extracted' : 'partial';
    } catch {
      extractionStatus = 'failed';
    }
  } else if (isImage) {
    previewDataUrl = await readFileAsDataUrl(file);
    extractionStatus = 'none';
  }

  return {
    id: crypto.randomUUID(),
    fileName: file.name,
    fileType: file.type || ext,
    fileSizeBytes: file.size,
    extractedText,
    extractionStatus,
    previewDataUrl,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Extracts explicit factual hints (URLs, emails, Indian phone numbers) from pasted/uploaded text
 * without inventing or guessing missing fields.
 */
export function extractFactualHintsFromText(rawText: string): {
  urls: string[];
  emails: string[];
  phones: string[];
  detectedLanguage: LanguageCode;
} {
  const urlMatches = rawText.match(/https?:\/\/[^\s)>"']+/gi) ?? [];
  const emailMatches = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [];
  const phoneMatches = rawText.match(/(?:\+91[\s-]?)?[6-9]\d{9}\b/g) ?? [];

  return {
    urls: Array.from(new Set(urlMatches)),
    emails: Array.from(new Set(emailMatches)),
    phones: Array.from(new Set(phoneMatches)),
    detectedLanguage: detectLanguageFromText(rawText),
  };
}

export function detectMissingOpportunityFields(opp: Partial<Opportunity>): string[] {
  const missing: string[] = [];
  if (!opp.title?.trim()) missing.push('Opportunity title');
  if (!opp.organisationName?.trim()) missing.push('Organisation name');
  if (!opp.description?.trim()) missing.push('Description / details');
  if (!opp.applicationDeadline?.trim() && !opp.importantDates?.trim()) {
    missing.push('Application deadline / important dates');
  }
  if (!opp.applicationUrl?.trim() && !opp.sourceUrl?.trim()) {
    missing.push('Application URL or official source URL');
  }
  if (!opp.eligibility?.trim() && !opp.qualification?.trim()) {
    missing.push('Eligibility / qualification');
  }
  if (!opp.fees?.trim()) {
    missing.push('Fees (specify "Free" if no fee)');
  }
  if (!opp.locationDetails?.trim() && opp.locationScope !== 'all_india') {
    missing.push('Location details (state / district / city)');
  }
  return missing;
}
