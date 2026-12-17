import { getLanguageMeta } from '../data/indianLanguages';
import type { LanguageCode } from '../types/studio';

export interface VideoRenderSlide {
  headline: string;
  body: string;
  footer: string;
  subtitle: string;
  imageDataUrl?: string;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): number {
  const words = text.split(/\s+/).filter(Boolean);
  let line = '';
  let linesDrawn = 0;
  let curY = y;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
      linesDrawn += 1;
      if (linesDrawn >= maxLines - 1) {
        const remaining = [line, ...words.slice(i + 1)].join(' ');
        ctx.fillText(remaining.slice(0, 60) + (remaining.length > 60 ? '…' : ''), x, curY);
        return curY + lineHeight;
      }
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function getSupportedVideoMimeType(): { mimeType: string; ext: 'mp4' | 'webm' } {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: '', ext: 'webm' };
  }
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1', ext: 'mp4' as const },
    { mimeType: 'video/mp4', ext: 'mp4' as const },
    { mimeType: 'video/webm;codecs=vp9', ext: 'webm' as const },
    { mimeType: 'video/webm;codecs=vp8', ext: 'webm' as const },
    { mimeType: 'video/webm', ext: 'webm' as const },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
  }
  return { mimeType: '', ext: 'webm' };
}

export async function renderSlideshowVideoInBrowser(params: {
  slides: VideoRenderSlide[];
  slideDurationSec: number;
  backgroundColor: string;
  languageCode: LanguageCode;
  aspect: 'landscape' | 'portrait';
  disclosesAiMedia: boolean;
  onProgress: (pct: number) => void;
}): Promise<{ blob: Blob; ext: 'mp4' | 'webm' }> {
  const { mimeType, ext } = getSupportedVideoMimeType();
  if (!mimeType) {
    throw new Error(
      'MediaRecorder video export is not supported in this browser. Try Chrome or Edge.',
    );
  }

  await document.fonts.ready;
  const width = params.aspect === 'landscape' ? 1280 : 720;
  const height = params.aspect === 'landscape' ? 720 : 1280;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D canvas.');

  const langMeta = getLanguageMeta(params.languageCode);
  const loadedImages = await Promise.all(
    params.slides.map((s) => (s.imageDataUrl ? loadImage(s.imageDataUrl) : Promise.resolve(null))),
  );

  const stream = canvas.captureStream(24);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 2_200_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const stoppedPromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  recorder.start(250);

  const totalFramesPerSlide = Math.max(24, params.slideDurationSec * 24);
  const totalFrames = params.slides.length * totalFramesPerSlide;
  let frameCounter = 0;

  for (let sIdx = 0; sIdx < params.slides.length; sIdx++) {
    const slide = params.slides[sIdx];
    const img = loadedImages[sIdx];

    for (let f = 0; f < totalFramesPerSlide; f++) {
      // Background
      ctx.fillStyle = params.backgroundColor || '#0F766E';
      ctx.fillRect(0, 0, width, height);

      // Subtle card surface
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.fillRect(48, 48, width - 96, height - 150);

      // Header badge
      ctx.fillStyle = '#0F766E';
      ctx.fillRect(48, 48, width - 96, 68);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `bold 26px ${langMeta.fontFamily}`;
      ctx.textAlign = 'left';
      ctx.fillText('AATHI CONNECT STUDIO', 76, 91);

      if (params.disclosesAiMedia) {
        ctx.font = '600 18px "Noto Sans", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillStyle = '#CCFBF1';
        ctx.fillText('AI-assisted summary / visual', width - 76, 90);
      }

      // Optional photo / poster image
      const textMaxW = img ? width - 460 : width - 152;
      if (img) {
        const imgW = params.aspect === 'landscape' ? 320 : 240;
        const imgH = params.aspect === 'landscape' ? 320 : 240;
        ctx.drawImage(img, width - imgW - 76, 148, imgW, imgH);
      }

      // Headline & Body
      ctx.textAlign = langMeta.isRtl ? 'right' : 'left';
      const anchorX = langMeta.isRtl ? width - 76 : 76;

      ctx.fillStyle = '#0F172A';
      ctx.font = `bold ${params.aspect === 'landscape' ? 38 : 34}px ${langMeta.fontFamily}`;
      const nextY = wrapCanvasText(ctx, slide.headline, anchorX, 182, textMaxW, 48, 4);

      ctx.fillStyle = '#334155';
      ctx.font = `400 25px ${langMeta.fontFamily}`;
      wrapCanvasText(ctx, slide.body, anchorX, nextY + 18, textMaxW, 36, 7);

      // Footer bar
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(76, height - 170, width - 152, 46);
      ctx.fillStyle = '#0F172A';
      ctx.font = `bold 21px ${langMeta.fontFamily}`;
      ctx.textAlign = 'left';
      ctx.fillText(slide.footer.slice(0, 78), 92, height - 140);

      // Subtitles strip at bottom
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(0, height - 92, width, 92);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 22px ${langMeta.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.fillText(slide.subtitle.slice(0, 88), width / 2, height - 38);

      // Progress bar
      const pct = Math.round(((frameCounter + 1) / totalFrames) * 100);
      ctx.fillStyle = '#14B8A6';
      ctx.fillRect(0, height - 6, (width * pct) / 100, 6);

      frameCounter += 1;
      if (f % 8 === 0) params.onProgress(pct);
      await new Promise((r) => setTimeout(r, 1000 / 24));
    }
  }

  recorder.stop();
  const blob = await stoppedPromise;
  params.onProgress(100);
  return { blob, ext };
}

export function previewWebSpeech(text: string, langCode: LanguageCode): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = `${langCode}-IN`;
  utter.rate = 0.95;
  window.speechSynthesis.speak(utter);
  return true;
}
