import type { PodcastProject, PodcastVoiceSettings } from '../types/podcast';
import type {
  AiProviderSettings,
  ApprovalRecord,
  AutomationLog,
  AutomationSettings,
  ContentVersion,
  NotificationLog,
  Opportunity,
  PlatformPolicyRef,
  PolicyCheckRecord,
  PosterProject,
  PublishingJob,
  PublishingLog,
  ResearchCandidate,
  ResearchRun,
  SocialAccount,
  UsageStats,
  VideoProject,
} from '../types/studio';

const DB_NAME = 'aathi-connect-studio-db';
const DB_VERSION = 4;

const STORES = [
  'opportunities',
  'content_versions',
  'posters',
  'approvals',
  'social_accounts',
  'publishing_jobs',
  'publishing_logs',
  'video_projects',
  'podcast_projects',
  'platform_policies',
  'policy_checks',
  'research_runs',
  'research_candidates',
  'automation_logs',
  'notification_logs',
  'meta',
] as const;

type StoreName = (typeof STORES)[number];

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const storeName of STORES) {
        if (!db.objectStoreNames.contains(storeName)) {
          const keyPath = storeName === 'meta' ? 'key' : 'id';
          db.createObjectStore(storeName, { keyPath });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getAllFromStore<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T>(storeName: StoreName, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteFromStore(storeName: StoreName, id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getMeta<T>(key: string): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('meta', 'readonly');
    const req = tx.objectStore('meta').get(key);
    req.onsuccess = () => resolve((req.result?.value as T) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function setMeta<T>(key: string, value: T): Promise<void> {
  await putInStore('meta', { key, value });
}

async function hashPassphrase(passphrase: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${salt}:${passphrase}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface LocalAdminCredential {
  email: string;
  fullName: string;
  salt: string;
  hash: string;
  createdAt: string;
}

export const offlineDb = {
  // Opportunities
  listOpportunities: () => getAllFromStore<Opportunity>('opportunities'),
  saveOpportunity: (item: Opportunity) => putInStore('opportunities', item),
  deleteOpportunity: (id: string) => deleteFromStore('opportunities', id),

  // Content Versions
  listContentVersions: () => getAllFromStore<ContentVersion>('content_versions'),
  saveContentVersion: (item: ContentVersion) => putInStore('content_versions', item),
  deleteContentVersion: (id: string) => deleteFromStore('content_versions', id),

  // Posters
  listPosters: () => getAllFromStore<PosterProject>('posters'),
  savePoster: (item: PosterProject) => putInStore('posters', item),
  deletePoster: (id: string) => deleteFromStore('posters', id),

  // Approvals
  listApprovals: () => getAllFromStore<ApprovalRecord>('approvals'),
  saveApproval: (item: ApprovalRecord) => putInStore('approvals', item),

  // Phase 3: Social Accounts, Publishing Jobs & Logs
  listSocialAccounts: () => getAllFromStore<SocialAccount>('social_accounts'),
  saveSocialAccount: (item: SocialAccount) => putInStore('social_accounts', item),
  listPublishingJobs: () => getAllFromStore<PublishingJob>('publishing_jobs'),
  savePublishingJob: (item: PublishingJob) => putInStore('publishing_jobs', item),
  deletePublishingJob: (id: string) => deleteFromStore('publishing_jobs', id),
  listPublishingLogs: () => getAllFromStore<PublishingLog>('publishing_logs'),
  savePublishingLog: (item: PublishingLog) => putInStore('publishing_logs', item),

  // Phase 4: Video Projects
  listVideoProjects: () => getAllFromStore<VideoProject>('video_projects'),
  saveVideoProject: (item: VideoProject) => putInStore('video_projects', item),

  // Phase 5: Platform Policies & Checks
  listPlatformPolicies: () => getAllFromStore<PlatformPolicyRef>('platform_policies'),
  savePlatformPolicy: (item: PlatformPolicyRef) => putInStore('platform_policies', item),
  listPolicyChecks: () => getAllFromStore<PolicyCheckRecord>('policy_checks'),
  savePolicyCheck: (item: PolicyCheckRecord) => putInStore('policy_checks', item),

  // Podcast Studio
  listPodcastProjects: () => getAllFromStore<PodcastProject>('podcast_projects'),
  savePodcastProject: (item: PodcastProject) => putInStore('podcast_projects', item),
  deletePodcastProject: (id: string) => deleteFromStore('podcast_projects', id),
  async getPodcastVoiceSettings(): Promise<PodcastVoiceSettings | null> {
    return getMeta<PodcastVoiceSettings>('podcast_voice_settings');
  },
  async savePodcastVoiceSettings(value: PodcastVoiceSettings): Promise<void> {
    await setMeta('podcast_voice_settings', value);
  },

  // Automation, Daily Discovery & Notifications
  listResearchRuns: () => getAllFromStore<ResearchRun>('research_runs'),
  saveResearchRun: (item: ResearchRun) => putInStore('research_runs', item),
  listResearchCandidates: () => getAllFromStore<ResearchCandidate>('research_candidates'),
  saveResearchCandidate: (item: ResearchCandidate) => putInStore('research_candidates', item),
  listAutomationLogs: () => getAllFromStore<AutomationLog>('automation_logs'),
  saveAutomationLog: (item: AutomationLog) => putInStore('automation_logs', item),
  listNotificationLogs: () => getAllFromStore<NotificationLog>('notification_logs'),
  saveNotificationLog: (item: NotificationLog) => putInStore('notification_logs', item),

  async getAiProviderSettings(): Promise<AiProviderSettings | null> {
    return getMeta<AiProviderSettings>('ai_provider_settings');
  },
  async saveAiProviderSettings(value: AiProviderSettings): Promise<void> {
    await setMeta('ai_provider_settings', value);
  },
  async getAutomationSettings(): Promise<AutomationSettings | null> {
    return getMeta<AutomationSettings>('automation_settings');
  },
  async saveAutomationSettings(value: AutomationSettings): Promise<void> {
    await setMeta('automation_settings', value);
  },

  // Usage Stats
  async getUsageStats(): Promise<UsageStats> {
    const existing = await getMeta<UsageStats>('usage_stats');
    return {
      templateGenerations: existing?.templateGenerations ?? 0,
      aiGenerations: existing?.aiGenerations ?? 0,
      postersExported: existing?.postersExported ?? 0,
      documentsParsed: existing?.documentsParsed ?? 0,
      videosExported: existing?.videosExported ?? 0,
      lastUpdated: existing?.lastUpdated ?? new Date().toISOString(),
    };
  },
  async bumpUsage(field: keyof Omit<UsageStats, 'lastUpdated'>): Promise<UsageStats> {
    const current = await this.getUsageStats();
    const updated: UsageStats = {
      ...current,
      [field]: (current[field] ?? 0) + 1,
      lastUpdated: new Date().toISOString(),
    };
    await setMeta('usage_stats', updated);
    return updated;
  },

  // Local Admin Credential
  async getLocalAdmin(): Promise<LocalAdminCredential | null> {
    return getMeta<LocalAdminCredential>('local_admin_credential');
  },
  async setupLocalAdmin(email: string, fullName: string, passphrase: string): Promise<LocalAdminCredential> {
    const saltBytes = new Uint8Array(16);
    crypto.getRandomValues(saltBytes);
    const salt = Array.from(saltBytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const hash = await hashPassphrase(passphrase, salt);
    const cred: LocalAdminCredential = {
      email: email.trim().toLowerCase(),
      fullName: fullName.trim() || 'Studio Admin',
      salt,
      hash,
      createdAt: new Date().toISOString(),
    };
    await setMeta('local_admin_credential', cred);
    return cred;
  },
  async verifyLocalAdmin(passphrase: string): Promise<LocalAdminCredential | null> {
    const cred = await this.getLocalAdmin();
    if (!cred) return null;
    const candidate = await hashPassphrase(passphrase, cred.salt);
    return candidate === cred.hash ? cred : null;
  },
  async getActiveLocalSession(): Promise<boolean> {
    return (await getMeta<boolean>('local_admin_unlocked')) === true;
  },
  async setActiveLocalSession(unlocked: boolean): Promise<void> {
    await setMeta('local_admin_unlocked', unlocked);
  },

  async pruneExpiredLocalRecords(retentionDays = 30): Promise<number> {
    const days = Math.max(1, retentionDays);
    const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;
    const timestampedStores: StoreName[] = [
      'opportunities',
      'content_versions',
      'posters',
      'video_projects',
      'podcast_projects',
      'approvals',
      'publishing_jobs',
      'publishing_logs',
      'policy_checks',
      'research_runs',
      'research_candidates',
      'automation_logs',
      'notification_logs',
    ];
    let removed = 0;
    for (const storeName of timestampedStores) {
      const items = await getAllFromStore<{
        id: string;
        updatedAt?: string;
        createdAt?: string;
        startedAt?: string;
      }>(storeName);
      for (const item of items) {
        const ts = item.updatedAt ?? item.createdAt ?? item.startedAt;
        if (!ts) continue;
        const ms = Date.parse(ts);
        if (!Number.isNaN(ms) && ms < cutoffMs) {
          await deleteFromStore(storeName, item.id);
          removed += 1;
        }
      }
    }
    return removed;
  },
};
