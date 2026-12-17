import { CATEGORY_LABELS } from '../data/uiStrings';
import { INDIAN_STATES } from '../data/indianStates';
import { supabase } from './supabase';
import type { ContentVersion, Opportunity, WritingStyle } from '../types/studio';

export function detectSourceLanguage(opp: Opportunity): 'en' | 'ta' {
  const sample = `${opp.title} ${opp.description} ${opp.eligibility} ${opp.benefits}`;
  const tamilChars = (sample.match(/[\u0B80-\u0BFF]/g) ?? []).length;
  return tamilChars >= 8 ? 'ta' : 'en';
}

function buildLocationLabel(opp: Opportunity, lang: 'en' | 'ta'): string {
  const state = INDIAN_STATES.find((s) => s.code === opp.selectedStateCode);
  const stateName = lang === 'ta' ? state?.nameTa ?? state?.nameEn : state?.nameEn;
  if (opp.locationDetails.trim()) {
    return opp.locationScope === 'all_india'
      ? `${opp.locationDetails.trim()} (${lang === 'ta' ? 'இந்தியா' : 'India'})`
      : `${opp.locationDetails.trim()}${stateName ? `, ${stateName}` : ''}`;
  }
  return stateName ?? (lang === 'ta' ? 'இந்தியா' : 'India');
}

function styleIntro(style: WritingStyle, lang: 'en' | 'ta'): string {
  if (lang === 'ta') {
    switch (style) {
      case 'youth_friendly':
        return 'இளைஞர்கள் மற்றும் மாணவர்களுக்கான பயனுள்ள வாய்ப்பு!';
      case 'educational':
        return 'கல்வி மற்றும் திறன் வளர்ச்சிக்கான முக்கிய அறிவிப்பு:';
      case 'government_info':
        return 'அதிகாரப்பூர்வ பொதுநல அறிவிப்பு தகவல்:';
      case 'simple_language':
        return 'அனைவருக்கும் எளிதில் புரியும் முக்கிய தகவல்:';
      case 'urgent_factual':
        return 'விண்ணப்ப கடைசி தேதி நெருங்குகிறது — விவரங்களை சரிபார்க்கவும்:';
      default:
        return 'பொதுமக்கள் மற்றும் விண்ணப்பதாரர்களுக்கான முக்கிய வாய்ப்பு:';
    }
  }
  switch (style) {
    case 'youth_friendly':
      return 'Useful opportunity for students and young applicants:';
    case 'educational':
      return 'Educational and skill-building opportunity details:';
    case 'government_info':
      return 'Official public-interest announcement summary:';
    case 'simple_language':
      return 'Clear and simple opportunity guide:';
    case 'urgent_factual':
      return 'Deadline alert — verify dates and apply before closing:';
    default:
      return 'Verified opportunity information from Aathi Connect Studio:';
  }
}

function buildHashtags(opp: Opportunity, lang: 'en' | 'ta'): string[] {
  const categoryTags: Record<Opportunity['category'], string[]> = {
    government_scheme: ['#GovernmentSchemes', '#PublicWelfareIndia', '#CitizenAwareness'],
    internship_apprenticeship: ['#InternshipIndia', '#Apprenticeship', '#YouthOpportunities'],
    job_recruitment: ['#JobUpdatesIndia', '#RecruitmentAlert', '#CareerOpportunities'],
    free_course_training: ['#FreeCourses', '#OnlineLearningIndia', '#FreeTraining'],
    skill_development: ['#SkillDevelopment', '#EmployabilitySkills', '#SkillIndia'],
    scholarship_education: ['#ScholarshipIndia', '#StudentSupport', '#EducationOpportunity'],
    youth_programme_event: ['#YouthProgrammes', '#YouthEmpowerment', '#CommunityEvents'],
    career_guidance: ['#CareerGuidance', '#CareerPlanning', '#JobReadiness'],
    public_awareness: ['#PublicAwareness', '#SocialService', '#CommunityInfo'],
  };

  const base = [...(categoryTags[opp.category] ?? ['#IndiaOpportunities'])];
  const state = INDIAN_STATES.find((s) => s.code === opp.selectedStateCode);
  if (state && state.code !== 'ALL') {
    const cleanState = state.nameEn.replace(/[^a-zA-Z0-9]/g, '');
    base.push(`#${cleanState}`);
    if (opp.category === 'job_recruitment') base.push(`#${cleanState}Jobs`);
  } else {
    base.push('#IndiaOpportunities');
  }

  if (lang === 'ta') {
    base.push('#TamilNadu', '#தமிழ்அறிவிப்பு', '#AathiConnect');
  } else {
    base.push('#AathiConnect');
  }

  return Array.from(new Set(base)).slice(0, 8);
}

