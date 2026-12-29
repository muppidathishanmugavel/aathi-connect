// Supabase Edge Function: AI Podcast Studio (Groq Script/Translation + Modular Multi-Voice TTS)
// Reuses _shared/aiRouter.ts (Groq primary + Gemini fallback) and server secrets cleanly.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  loadAiSettings,
  parseJsonSafe,
  resolveProviderKeys,
  runStructuredAiTask,
} from '../_shared/aiRouter.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const LANGUAGE_MAP: Record<string, { name: string; script: string; googleCode?: string; rtl?: boolean }> = {
  en: { name: 'English (India)', script: 'Latin', googleCode: 'en-IN' },
  ta: { name: 'Tamil (தமிழ்)', script: 'Tamil', googleCode: 'ta-IN' },
  hi: { name: 'Hindi (हिन्दी)', script: 'Devanagari', googleCode: 'hi-IN' },
  ml: { name: 'Malayalam (മലയാളം)', script: 'Malayalam', googleCode: 'ml-IN' },
  te: { name: 'Telugu (తెలుగు)', script: 'Telugu', googleCode: 'te-IN' },
  kn: { name: 'Kannada (ಕನ್ನಡ)', script: 'Kannada', googleCode: 'kn-IN' },
  bn: { name: 'Bengali (বাংলা)', script: 'Bengali', googleCode: 'bn-IN' },
  mr: { name: 'Marathi (मराठी)', script: 'Devanagari', googleCode: 'mr-IN' },
  gu: { name: 'Gujarati (ગુજરાતી)', script: 'Gujarati', googleCode: 'gu-IN' },
  pa: { name: 'Punjabi (ਪੰਜਾਬੀ)', script: 'Gurmukhi', googleCode: 'pa-IN' },
  or: { name: 'Odia (ଓଡ଼ିଆ)', script: 'Odia' },
  as: { name: 'Assamese (অসমীয়া)', script: 'Bengali-Assamese' },
  ur: { name: 'Urdu (اردو)', script: 'Perso-Arabic', rtl: true },
  ks: { name: 'Kashmiri (کٲشُر / कॉशुर)', script: 'Perso-Arabic or Devanagari', rtl: true },
  sd: { name: 'Sindhi (سنڌي / सिन्धी)', script: 'Perso-Arabic or Devanagari', rtl: true },
  ne: { name: 'Nepali (नेपाली)', script: 'Devanagari' },
  kok: { name: 'Konkani (कोंकणी)', script: 'Devanagari' },
  mai: { name: 'Maithili (मैथिली)', script: 'Devanagari' },
  sa: { name: 'Sanskrit (संस्कृतम्)', script: 'Devanagari' },
  doi: { name: 'Dogri (डोगरी)', script: 'Devanagari' },
  mni: { name: 'Manipuri / Meitei (ꯃꯩꯇꯩꯂꯣꯟ)', script: 'Meitei Mayek' },
  brx: { name: 'Bodo (बड़ो)', script: 'Devanagari' },
  sat: { name: 'Santali (ᱥᱟᱱᱛᱟᱲᱤ)', script: 'Ol Chiki' },
};

const DURATION_TARGET_WORDS: Record<string, { label: string; words: string; turns: string }> = {
  '30s': { label: '30 seconds', words: '65-85', turns: '3-4' },
  '60s': { label: '60 seconds', words: '125-155', turns: '5-6' },
  '90s': { label: '90 seconds', words: '185-225', turns: '7-9' },
  '2m': { label: '2 minutes', words: '250-300', turns: '8-10' },
  '3m': { label: '3 minutes', words: '380-450', turns: '10-12' },
  '5m': { label: '5 minutes', words: '620-720', turns: '12-16' },
};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatIsoDateForSpeech(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const month = MONTH_NAMES[Number(m[2]) - 1] ?? m[2];
  return `${Number(m[3])} ${month} ${m[1]}`;
}

