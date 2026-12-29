import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { detectLanguageFromText } from '../data/indianLanguages';
import { INDIAN_STATES } from '../data/indianStates';
import type {
  LanguageCode,
  Opportunity,
  OpportunityCategory,
  SourceDocument,
} from '../types/studio';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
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
  const allowedByExt = ['pdf', 'docx', 'txt', 'md', 'csv', 'png', 'jpg', 'jpeg', 'webp'].includes(ext);
  if (!ALLOWED_MIME_TYPES.has(file.type) && !allowedByExt) {
    return `"${file.name}" has an unsupported format. Allowed: PDF, DOCX, TXT, MD, CSV, PNG, JPG, WEBP.`;
  }
  return null;
}

async function extractDocxText(file: File): Promise<{ text: string; status: SourceDocument['extractionStatus'] }> {
  try {
    const buffer = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buffer);
    const docFile = zip.file('word/document.xml');
    if (!docFile) {
      return { text: '', status: 'failed' };
    }
    const xml = await docFile.async('string');
    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, 'application/xml');
    const paragraphs = Array.from(doc.getElementsByTagName('w:p'));
    const lines = paragraphs
      .map((p) =>
        Array.from(p.getElementsByTagName('w:t'))
          .map((t) => t.textContent ?? '')
          .join(''),
      )
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    const text = lines.join('\n').trim();
    return { text, status: text ? 'extracted' : 'partial' };
  } catch {
    return { text: '', status: 'failed' };
  }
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
  const isDocx =
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    ext === 'docx';
  const isImage = file.type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(ext);
  const isText = file.type.startsWith('text/') || ['txt', 'md', 'csv'].includes(ext);

  let extractedText = '';
  let extractionStatus: SourceDocument['extractionStatus'] = 'none';
  let previewDataUrl: string | undefined;

  if (isPdf) {
    const res = await extractPdfText(file);
    extractedText = res.text;
    extractionStatus = res.status;
  } else if (isDocx) {
    const res = await extractDocxText(file);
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

export interface ParsedRawOpportunity {
  title: string;
  organisationName: string;
  category: OpportunityCategory;
  description: string;
  sourceUrl: string;
  applicationUrl: string;
  eligibility: string;
  qualification: string;
  ageLimit: string;
  fees: string;
  importantDates: string;
  applicationDeadline: string;
  benefits: string;
  requiredDocuments: string;
  contactPerson: string;
  contactMobile: string;
  contactEmail: string;
  locationScope: Opportunity['locationScope'];
  selectedStateCode: string;
  locationDetails: string;
  sourceLanguage: LanguageCode;
  tags: string[];
}

function stripMessageDecorators(line: string): string {
  return line
    .replace(/^[\s*\-_•·▪◦👉🔗📌📢🔴🟢✅🎓📍📅💰💳🏛⚡🌟🔥▶]+/gu, '')
    .replace(/\*+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyOpportunityCategory(text: string): OpportunityCategory {
  const lower = text.toLowerCase();
  if (/\b(internship|apprentice|apprenticeship|trainee)\b/.test(lower)) {
    return 'internship_apprenticeship';
  }
  if (/\b(scholarship|fellowship|financial aid|merit award|freeship)\b/.test(lower)) {
    return 'scholarship_education';
  }
  if (/\b(recruitment|vacancy|vacancies|walk-in|hiring|job opening|notification.*post|tnpsc|upsc|ssc|rrb)\b/.test(lower)) {
    return 'job_recruitment';
  }
  if (/\b(free course|certification course|mooc|nptel|swayam|online course|bootcamp|workshop)\b/.test(lower)) {
    return 'free_course_training';
  }
  if (/\b(skill development|skill training|vocational|naan mudhalvan|pmkvy|nsdc|upskill)\b/.test(lower)) {
    return 'skill_development';
  }
  if (/\b(scheme|yojana|welfare|subsidy|pension|ration|government announcement|govt scheme)\b/.test(lower)) {
    return 'government_scheme';
  }
  if (/\b(volunteer|camp|nss|ncc|youth programme|hackathon|conclave|summit|leadership)\b/.test(lower)) {
    return 'youth_programme_event';
  }
  if (/\b(career guidance|resume|interview prep|employability|counselling)\b/.test(lower)) {
    return 'career_guidance';
  }
  return 'public_awareness';
}

function tryParseDeadlineIso(text: string): string {
  const isoMatch = text.match(/\b(202[5-9]|203\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) return isoMatch[0];

  const dmyMatch = text.match(/\b(0?[1-9]|[12]\d|3[01])[/-](0?[1-9]|1[0-2])[/-](202[5-9]|203\d)\b/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  const monthMap: Record<string, string> = {
    jan: '01', january: '01', feb: '02', february: '02', mar: '03', march: '03',
    apr: '04', april: '04', may: '05', jun: '06', june: '06',
    jul: '07', july: '07', aug: '08', august: '08', sep: '09', sept: '09', september: '09',
    oct: '10', october: '10', nov: '11', november: '11', dec: '12', december: '12',
  };
  const namedMatch = text.match(
    /\b(\d{1,2})\s+(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december),?\s+(202[5-9]|203\d)\b/i,
  );
  if (namedMatch) {
    const [, d, mon, y] = namedMatch;
    return `${y}-${monthMap[mon.toLowerCase()] ?? '01'}-${d.padStart(2, '0')}`;
  }
  return '';
}

function detectLocationFromRaw(text: string): {
  locationScope: Opportunity['locationScope'];
  selectedStateCode: string;
  locationDetails: string;
} {
  const lower = text.toLowerCase();
  if (/\b(all india|pan india|across india|nationwide|any state)\b/.test(lower)) {
    return { locationScope: 'all_india', selectedStateCode: 'ALL', locationDetails: 'All India' };
  }

  for (const st of INDIAN_STATES) {
    if (st.code === 'ALL') continue;
    const shortName = st.nameEn.replace(/\s*\([^)]*\)/g, '').toLowerCase();
    if (shortName && new RegExp(`\\b${shortName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(lower)) {
      const matchedDistricts = st.sampleDistricts.filter((d) => {
        const cleanDist = d.replace(/\s*\([^)]*\)/g, '').toLowerCase();
        return cleanDist.length > 2 && lower.includes(cleanDist);
      });
      return {
        locationScope: matchedDistricts.length > 0 ? 'district' : 'state',
        selectedStateCode: st.code,
        locationDetails:
          matchedDistricts.length > 0 ? matchedDistricts.join(', ') : st.nameEn.replace(/\s*\([^)]*\)/g, ''),
      };
    }
    for (const dist of st.sampleDistricts) {
      const cleanDist = dist.replace(/\s*\([^)]*\)/g, '');
      if (cleanDist.length > 3 && new RegExp(`\\b${cleanDist.toLowerCase()}\\b`).test(lower)) {
        return {
          locationScope: 'district',
          selectedStateCode: st.code,
          locationDetails: cleanDist,
        };
      }
    }
  }

  return { locationScope: 'state', selectedStateCode: 'IN-TN', locationDetails: '' };
}

/**
 * Deterministically parses a raw pasted WhatsApp message / circular into structured opportunity
 * fields and relevant tags without inventing facts.
 */
export function parseRawOpportunityText(rawText: string): ParsedRawOpportunity {
  const hints = extractFactualHintsFromText(rawText);
  const rawLines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const labelMap: Record<string, string> = {};
  const bodyLines: string[] = [];

  for (const rawLine of rawLines) {
    const cleaned = stripMessageDecorators(rawLine);
    if (!cleaned) continue;
    const match = cleaned.match(/^([A-Za-z][A-Za-z\s/&()-]{1,32})\s*[:\-–]\s*(.+)$/);
    if (match) {
      const key = match[1].trim().toLowerCase();
      const val = match[2].trim();
      if (val && !key.startsWith('http')) {
        labelMap[key] = labelMap[key] ? `${labelMap[key]}; ${val}` : val;
      }
    }
    if (!/^#\S+(\s+#\S+)*$/.test(cleaned)) {
      bodyLines.push(cleaned);
    }
  }

  const pickLabel = (...keys: string[]): string => {
    for (const k of keys) {
      for (const [lk, lv] of Object.entries(labelMap)) {
        if (lk === k || lk.includes(k)) return lv;
      }
    }
    return '';
  };

  const firstContentLine =
    bodyLines.find((l) => !/^https?:\/\//i.test(l) && l.length >= 6) ?? '';

  const title = (
    pickLabel('title', 'opportunity', 'role', 'position', 'post', 'scheme', 'programme', 'program') ||
    firstContentLine
  ).slice(0, 140);

  const orgKeywordLine =
    bodyLines.find((l) =>
      /\b(university|college|hospital|institute|corporation|ministry|department|commission|board|academy|foundation|council|mission|tnpsc|upsc|aicte|nsdc|iit|nit|aiims)\b/i.test(
        l,
      ),
    ) ?? '';

  const orgFromHost = (() => {
    const url = hints.urls[0];
    if (!url) return '';
    try {
      const host = new URL(url).hostname.replace(/^www\./, '');
      return host.split('.')[0].toUpperCase();
    } catch {
      return '';
    }
  })();

  const organisationName = (
    pickLabel('organisation', 'organization', 'org', 'company', 'department', 'ministry', 'hospital', 'institute', 'university', 'conducted by', 'hosted by', 'by') ||
    (orgKeywordLine && orgKeywordLine !== title ? orgKeywordLine : '') ||
    orgFromHost
  ).slice(0, 120);

  const applyLine = pickLabel('apply', 'registration', 'register', 'application link', 'form');
  const applyUrlInLine = applyLine.match(/https?:\/\/[^\s)>"']+/i)?.[0] ?? '';
  const applicationUrl = applyUrlInLine || hints.urls[0] || '';
  const sourceUrl = hints.urls.find((u) => u !== applicationUrl) || hints.urls[0] || '';

  const eligibility = pickLabel('eligibility', 'who can apply', 'open to', 'for whom');
  const qualification = pickLabel('qualification', 'education', 'degree', 'stream');
  const ageLimit =
    pickLabel('age limit', 'age') ||
    (rawText.match(/\bage\s*(?:limit)?\s*[:-]?\s*(\d{2}\s*(?:to|-|–)\s*\d{2}\s*(?:years|yrs)?)/i)?.[1] ?? '');

  let fees = pickLabel('fee', 'fees', 'application fee', 'cost');
  if (!fees && /\b(free of cost|no fee|zero fee|free training|free course|no application fee|free entry)\b/i.test(rawText)) {
    fees = 'Free';
  }

  const deadlineLine = pickLabel('deadline', 'last date', 'closing date', 'apply before', 'apply by', 'due date');
  const importantDates =
    pickLabel('important dates', 'dates', 'schedule', 'duration', 'date') || deadlineLine;
  const applicationDeadline = tryParseDeadlineIso(`${deadlineLine} ${rawText}`);

  const benefits = pickLabel('benefit', 'benefits', 'stipend', 'salary', 'remuneration', 'reward', 'certificate');
  const requiredDocuments = pickLabel('documents', 'required documents', 'docs');
  const contactPerson = pickLabel('contact person', 'coordinator', 'helpline');

  const explicitLoc = pickLabel('location', 'venue', 'place', 'city', 'district', 'state');
  const detectedLoc = detectLocationFromRaw(`${explicitLoc} ${rawText}`);
  const locationDetails = explicitLoc || detectedLoc.locationDetails;

  const explicitHashtags = Array.from(rawText.matchAll(/#([A-Za-z0-9_]{2,35})/g)).map((m) => m[1]);
  const category = classifyOpportunityCategory(rawText);
  const autoTagPool = [
    ...explicitHashtags,
    category === 'internship_apprenticeship'
      ? 'InternshipIndia'
      : category === 'scholarship_education'
        ? 'ScholarshipIndia'
        : category === 'job_recruitment'
          ? 'GovtJobsIndia'
          : category === 'free_course_training'
            ? 'FreeCourses'
            : category === 'skill_development'
              ? 'SkillDevelopment'
              : category === 'government_scheme'
                ? 'GovernmentSchemes'
                : category === 'youth_programme_event'
                  ? 'YouthOpportunities'
                  : 'CareerGuidance',
    fees.toLowerCase() === 'free' ? 'FreeOpportunity' : '',
    locationDetails ? locationDetails.split(',')[0].replace(/\s+/g, '') : '',
  ].filter(Boolean);

  return {
    title,
    organisationName,
    category,
    description: bodyLines.join('\n').slice(0, 2500),
    sourceUrl,
    applicationUrl,
    eligibility,
    qualification,
    ageLimit,
    fees,
    importantDates,
    applicationDeadline,
    benefits,
    requiredDocuments,
    contactPerson,
    contactMobile: hints.phones[0] ?? '',
    contactEmail: hints.emails[0] ?? '',
    locationScope: detectedLoc.locationScope,
    selectedStateCode: detectedLoc.selectedStateCode,
    locationDetails,
    sourceLanguage: hints.detectedLanguage,
    tags: Array.from(new Set(autoTagPool)).slice(0, 8),
  };
}
