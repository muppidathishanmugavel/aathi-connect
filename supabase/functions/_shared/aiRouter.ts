// Modular AI Provider Router: Groq API (Primary) + Google Gemini (Fallback)
// Never hardcodes a single model; reads active model IDs from ai_provider_settings.

import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { decryptSecret, maskSecret } from './crypto.ts';

export interface AiSettingsRow {
  id: string;
  primary_provider: 'groq' | 'gemini' | 'template_only';
  fallback_provider: 'gemini' | 'groq' | 'none';
  groq_enabled: boolean;
  gemini_enabled: boolean;
  content_model: string;
  translation_model: string;
  research_model: string;
  vision_model: string;
  fallback_gemini_model: string;
  allow_paid_services: boolean;
  last_tested_at: string | null;
  last_test_status: string | null;
  last_error: string | null;
  last_rate_limit: Record<string, unknown>;
}

export interface ResolvedProviderKeys {
  groqKey: string;
  groqSource: 'env' | 'encrypted_db' | 'none';
  groqHint: string;
  geminiKey: string;
  geminiSource: 'env' | 'encrypted_db' | 'none';
  geminiHint: string;
}

export interface AiCompletionResult {
  provider: string;
  model: string;
  rawText: string;
  parsedJson?: Record<string, unknown>;
  rateLimit?: Record<string, string>;
  usedFallback: boolean;
}

const DEFAULT_SETTINGS: AiSettingsRow = {
  id: 'default',
  primary_provider: 'groq',
  fallback_provider: 'gemini',
  groq_enabled: true,
  gemini_enabled: true,
  content_model: 'llama-3.3-70b-versatile',
  translation_model: 'llama-3.3-70b-versatile',
  research_model: 'llama-3.3-70b-versatile',
  vision_model: 'meta-llama/llama-4-scout-17b-16e-instruct',
  fallback_gemini_model: 'gemini-2.5-flash',
  allow_paid_services: false,
  last_tested_at: null,
  last_test_status: null,
  last_error: null,
  last_rate_limit: {},
};

export function parseJsonSafe(rawText: string): Record<string, unknown> {
  const noThink = rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim();
  const cleaned = noThink
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('AI response did not contain valid JSON');
  }
}

export async function loadAiSettings(serviceClient: SupabaseClient): Promise<AiSettingsRow> {
  const { data } = await serviceClient
    .from('ai_provider_settings')
    .select('*')
    .eq('id', 'default')
    .maybeSingle();
  if (!data) return DEFAULT_SETTINGS;
  return { ...DEFAULT_SETTINGS, ...(data as Partial<AiSettingsRow>) };
}

export async function resolveProviderKeys(
  serviceClient: SupabaseClient,
): Promise<ResolvedProviderKeys> {
  const envGroq = (Deno.env.get('GROQ_API_KEY') ?? '').trim();
  const envGemini = (Deno.env.get('GEMINI_API_KEY') ?? '').trim();

  let dbGroq = '';
  let dbGemini = '';

  const { data: rows } = await serviceClient
    .from('server_provider_secrets')
    .select('secret_key, encrypted_value')
    .in('secret_key', ['GROQ_API_KEY', 'GEMINI_API_KEY']);

  for (const row of rows ?? []) {
    if (row.secret_key === 'GROQ_API_KEY') {
      try {
        dbGroq = (await decryptSecret(row.encrypted_value)).trim();
      } catch {
        dbGroq = '';
      }
    }
    if (row.secret_key === 'GEMINI_API_KEY') {
      try {
        dbGemini = (await decryptSecret(row.encrypted_value)).trim();
      } catch {
        dbGemini = '';
      }
    }
  }

  // Encrypted DB override saved from Settings UI takes precedence over static env secrets
  const groqKey = dbGroq || envGroq;
  const geminiKey = dbGemini || envGemini;

  return {
    groqKey,
    groqSource: dbGroq ? 'encrypted_db' : envGroq ? 'env' : 'none',
    groqHint: groqKey ? maskSecret(groqKey) : '',
    geminiKey,
    geminiSource: dbGemini ? 'encrypted_db' : envGemini ? 'env' : 'none',
    geminiHint: geminiKey ? maskSecret(geminiKey) : '',
  };
}

export async function listGroqModels(groqKey: string): Promise<
  Array<{
    id: string;
    ownedBy: string;
    supportsVision: boolean;
    active: boolean;
  }>
