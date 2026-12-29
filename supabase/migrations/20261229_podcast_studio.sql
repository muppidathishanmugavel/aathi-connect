-- ============================================================================
-- AATHI CONNECT — AI PODCAST STUDIO MODULE MIGRATION (Idempotent)
-- Safe to run on an existing production database; preserves all existing tables.
-- ============================================================================

-- 1. Podcast Presenters (Male & Female defaults + custom avatars)
CREATE TABLE IF NOT EXISTS public.podcast_presenters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role_label TEXT NOT NULL DEFAULT 'Host',
  gender TEXT NOT NULL CHECK (gender IN ('male', 'female', 'neutral')),
  default_voice_id TEXT NOT NULL DEFAULT 'Kore',
  accent_label TEXT NOT NULL DEFAULT 'Indian English / Multilingual',
  avatar_color TEXT NOT NULL DEFAULT '#0F766E',
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_podcast_presenters_updated_at ON public.podcast_presenters;
CREATE TRIGGER trg_podcast_presenters_updated_at
  BEFORE UPDATE ON public.podcast_presenters
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.podcast_presenters (slug, display_name, role_label, gender, default_voice_id, accent_label, avatar_color)
VALUES
  ('arjun_male', 'Arjun', 'Host (Male)', 'male', 'Puck', 'Warm Indian Male', '#0F766E'),
  ('divya_female', 'Divya', 'Co-Host (Female)', 'female', 'Kore', 'Clear Indian Female', '#4338CA'),
  ('aathi_solo', 'Aathi Narrator', 'Solo Presenter', 'female', 'Aoede', 'Expressive Studio Voice', '#0369A1')
ON CONFLICT (slug) DO NOTHING;

-- 2. Podcast Voice Settings (Provider selection, speed, pitch, pause, pronunciation dictionary)
CREATE TABLE IF NOT EXISTS public.podcast_voice_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  tts_provider TEXT NOT NULL DEFAULT 'gemini_tts' CHECK (tts_provider IN ('gemini_tts', 'google_cloud_tts', 'browser_preview', 'user_upload')),
  single_voice_id TEXT NOT NULL DEFAULT 'Kore',
  presenter1_voice_id TEXT NOT NULL DEFAULT 'Puck',
  presenter2_voice_id TEXT NOT NULL DEFAULT 'Kore',
  voice_speed NUMERIC(3,2) NOT NULL DEFAULT 1.00,
  voice_pitch NUMERIC(3,2) NOT NULL DEFAULT 1.00,
  voice_volume NUMERIC(3,2) NOT NULL DEFAULT 1.00,
  pause_ms INTEGER NOT NULL DEFAULT 420 CHECK (pause_ms BETWEEN 0 AND 3000),
  pronunciation_map JSONB NOT NULL DEFAULT '{"TNPSC":"T N P S C","AICTE":"A I C T E","UGC":"U G C","NAISDC":"N A I S D C"}'::JSONB,
  allow_paid_tts BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.podcast_voice_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS trg_podcast_voice_settings_updated_at ON public.podcast_voice_settings;
CREATE TRIGGER trg_podcast_voice_settings_updated_at
  BEFORE UPDATE ON public.podcast_voice_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Podcast Projects
