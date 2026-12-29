import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  automationService,
  DEFAULT_AI_PROVIDER_SETTINGS,
} from '../lib/automationService';
import type {
  AiFallbackProvider,
  AiPrimaryProvider,
  AiProviderSettings,
  AuthMode,
  GroqModelInfo,
  ProviderKeyStatus,
} from '../types/studio';

interface AiSettingsViewProps {
  focus: 'groq' | 'providers';
  authMode: AuthMode;
  userId?: string;
  isOnline: boolean;
  aiSettings: AiProviderSettings;
  onSaveAiSettings: (next: AiProviderSettings) => Promise<void>;
}

const FALLBACK_MODEL_OPTIONS: GroqModelInfo[] = [
  { id: 'llama-3.3-70b-versatile', ownedBy: 'Meta / Groq', supportsVision: false, active: true },
  { id: 'llama-3.1-8b-instant', ownedBy: 'Meta / Groq', supportsVision: false, active: true },
  { id: 'openai/gpt-oss-120b', ownedBy: 'OpenAI / Groq', supportsVision: false, active: true },
  { id: 'qwen/qwen3-32b', ownedBy: 'Alibaba / Groq', supportsVision: false, active: true },
  { id: 'meta-llama/llama-4-scout-17b-16e-instruct', ownedBy: 'Meta / Groq', supportsVision: true, active: true },
];