> {
  const res = await fetch('https://api.groq.com/openai/v1/models', {
    headers: { Authorization: `Bearer ${groqKey}` },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Groq models endpoint returned HTTP ${res.status}: ${errText.slice(0, 220)}`);
  }
  const payload = (await res.json()) as {
    data?: Array<{ id: string; owned_by?: string; active?: boolean }>;
  };
  return (payload.data ?? [])
    .filter((m) => m.active !== false)
    .filter((m) => !/whisper|tts|playai|guard|orpheus|safeguard|prompt-guard/i.test(m.id))
    .map((m) => ({
      id: m.id,
      ownedBy: m.owned_by || 'groq',
      supportsVision: /vision|llama-4-scout|llama-4-maverick|qwen3\.?8/i.test(m.id),
      active: m.active !== false,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

const PREFERRED_GROQ_ORDER = [
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'meta-llama/llama-4-maverick-17b-128e-instruct',
  'gemma2-9b-it',
  'qwen/qwen3-32b',
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
];

export function orderGroqCandidates(
  liveModels: Array<{ id: string; supportsVision: boolean }>,
  preferredId: string,
  wantVision: boolean,
): string[] {
  const liveIds = liveModels
    .filter((m) => (!wantVision ? true : m.supportsVision))
    .map((m) => m.id);
  const pool = liveIds.length > 0 ? liveIds : liveModels.map((m) => m.id);
  const ordered = [
    ...(preferredId && !pool.includes(preferredId) ? [] : [preferredId].filter(Boolean)),
    ...PREFERRED_GROQ_ORDER.filter((id) => pool.includes(id)),
    ...pool,
  ];
  return Array.from(new Set(ordered));
}

function extractGroqRateLimit(headers: Headers): Record<string, string> {
  const keys = [
    'x-ratelimit-limit-requests',
    'x-ratelimit-remaining-requests',
    'x-ratelimit-reset-requests',
    'x-ratelimit-limit-tokens',
    'x-ratelimit-remaining-tokens',
  ];
  const out: Record<string, string> = {};
  for (const k of keys) {
    const v = headers.get(k);
    if (v) out[k] = v;
  }
  return out;
}

async function callGroqChat(args: {
  apiKey: string;
  model: string;
  prompt: string;
  imageDataUrl?: string;
  jsonMode?: boolean;
  temperature?: number;
}): Promise<{ text: string; model: string; rateLimit: Record<string, string> }> {
  const content: unknown = args.imageDataUrl
    ? [
        { type: 'text', text: args.prompt },
        { type: 'image_url', image_url: { url: args.imageDataUrl } },
      ]
    : args.prompt;

  async function attemptSingleModel(modelName: string, enforceJson = true): Promise<{
    res: Response;
    rateLimit: Record<string, string>;
  }> {
    const body: Record<string, unknown> = {
      model: modelName,
      messages: [{ role: 'user', content }],
      temperature: args.temperature ?? 0.25,
      max_completion_tokens: 4096,
    };
    if (args.jsonMode !== false && enforceJson) {
      body.response_format = { type: 'json_object' };
    }

    let res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${args.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (res.status === 429 || res.status === 503) {
      await new Promise((r) => setTimeout(r, 1200));
      res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${args.apiKey}`,
        },
        body: JSON.stringify(body),
      });
    }

    // Reasoning models (e.g. gpt-oss / qwen3) can fail json_validate_failed if they emit empty/reasoning chunks under strict json_object
    if (res.status === 400 && args.jsonMode !== false && enforceJson) {
      return attemptSingleModel(modelName, false);
    }

    return { res, rateLimit: extractGroqRateLimit(res.headers) };
  }

  let triedModel = args.model;
  let { res, rateLimit } = await attemptSingleModel(triedModel);

  // If the configured model is 404/400 (disabled/unavailable on this Groq account), auto-resolve a live accessible model
  if (res.status === 404 || res.status === 400) {
    try {
      const liveModels = await listGroqModels(args.apiKey);
      const candidates = orderGroqCandidates(liveModels, args.model, Boolean(args.imageDataUrl));
      for (const fallbackId of candidates) {
        if (fallbackId === triedModel) continue;
        triedModel = fallbackId;
        const nextAttempt = await attemptSingleModel(fallbackId);
        res = nextAttempt.res;
        rateLimit = nextAttempt.rateLimit;
        if (res.ok || (res.status !== 404 && res.status !== 400)) break;
      }
    } catch {
      // keep original response
    }
  }

  if (!res.ok) {
    const errText = await res.text();
    const err = new Error(`Groq HTTP ${res.status} (${triedModel}): ${errText.slice(0, 280)}`);
    (err as Error & { status?: number; rateLimit?: Record<string, string> }).status = res.status;
    (err as Error & { rateLimit?: Record<string, string> }).rateLimit = rateLimit;
    throw err;
  }

  const data = (await res.json()) as {
    model?: string;
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content ?? '';
  if (!text) {
    throw new Error(`Groq (${args.model}) returned empty content.`);
  }
  return { text, model: data.model || args.model, rateLimit };
}

