import { offlineDb } from './offlineDb';
import { supabase } from './supabase';
import type {
  PodcastDialogueLine,
  PodcastDurationPreset,
  PodcastFormat,
  PodcastPresenter,
  PodcastProject,
  PodcastProviderAvailability,
  PodcastTtsProvider,
  PodcastVoiceSettings,
} from '../types/podcast';
import type { AuthMode, LanguageCode } from '../types/studio';

export const DEFAULT_PODCAST_PRESENTERS: PodcastPresenter[] = [
  {
    id: 'pres-arjun',
    slug: 'arjun_male',
    displayName: 'Arjun',
    roleLabel: 'Host (Male)',
    gender: 'male',
    defaultVoiceId: 'Puck',
    accentLabel: 'Warm Indian Male',
    avatarColor: '#0F766E',
  },
  {
    id: 'pres-divya',
    slug: 'divya_female',
    displayName: 'Divya',
    roleLabel: 'Co-Host (Female)',
    gender: 'female',
    defaultVoiceId: 'Kore',
    accentLabel: 'Clear Indian Female',
    avatarColor: '#4338CA',
  },
  {
    id: 'pres-aathi',
    slug: 'aathi_solo',
    displayName: 'Aathi Narrator',
    roleLabel: 'Solo Presenter',
    gender: 'female',
    defaultVoiceId: 'Aoede',
    accentLabel: 'Expressive Studio Voice',
    avatarColor: '#0369A1',
  },
];

export const DEFAULT_PODCAST_VOICE_SETTINGS: PodcastVoiceSettings = {
  id: 'default',
  ttsProvider: 'gemini_tts',
  singleVoiceId: 'Kore',
  presenter1VoiceId: 'Puck',
  presenter2VoiceId: 'Kore',
  voiceSpeed: 1.0,
  voicePitch: 1.0,
  voiceVolume: 1.0,
  pauseMs: 420,
  pronunciationMap: {
    TNPSC: 'T N P S C',
    AICTE: 'A I C T E',
    UGC: 'U G C',
    NAISDC: 'N A I S D C',
  },
  allowPaidTts: false,
  updatedAt: new Date().toISOString(),
};

async function extractEdgeErr(error: unknown): Promise<string> {
  if (!error || typeof error !== 'object') return 'Edge Function error';
  const errObj = error as { message?: string; context?: Response };
  if (errObj.context && typeof errObj.context.text === 'function') {
    try {
      const raw = await errObj.context.clone().text();
      if (raw) {
        const parsed = JSON.parse(raw) as { message?: string; error?: string };
        return parsed.message || parsed.error || raw;
      }
    } catch {
      // fall through
    }
  }
  return errObj.message || 'Edge Function error';
}

