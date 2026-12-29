import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { ALL_LANGUAGES } from '../data/indianLanguages';
import { automationService } from '../lib/automationService';
import { supabase } from '../lib/supabase';
import type {
  LanguageCode,
  PublishingJob,
  PublishingLog,
  SocialAccount,
  SocialPlatform,
} from '../types/studio';

interface SocialChannelsViewProps {
  focusPlatform: SocialPlatform;
  isOnline: boolean;
  socialAccounts: SocialAccount[];
  publishingJobs: PublishingJob[];
  publishingLogs: PublishingLog[];
  onSaveSocialAccount: (acc: SocialAccount) => Promise<void>;
  onOpenPublishingMatrix: () => void;
}

const PLATFORM_META: Record<
  SocialPlatform,
  { title: string; subtitle: string; idHint: string; secretHint: string }
> = {
  youtube: {
    title: 'YouTube Channels (YouTube Data API v3)',
    subtitle: 'Manage one or more YouTube channels for MP4/WebM video & Shorts uploads with public/unlisted/private controls.',
    idHint: 'Channel ID (e.g. UC7yzTv1...)',
    secretHint: 'Optional per-channel OAuth Refresh Token override',
  },
  facebook: {
    title: 'Facebook Pages (Meta Graph API)',
    subtitle: 'Manage connected Facebook Pages with per-page default language and encrypted Page Access Token overrides.',
    idHint: 'Numeric Facebook Page ID (e.g. 423150174224336)',
    secretHint: 'Optional per-page EAAP... Page Access Token',
  },
  instagram: {
    title: 'Instagram Professional Accounts & Telegram',
    subtitle: 'Manage Instagram Professional accounts linked to Facebook Pages (plus connected Telegram broadcast channels).',
    idHint: 'Numeric IG Business User ID (e.g. 178414...)',
    secretHint: 'Optional per-account Meta Access Token override',
  },
  telegram: {
    title: 'Telegram Channels (Bot API)',
    subtitle: 'Manage Telegram public channels for instant poster, caption, and video distribution.',
    idHint: '@channelusername or -100... chat ID',
    secretHint: 'Optional per-channel Bot Token override',
  },
};

