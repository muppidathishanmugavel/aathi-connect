import type {
  ApprovalRecord,
  ContentVersion,
  Opportunity,
  PosterProject,
  UsageStats,
} from '../types/studio';

const DB_NAME = 'aathi-connect-studio-db';
const DB_VERSION = 1;

const STORES = [
  'opportunities',
  'content_versions',
  'posters',
  'approvals',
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

// Web Crypto SHA-256 salted hash for Local Admin Passphrase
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

  // Usage Stats
  async getUsageStats(): Promise<UsageStats> {
    const existing = await getMeta<UsageStats>('usage_stats');
    return (
      existing ?? {
        templateGenerations: 0,
        aiGenerations: 0,
        postersExported: 0,
        documentsParsed: 0,
        lastUpdated: new Date().toISOString(),
      }
    );
  },
  async bumpUsage(field: keyof Omit<UsageStats, 'lastUpdated'>): Promise<UsageStats> {
    const current = await this.getUsageStats();
    const updated: UsageStats = {
      ...current,
      [field]: current[field] + 1,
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
};
