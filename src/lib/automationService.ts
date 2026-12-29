import { offlineDb } from './offlineDb';
import { supabase } from './supabase';
import type {
  AiProviderSettings,
  AuthMode,
  AutomationLog,
  AutomationSettings,
  GroqModelInfo,
  NotificationLog,
  ProviderKeyStatus,
  ResearchCandidate,
  ResearchEvidence,
  ResearchRun,
  ResearchSource,
  SocialPlatform,
  StorageCleanupSummary,
  StorageUsageSnapshot,
} from '../types/studio';

export const DEFAULT_AI_PROVIDER_SETTINGS: AiProviderSettings = {
  id: 'default',
  primaryProvider: 'groq',
  fallbackProvider: 'gemini',
  groqEnabled: true,
  geminiEnabled: true,
  contentModel: 'llama-3.3-70b-versatile',
  translationModel: 'llama-3.3-70b-versatile',
  researchModel: 'llama-3.3-70b-versatile',
  visionModel: 'meta-llama/llama-4-scout-17b-16e-instruct',
  fallbackGeminiModel: 'gemini-2.5-flash',
  allowPaidServices: false,
  lastTestedAt: null,
  lastTestStatus: null,
  lastError: null,
  lastRateLimit: {},
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_AUTOMATION_SETTINGS: AutomationSettings = {
  id: 'default',
  dailyDiscoveryEnabled: true,
  paused: false,
  scheduleTimeIst: '07:00',
  timezone: 'Asia/Kolkata',
  maxDailyCandidates: 15,
  maxDailyDrafts: 5,
  autoTranslateLanguages: ['en', 'ta'],
  autoGeneratePosters: true,
  autoGenerateVideoScripts: false,
  notifyOnCompletion: true,
  notifyOnFailure: true,
  retentionDays: 30,
  storageQuotaLimitGb: 4.5,
  storageAutoCleanupEnabled: true,
  lastCleanupAt: null,
  lastCleanupSummary: null,
  lastScheduledRunAt: null,
  updatedAt: new Date().toISOString(),
};

function mapAiSettingsFromRow(r: Record<string, unknown>): AiProviderSettings {
  return {
    id: String(r.id ?? 'default'),
    primaryProvider: (r.primary_provider as AiProviderSettings['primaryProvider']) ?? 'groq',
    fallbackProvider: (r.fallback_provider as AiProviderSettings['fallbackProvider']) ?? 'gemini',
    groqEnabled: Boolean(r.groq_enabled ?? true),
    geminiEnabled: Boolean(r.gemini_enabled ?? true),
    contentModel: String(r.content_model ?? 'llama-3.3-70b-versatile'),
    translationModel: String(r.translation_model ?? 'llama-3.3-70b-versatile'),
    researchModel: String(r.research_model ?? 'llama-3.3-70b-versatile'),
    visionModel: String(r.vision_model ?? 'meta-llama/llama-4-scout-17b-16e-instruct'),
    fallbackGeminiModel: String(r.fallback_gemini_model ?? 'gemini-2.5-flash'),
    allowPaidServices: Boolean(r.allow_paid_services ?? false),
    lastTestedAt: (r.last_tested_at as string | null) ?? null,
    lastTestStatus: (r.last_test_status as string | null) ?? null,
    lastError: (r.last_error as string | null) ?? null,
    lastRateLimit: (r.last_rate_limit as Record<string, string>) ?? {},
    updatedAt: String(r.updated_at ?? new Date().toISOString()),
  };
}

function mapAutomationSettingsFromRow(r: Record<string, unknown>): AutomationSettings {
  return {
    id: String(r.id ?? 'default'),
    dailyDiscoveryEnabled: Boolean(r.daily_discovery_enabled ?? true),
    paused: Boolean(r.paused ?? false),
    scheduleTimeIst: String(r.schedule_time_ist ?? '07:00'),
    timezone: String(r.timezone ?? 'Asia/Kolkata'),
    maxDailyCandidates: Number(r.max_daily_candidates ?? 15),
    maxDailyDrafts: Number(r.max_daily_drafts ?? 5),
    autoTranslateLanguages: Array.isArray(r.auto_translate_languages)
      ? (r.auto_translate_languages as AutomationSettings['autoTranslateLanguages'])
      : ['en', 'ta'],
    autoGeneratePosters: Boolean(r.auto_generate_posters ?? true),
    autoGenerateVideoScripts: Boolean(r.auto_generate_video_scripts ?? false),
    notifyOnCompletion: Boolean(r.notify_on_completion ?? true),
    notifyOnFailure: Boolean(r.notify_on_failure ?? true),
    retentionDays: Number(r.retention_days ?? 30),
    storageQuotaLimitGb: Number(r.storage_quota_limit_gb ?? 4.5),
    storageAutoCleanupEnabled: Boolean(r.storage_auto_cleanup_enabled ?? true),
    lastCleanupAt: (r.last_cleanup_at as string | null) ?? null,
    lastCleanupSummary: (r.last_cleanup_summary as StorageCleanupSummary | null) ?? null,
    lastScheduledRunAt: (r.last_scheduled_run_at as string | null) ?? null,
    updatedAt: String(r.updated_at ?? new Date().toISOString()),
  };
}

async function extractEdgeError(error: unknown): Promise<string> {
  if (!error || typeof error !== 'object') return 'Edge Function request failed';
  const errObj = error as { message?: string; context?: Response };
  if (errObj.context && typeof errObj.context.text === 'function') {
    try {
      const raw = await errObj.context.clone().text();
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as { message?: string; error?: string };
          return parsed.message || parsed.error || raw;
        } catch {
          return raw;
        }
      }
    } catch {
      // fall through
    }
  }
  return errObj.message || 'Edge Function request failed';
}

