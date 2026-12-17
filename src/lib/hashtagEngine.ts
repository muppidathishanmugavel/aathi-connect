import { getLanguageMeta } from '../data/indianLanguages';
import { INDIAN_STATES } from '../data/indianStates';
import type { HashtagSuggestion, LanguageCode, Opportunity } from '../types/studio';

function toPascalTag(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
  return cleaned ? `#${cleaned}` : '';
}

export function generateSmartHashtags(
  opp: Opportunity,
  languageCode: LanguageCode,
  manualTrendingKeywords: string[] = [],
  platformFilter: 'all' | 'instagram' | 'facebook' | 'youtube' = 'all',
): HashtagSuggestion[] {
  const results: HashtagSuggestion[] = [];
  const seen = new Set<string>();

  function pushTag(
    tag: string,
    group: HashtagSuggestion['group'],
    relevanceScore: number,
    note: string,
    platform: HashtagSuggestion['platform'] = 'all',
  ) {
    const clean = tag.startsWith('#') ? tag : `#${tag}`;
    if (clean.length < 3) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ tag: clean, group, platform, relevanceScore, note });
  }

  // 1. Relevant category & topic hashtags (direct metadata match)
  const categoryMap: Record<Opportunity['category'], string[]> = {
    government_scheme: ['#GovernmentSchemes', '#PublicWelfareIndia', '#SarkariYojana', '#CitizenAwareness'],
    internship_apprenticeship: ['#InternshipIndia', '#Apprenticeship', '#YouthOpportunities', '#StudentCareers'],
    job_recruitment: ['#JobVacancyIndia', '#RecruitmentAlert', '#CareerOpportunities', '#PublicSectorJobs'],
    free_course_training: ['#FreeCourses', '#FreeTrainingIndia', '#OnlineLearningIndia', '#UpskillIndia'],
    skill_development: ['#SkillDevelopment', '#SkillIndia', '#EmployabilitySkills', '#YouthSkillTraining'],
    scholarship_education: ['#ScholarshipIndia', '#StudentScholarship', '#EducationOpportunity', '#MeritSupport'],
    youth_programme_event: ['#YouthProgrammes', '#YouthEmpowerment', '#ELPProgrammes', '#YouthCamps'],
    career_guidance: ['#CareerGuidance', '#Employability', '#JobReadiness', '#FutureSkills'],
    public_awareness: ['#PublicAwareness', '#SocialServiceIndia', '#CommunitySupport', '#CitizenInfo'],
  };

  for (const tag of categoryMap[opp.category] ?? []) {
    pushTag(tag, 'relevant', 94, 'Directly matched from opportunity category');
  }

  if (opp.fees.toLowerCase().includes('free') || opp.fees.trim() === '0') {
    pushTag('#FreeOpportunity', 'relevant', 88, 'Matched because fees are marked Free');
  }

  const titleWords = opp.title
    .replace(/[*_`~]/g, '')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !/^(with|from|into|that|this|for|and|the)$/i.test(w))
    .slice(0, 3);
  if (titleWords.length >= 2) {
    pushTag(
      toPascalTag(titleWords.slice(0, 2).join(' ')),
      'relevant',
      82,
      'Derived from verified opportunity title',
    );
  }
  pushTag('#AathiConnect', 'relevant', 85, 'Official Aathi Connect Studio tag');

  // 2. Regional hashtags (states, districts, local areas, language)
  const stateCodes = opp.selectedStateCodes?.length
    ? opp.selectedStateCodes
    : [opp.selectedStateCode || 'ALL'];

  if (stateCodes.includes('ALL')) {
    pushTag('#IndiaOpportunities', 'regional', 90, 'Matched for All-India distribution');
    pushTag('#AcrossIndia', 'regional', 80, 'Matched for All-India distribution');
  } else {
    for (const code of stateCodes) {
      const st = INDIAN_STATES.find((s) => s.code === code);
      if (!st) continue;
      const stTag = toPascalTag(st.nameEn);
      if (stTag) {
        pushTag(stTag, 'regional', 93, `State match: ${st.nameEn}`);
        if (opp.category === 'job_recruitment') {
          pushTag(`${stTag}Jobs`, 'regional', 91, `State jobs match: ${st.nameEn}`);
        } else if (opp.category === 'government_scheme') {
          pushTag(`${stTag}Schemes`, 'regional', 90, `State schemes match: ${st.nameEn}`);
        }
      }
    }
  }

  const districts = opp.selectedDistricts?.length
    ? opp.selectedDistricts
    : opp.locationDetails
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4);

  for (const dist of districts.slice(0, 4)) {
    const dTag = toPascalTag(dist);
    if (dTag) {
      pushTag(dTag, 'regional', 87, `District/city match: ${dist}`);
    }
  }

  const langMeta = getLanguageMeta(languageCode);
  if (langMeta.code !== 'en') {
    const lTag = toPascalTag(langMeta.nameEn.split(' ')[0]);
    if (lTag) pushTag(`${lTag}Updates`, 'regional', 84, `Language match: ${langMeta.nameEn}`);
    if (langMeta.code === 'ta') pushTag('#தமிழ்அறிவிப்பு', 'regional', 86, 'Tamil regional tag');
    if (langMeta.code === 'hi') pushTag('#हिंदीसूचना', 'regional', 84, 'Hindi regional tag');
  }

  // 3. Manual trending keywords entered by admin (honestly labeled!)
  for (const kw of manualTrendingKeywords) {
    const clean = kw.trim().replace(/^#/, '');
    if (!clean) continue;
    const formatted = clean.includes(' ') ? toPascalTag(clean) : `#${clean}`;
    pushTag(
      formatted,
      'manual_trending',
      90,
      'Admin-entered current topic keyword (manual trend input)',
    );
  }

  // Platform-specific sizing recommendations
  if (platformFilter === 'facebook') {
    return results.slice(0, 5).map((r) => ({ ...r, platform: 'facebook' }));
  }
  if (platformFilter === 'youtube') {
    return results.slice(0, 6).map((r) => ({ ...r, platform: 'youtube' }));
  }
  if (platformFilter === 'instagram') {
    return results.slice(0, 12).map((r) => ({ ...r, platform: 'instagram' }));
  }
  return results.slice(0, 15);
}
