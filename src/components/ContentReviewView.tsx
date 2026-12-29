import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Mic,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { getLanguageMeta } from '../data/indianLanguages';
import { AATHI_PROFILES, STATUS_LABELS } from '../data/uiStrings';
import type {
  ApprovalRecord,
  ContentVersion,
  LanguageCode,
  Opportunity,
  UILanguage,
} from '../types/studio';

interface ContentReviewViewProps {
  uiLang: UILanguage;
  opportunities: Opportunity[];
  contentVersions: ContentVersion[];
  approvals: ApprovalRecord[];
  selectedOpportunityId?: string;
  onSelectOpportunity: (id: string) => void;
  onSaveVersion: (version: ContentVersion) => Promise<void>;
  onRecordApproval: (
    oppId: string,
    versionId: string,
    decision: ApprovalRecord['decision'],
    notes: string,
    checklistConfirmed: boolean,
  ) => Promise<void>;
  onOpenPosterStudio: (oppId: string, lang: LanguageCode) => void;
  onOpenPodcastStudio?: (oppId: string) => void;
}

const CONTENT_FIELDS: {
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
    | 'websiteBlogArticle'
  >;
  label: string;
  rows: number;
}[] = [
  { key: 'shortHeadline', label: 'A. Short Social Media Headline', rows: 2 },
  { key: 'detailedPost', label: 'B. Detailed Information Post', rows: 5 },
  { key: 'instagramCaption', label: 'C. Instagram Caption', rows: 5 },
  { key: 'facebookDescription', label: 'D. Facebook Description', rows: 5 },
  { key: 'youtubeTitle', label: 'E1. YouTube Title (max 100 chars)', rows: 1 },
  { key: 'youtubeDescription', label: 'E2. YouTube Description', rows: 6 },
  { key: 'whatsappMessage', label: 'F. WhatsApp Sharing Message', rows: 5 },
  { key: 'telegramMessage', label: 'G. Short Telegram Message', rows: 4 },
  { key: 'datesEligibilitySummary', label: 'H. Important Dates & Eligibility Summary', rows: 4 },
  { key: 'callToAction', label: 'I. Call-to-Action Text', rows: 2 },
  { key: 'shortPosterText', label: 'L. Short Poster Text', rows: 2 },
  { key: 'websiteBlogArticle', label: 'M. Website / Blog Article (Markdown)', rows: 6 },
];

