import type { OpportunityCategory, UILanguage, WritingStyle } from '../types/studio';

export const AATHI_PROFILES = {
  logoPath: '/aathi-logo.jpg',
  instagramUrl: 'https://www.instagram.com/aathi_connect/',
  instagramHandle: '@aathi_connect',
  facebookUrl: 'https://www.facebook.com/profile.php?id=61569717320633',
  facebookName: 'Aathi Connect',
  youtubeUrl: 'https://www.youtube.com/channel/UC7yzTv1ccycn4VC_SKquoCw',
  youtubeHandle: '@aathiconnect',
  telegramUrl: 'https://t.me/aathisidea',
  telegramHandle: 't.me/aathisidea',
};

export const CATEGORY_LABELS: Record<OpportunityCategory, { en: string; ta: string }> = {
  government_scheme: { en: 'Government Scheme / Announcement', ta: 'அரசு திட்டம் / அறிவிப்பு' },
  internship_apprenticeship: { en: 'Internship / Apprenticeship', ta: 'பயிற்சி / தொழில் பழகுநர்' },
  job_recruitment: { en: 'Job Vacancy / Recruitment', ta: 'வேலைவாய்ப்பு / ஆட்சேர்ப்பு' },
  free_course_training: { en: 'Free Course / Training', ta: 'இலவச பாடநெறி / பயிற்சி' },
  skill_development: { en: 'Skill Development Programme', ta: 'திறன் மேம்பாட்டுத் திட்டம்' },
  scholarship_education: { en: 'Scholarship / Education', ta: 'கல்வி உதவித்தொகை' },
  youth_programme_event: { en: 'Youth Programme / Camp / Event', ta: 'இளைஞர் திட்டம் / முகாம் / நிகழ்வு' },
  career_guidance: { en: 'Career Guidance & Employability', ta: 'தொழில் வழிகாட்டுதல்' },
  public_awareness: { en: 'Public Awareness / Social Service', ta: 'பொது விழிப்புணர்வு / சமூக சேவை' },
};

export const WRITING_STYLE_LABELS: Record<WritingStyle, { en: string; ta: string }> = {
  professional: { en: 'Professional', ta: 'தொழில்முறை நடை' },
  youth_friendly: { en: 'Youth-friendly', ta: 'இளைஞர் நட்பு நடை' },
  educational: { en: 'Educational', ta: 'கல்வி சார்ந்த நடை' },
  government_info: { en: 'Government Information Style', ta: 'அரசு தகவல் நடை' },
  simple_language: { en: 'Simple Language', ta: 'எளிய தமிழ் / ஆங்கிலம்' },
  urgent_factual: { en: 'Urgent Announcement (Factual Only)', ta: 'அவசர அறிவிப்பு (உண்மை மட்டும்)' },
};

export const STATUS_LABELS: Record<string, { en: string; ta: string; badgeClass: string }> = {
  draft: { en: 'Draft', ta: 'வரைவு', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  ai_generated: { en: 'Content Generated', ta: 'உள்ளடக்கம் தயார்', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  translation_pending: { en: 'Translation Review Needed', ta: 'மொழிபெயர்ப்பு ஆய்வு தேவை', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  poster_ready: { en: 'Poster Ready', ta: 'சுவரொட்டி தயார்', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  awaiting_approval: { en: 'Awaiting Approval', ta: 'ஒப்புதலுக்கு காத்திருப்பு', badgeClass: 'bg-orange-50 text-orange-800 border-orange-200' },
  approved: { en: 'Approved', ta: 'அங்கீகரிக்கப்பட்டது', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  scheduled: { en: 'Scheduled (Phase 3)', ta: 'திட்டமிடப்பட்டது', badgeClass: 'bg-teal-50 text-teal-700 border-teal-200' },
  published: { en: 'Published / Exported', ta: 'வெளியிடப்பட்டது', badgeClass: 'bg-green-100 text-green-800 border-green-300' },
  failed: { en: 'Failed', ta: 'தோல்வி', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  rejected: { en: 'Rejected', ta: 'நிராகரிக்கப்பட்டது', badgeClass: 'bg-red-50 text-red-700 border-red-200' },
};

export const UI_COPY: Record<
  UILanguage,
  {
    brandTitle: string;
    brandSubtitle: string;
    nav: {
      dashboard: string;
      create: string;
      translations: string;
      locations: string;
      hashtags: string;
      contentReview: string;
      posterStudio: string;
      videoStudio: string;
      publishing: string;
      calendar: string;
      policy: string;
      library: string;
      settings: string;
    };
    online: string;
    offline: string;
    installApp: string;
    signOut: string;
    localModeBadge: string;
    cloudModeBadge: string;
    noAutoPublishNotice: string;
  }
> = {
  en: {
    brandTitle: 'Aathi Connect Studio',
    brandSubtitle: 'Multilingual Public Opportunity Studio',
    nav: {
      dashboard: 'Dashboard',
      create: 'Create Content',
      translations: 'Translation Centre',
      locations: 'Location Manager',
      hashtags: 'Hashtag Explorer',
      contentReview: 'Preview & Approval',
      posterStudio: 'Poster Studio',
      videoStudio: 'Video Studio',
      publishing: 'Publishing Centre',
      calendar: 'Content Calendar',
      policy: 'Monetisation Checker',
      library: 'Content Library',
      settings: 'Settings',
    },
    online: 'Online',
    offline: 'Offline (Saved drafts & posters available)',
    installApp: 'Install App',
    signOut: 'Lock / Sign Out',
    localModeBadge: 'Local Browser Mode (IndexedDB)',
    cloudModeBadge: 'Supabase Cloud Sync',
    noAutoPublishNotice: 'Human approval required: No content is ever auto-published.',
  },
  ta: {
    brandTitle: 'ஆதி கனெக்ட் ஸ்டுடியோ',
    brandSubtitle: 'பன்மொழி மக்கள் நலத் தகவல் தளம்',
    nav: {
      dashboard: 'முகப்பு',
      create: 'புதிய தகவல்',
      translations: 'மொழிபெயர்ப்பு மையம்',
      locations: 'இடம் & மாவட்டங்கள்',
      hashtags: 'ஹேஷ்டேக் தேடல்',
      contentReview: 'உள்ளடக்கம் & ஒப்புதல்',
      posterStudio: 'சுவரொட்டி வடிவமைப்பு',
      videoStudio: 'வீடியோ ஸ்டுடியோ',
      publishing: 'வெளியீட்டு மையம்',
      calendar: 'உள்ளடக்க நாட்காட்டி',
      policy: 'கொள்கை சரிபார்ப்பு',
      library: 'உள்ளடக்க நூலகம்',
      settings: 'அமைப்புகள்',
    },
    online: 'இணையம் உள்ளது',
    offline: 'இணையம் இல்லை (சேமித்த வரைவுகள் கிடைக்கும்)',
    installApp: 'செயலியை நிறுவுக',
    signOut: 'வெளியேறு',
    localModeBadge: 'உள்ளூர் சேமிப்பு முறை',
    cloudModeBadge: 'சுபாபேஸ் கிளவுட் ஒத்திசைவு',
    noAutoPublishNotice: 'நிர்வாகி ஒப்புதல் கட்டாயம்: எதுவும் தானாக வெளியிடப்படாது.',
  },
};
