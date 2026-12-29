// Shared Cloud Retention & Storage Quota Cleaner for Aathi Connect
// Enforces:
// 1. Delete saved posters, videos, podcast media, and content older than `retentionDays` (default 30 days).
// 2. If Supabase Storage exceeds `quotaLimitGb` (default 4.5 GB), delete oldest files first until below 90% watermark (~4.05 GB).

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

export const DEFAULT_RETENTION_DAYS = 30;
export const DEFAULT_STORAGE_QUOTA_GB = 4.5;
const TRACKED_BUCKETS = ['generated-posters', 'opportunity-assets'] as const;

export interface StorageObjectMeta {
  bucketId: string;
  name: string;
  sizeBytes: number;
  createdAt: string;
}

export interface StorageUsageSummary {
  totalBytes: number;
  totalMb: number;
  totalGb: number;
  objectCount: number;
  generatedPostersBytes: number;
  opportunityAssetsBytes: number;
  quotaLimitGb: number;
  quotaPct: number;
  retentionDays: number;
  autoCleanupEnabled: boolean;
}

export interface RetentionCleanupResult {
  retentionDays: number;
  quotaLimitGb: number;
  beforeBytes: number;
  afterBytes: number;
  freedBytes: number;
  freedMb: number;
  deletedStorageFiles: number;
  deletedOpportunities: number;
  deletedPosters: number;
  deletedVideos: number;
  deletedPodcasts: number;
  deletedLogsAndRuns: number;
  quotaTriggered: boolean;
  ranAt: string;
}

async function listBucketObjectsRecursiveFallback(
  serviceClient: SupabaseClient,
  bucketId: string,
  prefix = '',
): Promise<StorageObjectMeta[]> {
  const results: StorageObjectMeta[] = [];
  const { data, error } = await serviceClient.storage
    .from(bucketId)
    .list(prefix, { limit: 1000, sortBy: { column: 'created_at', order: 'asc' } });

  if (error || !data) return results;

  for (const item of data) {
    const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
    // Storage folders typically return id === null and metadata === null
    if (!item.id && !item.metadata) {
      const nested = await listBucketObjectsRecursiveFallback(serviceClient, bucketId, fullPath);
      results.push(...nested);
    } else {
      const sizeBytes = Number((item.metadata as Record<string, unknown> | null)?.size ?? 0) || 0;
      results.push({
        bucketId,
        name: fullPath,
        sizeBytes,
        createdAt: String(item.created_at ?? new Date().toISOString()),
      });
    }
  }
  return results;
}

