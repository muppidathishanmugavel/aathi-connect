import QRCode from 'qrcode';
import { toJpeg, toPng } from 'html-to-image';
import { getLanguageMeta } from '../data/indianLanguages';
import { cleanMarkdownInline, buildLocationLabel } from './contentGenerator';
import type {
  ContentVersion,
  LanguageCode,
  Opportunity,
  PosterDesignStyle,
  PosterElement,
  PosterFormatKey,
  PosterPalette,
  PosterProject,
} from '../types/studio';

export const POSTER_FORMATS: Record<
  PosterFormatKey,
  { label: string; width: number; height: number; ratioLabel: string }
> = {
  instagram_portrait: { label: 'Instagram Portrait', width: 1080, height: 1350, ratioLabel: '4:5' },
  instagram_square: { label: 'Instagram Square', width: 1080, height: 1080, ratioLabel: '1:1' },
  instagram_story: { label: 'Instagram Story / Reel Cover', width: 1080, height: 1920, ratioLabel: '9:16' },
  facebook_landscape: { label: 'Facebook Landscape', width: 1200, height: 630, ratioLabel: '1.91:1' },
  youtube_thumbnail: { label: 'YouTube Thumbnail', width: 1280, height: 720, ratioLabel: '16:9' },
  whatsapp_poster: { label: 'WhatsApp Sharing Poster', width: 1080, height: 1350, ratioLabel: '4:5' },
};

export const POSTER_STYLES: { id: PosterDesignStyle; label: string; palette: PosterPalette }[] = [
  {
    id: 'modern',
    label: 'Modern Teal',
    palette: {
      id: 'modern',
      name: 'Modern Teal',
      background: '#F0FDFA',
      surface: '#FFFFFF',
      primary: '#0F766E',
      accent: '#F59E0B',
      textPrimary: '#0F172A',
      textMuted: '#475569',
    },
  },
  {
    id: 'government',
    label: 'Government Announcement',
    palette: {
      id: 'government',
      name: 'Official Civic Blue',
      background: '#F8FAFC',
      surface: '#FFFFFF',
      primary: '#1E3A8A',
      accent: '#D97706',
      textPrimary: '#0F172A',
      textMuted: '#334155',
    },
  },
  {
    id: 'education',
    label: 'Education & Scholarships',
    palette: {
      id: 'education',
      name: 'Academic Indigo',
      background: '#EEF2FF',
      surface: '#FFFFFF',
      primary: '#3730A3',
      accent: '#0D9488',
      textPrimary: '#1E1B4B',
      textMuted: '#4338CA',
    },
  },
  {
    id: 'corporate',
    label: 'Corporate / Careers',
    palette: {
      id: 'corporate',
      name: 'Slate Executive',
      background: '#0F172A',
      surface: '#1E293B',
      primary: '#0EA5E9',
      accent: '#F59E0B',
      textPrimary: '#F8FAFC',
      textMuted: '#CBD5E1',
    },
  },
  {
    id: 'youth',
    label: 'Youth-Friendly',
    palette: {
      id: 'youth',
      name: 'Vibrant Coral & Plum',
      background: '#FFF7ED',
      surface: '#FFFFFF',
      primary: '#9A3412',
      accent: '#EA580C',
      textPrimary: '#1C1917',
      textMuted: '#57534E',
    },
  },
  {
    id: 'minimal',
    label: 'Minimal Clean',
    palette: {
      id: 'minimal',
      name: 'Pure Minimal',
      background: '#FFFFFF',
      surface: '#F8FAFC',
      primary: '#18181B',
      accent: '#0F766E',
      textPrimary: '#18181B',
      textMuted: '#52525B',
    },
  },
  {
    id: 'professional',
    label: 'Professional Emerald',
    palette: {
      id: 'professional',
      name: 'Emerald Studio',
      background: '#ECFDF5',
      surface: '#FFFFFF',
      primary: '#065F46',
      accent: '#B45309',
      textPrimary: '#064E3B',
      textMuted: '#374151',
    },
  },
  {
    id: 'regional_cultural',
    label: 'Regional Cultural (Tamil Nadu)',
    palette: {
      id: 'regional_cultural',
      name: 'Marigold & Temple Terracotta',
      background: '#FEF3C7',
      surface: '#FFFBEB',
      primary: '#991B1B',
      accent: '#D97706',
      textPrimary: '#451A03',
      textMuted: '#78350F',
    },
  },
];

