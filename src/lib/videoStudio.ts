import { getLanguageMeta } from '../data/indianLanguages';
import type { LanguageCode } from '../types/studio';

export interface VideoRenderSlide {
  headline: string;
  body: string;
  footer: string;
  subtitle: string;
  speakerLabel?: string;
  imageDataUrl?: string;
}

export interface PodcastDialogueTurn {
  speaker: 'Arjun' | 'Divya' | 'Host';
  text: string;
}

/** Wraps raw 16-bit mono linear PCM base64 audio (from Gemini TTS) into a browser-playable WAV Blob. */
export function pcm16Base64ToWavBlob(base64Pcm: string, sampleRate = 24000): Blob {
  const binary = atob(base64Pcm);
  const pcmLen = binary.length;
  const header = new ArrayBuffer(44);
  const view = new DataView(header);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmLen, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM subchunk size
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, pcmLen, true);

  const pcmBytes = new Uint8Array(pcmLen);
  for (let i = 0; i < pcmLen; i++) {
    pcmBytes[i] = binary.charCodeAt(i);
  }

  return new Blob([header, pcmBytes], { type: 'audio/wav' });
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function formatIsoDateForSpeech(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const month = MONTH_NAMES[Number(m[2]) - 1] ?? m[2];
  return `${Number(m[3])} ${month} ${m[1]}`;
}

