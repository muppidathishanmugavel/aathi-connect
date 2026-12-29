import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Clock,
  Cloud,
  HardDrive,
  PauseCircle,
  PlayCircle,
  Trash2,
} from 'lucide-react';
import { CORE_LANGUAGE_CODES, CORE_LANGUAGES } from '../data/indianLanguages';
import { automationService } from '../lib/automationService';
import {
  emitStudioNotification,
  getNotificationPermission,
  requestBrowserNotificationPermission,
} from '../lib/notifications';
import type {
  AuthMode,
  AutomationSettings,
  LanguageCode,
  StorageCleanupSummary,
  StorageUsageSnapshot,
} from '../types/studio';

interface AutomationSettingsViewProps {
  authMode: AuthMode;
  automationSettings: AutomationSettings;
  onSaveAutomationSettings: (next: AutomationSettings) => Promise<void>;
  onRunDiscoveryNow: () => Promise<void>;
}

export const AutomationSettingsView: React.FC<AutomationSettingsViewProps> = ({
  authMode,
  automationSettings,
  onSaveAutomationSettings,
  onRunDiscoveryNow,
}) => {
  const [form, setForm] = useState<AutomationSettings>(automationSettings);
  const [notifPerm, setNotifPerm] = useState(getNotificationPermission());
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cleanupBusy, setCleanupBusy] = useState(false);
  const [storageUsage, setStorageUsage] = useState<StorageUsageSnapshot | null>(null);
  const [lastCleanup, setLastCleanup] = useState<StorageCleanupSummary | null>(
    automationSettings.lastCleanupSummary ?? null,
  );

  useEffect(() => {
    if (authMode !== 'supabase') return;
    void automationService.fetchStorageUsageStatus().then((res) => {
      if (!res) return;
      setStorageUsage(res.usage);
      if (res.lastCleanupSummary) setLastCleanup(res.lastCleanupSummary);
    });
  }, [authMode]);

  async function handleRunCleanupNow() {
    setCleanupBusy(true);
    setNotice(null);
    try {
      const res = await automationService.runStorageCleanupNow({
        retentionDays: form.retentionDays ?? 30,
        quotaLimitGb: form.storageQuotaLimitGb ?? 4.5,
      });
      setStorageUsage(res.usage);
      setLastCleanup(res.cleanup);
      await onSaveAutomationSettings({
        ...form,
        lastCleanupAt: res.cleanup.ranAt,
        lastCleanupSummary: res.cleanup,
        updatedAt: new Date().toISOString(),
      });
      setNotice(
        `Storage cleanup complete: freed ${res.cleanup.freedMb} MB (${res.cleanup.deletedStorageFiles} file(s), ${res.cleanup.deletedPosters} poster(s), ${res.cleanup.deletedVideos} video(s), ${res.cleanup.deletedPodcasts} podcast(s), ${res.cleanup.deletedOpportunities} old item(s)).`,
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Storage cleanup failed.');
    } finally {
      setCleanupBusy(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await onSaveAutomationSettings({ ...form, updatedAt: new Date().toISOString() });
      setNotice('Saved Automation Settings cleanly.');
    } finally {
      setBusy(false);
    }
  }

  function toggleLang(code: LanguageCode) {
    setForm((prev) => {
      const exists = prev.autoTranslateLanguages.includes(code);
      const next = exists
        ? prev.autoTranslateLanguages.filter((c) => c !== code)
        : [...prev.autoTranslateLanguages, code];
      return { ...prev, autoTranslateLanguages: next.length ? next : ['en'] };
    });
  }

  async function handleEnableNotifications() {
    const res = await requestBrowserNotificationPermission();
    setNotifPerm(res);
    if (res === 'granted') {
      await emitStudioNotification({
        category: 'system',
        title: 'Aathi Connect Studio Notifications Active',
        body: 'You will be notified when Daily Discovery prepares new pending-approval drafts.',
        actionTab: 'research_results',
        mode: authMode,
      });
      setNotice('Browser notifications enabled and test notification dispatched.');
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 to-teal-900 p-6 text-white">
        <p className="text-xs uppercase tracking-wider text-emerald-300 font-semibold">
          Cloud Scheduler • Asia/Kolkata (IST)
        </p>
        <h2 className="text-2xl font-bold mt-1">Automation & Notification Settings</h2>
        <p className="text-sm text-teal-100 mt-1">
          Daily automation executes in the cloud (Supabase Cron / Vercel Cron / GitHub Actions) at 7:00 AM IST —
          never depends on your computer being switched on or Antigravity running.
        </p>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
        </div>
      )}

      <form onSubmit={handleSave} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <Clock className="w-5 h-5 text-teal-700" />
            <div>
              <h3 className="font-bold text-slate-900">Daily 7:00 AM IST Schedule</h3>
              <p className="text-xs text-slate-500">
                Status:{' '}
                <strong className={form.paused ? 'text-amber-700' : 'text-emerald-700'}>
                  {form.paused ? 'Paused' : 'Active'}
                </strong>{' '}
                {form.lastScheduledRunAt
                  ? `• Last run: ${new Date(form.lastScheduledRunAt).toLocaleString()}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, paused: !p.paused }))}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                form.paused
                  ? 'bg-emerald-700 text-white'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {form.paused ? <PlayCircle className="w-4 h-4" /> : <PauseCircle className="w-4 h-4" />}
              {form.paused ? 'Resume Schedule' : 'Pause Schedule'}
            </button>
            <button
              type="button"
              onClick={() => void onRunDiscoveryNow()}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Manual Run Now
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block text-xs font-medium text-slate-700">
            Schedule Time (Asia/Kolkata)
            <input
              type="text"
              value={form.scheduleTimeIst}
              onChange={(e) => setForm((p) => ({ ...p, scheduleTimeIst: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700">
            Max Candidates Inspected / Day
            <input
              type="number"
              min={1}
              max={40}
              value={form.maxDailyCandidates}
              onChange={(e) => setForm((p) => ({ ...p, maxDailyCandidates: Number(e.target.value) || 15 }))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700">
            Max Pending Drafts Created / Day
            <input
              type="number"
              min={1}
              max={15}
              value={form.maxDailyDrafts}
              onChange={(e) => setForm((p) => ({ ...p, maxDailyDrafts: Number(e.target.value) || 5 }))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
        </div>

        <div>
          <p className="text-xs font-semibold text-slate-700 mb-2">
            Auto-Generate Draft Languages (Preserves Core 6 option)
          </p>
          <div className="flex flex-wrap gap-2">
            {CORE_LANGUAGES.map((l) => {
              const active = form.autoTranslateLanguages.includes(l.code);
              return (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => toggleLang(l.code)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold border ${
                    active
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {l.nameEn} ({l.nameNative})
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, autoTranslateLanguages: [...CORE_LANGUAGE_CODES] }))}
              className="rounded-xl px-3 py-1.5 text-xs font-semibold border border-indigo-200 bg-indigo-50 text-indigo-800"
            >
              Select Core 6
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3">
            <input
              type="checkbox"
              checked={form.dailyDiscoveryEnabled}
              onChange={(e) => setForm((p) => ({ ...p, dailyDiscoveryEnabled: e.target.checked }))}
              className="h-4 w-4 accent-teal-700"
            />
            Enable Daily 7:00 AM IST Discovery
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3">
            <input
              type="checkbox"
              checked={form.autoGeneratePosters}
              onChange={(e) => setForm((p) => ({ ...p, autoGeneratePosters: e.target.checked }))}
              className="h-4 w-4 accent-teal-700"
            />
            Auto-create Poster Template drafts for discovered opportunities
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3">
            <input
              type="checkbox"
              checked={form.notifyOnCompletion}
              onChange={(e) => setForm((p) => ({ ...p, notifyOnCompletion: e.target.checked }))}
              className="h-4 w-4 accent-teal-700"
            />
            Create in-app / PWA notification on Daily Discovery completion
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3">
            <input
              type="checkbox"
              checked={form.notifyOnFailure}
              onChange={(e) => setForm((p) => ({ ...p, notifyOnFailure: e.target.checked }))}
              className="h-4 w-4 accent-teal-700"
            />
            Notify admin on AI quota, translation, or publishing failures
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-teal-700 text-white px-5 py-2.5 text-sm font-semibold hover:bg-teal-800 disabled:opacity-50"
          >
            Save Automation Settings
          </button>
        </div>
      </form>

      {/* 30-Day Content Retention & 4.5 GB Supabase Storage Guard */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <HardDrive className="w-5 h-5 text-teal-700" />
            <div>
              <h3 className="font-bold text-slate-900">
                30-Day Auto-Cleanup & {form.storageQuotaLimitGb ?? 4.5} GB Supabase Storage Guard
              </h3>
              <p className="text-xs text-slate-500">
                Automatically deletes saved posters, videos, podcasts, uploaded docs & old drafts after{' '}
                <strong>{form.retentionDays ?? 30} days</strong>, and deletes oldest files first if storage reaches{' '}
                <strong>{form.storageQuotaLimitGb ?? 4.5} GB</strong>. Runs daily in the cloud at 7:00 AM IST.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={cleanupBusy}
            onClick={() => void handleRunCleanupNow()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            {cleanupBusy ? 'Cleaning Storage…' : 'Check Usage & Clean Now'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block text-xs font-medium text-slate-700">
            Delete Saved Media & Content After (Days)
            <input
              type="number"
              min={1}
              max={365}
              value={form.retentionDays ?? 30}
              onChange={(e) =>
                setForm((p) => ({ ...p, retentionDays: Math.max(1, Number(e.target.value) || 30) }))
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700">
            Delete Oldest Files When Storage Reaches (GB)
            <input
              type="number"
              min={0.5}
              max={50}
              step={0.1}
              value={form.storageQuotaLimitGb ?? 4.5}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  storageQuotaLimitGb: Math.max(0.5, Number(e.target.value) || 4.5),
                }))
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-700 self-end">
            <input
              type="checkbox"
              checked={form.storageAutoCleanupEnabled !== false}
              onChange={(e) =>
                setForm((p) => ({ ...p, storageAutoCleanupEnabled: e.target.checked }))
              }
              className="h-4 w-4 accent-teal-700"
            />
            Auto-run daily in Supabase Cloud
          </label>
        </div>

        {storageUsage && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between font-semibold text-slate-800">
              <span>
                Supabase Storage Used: {storageUsage.totalMb} MB ({storageUsage.totalGb} GB) /{' '}
                {storageUsage.quotaLimitGb} GB
              </span>
              <span>
                {storageUsage.quotaPct}% ({storageUsage.objectCount} file(s))
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
              <div
                style={{ width: `${Math.min(100, storageUsage.quotaPct)}%` }}
                className={`h-full transition-all ${
                  storageUsage.quotaPct >= 85
                    ? 'bg-rose-600'
                    : storageUsage.quotaPct >= 60
                      ? 'bg-amber-500'
                      : 'bg-teal-600'
                }`}
              />
            </div>
          </div>
        )}

        {lastCleanup && (
          <p className="text-xs text-slate-600 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
            Last cleanup ({new Date(lastCleanup.ranAt).toLocaleString()}): freed{' '}
            <strong>{lastCleanup.freedMb} MB</strong> • {lastCleanup.deletedStorageFiles} storage file(s),{' '}
            {lastCleanup.deletedPosters} poster(s), {lastCleanup.deletedVideos} video(s),{' '}
            {lastCleanup.deletedPodcasts} podcast(s), {lastCleanup.deletedOpportunities} old content item(s).
          </p>
        )}
      </div>

      {/* Browser Push & In-App Notification Controls + Cloud Cron Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <Bell className="w-4 h-4 text-teal-700" /> Device & PWA Notifications
          </h3>
          <p className="text-xs text-slate-600">
            Browser Permission Status: <strong className="uppercase">{notifPerm}</strong>. In-app Notification Centre
            always records events as a reliable fallback.
          </p>
          <button
            type="button"
            onClick={() => void handleEnableNotifications()}
            className="rounded-xl bg-slate-900 text-white px-4 py-2 text-xs font-semibold hover:bg-slate-800"
          >
            Enable & Test Device Notification
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2 text-xs text-slate-600">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <Cloud className="w-4 h-4 text-teal-700" /> Free Cloud Cron Endpoints Configured
          </h3>
          <p>
            • <strong>Vercel Cron</strong>: <code className="bg-slate-100 px-1 rounded">vercel.json</code> triggers{' '}
            <code className="bg-slate-100 px-1 rounded">/api/daily-discovery-cron</code> at <code className="bg-slate-100 px-1 rounded">30 1 * * *</code> (07:00 AM IST).
          </p>
          <p>
            • <strong>GitHub Actions Backup</strong>: <code className="bg-slate-100 px-1 rounded">.github/workflows/daily-discovery.yml</code> triggers at 07:00 AM IST using repo secrets <code className="bg-slate-100 px-1 rounded">SUPABASE_URL</code> + <code className="bg-slate-100 px-1 rounded">CRON_SECRET</code>.
          </p>
          <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
            Human approval guarantee: Daily Discovery only saves drafts as <strong>awaiting_approval</strong> and never auto-publishes.
          </p>
        </div>
      </div>
    </div>
  );
};
