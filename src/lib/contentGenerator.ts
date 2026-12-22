import { detectLanguageFromText, getLanguageMeta } from '../data/indianLanguages';
import { INDIAN_STATES } from '../data/indianStates';
import { AATHI_PROFILES, CATEGORY_LABELS } from '../data/uiStrings';
import { generateSmartHashtags } from './hashtagEngine';
import { supabase } from './supabase';
import type { ContentVersion, LanguageCode, Opportunity, WritingStyle } from '../types/studio';

const TELEGRAM_INVITE_LINES: Record<
  'en' | 'ta' | 'ml' | 'te' | 'kn' | 'hi',
  { ig: string; fb: string }
> = {
  en: {
    ig: `📢 Join our Telegram Channel for instant verified updates: ${AATHI_PROFILES.telegramUrl} (tap link in ${AATHI_PROFILES.instagramHandle} bio)`,
    fb: `📢 Join our Telegram Channel for instant verified opportunities: ${AATHI_PROFILES.telegramUrl}`,
  },
  ta: {
    ig: `📢 உடனடி சரிபார்க்கப்பட்ட அறிவிப்புகளுக்கு எங்கள் Telegram சேனலில் இணையுங்கள்: ${AATHI_PROFILES.telegramUrl} (லிங்க் ${AATHI_PROFILES.instagramHandle} பயோவிலும் உள்ளது)`,
    fb: `📢 உடனடி சரிபார்க்கப்பட்ட வாய்ப்பு தகவல்களுக்கு எங்கள் Telegram சேனலில் இணையுங்கள்: ${AATHI_PROFILES.telegramUrl}`,
  },
  ml: {
    ig: `📢 വേഗത്തിലുള്ള ഔദ്യോഗിക അറിയിപ്പുകൾക്കായി ഞങ്ങളുടെ Telegram ചാനലിൽ ചേരൂ: ${AATHI_PROFILES.telegramUrl} (${AATHI_PROFILES.instagramHandle} ബയോയിലും ലിങ്ക് ഉണ്ട്)`,
    fb: `📢 വേഗത്തിലുള്ള ഔദ്യോഗിക അവസര അറിയിപ്പുകൾക്കായി ഞങ്ങളുടെ Telegram ചാനലിൽ ചേരൂ: ${AATHI_PROFILES.telegramUrl}`,
  },
  te: {
    ig: `📢 తక్షణ ధృవీకరించబడిన అప్‌డేట్‌ల కోసం మా Telegram ఛానెల్‌లో చేరండి: ${AATHI_PROFILES.telegramUrl} (${AATHI_PROFILES.instagramHandle} బయోలో కూడా లింక్ ఉంది)`,
    fb: `📢 తక్షణ ధృవీకరించబడిన అవకాశాల అప్‌డేట్‌ల కోసం మా Telegram ఛానెల్‌లో చేరండి: ${AATHI_PROFILES.telegramUrl}`,
  },
  kn: {
    ig: `📢 ತ್ವರಿತ ಅಧಿಕೃತ ಮಾಹಿತಿಗಾಗಿ ನಮ್ಮ Telegram ಚಾನೆಲ್‌ಗೆ ಸೇರಿ: ${AATHI_PROFILES.telegramUrl} (${AATHI_PROFILES.instagramHandle} ಬಯೋದಲ್ಲಿಯೂ ಲಿಂಕ್ ಲಭ್ಯವಿದೆ)`,
    fb: `📢 ತ್ವರಿತ ಅಧಿಕೃತ ಅವಕಾಶಗಳ ಮಾಹಿತಿಗಾಗಿ ನಮ್ಮ Telegram ಚಾನೆಲ್‌ಗೆ ಸೇರಿ: ${AATHI_PROFILES.telegramUrl}`,
  },
  hi: {
    ig: `📢 तुरंत सत्यापित अपडेट पाने के लिए हमारे Telegram चैनल से जुड़ें: ${AATHI_PROFILES.telegramUrl} (${AATHI_PROFILES.instagramHandle} बायो में भी लिंक है)`,
    fb: `📢 तुरंत सत्यापित अवसरों के अपडेट के लिए हमारे Telegram चैनल से जुड़ें: ${AATHI_PROFILES.telegramUrl}`,
  },
};

