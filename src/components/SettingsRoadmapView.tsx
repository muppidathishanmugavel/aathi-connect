import React, { useMemo, useState } from 'react';
import { CheckCircle2, Cloud, ExternalLink, HardDrive, Info, Search, Shield, Sparkles } from 'lucide-react';
import { ALL_LANGUAGES } from '../data/indianLanguages';
import { AATHI_PROFILES } from '../data/uiStrings';
import { isSupabaseConfigured } from '../lib/supabase';
import type { AuthSession, UILanguage, UsageStats } from '../types/studio';

interface SettingsRoadmapViewProps {
  uiLang: UILanguage;
  onToggleUiLang: () => void;
  session: AuthSession;
  isOnline: boolean;
  usage: UsageStats;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

const ROADMAP = [
  {
    phase: 'Phase 1 (Completed — Active)',
    status: 'active',
    items: [
      'Installable mobile-first PWA with offline IndexedDB cache',
      'Admin login (Supabase Auth + RLS / Local SHA-256 fallback)',
      'Manual opportunity input + client-side PDF text extraction',
      'Bilingual Tamil & English A–M content generator (100% free templates + optional Edge AI)',
      'Editable HTML/CSS/QR Poster Studio (6 sizes, 8 styles, PNG/JPG download)',
      'Content library, deadline list, preview & mandatory human approval audit',
    ],
  },
  {
    phase: 'Phase 2 (Completed — Active)',
    status: 'active',
    items: [
      'All 22 scheduled Indian languages + English with RTL Urdu/Kashmiri/Sindhi & Noto fonts',
      'Translation Centre with Gemini AI batch translation & side-by-side manual review',
      'Location & District Manager (India → State/UT → District → City/Local Area)',
      'Smart Hashtag Explorer (Relevant, Regional, Manual Topics — no fake trend data)',
      'Official Aathi Connect logo & social profile quick-links integrated',
    ],
  },
  {
    phase: 'Phase 3 (Completed — Active)',
    status: 'active',
    items: [
      'Meta Graph API (Instagram Professional & Facebook Pages) & YouTube Data API v3 gateway',
      'Location & Language Publishing Matrix with duplicate prevention & bulk approval gate',
      'Scheduling (IST) & Publishing Audit Logs + Manual Publishing Package fallback',
    ],
  },
  {
    phase: 'Phase 4 (Completed — Active)',
    status: 'active',
    items: [
      'Browser-side Poster Slideshow & Background Explainer video export (Canvas + MediaRecorder)',
      'Talking Photo framed presenter mode with Web Speech preview & AI media disclosures',
      'Monthly Content Calendar & 10-status approval workflow pipeline',
    ],
  },
  {
    phase: 'Phase 5 (Completed — Active)',
    status: 'active',
    items: [
      'Monetisation & Platform Policy Compliance Centre with dated official policy links',
      '10-point per-post compliance checklist & risk evaluation',
      'Real studio analytics & CSV report export (zero fabricated data)',
    ],
  },
];

export const SettingsRoadmapView: React.FC<SettingsRoadmapViewProps> = ({
  uiLang,
  onToggleUiLang,
  session,
  isOnline,
  usage,
  canInstallPwa,
  onInstallPwa,
}) => {
  const [search, setSearch] = useState('');

  const langs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ALL_LANGUAGES;
    return ALL_LANGUAGES.filter(
      (l) =>
        l.nameEn.toLowerCase().includes(q) ||
        l.nameNative.toLowerCase().includes(q) ||
        l.script.toLowerCase().includes(q),
    );
  }, [search]);

  return (
    <div className="space-y-6">
      {/* System Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            {isSupabaseConfigured ? (
              <Cloud className="w-4 h-4 text-teal-700" />
            ) : (
              <HardDrive className="w-4 h-4 text-amber-600" />
            )}
            Storage, Auth & PWA Status
          </h3>
          <div className="text-xs space-y-1.5 text-slate-700">
            <p>
              <strong>Active Mode:</strong>{' '}
              {session.mode === 'supabase'
                ? 'Supabase Cloud + Offline IndexedDB Mirror'
                : 'Local Browser Mode (IndexedDB)'}
            </p>
            <p>
              <strong>Signed-in Admin:</strong> {session.fullName} ({session.email})
            </p>
            <p>
              <strong>Network:</strong> {isOnline ? 'Online' : 'Offline (drafts & posters work offline)'}
            </p>
            <p>
              <strong>Interface Language:</strong> {uiLang === 'en' ? 'English' : 'தமிழ் (Tamil)'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={onToggleUiLang}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold cursor-pointer"
            >
              Switch Interface to {uiLang === 'en' ? 'தமிழ்' : 'English'}
            </button>
            {canInstallPwa && (
              <button
                type="button"
                onClick={onInstallPwa}
                className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer"
              >
                Install Aathi Connect Studio PWA
              </button>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <Shield className="w-4 h-4 text-teal-700" />
            Cost & API Transparency
          </h3>
          <ul className="text-xs text-slate-700 space-y-1.5 list-disc pl-4">
            <li>Essential features (manual entry, template generation, poster PNG/JPG export, approvals) cost ₹0.</li>
            <li>No API secrets or OAuth tokens are ever stored in frontend code.</li>
            <li>
              AI generation & translation never claim unlimited free quota; if offline or unconfigured, the app falls back to deterministic factual templates.
            </li>
            <li>
              Live stats recorded locally: {usage.templateGenerations} template runs, {usage.aiGenerations} AI runs, {usage.postersExported} poster exports.
            </li>
          </ul>
        </div>
      </div>

      {/* Gemini AI Edge Function & Aathi Connect Profiles */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-700" />
            Connect Your Gemini API Key (Server-Side Only)
          </h3>
          <p className="text-xs text-slate-600">
            Never put your Gemini API key in Vercel <code>VITE_*</code> variables. Store it securely in Supabase Edge Function secrets:
          </p>
          <pre className="bg-slate-900 text-slate-100 rounded-xl p-3 text-[11px] overflow-x-auto">
{`npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase secrets set GEMINI_API_KEY=your_gemini_key
npx supabase functions deploy generate-content`}
          </pre>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center gap-3">
            <img
              src={AATHI_PROFILES.logoPath}
              alt="Aathi Connect"
              className="w-10 h-10 rounded-full border border-slate-200 object-cover"
            />
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Official Aathi Connect Profiles</h3>
              <p className="text-[11px] text-slate-500">Learn | Grow | Build Your Future</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <a
              href={AATHI_PROFILES.instagramUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 font-semibold"
            >
              <span>Instagram ({AATHI_PROFILES.instagramHandle})</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
            </a>
            <a
              href={AATHI_PROFILES.facebookUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 font-semibold"
            >
              <span>Facebook Page</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
            </a>
            <a
              href={AATHI_PROFILES.youtubeUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 font-semibold"
            >
              <span>YouTube ({AATHI_PROFILES.youtubeHandle})</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
            </a>
            <a
              href={AATHI_PROFILES.telegramUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 font-semibold"
            >
              <span>Telegram Channel</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
            </a>
          </div>
        </div>
      </div>

      {/* Language Directory */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">
              Supported Languages Directory (All 22 Scheduled Indian Languages + English)
            </h3>
            <p className="text-xs text-slate-500">
              All 23 languages are enabled in Translation Centre, Hashtag Explorer, and Regional Poster Studio.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search language or script…"
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {langs.map((l) => (
            <div
              key={l.code}
              className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 text-xs"
            >
              <div>
                <p className="font-bold text-slate-900">
                  {l.nameEn} • {l.nameNative}
                </p>
                <p className="text-[11px] text-slate-500">
                  Script: {l.script} {l.isRtl ? '• RTL' : ''}
                </p>
              </div>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  l.phase2Supported
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {l.phase2Supported ? 'Active' : 'Planned'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Phase 1-5 Roadmap */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
          <Info className="w-4 h-4 text-teal-700" />
          Phased Development Roadmap
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ROADMAP.map((r) => (
            <div
              key={r.phase}
              className={`rounded-xl border p-4 space-y-2 ${
                r.status === 'active'
                  ? 'border-teal-300 bg-teal-50/50'
                  : 'border-slate-200 bg-slate-50/60'
              }`}
            >
              <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                {r.status === 'active' && <CheckCircle2 className="w-4 h-4 text-teal-700" />}
                {r.phase}
              </p>
              <ul className="text-xs text-slate-700 space-y-1 list-disc pl-4">
                {r.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
