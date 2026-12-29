import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Copy, Hash, Info, Plus, Sparkles, X } from 'lucide-react';
import { LanguageSelectOptions } from './LanguageSelectOptions';
import { generateSmartHashtags } from '../lib/hashtagEngine';
import type {
  ContentVersion,
  LanguageCode,
  Opportunity,
  UILanguage,
} from '../types/studio';

interface HashtagExplorerViewProps {
  uiLang: UILanguage;
  opportunities: Opportunity[];
  contentVersions: ContentVersion[];
  selectedOpportunityId?: string;
  onSelectOpportunity: (id: string) => void;
  onSaveOpportunity: (opp: Opportunity) => Promise<void>;
  onSaveVersion: (ver: ContentVersion) => Promise<void>;
  onNextPoster?: (oppId: string) => void;
}

export const HashtagExplorerView: React.FC<HashtagExplorerViewProps> = ({
  opportunities,
  contentVersions,
  selectedOpportunityId,
  onSelectOpportunity,
  onSaveOpportunity,
  onSaveVersion,
  onNextPoster,
}) => {
  const activeOpp = useMemo(
    () =>
      opportunities.find((o) => o.id === selectedOpportunityId) ?? opportunities[0] ?? null,
    [opportunities, selectedOpportunityId],
  );

  const [lang, setLang] = useState<LanguageCode>('en');
  const [platform, setPlatform] = useState<'all' | 'instagram' | 'facebook' | 'youtube'>('instagram');
  const [manualInput, setManualInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const manualKeywords = useMemo(
    () => activeOpp?.manualTrendingKeywords ?? [],
    [activeOpp?.manualTrendingKeywords],
  );

  const suggestions = useMemo(() => {
    if (!activeOpp) return [];
    return generateSmartHashtags(activeOpp, lang, manualKeywords, platform);
  }, [activeOpp, lang, manualKeywords, platform]);

  if (!activeOpp) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-600">
        Create an opportunity first to explore relevant and regional hashtags.
      </div>
    );
  }

  const relevantGroup = suggestions.filter((s) => s.group === 'relevant');
  const regionalGroup = suggestions.filter((s) => s.group === 'regional');
  const manualGroup = suggestions.filter((s) => s.group === 'manual_trending');

  async function addManualKeyword() {
    const clean = manualInput.trim();
    if (!clean || !activeOpp) return;
    if (!manualKeywords.includes(clean)) {
      await onSaveOpportunity({
        ...activeOpp,
        manualTrendingKeywords: [...manualKeywords, clean],
        updatedAt: new Date().toISOString(),
      });
    }
    setManualInput('');
  }

  async function removeManualKeyword(kw: string) {
    if (!activeOpp) return;
    await onSaveOpportunity({
      ...activeOpp,
      manualTrendingKeywords: manualKeywords.filter((k) => k !== kw),
      updatedAt: new Date().toISOString(),
    });
  }

  async function copyAll() {
    const text = suggestions.map((s) => s.tag).join(' ');
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function applyToContentVersion() {
    if (!activeOpp) return;
    const match = contentVersions.find(
      (v) => v.opportunityId === activeOpp.id && v.languageCode === lang,
    );
    if (!match) {
      setSyncNotice(`No generated content version for ${lang.toUpperCase()} yet. Generate or translate it first.`);
      return;
    }
    await onSaveVersion({
      ...match,
      hashtags: suggestions.map((s) => s.tag),
      updatedAt: new Date().toISOString(),
    });
    setSyncNotice(`Applied ${suggestions.length} ${platform} hashtags to the ${lang.toUpperCase()} content version.`);
    setTimeout(() => setSyncNotice(null), 3000);
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Opportunity</label>
          <select
            value={activeOpp.id}
            onChange={(e) => onSelectOpportunity(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
          >
            {opportunities.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Language</label>
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as LanguageCode)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
          >
            <LanguageSelectOptions />
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Target Platform</label>
          <div className="grid grid-cols-4 gap-1">
            {(['instagram', 'facebook', 'youtube', 'all'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPlatform(p)}
                className={`py-2 rounded-xl text-[11px] font-bold capitalize border cursor-pointer ${
                  platform === p
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Honest Trend Source Disclaimer */}
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-950 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold">Transparent Hashtag Scoring (No Fabricated Trend Data)</p>
          <p className="mt-0.5">
            Suggestions below are <strong>rule/AI-generated relevant hashtags — NOT verified live trending feeds</strong> (since Meta/YouTube do not provide open live trend APIs). Scores (0–100) reflect metadata relevance. Add current trending topics manually below.
          </p>
        </div>
      </div>

      {/* Manual Trending Keywords */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Manual Current-Topic / Trending Keywords</h3>
        <div className="flex gap-2">
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Enter verified current topic (e.g., TNPSC2027, Budget2027, NaanMudhalvan)…"
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={addManualKeyword}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
        {manualKeywords.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {manualKeywords.map((kw) => (
              <span
                key={kw}
                className="inline-flex items-center gap-1 text-xs bg-amber-50 border border-amber-200 text-amber-900 px-2.5 py-1 rounded-full"
              >
                #{kw.replace(/^#/, '')}
                <button type="button" onClick={() => removeManualKeyword(kw)} className="cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 3 Groups */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {[
          { title: '1. Relevant Hashtags', subtitle: 'Matched from category, topic & fees', items: relevantGroup },
          { title: '2. Regional Hashtags', subtitle: 'Matched from state, district & language', items: regionalGroup },
          { title: '3. Manual Topic / Trending Tags', subtitle: 'Entered directly by admin', items: manualGroup },
        ].map((grp) => (
          <div key={grp.title} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div>
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-teal-700" />
                {grp.title}
              </h4>
              <p className="text-[11px] text-slate-500">{grp.subtitle}</p>
            </div>
            {grp.items.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No tags in this group yet.</p>
            ) : (
              <div className="space-y-2">
                {grp.items.map((item) => (
                  <div
                    key={item.tag}
                    className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-teal-900 truncate">{item.tag}</p>
                      <p className="text-[10px] text-slate-500 truncate">{item.note}</p>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 shrink-0">
                      {item.relevanceScore}/100
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {syncNotice && (
        <div className="bg-teal-50 border border-teal-200 text-teal-900 text-xs font-semibold rounded-xl px-4 py-2.5">
          {syncNotice}
        </div>
      )}

      {/* Copy & Apply */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-slate-700 font-mono break-all">
          {suggestions.map((s) => s.tag).join(' ')}
        </p>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={copyAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Tags'}
          </button>
          <button
            type="button"
            onClick={applyToContentVersion}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Apply to {lang.toUpperCase()} Version
          </button>
          {onNextPoster && activeOpp && (
            <button
              type="button"
              onClick={async () => {
                await applyToContentVersion();
                onNextPoster(activeOpp.id);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
            >
              Save & Next: Poster Generator
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
