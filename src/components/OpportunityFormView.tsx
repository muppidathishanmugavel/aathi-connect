import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  FileUp,
  Info,
  Link as LinkIcon,
  Search,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { ALL_LANGUAGES, CORE_LANGUAGE_CODES, CORE_LANGUAGES } from '../data/indianLanguages';
import { INDIAN_STATES, getLocationRecommendation } from '../data/indianStates';
import { CATEGORY_LABELS, WRITING_STYLE_LABELS } from '../data/uiStrings';
import { automationService } from '../lib/automationService';
import { cleanMarkdownInline, parseRawOpportunityWithAi } from '../lib/contentGenerator';
import {
  detectMissingOpportunityFields,
  parseRawOpportunityText,
  processUploadedDocument,
} from '../lib/documentExtractor';
import type {
  LanguageCode,
  Opportunity,
  OpportunityCategory,
  SourceDocument,
  UILanguage,
  WritingStyle,
} from '../types/studio';

interface OpportunityFormViewProps {
  uiLang: UILanguage;
  initialOpportunity?: Opportunity;
  isOnline: boolean;
  canUseEdgeAi: boolean;
  onSaveDraft: (opp: Opportunity) => Promise<void>;
  onGenerateContent: (opp: Opportunity, useEdgeAi: boolean) => Promise<void>;
}

function createEmptyOpportunity(): Opportunity {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title: '',
    category: 'government_scheme',
    organisationName: '',
    sourceUrl: '',
    applicationUrl: '',
    description: '',
    eligibility: '',
    ageLimit: '',
    qualification: '',
    locationScope: 'state',
    selectedStateCode: 'IN-TN',
    selectedStateCodes: ['IN-TN'],
    selectedDistricts: [],
    locationDetails: '',
    importantDates: '',
    applicationDeadline: '',
    contactPerson: '',
    contactMobile: '',
    contactEmail: '',
    fees: '',
    benefits: '',
    requiredDocuments: '',
    additionalNotes: '',
    sourceLanguage: 'en',
    writingStyle: 'professional',
    targetLanguages: ['en', 'ta'],
    documents: [],
    missingFields: [],
    verifiedFactsConfirmed: false,
    workflowStatus: 'draft',
    createdAt: now,
    updatedAt: now,
  };
}