export const automationService = {
  async loadAutomationBundle(mode: AuthMode): Promise<{
    aiSettings: AiProviderSettings;
    automationSettings: AutomationSettings;
    sources: ResearchSource[];
    runs: ResearchRun[];
    candidates: ResearchCandidate[];
    evidence: ResearchEvidence[];
    logs: AutomationLog[];
    notifications: NotificationLog[];
  }> {
    const [localAi, localAuto, localRuns, localCands, localLogs, localNotifs] = await Promise.all([
      offlineDb.getAiProviderSettings(),
      offlineDb.getAutomationSettings(),
      offlineDb.listResearchRuns(),
      offlineDb.listResearchCandidates(),
      offlineDb.listAutomationLogs(),
      offlineDb.listNotificationLogs(),
    ]);

    if (mode === 'supabase' && supabase && navigator.onLine) {
      try {
        const [
          aiRes,
          autoRes,
          srcRes,
          runRes,
          candRes,
          evRes,
          logRes,
          notifRes,
        ] = await Promise.all([
          supabase.from('ai_provider_settings').select('*').eq('id', 'default').maybeSingle(),
          supabase.from('automation_settings').select('*').eq('id', 'default').maybeSingle(),
          supabase.from('research_sources').select('*').order('name', { ascending: true }),
          supabase.from('research_runs').select('*').order('started_at', { ascending: false }).limit(30),
          supabase.from('research_candidates').select('*').order('created_at', { ascending: false }).limit(80),
          supabase.from('research_evidence').select('*').order('checked_at', { ascending: false }).limit(80),
          supabase.from('automation_logs').select('*').order('created_at', { ascending: false }).limit(100),
          supabase.from('notification_logs').select('*').order('created_at', { ascending: false }).limit(60),
        ]);

        const aiSettings = aiRes.data
          ? mapAiSettingsFromRow(aiRes.data as Record<string, unknown>)
          : (localAi ?? DEFAULT_AI_PROVIDER_SETTINGS);
        const automationSettings = autoRes.data
          ? mapAutomationSettingsFromRow(autoRes.data as Record<string, unknown>)
          : (localAuto ?? DEFAULT_AUTOMATION_SETTINGS);

        const sources: ResearchSource[] = (srcRes.data ?? []).map((s) => ({
          id: s.id,
          name: s.name,
          sourceKind: s.source_kind,
          category: s.category,
          feedUrl: s.feed_url,
          homepageUrl: s.homepage_url,
          scope: s.scope,
          stateName: s.state_name,
          defaultLanguages: s.default_languages ?? ['en'],
          isPermitted: s.is_permitted,
          isActive: s.is_active,
          notes: s.notes,
          lastFetchedAt: s.last_fetched_at,
          lastStatus: s.last_status,
        }));

        const runs: ResearchRun[] = (runRes.data ?? []).map((r) => ({
          id: r.id,
          runDateIst: r.run_date_ist,
          triggerType: r.trigger_type,
          status: r.status,
          sourcesChecked: r.sources_checked ?? 0,
          candidatesFound: r.candidates_found ?? 0,
          verifiedCount: r.verified_count ?? 0,
          draftsCreated: r.drafts_created ?? 0,
          duplicatesSkipped: r.duplicates_skipped ?? 0,
          providerUsed: r.provider_used,
          summary: r.summary,
          reportMarkdown: r.report_markdown,
          errorMessage: r.error_message,
          startedAt: r.started_at,
          completedAt: r.completed_at,
        }));

        const candidates: ResearchCandidate[] = (candRes.data ?? []).map((c) => ({
          id: c.id,
          runId: c.run_id,
          sourceId: c.source_id,
          title: c.title,
          category: c.category,
          sourceUrl: c.source_url,
          canonicalHash: c.canonical_hash,
          publicationDate: c.publication_date,
          deadline: c.deadline,
          targetAudience: c.target_audience,
          applicableLocations: c.applicable_locations ?? ['India'],
          suggestedLanguages: c.suggested_languages ?? ['en', 'ta'],
          suggestedHashtags: c.suggested_hashtags ?? [],
          whyUseful: c.why_useful ?? '',
          measuredSignals: c.measured_signals ?? {},
          aiEstimates: c.ai_estimates ?? {},
          overallScore: c.overall_score ?? 0,
          verificationStatus: c.verification_status,
          draftStatus: c.draft_status,
          opportunityId: c.opportunity_id,
          createdAt: c.created_at,
        }));

        const evidence: ResearchEvidence[] = (evRes.data ?? []).map((e) => ({
          id: e.id,
          candidateId: e.candidate_id,
          fetchedUrl: e.fetched_url,
          httpStatus: e.http_status ?? 0,
          contentType: e.content_type ?? '',
          pageTitle: e.page_title ?? '',
          publishedAtDetected: e.published_at_detected,
          excerpt: e.excerpt ?? '',
          verifiedOk: Boolean(e.verified_ok),
          checkedAt: e.checked_at,
        }));

        const logs: AutomationLog[] = (logRes.data ?? []).map((l) => ({
          id: l.id,
          workflowName: l.workflow_name,
          level: l.level,
          message: l.message,
          metadata: l.metadata ?? {},
          createdAt: l.created_at,
        }));

        const notifications: NotificationLog[] = (notifRes.data ?? []).map((n) => ({
          id: n.id,
          category: n.category,
          title: n.title,
          body: n.body,
          actionTab: n.action_tab,
          relatedOpportunityId: n.related_opportunity_id,
          isRead: Boolean(n.is_read),
          deliveredBrowser: Boolean(n.delivered_browser),
          createdAt: n.created_at,
        }));

        return {
          aiSettings,
          automationSettings,
          sources,
          runs: runs.length > 0 ? runs : localRuns,
          candidates: candidates.length > 0 ? candidates : localCands,
          evidence,
          logs: logs.length > 0 ? logs : localLogs,
          notifications: notifications.length > 0 ? notifications : localNotifs,
        };
      } catch {
        // Fallback cleanly to local IndexedDB cache when offline or migration not yet run
      }
    }

    return {
      aiSettings: localAi ?? DEFAULT_AI_PROVIDER_SETTINGS,
      automationSettings: localAuto ?? DEFAULT_AUTOMATION_SETTINGS,
      sources: [],
      runs: localRuns.sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
      candidates: localCands.sort((a, b) => b.overallScore - a.overallScore),
      evidence: [],
      logs: localLogs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      notifications: localNotifs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    };
  },

  async saveAiSettings(settings: AiProviderSettings, mode: AuthMode, userId?: string): Promise<void> {
    await offlineDb.saveAiProviderSettings(settings);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('ai_provider_settings').upsert({
        id: 'default',
        primary_provider: settings.primaryProvider,
        fallback_provider: settings.fallbackProvider,
        groq_enabled: settings.groqEnabled,
        gemini_enabled: settings.geminiEnabled,
        content_model: settings.contentModel,
        translation_model: settings.translationModel,
        research_model: settings.researchModel,
        vision_model: settings.visionModel,
        fallback_gemini_model: settings.fallbackGeminiModel,
        allow_paid_services: settings.allowPaidServices,
        updated_by: userId ?? null,
        updated_at: new Date().toISOString(),
      });
    }
  },

  async saveAutomationSettings(settings: AutomationSettings, mode: AuthMode, userId?: string): Promise<void> {
    await offlineDb.saveAutomationSettings(settings);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      const baseRow = {
        id: 'default',
        daily_discovery_enabled: settings.dailyDiscoveryEnabled,
        paused: settings.paused,
        schedule_time_ist: settings.scheduleTimeIst,
        timezone: settings.timezone,
        max_daily_candidates: settings.maxDailyCandidates,
        max_daily_drafts: settings.maxDailyDrafts,
        auto_translate_languages: settings.autoTranslateLanguages,
        auto_generate_posters: settings.autoGeneratePosters,
        auto_generate_video_scripts: settings.autoGenerateVideoScripts,
        notify_on_completion: settings.notifyOnCompletion,
        notify_on_failure: settings.notifyOnFailure,
        updated_by: userId ?? null,
        updated_at: new Date().toISOString(),
      };
      const extendedRes = await supabase.from('automation_settings').upsert({
        ...baseRow,
        retention_days: settings.retentionDays ?? 30,
        storage_quota_limit_gb: settings.storageQuotaLimitGb ?? 4.5,
        storage_auto_cleanup_enabled: settings.storageAutoCleanupEnabled !== false,
      });
      if (extendedRes.error) {
        // Fallback safely if the retention SQL migration hasn't been executed yet
        await supabase.from('automation_settings').upsert(baseRow);
      }
    }
  },

  async fetchProviderStatus(): Promise<{ settings: AiProviderSettings; keys: ProviderKeyStatus } | null> {
    if (!supabase || !navigator.onLine) return null;
    const { data, error } = await supabase.functions.invoke('generate-content', {
      body: { mode: 'get_provider_status' },
    });
    if (error || !data) return null;
    return {
      settings: data.settings
        ? mapAiSettingsFromRow(data.settings as Record<string, unknown>)
        : DEFAULT_AI_PROVIDER_SETTINGS,
      keys: data.keys as ProviderKeyStatus,
    };
  },

  async saveServerProviderKey(providerName: 'groq' | 'gemini', apiKey: string): Promise<{
    saved: boolean;
    hint?: string;
    cleared?: boolean;
    error?: string;
  }> {
    if (!supabase || !navigator.onLine) {
      return { saved: false, error: 'Internet & Supabase login required to store server-side keys.' };
    }
    const { data, error } = await supabase.functions.invoke('generate-content', {
      body: { mode: 'save_provider_key', providerName, apiKey },
    });
    if (error) return { saved: false, error: await extractEdgeError(error) };
    return (data ?? { saved: false }) as { saved: boolean; hint?: string; cleared?: boolean };
  },

  async listGroqModels(): Promise<GroqModelInfo[]> {
    if (!supabase || !navigator.onLine) throw new Error('Online connection required.');
    const { data, error } = await supabase.functions.invoke('generate-content', {
      body: { mode: 'list_groq_models' },
    });
    if (error) throw new Error(await extractEdgeError(error));
    if (data?.error) throw new Error(data.message || data.error);
    return (data?.models ?? []) as GroqModelInfo[];
  },

  async testGroqConnection(modelToTest?: string): Promise<{
    ok: boolean;
    model?: string;
    autoSwitched?: boolean;
    availableModels?: GroqModelInfo[];
    rateLimit?: Record<string, string>;
    message?: string;
  }> {
    if (!supabase || !navigator.onLine) {
      return { ok: false, message: 'Offline or Supabase unavailable.' };
    }
    const { data, error } = await supabase.functions.invoke('generate-content', {
      body: { mode: 'test_groq', modelToTest },
    });
    if (error) return { ok: false, message: await extractEdgeError(error) };
    return data as {
      ok: boolean;
      model?: string;
      autoSwitched?: boolean;
      availableModels?: GroqModelInfo[];
      rateLimit?: Record<string, string>;
      message?: string;
    };
  },

  async triggerDailyDiscoveryNow(force = true): Promise<Record<string, unknown>> {
    if (!supabase || !navigator.onLine) {
      throw new Error('Daily Discovery runs on Supabase Cloud and requires an active internet connection.');
    }
    const { data, error } = await supabase.functions.invoke('daily-discovery', {
      body: { triggerType: 'manual', force },
    });
    if (error) throw new Error(await extractEdgeError(error));
    if (data?.error) throw new Error(data.message || data.error);
    return (data ?? {}) as Record<string, unknown>;
  },

  async fetchStorageUsageStatus(): Promise<{
    usage: StorageUsageSnapshot;
    lastCleanupAt?: string | null;
    lastCleanupSummary?: StorageCleanupSummary | null;
  } | null> {
    if (!supabase || !navigator.onLine) return null;
    const { data, error } = await supabase.functions.invoke('daily-discovery', {
      body: { action: 'storage_status' },
    });
    if (error || !data || data.error) return null;
    return data as {
      usage: StorageUsageSnapshot;
      lastCleanupAt?: string | null;
      lastCleanupSummary?: StorageCleanupSummary | null;
    };
  },

  async runStorageCleanupNow(opts?: {
    retentionDays?: number;
    quotaLimitGb?: number;
  }): Promise<{ cleanup: StorageCleanupSummary; usage: StorageUsageSnapshot }> {
    const days = Math.max(1, opts?.retentionDays ?? 30);
    await offlineDb.pruneExpiredLocalRecords(days);
    if (!supabase || !navigator.onLine) {
      throw new Error('Cloud cleanup requires an active internet connection. Local IndexedDB cache was pruned.');
    }
    const { data, error } = await supabase.functions.invoke('daily-discovery', {
      body: {
        action: 'run_storage_cleanup',
        retentionDays: opts?.retentionDays,
        quotaLimitGb: opts?.quotaLimitGb,
      },
    });
    if (error) throw new Error(await extractEdgeError(error));
    if (data?.error) throw new Error(data.message || data.error);
    return data as { cleanup: StorageCleanupSummary; usage: StorageUsageSnapshot };
  },

  async extractImageWithVision(imageDataUrl: string): Promise<{
    provider: string;
    data: Record<string, unknown>;
  }> {
    if (!supabase || !navigator.onLine) {
      throw new Error('Vision OCR requires an internet connection.');
    }
    const { data, error } = await supabase.functions.invoke('generate-content', {
      body: { mode: 'vision_extract', imageDataUrl },
    });
    if (error) throw new Error(await extractEdgeError(error));
    if (data?.error) throw new Error(data.message || data.error);
    return data as { provider: string; data: Record<string, unknown> };
  },

  async extractFromSuppliedUrl(referenceUrl: string): Promise<{
    fetchedUrl: string;
    pageTitle: string;
    rawExtractedText: string;
    provider: string;
    data: Record<string, unknown>;
  }> {
    if (!supabase || !navigator.onLine) {
      throw new Error('Fetching a website link requires an internet connection and Supabase session.');
    }
    const { data, error } = await supabase.functions.invoke('generate-content', {
      body: { mode: 'extract_url', referenceUrl },
    });
    if (error) throw new Error(await extractEdgeError(error));
    if (data?.error) throw new Error(data.message || data.error);
    return data as {
      fetchedUrl: string;
      pageTitle: string;
      rawExtractedText: string;
      provider: string;
      data: Record<string, unknown>;
    };
  },

  async saveResearchSource(source: ResearchSource, mode: AuthMode): Promise<void> {
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('research_sources').upsert({
        id: source.id,
        name: source.name,
        source_kind: source.sourceKind,
        category: source.category,
        feed_url: source.feedUrl,
        homepage_url: source.homepageUrl,
        scope: source.scope,
        state_name: source.stateName ?? null,
        default_languages: source.defaultLanguages,
        is_permitted: source.isPermitted,
        is_active: source.isActive,
        notes: source.notes ?? null,
      });
    }
  },

  async deleteResearchSource(id: string, mode: AuthMode): Promise<void> {
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('research_sources').delete().eq('id', id);
    }
  },

  async restoreVerifiedIndianFeeds(mode: AuthMode): Promise<ResearchSource[]> {
    if (mode !== 'supabase' || !supabase || !navigator.onLine) return [];
    await supabase
      .from('research_sources')
      .delete()
      .in('feed_url', [
        'https://pib.gov.in/RssMain.aspx?ModId=8&Lang=1&Regid=3',
        'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=7',
      ]);

    const defaults = [
      {
        name: 'PIB Press Releases (Govt of India)',
        source_kind: 'rss',
        category: 'Government Schemes',
        feed_url: 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3',
        homepage_url: 'https://pib.gov.in',
        scope: 'all_india',
        state_name: null,
        default_languages: ['en', 'ta', 'hi'],
        is_permitted: true,
        is_active: true,
        notes: 'Official Press Information Bureau RSS feed',
      },
      {
        name: 'Indian Govt & PSU Recruitment Feed',
        source_kind: 'rss',
        category: 'Job Recruitment',
        feed_url: 'https://www.indgovtjobs.in/feeds/posts/default?alt=rss',
        homepage_url: 'https://www.indgovtjobs.in',
        scope: 'all_india',
        state_name: null,
        default_languages: ['en', 'ta'],
        is_permitted: true,
        is_active: true,
        notes: 'Permitted public RSS aggregating Indian govt/PSU vacancies and last dates',
      },
      {
        name: 'The Hindu Education & Scholarships RSS',
        source_kind: 'rss',
        category: 'Educational Opportunities',
        feed_url: 'https://www.thehindu.com/education/feeder/default.rss',
        homepage_url: 'https://www.thehindu.com/education/',
        scope: 'all_india',
        state_name: null,
        default_languages: ['en', 'ta'],
        is_permitted: true,
        is_active: true,
        notes: 'Permitted RSS feed for admissions, exams, scholarships, and courses',
      },
      {
        name: 'The Hindu Tamil Nadu Regional RSS',
        source_kind: 'rss',
        category: 'Government Schemes',
        feed_url: 'https://www.thehindu.com/news/national/tamil-nadu/feeder/default.rss',
        homepage_url: 'https://www.thehindu.com/news/national/tamil-nadu/',
        scope: 'state',
        state_name: 'Tamil Nadu',
        default_languages: ['ta', 'en'],
        is_permitted: true,
        is_active: true,
        notes: 'Permitted RSS feed covering Tamil Nadu schemes, youth & public notices',
      },
    ];

    await supabase.from('research_sources').upsert(defaults, { onConflict: 'feed_url' });
    const { data } = await supabase.from('research_sources').select('*').order('name', { ascending: true });
    return (data ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      sourceKind: s.source_kind,
      category: s.category,
      feedUrl: s.feed_url,
      homepageUrl: s.homepage_url,
      scope: s.scope,
      stateName: s.state_name,
      defaultLanguages: s.default_languages ?? ['en'],
      isPermitted: s.is_permitted,
      isActive: s.is_active,
      notes: s.notes,
      lastFetchedAt: s.last_fetched_at,
      lastStatus: s.last_status,
    }));
  },

  async saveSocialAccountSecret(params: {
    platform: SocialPlatform;
    secretAlias: string;
    accountSecretValue: string;
  }): Promise<{ saved: boolean; error?: string }> {
    if (!supabase || !navigator.onLine) {
      return { saved: false, error: 'Internet & Supabase login required to store server tokens.' };
    }
    const { data, error } = await supabase.functions.invoke('social-publish', {
      body: {
        action: 'save_account_secret',
        platform: params.platform,
        secretAlias: params.secretAlias,
        accountSecretValue: params.accountSecretValue,
      },
    });
    if (error) return { saved: false, error: error.message };
    return (data ?? { saved: false }) as { saved: boolean; error?: string };
  },

  async markAllNotificationsRead(mode: AuthMode): Promise<void> {
    const all = await offlineDb.listNotificationLogs();
    await Promise.all(
      all.filter((n) => !n.isRead).map((n) => offlineDb.saveNotificationLog({ ...n, isRead: true })),
    );
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('notification_logs').update({ is_read: true }).eq('is_read', false);
    }
  },
};