export async function generateQrDataUrl(url: string): Promise<string | undefined> {
  if (!url.trim()) return undefined;
  try {
    return await QRCode.toDataURL(url.trim(), {
      margin: 1,
      width: 240,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    });
  } catch {
    return undefined;
  }
}

export async function createDefaultPosterProject(
  opp: Opportunity,
  contentVersion: ContentVersion | undefined,
  languageCode: LanguageCode,
  formatKey: PosterFormatKey = 'instagram_portrait',
  style: PosterDesignStyle = 'modern',
): Promise<PosterProject> {
  const stylePreset = POSTER_STYLES.find((s) => s.id === style) ?? POSTER_STYLES[0];
  const palette = { ...stylePreset.palette };
  const isLandscape = formatKey === 'facebook_landscape' || formatKey === 'youtube_thumbnail';
  const langMeta = getLanguageMeta(languageCode);
  const textAlignDefault: 'left' | 'right' = langMeta.isRtl ? 'right' : 'left';

  const qrTarget = opp.applicationUrl.trim() || opp.sourceUrl.trim();
  const qrCodeDataUrl = qrTarget ? await generateQrDataUrl(qrTarget) : undefined;

  const deadlineText = opp.applicationDeadline.trim() || opp.importantDates.trim();

  const locationText =
    contentVersion?.locationLabel || buildLocationLabel(opp, languageCode);

  const cleanTitle = cleanMarkdownInline(contentVersion?.shortHeadline || opp.title) || 'Opportunity Title';
  const cleanOrg = cleanMarkdownInline(opp.organisationName);

  const detailsText =
    contentVersion?.shortPosterText ||
    [
      opp.benefits ? `${languageCode === 'ta' ? 'பயன்' : 'Benefit'}: ${opp.benefits}` : '',
      opp.eligibility ? `${languageCode === 'ta' ? 'தகுதி' : 'Eligibility'}: ${opp.eligibility}` : '',
      opp.fees ? `${languageCode === 'ta' ? 'கட்டணம்' : 'Fees'}: ${opp.fees}` : '',
    ]
      .filter(Boolean)
      .join(' | ') ||
    opp.description.slice(0, 140);

  const ctaText =
    contentVersion?.callToAction ||
    (qrTarget
      ? languageCode === 'ta'
        ? `விண்ணப்பிக்க: ${qrTarget}`
        : `Apply / Details: ${qrTarget}`
      : '');

  const contactText = [opp.contactMobile, opp.contactEmail].filter(Boolean).join(' • ');

  const elements: PosterElement[] = isLandscape
    ? [
        {
          id: 'brand_badge',
          kind: 'brand_badge',
          label: 'Brand Header',
          xPct: 4,
          yPct: 6,
          widthPct: 38,
          heightPct: 10,
          text: languageCode === 'ta' ? 'ஆதி கனெக்ட் | AATHI CONNECT' : 'AATHI CONNECT STUDIO',
          fontSizePx: 22,
          fontWeight: '700',
          color: '#FFFFFF',
          backgroundColor: palette.primary,
          textAlign: textAlignDefault,
          visible: true,
        },
        {
          id: 'location_chip',
          kind: 'location_chip',
          label: 'Location Chip',
          xPct: 45,
          yPct: 6,
          widthPct: 32,
          heightPct: 10,
          text: `📍 ${locationText}`,
          fontSizePx: 20,
          fontWeight: '600',
          color: palette.textPrimary,
          backgroundColor: palette.accent,
          textAlign: 'center',
          visible: true,
        },
        {
          id: 'headline',
          kind: 'headline',
          label: 'Opportunity Title',
          xPct: 4,
          yPct: 21,
          widthPct: 72,
          heightPct: 26,
          text: cleanTitle,
          fontSizePx: 44,
          fontWeight: '700',
          color: palette.textPrimary,
          textAlign: textAlignDefault,
          visible: true,
        },
        {
          id: 'organisation',
          kind: 'organisation',
          label: 'Organisation Name',
          xPct: 4,
          yPct: 48,
          widthPct: 72,
          heightPct: 10,
          text: cleanOrg,
          fontSizePx: 26,
          fontWeight: '600',
          color: palette.primary,
          textAlign: textAlignDefault,
          visible: Boolean(cleanOrg),
        },
        {
          id: 'details',
          kind: 'details',
          label: 'Key Details',
          xPct: 4,
          yPct: 60,
          widthPct: 72,
          heightPct: 18,
          text: detailsText,
          fontSizePx: 22,
          fontWeight: '400',
          color: palette.textMuted,
          textAlign: textAlignDefault,
          visible: true,
        },
        {
          id: 'deadline_chip',
          kind: 'deadline_chip',
          label: 'Deadline',
          xPct: 4,
          yPct: 81,
          widthPct: 36,
          heightPct: 12,
          text: deadlineText ? `${languageCode === 'ta' ? 'கடைசி தேதி' : 'Deadline'}: ${deadlineText}` : '',
          fontSizePx: 20,
          fontWeight: '700',
          color: '#FFFFFF',
          backgroundColor: palette.primary,
          textAlign: 'center',
          visible: Boolean(deadlineText),
        },
        {
          id: 'cta_bar',
          kind: 'cta_bar',
          label: 'Call to Action',
          xPct: 42,
          yPct: 81,
          widthPct: 54,
          heightPct: 12,
          text: ctaText,
          fontSizePx: 19,
          fontWeight: '600',
          color: palette.textPrimary,
          backgroundColor: palette.surface,
          textAlign: textAlignDefault,
          visible: Boolean(ctaText),
        },
        {
          id: 'qr_code',
          kind: 'qr_code',
          label: 'Application QR',
          xPct: 80,
          yPct: 12,
          widthPct: 16,
          heightPct: 32,
          imageDataUrl: qrCodeDataUrl,
          visible: Boolean(qrCodeDataUrl),
        },
        {
          id: 'contact_info',
          kind: 'contact_info',
          label: 'Contact Info',
          xPct: 78,
          yPct: 52,
          widthPct: 18,
          heightPct: 22,
          text: contactText,
          fontSizePx: 17,
          fontWeight: '600',
          color: palette.textMuted,
          textAlign: 'center',
          visible: Boolean(contactText),
        },
      ]
    : [
        {
          id: 'brand_badge',
          kind: 'brand_badge',
          label: 'Brand Header',
          xPct: 6,
          yPct: 5,
          widthPct: 62,
          heightPct: 6,
          text: languageCode === 'ta' ? 'ஆதி கனெக்ட் | AATHI CONNECT' : 'AATHI CONNECT STUDIO',
          fontSizePx: 24,
          fontWeight: '700',
          color: '#FFFFFF',
          backgroundColor: palette.primary,
          textAlign: textAlignDefault,
          visible: true,
        },
        {
          id: 'location_chip',
          kind: 'location_chip',
          label: 'Location Chip',
          xPct: 6,
          yPct: 13,
          widthPct: 88,
          heightPct: 6,
          text: `📍 ${locationText}`,
          fontSizePx: 24,
          fontWeight: '600',
          color: palette.textPrimary,
          backgroundColor: palette.accent,
          textAlign: textAlignDefault,
          visible: true,
        },
        {
          id: 'headline',
          kind: 'headline',
          label: 'Opportunity Title',
          xPct: 6,
          yPct: 22,
          widthPct: 88,
          heightPct: 18,
          text: cleanTitle,
          fontSizePx: 46,
          fontWeight: '700',
          color: palette.textPrimary,
          textAlign: textAlignDefault,
          visible: true,
        },
        {
          id: 'organisation',
          kind: 'organisation',
          label: 'Organisation Name',
          xPct: 6,
          yPct: 42,
          widthPct: 88,
          heightPct: 8,
          text: cleanOrg,
          fontSizePx: 28,
          fontWeight: '600',
          color: palette.primary,
          textAlign: textAlignDefault,
          visible: Boolean(cleanOrg),
        },
        {
          id: 'details',
          kind: 'details',
          label: 'Key Details',
          xPct: 6,
          yPct: 51,
          widthPct: 88,
          heightPct: 20,
          text: detailsText,
          fontSizePx: 26,
          fontWeight: '400',
          color: palette.textMuted,
          textAlign: textAlignDefault,
          visible: true,
        },
        {
          id: 'deadline_chip',
          kind: 'deadline_chip',
          label: 'Deadline',
          xPct: 6,
          yPct: 73,
          widthPct: 58,
          heightPct: 8,
          text: deadlineText ? `📅 ${languageCode === 'ta' ? 'கடைசி தேதி' : 'Deadline'}: ${deadlineText}` : '',
          fontSizePx: 23,
          fontWeight: '700',
          color: '#FFFFFF',
          backgroundColor: palette.primary,
          textAlign: textAlignDefault,
          visible: Boolean(deadlineText),
        },
        {
          id: 'qr_code',
          kind: 'qr_code',
          label: 'Application QR',
          xPct: 70,
          yPct: 72,
          widthPct: 24,
          heightPct: 18,
          imageDataUrl: qrCodeDataUrl,
          visible: Boolean(qrCodeDataUrl),
        },
        {
          id: 'cta_bar',
          kind: 'cta_bar',
          label: 'Call to Action',
          xPct: 6,
          yPct: 84,
          widthPct: 62,
          heightPct: 8,
          text: ctaText,
          fontSizePx: 20,
          fontWeight: '600',
          color: palette.textPrimary,
          backgroundColor: palette.surface,
          textAlign: textAlignDefault,
          visible: Boolean(ctaText),
        },
        {
          id: 'contact_info',
          kind: 'contact_info',
          label: 'Contact Info',
          xPct: 6,
          yPct: 93,
          widthPct: 88,
          heightPct: 5,
          text: contactText,
          fontSizePx: 19,
          fontWeight: '600',
          color: palette.textMuted,
          textAlign: textAlignDefault,
          visible: Boolean(contactText),
        },
      ];

  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    opportunityId: opp.id,
    contentVersionId: contentVersion?.id,
    languageCode,
    formatKey,
    style,
    palette,
    elements,
    qrCodeDataUrl,
    createdAt: now,
    updatedAt: now,
  };
}

