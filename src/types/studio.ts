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
  accountHandle?: string;
  externalAccountId: string;
  profileUrl: string;
  secretAlias?: string;
  defaultLanguage?: LanguageCode;
  isActive?: boolean;
  connectionStatus: 'connected' | 'expired' | 'disconnected' | 'pending_review';
  scopes: string[];
  requirementNote: string;
  connectedAt?: string;
  lastVerifiedAt?: string;
  updatedAt: string;
}

export interface PublishingJob {
  id: string;
  opportunityId: string;
  contentVersionId?: string;
  posterId?: string;
  socialAccountId?: string;
  platform: SocialPlatform;
  locationLabel: string;
  languageCode: LanguageCode;
  formatType: 'poster' | 'video' | 'text_package';
  dedupeKey: string;
  status: 'draft' | 'pending' | 'approved' | 'scheduled' | 'publishing' | 'published' | 'failed' | 'cancelled';
  scheduledFor?: string;
  youtubeVisibility?: 'public' | 'unlisted' | 'private';
  retryCount?: number;
  externalPostId?: string;
  targetUrl?: string;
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

// ============================================================================
// Maximum AI Automation, Groq Provider, Daily Discovery & Notification Types
// ============================================================================

export type AiPrimaryProvider = 'groq' | 'gemini' | 'template_only';
export type AiFallbackProvider = 'gemini' | 'groq' | 'none';

export interface AiProviderSettings {
  id: string;
  primaryProvider: AiPrimaryProvider;
  fallbackProvider: AiFallbackProvider;
  groqEnabled: boolean;
  geminiEnabled: boolean;
  contentModel: string;
  translationModel: string;
  researchModel: string;
  visionModel: string;
  fallbackGeminiModel: string;
  allowPaidServices: boolean;
  lastTestedAt?: string | null;
  lastTestStatus?: string | null;
  lastError?: string | null;
  lastRateLimit: Record<string, string>;
  updatedAt: string;
}

export interface ProviderKeyStatus {
  groqConfigured: boolean;
  groqSource: 'env' | 'encrypted_db' | 'none';
  groqHint: string;
  geminiConfigured: boolean;
  geminiSource: 'env' | 'encrypted_db' | 'none';
  geminiHint: string;
}

export interface GroqModelInfo {
  id: string;
  ownedBy: string;
  supportsVision: boolean;
  active: boolean;
}

export interface ResearchSource {
  id: string;
  name: string;
  sourceKind: 'rss' | 'atom' | 'json_feed' | 'search_api' | 'official_portal';
  category: string;
  feedUrl: string;
  homepageUrl: string;
  scope: 'all_india' | 'state' | 'regional';
  stateName?: string | null;
  defaultLanguages: string[];
  isPermitted: boolean;
  isActive: boolean;
  notes?: string | null;
  lastFetchedAt?: string | null;
  lastStatus?: string | null;
}

export interface ResearchRun {
  id: string;
  runDateIst: string;
  triggerType: 'scheduled_cron' | 'manual' | 'retry';
  status: 'running' | 'completed' | 'partial' | 'no_new_topics' | 'paused_skip' | 'failed';
  sourcesChecked: number;
  candidatesFound: number;
  verifiedCount: number;
  draftsCreated: number;
  duplicatesSkipped: number;
  providerUsed?: string | null;
  summary?: string | null;
  reportMarkdown?: string | null;
  errorMessage?: string | null;
  startedAt: string;
  completedAt?: string | null;
}

export interface ResearchCandidate {
  id: string;
  runId: string;
  sourceId?: string | null;
  title: string;
  category: string;
  sourceUrl: string;
  canonicalHash: string;
  publicationDate?: string | null;
  deadline?: string | null;
  targetAudience?: string | null;
  applicableLocations: string[];
  suggestedLanguages: string[];
  suggestedHashtags: string[];
  whyUseful: string;
  measuredSignals: Record<string, unknown>;
  aiEstimates: Record<string, unknown>;
  overallScore: number;
  verificationStatus: 'verified_source' | 'partial_source' | 'unverified' | 'expired' | 'duplicate';
  draftStatus: 'discovered' | 'draft_created' | 'pending_approval' | 'rejected' | 'skipped';
  opportunityId?: string | null;
  createdAt: string;
}

export interface ResearchEvidence {
  id: string;
  candidateId: string;
  fetchedUrl: string;
  httpStatus: number;
  contentType: string;
  pageTitle: string;
  publishedAtDetected?: string | null;
  excerpt: string;
  verifiedOk: boolean;
  checkedAt: string;
}

export interface StorageCleanupSummary {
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

export interface StorageUsageSnapshot {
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

export interface AutomationSettings {
  id: string;
  dailyDiscoveryEnabled: boolean;
  paused: boolean;
  scheduleTimeIst: string;
  timezone: string;
  maxDailyCandidates: number;
  maxDailyDrafts: number;
  autoTranslateLanguages: LanguageCode[];
  autoGeneratePosters: boolean;
  autoGenerateVideoScripts: boolean;
  notifyOnCompletion: boolean;
  notifyOnFailure: boolean;
  retentionDays?: number;
  storageQuotaLimitGb?: number;
  storageAutoCleanupEnabled?: boolean;
  lastCleanupAt?: string | null;
  lastCleanupSummary?: StorageCleanupSummary | null;
  lastScheduledRunAt?: string | null;
  updatedAt: string;
}

export interface AutomationLog {
  id: string;
  workflowName: 'daily_research' | 'user_submission' | 'ai_provider' | 'publishing' | 'translation' | 'scheduler';
  level: 'info' | 'warning' | 'error';
  message: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface NotificationLog {
  id: string;
  category: 'daily_research' | 'new_draft' | 'translation_failed' | 'publishing_failed' | 'approval_reminder' | 'system';
  title: string;
  body: string;
  actionTab?: string | null;
  relatedOpportunityId?: string | null;
  isRead: boolean;
  deliveredBrowser: boolean;
  createdAt: string;
}


export interface AuthSession {
  mode: AuthMode;
  email: string;
  fullName: string;
  role: 'admin' | 'pending' | 'denied';
  userId: string;
}
