// Supabase Edge Function: Modular Gemini AI Content & 23-Language Translation Adapter
// Secrets live strictly in Supabase Edge Function env vars (never in frontend VITE_*).
// Deploy: npx.cmd supabase functions deploy generate-content --project-ref gghyiyndpjqeuidbparp

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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
  mode?: 'generate' | 'translate' | 'parse_raw';
  opportunity?: Record<string, unknown>;
  sourceContent?: Record<string, unknown>;
  rawText?: string;
  sourceLanguage?: string;
  targetLanguage?: string;
  writingStyle?: string;
  locationLabel?: string;
}

function parseJsonSafe(rawText: string): Record<string, unknown> {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  return JSON.parse(cleaned) as Record<string, unknown>;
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
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) {
      return new Response(
        JSON.stringify({
          error: 'UNAUTHORIZED',
          message: userError?.message ?? 'Invalid or expired user session. Please sign out and sign in again.',
        }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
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
        {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    const geminiKey = (Deno.env.get('GEMINI_API_KEY') ?? '').trim();
    if (!geminiKey) {
      return new Response(
        JSON.stringify({
          error: 'AI_PROVIDER_NOT_CONFIGURED',
          message: 'Server-side GEMINI_API_KEY is not configured in Supabase Secrets.',
        }),
        {
          status: 503,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    const body = (await req.json()) as GenerateRequest;
    const targetCode = body.targetLanguage || 'en';
    const targetMeta = LANGUAGE_MAP[targetCode] ?? { name: targetCode, script: 'Unicode' };
    const mode = body.mode ?? 'generate';
    const writingStyle = body.writingStyle ?? 'professional';
    const locationLabel = body.locationLabel ?? 'India';

    const configuredModel = (Deno.env.get('GEMINI_MODEL') ?? '').trim();
    const candidateModels = Array.from(
      new Set([
        ...(configuredModel ? [configuredModel] : []),
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
        'gemini-2.0-flash',
      ]),
    );

    const sharedRules = `STRICT FACTUAL & MULTILINGUAL RULES:
1. NEVER invent missing dates, fees, eligibility, phone numbers, URLs, or benefits. If missing, state clearly to verify on the official notification.
2. PRESERVE verbatim: all URLs, email addresses, mobile numbers, dates, fees/amounts, official organisation names, and official scheme names. Do NOT translate URLs or distort official organisation/scheme names.
3. Avoid clickbait, exaggerated claims, fake urgency, or unverified promises.
4. Target Language: ${targetMeta.name} using proper Unicode ${targetMeta.script} script${targetMeta.rtl ? ' (Right-to-Left)' : ''}.
5. Target Audience Region: ${locationLabel}.
6. Writing Style: ${writingStyle}.
7. If you are uncertain about regional idiomatic accuracy (especially for lower-resource Indian languages like Santali, Bodo, Dogri, Kashmiri, Konkani, Maithili, Manipuri, Sindhi), set "translation_confidence" to "uncertain" or "needs_review" and explain in "quality_warning".
8. In instagram_caption, facebook_description, youtube_description, and whatsapp_message, include a natural 1-line invitation in the target language to join our Telegram channel https://t.me/aathisidea (for Instagram note that the clickable link is also in @aathi_connect bio).
Return STRICT JSON with exact keys:
short_headline, detailed_post, instagram_caption, facebook_description, youtube_title, youtube_description, whatsapp_message, telegram_message, dates_eligibility_summary, call_to_action, hashtags (array of 5-8 strings), seo_keywords (array of 5-8 strings), short_poster_text, website_blog_article, translation_confidence ("high" | "needs_review" | "uncertain"), quality_warning (string or null).`;

    const promptText =
      mode === 'parse_raw' && body.rawText
        ? `STRICT FACTUAL EXTRACTION RULES:
1. Extract ONLY facts explicitly stated in the raw message below. NEVER guess or invent missing dates, fees, eligibility, URLs, or phone numbers — return "" for any missing field.
2. Preserve URLs, dates, fees, mobile numbers, and official organisation names verbatim.
3. Return STRICT JSON with exact keys:
   title, organisationName, category (one of "government_scheme"|"internship_apprenticeship"|"job_recruitment"|"free_course_training"|"skill_development"|"scholarship_education"|"youth_programme_event"|"career_guidance"|"public_awareness"), description (clean well-formatted summary in original language), sourceUrl, applicationUrl, eligibility, qualification, ageLimit, fees, importantDates, applicationDeadline ("YYYY-MM-DD" or ""), benefits, requiredDocuments, contactPerson, contactMobile, contactEmail, locationScope ("all_india"|"state"|"district"|"city"), selectedStateCode (e.g. "ALL", "IN-TN", "IN-DL", "IN-KL", "IN-KA", "IN-AP", "IN-TG", "IN-MH"), locationDetails, tags (array of 5-8 relevant keyword tags without leading #).

RAW MESSAGE TO STRUCTURE:
${body.rawText.slice(0, 6000)}`
        : mode === 'translate' && body.sourceContent
          ? `${sharedRules}\n\nTASK: Translate and naturally localize the following verified source content from "${body.sourceLanguage ?? 'en'}" into "${targetMeta.name}" while preserving every factual detail, URL, phone number, and date.\n\nOpportunity Reference:\n${JSON.stringify(body.opportunity ?? {}, null, 2)}\n\nSource Content JSON:\n${JSON.stringify(body.sourceContent, null, 2)}`
          : `${sharedRules}\n\nTASK: Convert the following verified opportunity record into platform-ready content in "${targetMeta.name}".\n\nOpportunity JSON:\n${JSON.stringify(body.opportunity ?? {}, null, 2)}`;

    let lastStatus = 502;
    let lastDetail = '';
    let usedModel = candidateModels[0];
    let resultJson: Record<string, unknown> | null = null;

    for (const modelName of candidateModels) {
      usedModel = modelName;
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey,
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: promptText }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.25,
            },
          }),
        },
      );

      if (response.ok) {
        resultJson = (await response.json()) as Record<string, unknown>;
        break;
      }

      lastStatus = response.status;
      lastDetail = await response.text();
      // Only try next model on 404 (model unavailable); stop immediately on 401/403/429
      if (response.status !== 404) {
        break;
      }
    }

    if (!resultJson) {
      return new Response(
        JSON.stringify({
          error: lastStatus === 429 ? 'GEMINI_QUOTA_EXCEEDED' : 'UPSTREAM_AI_ERROR',
          upstreamStatus: lastStatus,
          modelTried: usedModel,
          message: `Gemini API HTTP ${lastStatus} (${usedModel}): ${lastDetail.slice(0, 300)}`,
        }),
        {
          status: lastStatus === 429 ? 429 : 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    const candidates = resultJson.candidates as Array<{
      content?: { parts?: Array<{ text?: string }> };
    }> | undefined;
    const rawText = candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
    const parsed = parseJsonSafe(rawText);

    return new Response(
      JSON.stringify({
        provider: `gemini:${usedModel}`,
        targetLanguage: targetCode,
        data: parsed,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: 'EDGE_FUNCTION_EXCEPTION',
        message: err instanceof Error ? err.message : 'Unknown error',
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  }
});
