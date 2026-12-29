import { AATHI_PROFILES } from '../data/uiStrings';
import { offlineDb } from './offlineDb';
import { supabase } from './supabase';
import type {
  ApprovalRecord,
  AuthMode,
  ContentVersion,
  Opportunity,
  PlatformPolicyRef,
  PolicyCheckRecord,
  PosterProject,
  PublishingJob,
  PublishingLog,
  SocialAccount,
  UsageStats,
  VideoProject,
} from '../types/studio';

export const DEFAULT_SOCIAL_ACCOUNTS: SocialAccount[] = [
  {
    id: '00000000-0000-4000-8000-000000000101',
    platform: 'instagram',
    accountLabel: `Instagram (${AATHI_PROFILES.instagramHandle})`,
    externalAccountId: 'aathi_connect',
    profileUrl: AATHI_PROFILES.instagramUrl,
    connectionStatus: 'disconnected',
    scopes: ['instagram_basic', 'instagram_content_publish', 'pages_show_list'],
    requirementNote:
      'Requires an Instagram Professional account linked to a Facebook Page and Meta App Review.',
    updatedAt: new Date().toISOString(),
  },
  {
    id: '00000000-0000-4000-8000-000000000102',
    platform: 'facebook',
    accountLabel: `Facebook Page (${AATHI_PROFILES.facebookName})`,
    externalAccountId: '423150174224336',
    profileUrl: AATHI_PROFILES.facebookUrl,
    connectionStatus: 'disconnected',
    scopes: ['pages_manage_posts', 'pages_read_engagement'],
    requirementNote:
      'Requires a Facebook Page (personal profiles unsupported) and Meta App Review.',
    updatedAt: new Date().toISOString(),
  },
  {
    id: '00000000-0000-4000-8000-000000000103',
    platform: 'youtube',
    accountLabel: `YouTube (${AATHI_PROFILES.youtubeHandle})`,
    externalAccountId: 'UC7yzTv1ccycn4VC_SKquoCw',
    profileUrl: AATHI_PROFILES.youtubeUrl,
    connectionStatus: 'disconnected',
    scopes: ['https://www.googleapis.com/auth/youtube.upload'],
    requirementNote:
      'Requires Google OAuth verification (unverified apps upload private-only). No general Community image-post API exists.',
    updatedAt: new Date().toISOString(),
  },
  {
    id: '00000000-0000-4000-8000-000000000104',
    platform: 'telegram',
    accountLabel: `Telegram Channel (${AATHI_PROFILES.telegramHandle})`,
    externalAccountId: '@aathisidea',
    profileUrl: AATHI_PROFILES.telegramUrl,
    connectionStatus: 'disconnected',
    scopes: ['Telegram Bot API: sendMessage', 'sendPhoto', 'sendVideo'],
    requirementNote:
      'Free official Telegram Bot API. Add your bot from @BotFather as Administrator in @aathisidea and set TELEGRAM_BOT_TOKEN + TELEGRAM_CHANNEL_ID in Supabase Secrets.',
    updatedAt: new Date().toISOString(),
  },
];