export const ContentReviewView: React.FC<ContentReviewViewProps> = ({
  uiLang,
  opportunities,
  contentVersions,
  approvals,
  selectedOpportunityId,
  onSelectOpportunity,
  onSaveVersion,
  onRecordApproval,
  onOpenPosterStudio,
  onOpenPodcastStudio,
}) => {
  const activeOpp = useMemo(
    () =>
      opportunities.find((o) => o.id === selectedOpportunityId) ?? opportunities[0] ?? null,
    [opportunities, selectedOpportunityId],
  );

  const versionsForOpp = useMemo(
    () =>
      activeOpp ? contentVersions.filter((v) => v.opportunityId === activeOpp.id) : [],
    [activeOpp, contentVersions],
  );

  const [activeLang, setActiveLang] = useState<LanguageCode>('en');
  const activeVersion = useMemo(
    () =>
      versionsForOpp.find((v) => v.languageCode === activeLang) ?? versionsForOpp[0] ?? null,
    [versionsForOpp, activeLang],
  );
  const activeLangMeta = getLanguageMeta(activeVersion?.languageCode ?? 'en');

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [approvalNotes, setApprovalNotes] = useState('');
  const [checkFacts, setCheckFacts] = useState(false);
  const [checkNoExaggeration, setCheckNoExaggeration] = useState(false);
  const [checkAttribution, setCheckAttribution] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  if (!activeOpp) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
        <p className="font-semibold text-slate-800">No opportunities created yet.</p>
        <p className="text-xs text-slate-500">
          Create an opportunity and click GENERATE CONTENT first.
        </p>
      </div>
    );
  }

  async function copyText(key: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  async function handleFieldChange(
    field: (typeof CONTENT_FIELDS)[number]['key'],
    value: string,
  ) {
    if (!activeVersion) return;
    await onSaveVersion({
      ...activeVersion,
      [field]: value,
      manuallyReviewed: true,
      translationConfidence: 'verified',
      updatedAt: new Date().toISOString(),
    });
  }

  async function handleTagsChange(field: 'hashtags' | 'seoKeywords', raw: string) {
    if (!activeVersion) return;
    const list = raw
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    await onSaveVersion({
      ...activeVersion,
      [field]: list,
      updatedAt: new Date().toISOString(),
    });
  }

  function downloadPublishingPackage() {
    if (!activeVersion || !activeOpp) return;
    const txt = [
      `AATHI CONNECT STUDIO — MANUAL PUBLISHING PACKAGE`,
      `Opportunity: ${activeOpp.title}`,
      `Organisation: ${activeOpp.organisationName}`,
      `Language: ${activeVersion.languageCode.toUpperCase()}`,
      `Location Target: ${activeVersion.locationLabel}`,
      `Status: ${activeVersion.status}`,
      `Official Source URL: ${activeOpp.sourceUrl || 'Not specified'}`,
      `Application URL: ${activeOpp.applicationUrl || 'Not specified'}`,
      `====================================================`,
      ``,
      `[HEADLINE]\n${activeVersion.shortHeadline}`,
      ``,
      `[INSTAGRAM CAPTION]\n${activeVersion.instagramCaption}`,
      ``,
      `[FACEBOOK DESCRIPTION]\n${activeVersion.facebookDescription}`,
      ``,
      `[YOUTUBE TITLE]\n${activeVersion.youtubeTitle}`,
      ``,
      `[YOUTUBE DESCRIPTION]\n${activeVersion.youtubeDescription}`,
      ``,
      `[WHATSAPP MESSAGE]\n${activeVersion.whatsappMessage}`,
      ``,
      `[TELEGRAM MESSAGE]\n${activeVersion.telegramMessage}`,
      ``,
      `[HASHTAGS (Rule/AI-generated relevant tags - not verified live trends)]\n${activeVersion.hashtags.join(' ')}`,
      ``,
      `[SEO KEYWORDS]\n${activeVersion.seoKeywords.join(', ')}`,
    ].join('\n');

    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aathi-package-${activeVersion.languageCode}-${activeOpp.id.slice(0, 8)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function submitDecision(decision: ApprovalRecord['decision']) {
    if (!activeOpp || !activeVersion) return;
    const checklistOk = checkFacts && checkNoExaggeration && checkAttribution;
    if (decision === 'approved' && !checklistOk) {
      setStatusNotice('Please confirm all 3 verification checkboxes before approving.');
      return;
    }
    await onRecordApproval(activeOpp.id, activeVersion.id, decision, approvalNotes, checklistOk);
    setStatusNotice(
      decision === 'approved'
        ? 'Version approved! You can now download the publishing package or open Poster Studio.'
        : `Decision recorded: ${decision}.`,
    );
    setApprovalNotes('');
  }

  const oppApprovals = approvals.filter((a) => a.opportunityId === activeOpp.id);

  return (
    <div className="space-y-6">
      {/* Selector Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Select Opportunity to Review & Approve
          </label>
          <select
            value={activeOpp.id}
            onChange={(e) => onSelectOpportunity(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold bg-white"
          >
            {opportunities.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title} ({STATUS_LABELS[o.workflowStatus][uiLang]})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {versionsForOpp.map((ver) => {
            const meta = getLanguageMeta(ver.languageCode);
            return (
              <button
                key={ver.id}
                type="button"
                onClick={() => setActiveLang(ver.languageCode)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                  activeVersion?.id === ver.id
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {meta.nameNative} ({meta.code.toUpperCase()})
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onOpenPosterStudio(activeOpp.id, activeVersion?.languageCode ?? 'en')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
          >
            <ImageIcon className="w-4 h-4" />
            Open Poster Studio
          </button>

          {onOpenPodcastStudio && (
            <button
              type="button"
              onClick={() => onOpenPodcastStudio(activeOpp.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              Create AI Podcast
            </button>
          )}
        </div>
      </div>

      {!activeVersion ? (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-sm text-amber-900">
          No generated content versions exist for this opportunity yet. Open it in Create Opportunity and click{' '}
          <strong>GENERATE CONTENT</strong>.
        </div>
      ) : (
        <>
          {/* Quality & Translation Warnings */}
          {activeVersion.qualityWarning && (
            <div
              className={`rounded-2xl p-4 flex items-start gap-3 text-xs border ${
                activeVersion.status === 'approved'
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}
            >
              <AlertTriangle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  activeVersion.status === 'approved' ? 'text-emerald-700' : 'text-amber-700'
                }`}
              />
              <div className="space-y-1">
                <p className="font-bold">
                  {activeVersion.status === 'approved'
                    ? 'Approved — Fact Notes'
                    : `Translation / Fact Review Warning (${activeVersion.translationConfidence.toUpperCase()})`}
                </p>
                <p>{activeVersion.qualityWarning}</p>
              </div>
            </div>
          )}

          {/* Manual Publishing Package Bar */}
          <div className="bg-slate-900 text-white rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-teal-300">
                Manual Export & Quick-Share Package (Live API publishing available in Publishing Centre)
              </p>
              <p className="text-xs text-slate-300">
                Download verified captions, export your poster, and post to your connected Aathi Connect profiles.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={downloadPublishingPackage}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download Text Package
              </button>
              <a
                href={AATHI_PROFILES.instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold"
              >
                IG ({AATHI_PROFILES.instagramHandle}) <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={AATHI_PROFILES.facebookUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold"
              >
                Facebook Page <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={AATHI_PROFILES.youtubeUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold"
              >
                YT ({AATHI_PROFILES.youtubeHandle}) <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={AATHI_PROFILES.telegramUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold"
              >
                Telegram <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Editable A-M Fields */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {CONTENT_FIELDS.map(({ key, label, rows }) => {
              const val = activeVersion[key];
              return (
                <div key={key} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-800">{label}</label>
                    <button
                      type="button"
                      onClick={() => copyText(key, val)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                    >
                      {copiedKey === key ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                  <textarea
                    rows={rows}
                    dir={activeLangMeta.isRtl ? 'rtl' : 'ltr'}
                    style={{ fontFamily: activeLangMeta.fontFamily }}
                    value={val}
                    onChange={(e) => handleFieldChange(key, e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs leading-relaxed focus:ring-2 focus:ring-teal-600 focus:outline-none"
                  />
                </div>
              );
            })}

            {/* J & K: Hashtags & SEO Keywords */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800">
                  J. Relevant Hashtags (Generated Relevant Tags — NOT Verified Live Trends)
                </label>
                <button
                  type="button"
                  onClick={() => copyText('hashtags', activeVersion.hashtags.join(' '))}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  {copiedKey === 'hashtags' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  Copy
                </button>
              </div>
              <input
                type="text"
                value={activeVersion.hashtags.join(' ')}
                onChange={(e) => handleTagsChange('hashtags', e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <p className="text-[11px] text-slate-500">
                Live platform trend feeds are not fetched automatically in Phase 1; edit or add manual tags as needed.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800">K. SEO-Friendly Keywords</label>
                <button
                  type="button"
                  onClick={() => copyText('seoKeywords', activeVersion.seoKeywords.join(', '))}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  {copiedKey === 'seoKeywords' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  Copy
                </button>
              </div>
              <input
                type="text"
                value={activeVersion.seoKeywords.join(', ')}
                onChange={(e) => handleTagsChange('seoKeywords', e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* Human Approval Gate */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-teal-700" />
                <h3 className="font-bold text-slate-900 text-sm">
                  Admin Preview & Mandatory Approval Gate
                </h3>
              </div>
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
                  STATUS_LABELS[activeVersion.status].badgeClass
                }`}
              >
                {STATUS_LABELS[activeVersion.status][uiLang]}
              </span>
            </div>

            <div className="space-y-2 text-xs text-slate-700">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checkFacts}
                  onChange={(e) => setCheckFacts(e.target.checked)}
                />
                <span>Dates, fees, eligibility, phone numbers, and official URLs are verified.</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checkNoExaggeration}
                  onChange={(e) => setCheckNoExaggeration(e.target.checked)}
                />
                <span>No exaggerated claims, fake urgency, or unverified promises are present.</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checkAttribution}
                  onChange={(e) => setCheckAttribution(e.target.checked)}
                />
                <span>Organisation name and original source attribution are clearly preserved.</span>
              </label>
            </div>

            <textarea
              rows={2}
              value={approvalNotes}
              onChange={(e) => setApprovalNotes(e.target.value)}
              placeholder="Optional reviewer note for audit log…"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />

            {statusNotice && (
              <p className="text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-xl p-2.5">
                {statusNotice}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => submitDecision('approved')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Approve {activeVersion.languageCode.toUpperCase()} Version
              </button>
              <button
                type="button"
                onClick={() => submitDecision('changes_requested')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold cursor-pointer"
              >
                Request Edits
              </button>
              <button
                type="button"
                onClick={() => submitDecision('rejected')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 text-xs font-bold cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
                Reject
              </button>
            </div>

            {oppApprovals.length > 0 && (
              <div className="border-t border-slate-100 pt-3 space-y-1.5">
                <p className="text-xs font-bold text-slate-700">Approval Audit History</p>
                {oppApprovals.slice(0, 5).map((a) => (
                  <p key={a.id} className="text-[11px] text-slate-500">
                    • <strong>{a.decision.toUpperCase()}</strong> by {a.reviewerLabel} at{' '}
                    {new Date(a.createdAt).toLocaleString()} {a.notes ? `— "${a.notes}"` : ''}
                  </p>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
