// Supabase Edge Function: Modular Groq (Primary) + Gemini (Fallback) AI Content,
// 23-Language Translation, Vision OCR, Podcast Script/TTS & Provider Management Gateway.
// Secrets live strictly server-side (Edge Function env vars or encrypted server_provider_secrets).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { encryptSecret, maskSecret } from '../_shared/crypto.ts';
import {
  listGroqModels,
  loadAiSettings,
  orderGroqCandidates,
  parseJsonSafe,
  resolveProviderKeys,
  runStructuredAiTask,
} from '../_shared/aiRouter.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const LANGUAGE_MAP: Record<string, { name: string; script: string; rtl?: boolean }> = {
  en: { name: 'English', script: 'Latin' },
  ta: { name: 'Tamil (தமிழ்)', script: 'Tamil' },
  hi: { name: 'Hindi (हिन्दी)', script: 'Devanagari' },
  ml: { name: 'Malayalam (മലയാളം)', script: 'Malayalam' },
  te: { name: 'Telugu (తెలుగు)', script: 'Telugu' },
  kn: { name: 'Kannada (ಕನ್ನಡ)', script: 'Kannada' },
  bn: { name: 'Bengali (বাংলা)', script: 'Bengali' },
  mr: { name: 'Marathi (मराठी)', script: 'Devanagari' },
  gu: { name: 'Gujarati (ગુજરાતી)', script: 'Gujarati' },
  pa: { name: 'Punjabi (ਪੰਜਾਬੀ)', script: 'Gurmukhi' },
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

interface GenerateRequest {
  mode?:
    | 'generate'
    | 'translate'
    | 'parse_raw'
    | 'extract_url'
    | 'podcast'
    | 'vision_extract'
    | 'recommend_hashtags'
    | 'get_provider_status'
    | 'save_provider_key'
    | 'list_groq_models'
    | 'test_groq';
  opportunity?: Record<string, unknown>;
  sourceContent?: Record<string, unknown>;
  rawText?: string;
  referenceUrl?: string;
  imageDataUrl?: string;
  customTranscript?: string;
  podcastFormat?: 'two_host' | 'solo';
  voiceA?: string;
  voiceB?: string;
  sourceLanguage?: string;
  targetLanguage?: string;
  writingStyle?: string;
  locationLabel?: string;
  providerName?: 'groq' | 'gemini';
  apiKey?: string;
  modelToTest?: string;
}

