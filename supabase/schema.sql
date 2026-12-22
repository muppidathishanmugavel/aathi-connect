-- ============================================================================
-- AATHI CONNECT STUDIO - Production PostgreSQL / Supabase Schema
-- ============================================================================
-- Covers Phase 1 active features + full extensible schema for Phases 2-5.
-- Security model: Admin-only access via Supabase Auth + Row Level Security.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Helper Functions & Triggers
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 2. Profiles (Admin Access Control)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT 'Studio Admin',
  role TEXT NOT NULL DEFAULT 'pending' CHECK (role IN ('admin', 'editor', 'pending', 'disabled')),
  preferred_ui_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_ui_language IN ('en', 'ta')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Helper to verify authenticated active admin in RLS policies
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND is_active = TRUE
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- Auto-create profile on signup; first user can be promoted manually in SQL Editor:
-- UPDATE public.profiles SET role = 'admin' WHERE email = 'your-admin@example.com';
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'Studio Admin'),
    'pending'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 3. Languages & Indian Geographic Hierarchy
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.languages (
  code TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_native TEXT NOT NULL,
  script TEXT NOT NULL,
  is_rtl BOOLEAN NOT NULL DEFAULT FALSE,
  is_scheduled_indian BOOLEAN NOT NULL DEFAULT TRUE,
  phase_enabled SMALLINT NOT NULL DEFAULT 2,
  font_family TEXT NOT NULL DEFAULT 'Noto Sans',
  sort_order INTEGER NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS public.indian_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ta TEXT,
  type TEXT NOT NULL CHECK (type IN ('state', 'union_territory')),
  primary_language_codes TEXT[] NOT NULL DEFAULT ARRAY['en', 'hi'],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.districts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  state_id UUID NOT NULL REFERENCES public.indian_states(id) ON DELETE CASCADE,
  name_en TEXT NOT NULL,
  name_local TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (state_id, name_en)
);

CREATE TABLE IF NOT EXISTS public.cities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  district_id UUID NOT NULL REFERENCES public.districts(id) ON DELETE CASCADE,
  name_en TEXT NOT NULL,
  name_local TEXT,
  local_area TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. Opportunities & Source Documents (Manual Input Only)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.opportunities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'government_scheme',
    'internship_apprenticeship',
    'job_recruitment',
    'free_course_training',
    'skill_development',
    'scholarship_education',
    'youth_programme_event',
    'career_guidance',
    'public_awareness'
  )),
  organisation_name TEXT NOT NULL,
  source_url TEXT,
  application_url TEXT,
  description TEXT NOT NULL,
  eligibility TEXT,
  age_limit TEXT,
  qualification TEXT,
  location_scope TEXT NOT NULL DEFAULT 'india',
  location_details TEXT,
  important_dates TEXT,
  application_deadline DATE,
  contact_person TEXT,
  contact_mobile TEXT,
  contact_email TEXT,
  fees TEXT,
  benefits TEXT,
  required_documents TEXT,
  additional_notes TEXT,
  source_language TEXT NOT NULL DEFAULT 'en' REFERENCES public.languages(code),
  writing_style TEXT NOT NULL DEFAULT 'professional' CHECK (writing_style IN (
    'professional',
    'youth_friendly',
    'educational',
    'government_info',
    'simple_language',
    'urgent_factual'
  )),
  missing_fields TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  verified_facts_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  workflow_status TEXT NOT NULL DEFAULT 'draft' CHECK (workflow_status IN (
    'draft',
    'ai_generated',
    'translation_pending',
    'poster_ready',
    'awaiting_approval',
    'approved',
    'scheduled',
    'published',
    'failed',
    'rejected'
  )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_opportunities_status ON public.opportunities(workflow_status);
CREATE INDEX IF NOT EXISTS idx_opportunities_deadline ON public.opportunities(application_deadline);
CREATE INDEX IF NOT EXISTS idx_opportunities_category ON public.opportunities(category);

CREATE TRIGGER trg_opportunities_updated_at
  BEFORE UPDATE ON public.opportunities
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.source_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 15728640),
  storage_path TEXT,
  extracted_text TEXT,
  extraction_status TEXT NOT NULL DEFAULT 'none' CHECK (extraction_status IN ('none', 'extracted', 'partial', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_source_docs_opportunity ON public.source_documents(opportunity_id);

-- ----------------------------------------------------------------------------
-- 5. Target Locations & Generated Content Versions & Translations
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.target_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  scope_level TEXT NOT NULL CHECK (scope_level IN ('all_india', 'state', 'district', 'city', 'local_area')),
  state_id UUID REFERENCES public.indian_states(id) ON DELETE SET NULL,
  district_id UUID REFERENCES public.districts(id) ON DELETE SET NULL,
  city_id UUID REFERENCES public.cities(id) ON DELETE SET NULL,
  local_area_name TEXT,
  recommended_languages TEXT[] NOT NULL DEFAULT ARRAY['en'],
  is_paid_campaign_planned BOOLEAN NOT NULL DEFAULT FALSE,
  paid_campaign_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.content_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  language_code TEXT NOT NULL REFERENCES public.languages(code),
  location_label TEXT NOT NULL DEFAULT 'India',
  generation_mode TEXT NOT NULL DEFAULT 'template' CHECK (generation_mode IN ('ai', 'template', 'manual')),
  writing_style TEXT NOT NULL DEFAULT 'professional',
  short_headline TEXT NOT NULL DEFAULT '',
  detailed_post TEXT NOT NULL DEFAULT '',
  instagram_caption TEXT NOT NULL DEFAULT '',
  facebook_description TEXT NOT NULL DEFAULT '',
  youtube_title TEXT NOT NULL DEFAULT '',
  youtube_description TEXT NOT NULL DEFAULT '',
  whatsapp_message TEXT NOT NULL DEFAULT '',
  telegram_message TEXT NOT NULL DEFAULT '',
  dates_eligibility_summary TEXT NOT NULL DEFAULT '',
  call_to_action TEXT NOT NULL DEFAULT '',
  hashtags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  seo_keywords TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  short_poster_text TEXT NOT NULL DEFAULT '',
  website_blog_article TEXT NOT NULL DEFAULT '',
  translation_confidence TEXT NOT NULL DEFAULT 'verified' CHECK (translation_confidence IN ('verified', 'needs_review', 'uncertain', 'incomplete')),
  quality_warning TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'ai_generated', 'translation_pending', 'poster_ready',
    'awaiting_approval', 'approved', 'scheduled', 'published', 'failed', 'rejected'
  )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (opportunity_id, language_code, location_label)
);

