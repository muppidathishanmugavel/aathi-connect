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

export function getSupportedVideoMimeType(withAudio = true): {
  mimeType: string;
  ext: 'mp4' | 'webm';
} {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: '', ext: 'webm' };
  }
  const candidates = withAudio
    ? [
        { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' as const },
        { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' as const },
        { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' as const },
        { mimeType: 'video/mp4', ext: 'mp4' as const },
        { mimeType: 'video/webm', ext: 'webm' as const },
      ]
    : [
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

function startAmbientPad(audioCtx: AudioContext, dest: MediaStreamAudioDestinationNode, totalSec: number) {
  const masterGain = audioCtx.createGain();
  masterGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
  masterGain.gain.exponentialRampToValueAtTime(0.09, audioCtx.currentTime + 0.8);
  masterGain.gain.setValueAtTime(0.09, Math.max(audioCtx.currentTime + 0.9, audioCtx.currentTime + totalSec - 0.8));
  masterGain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + totalSec);
  masterGain.connect(dest);

  // Soft warm C-major pentatonic ambient pad (100% royalty-free synthesized audio)
  const freqs = [261.63, 329.63, 392.0];
  const oscs: OscillatorNode[] = [];
  for (const f of freqs) {
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, audioCtx.currentTime);
    osc.connect(masterGain);
    osc.start();
    osc.stop(audioCtx.currentTime + totalSec + 0.1);
    oscs.push(osc);
  }
  return oscs;
}

export async function renderSlideshowVideoInBrowser(params: {
  slides: VideoRenderSlide[];
  slideDurationSec: number;
  backgroundColor: string;
  languageCode: LanguageCode;
  aspect: 'landscape' | 'portrait';
  disclosesAiMedia: boolean;
  voiceoverBlob?: Blob | null;
  includeAmbientMusic?: boolean;
  onProgress: (pct: number) => void;
}): Promise<{ blob: Blob; ext: 'mp4' | 'webm'; hasAudio: boolean }> {
  const wantsAudio = Boolean(params.voiceoverBlob || params.includeAmbientMusic);
  const { mimeType, ext } = getSupportedVideoMimeType(wantsAudio);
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

  // Decode optional voiceover audio first so we can match slide duration to audio length
  let audioCtx: AudioContext | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  let decodedVoiceBuffer: AudioBuffer | null = null;

  if (wantsAudio && typeof AudioContext !== 'undefined') {
    audioCtx = new AudioContext();
    await audioCtx.resume();
    audioDest = audioCtx.createMediaStreamDestination();

    if (params.voiceoverBlob) {
      const arr = await params.voiceoverBlob.arrayBuffer();
      decodedVoiceBuffer = await audioCtx.decodeAudioData(arr);
    }
  }

  const baseTotalSec = params.slides.length * params.slideDurationSec;
  const voiceDurationSec = decodedVoiceBuffer ? Math.ceil(decodedVoiceBuffer.duration) + 1 : 0;
  const totalSec = Math.max(baseTotalSec, voiceDurationSec);
  const effectiveSlideSec = totalSec / Math.max(1, params.slides.length);

  if (audioCtx && audioDest) {
    if (decodedVoiceBuffer) {
      const voiceSrc = audioCtx.createBufferSource();
      voiceSrc.buffer = decodedVoiceBuffer;
      const voiceGain = audioCtx.createGain();
      voiceGain.gain.value = 1.0;
      voiceSrc.connect(voiceGain);
      voiceGain.connect(audioDest);
      voiceSrc.start(audioCtx.currentTime + 0.1);
    }
    if (params.includeAmbientMusic) {
      startAmbientPad(audioCtx, audioDest, totalSec);
    }
  }

  const canvasStream = canvas.captureStream(24);
  const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
  const audioTracks = audioDest?.stream.getAudioTracks() ?? [];
  if (audioTracks.length > 0) {
    tracks.push(...audioTracks);
  }
  const combinedStream = new MediaStream(tracks);

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 2_200_000,
    ...(audioTracks.length > 0 ? { audioBitsPerSecond: 128_000 } : {}),
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const stoppedPromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  recorder.start(250);

  const fps = 24;
  const totalFramesPerSlide = Math.max(24, Math.round(effectiveSlideSec * fps));
  const totalFrames = params.slides.length * totalFramesPerSlide;
  let frameCounter = 0;

  for (let sIdx = 0; sIdx < params.slides.length; sIdx++) {
    const slide = params.slides[sIdx];
    const img = loadedImages[sIdx];

    for (let f = 0; f < totalFramesPerSlide; f++) {
      ctx.fillStyle = params.backgroundColor || '#0F766E';
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.fillRect(48, 48, width - 96, height - 150);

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

      const textMaxW = img ? width - 460 : width - 152;
      if (img) {
        const imgW = params.aspect === 'landscape' ? 320 : 240;
        const imgH = params.aspect === 'landscape' ? 320 : 240;
        ctx.drawImage(img, width - imgW - 76, 148, imgW, imgH);
      }

      ctx.textAlign = langMeta.isRtl ? 'right' : 'left';
      const anchorX = langMeta.isRtl ? width - 76 : 76;

      ctx.fillStyle = '#0F172A';
      ctx.font = `bold ${params.aspect === 'landscape' ? 38 : 34}px ${langMeta.fontFamily}`;
      const nextY = wrapCanvasText(ctx, slide.headline, anchorX, 182, textMaxW, 48, 4);

      ctx.fillStyle = '#334155';
      ctx.font = `400 25px ${langMeta.fontFamily}`;
      wrapCanvasText(ctx, slide.body, anchorX, nextY + 18, textMaxW, 36, 7);

      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(76, height - 170, width - 152, 46);
      ctx.fillStyle = '#0F172A';
      ctx.font = `bold 21px ${langMeta.fontFamily}`;
      ctx.textAlign = 'left';
      ctx.fillText(slide.footer.slice(0, 78), 92, height - 140);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(0, height - 92, width, 92);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 22px ${langMeta.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.fillText(slide.subtitle.slice(0, 88), width / 2, height - 38);

      const pct = Math.round(((frameCounter + 1) / totalFrames) * 100);
      ctx.fillStyle = '#14B8A6';
      ctx.fillRect(0, height - 6, (width * pct) / 100, 6);

      frameCounter += 1;
      if (f % 8 === 0) params.onProgress(pct);
      await new Promise((r) => setTimeout(r, 1000 / fps));
    }
  }

  recorder.stop();
  const blob = await stoppedPromise;
  if (audioCtx) {
    await audioCtx.close().catch(() => {});
  }
  params.onProgress(100);
  return { blob, ext, hasAudio: audioTracks.length > 0 };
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
