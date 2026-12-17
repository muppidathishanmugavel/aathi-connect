import { offlineDb } from './offlineDb';
import { supabase } from './supabase';
import type {
  ApprovalRecord,
  AuthMode,
  ContentVersion,
  Opportunity,
  PosterProject,
  UsageStats,
} from '../types/studio';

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
    usage: UsageStats;
    syncNote?: string;
  }> {
    const localOpps = await offlineDb.listOpportunities();
    const localVersions = await offlineDb.listContentVersions();
    const localPosters = await offlineDb.listPosters();
    const localApprovals = await offlineDb.listApprovals();
    const usage = await offlineDb.getUsageStats();

    if (mode === 'supabase' && supabase && isOnline) {
      try {
        const [oppRes, verRes, posterRes, appRes] = await Promise.all([
          supabase.from('opportunities').select('*').order('updated_at', { ascending: false }),
          supabase.from('content_versions').select('*').order('updated_at', { ascending: false }),
          supabase.from('generated_posters').select('*').order('updated_at', { ascending: false }),
          supabase.from('content_approvals').select('*').order('created_at', { ascending: false }),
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
          for (const opp of remoteOpps) {
            await offlineDb.saveOpportunity(opp);
          }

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
          for (const ver of remoteVersions) {
            await offlineDb.saveContentVersion(ver);
          }

          const remotePosters: PosterProject[] = (posterRes.data ?? []).map((p) => ({
            ...(p.poster_state as PosterProject),
            id: p.id,
            opportunityId: p.opportunity_id,
            contentVersionId: p.content_version_id ?? undefined,
            languageCode: p.language_code,
            formatKey: p.format_key,
            createdAt: p.created_at,
            updatedAt: p.updated_at,
          }));
          for (const pos of remotePosters) {
            await offlineDb.savePoster(pos);
          }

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
          for (const app of remoteApprovals) {
            await offlineDb.saveApproval(app);
          }

          return {
            opportunities: remoteOpps,
            contentVersions: remoteVersions.length > 0 ? remoteVersions : localVersions,
            posters: remotePosters.length > 0 ? remotePosters : localPosters,
            approvals: remoteApprovals.length > 0 ? remoteApprovals : localApprovals,
            usage,
          };
        }
      } catch {
        return {
          opportunities: localOpps,
          contentVersions: localVersions,
          posters: localPosters,
          approvals: localApprovals,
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

  async savePoster(poster: PosterProject, dimensions: { w: number; h: number }, mode: AuthMode, userId?: string): Promise<void> {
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
};