function buildKeywords(opp: Opportunity, lang: 'en' | 'ta'): string[] {
  const state = INDIAN_STATES.find((s) => s.code === opp.selectedStateCode);
  const items = [
    opp.title.trim(),
    opp.organisationName.trim(),
    CATEGORY_LABELS[opp.category][lang],
    state ? (lang === 'ta' ? state.nameTa : state.nameEn) : 'India',
    opp.qualification.trim(),
    opp.fees.trim().toLowerCase().includes('free') ? (lang === 'ta' ? 'இலவசம்' : 'Free opportunity') : '',
  ].filter(Boolean);
  return Array.from(new Set(items)).slice(0, 8);
}

function formatContactBlock(opp: Opportunity, lang: 'en' | 'ta'): string {
  const parts: string[] = [];
  if (opp.contactPerson.trim()) {
    parts.push(`${lang === 'ta' ? 'தொடர்பு நபர்' : 'Contact Person'}: ${opp.contactPerson.trim()}`);
  }
  if (opp.contactMobile.trim()) {
    parts.push(`${lang === 'ta' ? 'தொலைபேசி' : 'Phone'}: ${opp.contactMobile.trim()}`);
  }
  if (opp.contactEmail.trim()) {
    parts.push(`${lang === 'ta' ? 'மின்னஞ்சல்' : 'Email'}: ${opp.contactEmail.trim()}`);
  }
  return parts.join(' | ');
}

function sanitizeField(value: string, fallback: string): string {
  return value.trim() || fallback;
}