CREATE INDEX IF NOT EXISTS idx_content_versions_opp ON public.content_versions(opportunity_id);

CREATE TRIGGER trg_content_versions_updated_at
  BEFORE UPDATE ON public.content_versions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_version_id UUID NOT NULL REFERENCES public.content_versions(id) ON DELETE CASCADE,
  source_language TEXT NOT NULL REFERENCES public.languages(code),
  target_language TEXT NOT NULL REFERENCES public.languages(code),
  provider TEXT NOT NULL DEFAULT 'manual',
  confidence_status TEXT NOT NULL DEFAULT 'needs_review' CHECK (confidence_status IN ('high', 'needs_review', 'low', 'failed')),
  warning_message TEXT,
  is_manually_reviewed BOOLEAN NOT NULL DEFAULT FALSE,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_translations_updated_at
  BEFORE UPDATE ON public.translations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Hashtags
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hashtags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID REFERENCES public.opportunities(id) ON DELETE CASCADE,
  tag TEXT NOT NULL,
  group_type TEXT NOT NULL CHECK (group_type IN ('relevant', 'regional', 'manual_trending', 'api_trending')),
  platform TEXT NOT NULL DEFAULT 'all' CHECK (platform IN ('all', 'instagram', 'facebook', 'youtube')),
  language_code TEXT REFERENCES public.languages(code),
  relevance_score INTEGER NOT NULL DEFAULT 75 CHECK (relevance_score BETWEEN 0 AND 100),
  source_note TEXT NOT NULL DEFAULT 'AI/Rule-generated relevant hashtag (not verified live trend)',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. Poster Templates & Generated Posters
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.poster_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  style TEXT NOT NULL CHECK (style IN (
    'modern', 'government', 'education', 'corporate',
    'youth', 'minimal', 'professional', 'regional_cultural'
  )),
  default_palette JSONB NOT NULL,
  layout_config JSONB NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.generated_posters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  content_version_id UUID REFERENCES public.content_versions(id) ON DELETE SET NULL,
  template_id UUID REFERENCES public.poster_templates(id) ON DELETE SET NULL,
  language_code TEXT NOT NULL DEFAULT 'en' REFERENCES public.languages(code),
  format_key TEXT NOT NULL CHECK (format_key IN (
    'instagram_portrait', 'instagram_square', 'instagram_story',
    'facebook_landscape', 'youtube_thumbnail', 'whatsapp_poster'
  )),
  width_px INTEGER NOT NULL,
  height_px INTEGER NOT NULL,
  poster_state JSONB NOT NULL,
  storage_path TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_generated_posters_updated_at
  BEFORE UPDATE ON public.generated_posters
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. Video Projects (Phase 4)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.video_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  content_version_id UUID REFERENCES public.content_versions(id) ON DELETE SET NULL,
  mode TEXT NOT NULL CHECK (mode IN ('ai_podcast', 'talking_photo', 'background_explainer', 'poster_slideshow', 'text_only')),
  language_code TEXT NOT NULL DEFAULT 'en' REFERENCES public.languages(code),
  script_text TEXT NOT NULL DEFAULT '',
  discloses_ai_media BOOLEAN NOT NULL DEFAULT TRUE,
  export_storage_path TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 9. Social Accounts, Publishing Jobs, Logs & Scheduling (Phase 3)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.social_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform TEXT NOT NULL CHECK (platform IN ('instagram', 'facebook', 'youtube', 'telegram')),
  account_label TEXT NOT NULL,
  external_account_id TEXT NOT NULL,
  connection_status TEXT NOT NULL DEFAULT 'disconnected' CHECK (connection_status IN ('connected', 'expired', 'disconnected', 'pending_review')),
  scopes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  -- Encrypted / vault reference only; never store raw plaintext tokens in client tables
  token_vault_ref TEXT,
  connected_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  connected_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.publishing_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  content_version_id UUID REFERENCES public.content_versions(id) ON DELETE SET NULL,
  poster_id UUID REFERENCES public.generated_posters(id) ON DELETE SET NULL,
  social_account_id UUID REFERENCES public.social_accounts(id) ON DELETE SET NULL,
  platform TEXT NOT NULL CHECK (platform IN ('instagram', 'facebook', 'youtube', 'telegram', 'whatsapp_package', 'telegram_package')),
  location_label TEXT NOT NULL DEFAULT 'India',
  language_code TEXT NOT NULL DEFAULT 'en' REFERENCES public.languages(code),
  format_type TEXT NOT NULL DEFAULT 'poster' CHECK (format_type IN ('poster', 'video', 'text_package')),
  dedupe_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('draft', 'pending', 'approved', 'scheduled', 'publishing', 'published', 'failed', 'cancelled')),
  external_post_id TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.scheduled_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  publishing_job_id UUID NOT NULL REFERENCES public.publishing_jobs(id) ON DELETE CASCADE,
  scheduled_for TIMESTAMPTZ NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  requires_final_confirmation BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.publishing_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  publishing_job_id UUID REFERENCES public.publishing_jobs(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 10. Approvals & Monetisation / Platform Policy Compliance
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.content_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  content_version_id UUID REFERENCES public.content_versions(id) ON DELETE CASCADE,
  poster_id UUID REFERENCES public.generated_posters(id) ON DELETE SET NULL,
  decision TEXT NOT NULL CHECK (decision IN ('approved', 'rejected', 'changes_requested')),
  reviewer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT,
  checklist_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform TEXT NOT NULL CHECK (platform IN ('youtube', 'instagram', 'facebook', 'general')),
  policy_title TEXT NOT NULL,
  summary TEXT NOT NULL,
  official_url TEXT NOT NULL,
  last_verified_date DATE,
  verification_status TEXT NOT NULL DEFAULT 'requires_verification' CHECK (verification_status IN ('verified_manual', 'requires_verification')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.policy_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  content_version_id UUID REFERENCES public.content_versions(id) ON DELETE CASCADE,
  is_original_content BOOLEAN NOT NULL DEFAULT FALSE,
  is_source_identified BOOLEAN NOT NULL DEFAULT FALSE,
  has_copyright_permission BOOLEAN NOT NULL DEFAULT FALSE,
  is_image_legally_usable BOOLEAN NOT NULL DEFAULT FALSE,
  is_music_licensed BOOLEAN NOT NULL DEFAULT TRUE,
  is_not_misleading BOOLEAN NOT NULL DEFAULT FALSE,
  no_undisclosed_sponsorship BOOLEAN NOT NULL DEFAULT TRUE,
  affiliate_links_disclosed BOOLEAN NOT NULL DEFAULT TRUE,
  follows_platform_policies BOOLEAN NOT NULL DEFAULT FALSE,
  ai_disclosure_required BOOLEAN NOT NULL DEFAULT FALSE,
  ai_disclosure_added BOOLEAN NOT NULL DEFAULT FALSE,
  policy_status TEXT NOT NULL DEFAULT 'needs_manual_review' CHECK (policy_status IN (
    'no_obvious_issue', 'needs_manual_review', 'potential_violation'
  )),
  reviewer_notes TEXT,
  checked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 11. App Settings & Free-Tier Usage Tracking
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 12. Row Level Security (Strict Admin-Only Policy)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'profiles', 'languages', 'indian_states', 'districts', 'cities',
    'opportunities', 'source_documents', 'target_locations', 'content_versions',
    'translations', 'hashtags', 'poster_templates', 'generated_posters',
    'video_projects', 'social_accounts', 'publishing_jobs', 'scheduled_posts',
    'publishing_logs', 'content_approvals', 'platform_policies', 'policy_checks',
    'app_settings'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END $$;

-- Users can read their own profile (to check approval status)
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "profiles_admin_all" ON public.profiles
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Reference tables readable by authenticated users, writable by admins
DO $$
DECLARE
  ref_tbl TEXT;
BEGIN
  FOREACH ref_tbl IN ARRAY ARRAY[
    'languages', 'indian_states', 'districts', 'cities', 'poster_templates', 'platform_policies'
  ]
  LOOP
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT USING (public.is_admin());',
      ref_tbl || '_admin_select', ref_tbl
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());',
      ref_tbl || '_admin_modify', ref_tbl
    );
  END LOOP;
