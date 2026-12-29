import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  BarChart3,
  Bell,
  Bot,
  Calendar,
  Camera,
  CheckSquare,
  Clock,
  Cpu,
  Download,
  FilePlus2,
  Film,
  FolderKanban,
  Globe,
  Hash,
  Image as ImageIcon,
  Languages,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  MapPin,
  Mic,
  Radar,
  Scale,
  SearchCheck,
  Send,
  Settings,
  Sparkles,
  Tv,
  Users,
  Video,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AiContentGeneratorView } from './components/AiContentGeneratorView';
import { AiSettingsView } from './components/AiSettingsView';
import { AnalyticsCostView } from './components/AnalyticsCostView';
import { AuthGate } from './components/AuthGate';
import { AutomationSettingsView } from './components/AutomationSettingsView';
import { ContentCalendarView } from './components/ContentCalendarView';
import { ContentLibraryView } from './components/ContentLibraryView';
import { ContentReviewView } from './components/ContentReviewView';
import { DailyDiscoveryView } from './components/DailyDiscoveryView';
import { DashboardView } from './components/DashboardView';
import { ErrorLogsView } from './components/ErrorLogsView';
import { HashtagExplorerView } from './components/HashtagExplorerView';
import { LocationManagerView } from './components/LocationManagerView';
import { OpportunityFormView } from './components/OpportunityFormView';
import { PolicyComplianceView } from './components/PolicyComplianceView';
import { PodcastCreatorEditorView } from './components/podcast/PodcastCreatorEditorView';
import { PodcastSettingsAndLibraryView } from './components/podcast/PodcastSettingsAndLibraryView';
import { PosterStudioView } from './components/PosterStudioView';
import { PublishingCentreView } from './components/PublishingCentreView';
import { SettingsRoadmapView } from './components/SettingsRoadmapView';
import { SocialChannelsView } from './components/SocialChannelsView';
import { TranslationCentreView } from './components/TranslationCentreView';
import { VideoStudioView } from './components/VideoStudioView';
import { AATHI_PROFILES, UI_COPY } from './data/uiStrings';
import {
  automationService,
  DEFAULT_AI_PROVIDER_SETTINGS,
  DEFAULT_AUTOMATION_SETTINGS,
} from './lib/automationService';
import { generateContentWithFallback } from './lib/contentGenerator';
import { emitStudioNotification } from './lib/notifications';
import { offlineDb } from './lib/offlineDb';
import { DEFAULT_PODCAST_VOICE_SETTINGS, podcastService } from './lib/podcastService';
import { createDefaultPosterProject } from './lib/posterEngine';
import {
  DEFAULT_POLICY_REFERENCES,
  DEFAULT_SOCIAL_ACCOUNTS,
  storageService,
} from './lib/storageService';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import type { PodcastProject, PodcastVoiceSettings } from './types/podcast';
import type {
  AiProviderSettings,
  ApprovalRecord,
  AuthSession,
  AutomationLog,
  AutomationSettings,
  ContentVersion,
  LanguageCode,
  NotificationLog,
  Opportunity,
  OpportunityCategory,
  PlatformPolicyRef,
  PolicyCheckRecord,
  PosterDesignStyle,
  PosterProject,
  PublishingJob,
  PublishingLog,
  ResearchCandidate,
  ResearchEvidence,
  ResearchRun,
  ResearchSource,
  SocialAccount,
  UILanguage,
  UsageStats,
  VideoProject,
} from './types/studio';

export type ActiveTab =
  | 'dashboard'
  | 'create'
  | 'discovery'
  | 'research_results'
  | 'ai_generator'
  | 'translations'
  | 'poster'
  | 'videos'
  | 'hashtags'
  | 'locations'
  | 'youtube_channels'
  | 'facebook_pages'
  | 'instagram_accounts'
  | 'review'
  | 'publishing'
  | 'calendar'
  | 'analytics'
  | 'groq_settings'
  | 'ai_settings'
  | 'automation_settings'
  | 'library'
  | 'error_logs'
  | 'policy'
  | 'settings'
  | 'podcast_create'
  | 'podcast_single'
  | 'podcast_two'
  | 'podcast_library'
  | 'podcast_voices'
  | 'podcast_video_settings'
  | 'podcast_languages'
  | 'podcast_templates'
  | 'podcast_history';

