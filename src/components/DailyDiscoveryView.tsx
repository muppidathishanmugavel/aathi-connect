import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  PauseCircle,
  PlayCircle,
  Plus,
  Radar,
  RefreshCw,
  Rss,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  AutomationSettings,
  ResearchCandidate,
  ResearchEvidence,
  ResearchRun,
  ResearchSource,
} from '../types/studio';

interface DailyDiscoveryViewProps {
  viewMode: 'discovery' | 'results';
  isOnline: boolean;
  automationSettings: AutomationSettings;
  sources: ResearchSource[];
  runs: ResearchRun[];
  candidates: ResearchCandidate[];
  evidence: ResearchEvidence[];
  onRunDiscoveryNow: () => Promise<void>;
  onTogglePause: (paused: boolean) => Promise<void>;
  onSaveSource: (source: ResearchSource) => Promise<void>;
  onDeleteSource?: (id: string) => Promise<void>;
  onRestoreDefaultSources?: () => Promise<void>;
  onOpenOpportunityInReview: (opportunityId: string) => void;
}

export const DailyDiscoveryView: React.FC<DailyDiscoveryViewProps> = ({
  viewMode,
  isOnline,
  automationSettings,
  sources,
  runs,
  candidates,
  evidence,
  onRunDiscoveryNow,
  onTogglePause,
  onSaveSource,
  onDeleteSource,
  onRestoreDefaultSources,
  onOpenOpportunityInReview,
}) => {
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string>('all');
  const [newSrcName, setNewSrcName] = useState('');
  const [newSrcFeedUrl, setNewSrcFeedUrl] = useState('');
  const [newSrcHomeUrl, setNewSrcHomeUrl] = useState('');
  const [newSrcCategory, setNewSrcCategory] = useState('Government Schemes');
  const [newSrcState, setNewSrcState] = useState('');

  const visibleCandidates =
    selectedRunId === 'all'
      ? candidates
      : candidates.filter((c) => c.runId === selectedRunId);
  const latestRun = runs[0] ?? null;

  async function handleRunNow() {
    setErr(null);
    setMsg(null);
    setRunning(true);
    try {
      await onRunDiscoveryNow();
      setMsg('Daily Discovery completed! Verified drafts (if any new items matched) are saved as Pending Approval.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Discovery run failed.');
    } finally {
      setRunning(false);
    }
  }

  async function handleAddSource(e: React.FormEvent) {
    e.preventDefault();
    if (!newSrcName.trim() || !newSrcFeedUrl.trim()) return;
    const src: ResearchSource = {
      id: crypto.randomUUID(),
      name: newSrcName.trim(),
      sourceKind: 'rss',
      category: newSrcCategory,
      feedUrl: newSrcFeedUrl.trim(),
      homepageUrl: newSrcHomeUrl.trim() || newSrcFeedUrl.trim(),
      scope: newSrcState.trim() ? 'state' : 'all_india',
      stateName: newSrcState.trim() || null,
      defaultLanguages: newSrcState.trim() === 'Tamil Nadu' ? ['ta', 'en'] : ['en', 'ta'],
      isPermitted: true,
      isActive: true,
      notes: 'Added by admin (permitted official RSS/Atom feed)',
    };
    await onSaveSource(src);
    setNewSrcName('');
    setNewSrcFeedUrl('');
    setNewSrcHomeUrl('');
    setNewSrcState('');
    setMsg(`Added permitted research feed "${src.name}".`);
  }

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="rounded-2xl bg-gradient-to-r from-teal-900 via-emerald-900 to-slate-900 p-6 text-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-emerald-300 font-semibold">
              Mode 2 • Automated 7:00 AM IST Research Engine
            </p>
            <h2 className="text-2xl font-bold mt-1">
              {viewMode === 'discovery'
                ? 'Daily Discovery & Permitted Sources'
                : 'Daily Research Results & Verification Report'}
            </h2>
            <p className="text-sm text-teal-100 mt-1 max-w-2xl">
              Checks permitted official Indian government & education RSS/Atom feeds daily at 07:00 AM IST,
              verifies source URLs and freshness, deduplicates existing items, and saves drafts as Pending Approval.
              Never fabricates search volume or auto-publishes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void onTogglePause(!automationSettings.paused)}
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-semibold hover:bg-white/25"
            >
              {automationSettings.paused ? (
                <>
                  <PlayCircle className="w-4 h-4 text-emerald-300" /> Resume Automation
                </>
              ) : (
                <>
                  <PauseCircle className="w-4 h-4 text-amber-300" /> Pause Automation
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleRunNow()}
              disabled={running || !isOnline}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 text-slate-950 px-4 py-2 text-xs font-bold hover:bg-amber-300 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${running ? 'animate-spin' : ''}`} />
              {running ? 'Running Discovery…' : 'Run Daily Discovery Now'}
            </button>
          </div>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {err}
        </div>
      )}

      {/* Recent Runs Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Latest Run Status</p>
          <p className="text-lg font-bold text-slate-900 mt-1">
            {latestRun ? latestRun.status.replace(/_/g, ' ').toUpperCase() : 'NO RUNS YET'}
          </p>
          <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            {latestRun ? new Date(latestRun.startedAt).toLocaleString() : 'Schedule: 7:00 AM IST'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Sources / Candidates</p>
          <p className="text-lg font-bold text-slate-900 mt-1">
            {latestRun?.sourcesChecked ?? sources.filter((s) => s.isActive).length} feeds /{' '}
            {latestRun?.candidatesFound ?? 0} found
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Duplicates skipped: {latestRun?.duplicatesSkipped ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Verified / Drafts Created</p>
          <p className="text-lg font-bold text-emerald-700 mt-1">
            {latestRun?.verifiedCount ?? 0} verified • {latestRun?.draftsCreated ?? 0} drafts
          </p>
          <p className="text-xs text-slate-500 mt-1">All drafts require human approval</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Filter by Run</p>
          <select
            value={selectedRunId}
            onChange={(e) => setSelectedRunId(e.target.value)}
            className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs bg-white"
          >
            <option value="all">All Recorded Runs ({candidates.length} candidates)</option>
            {runs.map((r) => (
              <option key={r.id} value={r.id}>
                {r.runDateIst} IST • {r.status} ({r.candidatesFound})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Discovery Tab: Permitted Sources Manager */}
      {viewMode === 'discovery' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Rss className="w-4 h-4 text-teal-700" /> Permitted Official Research Feeds ({sources.length})
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {onRestoreDefaultSources && (
                <button
                  type="button"
                  onClick={() => void onRestoreDefaultSources()}
                  className="rounded-lg border border-teal-300 bg-teal-50 text-teal-800 px-3 py-1 text-xs font-semibold hover:bg-teal-100"
                >
                  Sync Verified Indian Feeds
                </button>
              )}
              <span className="text-xs text-slate-500">
                Only official RSS / Atom / JSON feeds — no prohibited scraping
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {sources.map((src) => (
              <div
                key={src.id}
                className="rounded-xl border border-slate-200 p-4 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-slate-900 truncate">{src.name}</p>
                  <p className="text-xs text-slate-500 truncate mt-0.5">{src.feedUrl}</p>
                  <div className="flex flex-wrap gap-2 mt-2 text-[11px]">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">
                      {src.category}
                    </span>
                    <span className="rounded-full bg-teal-50 px-2 py-0.5 text-teal-800">
                      {src.stateName || 'All India'}
                    </span>
                    {src.lastStatus && (
                      <span
                        className={`rounded-full px-2 py-0.5 ${
                          src.lastStatus === 'HTTP 200'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {src.lastStatus}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void onSaveSource({ ...src, isActive: !src.isActive })}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      src.isActive
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {src.isActive ? 'Active' : 'Disabled'}
                  </button>
                  {onDeleteSource && (
                    <button
                      type="button"
                      onClick={() => void onDeleteSource(src.id)}
                      title="Remove feed"
                      className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddSource} className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Add Permitted RSS / Atom Feed
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
              <input
                value={newSrcName}
                onChange={(e) => setNewSrcName(e.target.value)}
                placeholder="Source name (e.g. AICTE News RSS)"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs md:col-span-2"
              />
              <input
                value={newSrcFeedUrl}
                onChange={(e) => setNewSrcFeedUrl(e.target.value)}
                placeholder="https://.../rss.xml"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs md:col-span-2"
              />
              <input
                value={newSrcState}
                onChange={(e) => setNewSrcState(e.target.value)}
                placeholder="State (optional, else All India)"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={newSrcCategory}
                onChange={(e) => setNewSrcCategory(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                <option>Government Schemes</option>
                <option>Internships & Apprenticeships</option>
                <option>Job Recruitment</option>
                <option>Scholarships</option>
                <option>Skill Development</option>
                <option>Free Online Courses</option>
                <option>Youth Programmes</option>
              </select>
              <button
                type="submit"
                className="rounded-xl bg-teal-700 text-white px-4 py-2 text-xs font-semibold hover:bg-teal-800"
              >
                Add Official Feed
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Research Results & Evidence Matrix (Visible on both tabs, primary on results) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Radar className="w-4 h-4 text-teal-700" /> Discovered Opportunities & Verification Evidence
          </h3>
          <span className="text-xs text-slate-500">
            Measured HTTP/date signals are strictly separated from AI usefulness estimates
          </span>
        </div>

        {visibleCandidates.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600">
            No candidates recorded for this selection yet. Click <strong>Run Daily Discovery Now</strong> above to check permitted official feeds.
          </div>
        ) : (
          <div className="space-y-3">
            {visibleCandidates.map((cand) => {
              const ev = evidence.find((x) => x.candidateId === cand.id);
              const measuredReachable = Boolean(cand.measuredSignals?.url_reachable);
              const measuredHttp = cand.measuredSignals?.http_status ?? ev?.httpStatus ?? '—';
              const aiEst = cand.aiEstimates?.public_usefulness_estimate ?? cand.overallScore;

              return (
                <div
                  key={cand.id}
                  className="rounded-xl border border-slate-200 p-4 space-y-3 hover:border-teal-300 transition"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 max-w-3xl">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
                          {cand.category}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            cand.verificationStatus === 'verified_source'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          <ShieldCheck className="w-3 h-3 inline mr-1" />
                          {cand.verificationStatus.replace(/_/g, ' ')}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          Overall: {cand.overallScore}/100
                        </span>
                      </div>
                      <h4 className="font-bold text-slate-900">{cand.title}</h4>
                      <p className="text-xs text-slate-600">{cand.whyUseful}</p>
                    </div>

                    <div className="flex flex-col items-end gap-2 shrink-0">
                      {cand.opportunityId && (
                        <button
                          type="button"
                          onClick={() => onOpenOpportunityInReview(cand.opportunityId!)}
                          className="rounded-xl bg-teal-700 text-white px-3.5 py-2 text-xs font-semibold hover:bg-teal-800"
                        >
                          Review Draft & Approve
                        </button>
                      )}
                      <a
                        href={cand.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-teal-700 hover:underline"
                      >
                        Official Source <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>

                  {/* Measured vs AI Estimate distinction */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3">
                      <p className="font-semibold text-emerald-900">
                        Measured Source Signals (Verified)
                      </p>
                      <p className="text-emerald-800 mt-1">
                        URL Reachable: <strong>{measuredReachable ? 'Yes' : 'Unconfirmed'}</strong> • HTTP:{' '}
                        <strong>{String(measuredHttp)}</strong> • Published:{' '}
                        <strong>{cand.publicationDate || 'Feed metadata'}</strong>
                      </p>
                      {ev?.excerpt && (
                        <p className="text-[11px] text-emerald-800/80 mt-1 line-clamp-2">
                          Excerpt: {ev.excerpt}
                        </p>
                      )}
                    </div>
                    <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3">
                      <p className="font-semibold text-indigo-900">
                        AI Estimated Relevance (Not Search Volume)
                      </p>
                      <p className="text-indigo-800 mt-1">
                        Usefulness Estimate: <strong>{String(aiEst)}/100</strong> • Locations:{' '}
                        <strong>{cand.applicableLocations.join(', ')}</strong> • Languages:{' '}
                        <strong>{cand.suggestedLanguages.join(', ')}</strong>
                      </p>
                      {cand.suggestedHashtags.length > 0 && (
                        <p className="text-[11px] text-indigo-800 mt-1">
                          {cand.suggestedHashtags.slice(0, 6).join(' ')}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {latestRun?.reportMarkdown && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-2">
          <h3 className="text-sm font-bold text-slate-900">Latest Daily Research Report (Markdown)</h3>
          <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-700 font-sans">
            {latestRun.reportMarkdown}
          </pre>
        </div>
      )}
    </div>
  );
};