/** Cleans URLs, section labels, repeated punctuation, emojis, and markdown so voices never sound robotic or spell links aloud. */
export function sanitizeTextForSpeech(raw: string, langCode: LanguageCode = 'en'): string {
  const isTa = langCode === 'ta';
  return raw
    .replace(/(?:https?:\/\/)?t\.me\/[A-Za-z0-9_]+/gi, isTa ? 'நமது டெலிகிராம் சேனல்' : 'our Aathi Connect Telegram channel')
    .replace(/https?:\/\/[^\s)>"']+/gi, isTa ? 'விளக்கத்தில் உள்ள அதிகாரப்பூர்வ இணைப்பு' : 'the official link in the description')
    .replace(/\bwww\.[^\s)>"']+/gi, isTa ? 'விளக்கத்தில் உள்ள அதிகாரப்பூர்வ இணையதளம்' : 'the official website in the description')
    .replace(/#[A-Za-z0-9_\u0900-\u0DFF]+/g, ' ')
    .replace(/[*•▪►→←|#_~`]+/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(
      /\b(?:Title|Short Headline|Organisation|Organization|Category|Location|Region|Area|District|State|Date|Dates|Important Dates|Deadline|Last Date|Eligibility|Qualification|Age Limit|Fees|Fee|Benefit|Benefits|Official Source|Source|Application Link|Apply Link|Apply|Website|Link|Contact|Phone|Email|Note|Notes)\s*[:\-—]+/gi,
      ' ',
    )
    .replace(
      /(?:தலைப்பு|நிறுவனம்|வகை|இடம்|பகுதி|தேதி|முக்கிய தேதிகள்|கடைசி தேதி|தகுதி|கல்வித் தகுதி|வயது வரம்பு|கட்டணம்|பயன்|பயன்கள்|அதிகாரப்பூர்வ ஆதாரம்|இணைப்பு|விண்ணப்ப இணைப்பு|தொடர்பு)\s*[:\-—]+/g,
      ' ',
    )
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, (d) => formatIsoDateForSpeech(d))
    .replace(/([.,!?])[\s.,;:!?-]+/g, '$1 ')
    .replace(/\.{2,}/g, '. ')
    .replace(/,{2,}/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[,.;:\-–—\s]+/, '')
    .trim();
}

export function parsePodcastTranscriptTurns(
  raw: string,
  isSolo = false,
  langCode: LanguageCode = 'en',
): PodcastDialogueTurn[] {
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, idx) => {
      if (isSolo) {
        return {
          speaker: 'Host' as const,
          text: sanitizeTextForSpeech(line.replace(/^(?:Host|Arjun|Divya)\s*:\s*/i, ''), langCode),
        };
      }
      const m = line.match(/^(Arjun|Divya|Host)\s*:\s*(.+)$/i);
      if (m) {
        const lower = m[1].toLowerCase();
        return {
          speaker: (lower === 'divya' ? 'Divya' : lower === 'host' ? 'Host' : 'Arjun') as PodcastDialogueTurn['speaker'],
          text: sanitizeTextForSpeech(m[2], langCode),
        };
      }
      return {
        speaker: (idx % 2 === 0 ? 'Arjun' : 'Divya') as PodcastDialogueTurn['speaker'],
        text: sanitizeTextForSpeech(line, langCode),
      };
    })
    .filter((t) => t.text.length > 0);
}

export function createLocalPodcastFallbackTurns(params: {
  title: string;
  organisation: string;
  details: string;
  eligibility: string;
  deadline: string;
  applyUrl: string;
  lang: LanguageCode;
  podcastFormat?: 'two_host' | 'solo';
}): PodcastDialogueTurn[] {
  const cleanTitle = sanitizeTextForSpeech(params.title, params.lang);
  const cleanOrg = sanitizeTextForSpeech(params.organisation, params.lang);
  const cleanDetails = sanitizeTextForSpeech(params.details, params.lang).slice(0, 175);
  const cleanElig = sanitizeTextForSpeech(params.eligibility, params.lang);
  const spokenDeadline = params.deadline ? formatIsoDateForSpeech(sanitizeTextForSpeech(params.deadline, params.lang)) : '';

  if (params.podcastFormat === 'solo') {
    if (params.lang === 'ta') {
      const segments: PodcastDialogueTurn[] = [
        {
          speaker: 'Host',
          text: `வணக்கம் நண்பர்களே! இன்று நாம் பார்க்கவிருக்கும் முக்கியமான வாய்ப்பு ${cleanTitle}.`,
        },
        {
          speaker: 'Host',
          text: `${cleanOrg ? `இதை ${cleanOrg} அறிவித்துள்ளது. ` : ''}${cleanDetails}`,
        },
      ];
      if (cleanElig || spokenDeadline) {
        segments.push({
          speaker: 'Host',
          text: [
            cleanElig ? `${cleanElig} உள்ளவர்கள் இதில் கலந்துகொள்ளலாம்.` : '',
            spokenDeadline ? `${spokenDeadline} தேதிக்குள் விண்ணப்பித்து விடுங்கள்.` : '',
          ]
            .filter(Boolean)
            .join(' '),
        });
      }
      segments.push({
        speaker: 'Host',
        text: 'விண்ணப்பிப்பதற்கான அதிகாரப்பூர்வ லிங்க் கீழே உள்ள விளக்கத்தில் கொடுக்கப்பட்டுள்ளது. இதுபோன்ற பயனுள்ள தகவல்களுக்கு நமது டெலிகிராம் சேனலிலும் இணையுங்கள்.',
      });
      return segments;
    }
    const segments: PodcastDialogueTurn[] = [
      {
        speaker: 'Host',
        text: `Hello everyone! Here is an important update you shouldn't miss about ${cleanTitle}.`,
      },
      {
        speaker: 'Host',
        text: `${cleanOrg ? `Shared by ${cleanOrg}, ` : ''}${cleanDetails}`,
      },
    ];
    if (cleanElig || spokenDeadline) {
      segments.push({
        speaker: 'Host',
        text: [
          cleanElig ? `If you meet ${cleanElig}, you can apply right away.` : '',
          spokenDeadline ? `Make sure to submit your application before ${spokenDeadline}.` : '',
        ]
          .filter(Boolean)
          .join(' '),
      });
    }
    segments.push({
      speaker: 'Host',
      text: 'Just tap the official link in the description or bio to apply, and join our Aathi Connect Telegram channel for verified updates.',
    });
    return segments;
  }

  if (params.lang === 'ta') {
    const turns: PodcastDialogueTurn[] = [
      {
        speaker: 'Arjun',
        text: `வணக்கம் நேயர்களே! இன்று ${cleanTitle} பற்றித் தெரிந்துகொள்ளப் போகிறோம்.`,
      },
      {
        speaker: 'Divya',
        text: `${cleanOrg ? `ஆமாம் அர்ஜுன், இதை ${cleanOrg} அறிவித்துள்ளது. ` : ''}${cleanDetails}`,
      },
    ];
    if (cleanElig || spokenDeadline) {
      turns.push(
        {
          speaker: 'Arjun',
          text: 'இதற்கு யார் விண்ணப்பிக்கலாம், கடைசி தேதி என்ன?',
        },
        {
          speaker: 'Divya',
          text: [
            cleanElig ? `${cleanElig} உள்ளவர்கள் விண்ணப்பிக்கலாம்.` : '',
            spokenDeadline ? `விண்ணப்பிக்க கடைசி தேதி ${spokenDeadline}.` : '',
          ]
            .filter(Boolean)
            .join(' '),
        },
      );
    }
    turns.push(
      {
        speaker: 'Arjun',
        text: 'விண்ணப்பிக்க விரும்புவோர் லிங்கை எங்கே பார்ப்பது?',
      },
      {
        speaker: 'Divya',
        text: 'கீழே உள்ள விளக்கத்தில் அதிகாரப்பூர்வ லிங்க் உள்ளது, அதை கிளிக் செய்து விண்ணப்பிக்கலாம். மேலும் இதுபோன்ற தகவல்களுக்கு நமது டெலிகிராம் சேனலில் இணையுங்கள்!',
      },
    );
    return turns;
  }

  const turns: PodcastDialogueTurn[] = [
    {
      speaker: 'Arjun',
      text: `Hey everyone, welcome back! Today we are talking about ${cleanTitle}.`,
    },
    {
      speaker: 'Divya',
      text: `${cleanOrg ? `This opportunity comes from ${cleanOrg}. ` : ''}${cleanDetails}`,
    },
  ];
  if (cleanElig || spokenDeadline) {
    turns.push(
      {
        speaker: 'Arjun',
        text: 'That sounds really useful! Who can apply and when does it close?',
      },
      {
        speaker: 'Divya',
        text: [
          cleanElig ? `Anyone with ${cleanElig} is eligible.` : '',
          spokenDeadline ? `Applications stay open until ${spokenDeadline}.` : '',
        ]
          .filter(Boolean)
          .join(' '),
      },
    );
  }
  turns.push(
    {
      speaker: 'Arjun',
      text: 'And where do listeners go to apply directly?',
    },
    {
      speaker: 'Divya',
      text: 'Just click the official link in the description or bio, and follow our Aathi Connect Telegram channel for verified daily alerts!',
    },
  );
  return turns;
}

export type AmbientPreset = 'none' | 'warm_pad' | 'calm_chime';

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

function scheduleAmbientBed(
  audioCtx: AudioContext,
  dest: MediaStreamAudioDestinationNode,
  totalSec: number,
  preset: AmbientPreset,
  hasVoiceover: boolean,
) {
  if (preset === 'none') return;

  // Low-pass filter removes harsh upper harmonics so background stays soft & warm
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(480, audioCtx.currentTime);

  const masterGain = audioCtx.createGain();
  const targetLevel = hasVoiceover ? 0.028 : 0.048;
  masterGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
  masterGain.gain.exponentialRampToValueAtTime(targetLevel, audioCtx.currentTime + 1.0);
  masterGain.gain.setValueAtTime(
    targetLevel,
    Math.max(audioCtx.currentTime + 1.1, audioCtx.currentTime + totalSec - 1.0),
  );
  masterGain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + totalSec);

  filter.connect(masterGain);
  masterGain.connect(dest);

  if (preset === 'warm_pad') {
    // Soft evolving chord progression (Cadd9 -> Am7 -> Fmaj7 -> G6)
    const chords = [
      [130.81, 196.0, 293.66],
      [110.0, 164.81, 261.63],
      [174.61, 220.0, 329.63],
      [196.0, 246.94, 329.63],
    ];
    const stepSec = 2.5;
    for (let t = 0; t < totalSec; t += stepSec) {
      const chord = chords[Math.floor(t / stepSec) % chords.length];
      const dur = Math.min(stepSec + 0.4, totalSec - t + 0.2);
      for (const f of chord) {
        const osc = audioCtx.createOscillator();
        const noteGain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, audioCtx.currentTime + t);
        noteGain.gain.setValueAtTime(0.0001, audioCtx.currentTime + t);
        noteGain.gain.linearRampToValueAtTime(0.35, audioCtx.currentTime + t + 0.5);
        noteGain.gain.linearRampToValueAtTime(0.0001, audioCtx.currentTime + t + dur);
        osc.connect(noteGain);
        noteGain.connect(filter);
        osc.start(audioCtx.currentTime + t);
        osc.stop(audioCtx.currentTime + t + dur + 0.05);
      }
    }
  } else if (preset === 'calm_chime') {
    const notes = [261.63, 329.63, 392.0, 440.0, 392.0, 329.63];
    const interval = 1.6;
    for (let t = 0.2; t < totalSec - 0.5; t += interval) {
      const freq = notes[Math.floor(t / interval) % notes.length];
      const osc = audioCtx.createOscillator();
      const noteGain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime + t);
      noteGain.gain.setValueAtTime(0.0001, audioCtx.currentTime + t);
      noteGain.gain.linearRampToValueAtTime(0.4, audioCtx.currentTime + t + 0.08);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + t + 1.4);
      osc.connect(noteGain);
      noteGain.connect(filter);
      osc.start(audioCtx.currentTime + t);
      osc.stop(audioCtx.currentTime + t + 1.45);
    }
  }
}