export async function renderPosterNodeToBlob(
  node: HTMLElement,
  formatKey: PosterFormatKey,
  imageType: 'png' | 'jpeg',
): Promise<{ blob: Blob; dataUrl: string; ext: 'png' | 'jpg'; width: number; height: number }> {
  await document.fonts.ready;
  const dims = POSTER_FORMATS[formatKey];
  const rect = node.getBoundingClientRect();
  const pixelRatio = rect.width > 0 ? dims.width / rect.width : 2;

  const dataUrl =
    imageType === 'png'
      ? await toPng(node, {
          pixelRatio,
          cacheBust: true,
          width: rect.width,
          height: rect.height,
        })
      : await toJpeg(node, {
          pixelRatio,
          quality: 0.94,
          cacheBust: true,
          width: rect.width,
          height: rect.height,
        });

  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return {
    blob,
    dataUrl,
    ext: imageType === 'png' ? 'png' : 'jpg',
    width: dims.width,
    height: dims.height,
  };
}

export async function exportPosterNodeToImage(
  node: HTMLElement,
  formatKey: PosterFormatKey,
  imageType: 'png' | 'jpeg',
  fileNameBase: string,
): Promise<{ blob: Blob; ext: 'png' | 'jpg' }> {
  const rendered = await renderPosterNodeToBlob(node, formatKey, imageType);
  const a = document.createElement('a');
  a.href = rendered.dataUrl;
  a.download = `${fileNameBase}-${formatKey}.${rendered.ext}`;
  a.click();
  return { blob: rendered.blob, ext: rendered.ext };
}