export const OpportunityFormView: React.FC<OpportunityFormViewProps> = ({
  uiLang,
  initialOpportunity,
  isOnline,
  canUseEdgeAi,
  onSaveDraft,
  onGenerateContent,
}) => {
  const [form, setForm] = useState<Opportunity>(initialOpportunity ?? createEmptyOpportunity());
  const [rawPasteText, setRawPasteText] = useState('');
  const [referenceUrlInput, setReferenceUrlInput] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [parsingRaw, setParsingRaw] = useState(false);
  const [tagDraft, setTagDraft] = useState('');
  const [langSearch, setLangSearch] = useState('');
  const [showAllLanguages, setShowAllLanguages] = useState(false);
  const [useEdgeAi, setUseEdgeAi] = useState(canUseEdgeAi && isOnline);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hintNotice, setHintNotice] = useState<string | null>(null);

  const missingFields = useMemo(() => detectMissingOpportunityFields(form), [form]);
  const hasStartedContent = Boolean(
    form.title.trim() ||
      form.organisationName.trim() ||
      form.description.trim() ||
      form.applicationUrl.trim() ||
      form.sourceUrl.trim(),
  );
  const locationAdvice = useMemo(
    () => getLocationRecommendation(form.selectedStateCode),
    [form.selectedStateCode],
  );
  const currentState = useMemo(
    () => INDIAN_STATES.find((s) => s.code === form.selectedStateCode),
    [form.selectedStateCode],
  );

  const filteredLanguages = useMemo(() => {
    const q = langSearch.trim().toLowerCase();
    if (!q) return showAllLanguages ? ALL_LANGUAGES : CORE_LANGUAGES;
    return ALL_LANGUAGES.filter(
      (l) =>
        l.nameEn.toLowerCase().includes(q) ||
        l.nameNative.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q),
    );
  }, [langSearch, showAllLanguages]);

  function updateField<K extends keyof Opportunity>(key: K, value: Opportunity[K]) {
    setForm((prev) => ({
      ...prev,
      [key]: value,
      updatedAt: new Date().toISOString(),
    }));
  }

  function toggleTargetLang(code: LanguageCode) {
    setForm((prev) => {
      const exists = prev.targetLanguages.includes(code);
      const next = exists
        ? prev.targetLanguages.filter((l) => l !== code)
        : [...prev.targetLanguages, code];
      return {
        ...prev,
        targetLanguages: next.length > 0 ? next : [code],
      };
    });
  }

  async function handleFetchFromUrl(urlToRead?: string) {
    const targetUrl = (urlToRead ?? referenceUrlInput).trim();
    if (!targetUrl) {
      setError('Paste an official http:// or https:// website URL first.');
      return;
    }
    setError(null);
    setHintNotice(null);
    setFetchingUrl(true);
    try {
      const res = await automationService.extractFromSuppliedUrl(targetUrl);
      const data = res.data ?? {};
      const validCats = new Set(Object.keys(CATEGORY_LABELS));
      const cat =
        typeof data.category === 'string' && validCats.has(data.category)
          ? (data.category as OpportunityCategory)
          : form.category;
      const validScopes = new Set(['all_india', 'state', 'district', 'city', 'local_area']);
      const pickedScope =
        typeof data.locationScope === 'string' && validScopes.has(data.locationScope)
          ? (data.locationScope as Opportunity['locationScope'])
          : form.locationScope;
      const pickedState =
        typeof data.selectedStateCode === 'string' &&
        INDIAN_STATES.some((s) => s.code === data.selectedStateCode)
          ? data.selectedStateCode
          : form.selectedStateCode;
      const tags = Array.isArray(data.tags)
        ? data.tags.map((t) => String(t).replace(/^#/, '').trim()).filter(Boolean)
        : [];

      if (res.rawExtractedText) {
        setRawPasteText(res.rawExtractedText.slice(0, 4000));
      }

      setForm((prev) => ({
        ...prev,
        title: String(data.title ?? '').trim() || prev.title,
        organisationName: String(data.organisationName ?? '').trim() || prev.organisationName,
        category: cat,
        description: String(data.description ?? '').trim() || prev.description,
        sourceUrl: String(data.sourceUrl ?? '').trim() || targetUrl,
        applicationUrl: String(data.applicationUrl ?? '').trim() || prev.applicationUrl || targetUrl,
        eligibility: String(data.eligibility ?? '').trim() || prev.eligibility,
        qualification: String(data.qualification ?? '').trim() || prev.qualification,
        ageLimit: String(data.ageLimit ?? '').trim() || prev.ageLimit,
        fees: String(data.fees ?? '').trim() || prev.fees,
        importantDates: String(data.importantDates ?? '').trim() || prev.importantDates,
        applicationDeadline: String(data.applicationDeadline ?? '').trim() || prev.applicationDeadline,
        benefits: String(data.benefits ?? '').trim() || prev.benefits,
        requiredDocuments: String(data.requiredDocuments ?? '').trim() || prev.requiredDocuments,
        contactPerson: String(data.contactPerson ?? '').trim() || prev.contactPerson,
        contactMobile: String(data.contactMobile ?? '').trim() || prev.contactMobile,
        contactEmail: String(data.contactEmail ?? '').trim() || prev.contactEmail,
        locationScope: pickedScope,
        selectedStateCode: pickedState,
        selectedStateCodes: [pickedState],
        locationDetails: String(data.locationDetails ?? '').trim() || prev.locationDetails,
        manualTrendingKeywords: tags.length
          ? Array.from(new Set([...(prev.manualTrendingKeywords ?? []), ...tags])).slice(0, 10)
          : prev.manualTrendingKeywords,
        updatedAt: new Date().toISOString(),
      }));

      setHintNotice(
        `Fetched details from "${res.fetchedUrl}" via ${res.provider}. Review extracted fields below and click GENERATE CONTENT.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not fetch details from that URL.');
    } finally {
      setFetchingUrl(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setError(null);
    setBusyMessage('Extracting text from uploaded documents…');
    try {
      const processed: SourceDocument[] = [];
      for (const file of Array.from(files)) {
        const doc = await processUploadedDocument(file);
        processed.push(doc);
      }
      setForm((prev) => ({
        ...prev,
        documents: [...prev.documents, ...processed],
        updatedAt: new Date().toISOString(),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File upload failed');
    } finally {
      setBusyMessage(null);
      e.target.value = '';
    }
  }

  async function handleParseRawInput(rawInput: string, sourceLabel?: string) {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      setError('Paste a raw WhatsApp message, circular, or notice first.');
      return;
    }
    setError(null);
    setParsingRaw(true);

    try {
      const local = parseRawOpportunityText(trimmed);
      const aiRes = await parseRawOpportunityWithAi(trimmed, useEdgeAi && canUseEdgeAi && isOnline);
      const ai = aiRes.parsed ?? {};

      const validCategories = new Set(Object.keys(CATEGORY_LABELS));
      const pickedCategory =
        typeof ai.category === 'string' && validCategories.has(ai.category)
          ? (ai.category as OpportunityCategory)
          : local.category;

      const validScopes = new Set(['all_india', 'state', 'district', 'city', 'local_area']);
      const pickedScope =
        typeof ai.locationScope === 'string' && validScopes.has(ai.locationScope)
          ? (ai.locationScope as Opportunity['locationScope'])
          : local.locationScope;

      const pickedState =
        typeof ai.selectedStateCode === 'string' &&
        INDIAN_STATES.some((s) => s.code === ai.selectedStateCode)
          ? ai.selectedStateCode
          : local.selectedStateCode;

      const mergedTags = Array.from(
        new Set([
          ...(Array.isArray(ai.tags) ? ai.tags.map((t) => String(t).replace(/^#/, '').trim()) : []),
          ...local.tags,
        ].filter(Boolean)),
      ).slice(0, 10);

      setForm((prev) => ({
        ...prev,
        title: (ai.title?.trim() || local.title || prev.title),
        organisationName: (ai.organisationName?.trim() || local.organisationName || prev.organisationName),
        category: pickedCategory,
        description: (ai.description?.trim() || local.description || prev.description),
        sourceUrl: (ai.sourceUrl?.trim() || local.sourceUrl || prev.sourceUrl),
        applicationUrl: (ai.applicationUrl?.trim() || local.applicationUrl || prev.applicationUrl),
        eligibility: (ai.eligibility?.trim() || local.eligibility || prev.eligibility),
        qualification: (ai.qualification?.trim() || local.qualification || prev.qualification),
        ageLimit: (ai.ageLimit?.trim() || local.ageLimit || prev.ageLimit),
        fees: (ai.fees?.trim() || local.fees || prev.fees),
        importantDates: (ai.importantDates?.trim() || local.importantDates || prev.importantDates),
        applicationDeadline: (ai.applicationDeadline?.trim() || local.applicationDeadline || prev.applicationDeadline),
        benefits: (ai.benefits?.trim() || local.benefits || prev.benefits),
        requiredDocuments: (ai.requiredDocuments?.trim() || local.requiredDocuments || prev.requiredDocuments),
        contactPerson: (ai.contactPerson?.trim() || local.contactPerson || prev.contactPerson),
        contactMobile: (ai.contactMobile?.trim() || local.contactMobile || prev.contactMobile),
        contactEmail: (ai.contactEmail?.trim() || local.contactEmail || prev.contactEmail),
        locationScope: pickedScope,
        selectedStateCode: pickedState,
        selectedStateCodes: [pickedState],
        locationDetails: (ai.locationDetails?.trim() || local.locationDetails || prev.locationDetails),
        sourceLanguage: local.sourceLanguage,
        manualTrendingKeywords: mergedTags.length > 0 ? mergedTags : prev.manualTrendingKeywords,
        updatedAt: new Date().toISOString(),
      }));

      const modeLabel = aiRes.usedAi ? 'Gemini AI + local parser' : 'Smart local parser';
      const prefix = sourceLabel ? `Extracted from "${sourceLabel}"` : 'Auto-filled from pasted message';
      setHintNotice(
        `${prefix} using ${modeLabel} (${mergedTags.length} tag(s) generated). Review the fields below and click GENERATE CONTENT.`,
      );
    } finally {
      setParsingRaw(false);
    }
  }

  async function applyExtractedHints(doc: SourceDocument) {
    if (!doc.extractedText.trim()) return;
    await handleParseRawInput(doc.extractedText, doc.fileName);
  }

  async function extractImageViaVisionAi(doc: SourceDocument) {
    if (!doc.previewDataUrl) return;
    setError(null);
    setBusyMessage(`Reading text & details from "${doc.fileName}" via Vision AI…`);
    try {
      const res = await automationService.extractImageWithVision(doc.previewDataUrl);
      const data = res.data ?? {};
      const validCats = new Set(Object.keys(CATEGORY_LABELS));
      const cat =
        typeof data.category === 'string' && validCats.has(data.category)
          ? (data.category as OpportunityCategory)
          : form.category;
      const tags = Array.isArray(data.tags) ? data.tags.map((t) => String(t).replace(/^#/, '')) : [];
      setForm((prev) => ({
        ...prev,
        title: String(data.title ?? '').trim() || prev.title,
        organisationName: String(data.organisationName ?? '').trim() || prev.organisationName,
        category: cat,
        description: String(data.description ?? data.extractedText ?? '').trim() || prev.description,
        sourceUrl: String(data.sourceUrl ?? '').trim() || prev.sourceUrl,
        applicationUrl: String(data.applicationUrl ?? '').trim() || prev.applicationUrl,
        eligibility: String(data.eligibility ?? '').trim() || prev.eligibility,
        ageLimit: String(data.ageLimit ?? '').trim() || prev.ageLimit,
        qualification: String(data.qualification ?? '').trim() || prev.qualification,
        fees: String(data.fees ?? '').trim() || prev.fees,
        importantDates: String(data.importantDates ?? '').trim() || prev.importantDates,
        applicationDeadline: String(data.applicationDeadline ?? '').trim() || prev.applicationDeadline,
        benefits: String(data.benefits ?? '').trim() || prev.benefits,
        requiredDocuments: String(data.requiredDocuments ?? '').trim() || prev.requiredDocuments,
        contactPerson: String(data.contactPerson ?? '').trim() || prev.contactPerson,
        contactMobile: String(data.contactMobile ?? '').trim() || prev.contactMobile,
        contactEmail: String(data.contactEmail ?? '').trim() || prev.contactEmail,
        locationDetails: String(data.locationDetails ?? '').trim() || prev.locationDetails,
        manualTrendingKeywords: tags.length ? Array.from(new Set([...(prev.manualTrendingKeywords ?? []), ...tags])) : prev.manualTrendingKeywords,
        updatedAt: new Date().toISOString(),
      }));
      setHintNotice(`Extracted image details from "${doc.fileName}" via ${res.provider}. Verify every field below.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Vision AI extraction failed.');
    } finally {
      setBusyMessage(null);
    }
  }

  function loadTestSample() {
    const now = new Date().toISOString();
    setForm({
      ...createEmptyOpportunity(),
      id: form.id,
      title: 'Free Full-Stack Web & Cloud Skill Training for Graduates',
      category: 'skill_development',
      organisationName: 'Tamil Nadu Skill Development Corporation (Naan Mudhalvan)',
      sourceUrl: 'https://www.tnskill.tn.gov.in/',
      applicationUrl: 'https://www.tnskill.tn.gov.in/',
      description:
        'Free 12-week instructor-led training programme with placement assistance for final-year students and recent graduates across Tamil Nadu districts.',
      eligibility: 'Final-year students or graduates from Arts, Science, or Engineering colleges in Tamil Nadu',
      ageLimit: '18 to 26 years',
      qualification: 'Any Degree / Final Year Student',
      locationScope: 'state',
      selectedStateCode: 'IN-TN',
      locationDetails: 'Chennai, Coimbatore, Madurai, Tirunelveli',
      importantDates: 'Batch starts next month; verification in district centres',
      applicationDeadline: '2027-01-31',
      contactPerson: 'District Skill Helpdesk',
      contactMobile: '9840000000',
      contactEmail: 'helpdesk@example.tn.gov.in',
      fees: 'Free (Zero tuition fee)',
      benefits: 'Free training, industry certificate, and interview readiness support',
      requiredDocuments: 'Aadhaar ID, College Bonafide / Degree Certificate, Passport Photo',
      additionalNotes: 'Sample record for testing — verify official portal dates before any real publishing.',
      sourceLanguage: 'en',
      writingStyle: 'youth_friendly',
      targetLanguages: ['en', 'ta'],
      createdAt: form.createdAt || now,
      updatedAt: now,
    });
    setHintNotice('Loaded sample opportunity data into the form. Verify or edit any field before generating.');
  }

  async function handleSave() {
    setError(null);
    if (!form.title.trim()) {
      setError('Please enter an Opportunity Title before saving.');
      return;
    }
    setBusyMessage('Saving draft…');
    try {
      const toSave: Opportunity = {
        ...form,
        title: cleanMarkdownInline(form.title),
        organisationName: cleanMarkdownInline(form.organisationName),
        selectedStateCodes: form.selectedStateCodes?.length
          ? form.selectedStateCodes
          : [form.selectedStateCode],
        missingFields,
        updatedAt: new Date().toISOString(),
      };
      await onSaveDraft(toSave);
      setHintNotice('Draft saved safely.');
    } finally {
      setBusyMessage(null);
    }
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.title.trim() || !form.organisationName.trim() || !form.description.trim()) {
      setError('Opportunity Title, Organisation Name, and Description are required before generating content.');
      return;
    }
    setBusyMessage('Generating platform content in selected languages…');
    try {
      const prepared: Opportunity = {
        ...form,
        title: cleanMarkdownInline(form.title),
        organisationName: cleanMarkdownInline(form.organisationName),
        selectedStateCodes: form.selectedStateCodes?.length
          ? form.selectedStateCodes
          : [form.selectedStateCode],
        missingFields,
        updatedAt: new Date().toISOString(),
      };
      await onGenerateContent(prepared, useEdgeAi);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Content generation failed');
    } finally {
      setBusyMessage(null);
    }
  }

  return (
    <form onSubmit={handleGenerate} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {uiLang === 'ta' ? 'புதிய வாய்ப்பு தகவல் உள்ளீடு' : 'Manual Opportunity Input'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            No automatic web scraping. Paste verified text, upload official PDFs/images, and generate accurate posts.
          </p>
        </div>
        <button
          type="button"
          onClick={loadTestSample}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 shrink-0 cursor-pointer"
        >
          <Wand2 className="w-3.5 h-3.5" />
          Load Sample Opportunity
        </button>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-xl p-3.5 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {hintNotice && (
        <div className="bg-teal-50 border border-teal-200 text-teal-900 text-xs rounded-xl p-3.5 flex items-start gap-2">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{hintNotice}</span>
        </div>
      )}

      {/* Quick Raw Message & Admin-Supplied URL Auto-Fill */}
      <div className="bg-gradient-to-br from-teal-50 via-white to-sky-50 rounded-2xl border border-teal-200 p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-teal-700" />
              Quick Paste URL or Raw Message (WhatsApp / Website / Google Doc / Circular)
            </h3>
            <p className="text-xs text-slate-600">
              Paste a website link (or public Google Doc) or raw text to auto-fill Title, Organisation, Category, Description, Dates, Links, Location, and Hashtags via AI.
            </p>
          </div>
          <button
            type="button"
            disabled={parsingRaw || !rawPasteText.trim()}
            onClick={() => handleParseRawInput(rawPasteText)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Wand2 className="w-3.5 h-3.5" />
            {parsingRaw ? 'Extracting…' : 'Auto-Fill Form & Tags'}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <LinkIcon className="w-3.5 h-3.5 text-teal-700 absolute left-3 top-2.5" />
            <input
              type="url"
              value={referenceUrlInput}
              onChange={(e) => setReferenceUrlInput(e.target.value)}
              placeholder="Paste official website URL or public Google Doc link (https://...)"
              className="w-full rounded-xl border border-teal-200 bg-white pl-9 pr-3 py-2 text-xs focus:ring-2 focus:ring-teal-600 focus:outline-none"
            />
          </div>
          <button
            type="button"
            disabled={fetchingUrl || !referenceUrlInput.trim() || !isOnline || !canUseEdgeAi}
            onClick={() => void handleFetchFromUrl()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
          >
            <LinkIcon className="w-3.5 h-3.5" />
            {fetchingUrl ? 'Reading Page…' : 'Fetch Details from URL'}
          </button>
        </div>

        <textarea
          rows={4}
          value={rawPasteText}
          onChange={(e) => setRawPasteText(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text');
            if (pasted.trim().length >= 25 && !form.title.trim() && !form.description.trim()) {
              setTimeout(() => {
                void handleParseRawInput(pasted);
              }, 0);
            }
          }}
          placeholder="Paste raw WhatsApp forward, job alert, or official notification here (auto-fills automatically on paste)…"
          className="w-full rounded-xl border border-teal-200 bg-white px-3.5 py-2.5 text-xs leading-relaxed focus:ring-2 focus:ring-teal-600 focus:outline-none"
        />

        {(form.manualTrendingKeywords?.length ?? 0) > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] font-semibold text-slate-600 mr-1">Auto Tags:</span>
            {form.manualTrendingKeywords?.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-900 text-[11px] font-semibold"
              >
                #{tag}
                <button
                  type="button"
                  onClick={() =>
                    updateField(
                      'manualTrendingKeywords',
                      (form.manualTrendingKeywords ?? []).filter((t) => t !== tag),
                    )
                  }
                  className="text-teal-700 hover:text-rose-600 cursor-pointer"
                  title="Remove tag"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2 pt-0.5">
          <input
            type="text"
            value={tagDraft}
            onChange={(e) => setTagDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && tagDraft.trim()) {
                e.preventDefault();
                const cleaned = tagDraft.replace(/^#/, '').replace(/\s+/g, '');
                if (cleaned) {
                  updateField(
                    'manualTrendingKeywords',
                    Array.from(new Set([...(form.manualTrendingKeywords ?? []), cleaned])),
                  );
                }
                setTagDraft('');
              }
            }}
            placeholder="Add extra hashtag keyword (press Enter)…"
            className="flex-1 max-w-xs rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
          />
        </div>
      </div>

      {/* Core Details */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h3 className="font-bold text-slate-900 text-sm">1. Opportunity & Official Source Details</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Opportunity Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => updateField('title', e.target.value)}
              placeholder="e.g., TNPSC Group IV Notification / AICTE Free Internship"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
            <select
              value={form.category}
              onChange={(e) => updateField('category', e.target.value as OpportunityCategory)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:ring-2 focus:ring-teal-600 focus:outline-none"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl[uiLang]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Organisation Name *</label>
            <input
              type="text"
              required
              value={form.organisationName}
              onChange={(e) => updateField('organisationName', e.target.value)}
              placeholder="Official department, university, or NGO"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Original Source URL (Reference)</label>
            <input
              type="url"
              value={form.sourceUrl}
              onChange={(e) => updateField('sourceUrl', e.target.value)}
              placeholder="https://official-portal.gov.in/notice"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Application URL</label>
            <input
              type="url"
              value={form.applicationUrl}
              onChange={(e) => updateField('applicationUrl', e.target.value)}
              placeholder="https://apply.official-portal.gov.in"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description / Verified Details *</label>
            <textarea
              required
              rows={4}
              value={form.description}
              onChange={(e) => updateField('description', e.target.value)}
              placeholder="Paste or type verified details from the official notification…"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Eligibility, Dates, Fees & Contact */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h3 className="font-bold text-slate-900 text-sm">2. Eligibility, Dates, Benefits & Contact</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Eligibility</label>
            <input
              type="text"
              value={form.eligibility}
              onChange={(e) => updateField('eligibility', e.target.value)}
              placeholder="Who can apply?"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Age Limit</label>
            <input
              type="text"
              value={form.ageLimit}
              onChange={(e) => updateField('ageLimit', e.target.value)}
              placeholder="e.g., 18–30 years"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Qualification</label>
            <input
              type="text"
              value={form.qualification}
              onChange={(e) => updateField('qualification', e.target.value)}
              placeholder="e.g., 10th / Diploma / Any Degree"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Application Deadline</label>
            <input
              type="date"
              value={form.applicationDeadline}
              onChange={(e) => updateField('applicationDeadline', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Fees (if any)</label>
            <input
              type="text"
              value={form.fees}
              onChange={(e) => updateField('fees', e.target.value)}
              placeholder="e.g., Free / Rs. 150"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Important Dates</label>
            <input
              type="text"
              value={form.importantDates}
              onChange={(e) => updateField('importantDates', e.target.value)}
              placeholder="Exam date, interview schedule, document verification window…"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Benefits / Stipend / Salary</label>
            <input
              type="text"
              value={form.benefits}
              onChange={(e) => updateField('benefits', e.target.value)}
              placeholder="Scholarship amount, stipend, certificate, placement assistance…"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Required Documents</label>
            <input
              type="text"
              value={form.requiredDocuments}
              onChange={(e) => updateField('requiredDocuments', e.target.value)}
              placeholder="Aadhaar, Marksheet, Income Certificate, Community Certificate…"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Person</label>
            <input
              type="text"
              value={form.contactPerson}
              onChange={(e) => updateField('contactPerson', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Mobile Number</label>
            <input
              type="tel"
              value={form.contactMobile}
              onChange={(e) => updateField('contactMobile', e.target.value)}
              placeholder="+91 98XXXXXXXX"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Email</label>
            <input
              type="email"
              value={form.contactEmail}
              onChange={(e) => updateField('contactEmail', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Additional Notes</label>
            <textarea
              rows={2}
              value={form.additionalNotes}
              onChange={(e) => updateField('additionalNotes', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Document Upload & Text Extraction */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">3. Supporting Documents (PDF, Word .docx, Images, Text)</h3>
            <p className="text-xs text-slate-500">
              Client-side PDF & Word (.docx) extraction works offline; images support Vision AI OCR. Max 15 MB per file.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 font-semibold text-xs px-3.5 py-2 rounded-xl cursor-pointer">
            <FileUp className="w-4 h-4" />
            Upload PDF / Word / Image
            <input
              type="file"
              multiple
              accept=".pdf,.docx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>

        {form.documents.length > 0 && (
          <div className="space-y-3">
            {form.documents.map((doc) => (
              <div key={doc.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{doc.fileName}</p>
                    <p className="text-[11px] text-slate-500">
                      {(doc.fileSizeBytes / 1024).toFixed(1)} KB • Extraction: {doc.extractionStatus}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {doc.previewDataUrl && isOnline && canUseEdgeAi && (
                      <button
                        type="button"
                        onClick={() => void extractImageViaVisionAi(doc)}
                        disabled={Boolean(busyMessage)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-indigo-700 text-white hover:bg-indigo-800 cursor-pointer disabled:opacity-50"
                      >
                        Extract via Vision AI
                      </button>
                    )}
                    {doc.extractedText && (
                      <button
                        type="button"
                        onClick={() => applyExtractedHints(doc)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
                      >
                        Import Text & Hints
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        updateField(
                          'documents',
                          form.documents.filter((d) => d.id !== doc.id),
                        )
                      }
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                      title="Remove file"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {doc.previewDataUrl && (
                  <img
                    src={doc.previewDataUrl}
                    alt={doc.fileName}
                    className="max-h-36 rounded-lg border border-slate-200 object-contain bg-white"
                  />
                )}
                {doc.extractedText && (
                  <pre className="text-[11px] text-slate-700 bg-white border border-slate-200 rounded-lg p-2 max-h-28 overflow-y-auto whitespace-pre-wrap">
                    {doc.extractedText.slice(0, 800)}
                    {doc.extractedText.length > 800 ? '…' : ''}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Location & Language Targeting */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h3 className="font-bold text-slate-900 text-sm">4. Location, Style & Language Targeting</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Distribution Scope</label>
            <select
              value={form.locationScope}
              onChange={(e) => {
                const val = e.target.value as Opportunity['locationScope'];
                updateField('locationScope', val);
                if (val === 'all_india') updateField('selectedStateCode', 'ALL');
              }}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
            >
              <option value="all_india">All India</option>
              <option value="state">Selected State / UT</option>
              <option value="district">Selected District(s)</option>
              <option value="city">Selected City / Local Area</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">State / Union Territory</label>
            <select
              value={form.selectedStateCode}
              onChange={(e) => {
                const code = e.target.value;
                updateField('selectedStateCode', code);
                updateField('selectedStateCodes', [code]);
              }}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
            >
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {uiLang === 'ta' ? `${s.nameTa} (${s.nameEn})` : s.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">District / City / Local Area</label>
            <input
              type="text"
              value={form.locationDetails}
              onChange={(e) => updateField('locationDetails', e.target.value)}
              placeholder={
                currentState?.sampleDistricts.length
                  ? `e.g., ${currentState.sampleDistricts.slice(0, 3).join(', ')}`
                  : 'District, city, or local area'
              }
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 text-xs text-sky-900">
          <strong>Smart Location-Language Advice:</strong>{' '}
          {uiLang === 'ta' ? locationAdvice.noteTa : locationAdvice.noteEn}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Writing Style</label>
            <select
              value={form.writingStyle}
              onChange={(e) => updateField('writingStyle', e.target.value as WritingStyle)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
            >
              {Object.entries(WRITING_STYLE_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl[uiLang]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Core 6 Target Languages ({form.targetLanguages.length} selected)
              </label>
              <button
                type="button"
                onClick={() => updateField('targetLanguages', [...CORE_LANGUAGE_CODES])}
                className="text-[11px] font-bold text-teal-700 hover:underline cursor-pointer"
              >
                Select All Core 6
              </button>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {CORE_LANGUAGE_CODES.map((code) => {
                const active = form.targetLanguages.includes(code);
                const meta = ALL_LANGUAGES.find((l) => l.code === code);
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => toggleTargetLang(code)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      active
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {meta?.nameNative ?? code.toUpperCase()}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Searchable 22 Scheduled Indian Languages + English Selector */}
        <div className="border-t border-slate-100 pt-3 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <p className="text-xs font-semibold text-slate-700">
                {showAllLanguages
                  ? 'All 22 Scheduled Indian Languages + English'
                  : 'Core 6 Languages (Expand or search for all 23)'}
              </p>
              <button
                type="button"
                onClick={() => setShowAllLanguages((prev) => !prev)}
                className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              >
                {showAllLanguages ? 'Core 6 only' : 'Show all 23'}
              </button>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={langSearch}
                onChange={(e) => setLangSearch(e.target.value)}
                placeholder="Search Tamil, Hindi, Santali…"
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1">
            {filteredLanguages.map((lang) => {
              const selected = form.targetLanguages.includes(lang.code);
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => toggleTargetLang(lang.code)}
                  className={`text-[11px] px-2.5 py-1 rounded-full border cursor-pointer transition ${
                    selected
                      ? 'bg-teal-700 text-white border-teal-700 font-semibold'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {lang.nameEn} ({lang.nameNative}){selected ? ' ✓' : ''}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Missing facts alert (shown once user starts entering or importing content) */}
      {hasStartedContent && missingFields.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 text-amber-950 rounded-2xl p-4 text-xs space-y-1">
          <p className="font-bold flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-amber-700" />
            Missing Fact Check ({missingFields.length} field{missingFields.length > 1 ? 's' : ''})
          </p>
          <p>
            AI and templates will never invent missing facts. Please fill or verify:{' '}
            <strong>{missingFields.join(' • ')}</strong>
          </p>
        </div>
      )}

      {/* Generation Mode & Submit */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.verifiedFactsConfirmed}
              onChange={(e) => updateField('verifiedFactsConfirmed', e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            />
            <span>I confirm all entered dates, links, and fees come from an official source.</span>
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canUseEdgeAi || !isOnline}
              checked={useEdgeAi}
              onChange={(e) => setUseEdgeAi(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-600 disabled:opacity-40"
            />
            <span>
              Use Optional Server Edge AI (falls back to free local templates if offline or unconfigured)
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={Boolean(busyMessage)}
            onClick={handleSave}
            className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            Save Draft
          </button>
          <button
            type="submit"
            disabled={Boolean(busyMessage)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold shadow cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            {busyMessage ? busyMessage : 'GENERATE CONTENT'}
          </button>
        </div>
      </div>
    </form>
  );
};
