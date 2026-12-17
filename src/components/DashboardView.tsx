import React from 'react';
import {
  CheckCircle2,
  FilePlus2,
  FileText,
  Globe2,
  Image as ImageIcon,
  Layers,
  MapPin,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { STATUS_LABELS } from '../data/uiStrings';
import type {
  ApprovalRecord,
  ContentVersion,
  Opportunity,
  PosterProject,
  UILanguage,
  UsageStats,
} from '../types/studio';

interface DashboardViewProps {
  uiLang: UILanguage;
  opportunities: Opportunity[];
  contentVersions: ContentVersion[];
  posters: PosterProject[];
  approvals: ApprovalRecord[];
  usage: UsageStats;
  onNavigate: (
    tab:
      | 'create'
      | 'translations'
      | 'locations'
      | 'hashtags'
      | 'review'
      | 'poster'
      | 'videos'
      | 'publishing'
      | 'calendar'
      | 'policy'
      | 'library'
      | 'settings',
    oppId?: string,
  ) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  uiLang,
  opportunities,
  contentVersions,
  posters,
  approvals,
  usage,
  onNavigate,
}) => {
  const drafts = opportunities.filter((o) => o.workflowStatus === 'draft').length;
  const pendingReview = opportunities.filter(
    (o) =>
      o.workflowStatus === 'ai_generated' ||
      o.workflowStatus === 'translation_pending' ||
      o.workflowStatus === 'poster_ready' ||
      o.workflowStatus === 'awaiting_approval',
  ).length;
  const approvedCount = opportunities.filter((o) => o.workflowStatus === 'approved').length;
  const publishedCount = opportunities.filter((o) => o.workflowStatus === 'published').length;
  const failedCount = opportunities.filter((o) => o.workflowStatus === 'failed').length;
  const languagesUsed = new Set(contentVersions.map((c) => c.languageCode)).size;
  const statesCovered = new Set(opportunities.map((o) => o.selectedStateCode).filter(Boolean)).size;

  const cards = [
    {
      label: uiLang === 'ta' ? 'மொத்த அறிவிப்புகள்' : 'Total Announcements',
      value: opportunities.length,
      icon: Layers,
      tone: 'text-teal-700 bg-teal-50',
    },
    {
      label: uiLang === 'ta' ? 'வரைவுகள்' : 'Drafts',
      value: drafts,
      icon: FileText,
      tone: 'text-slate-700 bg-slate-100',
    },
    {
      label: uiLang === 'ta' ? 'மறுஆய்வு / ஒப்புதல் நிலுவை' : 'Pending Review / Approval',
      value: pendingReview,
      icon: ShieldAlert,
      tone: 'text-amber-700 bg-amber-50',
    },
    {
      label: uiLang === 'ta' ? 'அங்கீகரிக்கப்பட்டவை' : 'Approved Posts',
      value: approvedCount,
      icon: CheckCircle2,
      tone: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: uiLang === 'ta' ? 'வெளியிடப்பட்டவை' : 'Published / Exported',
      value: publishedCount,
      icon: Sparkles,
      tone: 'text-green-700 bg-green-50',
    },
    {
      label: uiLang === 'ta' ? 'சுவரொட்டிகள்' : 'Saved Posters',
      value: posters.length,
      icon: ImageIcon,
      tone: 'text-indigo-700 bg-indigo-50',
    },
    {
      label: uiLang === 'ta' ? 'பயன்படுத்திய மொழிகள்' : 'Languages Used',
      value: languagesUsed,
      icon: Globe2,
      tone: 'text-sky-700 bg-sky-50',
    },
    {
      label: uiLang === 'ta' ? 'மாநிலங்கள் / பகுதிகள்' : 'States Covered',
      value: statesCovered,
      icon: MapPin,
      tone: 'text-orange-700 bg-orange-50',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-teal-700 to-teal-900 text-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider bg-white/15 px-2.5 py-1 rounded-full">
              Phases 1–5 Complete • 23 Languages • Posters • Video • Publishing & Compliance
            </span>
            <h2 className="text-xl sm:text-2xl font-bold">
              {uiLang === 'ta'
                ? 'ஆதி கனெக்ட் ஸ்டுடியோவிற்கு வரவேற்கிறோம்'
                : 'Turn Verified Opportunities into Ready-to-Share Posters & Posts'}
            </h2>
            <p className="text-sm text-teal-100 max-w-2xl">
              {uiLang === 'ta'
                ? 'அரசு திட்டங்கள், வேலைவாய்ப்புகள், இலவசப் பயிற்சிகள் மற்றும் கல்வி உதவிகளை தமிழ் & ஆங்கிலத்தில் உருவாக்கி, சரிபார்த்து பகிரவும்.'
                : 'Enter manual opportunity details or upload PDFs, generate accurate Tamil & English posts, design downloadable posters, and approve every item before sharing.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('create')}
            className="inline-flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold px-4 py-3 rounded-xl text-sm shrink-0 shadow transition cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            {uiLang === 'ta' ? 'புதிய தகவல் சேர்க்க' : 'New Opportunity'}
          </button>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-start justify-between gap-2"
            >
              <div>
                <p className="text-xs font-medium text-slate-500">{c.label}</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{c.value}</p>
              </div>
              <div className={`p-2.5 rounded-xl ${c.tone}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Free-First Usage & Recent Items */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900">
              {uiLang === 'ta' ? 'சமீபத்திய வாய்ப்புகள்' : 'Recent Opportunities'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
            >
              {uiLang === 'ta' ? 'அனைத்தையும் காண்க' : 'View Library →'}
            </button>
          </div>

          {opportunities.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center space-y-3">
              <p className="text-sm text-slate-600">
                {uiLang === 'ta'
                  ? 'இன்னும் எந்தத் தகவலும் சேர்க்கப்படவில்லை. தொடங்க புதிய வாய்ப்பை உருவாக்கவும்.'
                  : 'No announcements created yet. Start by entering an opportunity or loading the built-in test sample.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('create')}
                className="inline-flex items-center gap-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
                {uiLang === 'ta' ? 'இப்போது உருவாக்கவும்' : 'Create First Opportunity'}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {opportunities.slice(0, 5).map((opp) => {
                const st = STATUS_LABELS[opp.workflowStatus];
                return (
                  <div key={opp.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-900 truncate">{opp.title}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {opp.organisationName} • {opp.applicationDeadline || 'No deadline set'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${st.badgeClass}`}>
                        {st[uiLang]}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate('review', opp.id)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
                      >
                        {uiLang === 'ta' ? 'பார்வை' : 'Review'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('poster', opp.id)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 cursor-pointer"
                      >
                        {uiLang === 'ta' ? 'சுவரொட்டி' : 'Poster'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h3 className="font-bold text-slate-900">
            {uiLang === 'ta' ? 'இலவச பயன்பாட்டு அளவீடு' : 'Free-First Usage Monitor'}
          </h3>
          <p className="text-xs text-slate-500">
            Essential template generation, Tamil/English posters, and IndexedDB storage require zero paid subscriptions.
          </p>
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-600">Free Template Generations</span>
              <span className="font-bold text-slate-900">{usage.templateGenerations}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-600">Edge AI Calls (Optional)</span>
              <span className="font-bold text-slate-900">{usage.aiGenerations}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-600">Posters Exported (PNG/JPG)</span>
              <span className="font-bold text-slate-900">{usage.postersExported}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-600">Videos Exported (Browser)</span>
              <span className="font-bold text-slate-900">{usage.videosExported ?? 0}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-600">Documents Parsed (PDF/TXT)</span>
              <span className="font-bold text-slate-900">{usage.documentsParsed}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-600">Approval Audit Decisions</span>
              <span className="font-bold text-slate-900">{approvals.length}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-600">Publishing Failures</span>
              <span className="font-bold text-slate-900">{failedCount}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