export async function renderSlideshowVideoInBrowser(params: {
  slides: VideoRenderSlide[];
  slideDurationSec: number;
  backgroundColor: string;
  languageCode: LanguageCode;
  aspect: 'landscape' | 'portrait';
  disclosesAiMedia: boolean;
  voiceoverBlob?: Blob | null;
  ambientPreset?: AmbientPreset;
  onProgress: (pct: number) => void;
}): Promise<{ blob: Blob; ext: 'mp4' | 'webm'; hasAudio: boolean }> {
  const preset = params.ambientPreset ?? 'none';
  const wantsAudio = Boolean(params.voiceoverBlob || preset !== 'none');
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
    scheduleAmbientBed(audioCtx, audioDest, totalSec, preset, Boolean(decodedVoiceBuffer));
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

      let headlineStartY = 182;
      if (slide.speakerLabel) {
        const isHostB = slide.speakerLabel.toLowerCase().includes('divya');
        ctx.fillStyle = isHostB ? '#4338CA' : '#0F766E';
        ctx.fillRect(76, 134, 240, 38);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 20px "Noto Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(slide.speakerLabel, 92, 160);
        ctx.textAlign = langMeta.isRtl ? 'right' : 'left';
        headlineStartY = 216;
      }

      ctx.fillStyle = '#0F172A';
      ctx.font = `bold ${params.aspect === 'landscape' ? 38 : 34}px ${langMeta.fontFamily}`;
      const nextY = wrapCanvasText(ctx, slide.headline, anchorX, headlineStartY, textMaxW, 48, 3);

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

export function previewWebSpeech(options: {
  text: string;
  langCode: LanguageCode;
  voiceURI?: string;
  rate?: number;
  pitch?: number;
}): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  window.speechSynthesis.cancel();
  const cleanedText = sanitizeTextForSpeech(options.text, options.langCode);
  const utter = new SpeechSynthesisUtterance(cleanedText);
  utter.lang = `${options.langCode}-IN`;
  utter.rate = options.rate ?? 0.95;
  utter.pitch = options.pitch ?? 1.0;

  if (options.voiceURI) {
    const match = window.speechSynthesis.getVoices().find((v) => v.voiceURI === options.voiceURI);
    if (match) utter.voice = match;
  }
  window.speechSynthesis.speak(utter);
  return true;
}