async function listAllObjectsOldestFirst(
  serviceClient: SupabaseClient,
  limit = 1500,
): Promise<StorageObjectMeta[]> {
  const rpcRes = await serviceClient.rpc('list_storage_objects_oldest_first', { p_limit: limit });
  if (!rpcRes.error && Array.isArray(rpcRes.data)) {
    return (rpcRes.data as Array<Record<string, unknown>>).map((row) => ({
      bucketId: String(row.bucket_id ?? ''),
      name: String(row.object_name ?? ''),
      sizeBytes: Number(row.size_bytes ?? 0) || 0,
      createdAt: String(row.created_at ?? ''),
    }));
  }

  const combined: StorageObjectMeta[] = [];
  for (const bucket of TRACKED_BUCKETS) {
    const list = await listBucketObjectsRecursiveFallback(serviceClient, bucket);
    combined.push(...list);
  }
  return combined.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function getStorageUsageSummary(
  serviceClient: SupabaseClient,
): Promise<StorageUsageSummary> {
  const { data: settings } = await serviceClient
    .from('automation_settings')
    .select('retention_days, storage_quota_limit_gb, storage_auto_cleanup_enabled')
    .eq('id', 'default')
    .maybeSingle();

  const retentionDays = Math.max(
    1,
    Number((settings as Record<string, unknown> | null)?.retention_days ?? DEFAULT_RETENTION_DAYS),
  );
  const quotaLimitGb = Math.max(
    0.5,
    Number((settings as Record<string, unknown> | null)?.storage_quota_limit_gb ?? DEFAULT_STORAGE_QUOTA_GB),
  );
  const autoCleanupEnabled =
    ((settings as Record<string, unknown> | null)?.storage_auto_cleanup_enabled as boolean | undefined) !== false;

  const rpcRes = await serviceClient.rpc('get_supabase_storage_usage');
  let totalBytes = 0;
  let objectCount = 0;
  let generatedPostersBytes = 0;
  let opportunityAssetsBytes = 0;

  if (!rpcRes.error && Array.isArray(rpcRes.data) && rpcRes.data.length > 0) {
    const row = rpcRes.data[0] as Record<string, unknown>;
    totalBytes = Number(row.total_bytes ?? 0) || 0;
    objectCount = Number(row.object_count ?? 0) || 0;
    generatedPostersBytes = Number(row.generated_posters_bytes ?? 0) || 0;
    opportunityAssetsBytes = Number(row.opportunity_assets_bytes ?? 0) || 0;
  } else {
    const objects = await listAllObjectsOldestFirst(serviceClient);
    objectCount = objects.length;
    for (const o of objects) {
      totalBytes += o.sizeBytes;
      if (o.bucketId === 'generated-posters') generatedPostersBytes += o.sizeBytes;
      if (o.bucketId === 'opportunity-assets') opportunityAssetsBytes += o.sizeBytes;
    }
  }

  const quotaBytes = quotaLimitGb * 1024 * 1024 * 1024;
  return {
    totalBytes,
    totalMb: Math.round((totalBytes / (1024 * 1024)) * 100) / 100,
    totalGb: Math.round((totalBytes / (1024 * 1024 * 1024)) * 1000) / 1000,
    objectCount,
    generatedPostersBytes,
    opportunityAssetsBytes,
    quotaLimitGb,
    quotaPct: quotaBytes > 0 ? Math.min(100, Math.round((totalBytes / quotaBytes) * 1000) / 10) : 0,
    retentionDays,
    autoCleanupEnabled,
  };
}

async function removeStorageBatch(
  serviceClient: SupabaseClient,
  bucketId: string,
  paths: string[],
): Promise<number> {
  let removed = 0;
  for (let i = 0; i < paths.length; i += 100) {
    const chunk = paths.slice(i, i + 100);
    if (chunk.length === 0) continue;
    const { data, error } = await serviceClient.storage.from(bucketId).remove(chunk);
    if (!error) {
      removed += Array.isArray(data) ? data.length : chunk.length;
    }
  }
  return removed;
}

async function clearDbReferencesForEvictedPaths(
  serviceClient: SupabaseClient,
  paths: string[],
): Promise<void> {
  if (paths.length === 0) return;
  for (let i = 0; i < paths.length; i += 80) {
    const chunk = paths.slice(i, i + 80);
    await serviceClient.from('generated_posters').delete().in('storage_path', chunk);
    await serviceClient.from('video_projects').delete().in('export_storage_path', chunk);
    await serviceClient.from('source_documents').delete().in('storage_path', chunk);
    await serviceClient.from('podcast_audio_files').delete().in('storage_path', chunk);
    await serviceClient.from('podcast_video_files').delete().in('storage_path', chunk);
    await serviceClient.from('podcast_thumbnails').delete().in('storage_path', chunk);
  }
}

export async function runStorageAndContentCleanup(
  serviceClient: SupabaseClient,
  overrideOpts?: { retentionDays?: number; quotaLimitGb?: number },
): Promise<RetentionCleanupResult> {
  const usageBefore = await getStorageUsageSummary(serviceClient);
  const retentionDays = Math.max(1, overrideOpts?.retentionDays ?? usageBefore.retentionDays);
  const quotaLimitGb = Math.max(0.5, overrideOpts?.quotaLimitGb ?? usageBefore.quotaLimitGb);
  const cutoffIso = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000).toISOString();

  const allObjects = await listAllObjectsOldestFirst(serviceClient, 2000);
  const expiredObjects = allObjects.filter((o) => o.createdAt && o.createdAt < cutoffIso);

  let deletedStorageFiles = 0;
  let freedBytes = 0;
  const removedPathsAll: string[] = [];

  // Pass 1A: Remove Storage objects older than 30 days
  for (const bucket of TRACKED_BUCKETS) {
    const bucketExpired = expiredObjects.filter((o) => o.bucketId === bucket);
    if (bucketExpired.length > 0) {
      const paths = bucketExpired.map((o) => o.name);
      const removed = await removeStorageBatch(serviceClient, bucket, paths);
      deletedStorageFiles += removed;
      freedBytes += bucketExpired.reduce((acc, o) => acc + o.sizeBytes, 0);
      removedPathsAll.push(...paths);
    }
  }

  // Pass 1B: Remove saved DB content, posters, videos & podcasts older than 30 days
  const countDeleted = async (table: string, col: string): Promise<number> => {
    const res = await serviceClient.from(table).delete({ count: 'exact' }).lt(col, cutoffIso);
    return res.count ?? 0;
  };

  const deletedPosters = await countDeleted('generated_posters', 'created_at');
  const deletedVideos = await countDeleted('video_projects', 'created_at');
  const deletedPodcasts = await countDeleted('podcast_projects', 'updated_at');
  const deletedOpportunities = await countDeleted('opportunities', 'updated_at');

  const delRuns = await countDeleted('research_runs', 'started_at');
  const delAutoLogs = await countDeleted('automation_logs', 'created_at');
  const delNotifs = await countDeleted('notification_logs', 'created_at');
  const deletedLogsAndRuns = delRuns + delAutoLogs + delNotifs;

  // Pass 2: 4.5 GB Quota Protection — evict oldest files first if remaining storage >= limit
  const remainingObjects = allObjects.filter((o) => !removedPathsAll.includes(o.name));
  let remainingBytes = Math.max(0, usageBefore.totalBytes - freedBytes);
  const quotaBytes = quotaLimitGb * 1024 * 1024 * 1024;
  const targetWatermarkBytes = Math.round(quotaBytes * 0.9); // Free down to 90% (~4.05 GB for 4.5 GB cap)
  let quotaTriggered = false;

  if (remainingBytes >= quotaBytes && remainingObjects.length > 0) {
    quotaTriggered = true;
    const byBucketToEvict: Record<string, string[]> = {
      'generated-posters': [],
      'opportunity-assets': [],
    };
    const quotaEvictedPaths: string[] = [];

    for (const obj of remainingObjects) {
      if (remainingBytes <= targetWatermarkBytes) break;
      byBucketToEvict[obj.bucketId] = byBucketToEvict[obj.bucketId] ?? [];
      byBucketToEvict[obj.bucketId].push(obj.name);
      quotaEvictedPaths.push(obj.name);
      remainingBytes = Math.max(0, remainingBytes - obj.sizeBytes);
      freedBytes += obj.sizeBytes;
    }

    for (const [bucket, paths] of Object.entries(byBucketToEvict)) {
      if (paths.length > 0) {
        deletedStorageFiles += await removeStorageBatch(serviceClient, bucket, paths);
      }
    }
    await clearDbReferencesForEvictedPaths(serviceClient, quotaEvictedPaths);
  }

  const afterBytes = Math.max(0, usageBefore.totalBytes - freedBytes);
  const freedMb = Math.round((freedBytes / (1024 * 1024)) * 100) / 100;
  const ranAt = new Date().toISOString();

  const summary: RetentionCleanupResult = {
    retentionDays,
    quotaLimitGb,
    beforeBytes: usageBefore.totalBytes,
    afterBytes,
    freedBytes,
    freedMb,
    deletedStorageFiles,
    deletedOpportunities,
    deletedPosters,
    deletedVideos,
    deletedPodcasts,
    deletedLogsAndRuns,
    quotaTriggered,
    ranAt,
  };

  await serviceClient
    .from('automation_settings')
    .update({
      last_cleanup_at: ranAt,
      last_cleanup_summary: summary,
    })
    .eq('id', 'default');

  await serviceClient.from('automation_logs').insert({
    workflow_name: 'scheduler',
    level: quotaTriggered ? 'warning' : 'info',
    message:
      deletedStorageFiles > 0 || deletedOpportunities > 0 || deletedPosters > 0 || deletedVideos > 0 || deletedPodcasts > 0
        ? `Retention cleanup removed ${deletedStorageFiles} file(s) (${freedMb} MB freed), ${deletedPosters} poster(s), ${deletedVideos} video(s), ${deletedPodcasts} podcast(s), and ${deletedOpportunities} old item(s).`
        : `Retention check complete: ${Math.round((afterBytes / (1024 * 1024)) * 10) / 10} MB used of ${quotaLimitGb} GB cap; no items older than ${retentionDays} days.`,
    metadata: summary as unknown as Record<string, unknown>,
  });

  if (quotaTriggered || deletedStorageFiles > 0 || deletedOpportunities > 0) {
    await serviceClient.from('notification_logs').insert({
      category: 'system',
      title: quotaTriggered
        ? `Storage Guard Freed ${freedMb} MB (Reached ${quotaLimitGb} GB Cap)`
        : `30-Day Retention Cleaned ${freedMb} MB`,
      body: `Deleted ${deletedStorageFiles} media file(s), ${deletedPosters} poster(s), ${deletedVideos} video(s), ${deletedPodcasts} podcast(s), and ${deletedOpportunities} old opportunity draft(s).`,
      action_tab: 'automation_settings',
    });
  }

  return summary;
}
