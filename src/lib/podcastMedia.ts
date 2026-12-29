import { getLanguageMeta } from '../data/indianLanguages';
import type {
  PodcastDialogueLine,
  PodcastOutputFormat,
  PodcastProject,
} from '../types/podcast';
import type { LanguageCode } from '../types/studio';

export const PODCAST_OUTPUT_SPECS: Record<
  PodcastOutputFormat,
  { label: string; width: number; height: number; ratio: string }
> = {
  youtube_landscape: { label: 'YouTube Landscape (1920×1080)', width: 1920, height: 1080, ratio: '16:9' },
  youtube_shorts: { label: 'YouTube Shorts (1080×1920)', width: 1080, height: 1920, ratio: '9:16' },
  instagram_reels: { label: 'Instagram Reels (1080×1920)', width: 1080, height: 1920, ratio: '9:16' },
  facebook_video: { label: 'Facebook Video (1080×1920)', width: 1080, height: 1920, ratio: '9:16' },
  square_clip: { label: 'Square Podcast Clip (1080×1080)', width: 1080, height: 1080, ratio: '1:1' },
};

function formatSrtTime(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const hrs = Math.floor(safe / 3600000);
  const mins = Math.floor((safe % 3600000) / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const rem = safe % 1000;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(rem).padStart(3, '0')}`;
}

function formatVttTime(ms: number): string {
  return formatSrtTime(ms).replace(',', '.');
}

export function estimateTurnTimings(
  dialogues: PodcastDialogueLine[],
  pauseMs = 420,
  speed = 1.0,
): PodcastDialogueLine[] {
  let cursor = 0;
  return dialogues.map((d, idx) => {
    const words = d.dialogueText.trim().split(/\s+/).filter(Boolean).length;
    const estMs = Math.max(2600, Math.round((words / 2.35) * (1000 / Math.max(0.6, speed))));
    const startMs = cursor;
    const endMs = startMs + estMs;
    cursor = endMs + (idx < dialogues.length - 1 ? pauseMs : 0);
    return { ...d, startMs, endMs };
  });
}

export function buildSrtAndVttFromDialogues(dialogues: PodcastDialogueLine[]): {
  srtText: string;
  vttText: string;
} {
  const timed = dialogues.some((d) => d.endMs > d.startMs)
    ? dialogues
    : estimateTurnTimings(dialogues);

  const srtBlocks: string[] = [];
  const vttBlocks: string[] = ['WEBVTT', ''];

  timed.forEach((turn, idx) => {
    const text = turn.dialogueText.trim();
    if (!text) return;
    const sStart = formatSrtTime(turn.startMs);
    const sEnd = formatSrtTime(turn.endMs);
    const vStart = formatVttTime(turn.startMs);
    const vEnd = formatVttTime(turn.endMs);

    srtBlocks.push(`${idx + 1}\n${sStart} --> ${sEnd}\n${turn.speakerName}: ${text}\n`);
    vttBlocks.push(`${vStart} --> ${vEnd}\n${turn.speakerName}: ${text}\n`);
  });

  return {
    srtText: srtBlocks.join('\n').trim(),
    vttText: vttBlocks.join('\n').trim(),
  };
}

export function getPreferredPodcastVideoMime(withAudio: boolean): { mimeType: string; ext: 'mp4' | 'webm' } {
  const mp4Candidates = [
    'video/mp4;codecs="avc1.42E01E,mp4a.40.2"',
    'video/mp4',
  ];
  const webmCandidates = withAudio
    ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

  for (const m of mp4Candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) {
      return { mimeType: m, ext: 'mp4' };
    }
  }
  for (const m of webmCandidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) {
      return { mimeType: m, ext: 'webm' };
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

function loadImg(src?: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawWrappedText(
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
  let lines = 0;
  let curY = y;
  for (let i = 0; i < words.length; i += 1) {
    const next = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(next).width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
      lines += 1;
      if (lines >= maxLines - 1) {
        const rest = [line, ...words.slice(i + 1)].join(' ');
        ctx.fillText(rest.slice(0, 88) + (rest.length > 88 ? '…' : ''), x, curY);
        return curY + lineHeight;
      }
    } else {
      line = next;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

export async function renderPodcastVideoInBrowser(params: {
  project: PodcastProject;
  languageCode: LanguageCode;
  audioBlob: Blob | null;
  voiceVolume: number;
  voiceSpeed: number;
  onProgress: (pct: number) => void;
}): Promise<{ blob: Blob; ext: 'mp4' | 'webm'; mimeType: string; hasAudio: boolean }> {
  const spec = PODCAST_OUTPUT_SPECS[params.project.outputFormat] ?? PODCAST_OUTPUT_SPECS.youtube_landscape;
  // Render smoothly on mobile by keeping internal canvas <=1280px wide while keeping exact aspect ratio
  const scale = spec.width > 1280 ? 1280 / spec.width : 1;
  const width = Math.round(spec.width * scale);
  const height = Math.round(spec.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('HTML5 Canvas 2D unavailable.');

  const langMeta = getLanguageMeta(params.languageCode);
  const localized = params.project.translations[params.languageCode];
  const dialogues = localized?.dialogues?.length
    ? localized.dialogues
    : params.project.dialogues;
  const timedTurns = dialogues.some((d) => d.endMs > d.startMs)
    ? dialogues
    : estimateTurnTimings(dialogues, 420, params.voiceSpeed);

  const [logoImg, p1Img, p2Img, posterImg] = await Promise.all([
    loadImg('/aathi-logo.jpg'),
    loadImg(params.project.presenter1AvatarUrl),
    loadImg(params.project.presenter2AvatarUrl),
    loadImg(params.project.posterImageUrl),
  ]);

  let audioCtx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let audioSourceEl: HTMLAudioElement | null = null;
  let audioTracks: MediaStreamTrack[] = [];
  let totalDurationMs = timedTurns[timedTurns.length - 1]?.endMs ?? 12000;

  if (params.audioBlob) {
    const audioUrl = URL.createObjectURL(params.audioBlob);
    audioSourceEl = new Audio(audioUrl);
    audioSourceEl.playbackRate = Math.max(0.75, Math.min(1.4, params.voiceSpeed || 1));
    await new Promise<void>((resolve) => {
      if (!audioSourceEl) return resolve();
      const done = () => resolve();
      audioSourceEl.onloadedmetadata = done;
      audioSourceEl.onerror = done;
      setTimeout(done, 2500);
    });
    if (Number.isFinite(audioSourceEl.duration) && audioSourceEl.duration > 0.5) {
      totalDurationMs = Math.round(
        (audioSourceEl.duration * 1000) / Math.max(0.75, params.voiceSpeed || 1),
      );
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AudioCtx();
    const dest = audioCtx.createMediaStreamDestination();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 64;
    const gain = audioCtx.createGain();
    gain.gain.value = Math.max(0.2, Math.min(1.5, params.voiceVolume ?? 1));

    const mediaSrc = audioCtx.createMediaElementSource(audioSourceEl);
    mediaSrc.connect(gain);
    gain.connect(analyser);
    analyser.connect(dest);
    gain.connect(audioCtx.destination);
    audioTracks = dest.stream.getAudioTracks();
  }

  const stream = canvas.captureStream(24);
  const combined = new MediaStream([...stream.getVideoTracks(), ...audioTracks]);
  const formatPick = getPreferredPodcastVideoMime(audioTracks.length > 0);
  const recorder = new MediaRecorder(combined, { mimeType: formatPick.mimeType });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };
  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: formatPick.mimeType }));
  });

  const freqBins = new Uint8Array(analyser ? analyser.frequencyBinCount : 32);
  recorder.start(250);
  if (audioSourceEl && audioCtx) {
    if (audioCtx.state === 'suspended') await audioCtx.resume();
    await audioSourceEl.play().catch(() => {});
  }

  const fps = 15;
  const totalFrames = Math.max(30, Math.ceil((totalDurationMs / 1000) * fps));
  const titleText = localized?.translatedTitle || params.project.podcastTitle || params.project.announcementTitle;
  const footerLink = params.project.applicationUrl || params.project.sourceUrl || 't.me/aathisidea';

  for (let frame = 0; frame < totalFrames; frame += 1) {
    const elapsedMs = (frame / totalFrames) * totalDurationMs;
    const activeTurn =
      timedTurns.find((t) => elapsedMs >= t.startMs && elapsedMs <= t.endMs) ??
      timedTurns[Math.min(timedTurns.length - 1, Math.floor((frame / totalFrames) * timedTurns.length))];

    if (analyser) {
      analyser.getByteFrequencyData(freqBins);
    } else {
      for (let b = 0; b < freqBins.length; b += 1) {
        freqBins[b] = Math.round(70 + Math.abs(Math.sin(frame * 0.35 + b * 0.6)) * 110);
      }
    }

    // Background studio gradient
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, params.project.thumbnail.bgColor || '#0F172A');
    grad.addColorStop(1, params.project.thumbnail.primaryColor || '#0F766E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Header Bar + Branding
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(36, 28, width - 72, 68);
    if (logoImg) {
      ctx.drawImage(logoImg, 50, 38, 48, 48);
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold 24px ${langMeta.fontFamily}`;
    ctx.textAlign = 'left';
    ctx.fillText('AATHI CONNECT • AI PODCAST STUDIO', logoImg ? 112 : 54, 70);

    if (params.project.disclosesAiMedia) {
      ctx.font = '600 16px "Noto Sans", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#A7F3D0';
      ctx.fillText('AI-generated studio podcast • Verify details cleanly', width - 54, 68);
    }

    // Title Banner
    ctx.textAlign = 'center';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = `bold ${width >= 1000 ? 32 : 26}px ${langMeta.fontFamily}`;
    drawWrappedText(ctx, titleText, width / 2, 146, width - 120, 40, 2);

    // Visual Style Renderer (A: Studio | B: Talking Presenter | C: Explainer)
    const centerY = Math.round(height * 0.48);
    if (params.project.visualStyle === 'information_explainer' && posterImg) {
      const boxW = Math.min(width - 140, 560);
      const boxH = Math.min(height * 0.42, 420);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect((width - boxW) / 2 - 8, 200 - 8, boxW + 16, boxH + 16);
      ctx.drawImage(posterImg, (width - boxW) / 2, 200, boxW, boxH);
    } else if (params.project.visualStyle === 'talking_presenter' || params.project.format === 'single_presenter') {
      const radius = Math.min(width, height) * 0.14;
      const pulse = 8 + (freqBins[4] / 255) * 26;
      ctx.beginPath();
      ctx.arc(width / 2, centerY - 20, radius + pulse, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(width / 2, centerY - 20, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#1E293B';
      ctx.fill();
      if (p1Img) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(width / 2, centerY - 20, radius - 4, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(p1Img, width / 2 - radius, centerY - 20 - radius, radius * 2, radius * 2);
        ctx.restore();
      } else {
        ctx.fillStyle = '#F59E0B';
        ctx.font = 'bold 44px "Noto Sans", sans-serif';
        ctx.fillText(params.project.presenter1Name.slice(0, 1).toUpperCase(), width / 2, centerY - 6);
      }
      ctx.fillStyle = '#FDE68A';
      ctx.font = 'bold 22px "Noto Sans", sans-serif';
      ctx.fillText(`${params.project.presenter1Name} • Live Mic`, width / 2, centerY + radius + 34);
    } else {
      // STYLE A: Two-Presenter Podcast Studio
      const spacing = width >= 900 ? width * 0.23 : width * 0.25;
      const radius = Math.min(width, height) * 0.11;
      const speakers = [
        { name: params.project.presenter1Name, img: p1Img, cx: width / 2 - spacing, color: '#14B8A6' },
        { name: params.project.presenter2Name, img: p2Img, cx: width / 2 + spacing, color: '#818CF8' },
      ];
      for (const sp of speakers) {
        const isSpeaking =
          activeTurn?.speakerName?.toLowerCase() === sp.name.toLowerCase();
        const boost = isSpeaking ? 10 + (freqBins[3] / 255) * 24 : 0;

        ctx.beginPath();
        ctx.arc(sp.cx, centerY - 28, radius + boost, 0, Math.PI * 2);
        ctx.fillStyle = isSpeaking ? 'rgba(245, 158, 11, 0.35)' : 'rgba(255,255,255,0.08)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(sp.cx, centerY - 28, radius, 0, Math.PI * 2);
        ctx.fillStyle = sp.color;
        ctx.fill();
        if (sp.img) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(sp.cx, centerY - 28, radius - 4, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(sp.img, sp.cx - radius, centerY - 28 - radius, radius * 2, radius * 2);
          ctx.restore();
        } else {
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 42px "Noto Sans", sans-serif';
          ctx.fillText(sp.name.slice(0, 1).toUpperCase(), sp.cx, centerY - 14);
        }

        ctx.fillStyle = isSpeaking ? '#FCD34D' : '#CBD5E1';
        ctx.font = `bold 20px "Noto Sans", sans-serif`;
        ctx.fillText(isSpeaking ? `🎙 ${sp.name} (Speaking)` : sp.name, sp.cx, centerY + radius + 16);
      }
    }

    // Audio-driven animated frequency waveform
    const bars = 28;
    const waveW = Math.min(width - 160, 620);
    const startX = (width - waveW) / 2;
    const waveBaseY = height - 220;
    const step = waveW / bars;
    for (let b = 0; b < bars; b += 1) {
      const mag = freqBins[b % freqBins.length] / 255;
      const barH = Math.max(8, Math.round(mag * 56));
      ctx.fillStyle = b % 2 === 0 ? '#F59E0B' : '#2DD4BF';
      ctx.fillRect(startX + b * step, waveBaseY - barH / 2, Math.max(4, step * 0.62), barH);
    }

    // Action Link Pill
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(54, height - 178, width - 108, 40);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 18px "Noto Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Apply / Official Link: ${footerLink.slice(0, 72)}`, width / 2, height - 151);

    // Synchronized Subtitle Box
    ctx.fillStyle = 'rgba(2, 6, 23, 0.90)';
    ctx.fillRect(0, height - 122, width, 122);
    if (activeTurn) {
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `600 ${width >= 1000 ? 22 : 19}px ${langMeta.fontFamily}`;
      drawWrappedText(
        ctx,
        `${activeTurn.speakerName}: ${activeTurn.dialogueText}`,
        width / 2,
        height - 78,
        width - 100,
        28,
        2,
      );
    }

    // Bottom progress line
    const pct = Math.round(((frame + 1) / totalFrames) * 100);
    ctx.fillStyle = '#14B8A6';
    ctx.fillRect(0, height - 6, (width * pct) / 100, 6);

    if (frame % 8 === 0) params.onProgress(pct);
    await new Promise((r) => setTimeout(r, 1000 / fps));
  }

  if (audioSourceEl) {
    audioSourceEl.pause();
    URL.revokeObjectURL(audioSourceEl.src);
  }
  recorder.stop();
  const blob = await stopped;
  if (audioCtx) await audioCtx.close().catch(() => {});
  params.onProgress(100);
  return { blob, ext: formatPick.ext, mimeType: formatPick.mimeType, hasAudio: audioTracks.length > 0 };
}

export function buildScriptTxtContent(project: PodcastProject, lang: LanguageCode): string {
  const tr = project.translations[lang];
  const title = tr?.translatedTitle || project.podcastTitle || project.announcementTitle;
  const turns = tr?.dialogues?.length ? tr.dialogues : project.dialogues;
  return [
    `AATHI CONNECT — AI PODCAST SCRIPT (${lang.toUpperCase()})`,
    `Title: ${title}`,
    `Format: ${project.format}`,
    `Duration Target: ${project.durationPreset}`,
    `Official Source: ${project.sourceUrl || 'N/A'}`,
    `Application Link: ${project.applicationUrl || 'N/A'}`,
    '',
    '--- DIALOGUE ---',
    ...turns.map((t) => `${t.speakerName} (${t.speakerRole}): ${t.dialogueText}`),
    '',
    `Closing: ${tr?.closing || project.closing}`,
    '',
    '--- YOUTUBE / SOCIAL ---',
    `YouTube Title: ${project.youtubeTitle}`,
    project.youtubeDescription,
    '',
    `Instagram: ${tr?.translatedIgCaption || project.instagramCaption}`,
    '',
    `Facebook: ${tr?.translatedFbCaption || project.facebookCaption}`,
    '',
    project.hashtags.join(' '),
  ].join('\n');
}
