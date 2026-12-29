import React, { useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  FilePlus2,
  Film,
  Image as ImageIcon,
  Languages,
  Radar,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { STATUS_LABELS } from '../data/uiStrings';
import type {
  ApprovalRecord,
  AutomationSettings,
  ContentVersion,
  Opportunity,
  PosterProject,
  PublishingJob,
  ResearchCandidate,
  ResearchRun,
  UILanguage,
  UsageStats,
  VideoProject,
} from '../types/studio';

interface DashboardViewProps {
  uiLang: UILanguage;
  opportunities: Opportunity[];
  contentVersions: ContentVersion[];
  posters: PosterProject[];
  videoProjects?: VideoProject[];
  publishingJobs?: PublishingJob[];
  approvals: ApprovalRecord[];
  researchRuns?: ResearchRun[];
  researchCandidates?: ResearchCandidate[];
  automationSettings?: AutomationSettings;
  usage: UsageStats;
  onRunDiscoveryNow?: () => Promise<void>;
  onNavigate: (tab: string, oppId?: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  uiLang,
  opportunities,
  contentVersions,
  posters,
  videoProjects = [],
  publishingJobs = [],
  approvals,
  researchRuns = [],
  researchCandidates = [],
  automationSettings,
  usage,
  onRunDiscoveryNow,
  onNavigate,
}) => {
  const [todayStr] = useState(() =>
    new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10),
  );
  const todayRuns = researchRuns.filter((r) => r.runDateIst === todayStr);
  const researchTopicsToday =
    todayRuns.reduce((sum, r) => sum + (r.candidatesFound || 0), 0) ||
    researchCandidates.filter((c) => c.createdAt.slice(0, 10) === todayStr).length;
  const verifiedOpportunities = researchCandidates.filter(
    (c) => c.verificationStatus === 'verified_source',
  ).length;
  const draftsGenerated = opportunities.filter(
    (o) => o.workflowStatus === 'draft' || o.workflowStatus === 'ai_generated',
  ).length;
  const pendingApproval = opportunities.filter(
    (o) =>
      o.workflowStatus === 'ai_generated' ||
      o.workflowStatus === 'translation_pending' ||
      o.workflowStatus === 'poster_ready' ||
      o.workflowStatus === 'awaiting_approval',
  ).length;
  const publishedPosts =
    publishingJobs.filter((j) => j.status === 'published').length ||
    opportunities.filter((o) => o.workflowStatus === 'published').length;
  const failedJobs = publishingJobs.filter((j) => j.status === 'failed').length;

  const cards = [
    {
      label: uiLang === 'ta' ? 'இன்றைய ஆய்வுத் தலைப்புகள்' : 'Research Topics Today',
      value: researchTopicsToday,
      icon: Radar,
      tone: 'text-cyan-700 bg-cyan-50',
      tab: 'research_results',
    },
    {
      label: uiLang === 'ta' ? 'சரிபார்க்கப்பட்ட வாய்ப்புகள்' : 'Verified Opportunities',
      value: verifiedOpportunities,
      icon: CheckCircle2,
      tone: 'text-emerald-700 bg-emerald-50',
      tab: 'research_results',
    },
    {
      label: uiLang === 'ta' ? 'புதிய வரைவுகள்' : 'New Drafts Generated',
      value: draftsGenerated,
      icon: FilePlus2,
      tone: 'text-slate-700 bg-slate-100',
      tab: 'library',
    },
    {
      label: uiLang === 'ta' ? 'சுவரொட்டிகள்' : 'Posters Generated',
      value: posters.length,
      icon: ImageIcon,
      tone: 'text-indigo-700 bg-indigo-50',
      tab: 'poster',
    },
    {
      label: uiLang === 'ta' ? 'வீடியோக்கள்' : 'Videos Generated',
      value: videoProjects.length,
      icon: Film,
      tone: 'text-purple-700 bg-purple-50',
      tab: 'videos',
    },
    {
      label: uiLang === 'ta' ? 'மொழிபெயர்ப்புகள்' : 'Translations Completed',
      value: contentVersions.length,
      icon: Languages,
      tone: 'text-sky-700 bg-sky-50',
      tab: 'translations',
    },
    {
      label: uiLang === 'ta' ? 'ஒப்புதல் நிலுவை' : 'Pending Approvals',
      value: pendingApproval,
      icon: ShieldAlert,
      tone: 'text-amber-700 bg-amber-50',
      tab: 'review',
    },
    {
      label: uiLang === 'ta' ? 'வெளியிடப்பட்டவை' : 'Published Posts',
      value: publishedPosts,
      icon: Sparkles,
      tone: 'text-green-700 bg-green-50',
      tab: 'publishing',
    },
    {
      label: uiLang === 'ta' ? 'தோல்வியடைந்த பணிகள்' : 'Failed Publishing Jobs',
      value: failedJobs,
      icon: XCircle,
      tone: 'text-rose-700 bg-rose-50',
      tab: 'error_logs',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-teal-700 via-teal-800 to-slate-900 text-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider bg-white/15 px-2.5 py-1 rounded-full">
              Groq AI Automation • 7:00 AM IST Cloud Discovery • 23 Languages • Approval Gated
            </span>
            <h2 className="text-xl sm:text-2xl font-bold">
              {uiLang === 'ta'
                ? 'ஆதி கனெக்ட் ஸ்டுடியோ — முழுமையான AI தானியங்கி தளம்'
                : 'Aathi Connect Studio — Maximum AI Automation Overview'}
            </h2>
            <p className="text-sm text-teal-100 max-w-2xl">
              {uiLang === 'ta'
                ? 'உங்கள் தகவலைச் சமர்ப்பிக்கவும் அல்லது தினசரி காலை 7:00 AM IST ஆய்வை இயக்குங்கள் — ஒப்புதலுக்குப் பின்னரே வெளியிடப்படும்.'
                : 'Mode 1 (Submit My Content) & Mode 2 (7:00 AM IST Cloud Daily Discovery) prepare accurate multilingual posts, posters, hashtags & verification reports — waiting for your 1-click approval.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('create')}
              className="inline-flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold px-4 py-2.5 rounded-xl text-xs shadow transition cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" />
              {uiLang === 'ta' ? 'என் தகவலைச் சமர்ப்பி' : 'Submit My Content'}
            </button>
            {onRunDiscoveryNow && (
              <button
                type="button"
                onClick={() => void onRunDiscoveryNow()}
                className="inline-flex items-center justify-center gap-2 bg-white/15 hover:bg-white/25 text-white font-semibold px-4 py-2.5 rounded-xl text-xs transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                Run Daily Discovery Now
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('groq_settings')}
              className="inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white font-semibold px-3.5 py-2.5 rounded-xl text-xs transition cursor-pointer"
            >
              <Cpu className="w-4 h-4" /> Groq Settings
            </button>
          </div>
        </div>
      </div>

      {/* 9-Card Operational KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.label}
              type="button"
              onClick={() => onNavigate(c.tab)}
              className="text-left bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-start justify-between gap-2 hover:border-teal-400 transition cursor-pointer"
            >
              <div>
                <p className="text-[11px] font-medium text-slate-500">{c.label}</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{c.value}</p>
              </div>
              <div className={`p-2 rounded-xl shrink-0 ${c.tone}`}>
                <Icon className="w-4 h-4" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Recent Opportunities & Scheduler Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900">
              {uiLang === 'ta' ? 'சமீபத்திய வாய்ப்புகள்' : 'Recent Opportunities & Pending Approval Queue'}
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
                No announcements created yet. Submit your content or run Daily Discovery to fetch official schemes & courses.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('create')}
                className="inline-flex items-center gap-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" /> Create First Opportunity
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {opportunities.slice(0, 6).map((opp) => {
                const st = STATUS_LABELS[opp.workflowStatus];
                return (
                  <div
                    key={opp.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-900 truncate">{opp.title}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {opp.organisationName} • {opp.applicationDeadline || 'No deadline set'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${st.badgeClass}`}
                      >
                        {st[uiLang]}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate('review', opp.id)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
                      >
                        Approval
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('poster', opp.id)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 cursor-pointer"
                      >
                        Poster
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
            {uiLang === 'ta' ? 'தானியங்கி & இலவச பயன்பாடு' : 'Automation & Free-First Status'}
          </h3>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
            <p className="font-semibold text-slate-800">
              Daily Discovery ({automationSettings?.scheduleTimeIst ?? '07:00'} IST):{' '}
              <span className={automationSettings?.paused ? 'text-amber-700' : 'text-emerald-700'}>
                {automationSettings?.paused ? 'Paused' : 'Active'}
              </span>
            </p>
            <p className="text-slate-500">
              Cloud scheduled • Does not require local browser or PC running.
            </p>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-600">AI Calls (Groq / Gemini)</span>
              <span className="font-bold text-slate-900">{usage.aiGenerations}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-600">Template Generations (₹0)</span>
              <span className="font-bold text-slate-900">{usage.templateGenerations}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-600">Posters / Videos Exported</span>
              <span className="font-bold text-slate-900">
                {usage.postersExported} / {usage.videosExported ?? 0}
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-600">Approval Audit Decisions</span>
              <span className="font-bold text-slate-900">{approvals.length}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="w-full rounded-xl border border-slate-300 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Open Analytics & Cost Control →
          </button>
        </div>
      </div>
    </div>
  );
};
