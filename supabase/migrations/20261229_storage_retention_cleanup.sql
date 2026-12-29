-- ============================================================================
-- AATHI CONNECT — 30-DAY CONTENT RETENTION & 4.5 GB STORAGE GUARD (Idempotent)
-- Safe to run on an existing production Supabase project; preserves recent data.
-- Run in Supabase Dashboard -> SQL Editor, or via `npx.cmd supabase db push`.
-- ============================================================================

ALTER TABLE public.automation_settings
  ADD COLUMN IF NOT EXISTS retention_days INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS storage_quota_limit_gb NUMERIC(5,2) NOT NULL DEFAULT 4.50,
  ADD COLUMN IF NOT EXISTS storage_auto_cleanup_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS last_cleanup_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_cleanup_summary JSONB NOT NULL DEFAULT '{}'::JSONB;

-- Measure total Supabase Storage usage across Aathi Connect buckets
CREATE OR REPLACE FUNCTION public.get_supabase_storage_usage()
RETURNS TABLE (
  total_bytes BIGINT,
  object_count BIGINT,
  generated_posters_bytes BIGINT,
  opportunity_assets_bytes BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage
AS $$
BEGIN
  IF auth.role() <> 'service_role' AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin or service_role required';
  END IF;

  RETURN QUERY
  SELECT
    COALESCE(SUM(COALESCE(NULLIF(o.metadata->>'size', '')::BIGINT, 0)), 0)::BIGINT AS total_bytes,
    COUNT(*)::BIGINT AS object_count,
    COALESCE(SUM(CASE WHEN o.bucket_id = 'generated-posters' THEN COALESCE(NULLIF(o.metadata->>'size', '')::BIGINT, 0) ELSE 0 END), 0)::BIGINT AS generated_posters_bytes,
    COALESCE(SUM(CASE WHEN o.bucket_id = 'opportunity-assets' THEN COALESCE(NULLIF(o.metadata->>'size', '')::BIGINT, 0) ELSE 0 END), 0)::BIGINT AS opportunity_assets_bytes
  FROM storage.objects o
  WHERE o.bucket_id IN ('generated-posters', 'opportunity-assets');
END;
$$;

-- List stored objects oldest-first so 30-day & 4.5 GB quota pruning always removes oldest files first
CREATE OR REPLACE FUNCTION public.list_storage_objects_oldest_first(p_limit INTEGER DEFAULT 500)
RETURNS TABLE (
  bucket_id TEXT,
  object_name TEXT,
  size_bytes BIGINT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage
AS $$
BEGIN
  IF auth.role() <> 'service_role' AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin or service_role required';
  END IF;

  RETURN QUERY
  SELECT
    o.bucket_id::TEXT,
    o.name::TEXT AS object_name,
    COALESCE(NULLIF(o.metadata->>'size', '')::BIGINT, 0)::BIGINT AS size_bytes,
    o.created_at
  FROM storage.objects o
  WHERE o.bucket_id IN ('generated-posters', 'opportunity-assets')
  ORDER BY o.created_at ASC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 500), 2000));
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_supabase_storage_usage() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_storage_objects_oldest_first(INTEGER) TO authenticated, service_role;