export const DEFAULT_POLICY_REFERENCES: PlatformPolicyRef[] = [
  {
    id: '00000000-0000-4000-8000-000000000201',
    platform: 'youtube',
    policyTitle: 'YouTube Partner Programme (YPP) Overview & Eligibility',
    summary:
      'Check official YouTube Help for current subscriber, watch-hour, or Shorts-view thresholds before planning monetisation. Passing any internal checklist does not guarantee approval.',
    officialUrl: 'https://support.google.com/youtube/answer/72851',
    lastVerifiedDate: null,
    verificationStatus: 'requires_verification',
    updatedAt: new Date().toISOString(),
  },
  {
    id: '00000000-0000-4000-8000-000000000202',
    platform: 'youtube',
    policyTitle: 'YouTube Reused & Repetitious Content Policies',
    summary:
      'Videos must add original commentary, educational context, or meaningful transformation. Mass-generated repetitive slideshows without narration or commentary risk demonetisation.',
    officialUrl: 'https://support.google.com/youtube/answer/1311392',
    lastVerifiedDate: null,
    verificationStatus: 'requires_verification',
    updatedAt: new Date().toISOString(),
  },
  {
    id: '00000000-0000-4000-8000-000000000203',
    platform: 'youtube',
    policyTitle: 'YouTube Advertiser-Friendly & Copyright / Music Guidelines',
    summary:
      'Use only royalty-free or properly licensed audio and visuals; verify official notices accurately without sensationalism.',
    officialUrl: 'https://support.google.com/youtube/answer/6162278',
    lastVerifiedDate: null,
    verificationStatus: 'requires_verification',
    updatedAt: new Date().toISOString(),
  },
  {
    id: '00000000-0000-4000-8000-000000000204',
    platform: 'youtube',
    policyTitle: 'YouTube Altered or Synthetic (AI) Content Disclosure',
    summary:
      'Realistic altered or synthetic voices, faces, or scenes must be disclosed in YouTube Studio.',
    officialUrl: 'https://support.google.com/youtube/answer/14328491',
    lastVerifiedDate: null,
    verificationStatus: 'requires_verification',
    updatedAt: new Date().toISOString(),
  },
  {
    id: '00000000-0000-4000-8000-000000000205',
    platform: 'instagram',
    policyTitle: 'Instagram Partner Monetisation & Community Guidelines',
    summary:
      'Requires authentic engagement, original/curated value, accurate public information, and compliance with Meta Community Standards.',
    officialUrl: 'https://help.instagram.com/512371932629820',
    lastVerifiedDate: null,
    verificationStatus: 'requires_verification',
    updatedAt: new Date().toISOString(),
  },
  {
    id: '00000000-0000-4000-8000-000000000206',
    platform: 'facebook',
    policyTitle: 'Facebook Content Monetisation & Meta Branded Content Rules',
    summary:
      'Paid partnerships, sponsorships, and affiliate links require explicit Paid Partnership tags and clear user-facing disclosures.',
    officialUrl: 'https://www.facebook.com/business/help/221149188908254',
    lastVerifiedDate: null,
    verificationStatus: 'requires_verification',
    updatedAt: new Date().toISOString(),
  },
  {
    id: '00000000-0000-4000-8000-000000000207',
    platform: 'general',
    policyTitle: 'Copyright, Licensing, Affiliate Disclosure & Anti-Spam Standards',
    summary:
      'Never publish copyrighted posters/documents without permission, disclose affiliate or sponsored links, and avoid repetitive spam posting.',
    officialUrl: 'https://transparency.meta.com/policies/community-standards/',
    lastVerifiedDate: null,
    verificationStatus: 'requires_verification',
    updatedAt: new Date().toISOString(),
  },
];

function toSnakeOpportunity(opp: Opportunity, userId?: string) {
  return {
    id: opp.id,
    created_by: userId ?? null,
    title: opp.title,
    category: opp.category,
    organisation_name: opp.organisationName,
    source_url: opp.sourceUrl || null,
    application_url: opp.applicationUrl || null,
    description: opp.description,
    eligibility: opp.eligibility || null,
    age_limit: opp.ageLimit || null,
    qualification: opp.qualification || null,
    location_scope: opp.locationScope,
    location_details: opp.locationDetails || null,
    important_dates: opp.importantDates || null,
    application_deadline: opp.applicationDeadline || null,
    contact_person: opp.contactPerson || null,
    contact_mobile: opp.contactMobile || null,
    contact_email: opp.contactEmail || null,
    fees: opp.fees || null,
    benefits: opp.benefits || null,
    required_documents: opp.requiredDocuments || null,
    additional_notes: opp.additionalNotes || null,
    source_language: opp.sourceLanguage,
    writing_style: opp.writingStyle,
    missing_fields: opp.missingFields,
    verified_facts_confirmed: opp.verifiedFactsConfirmed,
    workflow_status: opp.workflowStatus,
    updated_at: opp.updatedAt,
  };
}