function cleanSpokenText(
  raw: string,
  langCode: string,
  pronunciationMap?: Record<string, string>,
): string {
  const isTa = langCode === 'ta';
  let out = raw
    .replace(/(?:https?:\/\/)?t\.me\/[A-Za-z0-9_]+/gi, isTa ? 'நமது டெலிகிராம் சேனல்' : 'our Aathi Connect Telegram channel')
    .replace(/https?:\/\/[^\s)>"']+/gi, isTa ? 'விளக்கத்தில் உள்ள அதிகாரப்பூர்வ இணைப்பு' : 'the official link in the description')
    .replace(/\bwww\.[^\s)>"']+/gi, isTa ? 'விளக்கத்தில் உள்ள அதிகாரப்பூர்வ இணையதளம்' : 'the official website in the description')
    .replace(/(^|\s)#\S+/g, ' ')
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

  if (pronunciationMap) {
    for (const [term, spoken] of Object.entries(pronunciationMap)) {
      if (!term.trim() || !spoken.trim()) continue;
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), spoken);
    }
  }
  return out;
}

function base64ToUint8Array(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk);
    bin += String.fromCharCode(...slice);
  }
  return btoa(bin);
}

async function synthesizeGeminiSingleTurn(params: {
  geminiKey: string;
  voiceName: string;
  text: string;
  langName: string;
  styleNote: string;
}): Promise<{ pcm: Uint8Array; sampleRate: number; model: string }> {
  const ttsModels = ['gemini-2.5-flash-preview-tts', 'gemini-2.5-flash-tts'];
  const prompt = `Audio Style Direction: Speak naturally as a warm, engaging Indian podcast presenter in ${params.langName}. ${params.styleNote}. Keep conversational intonation and natural pacing; never sound robotic or spell punctuation.\n\n${params.text}`;

  let lastErr = 'Gemini TTS unavailable';
  for (const model of ttsModels) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': params.geminiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: params.voiceName } },
            },
          },
        }),
      },
    );
    if (res.ok) {
      const json = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> };
        }>;
      };
      const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (part?.inlineData?.data) {
        const mime = part.inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000';
        const m = mime.match(/rate=(\d+)/i);
        const sampleRate = m ? Number(m[1]) || 24000 : 24000;
        return {
          pcm: base64ToUint8Array(part.inlineData.data),
          sampleRate,
          model,
        };
      }
      lastErr = `${model} returned empty audio payload`;
      break;
    }
    const errTxt = await res.text();
    lastErr = `Gemini TTS HTTP ${res.status} (${model}): ${errTxt.slice(0, 200)}`;
    if (res.status !== 404) break;
  }
  throw new Error(lastErr);
}

