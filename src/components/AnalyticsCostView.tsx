import React from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Coins,
  ShieldCheck,
} from 'lucide-react';
import type {
  AiProviderSettings,
  AutomationLog,
  ContentVersion,
  Opportunity,
  PosterProject,
  PublishingJob,
  ResearchCandidate,
  ResearchRun,
  UsageStats,
  VideoProject,
} from '../types/studio';

interface AnalyticsCostViewProps {
  opportunities: Opportunity[];
  contentVersions: ContentVersion[];
  posters: PosterProject[];
  videoProjects: VideoProject[];
  publishingJobs: PublishingJob[];
  runs: ResearchRun[];
  candidates: ResearchCandidate[];
  automationLogs: AutomationLog[];
  aiSettings: AiProviderSettings;
  usage: UsageStats;
}

export const AnalyticsCostView: React.FC<AnalyticsCostViewProps> = ({
  opportunities,
  contentVersions,
  posters,
  videoProjects,
  publishingJobs,
  runs,
  candidates,
  automationLogs,
  aiSettings,
  usage,
}) => {
  const publishedJobs = publishingJobs.filter((j) => j.status === 'published');
  const failedJobs = publishingJobs.filter((j) => j.status === 'failed');
  const verifiedCandidates = candidates.filter((c) => c.verificationStatus === 'verified_source');
  const aiErrorCount = automationLogs.filter((l) => l.level === 'error').length;

  const platformBreakdown = (['instagram', 'facebook', 'youtube', 'telegram'] as const).map((plat) => ({
    platform: plat,
    published: publishingJobs.filter((j) => j.platform === plat && j.status === 'published').length,
    pending: publishingJobs.filter((j) => j.platform === plat && (j.status === 'pending' || j.status === 'approved' || j.status === 'scheduled')).length,
    failed: publishingJobs.filter((j) => j.platform === plat && j.status === 'failed').length,
  }));

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 to-emerald-900 p-6 text-white">
        <p className="text-xs uppercase tracking-wider text-emerald-300 font-semibold">
          Usage, Quotas & Free-First Cost Control
        </p>
        <h2 className="text-2xl font-bold mt-1">Analytics & Monthly Free-Tier Dashboard</h2>
        <p className="text-sm text-teal-100 mt-1">
          Transparent operational counts only — never fabricated reach statistics. Essential creation, posters,
          translation review, and templates work with ₹0 monthly spend.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">AI Generations / Translations</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{usage.aiGenerations}</p>
          <p className="text-xs text-slate-500 mt-1">
            Template fallbacks: {usage.templateGenerations} • Langs: {contentVersions.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Posters & Videos Produced</p>
          <p className="text-2xl font-bold text-teal-700 mt-1">
            {posters.length} / {videoProjects.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Exports: {usage.postersExported} PNGs • {usage.videosExported} videos
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Daily Discovery Verification</p>
          <p className="text-2xl font-bold text-indigo-700 mt-1">
            {verifiedCandidates.length} / {candidates.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Runs recorded: {runs.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Publishing Success vs Failed</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">
            {publishedJobs.length} / <span className="text-rose-600">{failedJobs.length}</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">AI/Automation errors logged: {aiErrorCount}</p>
        </div>
      </div>

      {/* Platform Breakdown */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <h3 className="font-bold text-slate-900 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-teal-700" /> Publishing Matrix Breakdown ({opportunities.length} opportunities)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {platformBreakdown.map((row) => (
            <div key={row.platform} className="rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-bold uppercase text-slate-700">{row.platform}</p>
              <div className="mt-2 space-y-1 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Published</span>
                  <strong className="text-emerald-700">{row.published}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Pending / Scheduled</span>
                  <strong className="text-amber-700">{row.pending}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Failed</span>
                  <strong className="text-rose-700">{row.failed}</strong>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Free-First Cost & Quota Guardrails */}
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-emerald-950 flex items-center gap-2">
            <Coins className="w-4 h-4 text-emerald-700" /> Mandatory Free-First Cost Control & Quotas
          </h3>
          <span className="inline-flex items-center gap-1 rounded-full bg-white border border-emerald-300 px-3 py-1 text-xs font-semibold text-emerald-800">
            <ShieldCheck className="w-3.5 h-3.5" /> Monthly Subscription Spend: ₹0 (Paid Upgrade Guarded)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-white border border-emerald-200 p-4 space-y-1">
            <p className="font-bold text-slate-900 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-teal-700" /> Groq API (Free Tier Limits)
            </p>
            <p className="text-slate-600">
              Model: <code>{aiSettings.contentModel}</code> • Status: {aiSettings.lastTestStatus || 'Active'}
            </p>
            <p className="text-slate-600">
              Last reported remaining requests:{' '}
              <strong>{aiSettings.lastRateLimit?.['x-ratelimit-remaining-requests'] ?? 'Run Test Groq to sample'}</strong>
            </p>
            <p className="text-slate-500">
              Free alternative when exhausted: Auto-fallback to Gemini Flash or offline local template generator.
            </p>
          </div>

          <div className="rounded-xl bg-white border border-emerald-200 p-4 space-y-1">
            <p className="font-bold text-slate-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" /> Infrastructure Stack (₹0/mo)
            </p>
            <p className="text-slate-600">
              • Hosting & Daily Cron: Vercel Hobby + GitHub Actions<br />
              • Database, Auth & Storage: Supabase Free Tier<br />
              • Poster & Video Rendering: Client-side HTML/SVG Canvas & WebM MediaRecorder (₹0)
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            No paid external video API, paid proxy, or paid translation service can ever be activated silently.
            Any future paid integration requires explicit admin review of cost, reason, and free alternative first.
          </span>
        </div>
      </div>
    </div>
  );
};
