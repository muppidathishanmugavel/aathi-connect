export type UILanguage = 'en' | 'ta';

export type LanguageCode =
  | 'en'
  | 'ta'
  | 'hi'
  | 'ml'
  | 'te'
  | 'kn'
  | 'bn'
  | 'mr'
  | 'gu'
  | 'pa'
  | 'or'
  | 'as'
  | 'ur'
  | 'ks'
  | 'sd'
  | 'ne'
  | 'kok'
  | 'mai'
  | 'sa'
  | 'doi'
  | 'mni'
  | 'brx'
  | 'sat';

export type OpportunityCategory =
  | 'government_scheme'
  | 'internship_apprenticeship'
  | 'job_recruitment'
  | 'free_course_training'
  | 'skill_development'
  | 'scholarship_education'
  | 'youth_programme_event'
  | 'career_guidance'
  | 'public_awareness';

export type WritingStyle =
  | 'professional'
  | 'youth_friendly'
  | 'educational'
  | 'government_info'
  | 'simple_language'
  | 'urgent_factual';

export type WorkflowStatus =
  | 'draft'
  | 'ai_generated'
  | 'translation_pending'
  | 'poster_ready'
  | 'awaiting_approval'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'failed'
  | 'rejected';

export interface SourceDocument {
  id: string;
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  extractedText: string;
  extractionStatus: 'none' | 'extracted' | 'partial' | 'failed';
  previewDataUrl?: string;
  storagePath?: string;
  createdAt: string;
}

export interface Opportunity {
  id: string;
  title: string;
  category: OpportunityCategory;
  organisationName: string;
  sourceUrl: string;
  applicationUrl: string;
  description: string;
  eligibility: string;
  ageLimit: string;
  qualification: string;
  locationScope: 'all_india' | 'state' | 'district' | 'city' | 'local_area';
  selectedStateCode: string;
  selectedStateCodes?: string[];
  selectedDistricts?: string[];
  locationDetails: string;
  localArea?: string;
  paidCampaignPlanned?: boolean;
  paidCampaignNotes?: string;
  importantDates: string;
  applicationDeadline: string;
  contactPerson: string;
  contactMobile: string;
  contactEmail: string;
  fees: string;
  benefits: string;
  requiredDocuments: string;
  additionalNotes: string;
  sourceLanguage: LanguageCode;
  writingStyle: WritingStyle;
  targetLanguages: LanguageCode[];
  manualTrendingKeywords?: string[];
  documents: SourceDocument[];
  missingFields: string[];
  verifiedFactsConfirmed: boolean;
  workflowStatus: WorkflowStatus;
  createdAt: string;
  updatedAt: string;
}

export type TranslationConfidence = 'verified' | 'needs_review' | 'uncertain' | 'incomplete';