async function synthesizeGoogleCloudSingleTurn(params: {
  apiKey: string;
  languageCodeBcp47: string;
  voiceGender: string;
  text: string;
  speakingRate?: number;
  pitch?: number;
}): Promise<{ pcm: Uint8Array; sampleRate: number; model: string }> {
  const ssmlGender = params.voiceGender === 'male' ? 'MALE' : 'FEMALE';
  const res = await fetch(
    `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(params.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: { text: params.text },
        voice: { languageCode: params.languageCodeBcp47, ssmlGender },
        audioConfig: {
          audioEncoding: 'LINEAR16',
          sampleRateHertz: 24000,
          speakingRate: params.speakingRate ?? 1.0,
          pitch: ((params.pitch ?? 1.0) - 1.0) * 6,
        },
      }),
    },
  );
  const json = (await res.json()) as { audioContent?: string; error?: { message?: string } };
  if (!res.ok || !json.audioContent) {
    throw new Error(json?.error?.message || `Google Cloud TTS HTTP ${res.status}`);
  }
  const bytes = base64ToUint8Array(json.audioContent);
  // Strip 44-byte RIFF/WAV header if present to concatenate clean raw PCM frames
  const pcm = bytes.length > 44 && bytes[0] === 0x52 && bytes[1] === 0x49 ? bytes.subarray(44) : bytes;
  return { pcm, sampleRate: 24000, model: 'google-cloud-tts' };
}

interface PodcastStudioPayload {
  action: 'provider_status' | 'generate_script' | 'regenerate_line' | 'translate_script' | 'generate_voice';
  format?: 'single_presenter' | 'two_presenter';
  durationPreset?: '30s' | '60s' | '90s' | '2m' | '3m' | '5m' | 'custom';
  customDurationSec?: number;
  languageCode?: string;
  targetLanguage?: string;
  shortFormMode?: boolean;
  presenter1Name?: string;
  presenter1Voice?: string;
  presenter2Name?: string;
  presenter2Voice?: string;
  input?: {
    topic?: string;
    announcementTitle?: string;
    fullInformation?: string;
    sourceUrl?: string;
    applicationUrl?: string;
    deadline?: string;
    contactDetails?: string;
    importantInfo?: string;
    additionalInstructions?: string;
    locationLabel?: string;
    category?: string;
  };
  script?: Record<string, unknown>;
  turnIndex?: number;
  instruction?: string;
  turns?: Array<{
    speakerName: string;
    voiceGender?: string;
    voiceId?: string;
    text: string;
  }>;
  ttsProvider?: 'gemini_tts' | 'google_cloud_tts' | 'browser_preview' | 'user_upload';
  pauseMs?: number;
  voiceSpeed?: number;
  voicePitch?: number;
  pronunciationMap?: Record<string, string>;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const serviceClient = createClient(supabaseUrl, serviceRoleKey || supabaseAnonKey);

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: 'UNAUTHORIZED' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, is_active')
      .eq('id', userData.user.id)
      .single();

    if (!profile || profile.role !== 'admin' || !profile.is_active) {
      return new Response(JSON.stringify({ error: 'ADMIN_ROLE_REQUIRED' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = (await req.json()) as PodcastStudioPayload;
    const settings = await loadAiSettings(serviceClient);
    const keys = await resolveProviderKeys(serviceClient);
    const googleCloudTtsKey = (Deno.env.get('GOOGLE_CLOUD_TTS_KEY') ?? '').trim();

    if (body.action === 'provider_status') {
      return new Response(
        JSON.stringify({
          scriptAi: {
            groqConfigured: Boolean(keys.groqKey),
            geminiConfigured: Boolean(keys.geminiKey),
            primaryProvider: settings.primary_provider,
            model: settings.content_model,
          },
          ttsProviders: {
            gemini_tts: {
              available: Boolean(keys.geminiKey),
              tier: 'free_tier_limited',
              note: keys.geminiKey
                ? 'Configured via server GEMINI_API_KEY (natural multi-voice Indian English, Tamil, Hindi & regional speech)'
                : 'Requires GEMINI_API_KEY in Supabase Secrets.',
            },
            google_cloud_tts: {
              available: Boolean(googleCloudTtsKey),
              tier: 'free_tier_limited',
              note: googleCloudTtsKey
                ? 'Google Cloud Text-to-Speech API configured'
                : 'Optional: set GOOGLE_CLOUD_TTS_KEY in Supabase Secrets if using Google Cloud TTS.',
            },
            browser_preview: {
              available: true,
              tier: 'free',
              note: 'Built-in browser SpeechSynthesis for zero-cost quick script previews.',
            },
            user_upload: {
              available: true,
              tier: 'free',
              note: 'Upload or record your own voice audio anytime as a 100% free fallback.',
            },
          },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const langCode = body.languageCode || 'en';
    const langMeta = LANGUAGE_MAP[langCode] ?? { name: langCode, script: 'Unicode' };
    const format = body.format === 'single_presenter' ? 'single_presenter' : 'two_presenter';
    const durKey = body.durationPreset || '90s';
    const durSpec =
      durKey === 'custom' && body.customDurationSec
        ? {
            label: `${body.customDurationSec} seconds`,
            words: `${Math.max(40, Math.round(body.customDurationSec * 2.1))}-${Math.max(70, Math.round(body.customDurationSec * 2.5))}`,
            turns: body.customDurationSec <= 45 ? '3-4' : body.customDurationSec <= 120 ? '6-9' : '10-14',
          }
        : DURATION_TARGET_WORDS[durKey] ?? DURATION_TARGET_WORDS['90s'];

    // ------------------------------------------------------------------------
    // Action: generate_script (Groq primary + Gemini fallback)
    // ------------------------------------------------------------------------
    if (body.action === 'generate_script') {
      const p1Name = (body.presenter1Name || (format === 'single_presenter' ? 'Aathi' : 'Arjun')).trim();
      const p2Name = (body.presenter2Name || 'Divya').trim();
      const input = body.input ?? {};

      const modeInstructions =
        format === 'single_presenter'
          ? `MODE A — SINGLE-PERSON PODCAST (${p1Name}, Host):
Follow this exact 10-beat flow smoothly in natural spoken narration (do NOT print section numbers or headers):
1. Welcome introduction (Aathi Connect greeting).
2. Attention-grabbing opening hook.
3. Explain the opportunity clearly.
4. Who can participate (only if stated).
5. Important details (only stated facts).
6. Application procedure (natural spoken instruction, NO raw URLs).
7. Deadline reminder (only if stated).
8. Contact information (spoken cleanly, only if stated).
9. Call-to-action (ask them to tap the official link in description/bio & join Aathi Connect Telegram channel via description link).
10. Aathi Connect closing ("Stay informed. Stay empowered. Stay connected with Aathi Connect." localized naturally into ${langMeta.name}).`
          : `MODE B — TWO-PERSON CONVERSATIONAL PODCAST (${p1Name} [Host, male] & ${p2Name} [Co-host, female]):
Follow this 11-beat natural conversation smoothly (NO labels or headings spoken):
1. ${p1Name} welcomes viewers warmly to Aathi Connect.
2. ${p2Name} introduces the topic with energy.
3. ${p1Name} asks an opening practical question.
4. ${p2Name} explains the core opportunity clearly.
5. ${p1Name} asks about eligibility.
6. ${p2Name} explains who can apply and key details (only stated facts).
7. ${p1Name} asks how viewers can apply.
8. ${p2Name} explains the application steps naturally without reading raw URLs.
9. Both presenters give a clear deadline reminder (omit deadline if none given).
10. ${p1Name} invites listeners to follow the Aathi Connect Telegram channel (refer to "our Telegram channel link in the description/bio", NEVER spell "t.me/..." aloud).
11. Warm sign-off & closing ("Stay informed. Stay empowered. Stay connected with Aathi Connect." in ${langMeta.name}).`;

      const prompt = `Generate a professional, warm, human-sounding AI Podcast package in ${langMeta.name} (${langMeta.script} script) for Aathi Connect Studio.
TARGET DURATION: ~${durSpec.label} (~${durSpec.words} spoken words across ${durSpec.turns} segments)${body.shortFormMode ? ' — PUNCHY SHORT-FORM REELS/SHORTS PACING' : ''}.

${modeInstructions}

CRITICAL ACCURACY & NATURAL SPEECH RULES:
1. NEVER invent dates, fees, eligibility, phone numbers, emails, or URLs not present in the input JSON. Simply skip missing fields gracefully — NEVER write "Not mentioned" or "Check notification".
2. Preserve all factual dates, amounts, phone numbers, and official names accurately.
3. Inside presenters[].dialogue spoken lines: NEVER put raw URLs (http/https/www/t.me), field labels ("Title:", "Location:", "Date:", "Deadline:"), hashtags, emojis, or "...". Say "click the official link in the description" instead.
4. Inside instagram_caption, facebook_caption, and youtube_description: DO include the verbatim official application/source URL and our Telegram channel invite https://t.me/aathisidea (mention clickable link in @aathi_connect bio for Instagram).
5. Return STRICT JSON matching this exact structure:
{
  "podcast_title": string,
  "format": "${format}",
  "language": "${langCode}",
  "duration": "${durSpec.label}",
  "introduction": string,
  "presenters": [
    { "name": string, "role": "Host" | "Co-host", "voice": "male" | "female", "dialogue": string }
  ],
  "conclusion": string,
  "call_to_action": string,
  "closing": string,
  "youtube_title": string (<= 95 chars),
  "youtube_description": string,
  "instagram_caption": string,
  "facebook_caption": string,
  "hashtags": string[] (6-10 relevant tags with #),
  "seo_keywords": string[] (6-10 SEO phrases),
  "thumbnail_headline": string (short punchy 4-8 words for cover),
  "thumbnail_keywords": string,
  "short_version_summary": string,
  "long_version_summary": string
}

VERIFIED INPUT DATA:
${JSON.stringify(input, null, 2)}`;

      const aiRes = await runStructuredAiTask({
        serviceClient,
        purpose: 'content',
        prompt,
        temperature: 0.45,
        settings,
        keys,
      });

      const parsed = aiRes.parsedJson ?? parseJsonSafe(aiRes.rawText);
      const rawPresenters = Array.isArray(parsed.presenters) ? parsed.presenters : [];
      const cleanedPresenters = rawPresenters.map((p, idx) => {
        const obj = p as Record<string, unknown>;
        const dialogue = String(obj.dialogue ?? '').trim();
        const isHost2 = format === 'two_presenter' && idx % 2 === 1;
        return {
          name: String(obj.name ?? (isHost2 ? p2Name : p1Name)),
          role: String(obj.role ?? (isHost2 ? 'Co-host' : 'Host')),
          voice: (String(obj.voice ?? (isHost2 ? 'female' : format === 'single_presenter' ? 'female' : 'male')).toLowerCase() === 'male'
            ? 'male'
            : 'female') as 'male' | 'female',
          dialogue,
          spokenClean: cleanSpokenText(dialogue, langCode),
        };
      });

      return new Response(
        JSON.stringify({
          provider: aiRes.provider,
          usedFallback: aiRes.usedFallback,
          rateLimit: aiRes.rateLimit,
          data: {
            ...parsed,
            presenters: cleanedPresenters,
          },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ------------------------------------------------------------------------
    // Action: regenerate_line (Single dialogue turn rewrite without rebuilding whole script)
    // ------------------------------------------------------------------------
    if (body.action === 'regenerate_line') {
      const prompt = `Rewrite ONLY dialogue turn #${(body.turnIndex ?? 0) + 1} in ${langMeta.name} (${langMeta.script} script) to sound warmer, clearer, and more conversational.
RULES: Preserve all facts verbatim, NEVER invent details, NEVER put raw URLs or "Location:/Date:" labels in spoken speech.
Extra instruction: ${body.instruction || 'Make it engaging and natural.'}
Full script context JSON:
${JSON.stringify(body.script ?? {}, null, 2)}

Return STRICT JSON: { "dialogue": string }.`;

      const aiRes = await runStructuredAiTask({
        serviceClient,
        purpose: 'content',
        prompt,
        temperature: 0.5,
        settings,
        keys,
      });
      const parsed = aiRes.parsedJson ?? parseJsonSafe(aiRes.rawText);
      const dialogue = String(parsed.dialogue ?? '').trim();
      return new Response(
        JSON.stringify({
          provider: aiRes.provider,
          dialogue,
          spokenClean: cleanSpokenText(dialogue, langCode),
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ------------------------------------------------------------------------
    // Action: translate_script (23-language localization preserving factual accuracy)
    // ------------------------------------------------------------------------
    if (body.action === 'translate_script') {
      const targetCode = body.targetLanguage || 'ta';
      const targetMeta = LANGUAGE_MAP[targetCode] ?? { name: targetCode, script: 'Unicode' };
      const voiceSupportedOnGemini = Boolean(keys.geminiKey);
      const voiceSupportedOnGoogleCloud = Boolean(targetMeta.googleCode && googleCloudTtsKey);

      const prompt = `Translate this complete Aathi Connect podcast script & social captions into ${targetMeta.name} (${targetMeta.script} script${targetMeta.rtl ? ', RTL' : ''}).
RULES:
1. Preserve all dates, fees, contact phone numbers, URLs, official scheme names, and organisation names accurately.
2. In presenters[].dialogue spoken lines, keep conversational speech natural in ${targetMeta.name} and NEVER put raw URLs or field labels aloud.
3. Mark confidence ("high" | "needs_review" | "uncertain").
4. Return STRICT JSON with keys:
   podcast_title, closing, presenters (same array order with {name, role, voice, dialogue}),
   youtube_title, youtube_description, instagram_caption, facebook_caption, confidence, fallback_note (string or null).

SOURCE SCRIPT JSON:
${JSON.stringify(body.script ?? {}, null, 2)}`;

      const aiRes = await runStructuredAiTask({
        serviceClient,
        purpose: 'translation',
        prompt,
        temperature: 0.25,
        settings,
        keys,
      });
      const parsed = aiRes.parsedJson ?? parseJsonSafe(aiRes.rawText);
      const translatedPresenters = Array.isArray(parsed.presenters)
        ? parsed.presenters.map((item) => {
            const o = item as Record<string, unknown>;
            const dlg = String(o.dialogue ?? '').trim();
            return {
              ...o,
              dialogue: dlg,
              spokenClean: cleanSpokenText(dlg, targetCode),
            };
          })
        : [];

      return new Response(
        JSON.stringify({
          provider: aiRes.provider,
          targetLanguage: targetCode,
          voiceAvailable: voiceSupportedOnGemini || voiceSupportedOnGoogleCloud,
          voiceAvailabilityNote:
            voiceSupportedOnGemini
              ? `Gemini TTS multilingual synthesis supported for ${targetMeta.name}`
              : voiceSupportedOnGoogleCloud
                ? `Google Cloud TTS (${targetMeta.googleCode}) available`
                : `Cloud voice key not configured for ${targetMeta.name}; preview script or upload manual audio instead of substituting English audio.`,
          data: {
            ...parsed,
            presenters: translatedPresenters,
          },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ------------------------------------------------------------------------
    // Action: generate_voice (Segment-by-segment multi-voice synthesis + pause stitching)
    // ------------------------------------------------------------------------
    if (body.action === 'generate_voice') {
      const turns = body.turns ?? [];
      if (turns.length === 0) {
        return new Response(
          JSON.stringify({ error: 'NO_DIALOGUE_TURNS', message: 'Add at least one script turn before generating voice.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const requestedTts = body.ttsProvider || 'gemini_tts';
      const pauseMs = Math.max(0, Math.min(3000, Number(body.pauseMs ?? 420)));

      if (requestedTts === 'google_cloud_tts' && !googleCloudTtsKey) {
        return new Response(
          JSON.stringify({
            voiceUnavailable: true,
            provider: 'google_cloud_tts',
            message: 'GOOGLE_CLOUD_TTS_KEY is not configured in Supabase Secrets. Switch to Gemini TTS (free tier), Browser Preview, or User Audio Upload.',
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if ((requestedTts === 'gemini_tts' || !requestedTts) && !keys.geminiKey) {
        return new Response(
          JSON.stringify({
            voiceUnavailable: true,
            provider: 'gemini_tts',
            message: 'GEMINI_API_KEY is not configured in Supabase Secrets. Use Browser Preview or record/upload your voice audio cleanly.',
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const sampleRate = 24000;
      const bytesPerMs = (sampleRate * 2) / 1000; // 16-bit mono PCM = 48 bytes per ms
      const pauseBytes = Math.round(pauseMs * bytesPerMs);
      const silenceChunk = new Uint8Array(pauseBytes - (pauseBytes % 2));

      const pcmParts: Uint8Array[] = [];
      const segmentTimingsMs: Array<{ turnIndex: number; speakerName: string; startMs: number; endMs: number }> = [];
      let cursorMs = 0;
      let usedModel = 'gemini-tts';

      for (let i = 0; i < turns.length; i += 1) {
        const turn = turns[i];
        const spoken = cleanSpokenText(turn.text, langCode, body.pronunciationMap);
        if (!spoken) continue;

        const chosenVoice =
          turn.voiceId ||
          (turn.voiceGender === 'male'
            ? body.presenter1Voice || 'Puck'
            : body.presenter2Voice || 'Kore');

        const styleNote =
          turn.voiceGender === 'male'
            ? 'Warm, approachable male Indian presenter asking practical questions or greeting audience'
            : 'Clear, expressive, knowledgeable female Indian host explaining helpful details warmly';

        const seg =
          requestedTts === 'google_cloud_tts'
            ? await synthesizeGoogleCloudSingleTurn({
                apiKey: googleCloudTtsKey,
                languageCodeBcp47: langMeta.googleCode || 'en-IN',
                voiceGender: turn.voiceGender || 'female',
                text: spoken,
                speakingRate: body.voiceSpeed,
                pitch: body.voicePitch,
              })
            : await synthesizeGeminiSingleTurn({
                geminiKey: keys.geminiKey,
                voiceName: chosenVoice,
                text: spoken,
                langName: langMeta.name,
                styleNote,
              });
        usedModel = seg.model;

        const segDurationMs = Math.round(seg.pcm.byteLength / ((seg.sampleRate * 2) / 1000));
        const startMs = cursorMs;
        const endMs = cursorMs + segDurationMs;
        segmentTimingsMs.push({
          turnIndex: i,
          speakerName: turn.speakerName,
          startMs,
          endMs,
        });
        pcmParts.push(seg.pcm);
        cursorMs = endMs;

        if (i < turns.length - 1 && silenceChunk.byteLength > 0) {
          pcmParts.push(silenceChunk);
          cursorMs += Math.round(silenceChunk.byteLength / bytesPerMs);
        }
      }

      const totalBytes = pcmParts.reduce((acc, p) => acc + p.byteLength, 0);
      const combined = new Uint8Array(totalBytes);
      let offset = 0;
      for (const p of pcmParts) {
        combined.set(p, offset);
        offset += p.byteLength;
      }

      return new Response(
        JSON.stringify({
          provider: requestedTts === 'google_cloud_tts' ? usedModel : `gemini_tts:${usedModel}`,
          sampleRate,
          totalDurationMs: cursorMs,
          audioBase64: uint8ArrayToBase64(combined),
          audioMimeType: `audio/L16;codec=pcm;rate=${sampleRate}`,
          segmentTimingsMs,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    return new Response(JSON.stringify({ error: 'Invalid podcast-studio action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: 'PODCAST_STUDIO_ERROR',
        message: err instanceof Error ? err.message : 'Unknown podcast-studio error',
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