function appendTelegramInvite(
  text: string,
  lang: LanguageCode,
  channel: 'ig' | 'fb' | 'general',
): string {
  const trimmed = text.trim();
  if (!trimmed || trimmed.includes('t.me/aathisidea')) return text;
  const localized =
    TELEGRAM_INVITE_LINES[
      lang in TELEGRAM_INVITE_LINES ? (lang as keyof typeof TELEGRAM_INVITE_LINES) : 'en'
    ];
  const inviteLine = channel === 'ig' ? localized.ig : localized.fb;

  const lines = trimmed.split('\n');
  const lastLine = lines[lines.length - 1]?.trim() ?? '';
  if (lastLine.startsWith('#') && lines.length > 1) {
    const body = lines.slice(0, -1).join('\n').trimEnd();
    return `${body}\n\n${inviteLine}\n\n${lastLine}`;
  }
  return `${trimmed}\n\n${inviteLine}`;
}

export function cleanMarkdownInline(value: string): string {
  return value
    .replace(/^\*+|\*+$/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectSourceLanguage(opp: Opportunity): LanguageCode {
  const sample = `${opp.title} ${opp.description} ${opp.eligibility} ${opp.benefits}`;
  return detectLanguageFromText(sample);
}

export function buildLocationLabel(opp: Opportunity, lang: LanguageCode): string {
  const codes = opp.selectedStateCodes?.length
    ? opp.selectedStateCodes
    : [opp.selectedStateCode || 'ALL'];

  const stateNames = codes
    .map((c) => {
      const s = INDIAN_STATES.find((st) => st.code === c);
      return lang === 'ta' ? s?.nameTa ?? s?.nameEn : s?.nameEn;
    })
    .filter(Boolean);

  const districts = opp.selectedDistricts?.length
    ? opp.selectedDistricts.join(', ')
    : opp.locationDetails.trim();

  if (districts && stateNames.length > 0 && !codes.includes('ALL')) {
    return `${districts} (${stateNames.join(', ')})`;
  }
  if (districts) {
    return districts;
  }
  if (stateNames.length > 0) {
    return stateNames.join(', ');
  }
  return lang === 'ta' ? 'இந்தியா' : 'India';
}

function styleIntro(style: WritingStyle, lang: LanguageCode): string {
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

function smartWordTrim(text: string, maxChars: number): string {
  const clean = text.replace(/\n{3,}/g, '\n\n').trim();
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars);
  const lastBreak = Math.max(slice.lastIndexOf('\n'), slice.lastIndexOf('. '), slice.lastIndexOf(' '));
  const cut = lastBreak > maxChars * 0.45 ? slice.slice(0, lastBreak) : slice;
  return `${cut.replace(/[.,;:\-\s]+$/, '').trim()}…`;
}

function buildInstagramSummary(description: string, maxChars = 220): string {
  const lines = description
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const highlightLines = lines.filter(
    (l) =>
      !/^(?:unit\s+specifications?|shed\s+size|frame\s+size|tank\s+size|dimensions?|measurements?)\b/i.test(l) &&
      !/\b\d+\s*(?:x|×)\s*\d+.*\b(?:ft|feet|cm|mm|inch|sqft|sq\.?\s*ft)\b/i.test(l) &&
      !/^\d+\s+tanks?\b/i.test(l),
  );
  const candidate = (highlightLines.length > 0 ? highlightLines : lines).join(' ');
  return smartWordTrim(candidate, maxChars);
}

function buildKeywords(opp: Opportunity, lang: LanguageCode): string[] {
  const locationLabel = buildLocationLabel(opp, lang);
  const categoryLabel = CATEGORY_LABELS[opp.category][lang === 'ta' ? 'ta' : 'en'];
  const title = cleanMarkdownInline(opp.title);
  const org = cleanMarkdownInline(opp.organisationName);
  const shortTitle = title.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const yearMatch = opp.applicationDeadline.match(/202\d/)?.[0] ?? String(new Date().getFullYear());

  const items = [
    title,
    shortTitle && locationLabel ? `${shortTitle} ${locationLabel}` : '',
    shortTitle ? `${shortTitle} ${lang === 'ta' ? 'விண்ணப்பம்' : 'apply online'}` : '',
    shortTitle && yearMatch ? `${shortTitle} ${yearMatch}` : '',
    shortTitle ? `${shortTitle} ${lang === 'ta' ? 'தகுதி' : 'eligibility benefits'}` : '',
    org && categoryLabel ? `${org} ${categoryLabel}` : org,
    categoryLabel && locationLabel ? `${categoryLabel} ${locationLabel}` : categoryLabel,
    cleanMarkdownInline(opp.qualification),
    opp.fees.trim().toLowerCase().includes('free')
      ? lang === 'ta'
        ? 'இலவசம்'
        : 'Free opportunity'
      : '',
    ...(opp.manualTrendingKeywords ?? []).map((k) => cleanMarkdownInline(k)),
  ].filter(Boolean);
  return Array.from(new Set(items)).slice(0, 10);
}

function formatContactBlock(opp: Opportunity, lang: LanguageCode): string {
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

export function generateDeterministicContent(
  opp: Opportunity,
  targetLang: LanguageCode,
): ContentVersion {
  const now = new Date().toISOString();
  const detectedLang = detectSourceLanguage(opp);
  const langMeta = getLanguageMeta(targetLang);
  const uiOrTa = targetLang === 'ta' ? 'ta' : 'en';
  const locationLabel = buildLocationLabel(opp, targetLang);
  const categoryLabel = CATEGORY_LABELS[opp.category][uiOrTa];
  const intro = styleIntro(opp.writingStyle, targetLang);
  const hashtags = generateSmartHashtags(
    opp,
    targetLang,
    opp.manualTrendingKeywords ?? [],
    'instagram',
  ).map((h) => h.tag);
  const seoKeywords = buildKeywords(opp, targetLang);

  const cleanRealValue = (val: string): string => {
    const t = val.trim();
    if (!t) return '';
    if (
      /^(?:not\s+mentioned|not\s+specified|not\s+available|n\/?a|none|nil|unknown|null|verify\s+on\s+official\s+notification|அதிகாரப்பூர்வ\s+அறிவிப்பில்\s+சரிபார்க்கவும்)$/i.test(
        t,
      )
    ) {
      return '';
    }
    return t;
  };

  const title =
    cleanMarkdownInline(opp.title) ||
    (uiOrTa === 'ta' ? 'தலைப்பு சேர்க்கப்படவில்லை' : 'Untitled Opportunity');
  const org = cleanMarkdownInline(cleanRealValue(opp.organisationName));
  const deadline = cleanRealValue(opp.applicationDeadline) || cleanRealValue(opp.importantDates);
  const eligibility = cleanRealValue(opp.eligibility) || cleanRealValue(opp.qualification);
  const ageLimit = cleanRealValue(opp.ageLimit);
  const fees = cleanRealValue(opp.fees);
  const benefits = cleanRealValue(opp.benefits);
  const requiredDocs = cleanRealValue(opp.requiredDocuments);
  const applyLink = cleanRealValue(opp.applicationUrl) || cleanRealValue(opp.sourceUrl);
  const sourceLink = cleanRealValue(opp.sourceUrl);
  const contactLine = formatContactBlock(opp, targetLang);

  const isPhase2UnverifiedLang = targetLang !== 'en' && targetLang !== 'ta';
  const crossLangMismatch = detectedLang !== targetLang;

  const missingNotice =
    opp.missingFields.length > 0
      ? uiOrTa === 'ta'
        ? `கவனிக்கவும்: சில தகவல்கள் இல்லை (${opp.missingFields.join(', ')}). வெளியிடும் முன் சரிபார்க்கவும்.`
        : `Missing fields detected (${opp.missingFields.join(', ')}). Verify facts before approval.`
      : null;

  const translationNote = isPhase2UnverifiedLang
    ? `Template generated in English framing for ${langMeta.nameEn} (${langMeta.nameNative}). Use "Translate with Gemini AI" in Translation Centre or manually translate before approval.`
    : crossLangMismatch
      ? uiOrTa === 'ta'
        ? 'மூலத் தகவல் வேறு மொழியில் உள்ளது — தமிழ் கட்டமைப்பு உருவாக்கப்பட்டுள்ளது; முழு விவரங்களையும் சரிபார்த்து திருத்தவும்.'
        : 'Source language differs from target language — please review or translate with Gemini AI before approval.'
      : null;

  const qualityWarning = [translationNote, missingNotice].filter(Boolean).join(' ') || null;

  const summaryLines =
    uiOrTa === 'ta'
      ? [
          org ? `நிறுவனம்: ${org}` : '',
          `வகை: ${categoryLabel}`,
          `இடம்: ${locationLabel}`,
          eligibility || ageLimit
            ? `தகுதி: ${[eligibility, ageLimit ? `வயது வரம்பு: ${ageLimit}` : ''].filter(Boolean).join(' | ')}`
            : '',
          fees ? `கட்டணம்: ${fees}` : '',
          deadline ? `கடைசி தேதி / முக்கிய தேதிகள்: ${deadline}` : '',
          benefits ? `பயன்கள்: ${benefits}` : '',
          requiredDocs ? `தேவையான ஆவணங்கள்: ${requiredDocs}` : '',
          contactLine,
          applyLink ? `விண்ணப்ப / அதிகாரப்பூர்வ இணைப்பு: ${applyLink}` : '',
        ].filter(Boolean)
      : [
          org ? `Organisation: ${org}` : '',
          `Category: ${categoryLabel}`,
          `Location: ${locationLabel}`,
          eligibility || ageLimit
            ? `Eligibility: ${[eligibility, ageLimit ? `Age Limit: ${ageLimit}` : ''].filter(Boolean).join(' | ')}`
            : '',
          fees ? `Fees: ${fees}` : '',
          deadline ? `Deadline / Important Dates: ${deadline}` : '',
          benefits ? `Benefits: ${benefits}` : '',
          requiredDocs ? `Required Documents: ${requiredDocs}` : '',
          contactLine,
          applyLink ? `Apply / Official Link: ${applyLink}` : '',
        ].filter(Boolean);

  const datesEligibilitySummary = summaryLines.join('\n');

  const cta = applyLink
    ? uiOrTa === 'ta'
      ? `விண்ணப்பிக்க மற்றும் முழு விவரங்களுக்கு அதிகாரப்பூர்வ இணையதளத்தை பார்க்கவும்: ${applyLink}`
      : `Read the official details carefully and apply here: ${applyLink}`
    : '';

  const shortHeadline = org ? `${title} — ${org} (${locationLabel})` : `${title} (${locationLabel})`;
  const fullDesc = opp.description.trim();
  const igSummary = fullDesc ? buildInstagramSummary(fullDesc, 220) : '';

  const detailedPost = appendTelegramInvite(
    [
      intro,
      '',
      `${title} (${locationLabel})`,
      fullDesc,
      '',
      datesEligibilitySummary,
      cta ? `\n${cta}` : '',
      sourceLink && sourceLink !== applyLink
        ? `${uiOrTa === 'ta' ? 'ஆதார இணைப்பு' : 'Source URL'}: ${sourceLink}`
        : '',
    ]
      .filter(Boolean)
      .join('\n')
      .trim(),
    targetLang,
    'general',
  );

  const instagramCaption = appendTelegramInvite(
    [
      `${title} — ${locationLabel}`,
      '',
      intro,
      igSummary,
      '',
      `📍 ${uiOrTa === 'ta' ? 'இடம்' : 'Location'}: ${locationLabel}`,
      benefits ? `🎁 ${uiOrTa === 'ta' ? 'பயன் / மானியம்' : 'Benefit'}: ${smartWordTrim(benefits, 110)}` : '',
      eligibility ? `🎓 ${uiOrTa === 'ta' ? 'தகுதி' : 'Eligibility'}: ${smartWordTrim(eligibility, 120)}` : '',
      deadline ? `📅 ${uiOrTa === 'ta' ? 'கடைசி தேதி' : 'Deadline'}: ${deadline}` : '',
      fees ? `💳 ${uiOrTa === 'ta' ? 'கட்டணம்' : 'Fees'}: ${fees}` : '',
      cta ? `\n${cta}` : '',
      '',
      hashtags.join(' '),
    ]
      .filter(Boolean)
      .join('\n'),
    targetLang,
    'ig',
  );

  const facebookDescription = appendTelegramInvite(
    [
      org ? `${title} | ${org} (${locationLabel})` : `${title} (${locationLabel})`,
      '',
      intro,
      fullDesc
        ? `\n📋 ${uiOrTa === 'ta' ? 'முழு விவரங்கள் & அளவுகள்' : 'Full Details & Specifications'}:\n${fullDesc}`
        : '',
      '',
      datesEligibilitySummary,
      cta ? `\n${cta}` : '',
      '',
      `🔎 ${uiOrTa === 'ta' ? 'தேடல் தலைப்புகள் (SEO)' : 'Topics'}: ${seoKeywords.slice(0, 5).join(' • ')}`,
      hashtags.slice(0, 6).join(' '),
    ]
      .filter(Boolean)
      .join('\n'),
    targetLang,
    'fb',
  );

  const youtubeTitle = smartWordTrim(
    [title, locationLabel, org].filter(Boolean).join(' | '),
    98,
  );
  const youtubeDescription = appendTelegramInvite(
    [
      org ? `${title} — ${org} (${locationLabel})` : `${title} (${locationLabel})`,
      fullDesc ? `\n${fullDesc}` : '',
      '',
      `--- ${uiOrTa === 'ta' ? 'முக்கிய விவரங்கள்' : 'KEY DETAILS'} ---`,
      datesEligibilitySummary,
      cta ? `\n${cta}` : '',
      sourceLink ? `${uiOrTa === 'ta' ? 'அதிகாரப்பூர்வ ஆதாரம்' : 'Official Source'}: ${sourceLink}` : '',
      '',
      `SEO Keywords: ${seoKeywords.join(', ')}`,
      '',
      uiOrTa === 'ta'
        ? 'பொறுப்புத் துறப்பு: இந்த தகவல் பொதுமக்கள் நலனுக்காக பகிரப்படுகிறது.'
        : 'Disclaimer: Shared for public awareness and educational guidance.',
      '',
      hashtags.slice(0, 6).join(' '),
    ]
      .filter(Boolean)
      .join('\n'),
    targetLang,
    'general',
  );

  const whatsappMessage = appendTelegramInvite(
    [
      `*${title}*`,
      org ? `🏛 ${org}` : '',
      `📍 ${locationLabel}`,
      eligibility ? `✅ ${uiOrTa === 'ta' ? 'தகுதி' : 'Eligibility'}: ${smartWordTrim(eligibility, 120)}` : '',
      deadline ? `📅 ${uiOrTa === 'ta' ? 'கடைசி தேதி' : 'Last Date'}: ${deadline}` : '',
      fees ? `💰 ${uiOrTa === 'ta' ? 'கட்டணம்' : 'Fees'}: ${fees}` : '',
      fullDesc ? `\n${smartWordTrim(fullDesc, 260)}` : '',
      applyLink ? `\n🔗 ${applyLink}` : '',
      contactLine ? `📞 ${contactLine}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    targetLang,
    'general',
  );

  const telegramMessage = [
    org ? `${title} (${org})` : title,
    [
      `${uiOrTa === 'ta' ? 'இடம்' : 'Location'}: ${locationLabel}`,
      deadline ? `${uiOrTa === 'ta' ? 'கடைசி தேதி' : 'Deadline'}: ${deadline}` : '',
    ]
      .filter(Boolean)
      .join(' | '),
    eligibility ? `${uiOrTa === 'ta' ? 'தகுதி' : 'Eligibility'}: ${eligibility}` : '',
    applyLink ? `${uiOrTa === 'ta' ? 'இணைப்பு' : 'Link'}: ${applyLink}` : '',
    hashtags.slice(0, 5).join(' '),
  ]
    .filter(Boolean)
    .join('\n');

  const shortPosterText = [
    org,
    benefits ? `${uiOrTa === 'ta' ? 'பயன்' : 'Benefit'}: ${benefits}` : '',
    eligibility ? `${uiOrTa === 'ta' ? 'தகுதி' : 'Eligibility'}: ${eligibility}` : '',
    fees ? `${uiOrTa === 'ta' ? 'கட்டணம்' : 'Fees'}: ${fees}` : '',
    deadline ? `${uiOrTa === 'ta' ? 'கடைசி தேதி' : 'Deadline'}: ${deadline}` : '',
  ]
    .filter(Boolean)
    .join(' • ');

  const websiteBlogArticle = [
    `# ${title} — ${locationLabel}`,
    '',
    org ? `**${uiOrTa === 'ta' ? 'நிறுவனம்' : 'Organisation'}:** ${org}  ` : '',
    `**${uiOrTa === 'ta' ? 'வகை' : 'Category'}:** ${categoryLabel}  `,
    `**${uiOrTa === 'ta' ? 'பகுதி' : 'Location'}:** ${locationLabel}`,
    fullDesc
      ? `\n## ${uiOrTa === 'ta' ? 'முழு விவரங்கள் மற்றும் அளவுகள்' : 'Overview & Full Specifications'}\n${fullDesc}`
      : '',
    '',
    `## ${uiOrTa === 'ta' ? 'தகுதி மற்றும் முக்கிய தேதிகள்' : 'Eligibility & Important Dates'}`,
    datesEligibilitySummary,
    cta ? `\n## ${uiOrTa === 'ta' ? 'எப்படி விண்ணப்பிப்பது?' : 'How to Apply'}\n${cta}` : '',
    opp.additionalNotes.trim()
      ? `\n## ${uiOrTa === 'ta' ? 'கூடுதல் குறிப்புகள்' : 'Additional Notes'}\n${opp.additionalNotes.trim()}`
      : '',
    `\n## ${uiOrTa === 'ta' ? 'தேடல் குறிச்சொற்கள் (SEO)' : 'Related Search Keywords (SEO)'}\n${seoKeywords.join(', ')}`,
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
    translationConfidence: isPhase2UnverifiedLang
      ? 'incomplete'
      : crossLangMismatch || opp.missingFields.length > 0
        ? 'needs_review'
        : 'verified',
    qualityWarning,
    status: isPhase2UnverifiedLang || crossLangMismatch ? 'translation_pending' : 'ai_generated',
    manuallyReviewed: false,
    createdAt: now,
    updatedAt: now,
  };
}

function mapAiPayloadToVersion(
  base: ContentVersion,
  ai: Record<string, unknown>,
  targetLang: LanguageCode,
): ContentVersion {
  const rawConf = String(ai.translation_confidence ?? 'needs_review');
  const confidence: ContentVersion['translationConfidence'] =
    rawConf === 'uncertain'
      ? 'uncertain'
      : rawConf === 'high'
        ? 'needs_review'
        : 'needs_review';

  return {
    ...base,
    languageCode: targetLang,
    generationMode: 'ai',
    shortHeadline: String(ai.short_headline ?? base.shortHeadline),
    detailedPost: appendTelegramInvite(
      String(ai.detailed_post ?? base.detailedPost),
      targetLang,
      'general',
    ),
    instagramCaption: appendTelegramInvite(
      String(ai.instagram_caption ?? base.instagramCaption),
      targetLang,
      'ig',
    ),
    facebookDescription: appendTelegramInvite(
      String(ai.facebook_description ?? base.facebookDescription),
      targetLang,
      'fb',
    ),
    youtubeTitle: smartWordTrim(String(ai.youtube_title ?? base.youtubeTitle), 98),
    youtubeDescription: appendTelegramInvite(
      String(ai.youtube_description ?? base.youtubeDescription),
      targetLang,
      'general',
    ),
    whatsappMessage: appendTelegramInvite(
      String(ai.whatsapp_message ?? base.whatsappMessage),
      targetLang,
      'general',
    ),
    telegramMessage: String(ai.telegram_message ?? base.telegramMessage),
    datesEligibilitySummary: String(ai.dates_eligibility_summary ?? base.datesEligibilitySummary),
    callToAction: String(ai.call_to_action ?? base.callToAction),
    hashtags: Array.isArray(ai.hashtags) ? ai.hashtags.map(String) : base.hashtags,
    seoKeywords: Array.from(
      new Set([
        ...(Array.isArray(ai.seo_keywords) ? ai.seo_keywords.map(String) : []),
        ...base.seoKeywords,
      ].filter(Boolean)),
    ).slice(0, 10),
    shortPosterText: String(ai.short_poster_text ?? base.shortPosterText),
    websiteBlogArticle: String(ai.website_blog_article ?? base.websiteBlogArticle),
    translationConfidence: confidence,
    qualityWarning: ai.quality_warning
      ? String(ai.quality_warning)
      : `Generated via Gemini AI for ${getLanguageMeta(targetLang).nameEn}. Verify dates, URLs, and regional wording before approval.`,
    status: 'translation_pending',
  };
}

async function extractEdgeErrorMessage(error: unknown): Promise<string> {
  if (!error || typeof error !== 'object') return 'Unknown Edge Function error';
  const errObj = error as { message?: string; context?: Response };
  if (errObj.context && typeof errObj.context.text === 'function') {
    try {
      const raw = await errObj.context.clone().text();
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as { message?: string; error?: string };
          return parsed.message || parsed.error || raw;
        } catch {
          return raw;
        }
      }
    } catch {
      // Fall through to errObj.message
    }
  }
  return errObj.message || 'Unknown Edge Function error';
}

export async function generateContentWithFallback(
  opp: Opportunity,
  targetLang: LanguageCode,
  useEdgeAi: boolean,
): Promise<{ version: ContentVersion; providerUsed: 'edge_ai' | 'local_template'; note?: string }> {
  const base = generateDeterministicContent(opp, targetLang);
  if (useEdgeAi && supabase && navigator.onLine) {
    try {
      const { data, error } = await supabase.functions.invoke('generate-content', {
        body: {
          mode: 'generate',
          opportunity: opp,
          targetLanguage: targetLang,
          writingStyle: opp.writingStyle,
          locationLabel: base.locationLabel,
        },
      });

      if (!error && data?.data) {
        return {
          version: mapAiPayloadToVersion(base, data.data as Record<string, unknown>, targetLang),
          providerUsed: 'edge_ai',
        };
      }
      if (error) {
        const detail = await extractEdgeErrorMessage(error);
        return {
          version: base,
          providerUsed: 'local_template',
          note: `Gemini Edge Function note: ${detail}. Built-in template used instead.`,
        };
      }
    } catch (err) {
      return {
        version: base,
        providerUsed: 'local_template',
        note: `Gemini Edge Function unavailable (${err instanceof Error ? err.message : 'network'}). Built-in template used instead.`,
      };
    }
  }

  return {
    version: base,
    providerUsed: 'local_template',
    note: useEdgeAi
      ? 'Edge AI unavailable or offline; generated using 100% free built-in templates.'
      : undefined,
  };
}

export async function translateContentWithGemini(
  opp: Opportunity,
  sourceVersion: ContentVersion,
  targetLang: LanguageCode,
): Promise<{ version: ContentVersion; usedAi: boolean; note: string }> {
  const base = generateDeterministicContent(opp, targetLang);
  if (!supabase || !navigator.onLine) {
    return {
      version: base,
      usedAi: false,
      note: 'Offline or Supabase not connected. Created editable template draft for manual translation.',
    };
  }

  try {
    const { data, error } = await supabase.functions.invoke('generate-content', {
      body: {
        mode: 'translate',
        opportunity: opp,
        sourceLanguage: sourceVersion.languageCode,
        sourceContent: {
          short_headline: sourceVersion.shortHeadline,
          detailed_post: sourceVersion.detailedPost,
          instagram_caption: sourceVersion.instagramCaption,
          facebook_description: sourceVersion.facebookDescription,
          youtube_title: sourceVersion.youtubeTitle,
          youtube_description: sourceVersion.youtubeDescription,
          whatsapp_message: sourceVersion.whatsappMessage,
          telegram_message: sourceVersion.telegramMessage,
          dates_eligibility_summary: sourceVersion.datesEligibilitySummary,
          call_to_action: sourceVersion.callToAction,
          short_poster_text: sourceVersion.shortPosterText,
          website_blog_article: sourceVersion.websiteBlogArticle,
        },
        targetLanguage: targetLang,
        writingStyle: opp.writingStyle,
        locationLabel: base.locationLabel,
      },
    });

    if (!error && data?.data) {
      return {
        version: mapAiPayloadToVersion(base, data.data as Record<string, unknown>, targetLang),
        usedAi: true,
        note: `Translated into ${getLanguageMeta(targetLang).nameEn} via Gemini AI. Review before approval.`,
      };
    }

    const detail = error ? await extractEdgeErrorMessage(error) : 'Check GEMINI_API_KEY & function deploy';
    return {
      version: base,
      usedAi: false,
      note: `Gemini Edge Function returned an error (${detail}). Created editable draft instead.`,
    };
  } catch (err) {
    return {
      version: base,
      usedAi: false,
      note: `Translation call failed (${err instanceof Error ? err.message : 'unknown'}). Created editable draft for manual editing.`,
    };
  }
}

export async function parseRawOpportunityWithAi(
  rawText: string,
  useAi: boolean,
): Promise<{ parsed: Partial<import('./documentExtractor').ParsedRawOpportunity> | null; usedAi: boolean; note?: string }> {
  if (!useAi || !supabase || !navigator.onLine || !rawText.trim()) {
    return { parsed: null, usedAi: false };
  }
  try {
    const { data, error } = await supabase.functions.invoke('generate-content', {
      body: {
        mode: 'parse_raw',
        rawText: rawText.slice(0, 6000),
      },
    });
    if (!error && data?.data && typeof data.data === 'object') {
      const rawObj = data.data as Record<string, unknown>;
      const cleanedObj: Record<string, unknown> = {};
      const placeholderRe = /^(?:not\s+mentioned|not\s+specified|not\s+available|n\/?a|none|nil|unknown|null|-)$/i;
      for (const [k, v] of Object.entries(rawObj)) {
        if (typeof v === 'string') {
          cleanedObj[k] = placeholderRe.test(v.trim()) ? '' : v.trim();
        } else {
          cleanedObj[k] = v;
        }
      }
      return {
        parsed: cleanedObj as Partial<import('./documentExtractor').ParsedRawOpportunity>,
        usedAi: true,
      };
    }
    const detail = error ? await extractEdgeErrorMessage(error) : 'AI parser unavailable';
    return { parsed: null, usedAi: false, note: detail };
  } catch (err) {
    return {
      parsed: null,
      usedAi: false,
      note: err instanceof Error ? err.message : 'AI parser unavailable',
    };
  }
}

export interface PodcastGenerationResult {
  title: string;
  turns: Array<{ speaker: 'Arjun' | 'Divya' | 'Host'; text: string }>;
  transcript: string;
  audioBase64: string | null;
  sampleRate: number;
  audioWarning: string | null;
  provider: string;
  usedAiScript: boolean;
}

export async function generatePodcastWithGemini(params: {
  opportunity: Opportunity;
  sourceContent?: ContentVersion;
  targetLang: LanguageCode;
  podcastFormat?: 'two_host' | 'solo';
  voiceA?: string;
  voiceB?: string;
  customTranscript?: string;
}): Promise<PodcastGenerationResult> {
  if (!supabase || !navigator.onLine) {
    throw new Error('Offline or Supabase not connected — AI Podcast generation requires internet.');
  }

  const isSolo = params.podcastFormat === 'solo';
  const { data, error } = await supabase.functions.invoke('generate-content', {
    body: {
      mode: 'podcast',
      podcastFormat: params.podcastFormat ?? 'two_host',
      opportunity: params.opportunity,
      sourceContent: params.sourceContent
        ? {
            short_headline: params.sourceContent.shortHeadline,
            detailed_post: params.sourceContent.detailedPost,
            dates_eligibility_summary: params.sourceContent.datesEligibilitySummary,
            call_to_action: params.sourceContent.callToAction,
          }
        : undefined,
      targetLanguage: params.targetLang,
      locationLabel:
        params.sourceContent?.locationLabel || params.opportunity.locationDetails || 'India',
      voiceA: params.voiceA || (isSolo ? 'Kore' : 'Puck'),
      voiceB: params.voiceB || 'Kore',
      customTranscript: params.customTranscript?.trim() || undefined,
    },
  });

  if (error || !data?.data) {
    const detail = error ? await extractEdgeErrorMessage(error) : 'No response from generate-content';
    throw new Error(detail);
  }

  const payload = data.data as {
    title?: string;
    turns?: Array<{ speaker?: string; text?: string }>;
    transcript?: string;
    audioBase64?: string | null;
    sampleRate?: number;
    audioWarning?: string | null;
  };

  const turns = Array.isArray(payload.turns)
    ? payload.turns.map((t, idx) => ({
        speaker: (isSolo || String(t.speaker ?? '').toLowerCase() === 'host'
          ? 'Host'
          : String(t.speaker ?? '').toLowerCase().includes('divya')
            ? 'Divya'
            : String(t.speaker ?? '').toLowerCase().includes('arjun')
              ? 'Arjun'
              : idx % 2 === 0
                ? 'Arjun'
                : 'Divya') as 'Arjun' | 'Divya' | 'Host',
        text: String(t.text ?? '').trim(),
      }))
    : [];

  return {
    title: payload.title || params.opportunity.title,
    turns,
    transcript:
      payload.transcript ||
      (isSolo
        ? turns.map((t) => t.text).join('\n')
        : turns.map((t) => `${t.speaker}: ${t.text}`).join('\n')),
    audioBase64: payload.audioBase64 ?? null,
    sampleRate: payload.sampleRate || 24000,
    audioWarning: payload.audioWarning ?? null,
    provider: String(data.ttsModel || data.provider || 'gemini'),
    usedAiScript: !params.customTranscript?.trim(),
  };
}
