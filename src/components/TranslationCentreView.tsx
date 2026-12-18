import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Globe2,
  Image as ImageIcon,
  Languages,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  ALL_LANGUAGES,
  CORE_LANGUAGE_CODES,
  CORE_LANGUAGES,
  getLanguageMeta,
} from '../data/indianLanguages';
import { LanguageSelectOptions } from './LanguageSelectOptions';
import { translateContentWithGemini } from '../lib/contentGenerator';
import type {
  ContentVersion,
  LanguageCode,
  Opportunity,
  UILanguage,
} from '../types/studio';

interface TranslationCentreViewProps {
  uiLang: UILanguage;
  opportunities: Opportunity[];
  contentVersions: ContentVersion[];
  selectedOpportunityId?: string;
  isOnline: boolean;
  canUseEdgeAi: boolean;
  onSelectOpportunity: (id: string) => void;
  onSaveVersion: (version: ContentVersion) => Promise<void>;
  onBumpUsage: (kind: 'aiGenerations' | 'templateGenerations') => Promise<void>;
  onOpenPoster: (oppId: string, lang: LanguageCode) => void;
}

const EDITABLE_PAIRS: {
  key: keyof Pick<
    ContentVersion,
    | 'shortHeadline'
    | 'detailedPost'
    | 'instagramCaption'
    | 'facebookDescription'
    | 'youtubeTitle'
    | 'youtubeDescription'
    | 'whatsappMessage'
    | 'telegramMessage'
    | 'datesEligibilitySummary'
    | 'callToAction'
    | 'shortPosterText'
  >;
  label: string;
  rows: number;
}[] = [
  { key: 'shortHeadline', label: 'Headline', rows: 2 },
  { key: 'detailedPost', label: 'Detailed Post', rows: 4 },
  { key: 'instagramCaption', label: 'Instagram Caption', rows: 4 },
  { key: 'facebookDescription', label: 'Facebook Description', rows: 4 },
  { key: 'youtubeTitle', label: 'YouTube Title', rows: 1 },
  { key: 'youtubeDescription', label: 'YouTube Description', rows: 4 },
  { key: 'whatsappMessage', label: 'WhatsApp Message', rows: 4 },
  { key: 'telegramMessage', label: 'Telegram Message', rows: 3 },
  { key: 'datesEligibilitySummary', label: 'Dates & Eligibility Summary', rows: 4 },
  { key: 'callToAction', label: 'Call to Action', rows: 2 },
  { key: 'shortPosterText', label: 'Short Poster Text', rows: 2 },
];