function fromSnakeOpportunity(row: Record<string, unknown>): Opportunity {
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    category: row.category as Opportunity['category'],
    organisationName: String(row.organisation_name ?? ''),
    sourceUrl: String(row.source_url ?? ''),
    applicationUrl: String(row.application_url ?? ''),
    description: String(row.description ?? ''),
    eligibility: String(row.eligibility ?? ''),
    ageLimit: String(row.age_limit ?? ''),
    qualification: String(row.qualification ?? ''),
    locationScope: (row.location_scope as Opportunity['locationScope']) ?? 'all_india',
    selectedStateCode: 'IN-TN',
    locationDetails: String(row.location_details ?? ''),
    importantDates: String(row.important_dates ?? ''),
    applicationDeadline: String(row.application_deadline ?? ''),
    contactPerson: String(row.contact_person ?? ''),
    contactMobile: String(row.contact_mobile ?? ''),
    contactEmail: String(row.contact_email ?? ''),
    fees: String(row.fees ?? ''),
    benefits: String(row.benefits ?? ''),
    requiredDocuments: String(row.required_documents ?? ''),
    additionalNotes: String(row.additional_notes ?? ''),
    sourceLanguage: (row.source_language as Opportunity['sourceLanguage']) ?? 'en',
    writingStyle: (row.writing_style as Opportunity['writingStyle']) ?? 'professional',
    targetLanguages: ['en', 'ta'],
    documents: [],
    missingFields: Array.isArray(row.missing_fields) ? (row.missing_fields as string[]) : [],
    verifiedFactsConfirmed: Boolean(row.verified_facts_confirmed),
    workflowStatus: (row.workflow_status as Opportunity['workflowStatus']) ?? 'draft',
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export const storageService = {
  async loadAll(mode: AuthMode, isOnline: boolean): Promise<{
    opportunities: Opportunity[];
    contentVersions: ContentVersion[];
    posters: PosterProject[];
    approvals: ApprovalRecord[];
    socialAccounts: SocialAccount[];
    publishingJobs: PublishingJob[];
    publishingLogs: PublishingLog[];
    videoProjects: VideoProject[];
    platformPolicies: PlatformPolicyRef[];
    policyChecks: PolicyCheckRecord[];
    usage: UsageStats;
    syncNote?: string;
  }> {
    const [
      localOpps,
      localVersions,
      localPosters,
      localApprovals,
      localAccounts,
      localJobs,
      localLogs,
      localVideos,
      localPolicies,
      localChecks,
      usage,
    ] = await Promise.all([
      offlineDb.listOpportunities(),
      offlineDb.listContentVersions(),
      offlineDb.listPosters(),
      offlineDb.listApprovals(),
      offlineDb.listSocialAccounts(),
      offlineDb.listPublishingJobs(),
      offlineDb.listPublishingLogs(),
      offlineDb.listVideoProjects(),
      offlineDb.listPlatformPolicies(),
      offlineDb.listPolicyChecks(),
      offlineDb.getUsageStats(),
    ]);

    const existingPlatforms = new Set(localAccounts.map((a) => a.platform));
    const missingDefaults = DEFAULT_SOCIAL_ACCOUNTS.filter(
      (def) => !existingPlatforms.has(def.platform),
    );
    const seededAccounts = [...localAccounts, ...missingDefaults];
    const seededPolicies =
      localPolicies.length > 0 ? localPolicies : DEFAULT_POLICY_REFERENCES;

    for (const acc of missingDefaults) {
      await offlineDb.saveSocialAccount(acc);
    }
    if (localPolicies.length === 0) {
      for (const pol of seededPolicies) await offlineDb.savePlatformPolicy(pol);
    }

    if (mode === 'supabase' && supabase && isOnline) {
      try {
        const [oppRes, verRes, posterRes, appRes, accRes, jobRes, logRes, vidRes, polRes, chkRes] =
          await Promise.all([
            supabase.from('opportunities').select('*').order('updated_at', { ascending: false }),
            supabase.from('content_versions').select('*').order('updated_at', { ascending: false }),
            supabase.from('generated_posters').select('*').order('updated_at', { ascending: false }),
            supabase.from('content_approvals').select('*').order('created_at', { ascending: false }),
            supabase.from('social_accounts').select('*').order('updated_at', { ascending: true }),
            supabase.from('publishing_jobs').select('*').order('updated_at', { ascending: false }),
            supabase.from('publishing_logs').select('*').order('created_at', { ascending: false }),
            supabase.from('video_projects').select('*').order('updated_at', { ascending: false }),
            supabase.from('platform_policies').select('*'),
            supabase.from('policy_checks').select('*').order('updated_at', { ascending: false }),
          ]);

        if (!oppRes.error && oppRes.data) {
          const remoteOpps = oppRes.data.map((r) => {
            const localMatch = localOpps.find((l) => l.id === r.id);
            const mapped = fromSnakeOpportunity(r);
            return localMatch
              ? {
                  ...mapped,
                  selectedStateCode: localMatch.selectedStateCode,
                  selectedStateCodes: localMatch.selectedStateCodes,
                  selectedDistricts: localMatch.selectedDistricts,
                  localArea: localMatch.localArea,
                  paidCampaignPlanned: localMatch.paidCampaignPlanned,
                  paidCampaignNotes: localMatch.paidCampaignNotes,
                  manualTrendingKeywords: localMatch.manualTrendingKeywords,
                  targetLanguages: localMatch.targetLanguages,
                  documents: localMatch.documents,
                }
              : mapped;
          });
          for (const opp of remoteOpps) await offlineDb.saveOpportunity(opp);

          const remoteVersions: ContentVersion[] = (verRes.data ?? []).map((v) => ({
            id: v.id,
            opportunityId: v.opportunity_id,
            languageCode: v.language_code,
            locationLabel: v.location_label,
            generationMode: v.generation_mode,
            writingStyle: v.writing_style,
            shortHeadline: v.short_headline,
            detailedPost: v.detailed_post,
            instagramCaption: v.instagram_caption,
            facebookDescription: v.facebook_description,
            youtubeTitle: v.youtube_title,
            youtubeDescription: v.youtube_description,
            whatsappMessage: v.whatsapp_message,
            telegramMessage: v.telegram_message,
            datesEligibilitySummary: v.dates_eligibility_summary,
            callToAction: v.call_to_action,
            hashtags: v.hashtags ?? [],
            seoKeywords: v.seo_keywords ?? [],
            shortPosterText: v.short_poster_text,
            websiteBlogArticle: v.website_blog_article,
            translationConfidence: v.translation_confidence,
            qualityWarning: v.quality_warning,
            status: v.status,
            manuallyReviewed: v.translation_confidence === 'verified',
            createdAt: v.created_at,
            updatedAt: v.updated_at,
          }));
          for (const ver of remoteVersions) await offlineDb.saveContentVersion(ver);

          const remotePosters: PosterProject[] = (posterRes.data ?? []).map((p) => ({
            ...(p.poster_state as PosterProject),
            id: p.id,
            opportunityId: p.opportunity_id,
            contentVersionId: p.content_version_id ?? undefined,
            languageCode: p.language_code,
            formatKey: p.format_key,
            storagePath:
              p.storage_path ?? (p.poster_state as PosterProject | undefined)?.storagePath,
            createdAt: p.created_at,
            updatedAt: p.updated_at,
          }));
          for (const pos of remotePosters) await offlineDb.savePoster(pos);

          const remoteApprovals: ApprovalRecord[] = (appRes.data ?? []).map((a) => ({
            id: a.id,
            opportunityId: a.opportunity_id,
            contentVersionId: a.content_version_id ?? undefined,
            posterId: a.poster_id ?? undefined,
            decision: a.decision,
            reviewerLabel: a.reviewer_id ?? 'Admin',
            notes: a.notes ?? '',
            checklistConfirmed: Boolean(a.checklist_confirmed),
            createdAt: a.created_at,
          }));
          for (const app of remoteApprovals) await offlineDb.saveApproval(app);

          const remoteJobs: PublishingJob[] = (jobRes.data ?? []).map((j) => {
            const localMatch = localJobs.find((l) => l.id === j.id);
            return {
              id: j.id,
              opportunityId: j.opportunity_id,
              contentVersionId: j.content_version_id ?? undefined,
              posterId: j.poster_id ?? undefined,
              socialAccountId: j.social_account_id ?? localMatch?.socialAccountId,
              platform: j.platform,
              locationLabel: j.location_label,
              languageCode: j.language_code,
              formatType: j.format_type,
              dedupeKey: j.dedupe_key,
              status: j.status,
              scheduledFor: j.scheduled_for ?? localMatch?.scheduledFor,
              youtubeVisibility: (j.youtube_visibility as PublishingJob['youtubeVisibility']) ?? localMatch?.youtubeVisibility,
              retryCount: j.retry_count ?? localMatch?.retryCount ?? 0,
              externalPostId: j.external_post_id ?? undefined,
              targetUrl: j.target_url ?? localMatch?.targetUrl,
              errorMessage: j.error_message ?? undefined,
              createdAt: j.created_at,
              updatedAt: j.updated_at,
            };
          });
          for (const jb of remoteJobs) await offlineDb.savePublishingJob(jb);

          const remoteAccounts: SocialAccount[] = (accRes.data ?? []).map((a) => {
            const defMatch = DEFAULT_SOCIAL_ACCOUNTS.find(
              (d) => d.id === a.id || (d.platform === a.platform && d.externalAccountId === a.external_account_id),
            );
            return {
              id: a.id,
              platform: a.platform,
              accountLabel: a.account_label,
              accountHandle: a.account_handle ?? undefined,
              externalAccountId: a.external_account_id,
              profileUrl: a.profile_url ?? defMatch?.profileUrl ?? '',
              secretAlias: a.secret_alias ?? 'default',
              defaultLanguage: a.default_language ?? 'en',
              isActive: a.is_active ?? true,
              connectionStatus: a.connection_status,
              scopes: a.scopes ?? [],
              requirementNote: defMatch?.requirementNote ?? `${a.platform} official publishing integration`,
              connectedAt: a.connected_at ?? undefined,
              lastVerifiedAt: a.last_verified_at ?? undefined,
              updatedAt: a.updated_at,
            };
          });
          const mergedAccounts =
            remoteAccounts.length > 0
              ? [
                  ...remoteAccounts,
                  ...seededAccounts.filter(
                    (s) => !remoteAccounts.some((r) => r.id === s.id || (r.platform === s.platform && r.secretAlias === (s.secretAlias ?? 'default'))),
                  ),
                ]
              : seededAccounts;

          const remoteLogs: PublishingLog[] = (logRes.data ?? []).map((lg) => ({
            id: lg.id,
            publishingJobId: lg.publishing_job_id ?? undefined,
            actorLabel: lg.actor_id ?? 'Admin',
            action: lg.action,
            details: JSON.stringify(lg.details ?? {}),
            createdAt: lg.created_at,
          }));

          const remoteVideos: VideoProject[] = (vidRes.data ?? []).map((vp) => ({
            id: vp.id,
            opportunityId: vp.opportunity_id,
            contentVersionId: vp.content_version_id ?? undefined,
            mode: vp.mode,
            languageCode: vp.language_code,
            scriptText: vp.script_text,
            disclosesAiMedia: Boolean(vp.discloses_ai_media),
            slideDurationSec: 4,
            backgroundColor: '#0F766E',
            exportStoragePath: vp.export_storage_path ?? undefined,
            status:
              vp.status === 'uploaded_cloud'
                ? 'uploaded_cloud'
                : vp.status === 'rendered_local'
                  ? 'rendered_local'
                  : 'draft',
            createdAt: vp.created_at,
            updatedAt: vp.updated_at,
          }));

          const remotePolicies: PlatformPolicyRef[] =
            polRes.data && polRes.data.length > 0
              ? polRes.data.map((pp) => ({
                  id: pp.id,
                  platform: pp.platform,
                  policyTitle: pp.policy_title,
                  summary: pp.summary,
                  officialUrl: pp.official_url,
                  lastVerifiedDate: pp.last_verified_date ?? null,
                  verificationStatus: pp.verification_status,
                  updatedAt: pp.updated_at,
                }))
              : seededPolicies;

          const remoteChecks: PolicyCheckRecord[] = (chkRes.data ?? []).map((c) => ({
            id: c.id,
            opportunityId: c.opportunity_id,
            contentVersionId: c.content_version_id ?? undefined,
            isOriginalContent: Boolean(c.is_original_content),
            isSourceIdentified: Boolean(c.is_source_identified),
            hasCopyrightPermission: Boolean(c.has_copyright_permission),
            isImageLegallyUsable: Boolean(c.is_image_legally_usable),
            isMusicLicensed: Boolean(c.is_music_licensed),
            isNotMisleading: Boolean(c.is_not_misleading),
            noUndisclosedSponsorship: Boolean(c.no_undisclosed_sponsorship),
            affiliateLinksDisclosed: Boolean(c.affiliate_links_disclosed),
            followsPlatformPolicies: Boolean(c.follows_platform_policies),
            aiDisclosureRequired: Boolean(c.ai_disclosure_required),
            aiDisclosureAdded: Boolean(c.ai_disclosure_added),
            policyStatus: c.policy_status,
            reviewerNotes: c.reviewer_notes ?? '',
            checkedByLabel: c.checked_by ?? 'Admin',
            createdAt: c.created_at,
            updatedAt: c.updated_at,
          }));

          return {
            opportunities: remoteOpps,
            contentVersions: remoteVersions.length > 0 ? remoteVersions : localVersions,
            posters: remotePosters.length > 0 ? remotePosters : localPosters,
            approvals: remoteApprovals.length > 0 ? remoteApprovals : localApprovals,
            socialAccounts: mergedAccounts,
            publishingJobs: remoteJobs.length > 0 ? remoteJobs : localJobs,
            publishingLogs: remoteLogs.length > 0 ? remoteLogs : localLogs,
            videoProjects: remoteVideos.length > 0 ? remoteVideos : localVideos,
            platformPolicies: remotePolicies,
            policyChecks: remoteChecks.length > 0 ? remoteChecks : localChecks,
            usage,
          };
        }
      } catch {
        return {
          opportunities: localOpps,
          contentVersions: localVersions,
          posters: localPosters,
          approvals: localApprovals,
          socialAccounts: seededAccounts,
          publishingJobs: localJobs,
          publishingLogs: localLogs,
          videoProjects: localVideos,
          platformPolicies: seededPolicies,
          policyChecks: localChecks,
          usage,
          syncNote: 'Using offline IndexedDB cache because Supabase could not be reached.',
        };
      }
    }

    return {
      opportunities: localOpps.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      contentVersions: localVersions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      posters: localPosters.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      approvals: localApprovals.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      socialAccounts: seededAccounts,
      publishingJobs: localJobs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      publishingLogs: localLogs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      videoProjects: localVideos.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      platformPolicies: seededPolicies,
      policyChecks: localChecks.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      usage,
    };
  },

  async saveOpportunity(opp: Opportunity, mode: AuthMode, userId?: string): Promise<void> {
    await offlineDb.saveOpportunity(opp);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('opportunities').upsert(toSnakeOpportunity(opp, userId));
    }
  },

  async deleteOpportunity(id: string, mode: AuthMode): Promise<void> {
    await offlineDb.deleteOpportunity(id);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('opportunities').delete().eq('id', id);
    }
  },

  async saveContentVersion(ver: ContentVersion, mode: AuthMode): Promise<void> {
    await offlineDb.saveContentVersion(ver);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('content_versions').upsert({
        id: ver.id,
        opportunity_id: ver.opportunityId,
        language_code: ver.languageCode,
        location_label: ver.locationLabel,
        generation_mode: ver.generationMode,
        writing_style: ver.writingStyle,
        short_headline: ver.shortHeadline,
        detailed_post: ver.detailedPost,
        instagram_caption: ver.instagramCaption,
        facebook_description: ver.facebookDescription,
        youtube_title: ver.youtubeTitle,
        youtube_description: ver.youtubeDescription,
        whatsapp_message: ver.whatsappMessage,
        telegram_message: ver.telegramMessage,
        dates_eligibility_summary: ver.datesEligibilitySummary,
        call_to_action: ver.callToAction,
        hashtags: ver.hashtags,
        seo_keywords: ver.seoKeywords,
        short_poster_text: ver.shortPosterText,
        website_blog_article: ver.websiteBlogArticle,
        translation_confidence: ver.translationConfidence,
        quality_warning: ver.qualityWarning,
        status: ver.status,
        updated_at: ver.updatedAt,
      });
    }
  },

  async savePoster(
    poster: PosterProject,
    dimensions: { w: number; h: number },
    mode: AuthMode,
    userId?: string,
  ): Promise<void> {
    await offlineDb.savePoster(poster);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('generated_posters').upsert({
        id: poster.id,
        opportunity_id: poster.opportunityId,
        content_version_id: poster.contentVersionId ?? null,
        language_code: poster.languageCode,
        format_key: poster.formatKey,
        width_px: dimensions.w,
        height_px: dimensions.h,
        poster_state: poster,
        storage_path: poster.storagePath ?? null,
        created_by: userId ?? null,
        updated_at: poster.updatedAt,
      });
    }
  },

  async saveApproval(record: ApprovalRecord, mode: AuthMode, userId?: string): Promise<void> {
    await offlineDb.saveApproval(record);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('content_approvals').insert({
        id: record.id,
        opportunity_id: record.opportunityId,
        content_version_id: record.contentVersionId ?? null,
        poster_id: record.posterId ?? null,
        decision: record.decision,
        reviewer_id: userId ?? null,
        notes: record.notes,
        checklist_confirmed: record.checklistConfirmed,
      });
    }
  },

  async saveSocialAccount(account: SocialAccount, mode: AuthMode, userId?: string): Promise<void> {
    await offlineDb.saveSocialAccount(account);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('social_accounts').upsert({
        id: account.id,
        platform: account.platform,
        account_label: account.accountLabel,
        account_handle: account.accountHandle ?? null,
        external_account_id: account.externalAccountId,
        profile_url: account.profileUrl ?? null,
        secret_alias: account.secretAlias ?? 'default',
        default_language: account.defaultLanguage ?? 'en',
        is_active: account.isActive ?? true,
        connection_status: account.connectionStatus,
        scopes: account.scopes,
        connected_by: userId ?? null,
        connected_at: account.connectedAt ?? null,
        last_verified_at: account.lastVerifiedAt ?? null,
        updated_at: account.updatedAt,
      });
    }
  },

  async savePublishingJob(job: PublishingJob, mode: AuthMode): Promise<void> {
    await offlineDb.savePublishingJob(job);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('publishing_jobs').upsert({
        id: job.id,
        opportunity_id: job.opportunityId,
        content_version_id: job.contentVersionId ?? null,
        poster_id: job.posterId ?? null,
        social_account_id: job.socialAccountId ?? null,
        platform: job.platform,
        location_label: job.locationLabel,
        language_code: job.languageCode,
        format_type: job.formatType,
        dedupe_key: job.dedupeKey,
        status: job.status,
        scheduled_for: job.scheduledFor ?? null,
        youtube_visibility: job.youtubeVisibility ?? null,
        retry_count: job.retryCount ?? 0,
        external_post_id: job.externalPostId ?? null,
        target_url: job.targetUrl ?? null,
        error_message: job.errorMessage ?? null,
        updated_at: job.updatedAt,
      });
    }
  },

  async deletePublishingJob(id: string, mode: AuthMode): Promise<void> {
    await offlineDb.deletePublishingJob(id);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('publishing_jobs').delete().eq('id', id);
    }
  },

  async savePublishingLog(log: PublishingLog, mode: AuthMode, userId?: string): Promise<void> {
    await offlineDb.savePublishingLog(log);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('publishing_logs').insert({
        id: log.id,
        publishing_job_id: log.publishingJobId ?? null,
        actor_id: userId ?? null,
        action: log.action,
        details: { summary: log.details, actor: log.actorLabel },
      });
    }
  },

  async saveVideoProject(project: VideoProject, mode: AuthMode): Promise<void> {
    await offlineDb.saveVideoProject(project);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('video_projects').upsert({
        id: project.id,
        opportunity_id: project.opportunityId,
        content_version_id: project.contentVersionId ?? null,
        mode: project.mode,
        language_code: project.languageCode,
        script_text: project.scriptText,
        discloses_ai_media: project.disclosesAiMedia,
        export_storage_path: project.exportStoragePath ?? null,
        status: project.status,
        updated_at: project.updatedAt,
      });
    }
  },

  async uploadMediaBlob(path: string, blob: Blob, contentType: string): Promise<string | null> {
    if (!supabase || !navigator.onLine) return null;
    try {
      const { error } = await supabase.storage
        .from('generated-posters')
        .upload(path, blob, { upsert: true, contentType });
      if (error) return null;
      return path;
    } catch {
      return null;
    }
  },

  async savePlatformPolicy(policy: PlatformPolicyRef, mode: AuthMode): Promise<void> {
    await offlineDb.savePlatformPolicy(policy);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('platform_policies').upsert({
        id: policy.id,
        platform: policy.platform,
        policy_title: policy.policyTitle,
        summary: policy.summary,
        official_url: policy.officialUrl,
        last_verified_date: policy.lastVerifiedDate,
        verification_status: policy.verificationStatus,
        updated_at: policy.updatedAt,
      });
    }
  },

  async savePolicyCheck(check: PolicyCheckRecord, mode: AuthMode, userId?: string): Promise<void> {
    await offlineDb.savePolicyCheck(check);
    if (mode === 'supabase' && supabase && navigator.onLine) {
      await supabase.from('policy_checks').upsert({
        id: check.id,
        opportunity_id: check.opportunityId,
        content_version_id: check.contentVersionId ?? null,
        is_original_content: check.isOriginalContent,
        is_source_identified: check.isSourceIdentified,
        has_copyright_permission: check.hasCopyrightPermission,
        is_image_legally_usable: check.isImageLegallyUsable,
        is_music_licensed: check.isMusicLicensed,
        is_not_misleading: check.isNotMisleading,
        no_undisclosed_sponsorship: check.noUndisclosedSponsorship,
        affiliate_links_disclosed: check.affiliateLinksDisclosed,
        follows_platform_policies: check.followsPlatformPolicies,
        ai_disclosure_required: check.aiDisclosureRequired,
        ai_disclosure_added: check.aiDisclosureAdded,
        policy_status: check.policyStatus,
        reviewer_notes: check.reviewerNotes,
        checked_by: userId ?? null,
        updated_at: check.updatedAt,
      });
    }
  },
};