CREATE TABLE IF NOT EXISTS public.podcast_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID REFERENCES public.opportunities(id) ON DELETE SET NULL,
  topic TEXT NOT NULL DEFAULT '',
  announcement_title TEXT NOT NULL,
  full_information TEXT NOT NULL DEFAULT '',
  source_url TEXT,
  application_url TEXT,
  deadline TEXT,
  contact_details TEXT,
  important_info TEXT,
  additional_instructions TEXT,
  location_label TEXT NOT NULL DEFAULT 'India',
  category TEXT NOT NULL DEFAULT 'government_scheme',
  format TEXT NOT NULL DEFAULT 'two_presenter' CHECK (format IN ('single_presenter', 'two_presenter')),
  duration_preset TEXT NOT NULL DEFAULT '90s' CHECK (duration_preset IN ('30s', '60s', '90s', '2m', '3m', '5m', 'custom')),
  custom_duration_sec INTEGER,
  visual_style TEXT NOT NULL DEFAULT 'podcast_studio' CHECK (visual_style IN ('podcast_studio', 'talking_presenter', 'information_explainer')),
  output_format TEXT NOT NULL DEFAULT 'youtube_landscape' CHECK (output_format IN ('youtube_landscape', 'youtube_shorts', 'instagram_reels', 'facebook_video', 'square_clip')),
  primary_language TEXT NOT NULL DEFAULT 'en' REFERENCES public.languages(code),
  selected_languages TEXT[] NOT NULL DEFAULT ARRAY['en', 'ta']::TEXT[],
  short_form_mode BOOLEAN NOT NULL DEFAULT FALSE,
  presenter_1_id UUID REFERENCES public.podcast_presenters(id) ON DELETE SET NULL,
  presenter_2_id UUID REFERENCES public.podcast_presenters(id) ON DELETE SET NULL,
  youtube_title TEXT NOT NULL DEFAULT '',
  youtube_description TEXT NOT NULL DEFAULT '',
  instagram_caption TEXT NOT NULL DEFAULT '',
  facebook_caption TEXT NOT NULL DEFAULT '',
  hashtags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  seo_keywords TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  poster_image_url TEXT,
  discloses_ai_media BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'script_ready', 'audio_ready', 'video_ready', 'ready_for_review', 'approved', 'failed')),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_podcast_projects_opp ON public.podcast_projects(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_podcast_projects_status ON public.podcast_projects(status, updated_at DESC);

DROP TRIGGER IF EXISTS trg_podcast_projects_updated_at ON public.podcast_projects;
CREATE TRIGGER trg_podcast_projects_updated_at
  BEFORE UPDATE ON public.podcast_projects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Podcast Scripts
CREATE TABLE IF NOT EXISTS public.podcast_scripts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  podcast_project_id UUID NOT NULL REFERENCES public.podcast_projects(id) ON DELETE CASCADE,
  language_code TEXT NOT NULL DEFAULT 'en' REFERENCES public.languages(code),
  version_kind TEXT NOT NULL DEFAULT 'standard' CHECK (version_kind IN ('standard', 'short', 'long')),
  podcast_title TEXT NOT NULL DEFAULT '',
  introduction TEXT NOT NULL DEFAULT '',
  conclusion TEXT NOT NULL DEFAULT '',
  call_to_action TEXT NOT NULL DEFAULT '',
  closing_tagline TEXT NOT NULL DEFAULT 'Stay informed. Stay empowered. Stay connected with Aathi Connect.',
  ai_provider TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (podcast_project_id, language_code, version_kind)
);

DROP TRIGGER IF EXISTS trg_podcast_scripts_updated_at ON public.podcast_scripts;
CREATE TRIGGER trg_podcast_scripts_updated_at
  BEFORE UPDATE ON public.podcast_scripts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Podcast Dialogues (Turn-by-turn editable lines with individual regeneration support)
CREATE TABLE IF NOT EXISTS public.podcast_dialogues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  podcast_script_id UUID NOT NULL REFERENCES public.podcast_scripts(id) ON DELETE CASCADE,
  turn_index INTEGER NOT NULL,
  speaker_name TEXT NOT NULL,
  speaker_role TEXT NOT NULL DEFAULT 'Host',
  voice_gender TEXT NOT NULL DEFAULT 'female' CHECK (voice_gender IN ('male', 'female', 'neutral')),
  dialogue_text TEXT NOT NULL,
  spoken_clean_text TEXT NOT NULL DEFAULT '',
  estimated_duration_ms INTEGER NOT NULL DEFAULT 4500,
  audio_storage_path TEXT,
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'edited', 'audio_generated', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_podcast_dialogues_script ON public.podcast_dialogues(podcast_script_id, turn_index);

