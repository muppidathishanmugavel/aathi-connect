import type { LanguageCode } from './studio';

export type PodcastFormat = 'single_presenter' | 'two_presenter';
export type PodcastVisualStyle = 'podcast_studio' | 'talking_presenter' | 'information_explainer';
export type PodcastOutputFormat =
  | 'youtube_landscape'
  | 'youtube_shorts'
  | 'instagram_reels'
  | 'facebook_video'
  | 'square_clip';

export type PodcastDurationPreset = '30s' | '60s' | '90s' | '2m' | '3m' | '5m' | 'custom';
export type PodcastTtsProvider = 'gemini_tts' | 'google_cloud_tts' | 'browser_preview' | 'user_upload';

export interface PodcastPresenter {
  id: string;
  slug: string;
  displayName: string;
  roleLabel: string;
  gender: 'male' | 'female' | 'neutral';
  defaultVoiceId: string;
  accentLabel: string;
  avatarColor: string;
  avatarUrl?: string;
}

export interface PodcastVoiceSettings {
  id: string;
  ttsProvider: PodcastTtsProvider;
  singleVoiceId: string;
  presenter1VoiceId: string;
  presenter2VoiceId: string;
  voiceSpeed: number;
  voicePitch: number;
  voiceVolume: number;
  pauseMs: number;
  pronunciationMap: Record<string, string>;
  allowPaidTts: boolean;
  updatedAt: string;
}

export interface PodcastDialogueLine {
  id: string;
  turnIndex: number;
  speakerName: string;
  speakerRole: string;
  voiceGender: 'male' | 'female' | 'neutral';
  dialogueText: string;
  spokenCleanText: string;
  startMs: number;
  endMs: number;
  audioBase64?: string;
  status: 'ready' | 'edited' | 'audio_generated' | 'failed';
}

export interface PodcastTranslationVersion {
  languageCode: LanguageCode;
  translatedTitle: string;
  translatedDescription: string;
  translatedIgCaption: string;
  translatedFbCaption: string;
  closing: string;
  dialogues: PodcastDialogueLine[];
  voiceAvailable: boolean;
  fallbackNote?: string | null;
  confidenceStatus: 'high' | 'needs_review' | 'uncertain' | 'failed';
}

export interface PodcastThumbnailConfig {
  headline: string;
  keywordsBadge: string;
  bgColor: string;
  primaryColor: string;
  accentColor: string;
  textColor: string;
  showPresenters: boolean;
  storagePath?: string;
}

export interface PodcastExportRecord {
  id: string;
  exportType: 'video' | 'audio_wav' | 'srt' | 'vtt' | 'thumbnail_png' | 'script_txt' | 'sent_to_publishing';
  languageCode: LanguageCode;
  fileName: string;
  storagePath?: string;
  createdAt: string;
}

export interface PodcastProject {
  id: string;
  opportunityId?: string;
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
  format: PodcastFormat;
  durationPreset: PodcastDurationPreset;
  customDurationSec?: number;
  visualStyle: PodcastVisualStyle;
  outputFormat: PodcastOutputFormat;
  primaryLanguage: LanguageCode;
  selectedLanguages: LanguageCode[];
  shortFormMode: boolean;
  presenter1Name: string;
  presenter2Name: string;
  presenter1AvatarUrl?: string;
  presenter2AvatarUrl?: string;
  posterImageUrl?: string;
  podcastTitle: string;
  introduction: string;
  conclusion: string;
  callToAction: string;
  closing: string;
  youtubeTitle: string;
  youtubeDescription: string;
  instagramCaption: string;
  facebookCaption: string;
  hashtags: string[];
  seoKeywords: string[];
  shortVersionSummary?: string;
  longVersionSummary?: string;
  dialogues: PodcastDialogueLine[];
  translations: Record<string, PodcastTranslationVersion>;
  srtText: string;
  vttText: string;
  thumbnail: PodcastThumbnailConfig;
  audioProviderUsed?: string;
  audioStoragePath?: string;
  videoStoragePath?: string;
  aiProviderUsed?: string;
  disclosesAiMedia: boolean;
  status: 'draft' | 'script_ready' | 'audio_ready' | 'video_ready' | 'ready_for_review' | 'approved' | 'failed';
  exportHistory: PodcastExportRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface PodcastProviderAvailability {
  scriptAi: {
    groqConfigured: boolean;
    geminiConfigured: boolean;
    primaryProvider: string;
    model: string;
  };
  ttsProviders: Record<
    PodcastTtsProvider,
    { available: boolean; tier: 'free' | 'free_tier_limited' | 'paid'; note: string }
  >;
}