END $$;

-- Operational tables: strictly admin-only
DO $$
DECLARE
  op_tbl TEXT;
BEGIN
  FOREACH op_tbl IN ARRAY ARRAY[
    'opportunities', 'source_documents', 'target_locations', 'content_versions',
    'translations', 'hashtags', 'generated_posters', 'video_projects',
    'social_accounts', 'publishing_jobs', 'scheduled_posts', 'publishing_logs',
    'content_approvals', 'policy_checks', 'app_settings'
  ]
  LOOP
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());',
      op_tbl || '_admin_only', op_tbl
    );
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 13. Seed Data: 22 Scheduled Indian Languages + English
-- ----------------------------------------------------------------------------
INSERT INTO public.languages (code, name_en, name_native, script, is_rtl, is_scheduled_indian, phase_enabled, font_family, sort_order)
VALUES
  ('en', 'English', 'English', 'Latin', FALSE, FALSE, 1, 'Noto Sans', 1),
  ('ta', 'Tamil', 'தமிழ்', 'Tamil', FALSE, TRUE, 1, 'Noto Sans Tamil', 2),
  ('hi', 'Hindi', 'हिन्दी', 'Devanagari', FALSE, TRUE, 2, 'Noto Sans Devanagari', 3),
  ('ml', 'Malayalam', 'മലയാളം', 'Malayalam', FALSE, TRUE, 2, 'Noto Sans Malayalam', 4),
  ('te', 'Telugu', 'తెలుగు', 'Telugu', FALSE, TRUE, 2, 'Noto Sans Telugu', 5),
  ('kn', 'Kannada', 'ಕನ್ನಡ', 'Kannada', FALSE, TRUE, 2, 'Noto Sans Kannada', 6),
  ('bn', 'Bengali', 'বাংলা', 'Bengali', FALSE, TRUE, 2, 'Noto Sans Bengali', 7),
  ('mr', 'Marathi', 'मराठी', 'Devanagari', FALSE, TRUE, 2, 'Noto Sans Devanagari', 8),
  ('gu', 'Gujarati', 'ગુજરાતી', 'Gujarati', FALSE, TRUE, 2, 'Noto Sans Gujarati', 9),
  ('pa', 'Punjabi', 'ਪੰਜਾਬੀ', 'Gurmukhi', FALSE, TRUE, 2, 'Noto Sans Gurmukhi', 10),
  ('or', 'Odia', 'ଓଡ଼ିଆ', 'Odia', FALSE, TRUE, 2, 'Noto Sans Oriya', 11),
  ('as', 'Assamese', 'অসমীয়া', 'Bengali-Assamese', FALSE, TRUE, 2, 'Noto Sans Bengali', 12),
  ('ur', 'Urdu', 'اردو', 'Perso-Arabic', TRUE, TRUE, 2, 'Noto Nastaliq Urdu', 13),
  ('ks', 'Kashmiri', 'कॉशुर / کٲشُر', 'Perso-Arabic / Devanagari', TRUE, TRUE, 2, 'Noto Sans', 14),
  ('sd', 'Sindhi', 'سنڌي / सिन्धी', 'Arabic / Devanagari', TRUE, TRUE, 2, 'Noto Sans', 15),
  ('ne', 'Nepali', 'नेपाली', 'Devanagari', FALSE, TRUE, 2, 'Noto Sans Devanagari', 16),
  ('kok', 'Konkani', 'कोंकणी', 'Devanagari', FALSE, TRUE, 2, 'Noto Sans Devanagari', 17),
  ('mai', 'Maithili', 'मैथिली', 'Devanagari', FALSE, TRUE, 2, 'Noto Sans Devanagari', 18),
  ('sa', 'Sanskrit', 'संस्कृतम्', 'Devanagari', FALSE, TRUE, 2, 'Noto Sans Devanagari', 19),
  ('doi', 'Dogri', 'डोगरी', 'Devanagari', FALSE, TRUE, 2, 'Noto Sans Devanagari', 20),
  ('mni', 'Manipuri (Meitei)', 'ꯃꯩꯇꯩꯂꯣꯟ', 'Meitei Mayek', FALSE, TRUE, 2, 'Noto Sans Meetei Mayek', 21),
  ('brx', 'Bodo', 'बड़ो', 'Devanagari', FALSE, TRUE, 2, 'Noto Sans Devanagari', 22),
  ('sat', 'Santali', 'ᱥᱟᱱᱛᱟᱲᱤ', 'Ol Chiki', FALSE, TRUE, 2, 'Noto Sans Ol Chiki', 23)