interface PodcastTurn {
  speaker: 'Arjun' | 'Divya' | 'Host';
  text: string;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatIsoDateForSpeech(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const monthIdx = Number(m[2]) - 1;
  const month = MONTH_NAMES[monthIdx] ?? m[2];
  return `${Number(m[3])} ${month} ${m[1]}`;
}

function sanitizeSpokenSpeechLine(line: string, langCode: string): string {
  const isTa = langCode === 'ta';
  let out = line
    // Replace Telegram channel links before generic URL replacement
    .replace(/(?:https?:\/\/)?t\.me\/[A-Za-z0-9_]+/gi, isTa ? 'நமது டெலிகிராம் சேனல்' : 'our Aathi Connect Telegram channel')
    // Replace website URLs so TTS never spells letters/slashes
    .replace(/https?:\/\/[^\s)>"']+/gi, isTa ? 'விளக்கத்தில் உள்ள அதிகாரப்பூர்வ இணைப்பு' : 'the official link in the description')
    .replace(/\bwww\.[^\s)>"']+/gi, isTa ? 'விளக்கத்தில் உள்ள அதிகாரப்பூர்வ இணையதளம்' : 'the official website in the description')
    // Remove hashtags & markdown/bullets/emojis
    .replace(/(^|\s)#\S+/g, ' ')
    .replace(/[*•▪►→←|#_~`]+/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    // Strip robotic field labels so TTS speaks flowing sentences cleanly
    .replace(
      /\b(?:Title|Short Headline|Organisation|Organization|Category|Location|Region|Area|District|State|Date|Dates|Important Dates|Deadline|Last Date|Eligibility|Qualification|Age Limit|Fees|Fee|Benefit|Benefits|Official Source|Source|Application Link|Apply Link|Apply|Website|Link|Contact|Phone|Email|Note|Notes)\s*[:\-—]+/gi,
      ' ',
    )
    .replace(
      /(?:தலைப்பு|நிறுவனம்|வகை|இடம்|பகுதி|தேதி|முக்கிய தேதிகள்|கடைசி தேதி|தகுதி|கல்வித் தகுதி|வயது வரம்பு|கட்டணம்|பயன்|பயன்கள்|அதிகாரப்பூர்வ ஆதாரம்|இணைப்பு|விண்ணப்ப இணைப்பு|தொடர்பு)\s*[:\-—]+/g,
      ' ',
    )
    // Convert YYYY-MM-DD dates into spoken dates
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, (d) => formatIsoDateForSpeech(d))
    // Clean repeated dots/commas/dashes like "location,...., date.,,,,,..."
    .replace(/([.,!?])[\s.,;:!?-]+/g, '$1 ')
    .replace(/\.{2,}/g, '. ')
    .replace(/,{2,}/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  out = out.replace(/^[,.;:\-–—\s]+/, '').trim();
  return out;
}

function normalizePodcastTurns(raw: string, isSolo = false, langCode = 'en'): PodcastTurn[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines
    .map((line, idx) => {
      if (isSolo) {
        const cleaned = sanitizeSpokenSpeechLine(line.replace(/^(?:Host|Arjun|Divya)\s*:\s*/i, ''), langCode);
        return { speaker: 'Host' as const, text: cleaned };
      }
      const m = line.match(/^(Arjun|Divya|Host)\s*:\s*(.+)$/i);
      if (m) {
        const lower = m[1].toLowerCase();
        const sp = lower === 'divya' ? 'Divya' : lower === 'host' ? 'Host' : 'Arjun';
        return { speaker: sp as PodcastTurn['speaker'], text: sanitizeSpokenSpeechLine(m[2], langCode) };
      }
      return {
        speaker: (idx % 2 === 0 ? 'Arjun' : 'Divya') as PodcastTurn['speaker'],
        text: sanitizeSpokenSpeechLine(line, langCode),
      };
    })
    .filter((t) => t.text.length > 0);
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

    const serviceClient = createClient(
      supabaseUrl,
      serviceRoleKey || supabaseAnonKey,
    );

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) {
      return new Response(
        JSON.stringify({
          error: 'UNAUTHORIZED',
          message: userError?.message ?? 'Invalid or expired user session. Please sign out and sign in again.',
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const { data: profile, error: profError } = await supabase
      .from('profiles')
      .select('role, is_active')
      .eq('id', userData.user.id)
      .single();

    if (profError || !profile || profile.role !== 'admin' || !profile.is_active) {
      return new Response(
        JSON.stringify({
          error: 'ADMIN_ROLE_REQUIRED',
          message: 'Active admin profile required to call AI generation.',
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const body = (await req.json()) as GenerateRequest;
    const mode = body.mode ?? 'generate';

    // ------------------------------------------------------------------------
    // Provider Configuration & Diagnostics Modes (Never exposes plaintext keys)
    // ------------------------------------------------------------------------
    if (mode === 'get_provider_status') {
      const settings = await loadAiSettings(serviceClient);
      const keys = await resolveProviderKeys(serviceClient);
      return new Response(
        JSON.stringify({
          settings,
          keys: {
            groqConfigured: Boolean(keys.groqKey),
            groqSource: keys.groqSource,
            groqHint: keys.groqHint,
            geminiConfigured: Boolean(keys.geminiKey),
            geminiSource: keys.geminiSource,
            geminiHint: keys.geminiHint,
          },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (mode === 'save_provider_key') {
      if (!serviceRoleKey) {
        return new Response(
          JSON.stringify({
            error: 'SERVICE_ROLE_MISSING',
            message: 'SUPABASE_SERVICE_ROLE_KEY is required to encrypt provider keys server-side. Alternatively run npx supabase secrets set GROQ_API_KEY=...',
          }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
      const providerName = body.providerName === 'gemini' ? 'gemini' : 'groq';
      const secretKey = providerName === 'gemini' ? 'GEMINI_API_KEY' : 'GROQ_API_KEY';
      const trimmed = (body.apiKey ?? '').trim();

      if (!trimmed) {
        await serviceClient
          .from('server_provider_secrets')
          .delete()
          .eq('secret_key', secretKey);
        return new Response(
          JSON.stringify({ saved: true, cleared: true, secretKey }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const encryptedValue = await encryptSecret(trimmed);
      const { error: upsertErr } = await serviceClient
        .from('server_provider_secrets')
        .upsert(
          {
            secret_key: secretKey,
            encrypted_value: encryptedValue,
            key_hint: maskSecret(trimmed),
            provider: providerName,
            updated_by: userData.user.id,
          },
          { onConflict: 'secret_key' },
        );

      if (upsertErr) {
        return new Response(
          JSON.stringify({ error: 'SAVE_KEY_FAILED', message: upsertErr.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      return new Response(
        JSON.stringify({
          saved: true,
          secretKey,
          hint: maskSecret(trimmed),
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (mode === 'list_groq_models') {
      const keys = await resolveProviderKeys(serviceClient);
      if (!keys.groqKey) {
        return new Response(
          JSON.stringify({
            error: 'GROQ_NOT_CONFIGURED',
            message: 'Enter a Groq API key in Groq Settings or set GROQ_API_KEY in Supabase Secrets.',
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
      const models = await listGroqModels(keys.groqKey);
      return new Response(
        JSON.stringify({ models }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (mode === 'test_groq') {
      const settings = await loadAiSettings(serviceClient);
      const keys = await resolveProviderKeys(serviceClient);
      if (!keys.groqKey) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: 'GROQ_NOT_CONFIGURED',
            message: 'No Groq API key saved yet.',
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const requestedModel = (body.modelToTest || settings.content_model || 'llama-3.3-70b-versatile').trim();

      async function pingGroq(mId: string) {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${keys.groqKey}`,
          },
          body: JSON.stringify({
            model: mId,
            messages: [{ role: 'user', content: 'Reply with: OK' }],
            max_completion_tokens: 256,
            temperature: 0,
          }),
        });
        const rl: Record<string, string> = {};
        for (const hdr of [
          'x-ratelimit-limit-requests',
          'x-ratelimit-remaining-requests',
          'x-ratelimit-reset-requests',
          'x-ratelimit-limit-tokens',
          'x-ratelimit-remaining-tokens',
        ]) {
          const val = res.headers.get(hdr);
          if (val) rl[hdr] = val;
        }
        return { res, rl };
      }

      let modelId = requestedModel;
      let { res: pingRes, rl: rateLimit } = await pingGroq(modelId);
      let availableModels: Array<{ id: string; ownedBy: string; supportsVision: boolean; active: boolean }> = [];
      let autoSwitched = false;

      if (pingRes.status === 404 || pingRes.status === 400) {
        try {
          availableModels = await listGroqModels(keys.groqKey);
          const candidates = orderGroqCandidates(availableModels, requestedModel, false);
          for (const candidate of candidates) {
            if (candidate === modelId) continue;
            modelId = candidate;
            const retry = await pingGroq(candidate);
            pingRes = retry.res;
            rateLimit = retry.rl;
            if (pingRes.ok) {
              autoSwitched = true;
              break;
            }
            if (pingRes.status !== 404 && pingRes.status !== 400) break;
          }
        } catch {
          // keep original response
        }
      }

      if (!pingRes.ok) {
        const errText = await pingRes.text();
        await serviceClient
          .from('ai_provider_settings')
          .update({
            last_tested_at: new Date().toISOString(),
            last_test_status: `error_${pingRes.status}`,
            last_error: errText.slice(0, 280),
            last_rate_limit: rateLimit,
          })
          .eq('id', 'default');
        return new Response(
          JSON.stringify({
            ok: false,
            status: pingRes.status,
            model: modelId,
            availableModels,
            rateLimit,
            message: `Groq HTTP ${pingRes.status} (${modelId}): ${errText.slice(0, 260)}`,
          }),
          { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const okPayload = await pingRes.json();
      const verifiedModel = okPayload?.model || modelId;
      const visionCandidate = availableModels.find((m) => m.supportsVision)?.id;

      await serviceClient
        .from('ai_provider_settings')
        .update({
          ...(autoSwitched
            ? {
                content_model: verifiedModel,
                translation_model: verifiedModel,
                research_model: verifiedModel,
                ...(visionCandidate ? { vision_model: visionCandidate } : {}),
              }
            : {}),
          last_tested_at: new Date().toISOString(),
          last_test_status: 'connected',
          last_error: null,
          last_rate_limit: rateLimit,
        })
        .eq('id', 'default');

      return new Response(
        JSON.stringify({
          ok: true,
          model: verifiedModel,
          autoSwitched,
          availableModels,
          rateLimit,
          testedAt: new Date().toISOString(),
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const targetCode = body.targetLanguage || 'en';
    const targetMeta = LANGUAGE_MAP[targetCode] ?? { name: targetCode, script: 'Unicode' };
    const writingStyle = body.writingStyle ?? 'professional';
    const locationLabel = body.locationLabel ?? 'India';
    const settings = await loadAiSettings(serviceClient);
    const keys = await resolveProviderKeys(serviceClient);

    // ------------------------------------------------------------------------
    // Mode: Extract Details from Explicit Admin-Supplied Reference URL
    // ------------------------------------------------------------------------
    if (mode === 'extract_url') {
      const inputUrl = (body.referenceUrl ?? '').trim();
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(inputUrl);
      } catch {
        return new Response(
          JSON.stringify({ error: 'INVALID_URL', message: 'Enter a valid http:// or https:// URL.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
        return new Response(
          JSON.stringify({ error: 'INVALID_URL_SCHEME', message: 'Only http/https URLs are supported.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const host = parsedUrl.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '0.0.0.0' ||
        host === '::1' ||
        /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)
      ) {
        return new Response(
          JSON.stringify({ error: 'PRIVATE_URL_BLOCKED', message: 'Private or local network URLs cannot be fetched.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      // If public Google Doc, fetch official plain-text export directly
      let fetchTarget = parsedUrl.toString();
      const gdocMatch = fetchTarget.match(/^https:\/\/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/i);
      if (gdocMatch) {
        fetchTarget = `https://docs.google.com/document/d/${gdocMatch[1]}/export?format=txt`;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      let rawResponseText = '';
      let contentType = '';
      let status = 0;
      let finalUrl = fetchTarget;
      try {
        const pageRes = await fetch(fetchTarget, {
          method: 'GET',
          redirect: 'follow',
          signal: controller.signal,
          headers: {
            'User-Agent': 'AathiConnectStudio-AdminReference/1.0 (+https://aathi-connect.vercel.app)',
            Accept: 'text/html, text/plain, application/xhtml+xml;q=0.9',
          },
        });
        status = pageRes.status;
        finalUrl = pageRes.url || fetchTarget;
        contentType = (pageRes.headers.get('content-type') || '').toLowerCase();
        rawResponseText = await pageRes.text();
      } catch (err) {
        return new Response(
          JSON.stringify({
            error: 'URL_FETCH_FAILED',
            message: `Could not reach ${inputUrl}: ${err instanceof Error ? err.message : 'Network error'}`,
          }),
          { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      } finally {
        clearTimeout(timer);
      }

      if (status === 401 || status === 403 || /accounts\.google\.com/i.test(finalUrl)) {
        return new Response(
          JSON.stringify({
            error: 'URL_ACCESS_DENIED',
            message: `The target page returned HTTP ${status || 403} or requires login. Copy-paste the text or upload the PDF/screenshot instead.`,
          }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (status >= 400) {
        return new Response(
          JSON.stringify({
            error: 'URL_HTTP_ERROR',
            message: `Target URL returned HTTP ${status}.`,
          }),
          { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (contentType.includes('application/pdf')) {
        return new Response(
          JSON.stringify({
            error: 'PDF_URL_UNSUPPORTED_DIRECTLY',
            message: 'This link points directly to a PDF file. Download the PDF and upload it in Section 3 (PDF Upload) for full text extraction.',
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const lowerRaw = rawResponseText.slice(0, 16000).toLowerCase();
      if (
        /cf-turnstile|g-recaptcha|hcaptcha|verify you are human|captcha-delivery|attention required! \| cloudflare/.test(
          lowerRaw,
        )
      ) {
        return new Response(
          JSON.stringify({
            error: 'CAPTCHA_OR_BOT_CHECK',
            message: 'This page is protected by a CAPTCHA / anti-bot gate and cannot be automatically read. Please copy-paste the text or upload a PDF/screenshot.',
          }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      let pageTitle = '';
      let extractedPageText = '';
      if (contentType.includes('text/plain') && !rawResponseText.trimStart().startsWith('<')) {
        extractedPageText = rawResponseText.slice(0, 8000).trim();
      } else {
        pageTitle = (rawResponseText.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '')
          .replace(/\s+/g, ' ')
          .trim();
        const metaDesc =
          rawResponseText.match(/name=["']description["'][^>]*content=["']([^"']+)["']/i)?.[1] ??
          rawResponseText.match(/property=["']og:description["'][^>]*content=["']([^"']+)["']/i)?.[1] ??
          '';
        const bodyOnly = rawResponseText
          .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
          .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
          .replace(/<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
          .replace(/<\/(p|div|li|h[1-6]|tr|br)>/gi, '\n')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;/gi, ' ')
          .replace(/&amp;/gi, '&')
          .replace(/&lt;/gi, '<')
          .replace(/&gt;/gi, '>')
          .replace(/&quot;/gi, '"')
          .replace(/&#39;/gi, "'")
          .replace(/[ \t]+/g, ' ')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
        extractedPageText = [pageTitle ? `Page Title: ${pageTitle}` : '', metaDesc ? `Summary: ${metaDesc}` : '', bodyOnly]
          .filter(Boolean)
          .join('\n\n')
          .slice(0, 8000);
      }

      if (extractedPageText.length < 40) {
        return new Response(
          JSON.stringify({
            error: 'EMPTY_PAGE_TEXT',
            message: 'Very little readable text was found (the site may render strictly via client JavaScript). Please copy-paste the visible text from the page.',
          }),
          { status: 422, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const urlPrompt = `STRICT FACTUAL EXTRACTION RULES:
1. Extract ONLY facts explicitly present in the fetched page content below. NEVER guess or invent missing dates, fees, eligibility, URLs, or phone numbers — return "" (empty string) for anything absent.
2. Preserve URLs, dates, fees, mobile numbers, and official organisation names verbatim. Use "${inputUrl}" as sourceUrl (or keep a clearly stated official link from the text if different).
3. Return STRICT JSON with exact keys:
   title, organisationName, category (one of "government_scheme"|"internship_apprenticeship"|"job_recruitment"|"free_course_training"|"skill_development"|"scholarship_education"|"youth_programme_event"|"career_guidance"|"public_awareness"), description (clean detailed factual overview), sourceUrl, applicationUrl, eligibility, qualification, ageLimit, fees, importantDates, applicationDeadline ("YYYY-MM-DD" or ""), benefits, requiredDocuments, contactPerson, contactMobile, contactEmail, locationScope ("all_india"|"state"|"district"|"city"), selectedStateCode (e.g. "ALL", "IN-TN", "IN-DL", "IN-KL", "IN-KA", "IN-AP", "IN-TG", "IN-MH"), locationDetails, tags (array of 6-8 SEO keyword tags without leading #).

ADMIN-SUPPLIED REFERENCE URL: ${inputUrl}
EXTRACTED PAGE TEXT:
${extractedPageText}`;

      const aiRes = await runStructuredAiTask({
        serviceClient,
        purpose: 'content',
        prompt: urlPrompt,
        temperature: 0.2,
        settings,
        keys,
      });

      return new Response(
        JSON.stringify({
          fetchedUrl: inputUrl,
          pageTitle,
          rawExtractedText: extractedPageText,
          provider: aiRes.provider,
          data: aiRes.parsedJson ?? parseJsonSafe(aiRes.rawText),
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ------------------------------------------------------------------------
    // Mode: Vision Extract (Uploaded Poster / Photo / Notice Screenshot OCR)
    // ------------------------------------------------------------------------
    if (mode === 'vision_extract') {
      if (!body.imageDataUrl) {
        return new Response(
          JSON.stringify({ error: 'IMAGE_REQUIRED', message: 'Provide imageDataUrl for vision extraction.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
      const visionPrompt = `Inspect this uploaded notice, brochure, or poster image carefully.
STRICT FACTUAL RULES:
1. Extract ONLY visible, factual information from the image. NEVER invent missing deadlines, phone numbers, fees, eligibility, or URLs — use "" for anything absent.
2. Preserve official organisation names, URLs, phone numbers, email addresses, and dates verbatim.
3. Return STRICT JSON with exact keys:
   extractedText (clean transcription of all readable text in original script),
   title, organisationName, category (one of "government_scheme"|"internship_apprenticeship"|"job_recruitment"|"free_course_training"|"skill_development"|"scholarship_education"|"youth_programme_event"|"career_guidance"|"public_awareness"), description, sourceUrl, applicationUrl, eligibility, qualification, ageLimit, fees, importantDates, applicationDeadline ("YYYY-MM-DD" or ""), benefits, requiredDocuments, contactPerson, contactMobile, contactEmail, locationScope ("all_india"|"state"|"district"|"city"), selectedStateCode, locationDetails, tags (array of 5-8 SEO keyword tags without #).`;

      const aiRes = await runStructuredAiTask({
        serviceClient,
        purpose: 'vision',
        prompt: visionPrompt,
        imageDataUrl: body.imageDataUrl,
        temperature: 0.15,
        settings,
        keys,
      });

      return new Response(
        JSON.stringify({
          provider: aiRes.provider,
          usedFallback: aiRes.usedFallback,
          rateLimit: aiRes.rateLimit,
          data: aiRes.parsedJson ?? parseJsonSafe(aiRes.rawText),
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ------------------------------------------------------------------------
    // Mode: Podcast Script (Groq/Gemini) + Speech Audio (Gemini TTS)
    // ------------------------------------------------------------------------
    if (mode === 'podcast') {
      const isSolo = body.podcastFormat === 'solo';
      const voiceA = (body.voiceA || (isSolo ? 'Kore' : 'Puck')).trim();
      const voiceB = (body.voiceB || 'Kore').trim();
      let podcastTitle = String((body.opportunity?.title as string) || 'Aathi Connect Podcast');
      let turns: PodcastTurn[] = [];
      let transcript = '';
      let scriptProvider = 'manual-transcript';

      if (body.customTranscript?.trim()) {
        turns = normalizePodcastTurns(body.customTranscript, isSolo, targetCode);
        transcript = isSolo
          ? turns.map((t) => t.text).join('\n')
          : turns.map((t) => `${t.speaker}: ${t.text}`).join('\n');
      } else {
        const podcastPrompt = isSolo
          ? `Write a warm, human, conversational SINGLE-PERSON podcast script in ${targetMeta.name} (${targetMeta.script} script) as if an experienced, friendly Indian radio presenter is talking directly to listeners in ${locationLabel}.
STRICT SPOKEN SCRIPT RULES:
1. Write 5 to 7 smooth, engaging spoken paragraphs (~105-140 words total, ~45 seconds spoken) under speaker "Host". Start with a relatable listener hook, then explain the opportunity, who it helps, benefits, and deadline naturally in storytelling sentences.
2. NEVER read field headers or labels aloud (DO NOT write "Title:", "Location:", "Date:", "Deadline:", "Eligibility:", "Fees:", bullet points, hashtags, emojis, or ellipses "..."). Weave any date or location smoothly into normal speech (e.g., "Students across Tamil Nadu can apply before 31 January 2027").
3. NEVER write URLs, domain links, slashes, or "t.me/aathisidea" in the spoken text — TTS spells links letter-by-letter! Instead, say naturally: "Click the official application link in the description or bio, and follow our Aathi Connect Telegram channel using the link in the description." (or its natural Tamil equivalent).
4. NEVER invent missing dates, fees, eligibility, or phone numbers, and NEVER say "Not mentioned" or "Check official notification" — skip any empty field smoothly.
5. Return STRICT JSON with exact keys:
   title (string), turns (array of {"speaker": "Host", "text": string}).

Opportunity JSON:
${JSON.stringify(body.opportunity ?? {}, null, 2)}
${body.sourceContent ? `\nReference Content:\n${JSON.stringify(body.sourceContent, null, 2)}` : ''}`
          : `Write a lively, natural 2-host conversational podcast script in ${targetMeta.name} (${targetMeta.script} script) for listeners in ${locationLabel}, sounding like two friendly Indian radio/YouTube hosts chatting naturally.
HOSTS: "Arjun" (warm, curious co-host asking practical listener questions) and "Divya" (expressive, clear host giving helpful, conversational answers).
STRICT SPOKEN SCRIPT RULES:
1. Write 6 to 8 short conversational exchanges (~115-150 words total). Use everyday spoken phrasing, brief reactions ("Right!", "That's really helpful!"), and natural transitions — NOT a stiff bullet-list reading.
2. NEVER include field headers or labels ("Title:", "Location:", "Date:", "Deadline:", "Eligibility:", "Fees:", hashtags, emojis, bullets, or "..."). Speak any dates and places smoothly inside complete sentences.
3. NEVER write raw URLs, slashes, emails, or "t.me/aathisidea" inside spoken lines! Tell listeners naturally to click the official application link in the description/bio and join the Aathi Connect Telegram channel via the link below.
4. NEVER invent missing facts, and NEVER say "Not mentioned" or "Check official notification" — simply omit missing fields.
5. Return STRICT JSON with exact keys:
   title (string), turns (array of {"speaker": "Arjun" | "Divya", "text": string}).

Opportunity JSON:
${JSON.stringify(body.opportunity ?? {}, null, 2)}
${body.sourceContent ? `\nReference Content:\n${JSON.stringify(body.sourceContent, null, 2)}` : ''}`;

        const scriptRes = await runStructuredAiTask({
          serviceClient,
          purpose: 'content',
          prompt: podcastPrompt,
          temperature: 0.5,
          settings,
          keys,
        });
        scriptProvider = scriptRes.provider;
        const parsedScript = scriptRes.parsedJson ?? parseJsonSafe(scriptRes.rawText);
        if (typeof parsedScript.title === 'string' && parsedScript.title.trim()) {
          podcastTitle = parsedScript.title.trim();
        }
        if (Array.isArray(parsedScript.turns)) {
          turns = parsedScript.turns
            .map((item, idx) => {
              const obj = item as { speaker?: string; text?: string };
              const cleanedLine = sanitizeSpokenSpeechLine(String(obj.text ?? ''), targetCode);
              if (isSolo) {
                return { speaker: 'Host' as const, text: cleanedLine };
              }
              const sp = String(obj.speaker ?? '').toLowerCase().includes('divya')
                ? 'Divya'
                : String(obj.speaker ?? '').toLowerCase().includes('arjun')
                  ? 'Arjun'
                  : idx % 2 === 0
                    ? 'Arjun'
                    : 'Divya';
              return { speaker: sp as 'Arjun' | 'Divya', text: cleanedLine };
            })
            .filter((t) => t.text.length > 0);
        }
        if (turns.length === 0 && typeof parsedScript.transcript === 'string') {
          turns = normalizePodcastTurns(parsedScript.transcript, isSolo, targetCode);
        }
        transcript = isSolo
          ? turns.map((t) => t.text).join('\n')
          : turns.map((t) => `${t.speaker}: ${t.text}`).join('\n');
      }

      // Synthesize speech via Gemini TTS when GEMINI_API_KEY is available
      const geminiKey = keys.geminiKey;
      let audioBase64: string | null = null;
      let audioMimeType = 'audio/L16;codec=pcm;rate=24000';
      let sampleRate = 24000;
      let ttsUsedModel: string | null = null;
      let audioWarning: string | null = geminiKey
        ? null
        : 'GEMINI_API_KEY is not configured for AI speech synthesis. Transcript is ready for browser voiceover or manual mic recording.';

      if (geminiKey) {
        const ttsModels = [
          'gemini-2.5-flash-preview-tts',
          'gemini-2.5-flash-tts',
          'gemini-2.5-pro-preview-tts',
        ];
        const speechConfig = isSolo
          ? { voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceA } } }
          : {
              multiSpeakerVoiceConfig: {
                speakerVoiceConfigs: [
                  { speaker: 'Arjun', voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceA } } },
                  { speaker: 'Divya', voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceB } } },
                ],
              },
            };

        const ttsSafetySettings = [
          { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
        ];

        // Primary prompt passes verbatim clean transcript so preview TTS never emits text-only/OTHER responses;
        // second prompt uses light language direction only as fallback.
        const ttsPrompts = [
          transcript.trim(),
          isSolo
            ? `Read aloud warmly in ${targetMeta.name}:\n\n${transcript.trim()}`
            : `TTS the following conversation between Arjun and Divya in ${targetMeta.name}:\n\n${transcript.trim()}`,
        ];

        outerTts: for (const ttsModel of ttsModels) {
          for (const ttsPromptText of ttsPrompts) {
            const ttsRes = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${ttsModel}:generateContent`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'x-goog-api-key': geminiKey,
                },
                body: JSON.stringify({
                  contents: [{ role: 'user', parts: [{ text: ttsPromptText }] }],
                  safetySettings: ttsSafetySettings,
                  generationConfig: { responseModalities: ['AUDIO'], speechConfig },
                }),
              },
            );

            if (ttsRes.ok) {
              const ttsJson = (await ttsRes.json()) as {
                promptFeedback?: { blockReason?: string };
                candidates?: Array<{
                  finishReason?: string;
                  finishMessage?: string;
                  content?: { parts?: Array<{ text?: string; inlineData?: { mimeType?: string; data?: string } }> };
                }>;
              };
              const cand = ttsJson.candidates?.[0];
              const audioPart = cand?.content?.parts?.find((p) => Boolean(p.inlineData?.data));
              if (audioPart?.inlineData?.data) {
                audioBase64 = audioPart.inlineData.data;
                audioMimeType = audioPart.inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000';
                const rateMatch = audioMimeType.match(/rate=(\d+)/i);
                if (rateMatch) sampleRate = Number(rateMatch[1]) || 24000;
                ttsUsedModel = ttsModel;
                audioWarning = null;
                break outerTts;
              }
              const reason = [
                ttsJson.promptFeedback?.blockReason ? `block=${ttsJson.promptFeedback.blockReason}` : '',
                cand?.finishReason ? `finishReason=${cand.finishReason}` : '',
                cand?.finishMessage ? cand.finishMessage.slice(0, 100) : '',
              ]
                .filter(Boolean)
                .join(', ');
              audioWarning = `${ttsModel} returned empty audio payload${reason ? ` (${reason})` : ''}.`;
              await new Promise((r) => setTimeout(r, 250));
              continue;
            }
            const errBody = await ttsRes.text();
            audioWarning = `Gemini TTS HTTP ${ttsRes.status} (${ttsModel}): ${errBody.slice(0, 220)}`;
            if (ttsRes.status === 429) {
              await new Promise((r) => setTimeout(r, 900));
              continue;
            }
            break;
          }
        }
      }

      return new Response(
        JSON.stringify({
          provider: scriptProvider,
          ttsModel: ttsUsedModel,
          targetLanguage: targetCode,
          data: {
            title: podcastTitle,
            turns,
            transcript,
            audioBase64,
            audioMimeType,
            sampleRate,
            audioWarning,
          },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ------------------------------------------------------------------------
    // Mode: Recommend Hashtags (Clearly separated from verified live trends)
    // ------------------------------------------------------------------------
    if (mode === 'recommend_hashtags') {
      const hashPrompt = `Generate relevant Indian public-opportunity hashtags for "${locationLabel}" in ${targetMeta.name} (${targetMeta.script}).
STRICT RULES:
1. Never invent popularity numbers or search volume.
2. Score strictly by topical relevance (50-98).
3. Return STRICT JSON with key "hashtags" as an array of 10 objects:
   { "tag": "#Tag", "groupType": "relevant" | "regional" | "ai_suggested", "platform": "all" | "instagram" | "facebook" | "youtube", "relevanceScore": number, "reason": string }.
Opportunity:
${JSON.stringify(body.opportunity ?? {}, null, 2)}`;

      const res = await runStructuredAiTask({
        serviceClient,
        purpose: 'content',
        prompt: hashPrompt,
        temperature: 0.3,
        settings,
        keys,
      });

      return new Response(
        JSON.stringify({
          provider: res.provider,
          usedFallback: res.usedFallback,
          rateLimit: res.rateLimit,
          data: res.parsedJson ?? parseJsonSafe(res.rawText),
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ------------------------------------------------------------------------
    // Modes: generate | translate | parse_raw
    // ------------------------------------------------------------------------
    const sharedRules = `STRICT FACTUAL & MULTILINGUAL RULES:
1. NEVER invent missing dates, fees, eligibility, phone numbers, URLs, or benefits. Do NOT write placeholder text such as "Not mentioned", "Not specified", "Verify on official notification", or "அதிகாரப்பூர்வ அறிவிப்பில் சரிபார்க்கவும்" — if a field is empty or not provided, OMIT that line/mention completely and include only the facts that ARE present.
2. PRESERVE verbatim: all URLs, email addresses, mobile numbers, dates, fees/amounts, official organisation names, and official scheme names. Do NOT translate URLs or distort official organisation/scheme names.
3. Avoid clickbait, exaggerated claims, fake urgency, or unverified promises.
4. Target Language: ${targetMeta.name} using proper Unicode ${targetMeta.script} script${targetMeta.rtl ? ' (Right-to-Left)' : ''}.
5. Target Audience Region: ${locationLabel}.
6. Writing Style: ${writingStyle}.
7. If you are uncertain about regional idiomatic accuracy (especially for lower-resource Indian languages like Santali, Bodo, Dogri, Kashmiri, Konkani, Maithili, Manipuri, Sindhi), set "translation_confidence" to "uncertain" or "needs_review" and explain in "quality_warning".
8. In instagram_caption, facebook_description, youtube_description, and whatsapp_message, include a natural 1-line invitation in the target language to join our Telegram channel https://t.me/aathisidea (for Instagram note that the clickable link is also in @aathi_connect bio).
9. PLATFORM FORMAT DIFFERENTIATION: Keep instagram_caption crisp, concise, and scannable (key hook + short benefit/eligibility/deadline bullets without dense technical dimensions like shed/frame/tank measurements). Keep ALL full long details, unit/frame/shed specifications, dimensions, and step-by-step details cleanly formatted inside facebook_description, youtube_description, detailed_post, and website_blog_article.
10. AUTOMATIC BASIC SEO: Naturally optimize short_headline, youtube_title (max 98 chars, front-loaded with opportunity name + location), facebook_description, youtube_description, website_blog_article (with clear SEO headings), and seo_keywords (6-10 high-intent search phrases in the target language combining scheme/opportunity name, state/district, eligibility, and action keywords like apply online / subsidy).
Return STRICT JSON with exact keys:
short_headline, detailed_post, instagram_caption, facebook_description, youtube_title, youtube_description, whatsapp_message, telegram_message, dates_eligibility_summary, call_to_action, hashtags (array of 5-8 strings), seo_keywords (array of 6-10 strings), short_poster_text, website_blog_article, translation_confidence ("high" | "needs_review" | "uncertain"), quality_warning (string or null).`;

    const promptText =
      mode === 'parse_raw' && body.rawText
        ? `STRICT FACTUAL EXTRACTION RULES:
1. Extract ONLY facts explicitly stated in the raw message below. NEVER guess or invent missing dates, fees, eligibility, URLs, or phone numbers — return "" (an EMPTY STRING, NEVER "Not mentioned" or "N/A") for any missing field.
2. Preserve URLs, dates, fees, mobile numbers, dimensions/frame sizes, and official organisation names verbatim in description.
3. Return STRICT JSON with exact keys:
   title, organisationName, category (one of "government_scheme"|"internship_apprenticeship"|"job_recruitment"|"free_course_training"|"skill_development"|"scholarship_education"|"youth_programme_event"|"career_guidance"|"public_awareness"), description (clean well-formatted full details & specifications in original language), sourceUrl, applicationUrl, eligibility, qualification, ageLimit, fees, importantDates, applicationDeadline ("YYYY-MM-DD" or ""), benefits, requiredDocuments, contactPerson, contactMobile, contactEmail, locationScope ("all_india"|"state"|"district"|"city"), selectedStateCode (e.g. "ALL", "IN-TN", "IN-DL", "IN-KL", "IN-KA", "IN-AP", "IN-TG", "IN-MH"), locationDetails, tags (array of 6-8 SEO-friendly keyword tags without leading #).

RAW MESSAGE TO STRUCTURE:
${body.rawText.slice(0, 8000)}`
        : mode === 'translate' && body.sourceContent
          ? `${sharedRules}\n\nTASK: Translate and naturally localize the following verified source content from "${body.sourceLanguage ?? 'en'}" into "${targetMeta.name}" while preserving every factual detail, URL, phone number, and date.\n\nOpportunity Reference:\n${JSON.stringify(body.opportunity ?? {}, null, 2)}\n\nSource Content JSON:\n${JSON.stringify(body.sourceContent, null, 2)}`
          : `${sharedRules}\n\nTASK: Convert the following verified opportunity record into platform-ready content in "${targetMeta.name}".\n\nOpportunity JSON:\n${JSON.stringify(body.opportunity ?? {}, null, 2)}`;

    const aiRes = await runStructuredAiTask({
      serviceClient,
      purpose: mode === 'translate' ? 'translation' : 'content',
      prompt: promptText,
      temperature: 0.25,
      settings,
      keys,
    });

    return new Response(
      JSON.stringify({
        provider: aiRes.provider,
        usedFallback: aiRes.usedFallback,
        rateLimit: aiRes.rateLimit,
        targetLanguage: targetCode,
        data: aiRes.parsedJson ?? parseJsonSafe(aiRes.rawText),
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: 'EDGE_FUNCTION_EXCEPTION',
        message: err instanceof Error ? err.message : 'Unknown error',
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