export const TranslationCentreView: React.FC<TranslationCentreViewProps> = ({
  opportunities,
  contentVersions,
  selectedOpportunityId,
  isOnline,
  canUseEdgeAi,
  onSelectOpportunity,
  onSaveVersion,
  onBumpUsage,
  onOpenPoster,
}) => {
  const activeOpp = useMemo(
    () =>
      opportunities.find((o) => o.id === selectedOpportunityId) ?? opportunities[0] ?? null,
    [opportunities, selectedOpportunityId],
  );

  const oppVersions = useMemo(
    () =>
      activeOpp ? contentVersions.filter((v) => v.opportunityId === activeOpp.id) : [],
    [activeOpp, contentVersions],
  );

  const sourceVersion = useMemo(
    () =>
      oppVersions.find((v) => v.languageCode === activeOpp?.sourceLanguage) ??
      oppVersions.find((v) => v.languageCode === 'en') ??
      oppVersions[0] ??
      null,
    [oppVersions, activeOpp],
  );

  const [langSearch, setLangSearch] = useState('');
  const [showAllLanguages, setShowAllLanguages] = useState(false);
  const [selectedTargets, setSelectedTargets] = useState<LanguageCode[]>([
    'ta',
    'ml',
    'te',
    'kn',
    'hi',
  ]);
  const [activeEditLang, setActiveEditLang] = useState<LanguageCode>('ta');
  const [translating, setTranslating] = useState(false);
  const [statusLog, setStatusLog] = useState<string | null>(null);

  const filteredLanguages = useMemo(() => {
    const q = langSearch.trim().toLowerCase();
    if (!q) return showAllLanguages ? ALL_LANGUAGES : CORE_LANGUAGES;
    return ALL_LANGUAGES.filter(
      (l) =>
        l.nameEn.toLowerCase().includes(q) ||
        l.nameNative.toLowerCase().includes(q) ||
        l.script.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q),
    );
  }, [langSearch, showAllLanguages]);

  const readyLangCodes = useMemo(
    () => new Set<string>(oppVersions.map((v) => v.languageCode)),
    [oppVersions],
  );

  const activeTargetVersion = oppVersions.find((v) => v.languageCode === activeEditLang) ?? null;
  const activeTargetMeta = getLanguageMeta(activeEditLang);
  const sourceMeta = getLanguageMeta(sourceVersion?.languageCode ?? 'en');

  if (!activeOpp || !sourceVersion) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
        <p className="font-semibold text-slate-800">No source content available to translate yet.</p>
        <p className="text-xs text-slate-500">
          Create an opportunity and click <strong>GENERATE CONTENT</strong> first, then translate into any of the 22 Indian languages here.
        </p>
      </div>
    );
  }

  function toggleTarget(code: LanguageCode) {
    setSelectedTargets((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  }

  async function runBatchTranslation() {
    if (!activeOpp || !sourceVersion || selectedTargets.length === 0) return;
    setTranslating(true);
    setStatusLog(null);
    let aiCount = 0;
    let fallbackCount = 0;
    let lastNote = '';

    try {
      for (const target of selectedTargets) {
        setStatusLog(`Translating into ${getLanguageMeta(target).nameEn}…`);
        const res = await translateContentWithGemini(activeOpp, sourceVersion, target);
        const existing = oppVersions.find((v) => v.languageCode === target);
        const saved: ContentVersion = existing
          ? { ...res.version, id: existing.id, createdAt: existing.createdAt }
          : res.version;
        await onSaveVersion(saved);
        await onBumpUsage(res.usedAi ? 'aiGenerations' : 'templateGenerations');
        if (res.usedAi) aiCount += 1;
        else fallbackCount += 1;
        lastNote = res.note;
        setActiveEditLang(target);
      }
      setStatusLog(
        `Completed: ${aiCount} Gemini AI translation(s), ${fallbackCount} editable template draft(s). ${lastNote}`,
      );
    } finally {
      setTranslating(false);
    }
  }

  async function updateTargetField(
    field: (typeof EDITABLE_PAIRS)[number]['key'],
    value: string,
  ) {
    if (!activeTargetVersion) return;
    await onSaveVersion({
      ...activeTargetVersion,
      [field]: value,
      manuallyReviewed: true,
      translationConfidence: 'verified',
      qualityWarning: null,
      updatedAt: new Date().toISOString(),
    });
  }

  async function markManuallyVerified() {
    if (!activeTargetVersion) return;
    await onSaveVersion({
      ...activeTargetVersion,
      manuallyReviewed: true,
      translationConfidence: 'verified',
      qualityWarning: null,
      status: activeTargetVersion.status === 'translation_pending' ? 'ai_generated' : activeTargetVersion.status,
      updatedAt: new Date().toISOString(),
    });
    setStatusLog(`${activeTargetMeta.nameEn} translation marked as verified.`);
  }

  return (
    <div className="space-y-6">
      {/* Header & Opportunity Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Multilingual India Translation Centre (22 Scheduled Indian Languages + English)
          </label>
          <select
            value={activeOpp.id}
            onChange={(e) => onSelectOpportunity(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold bg-white"
          >
            {opportunities.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
              </option>
            ))}
          </select>
        </div>

        <div className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
          <p className="font-semibold text-slate-700">
            Source: {sourceMeta.nameEn} ({sourceMeta.nameNative})
          </p>
          <p className="text-[11px] text-slate-500">
            {canUseEdgeAi && isOnline
              ? 'Gemini Edge AI ready (falls back safely if quota/secret is unset)'
              : 'Manual / Template mode active (deploy Edge Function + GEMINI_API_KEY for AI translation)'}
          </p>
        </div>
      </div>

      {/* Searchable 23-Language Picker */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-teal-700" />
              Select Target Indian Languages
            </h3>
            <p className="text-xs text-slate-500">
              Select one, multiple, or all languages. Dates, URLs, phone numbers, and organisation names are preserved verbatim.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={langSearch}
              onChange={(e) => setLangSearch(e.target.value)}
              placeholder="Search Hindi, Urdu, Santali…"
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              setSelectedTargets(
                CORE_LANGUAGE_CODES.filter((c) => c !== sourceVersion.languageCode),
              )
            }
            className="text-xs font-bold px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
          >
            Core 6 Preset (TA • EN • ML • TE • KN • HI)
          </button>
          <button
            type="button"
            onClick={() => setShowAllLanguages((prev) => !prev)}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
          >
            {showAllLanguages ? 'Show Core 6 Only' : 'Show All 23 Languages'}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAllLanguages(true);
              setSelectedTargets(
                ALL_LANGUAGES.filter((l) => l.code !== sourceVersion.languageCode).map((l) => l.code),
              );
            }}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
          >
            Select All 22 Languages
          </button>
          <button
            type="button"
            onClick={() => setSelectedTargets([])}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            Clear Selection
          </button>
          {activeOpp.targetLanguages.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedTargets(activeOpp.targetLanguages)}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 cursor-pointer"
            >
              Use Location Recommended ({activeOpp.targetLanguages.map((l) => l.toUpperCase()).join(', ')})
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-1">
          {filteredLanguages.map((lang) => {
            const isSelected = selectedTargets.includes(lang.code);
            const hasVersion = oppVersions.some((v) => v.languageCode === lang.code);
            return (
              <div
                key={lang.code}
                className={`rounded-xl border p-2.5 text-xs flex flex-col justify-between gap-1.5 ${
                  isSelected
                    ? 'border-teal-600 bg-teal-50/70'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleTarget(lang.code)}
                    className="mt-0.5"
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{lang.nameEn}</p>
                    <p className="text-[11px] text-slate-600 truncate" dir={lang.isRtl ? 'rtl' : 'ltr'}>
                      {lang.nameNative} {lang.isRtl ? '• RTL' : ''}
                    </p>
                  </div>
                </label>
                <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                  <span className="text-[10px] text-slate-500">{lang.script}</span>
                  {hasVersion && (
                    <button
                      type="button"
                      onClick={() => setActiveEditLang(lang.code)}
                      className="text-[10px] font-bold text-teal-700 hover:underline cursor-pointer"
                    >
                      Open Preview
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <p className="text-xs text-slate-600">
            Selected: <strong>{selectedTargets.length}</strong> language(s)
          </p>
          <button
            type="button"
            disabled={translating || selectedTargets.length === 0}
            onClick={runBatchTranslation}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shadow cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            {translating ? 'Translating…' : 'Translate / Generate Selected'}
          </button>
        </div>

        {statusLog && (
          <div className="text-xs bg-sky-50 border border-sky-200 text-sky-900 rounded-xl p-3">
            {statusLog}
          </div>
        )}
      </div>

      {/* Side-by-Side Translation Editor */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Languages className="w-5 h-5 text-teal-700" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Side-by-Side Translation Review & Manual Editor
              </h3>
              <p className="text-xs text-slate-500">
                Inspecting: <strong>{activeTargetMeta.nameEn} ({activeTargetMeta.nameNative})</strong>
                {activeTargetMeta.isRtl ? ' — Right-to-Left (RTL) enabled' : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeEditLang}
              onChange={(e) => setActiveEditLang(e.target.value as LanguageCode)}
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold bg-white"
            >
              <LanguageSelectOptions readyCodes={readyLangCodes} readySuffix=" ✓" />
            </select>

            {activeTargetVersion && (
              <>
                <button
                  type="button"
                  onClick={markManuallyVerified}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Mark Verified
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPoster(activeOpp.id, activeEditLang)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Regional Poster
                </button>
              </>
            )}
          </div>
        </div>

        {!activeTargetVersion ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-600">
            No version exists yet for <strong>{activeTargetMeta.nameEn}</strong>. Select it above and click{' '}
            <strong>Translate / Generate Selected</strong>.
          </div>
        ) : (
          <div className="space-y-4">
            {activeTargetVersion.qualityWarning && (
              <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    Confidence: {activeTargetVersion.translationConfidence.toUpperCase()}
                  </p>
                  <p>{activeTargetVersion.qualityWarning}</p>
                </div>
              </div>
            )}

            <div className="space-y-3">
              {EDITABLE_PAIRS.map(({ key, label, rows }) => (
                <div key={key} className="grid grid-cols-1 lg:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div>
                    <p className="text-[11px] font-bold text-slate-500 mb-1">
                      {label} ({sourceMeta.nameEn})
                    </p>
                    <div
                      dir={sourceMeta.isRtl ? 'rtl' : 'ltr'}
                      style={{ fontFamily: sourceMeta.fontFamily }}
                      className="text-xs text-slate-700 bg-white border border-slate-200 rounded-lg p-2.5 whitespace-pre-wrap min-h-[42px]"
                    >
                      {sourceVersion[key]}
                    </div>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-teal-800 mb-1">
                      {label} ({activeTargetMeta.nameEn} — Editable)
                    </p>
                    <textarea
                      rows={rows}
                      dir={activeTargetMeta.isRtl ? 'rtl' : 'ltr'}
                      style={{ fontFamily: activeTargetMeta.fontFamily }}
                      value={activeTargetVersion[key]}
                      onChange={(e) => updateTargetField(key, e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white focus:ring-2 focus:ring-teal-600 focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
