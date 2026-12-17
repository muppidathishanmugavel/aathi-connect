export interface LanguageMeta {
  code: string;
  nameEn: string;
  nameNative: string;
  script: string;
  isRtl: boolean;
  isScheduledIndian: boolean;
  phase1Supported: boolean;
  fontFamily: string;
}

export const ALL_LANGUAGES: LanguageMeta[] = [
  { code: 'en', nameEn: 'English', nameNative: 'English', script: 'Latin', isRtl: false, isScheduledIndian: false, phase1Supported: true, fontFamily: 'Noto Sans' },
  { code: 'ta', nameEn: 'Tamil', nameNative: 'தமிழ்', script: 'Tamil', isRtl: false, isScheduledIndian: true, phase1Supported: true, fontFamily: 'Noto Sans Tamil' },
  { code: 'hi', nameEn: 'Hindi', nameNative: 'हिन्दी', script: 'Devanagari', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Devanagari' },
  { code: 'ml', nameEn: 'Malayalam', nameNative: 'മലയാളം', script: 'Malayalam', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Malayalam' },
  { code: 'te', nameEn: 'Telugu', nameNative: 'తెలుగు', script: 'Telugu', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Telugu' },
  { code: 'kn', nameEn: 'Kannada', nameNative: 'ಕನ್ನಡ', script: 'Kannada', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Kannada' },
  { code: 'bn', nameEn: 'Bengali', nameNative: 'বাংলা', script: 'Bengali', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Bengali' },
  { code: 'mr', nameEn: 'Marathi', nameNative: 'मराठी', script: 'Devanagari', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Devanagari' },
  { code: 'gu', nameEn: 'Gujarati', nameNative: 'ગુજરાતી', script: 'Gujarati', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Gujarati' },
  { code: 'pa', nameEn: 'Punjabi', nameNative: 'ਪੰਜਾਬੀ', script: 'Gurmukhi', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Gurmukhi' },
  { code: 'or', nameEn: 'Odia', nameNative: 'ଓଡ଼ିଆ', script: 'Odia', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Oriya' },
  { code: 'as', nameEn: 'Assamese', nameNative: 'অসমীয়া', script: 'Bengali-Assamese', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Bengali' },
  { code: 'ur', nameEn: 'Urdu', nameNative: 'اردو', script: 'Perso-Arabic', isRtl: true, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Nastaliq Urdu' },
  { code: 'ks', nameEn: 'Kashmiri', nameNative: 'कॉशुर / کٲشُر', script: 'Perso-Arabic / Devanagari', isRtl: true, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans' },
  { code: 'sd', nameEn: 'Sindhi', nameNative: 'سنڌي / सिन्धी', script: 'Arabic / Devanagari', isRtl: true, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans' },
  { code: 'ne', nameEn: 'Nepali', nameNative: 'नेपाली', script: 'Devanagari', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Devanagari' },
  { code: 'kok', nameEn: 'Konkani', nameNative: 'कोंकणी', script: 'Devanagari', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Devanagari' },
  { code: 'mai', nameEn: 'Maithili', nameNative: 'मैथिली', script: 'Devanagari', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Devanagari' },
  { code: 'sa', nameEn: 'Sanskrit', nameNative: 'संस्कृतम्', script: 'Devanagari', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Devanagari' },
  { code: 'doi', nameEn: 'Dogri', nameNative: 'डोगरी', script: 'Devanagari', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Devanagari' },
  { code: 'mni', nameEn: 'Manipuri (Meitei)', nameNative: 'ꯃꯩꯇꯩꯂꯣꯟ', script: 'Meitei Mayek', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Meetei Mayek' },
  { code: 'brx', nameEn: 'Bodo', nameNative: 'बड़ो', script: 'Devanagari', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Devanagari' },
  { code: 'sat', nameEn: 'Santali', nameNative: 'ᱥᱟᱱᱛᱟᱲᱤ', script: 'Ol Chiki', isRtl: false, isScheduledIndian: true, phase1Supported: false, fontFamily: 'Noto Sans Ol Chiki' },
];
