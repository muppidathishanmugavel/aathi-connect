import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Image as ImageIcon,
  Languages,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { ALL_LANGUAGES, CORE_LANGUAGE_CODES, CORE_LANGUAGES } from '../data/indianLanguages';
import { WRITING_STYLE_LABELS } from '../data/uiStrings';
import type {
  ContentVersion,
  LanguageCode,
  Opportunity,
  WritingStyle,
} from '../types/studio';

interface AiContentGeneratorViewProps {
  opportunities: Opportunity[];
  contentVersions: ContentVersion[];
  selectedOpportunityId?: string;
  isOnline: boolean;
  onSelectOpportunity: (id: string) => void;
  onUpdateOpportunity: (opp: Opportunity) => Promise<void>;
  onRunBatchAutomation: (opp: Opportunity, langs: LanguageCode[]) => Promise<void>;
  onOpenPosterStudio: (oppId: string) => void;
  onOpenReview: (oppId: string) => void;
}

export const AiContentGeneratorView: React.FC<AiContentGeneratorViewProps> = ({
  opportunities,
  contentVersions,
  selectedOpportunityId,
  isOnline,
  onSelectOpportunity,
  onUpdateOpportunity,
  onRunBatchAutomation,
  onOpenPosterStudio,
  onOpenReview,
}) => {
  const activeOpp = useMemo(
    () => opportunities.find((o) => o.id === selectedOpportunityId) ?? opportunities[0] ?? null,
    [opportunities, selectedOpportunityId],
  );

  const [selectedLangs, setSelectedLangs] = useState<LanguageCode[]>(['en', 'ta']);
  const [style, setStyle] = useState<WritingStyle>(activeOpp?.writingStyle ?? 'professional');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const existingVersions = useMemo(
    () => (activeOpp ? contentVersions.filter((v) => v.opportunityId === activeOpp.id) : []),
    [activeOpp, contentVersions],
  );

  function toggleLang(code: LanguageCode) {
    setSelectedLangs((prev) =>
      prev.includes(code)
        ? prev.length > 1
          ? prev.filter((c) => c !== code)
          : prev
        : [...prev, code],
    );
  }

  async function handleGenerateAll() {
    if (!activeOpp) return;
    setBusy(true);
    setNotice(null);
    try {
      const updatedOpp: Opportunity = {
        ...activeOpp,
        writingStyle: style,
        targetLanguages: selectedLangs,
        updatedAt: new Date().toISOString(),
      };
      await onUpdateOpportunity(updatedOpp);
      await onRunBatchAutomation(updatedOpp, selectedLangs);
      setNotice(
        `Generated A–M content packages, hashtags, SEO keywords, and editable Poster draft(s) for ${selectedLangs.length} language(s). Saved as Pending Approval.`,
      );
    } finally {
      setBusy(false);
    }
  }

  if (!activeOpp) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
        No opportunities created yet. Go to <strong>Submit My Content</strong> or run <strong>Daily Discovery</strong> first.
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="rounded-2xl bg-gradient-to-r from-teal-900 to-slate-900 p-6 text-white">
        <p className="text-xs uppercase tracking-wider text-emerald-300 font-semibold">
          Groq Primary + Gemini Fallback Content Engine
        </p>
        <h2 className="text-2xl font-bold mt-1">AI Content Generator & Rewriter</h2>
        <p className="text-sm text-teal-100 mt-1">
          Generate headlines, Instagram/Facebook/YouTube/WhatsApp/Telegram posts, hashtags, SEO keywords, and
          editable posters in Tamil, English, Core 6, or all 23 Indian languages in one click.
        </p>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block text-xs font-semibold text-slate-700">
            Select Opportunity / Draft
            <select
              value={activeOpp.id}
              onChange={(e) => onSelectOpportunity(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {opportunities.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title} ({o.workflowStatus})
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            Writing Style
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value as WritingStyle)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {(Object.keys(WRITING_STYLE_LABELS) as WritingStyle[]).map((ws) => (
                <option key={ws} value={ws}>
                  {WRITING_STYLE_LABELS[ws].en} / {WRITING_STYLE_LABELS[ws].ta}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <Languages className="w-4 h-4 text-teal-700" /> Target Languages ({selectedLangs.length} selected)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSelectedLangs(['en', 'ta'])}
                className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium"
              >
                Tamil + English
              </button>
              <button
                type="button"
                onClick={() => setSelectedLangs([...CORE_LANGUAGE_CODES])}
                className="rounded-lg border border-teal-300 bg-teal-50 text-teal-800 px-2.5 py-1 text-xs font-semibold"
              >
                Core 6 Preset
              </button>
              <button
                type="button"
                onClick={() => setSelectedLangs(ALL_LANGUAGES.map((l) => l.code))}
                className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 px-2.5 py-1 text-xs font-semibold"
              >
                All 23
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 rounded-xl bg-slate-50 border border-slate-200">
            {CORE_LANGUAGES.map((l) => {
              const active = selectedLangs.includes(l.code);
              return (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => toggleLang(l.code)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold border ${
                    active
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {l.nameEn}
                </button>
              );
            })}
            {ALL_LANGUAGES.filter((l) => !CORE_LANGUAGE_CODES.includes(l.code)).map((l) => {
              const active = selectedLangs.includes(l.code);
              return (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => toggleLang(l.code)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium border ${
                    active
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {l.nameEn}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onOpenPosterStudio(activeOpp.id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ImageIcon className="w-4 h-4" /> Open Poster Studio
            </button>
            <button
              type="button"
              onClick={() => onOpenReview(activeOpp.id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Approval Centre ({existingVersions.length} versions)
            </button>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGenerateAll()}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 text-white px-5 py-2.5 text-sm font-semibold hover:bg-teal-800 disabled:opacity-50"
          >
            {isOnline ? <Sparkles className="w-4 h-4" /> : <Wand2 className="w-4 h-4" />}
            {busy ? 'Generating Content & Posters…' : 'GENERATE CONTENT & POSTER NOW'}
          </button>
        </div>
      </div>
    </div>
  );
};