async function callGeminiChat(args: {
  apiKey: string;
  preferredModel?: string;
  prompt: string;
  imageDataUrl?: string;
  jsonMode?: boolean;
  temperature?: number;
}): Promise<{ text: string; model: string }> {
  const candidates = Array.from(
    new Set([
      ...(args.preferredModel ? [args.preferredModel] : []),
      (Deno.env.get('GEMINI_MODEL') ?? '').trim(),
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-2.0-flash',
    ].filter(Boolean)),
  );

  const parts: Array<Record<string, unknown>> = [{ text: args.prompt }];
  if (args.imageDataUrl) {
    const match = args.imageDataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
    }
  }

  let lastStatus = 502;
  let lastDetail = '';
  let triedModel = candidates[0];

  for (const modelName of candidates) {
    triedModel = modelName;
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': args.apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            ...(args.jsonMode !== false ? { responseMimeType: 'application/json' } : {}),
            temperature: args.temperature ?? 0.25,
          },
        }),
      },
    );
    if (res.ok) {
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      return { text, model: modelName };
    }
    lastStatus = res.status;
    lastDetail = await res.text();
    if (res.status !== 404) break;
  }

  const err = new Error(`Gemini HTTP ${lastStatus} (${triedModel}): ${lastDetail.slice(0, 280)}`);
  (err as Error & { status?: number }).status = lastStatus;
  throw err;
}

export async function runStructuredAiTask(args: {
  serviceClient: SupabaseClient;
  purpose: 'content' | 'translation' | 'research' | 'vision';
  prompt: string;
  imageDataUrl?: string;
  jsonMode?: boolean;
  temperature?: number;
  settings?: AiSettingsRow;
  keys?: ResolvedProviderKeys;
}): Promise<AiCompletionResult> {
  const settings = args.settings ?? (await loadAiSettings(args.serviceClient));
  const keys = args.keys ?? (await resolveProviderKeys(args.serviceClient));

  if (settings.primary_provider === 'template_only') {
    throw new Error('AI is paused or set to template-only mode in AI Provider Settings.');
  }

  const order: Array<'groq' | 'gemini'> = [];
  if (settings.primary_provider === 'groq' && settings.groq_enabled && keys.groqKey) {
    order.push('groq');
  } else if (settings.primary_provider === 'gemini' && settings.gemini_enabled && keys.geminiKey) {
    order.push('gemini');
  }

  if (settings.fallback_provider === 'gemini' && settings.gemini_enabled && keys.geminiKey && !order.includes('gemini')) {
    order.push('gemini');
  } else if (settings.fallback_provider === 'groq' && settings.groq_enabled && keys.groqKey && !order.includes('groq')) {
    order.push('groq');
  }

  // If primary key wasn't present, allow whichever key IS configured and enabled
  if (order.length === 0) {
    if (settings.groq_enabled && keys.groqKey) order.push('groq');
    if (settings.gemini_enabled && keys.geminiKey) order.push('gemini');
  }

  if (order.length === 0) {
    throw new Error('No AI provider API key configured. Add GROQ_API_KEY in Groq Settings or GEMINI_API_KEY in Supabase Secrets.');
  }

  const groqModel =
    args.purpose === 'translation'
      ? settings.translation_model
      : args.purpose === 'research'
        ? settings.research_model
        : args.purpose === 'vision'
          ? settings.vision_model
          : settings.content_model;

  const errors: string[] = [];

  for (let i = 0; i < order.length; i += 1) {
    const provider = order[i];
    const usedFallback = i > 0;
    try {
      if (provider === 'groq') {
        const res = await callGroqChat({
          apiKey: keys.groqKey,
          model: groqModel,
          prompt: args.prompt,
          imageDataUrl: args.imageDataUrl,
          jsonMode: args.jsonMode,
          temperature: args.temperature,
        });
        await args.serviceClient
          .from('ai_provider_settings')
          .update({
            last_error: null,
            last_rate_limit: res.rateLimit,
          })
          .eq('id', 'default');
        return {
          provider: `groq:${res.model}`,
          model: res.model,
          rawText: res.text,
          parsedJson: args.jsonMode !== false ? parseJsonSafe(res.text) : undefined,
          rateLimit: res.rateLimit,
          usedFallback,
        };
      }

      const res = await callGeminiChat({
        apiKey: keys.geminiKey,
        preferredModel: settings.fallback_gemini_model,
        prompt: args.prompt,
        imageDataUrl: args.imageDataUrl,
        jsonMode: args.jsonMode,
        temperature: args.temperature,
      });
      return {
        provider: `gemini:${res.model}`,
        model: res.model,
        rawText: res.text,
        parsedJson: args.jsonMode !== false ? parseJsonSafe(res.text) : undefined,
        usedFallback,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${provider}: ${msg}`);
      await args.serviceClient.from('automation_logs').insert({
        workflow_name: 'ai_provider',
        level: i + 1 < order.length ? 'warning' : 'error',
        message: `${provider} request failed${i + 1 < order.length ? ' (falling back)' : ''}: ${msg}`,
        metadata: { purpose: args.purpose },
      });
      if (provider === 'groq') {
        await args.serviceClient
          .from('ai_provider_settings')
          .update({ last_error: msg })
          .eq('id', 'default');
      }
    }
  }

  throw new Error(errors.join(' | '));
}
