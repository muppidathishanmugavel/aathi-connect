import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckSquare,
  Download,
  FilePlus2,
  Film,
  FolderKanban,
  Hash,
  Image as ImageIcon,
  Languages,
  LayoutDashboard,
  LogOut,
  MapPin,
  Scale,
  Send,
  Settings,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { ContentCalendarView } from './components/ContentCalendarView';
import { ContentLibraryView } from './components/ContentLibraryView';
import { ContentReviewView } from './components/ContentReviewView';
import { DashboardView } from './components/DashboardView';
import { HashtagExplorerView } from './components/HashtagExplorerView';
import { LocationManagerView } from './components/LocationManagerView';
import { OpportunityFormView } from './components/OpportunityFormView';
import { PolicyComplianceView } from './components/PolicyComplianceView';
import { PosterStudioView } from './components/PosterStudioView';
import { PublishingCentreView } from './components/PublishingCentreView';
import { SettingsRoadmapView } from './components/SettingsRoadmapView';
import { TranslationCentreView } from './components/TranslationCentreView';
import { VideoStudioView } from './components/VideoStudioView';
import { AATHI_PROFILES, UI_COPY } from './data/uiStrings';
import { generateContentWithFallback } from './lib/contentGenerator';
import { offlineDb } from './lib/offlineDb';
import {
  DEFAULT_POLICY_REFERENCES,
  DEFAULT_SOCIAL_ACCOUNTS,
  storageService,
} from './lib/storageService';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import type {
  ApprovalRecord,
  AuthSession,
  ContentVersion,
  LanguageCode,
  Opportunity,
  PlatformPolicyRef,
  PolicyCheckRecord,
  PosterProject,
  PublishingJob,
  PublishingLog,
  SocialAccount,
  UILanguage,
  UsageStats,
  VideoProject,
} from './types/studio';