function pickStyleForCategory(category: OpportunityCategory): PosterDesignStyle {
  switch (category) {
    case 'government_scheme':
      return 'government';
    case 'scholarship_education':
    case 'free_course_training':
      return 'education';
    case 'youth_programme_event':
    case 'internship_apprenticeship':
      return 'youth';
    case 'job_recruitment':
      return 'corporate';
    case 'skill_development':
      return 'modern';
    case 'career_guidance':
      return 'professional';
    default:
      return 'modern';
  }
}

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

  // Automation, Groq, Discovery & Notifications State
  const [aiSettings, setAiSettings] = useState<AiProviderSettings>(DEFAULT_AI_PROVIDER_SETTINGS);
  const [automationSettings, setAutomationSettings] = useState<AutomationSettings>(
    DEFAULT_AUTOMATION_SETTINGS,
  );
  const [researchSources, setResearchSources] = useState<ResearchSource[]>([]);
  const [researchRuns, setResearchRuns] = useState<ResearchRun[]>([]);
  const [researchCandidates, setResearchCandidates] = useState<ResearchCandidate[]>([]);
  const [researchEvidence, setResearchEvidence] = useState<ResearchEvidence[]>([]);
  const [automationLogs, setAutomationLogs] = useState<AutomationLog[]>([]);
  const [notifications, setNotifications] = useState<NotificationLog[]>([]);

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
  const [podcastProjects, setPodcastProjects] = useState<PodcastProject[]>([]);
  const [activePodcastId, setActivePodcastId] = useState<string | undefined>(undefined);
  const [podcastVoiceSettings, setPodcastVoiceSettings] = useState<PodcastVoiceSettings>(
    DEFAULT_PODCAST_VOICE_SETTINGS,
  );
  const [podcastTemplatePreset, setPodcastTemplatePreset] = useState<Partial<PodcastProject> | null>(null);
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
    let cancelled = false;
    Promise.all([
      storageService.loadAll(session.mode, isOnline),
      automationService.loadAutomationBundle(session.mode),
      podcastService.loadPodcastData(session.mode),
    ]).then(([res, autoBundle, podcastBundle]) => {
      if (cancelled) return;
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

      setAiSettings(autoBundle.aiSettings);
      setAutomationSettings(autoBundle.automationSettings);
      setResearchSources(autoBundle.sources);
      setResearchRuns(autoBundle.runs);
      setResearchCandidates(autoBundle.candidates);
      setResearchEvidence(autoBundle.evidence);
      setAutomationLogs(autoBundle.logs);
      setNotifications(autoBundle.notifications);

      setPodcastProjects(podcastBundle.projects);
      setPodcastVoiceSettings(podcastBundle.voiceSettings);

      if (autoBundle.automationSettings.storageAutoCleanupEnabled !== false) {
        void offlineDb.pruneExpiredLocalRecords(
          autoBundle.automationSettings.retentionDays ?? 30,
        );
      }
    });
    return () => {
      cancelled = true;
    };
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
    setSelectedOppId(opp.id);
    setEditingOpportunity(undefined);
    setActiveTab('ai_generator');
    setGlobalNotice('Draft saved! Moved automatically to Step 3: AI Content Generator.');
    setTimeout(() => setGlobalNotice(null), 5000);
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

    // Auto-create an editable category-matched primary poster draft if none exists yet for this opportunity
    const existingPoster = posters.find((p) => p.opportunityId === opp.id);
    if (!existingPoster && generatedVersions.length > 0) {
      const primaryVer =
        generatedVersions.find((v) => v.languageCode === 'ta') ?? generatedVersions[0];
      const autoStyle = pickStyleForCategory(opp.category);
      const autoPoster = await createDefaultPosterProject(
        opp,
        primaryVer,
        primaryVer.languageCode,
        'instagram_portrait',
        autoStyle,
      );
      await storageService.savePoster(
        autoPoster,
        { w: 1080, h: 1350 },
        session.mode,
        session.userId,
      );
      setPosters((prev) => [autoPoster, ...prev]);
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

    const notif = await emitStudioNotification({
      category: 'new_draft',
      title: `New Draft Ready: ${updatedOpp.title.slice(0, 60)}`,
      body: `Generated ${generatedVersions.length} language version(s) + editable poster draft. Ready for your review.`,
      actionTab: 'review',
      relatedOpportunityId: updatedOpp.id,
      mode: session.mode,
    });
    setNotifications((prev) => [notif, ...prev]);

    if (fallbackNote) {
      setGlobalNotice(fallbackNote);
      setTimeout(() => setGlobalNotice(null), 6000);
    }
  }

  async function handleRunBatchAutomation(opp: Opportunity, langs: LanguageCode[]) {
    const withLangs: Opportunity = { ...opp, targetLanguages: langs };
    await handleGenerateContent(withLangs, isSupabaseConfigured && session?.mode === 'supabase' && isOnline);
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

    if (decision === 'approved') {
      setSelectedOppId(oppId);
      setActiveTab('publishing');
      setGlobalNotice('Approved! Moved automatically to Step 10: Publishing Matrix.');
      setTimeout(() => setGlobalNotice(null), 5000);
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
    setSocialAccounts((prev) => {
      const exists = prev.some((a) => a.id === acc.id);
      return exists ? prev.map((a) => (a.id === acc.id ? acc : a)) : [...prev, acc];
    });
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

    if (action.includes('FAILED') && automationSettings.notifyOnFailure) {
      const n = await emitStudioNotification({
        category: 'publishing_failed',
        title: 'Publishing Failed / Blocked',
        body: details,
        actionTab: 'error_logs',
        mode: session.mode,
      });
      setNotifications((prev) => [n, ...prev]);
    }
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

  async function handleRunDiscoveryNow() {
    if (!session) return;
    await automationService.triggerDailyDiscoveryNow(true);
    const [res, autoBundle] = await Promise.all([
      storageService.loadAll(session.mode, isOnline),
      automationService.loadAutomationBundle(session.mode),
    ]);
    setOpportunities(res.opportunities);
    setContentVersions(res.contentVersions);
    setPosters(res.posters);
    setResearchSources(autoBundle.sources);
    setResearchRuns(autoBundle.runs);
    setResearchCandidates(autoBundle.candidates);
    setResearchEvidence(autoBundle.evidence);
    setAutomationLogs(autoBundle.logs);
    setNotifications(autoBundle.notifications);
    setGlobalNotice('Daily Discovery completed. Check Research Results & Approval Centre.');
    setTimeout(() => setGlobalNotice(null), 6000);
  }

  async function handleSaveAiSettings(next: AiProviderSettings) {
    if (!session) return;
    await automationService.saveAiSettings(next, session.mode, session.userId);
    setAiSettings(next);
  }

  async function handleSaveAutomationSettings(next: AutomationSettings) {
    if (!session) return;
    await automationService.saveAutomationSettings(next, session.mode, session.userId);
    setAutomationSettings(next);
  }

  async function handleSaveResearchSource(source: ResearchSource) {
    if (!session) return;
    await automationService.saveResearchSource(source, session.mode);
    setResearchSources((prev) => {
      const exists = prev.some((s) => s.id === source.id);
      return exists ? prev.map((s) => (s.id === source.id ? source : s)) : [source, ...prev];
    });
  }

  async function handleDeleteResearchSource(id: string) {
    if (!session) return;
    await automationService.deleteResearchSource(id, session.mode);
    setResearchSources((prev) => prev.filter((s) => s.id !== id));
  }

  async function handleRestoreVerifiedFeeds() {
    if (!session) return;
    const synced = await automationService.restoreVerifiedIndianFeeds(session.mode);
    if (synced.length > 0) setResearchSources(synced);
    setGlobalNotice('Synced 4 verified live Indian official/jobs/education RSS feeds.');
    setTimeout(() => setGlobalNotice(null), 5000);
  }

  async function handleMarkNotificationsRead() {
    if (!session) return;
    await automationService.markAllNotificationsRead(session.mode);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  }

  async function handleSavePodcastProject(proj: PodcastProject) {
    if (!session) return;
    await podcastService.saveProject(proj, session.mode, session.userId);
    setPodcastProjects((prev) => [proj, ...prev.filter((p) => p.id !== proj.id)]);
    setActivePodcastId(proj.id);
  }

  async function handleDeletePodcastProject(id: string) {
    if (!session) return;
    await podcastService.deleteProject(id, session.mode);
    setPodcastProjects((prev) => prev.filter((p) => p.id !== id));
    if (activePodcastId === id) setActivePodcastId(undefined);
  }

  async function handleSavePodcastVoiceSettings(next: PodcastVoiceSettings) {
    if (!session) return;
    await podcastService.saveVoiceSettings(next, session.mode, session.userId);
    setPodcastVoiceSettings(next);
  }

  async function handleSendPodcastToPublishingMatrix(params: {
    project: PodcastProject;
    languageCode: LanguageCode;
    videoStoragePath?: string;
  }) {
    if (!session) return;
    const p = params.project;
    const now = new Date().toISOString();
    let targetOppId = p.opportunityId;

    if (!targetOppId) {
      targetOppId = crypto.randomUUID();
      const createdOpp: Opportunity = {
        id: targetOppId,
        title: p.podcastTitle || p.announcementTitle || 'AI Podcast Episode',
        category: (p.category as OpportunityCategory) || 'government_scheme',
        organisationName: 'Aathi Connect AI Podcast Studio',
        sourceUrl: p.sourceUrl || '',
        applicationUrl: p.applicationUrl || '',
        description: p.fullInformation || p.youtubeDescription || p.podcastTitle,
        eligibility: p.importantInfo || '',
        ageLimit: '',
        qualification: '',
        locationScope: 'state',
        selectedStateCode: 'IN-TN',
        locationDetails: p.locationLabel || 'India',
        importantDates: p.deadline || '',
        applicationDeadline: p.deadline || '',
        contactPerson: '',
        contactMobile: p.contactDetails || '',
        contactEmail: '',
        fees: '',
        benefits: '',
        requiredDocuments: '',
        additionalNotes: '',
        sourceLanguage: params.languageCode,
        writingStyle: 'professional',
        targetLanguages: p.selectedLanguages.length ? p.selectedLanguages : [params.languageCode],
        documents: [],
        missingFields: [],
        verifiedFactsConfirmed: false,
        workflowStatus: 'awaiting_approval',
        createdAt: now,
        updatedAt: now,
      };
      await storageService.saveOpportunity(createdOpp, session.mode, session.userId);
      setOpportunities((prev) => [createdOpp, ...prev]);

      const ver: ContentVersion = {
        id: crypto.randomUUID(),
        opportunityId: targetOppId,
        languageCode: params.languageCode,
        locationLabel: p.locationLabel || 'India',
        generationMode: 'ai',
        writingStyle: 'professional',
        shortHeadline: (p.youtubeTitle || p.podcastTitle).slice(0, 120),
        detailedPost: p.youtubeDescription || p.fullInformation,
        instagramCaption: p.instagramCaption || p.youtubeDescription,
        facebookDescription: p.facebookCaption || p.youtubeDescription,
        youtubeTitle: (p.youtubeTitle || p.podcastTitle).slice(0, 96),
        youtubeDescription: p.youtubeDescription || p.fullInformation,
        whatsappMessage: `${p.podcastTitle}\n${p.applicationUrl || p.sourceUrl}`,
        telegramMessage: `${p.podcastTitle}\n${p.applicationUrl || p.sourceUrl}`,
        datesEligibilitySummary: p.deadline || p.importantInfo || '',
        callToAction: p.callToAction || p.applicationUrl || '',
        hashtags: p.hashtags,
        seoKeywords: p.seoKeywords,
        shortPosterText: p.podcastTitle,
        websiteBlogArticle: p.youtubeDescription || p.fullInformation,
        translationConfidence: 'needs_review',
        qualityWarning: 'Created from AI Podcast Studio — review & approve before publishing.',
        status: 'awaiting_approval',
        manuallyReviewed: false,
        createdAt: now,
        updatedAt: now,
      };
      await storageService.saveContentVersion(ver, session.mode);
      setContentVersions((prev) => [ver, ...prev]);
      await handleSavePodcastProject({ ...p, opportunityId: targetOppId });
    }

    if (params.videoStoragePath) {
      const vid: VideoProject = {
        id: crypto.randomUUID(),
        opportunityId: targetOppId,
        mode: 'ai_podcast',
        languageCode: params.languageCode,
        scriptText: p.dialogues.map((d) => `${d.speakerName}: ${d.dialogueText}`).join('\n'),
        disclosesAiMedia: p.disclosesAiMedia,
        slideDurationSec: 4,
        backgroundColor: p.thumbnail.bgColor,
        exportStoragePath: params.videoStoragePath,
        status: 'uploaded_cloud',
        createdAt: now,
        updatedAt: now,
      };
      await storageService.saveVideoProject(vid, session.mode);
      setVideoProjects((prev) => [vid, ...prev]);
    }

    const ytDedupe = `${targetOppId}:youtube:${p.locationLabel || 'India'}:${params.languageCode}:video:podcast:${p.id}`;
    if (!publishingJobs.some((j) => j.dedupeKey === ytDedupe)) {
      const ytAcc = socialAccounts.find((a) => a.platform === 'youtube' && a.isActive !== false);
      const job: PublishingJob = {
        id: crypto.randomUUID(),
        opportunityId: targetOppId,
        socialAccountId: ytAcc?.id,
        platform: 'youtube',
        locationLabel: p.locationLabel || 'India',
        languageCode: params.languageCode,
        formatType: 'video',
        dedupeKey: ytDedupe,
        status: 'pending',
        youtubeVisibility: 'public',
        createdAt: now,
        updatedAt: now,
      };
      await storageService.savePublishingJob(job, session.mode);
      setPublishingJobs((prev) => [job, ...prev]);
    }

    setSelectedOppId(targetOppId);
    setActiveTab('publishing');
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
  const unreadNotifs = notifications.filter((n) => !n.isRead).length;

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    stepNum?: string;
    sectionHeader?: string;
    group?: 'podcast';
  }[] = [
    { id: 'dashboard', label: uiLang === 'ta' ? 'முகப்பு' : 'Overview', icon: LayoutDashboard },
    // Step-by-Step Pipeline (1 -> 10)
    {
      id: 'create',
      label: uiLang === 'ta' ? 'என் தகவல்' : 'Submit My Content',
      icon: FilePlus2,
      stepNum: '1',
      sectionHeader: uiLang === 'ta' ? 'படிப்படியான செயல்முறை' : 'STEP-BY-STEP WORKFLOW',
    },
    { id: 'discovery', label: 'Daily Discovery', icon: Radar, stepNum: '2' },
    { id: 'research_results', label: 'Research Results', icon: SearchCheck },
    { id: 'ai_generator', label: 'AI Content Generator', icon: Sparkles, stepNum: '3' },
    { id: 'locations', label: copy.nav.locations, icon: MapPin, stepNum: '4' },
    { id: 'translations', label: copy.nav.translations, icon: Languages, stepNum: '5' },
    { id: 'hashtags', label: copy.nav.hashtags, icon: Hash, stepNum: '6' },
    { id: 'poster', label: 'Poster Generator', icon: ImageIcon, stepNum: '7' },
    { id: 'videos', label: 'Video Generator', icon: Film, stepNum: '8' },
    // AI PODCAST STUDIO (Audio/Video Studio before Approval)
    { id: 'podcast_create', label: 'Create Podcast', icon: Sparkles, stepNum: '8b', group: 'podcast' },
    { id: 'podcast_single', label: 'Single Presenter', icon: Mic, group: 'podcast' },
    { id: 'podcast_two', label: 'Two Presenters', icon: Users, group: 'podcast' },
    { id: 'podcast_library', label: 'Podcast Library', icon: FolderKanban, group: 'podcast' },
    { id: 'podcast_voices', label: 'Voice Settings', icon: Mic, group: 'podcast' },
    { id: 'podcast_video_settings', label: 'Video Settings', icon: Video, group: 'podcast' },
    { id: 'podcast_languages', label: 'Language Settings', icon: Languages, group: 'podcast' },
    { id: 'podcast_templates', label: 'Podcast Templates', icon: LayoutTemplate, group: 'podcast' },
    { id: 'podcast_history', label: 'Generation History', icon: Clock, group: 'podcast' },
    // Final Gate & Publishing
    { id: 'review', label: 'Approval Centre', icon: CheckSquare, stepNum: '9' },
    { id: 'publishing', label: 'Publishing Matrix', icon: Send, stepNum: '10' },
    { id: 'calendar', label: 'Publishing Calendar', icon: Calendar },
    // Channels, Archive & System Settings
    {
      id: 'library',
      label: copy.nav.library,
      icon: FolderKanban,
      sectionHeader: 'CHANNELS & ARCHIVE',
    },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'youtube_channels', label: 'YouTube Channels', icon: Tv },
    { id: 'facebook_pages', label: 'Facebook Pages', icon: Globe },
    { id: 'instagram_accounts', label: 'Instagram Accounts', icon: Camera },
    {
      id: 'groq_settings',
      label: 'Groq Settings',
      icon: Cpu,
      sectionHeader: 'AI & AUTOMATION SETTINGS',
    },
    { id: 'ai_settings', label: 'AI Provider Settings', icon: Bot },
    { id: 'automation_settings', label: 'Automation Settings', icon: Clock },
    { id: 'error_logs', label: 'Error Logs', icon: AlertOctagon, badge: unreadNotifs || undefined },
    { id: 'policy', label: 'Policy Checker', icon: Scale },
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
          {navItems.map((item, idx) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const showPodcastHeader =
              item.group === 'podcast' && navItems[idx - 1]?.group !== 'podcast';
            const showEndPodcastDivider =
              item.group !== 'podcast' && navItems[idx - 1]?.group === 'podcast';
            return (
              <React.Fragment key={item.id}>
                {item.sectionHeader && (
                  <div className="pt-3 pb-1 px-3 text-[10px] font-extrabold uppercase tracking-wider text-teal-300 border-t border-teal-900 mt-2">
                    {item.sectionHeader}
                  </div>
                )}
                {showPodcastHeader && (
                  <div className="pt-3 pb-1 px-3 text-[10px] font-extrabold uppercase tracking-wider text-amber-300 border-t border-teal-900 mt-2">
                    AI PODCAST STUDIO
                  </div>
                )}
                {showEndPodcastDivider && (
                  <div className="border-t border-teal-900 my-2" />
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (item.id === 'create') setEditingOpportunity(undefined);
                    setActiveTab(item.id);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-teal-700 text-white shadow-sm'
                      : 'text-teal-100/80 hover:bg-teal-900/70 hover:text-white'
                  }`}
                >
                  {item.stepNum ? (
                    <span
                      className={`w-5 h-5 rounded-full text-[10px] font-extrabold flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-white text-teal-900'
                          : 'bg-teal-900/90 text-teal-200 border border-teal-700/80'
                      }`}
                    >
                      {item.stepNum}
                    </span>
                  ) : (
                    <Icon className="w-4 h-4 shrink-0" />
                  )}
                  <span className="truncate flex-1 text-left">{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950">
                      {item.badge}
                    </span>
                  )}
                </button>
              </React.Fragment>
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
            <span className="px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 font-semibold">
              AI: {aiSettings.primaryProvider.toUpperCase()} ({aiSettings.contentModel})
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('error_logs')}
              className="relative p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
              title="Notifications & Error Logs"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifs > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadNotifs}
                </span>
              )}
            </button>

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
              videoProjects={videoProjects}
              publishingJobs={publishingJobs}
              approvals={approvals}
              researchRuns={researchRuns}
              researchCandidates={researchCandidates}
              automationSettings={automationSettings}
              usage={usage}
              onRunDiscoveryNow={handleRunDiscoveryNow}
              onNavigate={(tab, oppId) => {
                if (oppId) setSelectedOppId(oppId);
                if (tab === 'create') setEditingOpportunity(undefined);
                setActiveTab(tab as ActiveTab);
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

          {(activeTab === 'discovery' || activeTab === 'research_results') && (
            <DailyDiscoveryView
              viewMode={activeTab === 'discovery' ? 'discovery' : 'results'}
              isOnline={isOnline}
              automationSettings={automationSettings}
              sources={researchSources}
              runs={researchRuns}
              candidates={researchCandidates}
              evidence={researchEvidence}
              onRunDiscoveryNow={handleRunDiscoveryNow}
              onTogglePause={(paused) =>
                handleSaveAutomationSettings({ ...automationSettings, paused, updatedAt: new Date().toISOString() })
              }
              onSaveSource={handleSaveResearchSource}
              onDeleteSource={handleDeleteResearchSource}
              onRestoreDefaultSources={handleRestoreVerifiedFeeds}
              onOpenOpportunityInReview={(oppId) => {
                setSelectedOppId(oppId);
                setActiveTab('review');
              }}
            />
          )}

          {activeTab === 'ai_generator' && (
            <AiContentGeneratorView
              opportunities={opportunities}
              contentVersions={contentVersions}
              selectedOpportunityId={selectedOppId}
              isOnline={isOnline}
              onSelectOpportunity={(id) => setSelectedOppId(id)}
              onUpdateOpportunity={handleSaveOpportunity}
              onRunBatchAutomation={handleRunBatchAutomation}
              onOpenPosterStudio={(oppId) => {
                setSelectedOppId(oppId);
                setActiveTab('poster');
              }}
              onOpenReview={(oppId) => {
                setSelectedOppId(oppId);
                setActiveTab('review');
              }}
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
              onNextPoster={(oppId) => {
                setSelectedOppId(oppId);
                setActiveTab('poster');
              }}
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
              onOpenPodcastStudio={(oppId) => {
                setSelectedOppId(oppId);
                setActivePodcastId(undefined);
                setActiveTab('podcast_create');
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
              onOpenVideoStudio={(oppId) => {
                setSelectedOppId(oppId);
                setActiveTab('videos');
              }}
              onOpenReview={(oppId) => {
                setSelectedOppId(oppId);
                setActiveTab('review');
              }}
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
              onOpenReview={(oppId) => {
                setSelectedOppId(oppId);
                setActiveTab('review');
              }}
            />
          )}

          {(activeTab === 'youtube_channels' ||
            activeTab === 'facebook_pages' ||
            activeTab === 'instagram_accounts') && (
            <SocialChannelsView
              focusPlatform={
                activeTab === 'youtube_channels'
                  ? 'youtube'
                  : activeTab === 'facebook_pages'
                    ? 'facebook'
                    : 'instagram'
              }
              isOnline={isOnline}
              socialAccounts={socialAccounts}
              publishingJobs={publishingJobs}
              publishingLogs={publishingLogs}
              onSaveSocialAccount={handleSaveSocialAccount}
              onOpenPublishingMatrix={() => setActiveTab('publishing')}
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

          {activeTab === 'analytics' && (
            <AnalyticsCostView
              opportunities={opportunities}
              contentVersions={contentVersions}
              posters={posters}
              videoProjects={videoProjects}
              publishingJobs={publishingJobs}
              runs={researchRuns}
              candidates={researchCandidates}
              automationLogs={automationLogs}
              aiSettings={aiSettings}
              usage={usage}
            />
          )}

          {(activeTab === 'groq_settings' || activeTab === 'ai_settings') && (
            <AiSettingsView
              key={`${activeTab}-${aiSettings.updatedAt}`}
              focus={activeTab === 'groq_settings' ? 'groq' : 'providers'}
              authMode={session.mode}
              userId={session.userId}
              isOnline={isOnline}
              aiSettings={aiSettings}
              onSaveAiSettings={handleSaveAiSettings}
            />
          )}

          {activeTab === 'automation_settings' && (
            <AutomationSettingsView
              key={automationSettings.updatedAt}
              authMode={session.mode}
              automationSettings={automationSettings}
              onSaveAutomationSettings={handleSaveAutomationSettings}
              onRunDiscoveryNow={handleRunDiscoveryNow}
            />
          )}

          {activeTab === 'error_logs' && (
            <ErrorLogsView
              automationLogs={automationLogs}
              publishingJobs={publishingJobs}
              notifications={notifications}
              onMarkAllRead={handleMarkNotificationsRead}
              onNavigateTab={(tab, oppId) => {
                if (oppId) setSelectedOppId(oppId);
                setActiveTab(tab as ActiveTab);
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

          {(activeTab === 'podcast_create' ||
            activeTab === 'podcast_single' ||
            activeTab === 'podcast_two') && (
            <PodcastCreatorEditorView
              key={`${activeTab}-${activePodcastId ?? 'new'}-${selectedOppId ?? 'first'}-${podcastTemplatePreset?.durationPreset ?? 'default'}`}
              initialFormatLock={
                activeTab === 'podcast_single'
                  ? 'single_presenter'
                  : activeTab === 'podcast_two'
                    ? 'two_presenter'
                    : podcastTemplatePreset?.format
              }
              initialPreset={podcastTemplatePreset}
              opportunities={opportunities}
              contentVersions={contentVersions}
              selectedOpportunityId={selectedOppId}
              projects={podcastProjects}
              activeProjectId={activePodcastId}
              voiceSettings={podcastVoiceSettings}
              isOnline={isOnline}
              onSelectProject={(id) => setActivePodcastId(id)}
              onSaveProject={handleSavePodcastProject}
              onSendToPublishingMatrix={handleSendPodcastToPublishingMatrix}
            />
          )}

          {(activeTab === 'podcast_library' ||
            activeTab === 'podcast_voices' ||
            activeTab === 'podcast_video_settings' ||
            activeTab === 'podcast_languages' ||
            activeTab === 'podcast_templates' ||
            activeTab === 'podcast_history') && (
            <PodcastSettingsAndLibraryView
              section={activeTab}
              projects={podcastProjects}
              activeProject={
                podcastProjects.find((p) => p.id === activePodcastId) ?? podcastProjects[0]
              }
              voiceSettings={podcastVoiceSettings}
              isOnline={isOnline}
              onOpenProject={(id) => {
                setActivePodcastId(id);
                setActiveTab('podcast_create');
              }}
              onSaveProject={handleSavePodcastProject}
              onDeleteProject={handleDeletePodcastProject}
              onSaveVoiceSettings={handleSavePodcastVoiceSettings}
              onApplyTemplateToCreator={(preset) => {
                setPodcastTemplatePreset(preset);
                setActivePodcastId(undefined);
                setActiveTab('podcast_create');
              }}
              onQueueForPublishing={(proj) =>
                handleSendPodcastToPublishingMatrix({
                  project: proj,
                  languageCode: proj.primaryLanguage,
                  videoStoragePath: proj.videoStoragePath,
                })
              }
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
              <span className="truncate max-w-[70px]">
                {item.stepNum ? `${item.stepNum}. ` : ''}
                {item.label.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default App;