ON CONFLICT (code) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 14. Seed Data: Indian States & Union Territories
-- ----------------------------------------------------------------------------
INSERT INTO public.indian_states (code, name_en, name_ta, type, primary_language_codes)
VALUES
  ('IN-TN', 'Tamil Nadu', 'தமிழ்நாடு', 'state', ARRAY['ta', 'en']),
  ('IN-KL', 'Kerala', 'கேரளா', 'state', ARRAY['ml', 'en']),
  ('IN-KA', 'Karnataka', 'கர்நாடகா', 'state', ARRAY['kn', 'en']),
  ('IN-AP', 'Andhra Pradesh', 'ஆந்திரப் பிரதேசம்', 'state', ARRAY['te', 'en']),
  ('IN-TG', 'Telangana', 'தெலங்கானா', 'state', ARRAY['te', 'ur', 'en']),
  ('IN-MH', 'Maharashtra', 'மகாராஷ்டிரா', 'state', ARRAY['mr', 'hi', 'en']),
  ('IN-GJ', 'Gujarat', 'குஜராத்', 'state', ARRAY['gu', 'hi', 'en']),
  ('IN-RJ', 'Rajasthan', 'ராஜஸ்தான்', 'state', ARRAY['hi', 'en']),
  ('IN-UP', 'Uttar Pradesh', 'உத்தரப் பிரதேசம்', 'state', ARRAY['hi', 'ur', 'en']),
  ('IN-MP', 'Madhya Pradesh', 'மத்தியப் பிரதேசம்', 'state', ARRAY['hi', 'en']),
  ('IN-BR', 'Bihar', 'பீகார்', 'state', ARRAY['hi', 'mai', 'en']),
  ('IN-WB', 'West Bengal', 'மேற்கு வங்காளம்', 'state', ARRAY['bn', 'en']),
  ('IN-OR', 'Odisha', 'ஒடிசா', 'state', ARRAY['or', 'en']),
  ('IN-PB', 'Punjab', 'பஞ்சாப்', 'state', ARRAY['pa', 'en']),
  ('IN-HR', 'Haryana', 'ஹரியானா', 'state', ARRAY['hi', 'pa', 'en']),
  ('IN-JH', 'Jharkhand', 'ஜார்க்கண்ட்', 'state', ARRAY['hi', 'sat', 'en']),
  ('IN-CT', 'Chhattisgarh', 'சத்தீஸ்கர்', 'state', ARRAY['hi', 'en']),
  ('IN-AS', 'Assam', 'அசாம்', 'state', ARRAY['as', 'brx', 'bn', 'en']),
  ('IN-GA', 'Goa', 'கோவா', 'state', ARRAY['kok', 'mr', 'en']),
  ('IN-HP', 'Himachal Pradesh', 'ஹிமாச்சலப் பிரதேசம்', 'state', ARRAY['hi', 'en']),
  ('IN-UT', 'Uttarakhand', 'உத்தரகாண்ட்', 'state', ARRAY['hi', 'sa', 'en']),
  ('IN-TR', 'Tripura', 'திரிபுரா', 'state', ARRAY['bn', 'kok', 'en']),
  ('IN-MN', 'Manipur', 'மணிப்பூர்', 'state', ARRAY['mni', 'en']),
  ('IN-ML', 'Meghalaya', 'மேகாலயா', 'state', ARRAY['en']),
  ('IN-NL', 'Nagaland', 'நாகாலாந்து', 'state', ARRAY['en']),
  ('IN-MZ', 'Mizoram', 'மிசோரம்', 'state', ARRAY['en']),
  ('IN-AR', 'Arunachal Pradesh', 'அருணாச்சலப் பிரதேசம்', 'state', ARRAY['en', 'hi']),
  ('IN-SK', 'Sikkim', 'சிக்கிம்', 'state', ARRAY['ne', 'en']),
  ('IN-DL', 'Delhi (NCT)', 'டெல்லி', 'union_territory', ARRAY['hi', 'pa', 'ur', 'en']),
  ('IN-PY', 'Puducherry', 'புதுச்சேரி', 'union_territory', ARRAY['ta', 'ml', 'te', 'en']),
  ('IN-CH', 'Chandigarh', 'சண்டிகர்', 'union_territory', ARRAY['pa', 'hi', 'en']),
  ('IN-JK', 'Jammu and Kashmir', 'ஜம்மு காஷ்மீர்', 'union_territory', ARRAY['ks', 'doi', 'ur', 'en']),
  ('IN-LA', 'Ladakh', 'லடாக்', 'union_territory', ARRAY['hi', 'ur', 'en']),
  ('IN-AN', 'Andaman and Nicobar Islands', 'அந்தமான் நிக்கோபார்', 'union_territory', ARRAY['hi', 'bn', 'ta', 'en']),
  ('IN-DN', 'Dadra and Nagar Haveli and Daman and Diu', 'தாத்ரா & நாகர் ஹவேலி', 'union_territory', ARRAY['gu', 'hi', 'mr', 'en']),
  ('IN-LD', 'Lakshadweep', 'லட்சத்தீவு', 'union_territory', ARRAY['ml', 'en'])