export interface ContentVersion {
  id: string;
  opportunityId: string;
  languageCode: LanguageCode;
  locationLabel: string;
  generationMode: 'ai' | 'template' | 'manual';
  writingStyle: WritingStyle;
  shortHeadline: string;
  detailedPost: string;
  instagramCaption: string;
  facebookDescription: string;
  youtubeTitle: string;
  youtubeDescription: string;
  whatsappMessage: string;
  telegramMessage: string;
  datesEligibilitySummary: string;
  callToAction: string;
  hashtags: string[];
  seoKeywords: string[];
  shortPosterText: string;
  websiteBlogArticle: string;
  translationConfidence: TranslationConfidence;
  qualityWarning: string | null;
  status: WorkflowStatus;
  manuallyReviewed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HashtagSuggestion {
  tag: string;
  group: 'relevant' | 'regional' | 'manual_trending';
  platform: 'all' | 'instagram' | 'facebook' | 'youtube';
  relevanceScore: number;
  note: string;
}

export type PosterFormatKey =
  | 'instagram_portrait'
  | 'instagram_square'
  | 'instagram_story'
  | 'facebook_landscape'
  | 'youtube_thumbnail'
  | 'whatsapp_poster';

export type PosterDesignStyle =
  | 'modern'
  | 'government'
  | 'education'
  | 'corporate'
  | 'youth'
  | 'minimal'
  | 'professional'
  | 'regional_cultural';

export interface PosterPalette {
  id: string;
  name: string;
  background: string;
  surface: string;
  primary: string;
  accent: string;
  textPrimary: string;
  textMuted: string;
}

export type PosterElementKind =
  | 'brand_badge'
  | 'headline'
  | 'organisation'
  | 'details'
  | 'location_chip'
  | 'deadline_chip'
  | 'cta_bar'
  | 'contact_info'
  | 'qr_code'
  | 'uploaded_logo'
  | 'uploaded_photo';

export interface PosterElement {
  id: string;
  kind: PosterElementKind;
  label: string;
  xPct: number;
  yPct: number;
  widthPct: number;
  heightPct: number;
  text?: string;
  fontSizePx?: number;
  fontWeight?: '400' | '600' | '700';
  color?: string;
  backgroundColor?: string;
  textAlign?: 'left' | 'center' | 'right';
  visible: boolean;
  imageDataUrl?: string;
}

export interface PosterProject {
  id: string;
  opportunityId: string;
  contentVersionId?: string;
  languageCode: LanguageCode;
  formatKey: PosterFormatKey;
  style: PosterDesignStyle;
  palette: PosterPalette;
  elements: PosterElement[];
  qrCodeDataUrl?: string;
  storagePath?: string;
  updatedAt: string;
  createdAt: string;
}

export interface ApprovalRecord {
  id: string;
  opportunityId: string;
  contentVersionId?: string;
  posterId?: string;
  decision: 'approved' | 'rejected' | 'changes_requested';
  reviewerLabel: string;
  notes: string;
  checklistConfirmed: boolean;
  createdAt: string;
}

// Phase 3: Social Publishing & Matrix
export type SocialPlatform = 'instagram' | 'facebook' | 'youtube' | 'telegram';

export interface SocialAccount {
  id: string;
  platform: SocialPlatform;
  accountLabel: string;
  externalAccountId: string;
  profileUrl: string;
  connectionStatus: 'connected' | 'expired' | 'disconnected' | 'pending_review';
  scopes: string[];
  requirementNote: string;
  connectedAt?: string;
  updatedAt: string;
}

export interface PublishingJob {
  id: string;
  opportunityId: string;
  contentVersionId?: string;
  posterId?: string;
  platform: SocialPlatform;
  locationLabel: string;
  languageCode: LanguageCode;
  formatType: 'poster' | 'video' | 'text_package';
  dedupeKey: string;
  status: 'draft' | 'pending' | 'approved' | 'scheduled' | 'publishing' | 'published' | 'failed' | 'cancelled';
  scheduledFor?: string;
  youtubeVisibility?: 'public' | 'unlisted' | 'private';
  externalPostId?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublishingLog {
  id: string;
  publishingJobId?: string;
  actorLabel: string;
  action: string;
  details: string;
  createdAt: string;
}

// Phase 4: Optional Video Studio
export type VideoMode = 'ai_podcast' | 'talking_photo' | 'background_explainer' | 'poster_slideshow' | 'text_only';

export interface VideoProject {
  id: string;
  opportunityId: string;
  contentVersionId?: string;
  mode: VideoMode;
  languageCode: LanguageCode;
  scriptText: string;
  disclosesAiMedia: boolean;
  slideDurationSec: number;
  backgroundColor: string;
  exportStoragePath?: string;
  status: 'draft' | 'rendered_local' | 'uploaded_cloud';
  createdAt: string;
  updatedAt: string;
}

// Phase 5: Monetisation & Platform Policy Compliance
export interface PlatformPolicyRef {
  id: string;
  platform: 'youtube' | 'instagram' | 'facebook' | 'general';
  policyTitle: string;
  summary: string;
  officialUrl: string;
  lastVerifiedDate: string | null;
  verificationStatus: 'verified_manual' | 'requires_verification';
  updatedAt: string;
}

export type PolicyCheckStatus = 'no_obvious_issue' | 'needs_manual_review' | 'potential_violation';

export interface PolicyCheckRecord {
  id: string;
  opportunityId: string;
  contentVersionId?: string;
  isOriginalContent: boolean;
  isSourceIdentified: boolean;
  hasCopyrightPermission: boolean;
  isImageLegallyUsable: boolean;
  isMusicLicensed: boolean;
  isNotMisleading: boolean;
  noUndisclosedSponsorship: boolean;
  affiliateLinksDisclosed: boolean;
  followsPlatformPolicies: boolean;
  aiDisclosureRequired: boolean;
  aiDisclosureAdded: boolean;
  policyStatus: PolicyCheckStatus;
  reviewerNotes: string;
  checkedByLabel: string;
  createdAt: string;
  updatedAt: string;
}

export interface UsageStats {
  templateGenerations: number;
  aiGenerations: number;
  postersExported: number;
  documentsParsed: number;
  videosExported: number;
  lastUpdated: string;
}

export type AuthMode = 'supabase' | 'local';

export interface AuthSession {
  mode: AuthMode;
  email: string;
  fullName: string;
  role: 'admin' | 'pending' | 'denied';
  userId: string;
}
