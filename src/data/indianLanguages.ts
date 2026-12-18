import type { LanguageCode } from '../types/studio';

export interface LanguageMeta {
  code: LanguageCode;
  nameEn: string;
  nameNative: string;
  script: string;
  isRtl: boolean;
  isScheduledIndian: boolean;
  phase1Supported: boolean;
  phase2Supported: boolean;
  fontFamily: string;
  sampleGreeting: string;
}

export const ALL_LANGUAGES: LanguageMeta[] = [
  { code: 'en', nameEn: 'English', nameNative: 'English', script: 'Latin', isRtl: false, isScheduledIndian: false, phase1Supported: true, phase2Supported: true, fontFamily: '"Noto Sans", sans-serif', sampleGreeting: 'Public Opportunity' },
  { code: 'ta', nameEn: 'Tamil', nameNative: 'தமிழ்', script: 'Tamil', isRtl: false, isScheduledIndian: true, phase1Supported: true, phase2Supported: true, fontFamily: '"Noto Sans Tamil", "Noto Sans", sans-serif', sampleGreeting: 'பொதுநல வாய்ப்பு' },
  { code: 'hi', nameEn: 'Hindi', nameNative: 'हिन्दी', script: 'Devanagari', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Devanagari", "Noto Sans", sans-serif', sampleGreeting: 'जनहित अवसर' },
  { code: 'ml', nameEn: 'Malayalam', nameNative: 'മലയാളം', script: 'Malayalam', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Malayalam", "Noto Sans", sans-serif', sampleGreeting: 'പൊതു അവസരം' },
  { code: 'te', nameEn: 'Telugu', nameNative: 'తెలుగు', script: 'Telugu', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Telugu", "Noto Sans", sans-serif', sampleGreeting: 'ప్రజా అవకాశం' },
  { code: 'kn', nameEn: 'Kannada', nameNative: 'ಕನ್ನಡ', script: 'Kannada', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Kannada", "Noto Sans", sans-serif', sampleGreeting: 'ಸಾರ್ವಜನಿಕ ಅವಕಾಶ' },
  { code: 'bn', nameEn: 'Bengali', nameNative: 'বাংলা', script: 'Bengali', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Bengali", "Noto Sans", sans-serif', sampleGreeting: 'জনস্বার্থ সুযোগ' },
  { code: 'mr', nameEn: 'Marathi', nameNative: 'मराठी', script: 'Devanagari', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Devanagari", "Noto Sans", sans-serif', sampleGreeting: 'लोकहित संधी' },
  { code: 'gu', nameEn: 'Gujarati', nameNative: 'ગુજરાતી', script: 'Gujarati', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Gujarati", "Noto Sans", sans-serif', sampleGreeting: 'જાહેર તક' },
  { code: 'pa', nameEn: 'Punjabi', nameNative: 'ਪੰਜਾਬੀ', script: 'Gurmukhi', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Gurmukhi", "Noto Sans", sans-serif', sampleGreeting: 'ਲੋਕ-ਭਲਾਈ ਮੌਕਾ' },
  { code: 'or', nameEn: 'Odia', nameNative: 'ଓଡ଼ିଆ', script: 'Odia', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Oriya", "Noto Sans", sans-serif', sampleGreeting: 'ଜନହିତ ସୁଯୋଗ' },
  { code: 'as', nameEn: 'Assamese', nameNative: 'অসমীয়া', script: 'Bengali-Assamese', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Bengali", "Noto Sans", sans-serif', sampleGreeting: 'ৰাজহুৱা সুযোগ' },
  { code: 'ur', nameEn: 'Urdu', nameNative: 'اردو', script: 'Perso-Arabic', isRtl: true, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Nastaliq Urdu", "Noto Sans", sans-serif', sampleGreeting: 'عوامی موقع' },
  { code: 'ks', nameEn: 'Kashmiri', nameNative: 'کٲشُر / कॉशुर', script: 'Perso-Arabic / Devanagari', isRtl: true, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Nastaliq Urdu", "Noto Sans Devanagari", "Noto Sans", sans-serif', sampleGreeting: 'عوامی موقع' },
  { code: 'sd', nameEn: 'Sindhi', nameNative: 'سنڌي / सिन्धी', script: 'Perso-Arabic / Devanagari', isRtl: true, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Nastaliq Urdu", "Noto Sans Devanagari", "Noto Sans", sans-serif', sampleGreeting: 'عوامي موقعو' },
  { code: 'ne', nameEn: 'Nepali', nameNative: 'नेपाली', script: 'Devanagari', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Devanagari", "Noto Sans", sans-serif', sampleGreeting: 'सार्वजनिक अवसर' },
  { code: 'kok', nameEn: 'Konkani', nameNative: 'कोंकणी', script: 'Devanagari', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Devanagari", "Noto Sans", sans-serif', sampleGreeting: 'सार्वजनिक संद' },
  { code: 'mai', nameEn: 'Maithili', nameNative: 'मैथिली', script: 'Devanagari', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Devanagari", "Noto Sans", sans-serif', sampleGreeting: 'जनहित अवसर' },
  { code: 'sa', nameEn: 'Sanskrit', nameNative: 'संस्कृतम्', script: 'Devanagari', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Devanagari", "Noto Sans", sans-serif', sampleGreeting: 'जनहित-अवसरः' },
  { code: 'doi', nameEn: 'Dogri', nameNative: 'डोगरी', script: 'Devanagari', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Devanagari", "Noto Sans", sans-serif', sampleGreeting: 'जनहित मौका' },
  { code: 'mni', nameEn: 'Manipuri (Meitei)', nameNative: 'ꯃꯩꯇꯩꯂꯣꯟ', script: 'Meitei Mayek', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Meetei Mayek", "Noto Sans", sans-serif', sampleGreeting: 'ꯃꯤꯌꯥꯝꯒꯤ ꯈꯨꯗꯣꯡꯆꯥꯕ' },
  { code: 'brx', nameEn: 'Bodo', nameNative: 'बड़ो', script: 'Devanagari', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Devanagari", "Noto Sans", sans-serif', sampleGreeting: 'सुबुं खाबु' },
  { code: 'sat', nameEn: 'Santali', nameNative: 'ᱥᱟᱱᱛᱟᱲᱤ', script: 'Ol Chiki', isRtl: false, isScheduledIndian: true, phase1Supported: false, phase2Supported: true, fontFamily: '"Noto Sans Ol Chiki", "Noto Sans", sans-serif', sampleGreeting: 'ᱥᱟᱱᱟᱢ ᱠᱚ ᱞᱟᱹᱜᱤᱫ' },
];

export const CORE_LANGUAGE_CODES: readonly LanguageCode[] = ['ta', 'en', 'ml', 'te', 'kn', 'hi'];

export const CORE_LANGUAGES: LanguageMeta[] = CORE_LANGUAGE_CODES.map(
  (code) => ALL_LANGUAGES.find((l) => l.code === code)!,
);

export const OTHER_LANGUAGES: LanguageMeta[] = ALL_LANGUAGES.filter(
  (l) => !CORE_LANGUAGE_CODES.includes(l.code),
);

export function getLanguageMeta(code: string): LanguageMeta {
  return ALL_LANGUAGES.find((l) => l.code === code) ?? ALL_LANGUAGES[0];
}

export function detectLanguageFromText(raw: string): LanguageCode {
  if (/[\u0B80-\u0BFF]/.test(raw)) return 'ta';
  if (/[\u0D00-\u0D7F]/.test(raw)) return 'ml';
  if (/[\u0C00-\u0C7F]/.test(raw)) return 'te';
  if (/[\u0C80-\u0CFF]/.test(raw)) return 'kn';
  if (/[\u0980-\u09FF]/.test(raw)) return 'bn';
  if (/[\u0A80-\u0AFF]/.test(raw)) return 'gu';
  if (/[\u0A00-\u0A7F]/.test(raw)) return 'pa';
  if (/[\u0B00-\u0B7F]/.test(raw)) return 'or';
  if (/[\u0600-\u06FF]/.test(raw)) return 'ur';
  if (/[\uABC0-\uABFF]/.test(raw)) return 'mni';
  if (/[\u1C50-\u1C7F]/.test(raw)) return 'sat';
  if (/[\u0900-\u097F]/.test(raw)) return 'hi';
  return 'en';
}