ON CONFLICT (code) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 15. Seed Data: Initial Platform Policy References (Requires Live Verification)
-- ----------------------------------------------------------------------------
INSERT INTO public.platform_policies (platform, policy_title, summary, official_url, last_verified_date, verification_status)
VALUES
  ('youtube', 'YouTube Partner Programme Overview & Eligibility', 'Consult official YouTube Help documentation for current subscriber, watch-hour, or Shorts-view thresholds before planning monetisation.', 'https://support.google.com/youtube/answer/72851', NULL, 'requires_verification'),
  ('youtube', 'YouTube Reused & Repetitious Content Policies', 'Content must add original commentary, educational value, or transformation; mass-generated repetitive slideshows risk demonetisation.', 'https://support.google.com/youtube/answer/1311392', NULL, 'requires_verification'),
  ('youtube', 'AI-Generated / Altered Content Disclosure', 'Creators must disclose realistic altered or synthetic media (including synthetic voices or realistic faces) in YouTube Studio.', 'https://support.google.com/youtube/answer/14328491', NULL, 'requires_verification'),
  ('instagram', 'Instagram Partner Monetisation Policies', 'Requires authentic engagement, policy-compliant public-interest information, and adherence to Community Guidelines.', 'https://help.instagram.com/512371932629820', NULL, 'requires_verification'),
  ('facebook', 'Meta Branded Content & Content Monetisation Policies', 'Paid partnerships, sponsorships, and affiliate links require explicit Paid Partnership labels and clear disclosures.', 'https://www.facebook.com/business/help/221149188908254', NULL, 'requires_verification')
ON CONFLICT DO NOTHING;

-- ----------------------------------------------------------------------------
-- 16. Storage Buckets (Create via Supabase Dashboard or SQL)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('opportunity-assets', 'opportunity-assets', FALSE, 15728640, ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain']),
  ('generated-posters', 'generated-posters', FALSE, 52428800, ARRAY['image/png', 'image/jpeg', 'image/svg+xml', 'video/webm', 'video/mp4'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "storage_admin_assets" ON storage.objects
  FOR ALL USING (bucket_id IN ('opportunity-assets', 'generated-posters') AND public.is_admin())
  WITH CHECK (bucket_id IN ('opportunity-assets', 'generated-posters') AND public.is_admin());