export const podcastService = {
  async loadPodcastData(mode: AuthMode): Promise<{
    projects: PodcastProject[];
    presenters: PodcastPresenter[];
    voiceSettings: PodcastVoiceSettings;
  }> {
    const [localProjects, localVoice] = await Promise.all([
      offlineDb.listPodcastProjects(),
      offlineDb.getPodcastVoiceSettings(),
    ]);

    if (mode === 'supabase' && supabase && navigator.onLine) {
      try {
        const [projRes, presRes, voiceRes] = await Promise.all([
          supabase.from('podcast_projects').select('*').order('updated_at', { ascending: false }).limit(40),
          supabase.from('podcast_presenters').select('*').order('display_name', { ascending: true }),
          supabase.from('podcast_voice_settings').select('*').eq('id', 'default').maybeSingle(),
        ]);

        const presenters: PodcastPresenter[] =
          presRes.data && presRes.data.length > 0
            ? presRes.data.map((p) => ({
                id: p.id,
                slug: p.slug,
                displayName: p.display_name,
                roleLabel: p.role_label,
                gender: p.gender,
                defaultVoiceId: p.default_voice_id,
                accentLabel: p.accent_label,
                avatarColor: p.avatar_color,
                avatarUrl: p.avatar_url ?? undefined,
              }))
            : DEFAULT_PODCAST_PRESENTERS;

        const voiceSettings: PodcastVoiceSettings = voiceRes.data
          ? {
              id: voiceRes.data.id,
              ttsProvider: voiceRes.data.tts_provider,
              singleVoiceId: voiceRes.data.single_voice_id,
              presenter1VoiceId: voiceRes.data.presenter1_voice_id,
              presenter2VoiceId: voiceRes.data.presenter2_voice_id,
              voiceSpeed: Number(voiceRes.data.voice_speed ?? 1),
              voicePitch: Number(voiceRes.data.voice_pitch ?? 1),
              voiceVolume: Number(voiceRes.data.voice_volume ?? 1),
              pauseMs: Number(voiceRes.data.pause_ms ?? 420),
              pronunciationMap: (voiceRes.data.pronunciation_map as Record<string, string>) ?? {},
              allowPaidTts: Boolean(voiceRes.data.allow_paid_tts),
              updatedAt: voiceRes.data.updated_at,
            }
          : (localVoice ?? DEFAULT_PODCAST_VOICE_SETTINGS);

        // Merge with rich IndexedDB metadata (dialogues, translations, SRT, thumbnail state)
        const projects: PodcastProject[] = (projRes.data ?? []).map((r) => {
          const localMatch = localProjects.find((lp) => lp.id === r.id);
          if (localMatch) {
            return {
              ...localMatch,
              status: r.status,
              updatedAt: r.updated_at,
            };
          }
          return {
            id: r.id,
            opportunityId: r.opportunity_id ?? undefined,
            topic: r.topic ?? '',
            announcementTitle: r.announcement_title,
            fullInformation: r.full_information ?? '',
            sourceUrl: r.source_url ?? '',
            applicationUrl: r.application_url ?? '',
            deadline: r.deadline ?? '',
            contactDetails: r.contact_details ?? '',
            importantInfo: r.important_info ?? '',
            additionalInstructions: r.additional_instructions ?? '',
            locationLabel: r.location_label ?? 'India',
            category: r.category ?? 'government_scheme',
            format: r.format,
            durationPreset: r.duration_preset,
            customDurationSec: r.custom_duration_sec ?? undefined,
            visualStyle: r.visual_style,
            outputFormat: r.output_format,
            primaryLanguage: r.primary_language,
            selectedLanguages: r.selected_languages ?? ['en', 'ta'],
            shortFormMode: Boolean(r.short_form_mode),
            presenter1Name: 'Arjun',
            presenter2Name: 'Divya',
            posterImageUrl: r.poster_image_url ?? undefined,
            podcastTitle: r.announcement_title,
            introduction: '',
            conclusion: '',
            callToAction: '',
            closing: 'Stay informed. Stay empowered. Stay connected with Aathi Connect.',
            youtubeTitle: r.youtube_title ?? '',
            youtubeDescription: r.youtube_description ?? '',
            instagramCaption: r.instagram_caption ?? '',
            facebookCaption: r.facebook_caption ?? '',
            hashtags: r.hashtags ?? [],
            seoKeywords: r.seo_keywords ?? [],
            dialogues: [],
            translations: {},
            srtText: '',
            vttText: '',
            thumbnail: {
              headline: r.announcement_title,
              keywordsBadge: 'AATHI CONNECT PODCAST',
              bgColor: '#0F172A',
              primaryColor: '#0F766E',
              accentColor: '#F59E0B',
              textColor: '#FFFFFF',
              showPresenters: true,
            },
            disclosesAiMedia: Boolean(r.discloses_ai_media ?? true),
            status: r.status,
            exportHistory: [],
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          };
        });

        const mergedProjects = [
          ...projects,
          ...localProjects.filter((lp) => !projects.some((rp) => rp.id === lp.id)),
        ];

        return { projects: mergedProjects, presenters, voiceSettings };
      } catch {
        // fallback cleanly below
      }
    }

    return {
      projects: localProjects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      presenters: DEFAULT_PODCAST_PRESENTERS,
      voiceSettings: localVoice ?? DEFAULT_PODCAST_VOICE_SETTINGS,
    };
  },

  async saveProject(project: PodcastProject, mode: AuthMode, userId?: string): Promise<void> {
    await offlineDb.savePodcastProject(project);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('podcast_projects').upsert({
        id: project.id,
        opportunity_id: project.opportunityId ?? null,
        topic: project.topic,
        announcement_title: project.announcementTitle,
        full_information: project.fullInformation,
        source_url: project.sourceUrl || null,
        application_url: project.applicationUrl || null,
        deadline: project.deadline || null,
        contact_details: project.contactDetails || null,
        important_info: project.importantInfo || null,
        additional_instructions: project.additionalInstructions || null,
        location_label: project.locationLabel,
        category: project.category,
        format: project.format,
        duration_preset: project.durationPreset,
        custom_duration_sec: project.customDurationSec ?? null,
        visual_style: project.visualStyle,
        output_format: project.outputFormat,
        primary_language: project.primaryLanguage,
        selected_languages: project.selectedLanguages,
        short_form_mode: project.shortFormMode,
        youtube_title: project.youtubeTitle,
        youtube_description: project.youtubeDescription,
        instagram_caption: project.instagramCaption,
        facebook_caption: project.facebookCaption,
        hashtags: project.hashtags,
        seo_keywords: project.seoKeywords,
        discloses_ai_media: project.disclosesAiMedia,
        status: project.status,
        created_by: userId ?? null,
        updated_at: project.updatedAt,
      });

      // Also persist primary script + dialogues cleanly for auditability
      const { data: scriptRow } = await supabase
        .from('podcast_scripts')
        .upsert(
          {
            podcast_project_id: project.id,
            language_code: project.primaryLanguage,
            version_kind: 'standard',
            podcast_title: project.podcastTitle,
            introduction: project.introduction,
            conclusion: project.conclusion,
            call_to_action: project.callToAction,
            closing_tagline: project.closing,
            ai_provider: project.aiProviderUsed ?? null,
          },
          { onConflict: 'podcast_project_id,language_code,version_kind' },
        )
        .select('id')
        .single();

      if (scriptRow?.id && project.dialogues.length > 0) {
        await supabase.from('podcast_dialogues').delete().eq('podcast_script_id', scriptRow.id);
        await supabase.from('podcast_dialogues').insert(
          project.dialogues.map((d) => ({
            podcast_script_id: scriptRow.id,
            turn_index: d.turnIndex,
            speaker_name: d.speakerName,
            speaker_role: d.speakerRole,
            voice_gender: d.voiceGender,
            dialogue_text: d.dialogueText,
            spoken_clean_text: d.spokenCleanText,
            estimated_duration_ms: Math.max(2000, d.endMs - d.startMs),
            status: d.status,
          })),
        );
      }
    }
  },

  async deleteProject(id: string, mode: AuthMode): Promise<void> {
    await offlineDb.deletePodcastProject(id);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('podcast_projects').delete().eq('id', id);
    }
  },

  async saveVoiceSettings(settings: PodcastVoiceSettings, mode: AuthMode, userId?: string): Promise<void> {
    await offlineDb.savePodcastVoiceSettings(settings);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('podcast_voice_settings').upsert({
        id: 'default',
        tts_provider: settings.ttsProvider,
        single_voice_id: settings.singleVoiceId,
        presenter1_voice_id: settings.presenter1VoiceId,
        presenter2_voice_id: settings.presenter2VoiceId,
        voice_speed: settings.voiceSpeed,
        voice_pitch: settings.voicePitch,
        voice_volume: settings.voiceVolume,
        pause_ms: settings.pauseMs,
        pronunciation_map: settings.pronunciationMap,
        allow_paid_tts: settings.allowPaidTts,
        updated_by: userId ?? null,
        updated_at: settings.updatedAt,
      });
    }
  },

  async fetchProviderStatus(): Promise<PodcastProviderAvailability | null> {
    if (!supabase || !navigator.onLine) return null;
    const { data, error } = await supabase.functions.invoke('podcast-studio', {
      body: { action: 'provider_status' },
    });
    if (error || !data) return null;
    return data as PodcastProviderAvailability;
  },

  async generateScriptWithAi(params: {
    format: PodcastFormat;
    durationPreset: PodcastDurationPreset;
    customDurationSec?: number;
    languageCode: LanguageCode;
    shortFormMode: boolean;
    presenter1Name: string;
    presenter2Name: string;
    input: {
      topic: string;
      announcementTitle: string;
      fullInformation: string;
      sourceUrl: string;
      applicationUrl: string;
      deadline: string;
      contactDetails: string;
      importantInfo: string;
      additionalInstructions: string;
      locationLabel: string;
      category: string;
    };
  }): Promise<{ provider: string; data: Record<string, unknown> }> {
    if (!supabase || !navigator.onLine) {
      throw new Error('Online Supabase session required to invoke Groq/Gemini script generation.');
    }
    const { data, error } = await supabase.functions.invoke('podcast-studio', {
      body: { action: 'generate_script', ...params },
    });
    if (error) throw new Error(await extractEdgeErr(error));
    if (data?.error) throw new Error(data.message || data.error);
    return data as { provider: string; data: Record<string, unknown> };
  },

  async regenerateSingleLine(params: {
    languageCode: LanguageCode;
    turnIndex: number;
    instruction?: string;
    script: Record<string, unknown>;
  }): Promise<{ dialogue: string; spokenClean: string; provider: string }> {
    if (!supabase || !navigator.onLine) {
      throw new Error('Internet connection required to rewrite line with AI.');
    }
    const { data, error } = await supabase.functions.invoke('podcast-studio', {
      body: { action: 'regenerate_line', ...params },
    });
    if (error) throw new Error(await extractEdgeErr(error));
    return data as { dialogue: string; spokenClean: string; provider: string };
  },

  async translateScript(params: {
    targetLanguage: LanguageCode;
    script: Record<string, unknown>;
  }): Promise<{
    provider: string;
    voiceAvailable: boolean;
    voiceAvailabilityNote: string;
    data: Record<string, unknown>;
  }> {
    if (!supabase || !navigator.onLine) {
      throw new Error('Internet connection required to translate podcast script.');
    }
    const { data, error } = await supabase.functions.invoke('podcast-studio', {
      body: { action: 'translate_script', ...params },
    });
    if (error) throw new Error(await extractEdgeErr(error));
    return data as {
      provider: string;
      voiceAvailable: boolean;
      voiceAvailabilityNote: string;
      data: Record<string, unknown>;
    };
  },

  async generateVoiceAudio(params: {
    languageCode: LanguageCode;
    ttsProvider: PodcastTtsProvider;
    presenter1Voice: string;
    presenter2Voice: string;
    pauseMs: number;
    voiceSpeed: number;
    voicePitch: number;
    pronunciationMap: Record<string, string>;
    turns: Array<{ speakerName: string; voiceGender: string; voiceId?: string; text: string }>;
  }): Promise<{
    voiceUnavailable?: boolean;
    message?: string;
    provider?: string;
    sampleRate?: number;
    audioBase64?: string;
    segmentTimingsMs?: Array<{ turnIndex: number; speakerName: string; startMs: number; endMs: number }>;
  }> {
    if (!supabase || !navigator.onLine) {
      throw new Error('Cloud voice synthesis requires internet.');
    }
    const { data, error } = await supabase.functions.invoke('podcast-studio', {
      body: { action: 'generate_voice', ...params },
    });
    if (error) throw new Error(await extractEdgeErr(error));
    return data as {
      voiceUnavailable?: boolean;
      message?: string;
      provider?: string;
      sampleRate?: number;
      audioBase64?: string;
      segmentTimingsMs?: Array<{ turnIndex: number; speakerName: string; startMs: number; endMs: number }>;
    };
  },
};