export function generateDeterministicContent(
  opp: Opportunity,
  targetLang: 'en' | 'ta',
): ContentVersion {
  const now = new Date().toISOString();
  const detectedLang = detectSourceLanguage(opp);
  const locationLabel = buildLocationLabel(opp, targetLang);
  const categoryLabel = CATEGORY_LABELS[opp.category][targetLang];
  const intro = styleIntro(opp.writingStyle, targetLang);
  const hashtags = buildHashtags(opp, targetLang);
  const seoKeywords = buildKeywords(opp, targetLang);

  const notSpecified = targetLang === 'ta' ? 'அதிகாரப்பூர்வ அறிவிப்பில் சரிபார்க்கவும்' : 'Verify on official notification';
  const title = opp.title.trim() || (targetLang === 'ta' ? 'தலைப்பு சேர்க்கப்படவில்லை' : 'Untitled Opportunity');
  const org = opp.organisationName.trim() || notSpecified;
  const deadline = opp.applicationDeadline.trim() || opp.importantDates.trim() || notSpecified;
  const eligibility = opp.eligibility.trim() || opp.qualification.trim() || notSpecified;
  const ageLimit = opp.ageLimit.trim();
  const fees = opp.fees.trim() || notSpecified;
  const benefits = opp.benefits.trim();
  const requiredDocs = opp.requiredDocuments.trim();
  const applyLink = opp.applicationUrl.trim() || opp.sourceUrl.trim() || notSpecified;
  const sourceLink = opp.sourceUrl.trim();
  const contactLine = formatContactBlock(opp, targetLang);

  const crossLangMismatch = detectedLang !== targetLang;
  const missingNotice =
    opp.missingFields.length > 0
      ? targetLang === 'ta'
        ? `கவனிக்கவும்: சில தகவல்கள் இல்லை (${opp.missingFields.join(', ')}). வெளியிடும் முன் சரிபார்க்கவும்.`
        : `Missing fields detected (${opp.missingFields.join(', ')}). Verify facts before approval.`
      : null;

  const translationNote = crossLangMismatch
    ? targetLang === 'ta'
      ? 'மூலத் தகவல் ஆங்கிலத்தில் உள்ளது — டெம்ப்ளேட் தமிழ் கட்டமைப்பை உருவாக்கியுள்ளது; உள்ளடக்க விவரங்களை மனிதர் சரிபார்த்து தமிழில் திருத்தவும்.'
      : 'Source text is in Tamil — template built English framing; please review and translate body details accurately before approval.'
    : null;

  const qualityWarning = [translationNote, missingNotice].filter(Boolean).join(' ') || null;

  const summaryLines =
    targetLang === 'ta'
      ? [
          `நிறுவனம்: ${org}`,
          `வகை: ${categoryLabel}`,
          `இடம்: ${locationLabel}`,
          `தகுதி: ${eligibility}${ageLimit ? ` | வயது வரம்பு: ${ageLimit}` : ''}`,
          `கட்டணம்: ${fees}`,
          `கடைசி தேதி / முக்கிய தேதிகள்: ${deadline}`,
          benefits ? `பயன்கள்: ${benefits}` : '',
          requiredDocs ? `தேவையான ஆவணங்கள்: ${requiredDocs}` : '',
          contactLine,
          `விண்ணப்ப / அதிகாரப்பூர்வ இணைப்பு: ${applyLink}`,
        ].filter(Boolean)
      : [
          `Organisation: ${org}`,
          `Category: ${categoryLabel}`,
          `Location: ${locationLabel}`,
          `Eligibility: ${eligibility}${ageLimit ? ` | Age Limit: ${ageLimit}` : ''}`,
          `Fees: ${fees}`,
          `Deadline / Important Dates: ${deadline}`,
          benefits ? `Benefits: ${benefits}` : '',
          requiredDocs ? `Required Documents: ${requiredDocs}` : '',
          contactLine,
          `Apply / Official Link: ${applyLink}`,
        ].filter(Boolean);

  const datesEligibilitySummary = summaryLines.join('\n');

  const cta =
    targetLang === 'ta'
      ? applyLink !== notSpecified
        ? `விண்ணப்பிக்க மற்றும் முழு விவரங்களுக்கு அதிகாரப்பூர்வ இணையதளத்தை பார்க்கவும்: ${applyLink}`
        : `அதிகாரப்பூர்வ அறிவிப்பில் முழு விவரங்களையும் சரிபார்த்து விண்ணப்பிக்கவும்.`
      : applyLink !== notSpecified
        ? `Read the official notification carefully and apply here: ${applyLink}`
        : `Check the official notification for verified application instructions.`;

  const shortHeadline =
    targetLang === 'ta'
      ? `${title} — ${org} (${locationLabel})`
      : `${title} — ${org} (${locationLabel})`;

  const detailedPost = [
    intro,
    '',
    `${title}`,
    opp.description.trim() || notSpecified,
    '',
    datesEligibilitySummary,
    '',
    cta,
    sourceLink && sourceLink !== applyLink
      ? `${targetLang === 'ta' ? 'ஆதார இணைப்பு' : 'Source URL'}: ${sourceLink}`
      : '',
  ]
    .filter((l) => l !== undefined)
    .join('\n')
    .trim();

  const instagramCaption = [
    `${shortHeadline}`,
    '',
    intro,
    opp.description.trim().slice(0, 420),
    '',
    `📍 ${targetLang === 'ta' ? 'இடம்' : 'Location'}: ${locationLabel}`,
    `🎓 ${targetLang === 'ta' ? 'தகுதி' : 'Eligibility'}: ${eligibility}`,
    `📅 ${targetLang === 'ta' ? 'கடைசி தேதி' : 'Deadline'}: ${deadline}`,
    `💳 ${targetLang === 'ta' ? 'கட்டணம்' : 'Fees'}: ${fees}`,
    '',
    cta,
    '',
    hashtags.join(' '),
  ].join('\n');

  const facebookDescription = [
    `${shortHeadline}`,
    '',
    intro,
    '',
    opp.description.trim() || notSpecified,
    '',
    datesEligibilitySummary,
    '',
    cta,
    '',
    hashtags.join(' '),
  ].join('\n');

  const youtubeTitle = `${title} | ${org} | ${locationLabel}`.slice(0, 98);
  const youtubeDescription = [
    `${title} — ${org}`,
    '',
    opp.description.trim() || notSpecified,
    '',
    `--- ${targetLang === 'ta' ? 'முக்கிய விவரங்கள்' : 'KEY DETAILS'} ---`,
    datesEligibilitySummary,
    '',
    cta,
    sourceLink ? `${targetLang === 'ta' ? 'அதிகாரப்பூர்வ ஆதாரம்' : 'Official Source'}: ${sourceLink}` : '',
    '',
    targetLang === 'ta'
      ? 'பொறுப்புத் துறப்பு: இந்த தகவல் பொதுமக்கள் நலனுக்காக பகிரப்படுகிறது. விண்ணப்பிக்கும் முன் அதிகாரப்பூர்வ அறிவிப்பை சரிபார்க்கவும்.'
      : 'Disclaimer: Shared for public awareness. Always verify final dates and terms on the official notification before applying.',
    '',
    hashtags.join(' '),
  ]
    .filter(Boolean)
    .join('\n');

  const whatsappMessage = [
    `*${title}*`,
    `🏛 ${org}`,
    `📍 ${locationLabel}`,
    `✅ ${targetLang === 'ta' ? 'தகுதி' : 'Eligibility'}: ${eligibility}`,
    `📅 ${targetLang === 'ta' ? 'கடைசி தேதி' : 'Last Date'}: ${deadline}`,
    `💰 ${targetLang === 'ta' ? 'கட்டணம்' : 'Fees'}: ${fees}`,
    '',
    sanitizeField(opp.description, notSpecified).slice(0, 260),
    '',
    `🔗 ${applyLink}`,
    contactLine ? `📞 ${contactLine}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const telegramMessage = [
    `${title} (${org})`,
    `${targetLang === 'ta' ? 'இடம்' : 'Location'}: ${locationLabel} | ${targetLang === 'ta' ? 'கடைசி தேதி' : 'Deadline'}: ${deadline}`,
    `${targetLang === 'ta' ? 'தகுதி' : 'Eligibility'}: ${eligibility}`,
    `${targetLang === 'ta' ? 'இணைப்பு' : 'Link'}: ${applyLink}`,
    hashtags.slice(0, 5).join(' '),
  ].join('\n');

  const shortPosterText = [
    org,
    `${targetLang === 'ta' ? 'தகுதி' : 'Eligibility'}: ${eligibility}`,
    `${targetLang === 'ta' ? 'கட்டணம்' : 'Fees'}: ${fees}`,
    `${targetLang === 'ta' ? 'கடைசி தேதி' : 'Deadline'}: ${deadline}`,
  ].join(' • ');

  const websiteBlogArticle = [
    `# ${title}`,
    '',
    `**${targetLang === 'ta' ? 'நிறுவனம்' : 'Organisation'}:** ${org}  `,
    `**${targetLang === 'ta' ? 'வகை' : 'Category'}:** ${categoryLabel}  `,
    `**${targetLang === 'ta' ? 'பகுதி' : 'Location'}:** ${locationLabel}`,
    '',
    `## ${targetLang === 'ta' ? 'விவரங்கள்' : 'Overview'}`,
    opp.description.trim() || notSpecified,
    '',
    `## ${targetLang === 'ta' ? 'தகுதி மற்றும் முக்கிய தேதிகள்' : 'Eligibility & Important Dates'}`,
    datesEligibilitySummary,
    '',
    `## ${targetLang === 'ta' ? 'எப்படி விண்ணப்பிப்பது?' : 'How to Apply'}`,
    cta,
    opp.additionalNotes.trim()
      ? `\n## ${targetLang === 'ta' ? 'கூடுதல் குறிப்புகள்' : 'Additional Notes'}\n${opp.additionalNotes.trim()}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    id: crypto.randomUUID(),
    opportunityId: opp.id,
    languageCode: targetLang,
    locationLabel,
    generationMode: 'template',
    writingStyle: opp.writingStyle,
    shortHeadline,
    detailedPost,
    instagramCaption,
    facebookDescription,
    youtubeTitle,
    youtubeDescription,
    whatsappMessage,
    telegramMessage,
    datesEligibilitySummary,
    callToAction: cta,
    hashtags,
    seoKeywords,
    shortPosterText,
    websiteBlogArticle,
    translationConfidence: crossLangMismatch || opp.missingFields.length > 0 ? 'needs_review' : 'verified',
    qualityWarning,
    status: crossLangMismatch ? 'translation_pending' : 'ai_generated',
    manuallyReviewed: false,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Attempts modular Edge Function AI generation when Supabase is active & online.
 * Falls back transparently to the 100% free local deterministic template engine if unavailable.
 */
export async function generateContentWithFallback(
  opp: Opportunity,
  targetLang: 'en' | 'ta',
  useEdgeAi: boolean,
): Promise<{ version: ContentVersion; providerUsed: 'edge_ai' | 'local_template'; note?: string }> {
  if (useEdgeAi && supabase && navigator.onLine) {
    try {
      const { data, error } = await supabase.functions.invoke('generate-content', {
        body: {
          opportunity: opp,
          targetLanguage: targetLang,
          writingStyle: opp.writingStyle,
        },
      });

      if (!error && data?.data) {
        const ai = data.data as Record<string, unknown>;
        const base = generateDeterministicContent(opp, targetLang);
        const aiVersion: ContentVersion = {
          ...base,
          generationMode: 'ai',
          shortHeadline: String(ai.short_headline ?? base.shortHeadline),
          detailedPost: String(ai.detailed_post ?? base.detailedPost),
          instagramCaption: String(ai.instagram_caption ?? base.instagramCaption),
          facebookDescription: String(ai.facebook_description ?? base.facebookDescription),
          youtubeTitle: String(ai.youtube_title ?? base.youtubeTitle),
          youtubeDescription: String(ai.youtube_description ?? base.youtubeDescription),
          whatsappMessage: String(ai.whatsapp_message ?? base.whatsappMessage),
          telegramMessage: String(ai.telegram_message ?? base.telegramMessage),
          datesEligibilitySummary: String(ai.dates_eligibility_summary ?? base.datesEligibilitySummary),
          callToAction: String(ai.call_to_action ?? base.callToAction),
          hashtags: Array.isArray(ai.hashtags) ? ai.hashtags.map(String) : base.hashtags,
          seoKeywords: Array.isArray(ai.seo_keywords) ? ai.seo_keywords.map(String) : base.seoKeywords,
          shortPosterText: String(ai.short_poster_text ?? base.shortPosterText),
          websiteBlogArticle: String(ai.website_blog_article ?? base.websiteBlogArticle),
          qualityWarning: ai.quality_warning ? String(ai.quality_warning) : base.qualityWarning,
          translationConfidence: 'needs_review',
          status: 'ai_generated',
        };
        return { version: aiVersion, providerUsed: 'edge_ai' };
      }
    } catch {
      // Fall through cleanly to local template generator
    }
  }

  return {
    version: generateDeterministicContent(opp, targetLang),
    providerUsed: 'local_template',
    note: useEdgeAi
      ? 'Edge AI provider unavailable or not configured; generated using 100% free built-in factual templates.'
      : undefined,
  };
}