type ActiveTab =
  | 'dashboard'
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
  | 'settings';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const [uiLang, setUiLang] = useState<UILanguage>('en');
  const [session, setSession] = useState<AuthSession | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [contentVersions, setContentVersions] = useState<ContentVersion[]>([]);
  const [posters, setPosters] = useState<PosterProject[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRecord[]>([]);
  const [socialAccounts, setSocialAccounts] = useState<SocialAccount[]>(DEFAULT_SOCIAL_ACCOUNTS);
  const [publishingJobs, setPublishingJobs] = useState<PublishingJob[]>([]);
  const [publishingLogs, setPublishingLogs] = useState<PublishingLog[]>([]);
  const [videoProjects, setVideoProjects] = useState<VideoProject[]>([]);
  const [platformPolicies, setPlatformPolicies] =
    useState<PlatformPolicyRef[]>(DEFAULT_POLICY_REFERENCES);
  const [policyChecks, setPolicyChecks] = useState<PolicyCheckRecord[]>([]);

  const [usage, setUsage] = useState<UsageStats>({
    templateGenerations: 0,
    aiGenerations: 0,
    postersExported: 0,
    documentsParsed: 0,
    videosExported: 0,
    lastUpdated: '',
  });

  const [editingOpportunity, setEditingOpportunity] = useState<Opportunity | undefined>(undefined);
  const [selectedOppId, setSelectedOppId] = useState<string | undefined>(undefined);
  const [posterInitialLang, setPosterInitialLang] = useState<LanguageCode>('en');
  const [globalNotice, setGlobalNotice] = useState<string | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  useEffect(() => {
    if (!session) return;
    storageService.loadAll(session.mode, isOnline).then((res) => {
      setOpportunities(res.opportunities);
      setContentVersions(res.contentVersions);
      setPosters(res.posters);
      setApprovals(res.approvals);
      setSocialAccounts(res.socialAccounts);
      setPublishingJobs(res.publishingJobs);
      setPublishingLogs(res.publishingLogs);
      setVideoProjects(res.videoProjects);
      setPlatformPolicies(res.platformPolicies);
      setPolicyChecks(res.policyChecks);
      setUsage(res.usage);
      if (res.syncNote) setGlobalNotice(res.syncNote);
    });
  }, [session, isOnline]);

  async function handleSignOut() {
    if (session?.mode === 'supabase' && supabase) {
      await supabase.auth.signOut();
    } else {
      await offlineDb.setActiveLocalSession(false);
    }
    setSession(null);
  }

  async function handleInstallPwa() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  }

  async function handleSaveOpportunity(opp: Opportunity) {
    if (!session) return;
    await storageService.saveOpportunity(opp, session.mode, session.userId);
    setOpportunities((prev) => [opp, ...prev.filter((o) => o.id !== opp.id)]);
  }

  async function handleSaveDraft(opp: Opportunity) {
    await handleSaveOpportunity(opp);
    if (opp.documents.length > 0) {
      const nextUsage = await offlineDb.bumpUsage('documentsParsed');
      setUsage(nextUsage);
    }
  }

  async function handleBumpUsage(kind: keyof Omit<UsageStats, 'lastUpdated'>) {
    const nextUsage = await offlineDb.bumpUsage(kind);
    setUsage(nextUsage);
  }

  async function handleGenerateContent(opp: Opportunity, useEdgeAi: boolean) {
    if (!session) return;
    const generatedVersions: ContentVersion[] = [];
    let latestUsage = usage;
    let fallbackNote: string | undefined;

    for (const lang of opp.targetLanguages) {
      const res = await generateContentWithFallback(opp, lang, useEdgeAi);
      const existing = contentVersions.find(
        (v) => v.opportunityId === opp.id && v.languageCode === lang,
      );
      const merged: ContentVersion = existing
        ? { ...res.version, id: existing.id, createdAt: existing.createdAt }
        : res.version;
      await storageService.saveContentVersion(merged, session.mode);
      generatedVersions.push(merged);
      latestUsage = await offlineDb.bumpUsage(
        res.providerUsed === 'edge_ai' ? 'aiGenerations' : 'templateGenerations',
      );
      if (res.note) fallbackNote = res.note;
    }

    const updatedOpp: Opportunity = {
      ...opp,
      workflowStatus: generatedVersions.some((v) => v.status === 'translation_pending')
        ? 'translation_pending'
        : 'ai_generated',
      updatedAt: new Date().toISOString(),
    };
    await storageService.saveOpportunity(updatedOpp, session.mode, session.userId);

    setOpportunities((prev) => [updatedOpp, ...prev.filter((o) => o.id !== updatedOpp.id)]);
    setContentVersions((prev) => {
      const filtered = prev.filter(
        (v) =>
          !(
            v.opportunityId === opp.id &&
            generatedVersions.some((gv) => gv.languageCode === v.languageCode)
          ),
      );
      return [...generatedVersions, ...filtered];
    });
    setUsage(latestUsage);
    setSelectedOppId(updatedOpp.id);
    setEditingOpportunity(undefined);
    setActiveTab('review');
    if (fallbackNote) {
      setGlobalNotice(fallbackNote);
      setTimeout(() => setGlobalNotice(null), 6000);
    }
  }

  async function handleSaveVersion(version: ContentVersion) {
    if (!session) return;
    await storageService.saveContentVersion(version, session.mode);
    setContentVersions((prev) => [version, ...prev.filter((v) => v.id !== version.id)]);
  }

  async function handleRecordApproval(
    oppId: string,
    versionId: string,
    decision: ApprovalRecord['decision'],
    notes: string,
    checklistConfirmed: boolean,
  ) {
    if (!session) return;
    const record: ApprovalRecord = {
      id: crypto.randomUUID(),
      opportunityId: oppId,
      contentVersionId: versionId,
      decision,
      reviewerLabel: session.email,
      notes,
      checklistConfirmed,
      createdAt: new Date().toISOString(),
    };
    await storageService.saveApproval(record, session.mode, session.userId);
    setApprovals((prev) => [record, ...prev]);

    const nextStatus =
      decision === 'approved'
        ? 'approved'
        : decision === 'rejected'
          ? 'rejected'
          : 'awaiting_approval';

    const targetVer = contentVersions.find((v) => v.id === versionId);
    if (targetVer) {
      const updatedVer: ContentVersion = {
        ...targetVer,
        status: nextStatus,
        manuallyReviewed: decision === 'approved' ? true : targetVer.manuallyReviewed,
        translationConfidence: decision === 'approved' ? 'verified' : targetVer.translationConfidence,
        updatedAt: new Date().toISOString(),
      };
      await storageService.saveContentVersion(updatedVer, session.mode);
      setContentVersions((prev) => [updatedVer, ...prev.filter((v) => v.id !== updatedVer.id)]);
    }

    const targetOpp = opportunities.find((o) => o.id === oppId);
    if (targetOpp) {
      const updatedOpp: Opportunity = {
        ...targetOpp,
        workflowStatus: nextStatus,
        updatedAt: new Date().toISOString(),
      };
      await storageService.saveOpportunity(updatedOpp, session.mode, session.userId);
      setOpportunities((prev) => [updatedOpp, ...prev.filter((o) => o.id !== updatedOpp.id)]);
    }
  }

  async function handleSavePoster(poster: PosterProject, dims: { w: number; h: number }) {
    if (!session) return;
    await storageService.savePoster(poster, dims, session.mode, session.userId);
    setPosters((prev) => [poster, ...prev.filter((p) => p.id !== poster.id)]);

    const opp = opportunities.find((o) => o.id === poster.opportunityId);
    if (opp && (opp.workflowStatus === 'draft' || opp.workflowStatus === 'ai_generated')) {
      const updatedOpp: Opportunity = {
        ...opp,
        workflowStatus: 'poster_ready',
        updatedAt: new Date().toISOString(),
      };
      await storageService.saveOpportunity(updatedOpp, session.mode, session.userId);
      setOpportunities((prev) => [updatedOpp, ...prev.filter((o) => o.id !== updatedOpp.id)]);
    }
  }

  async function handleSaveSocialAccount(acc: SocialAccount) {
    if (!session) return;
    await storageService.saveSocialAccount(acc, session.mode, session.userId);
    setSocialAccounts((prev) => prev.map((a) => (a.id === acc.id ? acc : a)));
  }

  async function handleSavePublishingJob(job: PublishingJob) {
    if (!session) return;
    await storageService.savePublishingJob(job, session.mode);
    setPublishingJobs((prev) => [job, ...prev.filter((j) => j.id !== job.id)]);
  }

  async function handleDeletePublishingJob(id: string) {
    if (!session) return;
    await storageService.deletePublishingJob(id, session.mode);
    setPublishingJobs((prev) => prev.filter((j) => j.id !== id));
  }

  async function handleAddPublishingLog(action: string, details: string, jobId?: string) {
    if (!session) return;
    const log: PublishingLog = {
      id: crypto.randomUUID(),
      publishingJobId: jobId,
      actorLabel: session.email,
      action,
      details,
      createdAt: new Date().toISOString(),
    };
    await storageService.savePublishingLog(log, session.mode, session.userId);
    setPublishingLogs((prev) => [log, ...prev]);
  }

  async function handleSaveVideoProject(project: VideoProject) {
    if (!session) return;
    await storageService.saveVideoProject(project, session.mode);
    setVideoProjects((prev) => [project, ...prev.filter((v) => v.id !== project.id)]);
  }

  async function handleSavePolicyCheck(record: PolicyCheckRecord) {
    if (!session) return;
    await storageService.savePolicyCheck(record, session.mode, session.userId);
    setPolicyChecks((prev) => [record, ...prev.filter((c) => c.id !== record.id)]);
  }

  async function handleSavePlatformPolicy(policy: PlatformPolicyRef) {
    if (!session) return;
    await storageService.savePlatformPolicy(policy, session.mode);
    setPlatformPolicies((prev) => prev.map((p) => (p.id === policy.id ? policy : p)));
  }

  async function handleDeleteOpportunity(id: string) {
    if (!session) return;
    await storageService.deleteOpportunity(id, session.mode);
    setOpportunities((prev) => prev.filter((o) => o.id !== id));
    setContentVersions((prev) => prev.filter((v) => v.opportunityId !== id));
    setPosters((prev) => prev.filter((p) => p.opportunityId !== id));
  }

  if (!session) {
    return (
      <AuthGate
        uiLang={uiLang}
        onToggleUiLang={() => setUiLang((l) => (l === 'en' ? 'ta' : 'en'))}
        onAuthenticated={(s) => setSession(s)}
      />
    );
  }

  const copy = UI_COPY[uiLang];
  const navItems: {
    id: ActiveTab;
    step?: number;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: copy.nav.dashboard, icon: LayoutDashboard },
    { id: 'create', step: 1, label: copy.nav.create, icon: FilePlus2 },
    { id: 'translations', step: 2, label: copy.nav.translations, icon: Languages },
    { id: 'locations', step: 3, label: copy.nav.locations, icon: MapPin },
    { id: 'hashtags', step: 4, label: copy.nav.hashtags, icon: Hash },
    { id: 'poster', step: 5, label: copy.nav.posterStudio, icon: ImageIcon },
    { id: 'videos', step: 6, label: copy.nav.videoStudio, icon: Film },
    { id: 'review', step: 7, label: copy.nav.contentReview, icon: CheckSquare },
    { id: 'policy', step: 8, label: copy.nav.policy, icon: Scale },
    { id: 'publishing', step: 9, label: copy.nav.publishing, icon: Send },
    { id: 'calendar', step: 10, label: copy.nav.calendar, icon: Calendar },
    { id: 'library', label: copy.nav.library, icon: FolderKanban },
    { id: 'settings', label: copy.nav.settings, icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-teal-950 text-white border-r border-teal-900">
        <div className="p-4 border-b border-teal-900">
          <div className="flex items-center gap-2.5">
            <img
              src={AATHI_PROFILES.logoPath}
              alt="Aathi Connect"
              className="w-10 h-10 rounded-full object-cover border border-teal-400/50 bg-white"
            />
            <div>
              <h1 className="font-bold text-sm leading-tight">{copy.brandTitle}</h1>
              <p className="text-[11px] text-teal-300 leading-tight">{copy.brandSubtitle}</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-2.5 space-y-0.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'create') setEditingOpportunity(undefined);
                  setActiveTab(item.id);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-teal-700 text-white shadow-sm'
                    : 'text-teal-100/80 hover:bg-teal-900/70 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate flex-1 text-left">{item.label}</span>
                {item.step !== undefined && (
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
                      active ? 'bg-teal-900 text-teal-100' : 'bg-teal-900/60 text-teal-300'
                    }`}
                  >
                    {item.step}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-teal-900 space-y-2 text-[11px]">
          <div className="bg-teal-900/60 rounded-xl p-2 text-teal-100">
            {copy.noAutoPublishNotice}
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            {copy.signOut}
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-20 lg:pb-6">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 lg:hidden">
            <img
              src={AATHI_PROFILES.logoPath}
              alt="Aathi Connect"
              className="w-8 h-8 rounded-full object-cover border border-slate-200"
            />
            <span className="font-bold text-sm text-slate-900">{copy.brandTitle}</span>
          </div>

          <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500">
            <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">
              {session.mode === 'supabase' ? copy.cloudModeBadge : copy.localModeBadge}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                isOnline ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-100 text-amber-900'
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isOnline ? copy.online : copy.offline}</span>
            </span>

            {installPrompt && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {copy.installApp}
              </button>
            )}

            <button
              type="button"
              onClick={() => setUiLang((l) => (l === 'en' ? 'ta' : 'en'))}
              className="text-xs font-bold px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer"
            >
              {uiLang === 'en' ? 'தமிழ்' : 'EN'}
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700"
              title={copy.signOut}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {globalNotice && (
          <div className="mx-4 sm:mx-6 mt-4 bg-sky-50 border border-sky-200 text-sky-900 text-xs font-semibold rounded-xl px-4 py-2.5">
            {globalNotice}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              uiLang={uiLang}
              opportunities={opportunities}
              contentVersions={contentVersions}
              posters={posters}
              approvals={approvals}
              usage={usage}
              onNavigate={(tab, oppId) => {
                if (oppId) setSelectedOppId(oppId);
                if (tab === 'create') setEditingOpportunity(undefined);
                setActiveTab(tab);
              }}
            />
          )}

          {activeTab === 'create' && (
            <OpportunityFormView
              key={editingOpportunity?.id ?? 'new'}
              uiLang={uiLang}
              initialOpportunity={editingOpportunity}
              isOnline={isOnline}
              canUseEdgeAi={isSupabaseConfigured && session.mode === 'supabase'}
              onSaveDraft={handleSaveDraft}
              onGenerateContent={handleGenerateContent}
            />
          )}

          {activeTab === 'translations' && (
            <TranslationCentreView
              uiLang={uiLang}
              opportunities={opportunities}
              contentVersions={contentVersions}
              selectedOpportunityId={selectedOppId}
              isOnline={isOnline}
              canUseEdgeAi={isSupabaseConfigured && session.mode === 'supabase'}
              onSelectOpportunity={(id) => setSelectedOppId(id)}
              onSaveVersion={handleSaveVersion}
              onBumpUsage={(kind) => handleBumpUsage(kind)}
              onOpenPoster={(oppId, lang) => {
                setSelectedOppId(oppId);
                setPosterInitialLang(lang);
                setActiveTab('poster');
              }}
            />
          )}

          {activeTab === 'locations' && (
            <LocationManagerView
              uiLang={uiLang}
              opportunities={opportunities}
              selectedOpportunityId={selectedOppId}
              onSelectOpportunity={(id) => setSelectedOppId(id)}
              onSaveOpportunity={handleSaveOpportunity}
              onGoToTranslationCentre={(oppId) => {
                setSelectedOppId(oppId);
                setActiveTab('translations');
              }}
            />
          )}

          {activeTab === 'hashtags' && (
            <HashtagExplorerView
              uiLang={uiLang}
              opportunities={opportunities}
              contentVersions={contentVersions}
              selectedOpportunityId={selectedOppId}
              onSelectOpportunity={(id) => setSelectedOppId(id)}
              onSaveOpportunity={handleSaveOpportunity}
              onSaveVersion={handleSaveVersion}
            />
          )}

          {activeTab === 'review' && (
            <ContentReviewView
              uiLang={uiLang}
              opportunities={opportunities}
              contentVersions={contentVersions}
              approvals={approvals}
              selectedOpportunityId={selectedOppId}
              onSelectOpportunity={(id) => setSelectedOppId(id)}
              onSaveVersion={handleSaveVersion}
              onRecordApproval={handleRecordApproval}
              onOpenPosterStudio={(oppId, lang) => {
                setSelectedOppId(oppId);
                setPosterInitialLang(lang);
                setActiveTab('poster');
              }}
            />
          )}

          {activeTab === 'poster' && (
            <PosterStudioView
              key={`${selectedOppId ?? 'first'}-${posterInitialLang}`}
              uiLang={uiLang}
              opportunities={opportunities}
              contentVersions={contentVersions}
              posters={posters}
              selectedOpportunityId={selectedOppId}
              initialLang={posterInitialLang}
              onSavePoster={handleSavePoster}
              onSaveVersion={handleSaveVersion}
              onBumpAiUsage={() => handleBumpUsage('aiGenerations')}
              onRecordExport={() => handleBumpUsage('postersExported')}
            />
          )}

          {activeTab === 'videos' && (
            <VideoStudioView
              uiLang={uiLang}
              opportunities={opportunities}
              contentVersions={contentVersions}
              videoProjects={videoProjects}
              selectedOpportunityId={selectedOppId}
              onSelectOpportunity={(id) => setSelectedOppId(id)}
              onSaveVideoProject={handleSaveVideoProject}
              onRecordVideoExport={() => handleBumpUsage('videosExported')}
            />
          )}

          {activeTab === 'publishing' && (
            <PublishingCentreView
              uiLang={uiLang}
              opportunities={opportunities}
              contentVersions={contentVersions}
              posters={posters}
              videoProjects={videoProjects}
              socialAccounts={socialAccounts}
              publishingJobs={publishingJobs}
              publishingLogs={publishingLogs}
              selectedOpportunityId={selectedOppId}
              isOnline={isOnline}
              onSelectOpportunity={(id) => setSelectedOppId(id)}
              onSaveSocialAccount={handleSaveSocialAccount}
              onSavePublishingJob={handleSavePublishingJob}
              onDeletePublishingJob={handleDeletePublishingJob}
              onAddLog={handleAddPublishingLog}
            />
          )}

          {activeTab === 'calendar' && (
            <ContentCalendarView
              uiLang={uiLang}
              opportunities={opportunities}
              publishingJobs={publishingJobs}
              onOpenReview={(oppId) => {
                setSelectedOppId(oppId);
                setActiveTab('review');
              }}
              onOpenPublishing={(oppId) => {
                setSelectedOppId(oppId);
                setActiveTab('publishing');
              }}
            />
          )}

          {activeTab === 'policy' && (
            <PolicyComplianceView
              uiLang={uiLang}
              opportunities={opportunities}
              contentVersions={contentVersions}
              posters={posters}
              publishingJobs={publishingJobs}
              platformPolicies={platformPolicies}
              policyChecks={policyChecks}
              reviewerEmail={session.email}
              selectedOpportunityId={selectedOppId}
              onSelectOpportunity={(id) => setSelectedOppId(id)}
              onSavePolicyCheck={handleSavePolicyCheck}
              onSavePlatformPolicy={handleSavePlatformPolicy}
            />
          )}

          {activeTab === 'library' && (
            <ContentLibraryView
              uiLang={uiLang}
              opportunities={opportunities}
              contentVersions={contentVersions}
              posters={posters}
              onEditOpportunity={(opp) => {
                setEditingOpportunity(opp);
                setActiveTab('create');
              }}
              onReviewOpportunity={(id) => {
                setSelectedOppId(id);
                setActiveTab('review');
              }}
              onOpenPoster={(id) => {
                setSelectedOppId(id);
                setActiveTab('poster');
              }}
              onDeleteOpportunity={handleDeleteOpportunity}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsRoadmapView
              uiLang={uiLang}
              onToggleUiLang={() => setUiLang((l) => (l === 'en' ? 'ta' : 'en'))}
              session={session}
              isOnline={isOnline}
              usage={usage}
              canInstallPwa={Boolean(installPrompt)}
              onInstallPwa={handleInstallPwa}
            />
          )}
        </main>
      </div>

      {/* Mobile Scrollable Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 flex overflow-x-auto safe-pb">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'create') setEditingOpportunity(undefined);
                setActiveTab(item.id);
              }}
              className={`flex-none min-w-[74px] flex flex-col items-center justify-center py-2 px-2 text-[10px] font-semibold ${
                active ? 'text-teal-700 bg-teal-50/60' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="truncate max-w-[68px]">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default App;
