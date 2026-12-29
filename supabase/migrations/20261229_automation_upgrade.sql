-- ============================================================================
-- AATHI CONNECT STUDIO — MAXIMUM AI AUTOMATION UPGRADE MIGRATION (Idempotent)
-- Safe to run on an existing production database; preserves all existing data.
-- Run via Supabase SQL Editor or `npx supabase db push`.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extend existing tables without breaking existing records
-- ----------------------------------------------------------------------------
ALTER TABLE public.social_accounts
  ADD COLUMN IF NOT EXISTS account_handle TEXT,
  ADD COLUMN IF NOT EXISTS profile_url TEXT,
  ADD COLUMN IF NOT EXISTS secret_alias TEXT NOT NULL DEFAULT 'default',
  ADD COLUMN IF NOT EXISTS default_language TEXT NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS last_verified_at TIMESTAMPTZ;

ALTER TABLE public.publishing_jobs
  ADD COLUMN IF NOT EXISTS scheduled_for TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS youtube_visibility TEXT DEFAULT 'public',
  ADD COLUMN IF NOT EXISTS retry_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS target_url TEXT,
  ADD COLUMN IF NOT EXISTS video_project_id UUID REFERENCES public.video_projects(id) ON DELETE SET NULL;

ALTER TABLE public.opportunities
  ADD COLUMN IF NOT EXISTS discovery_candidate_id UUID,
  ADD COLUMN IF NOT EXISTS intake_mode TEXT NOT NULL DEFAULT 'manual';

-- ----------------------------------------------------------------------------
-- 2. Server-only encrypted secret store (NEVER readable by browser/anon/authenticated)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.server_provider_secrets (
  secret_key TEXT PRIMARY KEY,
  encrypted_value TEXT NOT NULL,
  key_hint TEXT,
  provider TEXT NOT NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

REVOKE ALL ON public.server_provider_secrets FROM PUBLIC, anon, authenticated;
ALTER TABLE public.server_provider_secrets ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 3. AI Provider & Model Settings (Groq primary + Gemini fallback)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_provider_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  primary_provider TEXT NOT NULL DEFAULT 'groq' CHECK (primary_provider IN ('groq', 'gemini', 'template_only')),
  fallback_provider TEXT NOT NULL DEFAULT 'gemini' CHECK (fallback_provider IN ('gemini', 'groq', 'none')),
  groq_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  gemini_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  content_model TEXT NOT NULL DEFAULT 'llama-3.3-70b-versatile',
  translation_model TEXT NOT NULL DEFAULT 'llama-3.3-70b-versatile',
  research_model TEXT NOT NULL DEFAULT 'llama-3.3-70b-versatile',
  vision_model TEXT NOT NULL DEFAULT 'meta-llama/llama-4-scout-17b-16e-instruct',
  fallback_gemini_model TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
  allow_paid_services BOOLEAN NOT NULL DEFAULT FALSE,
  last_tested_at TIMESTAMPTZ,
  last_test_status TEXT,
  last_error TEXT,
  last_rate_limit JSONB NOT NULL DEFAULT '{}'::JSONB,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.ai_provider_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS trg_ai_provider_settings_updated_at ON public.ai_provider_settings;
CREATE TRIGGER trg_ai_provider_settings_updated_at
  BEFORE UPDATE ON public.ai_provider_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. User Content Submissions & Processing Jobs (Mode 1)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.content_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID REFERENCES public.opportunities(id) ON DELETE SET NULL,
  submission_type TEXT NOT NULL DEFAULT 'mixed' CHECK (submission_type IN ('topic', 'text', 'url', 'pdf', 'docx', 'image', 'mixed', 'incomplete_idea')),
  raw_input TEXT NOT NULL DEFAULT '',
  source_url TEXT,
  attachment_names TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  extracted_text TEXT,
  target_languages TEXT[] NOT NULL DEFAULT ARRAY['en', 'ta']::TEXT[],
  target_location_label TEXT NOT NULL DEFAULT 'India',
  auto_generate_poster BOOLEAN NOT NULL DEFAULT TRUE,
  auto_generate_video_script BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'partial', 'failed')),
  error_message TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_content_submissions_updated_at ON public.content_submissions;