export function createDialogueTurnsLocally(params: {
  title: string;
  fullInfo: string;
  format: PodcastFormat;
  presenter1Name: string;
  presenter2Name: string;
}): PodcastDialogueLine[] {
  if (params.format === 'single_presenter') {
    return [
      {
        id: crypto.randomUUID(),
        turnIndex: 0,
        speakerName: params.presenter1Name,
        speakerRole: 'Host',
        voiceGender: 'female',
        dialogueText: `Welcome to Aathi Connect! Today let's look closely at ${params.title}.`,
        spokenCleanText: `Welcome to Aathi Connect! Today let's look closely at ${params.title}.`,
        startMs: 0,
        endMs: 4200,
        status: 'ready',
      },
      {
        id: crypto.randomUUID(),
        turnIndex: 1,
        speakerName: params.presenter1Name,
        speakerRole: 'Host',
        voiceGender: 'female',
        dialogueText: params.fullInfo.slice(0, 220) || 'Here are the verified key highlights for you.',
        spokenCleanText: params.fullInfo.slice(0, 220) || 'Here are the verified key highlights for you.',
        startMs: 4620,
        endMs: 11200,
        status: 'ready',
      },
      {
        id: crypto.randomUUID(),
        turnIndex: 2,
        speakerName: params.presenter1Name,
        speakerRole: 'Host',
        voiceGender: 'female',
        dialogueText:
          'Tap the official link in the description or bio to apply, and stay connected with our Aathi Connect Telegram channel.',
        spokenCleanText:
          'Tap the official link in the description or bio to apply, and stay connected with our Aathi Connect Telegram channel.',
        startMs: 11620,
        endMs: 17000,
        status: 'ready',
      },
    ];
  }

  return [
    {
      id: crypto.randomUUID(),
      turnIndex: 0,
      speakerName: params.presenter1Name,
      speakerRole: 'Host',
      voiceGender: 'male',
      dialogueText: `Welcome everyone to Aathi Connect! Today we have an important update on ${params.title}.`,
      spokenCleanText: `Welcome everyone to Aathi Connect! Today we have an important update on ${params.title}.`,
      startMs: 0,
      endMs: 4500,
      status: 'ready',
    },
    {
      id: crypto.randomUUID(),
      turnIndex: 1,
      speakerName: params.presenter2Name,
      speakerRole: 'Co-host',
      voiceGender: 'female',
      dialogueText: params.fullInfo.slice(0, 220) || 'Let us walk through all key eligibility details clearly.',
      spokenCleanText: params.fullInfo.slice(0, 220) || 'Let us walk through all key eligibility details clearly.',
      startMs: 4920,
      endMs: 11500,
      status: 'ready',
    },
    {
      id: crypto.randomUUID(),
      turnIndex: 2,
      speakerName: params.presenter1Name,
      speakerRole: 'Host',
      voiceGender: 'male',
      dialogueText:
        'Check the official application link in the description below, and join our Telegram channel. Stay informed, stay empowered, stay connected with Aathi Connect!',
      spokenCleanText:
        'Check the official application link in the description below, and join our Telegram channel. Stay informed, stay empowered, stay connected with Aathi Connect!',
      startMs: 11920,
      endMs: 18500,
      status: 'ready',
    },
  ];
}
