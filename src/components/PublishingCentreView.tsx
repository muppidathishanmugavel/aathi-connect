import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Link2Off,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { getLanguageMeta } from '../data/indianLanguages';
import { supabase } from '../lib/supabase';
import type {
  ContentVersion,
  LanguageCode,
  Opportunity,
  PosterProject,
  PublishingJob,
  PublishingLog,
  SocialAccount,
  SocialPlatform,
  UILanguage,
  VideoProject,
} from '../types/studio';

interface PublishingCentreViewProps {
  uiLang: UILanguage;
  opportunities: Opportunity[];
  contentVersions: ContentVersion[];
  posters: PosterProject[];
  videoProjects?: VideoProject[];
  socialAccounts: SocialAccount[];
  publishingJobs: PublishingJob[];
  publishingLogs: PublishingLog[];
  selectedOpportunityId?: string;
  isOnline: boolean;
  onSelectOpportunity: (id: string) => void;
  onSaveSocialAccount: (acc: SocialAccount) => Promise<void>;
  onSavePublishingJob: (job: PublishingJob) => Promise<void>;
  onDeletePublishingJob: (id: string) => Promise<void>;
  onAddLog: (action: string, details: string, jobId?: string) => Promise<void>;
}

export const PublishingCentreView: React.FC<PublishingCentreViewProps> = ({
  opportunities,
  contentVersions,
  posters,
  videoProjects = [],
  socialAccounts,
  publishingJobs,
  publishingLogs,
  selectedOpportunityId,
  isOnline,
  onSelectOpportunity,
  onSaveSocialAccount,
  onSavePublishingJob,
  onDeletePublishingJob,
  onAddLog,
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

  const uniqueOppVersions = useMemo(() => {
    const seen = new Set<LanguageCode>();
    return oppVersions.filter((v) => {
      if (seen.has(v.languageCode)) return false;
      seen.add(v.languageCode);
      return true;
    });
  }, [oppVersions]);

  const oppJobs = useMemo(
    () =>
      activeOpp ? publishingJobs.filter((j) => j.opportunityId === activeOpp.id) : [],
    [activeOpp, publishingJobs],
  );

  const [newPlatform, setNewPlatform] = useState<SocialPlatform>('instagram');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [newLang, setNewLang] = useState<LanguageCode>('ta');

  const effectiveLang: LanguageCode = useMemo(() => {
    if (uniqueOppVersions.length === 0) return 'en';
    return uniqueOppVersions.some((v) => v.languageCode === newLang)
      ? newLang
      : uniqueOppVersions[0].languageCode;
  }, [uniqueOppVersions, newLang]);

  function findVersionForJob(job: PublishingJob): ContentVersion | undefined {
    return (
      oppVersions.find((v) => v.id === job.contentVersionId) ??
      oppVersions.find((v) => v.languageCode === job.languageCode)
    );
  }

  function findSavedPosterForJob(job: PublishingJob): PosterProject | undefined {
    const oppPosters = posters.filter(
      (p) => p.opportunityId === job.opportunityId && Boolean(p.storagePath),
    );
    return (
      oppPosters.find((p) => p.id === job.posterId) ??
      oppPosters.find((p) => p.languageCode === job.languageCode) ??
      oppPosters[0]
    );
  }

  function findSavedVideoForJob(job: PublishingJob): VideoProject | undefined {
    const oppVideos = videoProjects.filter(
      (v) => v.opportunityId === job.opportunityId && Boolean(v.exportStoragePath),
    );
    return oppVideos.find((v) => v.languageCode === job.languageCode) ?? oppVideos[0];
  }
  const [newFormat, setNewFormat] = useState<'poster' | 'video' | 'text_package'>('poster');
  const [newVisibility, setNewVisibility] = useState<'public' | 'unlisted' | 'private'>('public');
  const [scheduleDateTime, setScheduleDateTime] = useState('');
  const [confirmJob, setConfirmJob] = useState<PublishingJob | null>(null);
  const [attachedMediaFile, setAttachedMediaFile] = useState<File | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [checkingOAuth, setCheckingOAuth] = useState(false);

  async function refreshOAuthStatus() {
    if (!supabase || !isOnline) {
      setStatusMessage('Offline or Supabase not connected — manual publishing package mode active.');
      return;
    }
    setCheckingOAuth(true);
    try {
      const { data, error } = await supabase.functions.invoke('social-publish', {
        body: { action: 'oauth_status' },
      });
      if (error || !data) {
        setStatusMessage(
          'Server-side social-publish Edge Function is not deployed yet; use Manual Publishing Packages safely.',
        );
        return;
      }
      for (const acc of socialAccounts) {
        const info = data[acc.platform] as { configured?: boolean; note?: string } | undefined;
        if (info) {
          await onSaveSocialAccount({
            ...acc,
            connectionStatus: info.configured ? 'connected' : 'disconnected',
            requirementNote: info.note ?? acc.requirementNote,
            updatedAt: new Date().toISOString(),
          });
        }
      }
      setStatusMessage(
        'Checked live server-side OAuth & Bot API status across Instagram, Facebook, YouTube, and Telegram.',
      );
    } finally {
      setCheckingOAuth(false);
    }
  }

  async function disconnectAccount(acc: SocialAccount) {
    await onSaveSocialAccount({
      ...acc,
      connectionStatus: 'disconnected',
      updatedAt: new Date().toISOString(),
    });
    await onAddLog('DISCONNECTED_ACCOUNT', `Disconnected ${acc.accountLabel}`);
  }

  async function addMatrixRow() {
    if (!activeOpp) return;
    const platformAccounts = socialAccounts.filter((a) => a.platform === newPlatform && a.isActive !== false);
    const chosenAccount =
      platformAccounts.find((a) => a.id === selectedAccountId) ?? platformAccounts[0];
    const matchedVer = oppVersions.find((v) => v.languageCode === effectiveLang);
    const locationLabel = matchedVer?.locationLabel || activeOpp.locationDetails || 'India';
    const accountScopeSuffix = chosenAccount?.secretAlias && chosenAccount.secretAlias !== 'default'
      ? `:${chosenAccount.secretAlias}`
      : '';
    const dedupeKey = `${activeOpp.id}:${newPlatform}:${locationLabel}:${effectiveLang}:${newFormat}${accountScopeSuffix}`;

    if (publishingJobs.some((j) => j.dedupeKey === dedupeKey)) {
      setStatusMessage(
        `Duplicate prevented: A ${newPlatform} (${effectiveLang.toUpperCase()} - ${locationLabel}) row already exists for this opportunity.`,
      );
      return;
    }

    const matchedPoster = posters.find(
      (p) => p.opportunityId === activeOpp.id && p.languageCode === effectiveLang,
    );

    const now = new Date().toISOString();
    const job: PublishingJob = {
      id: crypto.randomUUID(),
      opportunityId: activeOpp.id,
      contentVersionId: matchedVer?.id,
      posterId: matchedPoster?.id,
      socialAccountId: chosenAccount?.id,
      platform: newPlatform,
      locationLabel,
      languageCode: effectiveLang,
      formatType: newFormat,
      dedupeKey,
      status: 'pending',
      youtubeVisibility: newPlatform === 'youtube' ? newVisibility : undefined,
      createdAt: now,
      updatedAt: now,
    };
    await onSavePublishingJob(job);
    await onAddLog('CREATED_MATRIX_ROW', `${newPlatform} • ${locationLabel} • ${effectiveLang}`, job.id);
    setStatusMessage(`Added ${newPlatform} (${effectiveLang.toUpperCase()}) row to publishing matrix.`);
  }

  async function bulkApproveAllReviewed() {
    if (!activeOpp) return;
    const unreviewed = oppJobs.filter((j) => {
      const ver = findVersionForJob(j);
      return !ver || (!ver.manuallyReviewed && ver.translationConfidence !== 'verified');
    });

    if (unreviewed.length > 0) {
      setStatusMessage(
        `Bulk approval blocked: ${unreviewed.length} matrix row(s) do not yet have a reviewed/verified language version. Review all versions first.`,
      );
      return;
    }

    for (const job of oppJobs) {
      if (job.status === 'pending' || job.status === 'draft') {
        await onSavePublishingJob({
          ...job,
          status: 'approved',
          updatedAt: new Date().toISOString(),
        });
      }
    }
    await onAddLog('BULK_APPROVED_MATRIX', `Bulk approved ${oppJobs.length} version(s) for ${activeOpp.title}`);
    setStatusMessage('All reviewed matrix versions have been bulk approved.');
  }

  async function scheduleJob(job: PublishingJob) {
    if (!scheduleDateTime) {
      setStatusMessage('Choose a schedule date & time (Asia/Kolkata) first.');
      return;
    }
    if (job.status !== 'approved') {
      setStatusMessage('Only approved jobs can be scheduled.');
      return;
    }
    await onSavePublishingJob({
      ...job,
      status: 'scheduled',
      scheduledFor: scheduleDateTime,
      updatedAt: new Date().toISOString(),
    });
    await onAddLog('SCHEDULED_JOB', `Scheduled ${job.platform} (${job.languageCode}) for ${scheduleDateTime} IST`, job.id);
    setStatusMessage(`Scheduled ${job.platform} (${job.languageCode.toUpperCase()}) for ${scheduleDateTime} IST.`);
  }

  function downloadManualPackage(job: PublishingJob) {
    if (!activeOpp) return;
    const ver = findVersionForJob(job);
    const caption =
      job.platform === 'instagram'
        ? ver?.instagramCaption ?? activeOpp.description
        : job.platform === 'facebook'
          ? ver?.facebookDescription ?? activeOpp.description
          : job.platform === 'telegram'
            ? ver?.telegramMessage ?? ver?.whatsappMessage ?? activeOpp.description
            : `${ver?.youtubeTitle ?? activeOpp.title}\n\n${ver?.youtubeDescription ?? activeOpp.description}`;

    const text = [
      `AATHI CONNECT STUDIO — MANUAL PUBLISHING PACKAGE`,
      `Platform: ${job.platform.toUpperCase()}`,
      `Location: ${job.locationLabel}`,
      `Language: ${job.languageCode.toUpperCase()}`,
      `Format: ${job.formatType}`,
      job.platform === 'youtube' ? `Visibility: ${job.youtubeVisibility ?? 'public'}` : '',
      `Official Source: ${activeOpp.sourceUrl || 'Not specified'}`,
      `==================================================`,
      caption,
    ]
      .filter(Boolean)
      .join('\n');

    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `manual-${job.platform}-${job.languageCode}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    onAddLog('EXPORTED_MANUAL_PACKAGE', `Downloaded manual package for ${job.platform} (${job.languageCode})`, job.id);
  }

  async function executeOfficialPublish(job: PublishingJob) {
    const mediaFile = attachedMediaFile;
    setConfirmJob(null);
    setAttachedMediaFile(null);
    if (!supabase || !isOnline) {
      setStatusMessage('Offline or Supabase unavailable. Use Manual Publishing Package instead.');
      return;
    }

    let imageUrl: string | undefined;
    let videoStoragePath: string | undefined;

    if (mediaFile) {
      const safeName = `${Date.now()}-${mediaFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const path = `publish-staging/${job.opportunityId}/${safeName}`;
      const { error: upErr } = await supabase.storage
        .from('generated-posters')
        .upload(path, mediaFile, { upsert: true });

      if (upErr) {
        setStatusMessage(`Could not stage media file to Supabase Storage: ${upErr.message}`);
        return;
      }

      if (
        job.platform === 'youtube' ||
        (job.platform === 'telegram' && mediaFile.type.startsWith('video/'))
      ) {
        videoStoragePath = path;
      } else {
        const { data: signedData, error: signedErr } = await supabase.storage
          .from('generated-posters')
          .createSignedUrl(path, 600);
        if (signedErr || !signedData?.signedUrl) {
          setStatusMessage(
            `Could not generate signed media URL: ${signedErr?.message ?? 'Unknown storage error'}`,
          );
          return;
        }
        imageUrl = signedData.signedUrl;
      }
    } else {
      const savedVideo = findSavedVideoForJob(job);
      const savedPoster = findSavedPosterForJob(job);
      if (
        (job.platform === 'youtube' || (job.platform === 'telegram' && job.formatType === 'video')) &&
        savedVideo?.exportStoragePath
      ) {
        videoStoragePath = savedVideo.exportStoragePath;
      } else if (job.formatType !== 'text_package' && savedPoster?.storagePath) {
        const { data: signedData, error: signedErr } = await supabase.storage
          .from('generated-posters')
          .createSignedUrl(savedPoster.storagePath, 600);
        if (signedErr || !signedData?.signedUrl) {
          setStatusMessage(
            `Could not load saved poster from Studio cloud: ${signedErr?.message ?? 'Unknown storage error'}`,
          );
          return;
        }
        imageUrl = signedData.signedUrl;
      }
    }

    const ver = findVersionForJob(job);
    const caption =
      job.platform === 'facebook'
        ? ver?.facebookDescription ?? activeOpp?.description
        : job.platform === 'telegram'
          ? ver?.telegramMessage ?? ver?.whatsappMessage ?? activeOpp?.description
          : ver?.instagramCaption ?? activeOpp?.description;

    const { data, error } = await supabase.functions.invoke('social-publish', {
      body: {
        action: 'publish',
        platform: job.platform,
        socialAccountId: job.socialAccountId,
        caption,
        imageUrl,
        videoStoragePath,
        youtubeTitle: ver?.youtubeTitle ?? activeOpp?.title,
        youtubeDescription: ver?.youtubeDescription ?? activeOpp?.description,
        youtubeVisibility: job.youtubeVisibility ?? 'private',
      },
    });

    let detailMsg = '';
    if (error && 'context' in error && error.context && typeof (error.context as Response).text === 'function') {
      try {
        const raw = await (error.context as Response).clone().text();
        const parsed = JSON.parse(raw) as { message?: string };
        detailMsg = parsed.message || raw;
      } catch {
        detailMsg = error.message;
      }
    }

    if (error || !data?.published) {
      const msg =
        (data as { message?: string } | null)?.message ||
        detailMsg ||
        error?.message ||
        'Direct OAuth API credentials not configured.';
      await onSavePublishingJob({
        ...job,
        status: 'failed',
        errorMessage: msg,
        updatedAt: new Date().toISOString(),
      });
      await onAddLog('PUBLISH_BLOCKED_OR_FAILED', `${job.platform}: ${msg}`, job.id);
      setStatusMessage(`Publish not executed: ${msg}`);
      return;
    }

    await onSavePublishingJob({
      ...job,
      status: 'published',
      externalPostId: data.externalPostId,
      errorMessage: undefined,
      updatedAt: new Date().toISOString(),
    });
    await onAddLog('PUBLISHED_OFFICIAL_API', `${job.platform} post ID: ${data.externalPostId}`, job.id);
    setStatusMessage(`Published via official ${job.platform} API! ID: ${data.externalPostId}`);
  }

  return (
    <div className="space-y-6">
      {/* Connected Accounts Dashboard */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Connected Social Media Accounts & OAuth Status
            </h2>
            <p className="text-xs text-slate-500">
              OAuth secrets are never stored in browser code. Direct publishing requires Meta App Review / Google OAuth verification; otherwise use Manual Publishing Packages below.
            </p>
          </div>
          <button
            type="button"
            disabled={checkingOAuth}
            onClick={refreshOAuthStatus}
            className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
          >
            {checkingOAuth ? 'Checking OAuth…' : 'Verify Server OAuth Status'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {socialAccounts.map((acc) => (
            <div key={acc.id} className="rounded-xl border border-slate-200 p-4 space-y-2.5 bg-slate-50">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900">{acc.accountLabel}</p>
                  <p className="text-[11px] text-slate-500">ID: {acc.externalAccountId}</p>
                </div>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                    acc.connectionStatus === 'connected'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {acc.connectionStatus}
                </span>
              </div>
              <p className="text-[11px] text-slate-600">{acc.requirementNote}</p>
              <p className="text-[10px] text-slate-500">Scopes: {acc.scopes.join(', ')}</p>
              <div className="flex items-center justify-between pt-1">
                <a
                  href={acc.profileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                >
                  Open Profile <ExternalLink className="w-3 h-3" />
                </a>
                {acc.connectionStatus === 'connected' && (
                  <button
                    type="button"
                    onClick={() => disconnectAccount(acc)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                  >
                    <Link2Off className="w-3 h-3" /> Disconnect
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {statusMessage && (
        <div className="bg-sky-50 border border-sky-200 text-sky-950 text-xs font-semibold rounded-xl px-4 py-3">
          {statusMessage}
        </div>
      )}

      {/* Location & Language Publishing Matrix */}
      {!activeOpp ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-600">
          Create an opportunity first to build a Location & Language Publishing Matrix.
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex-1">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Location & Language Publishing Matrix
              </label>
              <select
                value={activeOpp.id}
                onChange={(e) => onSelectOpportunity(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold bg-white"
              >
                {opportunities.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.title}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={bulkApproveAllReviewed}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              Bulk Approve Reviewed Versions
            </button>
          </div>

          {/* Add Matrix Row Controls */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <select
              value={newPlatform}
              onChange={(e) => {
                setNewPlatform(e.target.value as SocialPlatform);
                setSelectedAccountId('');
              }}
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
            >
              <option value="instagram">Instagram</option>
              <option value="facebook">Facebook Page</option>
              <option value="youtube">YouTube (Video)</option>
              <option value="telegram">Telegram Channel</option>
            </select>

            <select
              value={
                selectedAccountId ||
                socialAccounts.find((a) => a.platform === newPlatform && a.isActive !== false)?.id ||
                ''
              }
              onChange={(e) => setSelectedAccountId(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
              title="Select target channel/page"
            >
              {socialAccounts
                .filter((a) => a.platform === newPlatform && a.isActive !== false)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.accountLabel}
                  </option>
                ))}
            </select>

            <select
              value={effectiveLang}
              onChange={(e) => setNewLang(e.target.value as LanguageCode)}
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
            >
              {uniqueOppVersions.length > 0 ? (
                uniqueOppVersions.map((v) => {
                  const verified = v.manuallyReviewed || v.translationConfidence === 'verified';
                  return (
                    <option key={v.id} value={v.languageCode}>
                      {getLanguageMeta(v.languageCode).nameEn}
                      {verified ? ' ✓' : ' (Needs Review)'}
                    </option>
                  );
                })
              ) : (
                <option value="en">English (Generate content first)</option>
              )}
            </select>

            <select
              value={newFormat}
              onChange={(e) =>
                setNewFormat(e.target.value as 'poster' | 'video' | 'text_package')
              }
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
            >
              <option value="poster">Poster</option>
              <option value="video">Video (MP4/WebM)</option>
              <option value="text_package">Text Package</option>
            </select>

            {newPlatform === 'youtube' ? (
              <select
                value={newVisibility}
                onChange={(e) =>
                  setNewVisibility(e.target.value as 'public' | 'unlisted' | 'private')
                }
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
              >
                <option value="public">Public</option>
                <option value="unlisted">Unlisted</option>
                <option value="private">Private</option>
              </select>
            ) : (
              <input
                type="datetime-local"
                value={scheduleDateTime}
                onChange={(e) => setScheduleDateTime(e.target.value)}
                className="rounded-lg border border-slate-300 px-2 py-2 text-[11px] bg-white"
                title="Optional schedule time (IST)"
              />
            )}

            <button
              type="button"
              onClick={addMatrixRow}
              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Version
            </button>
          </div>

          {/* Matrix Table */}
          {oppJobs.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">
              No matrix entries yet. Add Instagram, Facebook, YouTube, or Telegram versions above.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                    <th className="py-2 pr-3">Platform</th>
                    <th className="py-2 pr-3">Location</th>
                    <th className="py-2 pr-3">Language</th>
                    <th className="py-2 pr-3">Format</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {oppJobs.map((job) => {
                    const ver = findVersionForJob(job);
                    const isReviewed = Boolean(
                      ver && (ver.manuallyReviewed || ver.translationConfidence === 'verified'),
                    );
                    return (
                      <tr key={job.id}>
                        <td className="py-2.5 pr-3 font-bold capitalize text-slate-900">
                          {job.platform}
                          {job.youtubeVisibility ? ` (${job.youtubeVisibility})` : ''}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-700">{job.locationLabel}</td>
                        <td className="py-2.5 pr-3">
                          {getLanguageMeta(job.languageCode).nameEn}
                          {!isReviewed && (
                            <span className="ml-1.5 text-[10px] text-amber-700 font-semibold">
                              {ver ? '(Needs Verification)' : '(No Version Generated)'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 capitalize">{job.formatType.replace('_', ' ')}</td>
                        <td className="py-2.5 pr-3">
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-800 capitalize">
                            {job.status}
                          </span>
                          {job.scheduledFor && (
                            <span className="block text-[10px] text-teal-700">
                              IST: {job.scheduledFor}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                          {isReviewed && job.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() =>
                                onSavePublishingJob({
                                  ...job,
                                  status: 'approved',
                                  updatedAt: new Date().toISOString(),
                                })
                              }
                              className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-semibold cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                          {job.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() => scheduleJob(job)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-teal-50 text-teal-800 font-semibold cursor-pointer"
                            >
                              <CalendarClock className="w-3 h-3" /> Schedule
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              const text =
                                job.platform === 'instagram'
                                  ? ver?.instagramCaption ?? activeOpp.description
                                  : job.platform === 'facebook'
                                    ? ver?.facebookDescription ?? activeOpp.description
                                    : job.platform === 'telegram'
                                      ? ver?.telegramMessage ?? activeOpp.description
                                      : ver?.youtubeDescription ?? activeOpp.description;
                              await navigator.clipboard.writeText(text);
                              setStatusMessage(`Copied ${job.platform} caption.`);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                            title="Copy Caption"
                          >
                            <Copy className="w-3 h-3" /> Copy
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadManualPackage(job)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                            title="Manual Package"
                          >
                            <Download className="w-3 h-3" /> Package
                          </button>
                          {(job.status === 'approved' || job.status === 'failed') && (
                            <button
                              type="button"
                              onClick={() => setConfirmJob(job)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-700 text-white font-bold cursor-pointer"
                            >
                              <Send className="w-3 h-3" /> {job.status === 'failed' ? 'Retry' : 'Publish'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeletePublishingJob(job.id)}
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {oppJobs.some((j) => {
            const ver = findVersionForJob(j);
            return !ver || (!ver.manuallyReviewed && ver.translationConfidence !== 'verified');
          }) && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-2.5 text-xs">
              <strong>Why Approve / Publish is hidden on a row:</strong> Each language version must exist and be verified first. Go to{' '}
              <strong>Translation Centre</strong> (translate & click <strong>Mark Verified</strong>) or{' '}
              <strong>Preview & Approval</strong> (click <strong>Approve Version</strong>), then return here.
            </div>
          )}
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmJob && (() => {
        const autoVideo = findSavedVideoForJob(confirmJob);
        const autoPoster = findSavedPosterForJob(confirmJob);
        const usesAutoVideo = Boolean(
          (confirmJob.platform === 'youtube' ||
            (confirmJob.platform === 'telegram' && confirmJob.formatType === 'video')) &&
            autoVideo?.exportStoragePath,
        );
        const usesAutoPoster = Boolean(
          !usesAutoVideo && confirmJob.formatType !== 'text_package' && autoPoster?.storagePath,
        );
        return (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  Confirm Official Publishing Action
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Platform: <strong className="uppercase">{confirmJob.platform}</strong> • Location:{' '}
                  <strong>{confirmJob.locationLabel}</strong> • Language:{' '}
                  <strong>{getLanguageMeta(confirmJob.languageCode).nameEn}</strong>.
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  If server-side OAuth credentials are not yet connected, this will honestly report the block without faking success.
                </p>
              </div>
            </div>

            {usesAutoVideo && autoVideo && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-3.5 py-2.5 text-xs font-semibold">
                ✓ Auto-attached saved video from Video Studio ({autoVideo.languageCode.toUpperCase()}). Just click Confirm Publish — or pick another file below to replace it.
              </div>
            )}

            {usesAutoPoster && autoPoster && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-3.5 py-2.5 text-xs font-semibold">
                ✓ Auto-attached saved poster from Poster Studio ({autoPoster.formatKey}, {autoPoster.languageCode.toUpperCase()}). Just click Confirm Publish — or pick another file below to replace it.
              </div>
            )}

            {!usesAutoPoster && !usesAutoVideo && confirmJob.platform === 'instagram' && (
              <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-3.5 py-2 text-[11px]">
                Tip: Click <strong>Save Poster to Studio</strong> in <strong>5. Poster Studio</strong> to auto-attach posters automatically without picking a file from your device.
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                {usesAutoVideo || usesAutoPoster
                  ? 'Optional: Replace with another file from your device'
                  : confirmJob.platform === 'youtube'
                    ? 'Attach Video File (MP4 / WebM from Video Studio) *'
                    : confirmJob.platform === 'instagram'
                      ? 'Attach Poster Image (JPG/JPEG recommended by Instagram Graph API) *'
                      : confirmJob.platform === 'telegram'
                        ? 'Optional Poster Image (PNG / JPG) or Video (MP4 / WebM) — leave blank for text-only'
                        : 'Optional Poster Image (PNG / JPG)'}
              </label>
              <input
                type="file"
                accept={
                  confirmJob.platform === 'youtube'
                    ? 'video/*'
                    : confirmJob.platform === 'telegram'
                      ? 'image/*,video/*'
                      : 'image/*'
                }
                onChange={(e) => setAttachedMediaFile(e.target.files?.[0] ?? null)}
                className="w-full text-xs border border-slate-300 rounded-xl p-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmJob(null);
                  setAttachedMediaFile(null);
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => executeOfficialPublish(confirmJob)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" /> Confirm Publish
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Publishing Audit Logs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <h3 className="font-bold text-slate-900 text-sm">Publishing Audit Logs</h3>
        {publishingLogs.length === 0 ? (
          <p className="text-xs text-slate-500">No publishing actions recorded yet.</p>
        ) : (
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {publishingLogs.slice(0, 20).map((lg) => (
              <p key={lg.id} className="text-xs text-slate-600">
                <span className="font-bold text-slate-800">{lg.action}</span> — {lg.details}{' '}
                <span className="text-[10px] text-slate-400">
                  ({new Date(lg.createdAt).toLocaleString()})
                </span>
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