export const AiSettingsView: React.FC<AiSettingsViewProps> = ({
  focus,
  authMode,
  isOnline,
  aiSettings,
  onSaveAiSettings,
}) => {
  const [form, setForm] = useState<AiProviderSettings>(aiSettings ?? DEFAULT_AI_PROVIDER_SETTINGS);
  const [keyStatus, setKeyStatus] = useState<ProviderKeyStatus | null>(null);
  const [groqKeyInput, setGroqKeyInput] = useState('');
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [models, setModels] = useState<GroqModelInfo[]>(FALLBACK_MODEL_OPTIONS);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function refreshStatus() {
    if (authMode !== 'supabase' || !isOnline) return;
    setBusy('Loading server-side provider status…');
    try {
      const status = await automationService.fetchProviderStatus();
      if (status) {
        setKeyStatus(status.keys);
        setForm(status.settings);
      }
    } finally {
      setBusy(null);
    }
  }

  useEffect(() => {
    if (authMode !== 'supabase' || !isOnline) return;
    let cancelled = false;
    automationService.fetchProviderStatus().then((status) => {
      if (cancelled || !status) return;
      setKeyStatus(status.keys);
      setForm(status.settings);
    });
    return () => {
      cancelled = true;
    };
  }, [authMode, isOnline]);

  async function handleSaveKey(provider: 'groq' | 'gemini', rawValue: string) {
    setErrorMsg(null);
    setNotice(null);
    if (authMode !== 'supabase' || !isOnline) {
      setErrorMsg('Supabase Cloud session and internet connection are required to save keys securely server-side.');
      return;
    }
    setBusy(`Encrypting & saving ${provider.toUpperCase()} key server-side…`);
    try {
      const res = await automationService.saveServerProviderKey(provider, rawValue);
      if (!res.saved) {
        setErrorMsg(res.error || 'Could not save provider key.');
        return;
      }
      if (provider === 'groq') setGroqKeyInput('');
      else setGeminiKeyInput('');
      setNotice(
        res.cleared
          ? `Cleared DB-stored ${provider.toUpperCase()} override (env secret still active if configured).`
          : `Saved ${provider.toUpperCase()} key (${res.hint}) using server-side AES-GCM encryption. Never exposed in frontend.`,
      );
      await refreshStatus();
    } finally {
      setBusy(null);
    }
  }

  async function handleFetchModels() {
    setErrorMsg(null);
    setNotice(null);
    setBusy('Fetching live validated models from Groq API…');
    try {
      const list = await automationService.listGroqModels();
      if (list.length > 0) {
        setModels(list);
        setNotice(`Loaded ${list.length} active model(s) directly from api.groq.com/openai/v1/models.`);
      } else {
        setNotice('Groq returned an empty model list; showing standard defaults.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to fetch Groq models.');
    } finally {
      setBusy(null);
    }
  }

  async function handleTestGroq() {
    setErrorMsg(null);
    setNotice(null);
    setBusy(`Testing Groq API with model "${form.contentModel}"…`);
    try {
      const res = await automationService.testGroqConnection(form.contentModel);
      if (res.availableModels && res.availableModels.length > 0) {
        setModels(res.availableModels);
      }
      if (!res.ok) {
        setErrorMsg(res.message || 'Groq connection test failed.');
      } else {
        setNotice(
          res.autoSwitched
            ? `Groq Connected! Auto-switched to accessible model "${res.model}" and updated defaults.`
            : `Groq Connected (${res.model})! Rate-limit headers captured below.`,
        );
      }
      await refreshStatus();
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setNotice(null);
    setBusy('Saving AI provider & model configuration…');
    try {
      await onSaveAiSettings({
        ...form,
        allowPaidServices: false,
        updatedAt: new Date().toISOString(),
      });
      setNotice('Saved AI Provider & Model settings.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setBusy(null);
    }
  }

  const visionModels = models.filter((m) => m.supportsVision);
  const textModels = models;

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-teal-900 to-emerald-900 p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-emerald-300 font-semibold">
              {focus === 'groq' ? 'Groq Console Integration' : 'Modular AI Provider Routing'}
            </p>
            <h2 className="text-2xl font-bold mt-1">
              {focus === 'groq' ? 'Groq AI Settings & Model Validator' : 'AI Provider & Fallback Settings'}
            </h2>
            <p className="text-sm text-teal-100 mt-1 max-w-2xl">
              API keys are stored strictly on the server (Supabase Edge Function secrets or AES-GCM encrypted
              server-only storage) and are never written to browser localStorage, GitHub, or frontend code.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshStatus()}
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-semibold hover:bg-white/25"
          >
            <RefreshCw className="w-4 h-4" /> Refresh Server Status
          </button>
        </div>
      </div>

      {busy && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
          {busy}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Server-side API Keys Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-teal-700" /> Groq API Key (console.groq.com)
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                keyStatus?.groqConfigured
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {keyStatus?.groqConfigured
                ? `Configured (${keyStatus.groqSource}: ${keyStatus.groqHint})`
                : 'Not configured'}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Free tier keys start with <code className="bg-slate-100 px-1 rounded">gsk_...</code>. Recommended CLI option:{' '}
            <code className="bg-slate-100 px-1 rounded">npx.cmd supabase secrets set GROQ_API_KEY=...</code>, or save encrypted here:
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              value={groqKeyInput}
              onChange={(e) => setGroqKeyInput(e.target.value)}
              placeholder="Paste gsk_... key (stored encrypted on server)"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => void handleSaveKey('groq', groqKeyInput)}
              disabled={!groqKeyInput.trim() || Boolean(busy)}
              className="rounded-xl bg-teal-700 text-white px-4 py-2 text-xs font-semibold hover:bg-teal-800 disabled:opacity-50"
            >
              Save Encrypted
            </button>
            {keyStatus?.groqSource === 'encrypted_db' && (
              <button
                type="button"
                onClick={() => void handleSaveKey('groq', '')}
                title="Remove encrypted DB key"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs text-rose-700 hover:bg-rose-50"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleTestGroq()}
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white px-3.5 py-2 text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" /> Test Groq Connection
            </button>
            <button
              type="button"
              onClick={() => void handleFetchModels()}
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Fetch Live Groq Models
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-indigo-700" /> Google Gemini Fallback + Podcast TTS Key
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                keyStatus?.geminiConfigured
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {keyStatus?.geminiConfigured
                ? `Configured (${keyStatus.geminiSource}: ${keyStatus.geminiHint})`
                : 'Checking Supabase secret…'}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Powers automatic fallback when Groq hits free-tier limits, plus Gemini Multi-Speaker / Solo Podcast TTS audio.
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              value={geminiKeyInput}
              onChange={(e) => setGeminiKeyInput(e.target.value)}
              placeholder="Optional override GEMINI_API_KEY"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => void handleSaveKey('gemini', geminiKeyInput)}
              disabled={!geminiKeyInput.trim() || Boolean(busy)}
              className="rounded-xl bg-indigo-700 text-white px-4 py-2 text-xs font-semibold hover:bg-indigo-800 disabled:opacity-50"
            >
              Save Encrypted
            </button>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 space-y-1">
            <div>
              Last Groq Test:{' '}
              <strong className="text-slate-900">
                {form.lastTestStatus || 'Not tested yet'}
              </strong>
              {form.lastTestedAt ? ` (${new Date(form.lastTestedAt).toLocaleString()})` : ''}
            </div>
            {Object.keys(form.lastRateLimit || {}).length > 0 && (
              <div className="text-[11px] font-mono text-teal-800">
                Remaining Requests: {form.lastRateLimit['x-ratelimit-remaining-requests'] ?? '—'} /{' '}
                {form.lastRateLimit['x-ratelimit-limit-requests'] ?? '—'} • Remaining Tokens:{' '}
                {form.lastRateLimit['x-ratelimit-remaining-tokens'] ?? '—'}
              </div>
            )}
            {form.lastError && (
              <div className="text-rose-700">Last Error: {form.lastError}</div>
            )}
          </div>
        </div>
      </div>

      {/* Model Routing & Per-Task Configuration */}
      <form onSubmit={handleSaveSettings} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">
            Modular Provider Routing & Task-Specific Models
          </h3>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-medium text-emerald-800">
            <ShieldCheck className="w-3.5 h-3.5" /> Free-First Mode Active (Paid APIs Disabled)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block text-xs font-medium text-slate-700">
            Primary AI Provider
            <select
              value={form.primaryProvider}
              onChange={(e) =>
                setForm((p) => ({ ...p, primaryProvider: e.target.value as AiPrimaryProvider }))
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="groq">Groq API (Fast Free Tier)</option>
              <option value="gemini">Google Gemini</option>
              <option value="template_only">Pause AI (Templates Only)</option>
            </select>
          </label>

          <label className="block text-xs font-medium text-slate-700">
            Automatic Fallback Provider
            <select
              value={form.fallbackProvider}
              onChange={(e) =>
                setForm((p) => ({ ...p, fallbackProvider: e.target.value as AiFallbackProvider }))
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="gemini">Google Gemini</option>
              <option value="groq">Groq API</option>
              <option value="none">None (Save Draft Pending)</option>
            </select>
          </label>

          <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-800 self-end">
            <input
              type="checkbox"
              checked={form.groqEnabled}
              onChange={(e) => setForm((p) => ({ ...p, groqEnabled: e.target.checked }))}
              className="h-4 w-4 rounded accent-teal-700"
            />
            Enable Groq Engine
          </label>

          <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-800 self-end">
            <input
              type="checkbox"
              checked={form.geminiEnabled}
              onChange={(e) => setForm((p) => ({ ...p, geminiEnabled: e.target.checked }))}
              className="h-4 w-4 rounded accent-teal-700"
            />
            Enable Gemini Fallback & TTS
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block text-xs font-medium text-slate-700">
            Content Generation & Rewriting Model (Groq)
            <select
              value={form.contentModel}
              onChange={(e) => setForm((p) => ({ ...p, contentModel: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {!textModels.some((m) => m.id === form.contentModel) && (
                <option value={form.contentModel}>{form.contentModel}</option>
              )}
              {textModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} ({m.ownedBy})
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-medium text-slate-700">
            Translation Model (Groq)
            <select
              value={form.translationModel}
              onChange={(e) => setForm((p) => ({ ...p, translationModel: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {!textModels.some((m) => m.id === form.translationModel) && (
                <option value={form.translationModel}>{form.translationModel}</option>
              )}
              {textModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} ({m.ownedBy})
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-medium text-slate-700">
            Daily Research & Deduplication Model (Groq)
            <select
              value={form.researchModel}
              onChange={(e) => setForm((p) => ({ ...p, researchModel: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {!textModels.some((m) => m.id === form.researchModel) && (
                <option value={form.researchModel}>{form.researchModel}</option>
              )}
              {textModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} ({m.ownedBy})
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-medium text-slate-700">
            Vision / Image Poster OCR Model (Groq Multimodal)
            <select
              value={form.visionModel}
              onChange={(e) => setForm((p) => ({ ...p, visionModel: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {!visionModels.some((m) => m.id === form.visionModel) && (
                <option value={form.visionModel}>{form.visionModel}</option>
              )}
              {visionModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} (Vision)
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={Boolean(busy)}
            className="rounded-xl bg-teal-700 text-white px-5 py-2.5 text-sm font-semibold hover:bg-teal-800 disabled:opacity-50"
          >
            Save AI Configuration
          </button>
        </div>
      </form>
    </div>
  );
};