DROP TRIGGER IF EXISTS trg_podcast_dialogues_updated_at ON public.podcast_dialogues;
CREATE TRIGGER trg_podcast_dialogues_updated_at
  BEFORE UPDATE ON public.podcast_dialogues
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Podcast Translations
CREATE TABLE IF NOT EXISTS public.podcast_translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  podcast_project_id UUID NOT NULL REFERENCES public.podcast_projects(id) ON DELETE CASCADE,
  language_code TEXT NOT NULL REFERENCES public.languages(code),
  translated_title TEXT NOT NULL DEFAULT '',
  translated_description TEXT NOT NULL DEFAULT '',
  translated_ig_caption TEXT NOT NULL DEFAULT '',
  translated_fb_caption TEXT NOT NULL DEFAULT '',
  translated_transcript TEXT NOT NULL DEFAULT '',
  voice_available BOOLEAN NOT NULL DEFAULT TRUE,
  fallback_note TEXT,
  confidence_status TEXT NOT NULL DEFAULT 'needs_review' CHECK (confidence_status IN ('high', 'needs_review', 'uncertain', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (podcast_project_id, language_code)
);

-- 7. Podcast Audio Files
CREATE TABLE IF NOT EXISTS public.podcast_audio_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  podcast_project_id UUID NOT NULL REFERENCES public.podcast_projects(id) ON DELETE CASCADE,
  language_code TEXT NOT NULL DEFAULT 'en' REFERENCES public.languages(code),
  provider TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'audio/wav',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  storage_path TEXT,
  is_user_uploaded BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Podcast Video Files
CREATE TABLE IF NOT EXISTS public.podcast_video_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  podcast_project_id UUID NOT NULL REFERENCES public.podcast_projects(id) ON DELETE CASCADE,
  language_code TEXT NOT NULL DEFAULT 'en' REFERENCES public.languages(code),
  output_format TEXT NOT NULL,
  visual_style TEXT NOT NULL,
  width_px INTEGER NOT NULL,
  height_px INTEGER NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'video/webm',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  storage_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Podcast Subtitles (SRT & VTT)
CREATE TABLE IF NOT EXISTS public.podcast_subtitles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  podcast_project_id UUID NOT NULL REFERENCES public.podcast_projects(id) ON DELETE CASCADE,
  language_code TEXT NOT NULL DEFAULT 'en' REFERENCES public.languages(code),
  srt_text TEXT NOT NULL DEFAULT '',
  vtt_text TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (podcast_project_id, language_code)
);

-- 10. Podcast Thumbnails
CREATE TABLE IF NOT EXISTS public.podcast_thumbnails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  podcast_project_id UUID NOT NULL REFERENCES public.podcast_projects(id) ON DELETE CASCADE,
  language_code TEXT NOT NULL DEFAULT 'en' REFERENCES public.languages(code),
  headline TEXT NOT NULL DEFAULT '',
  keywords_badge TEXT NOT NULL DEFAULT '',
  theme_palette JSONB NOT NULL DEFAULT '{"bg":"#0F172A","primary":"#0F766E","accent":"#F59E0B","text":"#FFFFFF"}'::JSONB,
  storage_path TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (podcast_project_id, language_code)
);

-- 11. Podcast Generation Jobs (Background/Server status tracking)
CREATE TABLE IF NOT EXISTS public.podcast_generation_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  podcast_project_id UUID NOT NULL REFERENCES public.podcast_projects(id) ON DELETE CASCADE,
  job_step TEXT NOT NULL CHECK (job_step IN ('script', 'translation', 'voice', 'subtitles', 'thumbnail', 'video', 'full_bundle')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'partial', 'failed')),
  provider_used TEXT,
  details JSONB NOT NULL DEFAULT '{}'::JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Podcast Export History
CREATE TABLE IF NOT EXISTS public.podcast_export_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  podcast_project_id UUID NOT NULL REFERENCES public.podcast_projects(id) ON DELETE CASCADE,
  export_type TEXT NOT NULL CHECK (export_type IN ('video', 'audio_wav', 'srt', 'vtt', 'thumbnail_png', 'script_txt', 'sent_to_publishing')),
  language_code TEXT NOT NULL DEFAULT 'en',
  storage_path TEXT,
  exported_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Row Level Security across all 12 Podcast Studio tables (Admin Only)
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'podcast_presenters',
    'podcast_voice_settings',
    'podcast_projects',
    'podcast_scripts',
    'podcast_dialogues',
    'podcast_translations',
    'podcast_audio_files',
    'podcast_video_files',
    'podcast_subtitles',
    'podcast_thumbnails',
    'podcast_generation_jobs',
    'podcast_export_history'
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