export const SocialChannelsView: React.FC<SocialChannelsViewProps> = ({
  focusPlatform,
  isOnline,
  socialAccounts,
  publishingJobs,
  publishingLogs,
  onSaveSocialAccount,
  onOpenPublishingMatrix,
}) => {
  const [label, setLabel] = useState('');
  const [handle, setHandle] = useState('');
  const [externalId, setExternalId] = useState('');
  const [profileUrl, setProfileUrl] = useState('');
  const [defaultLang, setDefaultLang] = useState<LanguageCode>('ta');
  const [secretInput, setSecretInput] = useState('');
  const [editingSecretForId, setEditingSecretForId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const meta = PLATFORM_META[focusPlatform];
  const platformAccounts = socialAccounts.filter((a) =>
    focusPlatform === 'instagram'
      ? a.platform === 'instagram' || a.platform === 'telegram'
      : a.platform === focusPlatform,
  );

  async function refreshOAuth() {
    if (!supabase || !isOnline) {
      setNotice('Internet and Supabase connection required to check server-side OAuth secrets.');
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('social-publish', {
        body: { action: 'oauth_status' },
      });
      if (error || !data) {
        setNotice('Could not reach social-publish Edge Function.');
        return;
      }
      for (const acc of socialAccounts) {
        const info = data[acc.platform] as { configured?: boolean; note?: string } | undefined;
        if (info) {
          await onSaveSocialAccount({
            ...acc,
            connectionStatus: info.configured ? 'connected' : acc.connectionStatus,
            requirementNote: info.note ?? acc.requirementNote,
            lastVerifiedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
      }
      setNotice('Verified live server-side OAuth / Bot API secrets.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim() || !externalId.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      const alias = label
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .slice(0, 28);
      const now = new Date().toISOString();

      if (secretInput.trim()) {
        const saved = await automationService.saveSocialAccountSecret({
          platform: focusPlatform,
          secretAlias: alias,
          accountSecretValue: secretInput.trim(),
        });
        if (!saved.saved) {
          setNotice(saved.error || 'Could not encrypt token on server.');
          return;
        }
      }

      const acc: SocialAccount = {
        id: crypto.randomUUID(),
        platform: focusPlatform,
        accountLabel: label.trim(),
        accountHandle: handle.trim() || undefined,
        externalAccountId: externalId.trim(),
        profileUrl: profileUrl.trim(),
        secretAlias: secretInput.trim() ? alias : 'default',
        defaultLanguage: defaultLang,
        isActive: true,
        connectionStatus: secretInput.trim() ? 'connected' : 'pending_review',
        scopes: [],
        requirementNote: `${focusPlatform.toUpperCase()} channel added by admin.`,
        connectedAt: secretInput.trim() ? now : undefined,
        updatedAt: now,
      };
      await onSaveSocialAccount(acc);
      setLabel('');
      setHandle('');
      setExternalId('');
      setProfileUrl('');
      setSecretInput('');
      setNotice(`Added ${acc.accountLabel}. Select it directly inside Publishing Matrix or Approval Centre.`);
    } finally {
      setBusy(false);
    }
  }

  async function saveTokenOverride(acc: SocialAccount) {
    if (!secretInput.trim()) return;
    setBusy(true);
    try {
      const alias = acc.secretAlias && acc.secretAlias !== 'default'
        ? acc.secretAlias
        : acc.accountLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 28);
      const res = await automationService.saveSocialAccountSecret({
        platform: acc.platform,
        secretAlias: alias,
        accountSecretValue: secretInput.trim(),
      });
      if (res.saved) {
        await onSaveSocialAccount({
          ...acc,
          secretAlias: alias,
          connectionStatus: 'connected',
          connectedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        setEditingSecretForId(null);
        setSecretInput('');
        setNotice(`Encrypted per-account credential saved server-side for ${acc.accountLabel}.`);
      } else {
        setNotice(res.error || 'Failed to save encrypted token.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 to-teal-900 p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-emerald-300 font-semibold">
            Multi-Account Social Connections
          </p>
          <h2 className="text-2xl font-bold mt-1">{meta.title}</h2>
          <p className="text-sm text-teal-100 mt-1 max-w-2xl">{meta.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void refreshOAuth()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-semibold hover:bg-white/25"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} /> Verify Server OAuth
          </button>
          <button
            type="button"
            onClick={onOpenPublishingMatrix}
            className="rounded-xl bg-amber-400 text-slate-950 px-4 py-2 text-xs font-bold hover:bg-amber-300"
          >
            Open Publishing Matrix
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
        </div>
      )}

      {/* Existing Connected & Configured Accounts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {platformAccounts.map((acc) => {
          const jobsForPlatform = publishingJobs.filter(
            (j) => (j.socialAccountId && j.socialAccountId === acc.id) || j.platform === acc.platform,
          );
          const publishedCount = jobsForPlatform.filter((j) => j.status === 'published').length;

          return (
            <div key={acc.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                      {acc.platform}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        acc.connectionStatus === 'connected'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {acc.connectionStatus}
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900 mt-1">{acc.accountLabel}</h3>
                  <p className="text-xs text-slate-500">
                    ID: <code className="bg-slate-100 px-1 rounded">{acc.externalAccountId}</code> • Alias:{' '}
                    <code className="bg-slate-100 px-1 rounded">{acc.secretAlias || 'default'}</code> • Lang:{' '}
                    <strong>{(acc.defaultLanguage || 'en').toUpperCase()}</strong>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    void onSaveSocialAccount({
                      ...acc,
                      isActive: acc.isActive === false,
                      updatedAt: new Date().toISOString(),
                    })
                  }
                  className="text-teal-700 hover:text-teal-900"
                  title={acc.isActive === false ? 'Enable account' : 'Disable account'}
                >
                  {acc.isActive === false ? (
                    <ToggleLeft className="w-7 h-7 text-slate-400" />
                  ) : (
                    <ToggleRight className="w-7 h-7 text-teal-700" />
                  )}
                </button>
              </div>

              <p className="text-xs text-slate-600">{acc.requirementNote}</p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                <span className="text-slate-500">
                  Published posts: <strong className="text-slate-900">{publishedCount}</strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSecretForId(editingSecretForId === acc.id ? null : acc.id);
                      setSecretInput('');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Token Override
                  </button>
                  {acc.profileUrl && (
                    <a
                      href={acc.profileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-teal-700 font-semibold hover:underline"
                    >
                      Profile <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              {editingSecretForId === acc.id && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex gap-2">
                  <input
                    type="password"
                    value={secretInput}
                    onChange={(e) => setSecretInput(e.target.value)}
                    placeholder={meta.secretHint}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void saveTokenOverride(acc)}
                    disabled={!secretInput.trim() || busy}
                    className="rounded-lg bg-teal-700 text-white px-3 py-1.5 text-xs font-semibold"
                  >
                    Save
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Additional Channel / Page */}
      <form onSubmit={handleAddAccount} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <Plus className="w-4 h-4 text-teal-700" /> Add Another {focusPlatform.toUpperCase()} Channel / Page
          </h3>
          <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
            <ShieldCheck className="w-3.5 h-3.5" /> Tokens encrypted server-side only
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Account label (e.g. Aathi Connect Tamil)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <input
            value={externalId}
            onChange={(e) => setExternalId(e.target.value)}
            placeholder={meta.idHint}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <select
            value={defaultLang}
            onChange={(e) => setDefaultLang(e.target.value as LanguageCode)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {ALL_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                Default Language: {l.nameEn}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            placeholder="Handle (e.g. @aathiconnect_ta)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            value={profileUrl}
            onChange={(e) => setProfileUrl(e.target.value)}
            placeholder="Profile URL (optional)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="password"
            value={secretInput}
            onChange={(e) => setSecretInput(e.target.value)}
            placeholder={`${meta.secretHint} (optional)`}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-teal-700 text-white px-5 py-2 text-sm font-semibold hover:bg-teal-800 disabled:opacity-50"
          >
            Save Channel / Page
          </button>
        </div>
      </form>

      {/* Platform Publishing Logs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Recent Publishing Logs</h3>
        <div className="space-y-2 max-h-60 overflow-y-auto text-xs">
          {publishingLogs.slice(0, 12).map((log) => (
            <div key={log.id} className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 flex justify-between gap-2">
              <span>
                <strong>{log.action}</strong> — {log.details}
              </span>
              <span className="text-slate-500 shrink-0">{new Date(log.createdAt).toLocaleString()}</span>
            </div>
          ))}
          {publishingLogs.length === 0 && (
            <p className="text-slate-500">No publishing audit logs recorded yet.</p>
          )}
        </div>
      </div>
    </div>
  );
};