CREATE TRIGGER trg_content_submissions_updated_at
  BEFORE UPDATE ON public.content_submissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.content_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID REFERENCES public.content_submissions(id) ON DELETE CASCADE,
  opportunity_id UUID REFERENCES public.opportunities(id) ON DELETE CASCADE,
  job_type TEXT NOT NULL CHECK (job_type IN ('extract', 'generate_content', 'translate', 'hashtags', 'poster', 'video_script', 'policy_check', 'daily_research')),
  provider_used TEXT,
  model_used TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'retry_wait', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  result_summary JSONB NOT NULL DEFAULT '{}'::JSONB,
  error_message TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_content_jobs_status ON public.content_jobs(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_content_jobs_updated_at ON public.content_jobs;
CREATE TRIGGER trg_content_jobs_updated_at
  BEFORE UPDATE ON public.content_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Daily Discovery Engine: Permitted Sources, Runs, Candidates & Evidence (Mode 2)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.research_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  source_kind TEXT NOT NULL CHECK (source_kind IN ('rss', 'atom', 'json_feed', 'search_api', 'official_portal')),
  category TEXT NOT NULL DEFAULT 'Government Schemes',
  feed_url TEXT NOT NULL UNIQUE,
  homepage_url TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'all_india' CHECK (scope IN ('all_india', 'state', 'regional')),
  state_name TEXT,
  default_languages TEXT[] NOT NULL DEFAULT ARRAY['en']::TEXT[],
  is_permitted BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  last_fetched_at TIMESTAMPTZ,
  last_status TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_research_sources_updated_at ON public.research_sources;
CREATE TRIGGER trg_research_sources_updated_at
  BEFORE UPDATE ON public.research_sources
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Seed permitted official / public RSS & Atom feeds (no prohibited scraping)
INSERT INTO public.research_sources (name, source_kind, category, feed_url, homepage_url, scope, state_name, default_languages, is_permitted, is_active, notes)
VALUES
  ('PIB Press Releases (Govt of India - English)', 'rss', 'Government Schemes', 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3', 'https://pib.gov.in', 'all_india', NULL, ARRAY['en', 'ta', 'hi'], TRUE, TRUE, 'Official Press Information Bureau RSS feed'),
  ('PIB Tamil Nadu Releases', 'rss', 'Government Schemes', 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=7', 'https://pib.gov.in', 'state', 'Tamil Nadu', ARRAY['ta', 'en'], TRUE, TRUE, 'Official PIB Chennai regional RSS feed'),
  ('PIB Skill Development & Entrepreneurship Releases', 'rss', 'Skill Development', 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3', 'https://www.skillindiadigital.gov.in', 'all_india', NULL, ARRAY['en', 'hi', 'ta'], TRUE, TRUE, 'Official government skill/youth announcements filtered by keywords'),
  ('Ministry of Education Official RSS (PIB)', 'rss', 'Educational Opportunities', 'https://pib.gov.in/RssMain.aspx?ModId=8&Lang=1&Regid=3', 'https://www.education.gov.in', 'all_india', NULL, ARRAY['en', 'ta', 'hi'], TRUE, TRUE, 'Official central education, AICTE, UGC & scholarship releases')
ON CONFLICT (feed_url) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.research_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_date_ist DATE NOT NULL,
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('scheduled_cron', 'manual', 'retry')),
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'partial', 'no_new_topics', 'paused_skip', 'failed')),
  sources_checked INTEGER NOT NULL DEFAULT 0,
  candidates_found INTEGER NOT NULL DEFAULT 0,
  verified_count INTEGER NOT NULL DEFAULT 0,
  drafts_created INTEGER NOT NULL DEFAULT 0,
  duplicates_skipped INTEGER NOT NULL DEFAULT 0,
  provider_used TEXT,
  summary TEXT,
  report_markdown TEXT,
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- Allow at most one running lock per IST calendar date (prevents overlapping cron runs)
CREATE UNIQUE INDEX IF NOT EXISTS idx_research_runs_active_lock
  ON public.research_runs(run_date_ist)
  WHERE status = 'running';

CREATE TABLE IF NOT EXISTS public.research_candidates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES public.research_runs(id) ON DELETE CASCADE,
  source_id UUID REFERENCES public.research_sources(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  source_url TEXT NOT NULL,
  canonical_hash TEXT NOT NULL,
  publication_date TEXT,
  deadline TEXT,
  target_audience TEXT,
  applicable_locations TEXT[] NOT NULL DEFAULT ARRAY['India']::TEXT[],
  suggested_languages TEXT[] NOT NULL DEFAULT ARRAY['en', 'ta']::TEXT[],
  suggested_hashtags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  why_useful TEXT NOT NULL DEFAULT '',
  -- Strict separation between measured signals vs AI estimate scores
  measured_signals JSONB NOT NULL DEFAULT '{}'::JSONB,
  ai_estimates JSONB NOT NULL DEFAULT '{}'::JSONB,
  overall_score INTEGER NOT NULL DEFAULT 0 CHECK (overall_score BETWEEN 0 AND 100),
  verification_status TEXT NOT NULL DEFAULT 'pending_check' CHECK (verification_status IN ('verified_source', 'partial_source', 'unverified', 'expired', 'duplicate')),
  draft_status TEXT NOT NULL DEFAULT 'discovered' CHECK (draft_status IN ('discovered', 'draft_created', 'pending_approval', 'rejected', 'skipped')),
  opportunity_id UUID REFERENCES public.opportunities(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_research_candidates_run ON public.research_candidates(run_id, overall_score DESC);
CREATE INDEX IF NOT EXISTS idx_research_candidates_hash ON public.research_candidates(canonical_hash);

DROP TRIGGER IF EXISTS trg_research_candidates_updated_at ON public.research_candidates;
CREATE TRIGGER trg_research_candidates_updated_at
  BEFORE UPDATE ON public.research_candidates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.research_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id UUID NOT NULL REFERENCES public.research_candidates(id) ON DELETE CASCADE,
  fetched_url TEXT NOT NULL,
  http_status INTEGER,
  content_type TEXT,
  page_title TEXT,
  published_at_detected TEXT,
  excerpt TEXT,
  verified_ok BOOLEAN NOT NULL DEFAULT FALSE,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. Automation Settings, Execution Logs & Notifications
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.automation_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  daily_discovery_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  paused BOOLEAN NOT NULL DEFAULT FALSE,
  schedule_time_ist TEXT NOT NULL DEFAULT '07:00',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  max_daily_candidates INTEGER NOT NULL DEFAULT 15,
  max_daily_drafts INTEGER NOT NULL DEFAULT 5,
  auto_translate_languages TEXT[] NOT NULL DEFAULT ARRAY['en', 'ta']::TEXT[],
  auto_generate_posters BOOLEAN NOT NULL DEFAULT TRUE,
  auto_generate_video_scripts BOOLEAN NOT NULL DEFAULT FALSE,
  notify_on_completion BOOLEAN NOT NULL DEFAULT TRUE,
  notify_on_failure BOOLEAN NOT NULL DEFAULT TRUE,
  last_scheduled_run_at TIMESTAMPTZ,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.automation_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS trg_automation_settings_updated_at ON public.automation_settings;
CREATE TRIGGER trg_automation_settings_updated_at
  BEFORE UPDATE ON public.automation_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.automation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_name TEXT NOT NULL CHECK (workflow_name IN ('daily_research', 'user_submission', 'ai_provider', 'publishing', 'translation', 'scheduler')),
  level TEXT NOT NULL DEFAULT 'info' CHECK (level IN ('info', 'warning', 'error')),
  message TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_automation_logs_created ON public.automation_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL CHECK (category IN ('daily_research', 'new_draft', 'translation_failed', 'publishing_failed', 'approval_reminder', 'system')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  action_tab TEXT,
  related_opportunity_id UUID REFERENCES public.opportunities(id) ON DELETE SET NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  delivered_browser BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_logs_unread ON public.notification_logs(is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  subscription_json JSONB NOT NULL,
  device_label TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. Row Level Security on all new admin tables
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'ai_provider_settings',
    'content_submissions',
    'content_jobs',
    'research_sources',
    'research_runs',
    'research_candidates',
    'research_evidence',
    'automation_settings',
    'automation_logs',
    'notification_logs',
    'push_subscriptions'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_admin_only', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());',
      tbl || '_admin_only', tbl
    );
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 8. Optional Cloud Scheduler Setup (7:00 AM IST = 01:30 UTC daily via pg_cron + pg_net)
-- Replace <CRON_SECRET> only if invoking via pg_cron directly; Vercel Cron / GitHub Actions also supported.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
  CREATE EXTENSION IF NOT EXISTS pg_net;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron / pg_net extension activation skipped (%). Enable via Supabase Dashboard > Database > Extensions or use Vercel/GitHub cron.', SQLERRM;
END $$;
