import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FolderKanban,
  Languages,
  LayoutTemplate,
  Mic2,
  Search,
  Send,
  Sliders,
  Trash2,
  Video,
} from 'lucide-react';
import { ALL_LANGUAGES, CORE_LANGUAGE_CODES, CORE_LANGUAGES } from '../../data/indianLanguages';
import { PODCAST_OUTPUT_SPECS } from '../../lib/podcastMedia';
import { DEFAULT_PODCAST_VOICE_SETTINGS, podcastService } from '../../lib/podcastService';
import type {
  PodcastDialogueLine,
  PodcastOutputFormat,
  PodcastProject,
  PodcastProviderAvailability,
  PodcastTtsProvider,
  PodcastVisualStyle,
  PodcastVoiceSettings,
} from '../../types/podcast';
import type { LanguageCode } from '../../types/studio';

export type PodcastSecondarySection =
  | 'podcast_library'
  | 'podcast_voices'
  | 'podcast_video_settings'
  | 'podcast_languages'
  | 'podcast_templates'
  | 'podcast_history';

interface PodcastSettingsAndLibraryViewProps {
  section: PodcastSecondarySection;
  projects: PodcastProject[];
  activeProject?: PodcastProject;
  voiceSettings: PodcastVoiceSettings;
  isOnline: boolean;
  onOpenProject: (id: string) => void;
  onSaveProject: (proj: PodcastProject) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onSaveVoiceSettings: (next: PodcastVoiceSettings) => Promise<void>;
  onApplyTemplateToCreator: (preset: Partial<PodcastProject>) => void;
  onQueueForPublishing: (proj: PodcastProject) => Promise<void>;
}

const GEMINI_VOICE_OPTIONS = [
  { id: 'Puck', label: 'Puck (Male — Warm Host)' },
  { id: 'Charon', label: 'Charon (Male — Deep Anchor)' },
  { id: 'Fenrir', label: 'Fenrir (Male — Energetic)' },
  { id: 'Orus', label: 'Orus (Male — Formal Brief)' },
  { id: 'Kore', label: 'Kore (Female — Clear Conversational)' },
  { id: 'Aoede', label: 'Aoede (Female — Warm Presenter)' },
  { id: 'Leda', label: 'Leda (Female — Bright Youth)' },
  { id: 'Zephyr', label: 'Zephyr (Female — Calm Narrator)' },
];

const PODCAST_TEMPLATES = [
  {
    id: 'govt_reel_30s',
    name: '30-Sec Govt Scheme Alert (Vertical)',
    desc: 'Crisp single-presenter vertical video for YouTube Shorts & Instagram Reels.',
    patch: {
      format: 'single_presenter' as const,
      durationPreset: '30s' as const,
      visualStyle: 'talking_presenter' as const,
      outputFormat: 'youtube_shorts' as const,
      shortFormMode: true,
    },
  },
  {
    id: 'two_host_90s',
    name: '90-Sec Two-Host Studio Show (YouTube)',
    desc: 'Conversational Arjun & Divya dialogue in full Podcast Studio landscape layout.',
    patch: {
      format: 'two_presenter' as const,
      durationPreset: '90s' as const,
      visualStyle: 'podcast_studio' as const,
      outputFormat: 'youtube_landscape' as const,
      shortFormMode: false,
    },
  },
  {
    id: 'explainer_poster_2m',
    name: '2-Min Poster Information Explainer',
    desc: 'Uses your announcement poster + voiceover + synchronized subtitles.',
    patch: {
      format: 'single_presenter' as const,
      durationPreset: '2m' as const,
      visualStyle: 'information_explainer' as const,
      outputFormat: 'instagram_reels' as const,
      shortFormMode: false,
    },
  },
  {
    id: 'deep_dive_3m',
    name: '3-Min Career & Scholarship Deep Dive',
    desc: 'Detailed Q&A podcast covering eligibility, documents, and exam timeline.',
    patch: {
      format: 'two_presenter' as const,
      durationPreset: '3m' as const,
      visualStyle: 'podcast_studio' as const,
      outputFormat: 'youtube_landscape' as const,
      shortFormMode: false,
    },
  },
];

export const PodcastSettingsAndLibraryView: React.FC<PodcastSettingsAndLibraryViewProps> = ({
  section,
  projects,
  activeProject,
  voiceSettings,
  isOnline,
  onOpenProject,
  onSaveProject,
  onDeleteProject,
  onSaveVoiceSettings,
  onApplyTemplateToCreator,
  onQueueForPublishing,
}) => {
  const [vForm, setVForm] = useState<PodcastVoiceSettings>(
    voiceSettings ?? DEFAULT_PODCAST_VOICE_SETTINGS,
  );
  const [providerAvail, setProviderAvail] = useState<PodcastProviderAvailability | null>(null);
  const [termKey, setTermKey] = useState('');
  const [termSpoken, setTermSpoken] = useState('');
  const [langSearch, setLangSearch] = useState('');
  const [selectedLangs, setSelectedLangs] = useState<LanguageCode[]>(
    activeProject?.selectedLanguages ?? ['en', 'ta'],
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOnline) return;
    let cancelled = false;
    podcastService.fetchProviderStatus().then((res) => {
      if (!cancelled && res) setProviderAvail(res);
    });
    return () => {
      cancelled = true;
    };
  }, [isOnline]);

  if (section === 'podcast_library') {
    return (
      <div className="space-y-5 max-w-6xl">
        <div className="rounded-2xl bg-slate-900 p-5 text-white flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <FolderKanban className="w-5 h-5 text-amber-400" /> Podcast Library ({projects.length})
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              Open any saved episode in the editor, translate into more Indian languages, or queue into Publishing Matrix.
            </p>
          </div>
        </div>

        {notice && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-900">
            {notice}
          </div>
        )}

        {projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
            No podcasts created yet. Open <strong>Create Podcast</strong> to generate your first episode!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projects.map((p) => (
              <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap gap-1.5 text-[10px] font-bold uppercase">
                      <span className="rounded-full bg-teal-50 text-teal-800 px-2 py-0.5">
                        {p.format.replace(/_/g, ' ')}
                      </span>
                      <span className="rounded-full bg-indigo-50 text-indigo-800 px-2 py-0.5">
                        {p.durationPreset}
                      </span>
                      <span className="rounded-full bg-slate-100 text-slate-700 px-2 py-0.5">
                        {p.status}
                      </span>
                    </div>
                    <h3 className="font-bold text-slate-900 mt-1.5">
                      {p.podcastTitle || p.announcementTitle}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {p.dialogues.length} turns • {Object.keys(p.translations).length} extra translation(s)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteProject(p.id)}
                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                    title="Delete podcast"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onOpenProject(p.id)}
                    className="rounded-xl bg-teal-700 text-white px-3.5 py-1.5 text-xs font-semibold hover:bg-teal-800"
                  >
                    Open in Editor
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void onQueueForPublishing(p).then(() =>
                        setNotice(`Added "${p.podcastTitle || p.announcementTitle}" to Publishing Matrix (Pending Approval).`),
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Send className="w-3.5 h-3.5" /> Queue for Publishing
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (section === 'podcast_voices') {
    return (
      <div className="space-y-5 max-w-4xl">
        <div className="rounded-2xl bg-slate-900 p-5 text-white">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Mic2 className="w-5 h-5 text-amber-400" /> Podcast Voice Settings & Modular TTS Engine
          </h2>
          <p className="text-xs text-slate-300 mt-1">
            Configure Male/Female presenter voices, speaking speed, pitch, inter-turn pauses, and pronunciation corrections.
          </p>
        </div>

        {notice && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
          </div>
        )}

        {providerAvail && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {(Object.entries(providerAvail.ttsProviders) as Array<[PodcastTtsProvider, { available: boolean; tier: string; note: string }]>).map(([id, info]) => (
              <div key={id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <strong className="uppercase text-slate-900">{id.replace(/_/g, ' ')}</strong>
                  <span
                    className={`rounded-full px-2 py-0.5 font-semibold ${
                      info.available ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {info.available ? 'Available' : 'Not Configured'} ({info.tier})
                  </span>
                </div>
                <p className="text-slate-600">{info.note}</p>
              </div>
            ))}
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="font-semibold text-slate-700">
              TTS Provider
              <select
                value={vForm.ttsProvider}
                onChange={(e) => setVForm((p) => ({ ...p, ttsProvider: e.target.value as PodcastTtsProvider }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="gemini_tts">Gemini 2.5 Flash TTS (Free Tier)</option>
                <option value="google_cloud_tts">Google Cloud TTS (Optional Server Key)</option>
                <option value="browser_preview">Browser SpeechSynthesis (Free Preview)</option>
                <option value="user_upload">User Recorded / Uploaded Audio</option>
              </select>
            </label>

            <label className="font-semibold text-slate-700">
              Single Presenter Voice
              <select
                value={vForm.singleVoiceId}
                onChange={(e) => setVForm((p) => ({ ...p, singleVoiceId: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {GEMINI_VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>{v.label}</option>
                ))}
              </select>
            </label>

            <label className="font-semibold text-slate-700">
              Two-Presenter: Host 1 (Male)
              <select
                value={vForm.presenter1VoiceId}
                onChange={(e) => setVForm((p) => ({ ...p, presenter1VoiceId: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {GEMINI_VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>{v.label}</option>
                ))}
              </select>
            </label>

            <label className="font-semibold text-slate-700">
              Two-Presenter: Co-Host 2 (Female)
              <select
                value={vForm.presenter2VoiceId}
                onChange={(e) => setVForm((p) => ({ ...p, presenter2VoiceId: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {GEMINI_VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>{v.label}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <label className="font-semibold text-slate-700">
              Speed ({vForm.voiceSpeed}x)
              <input
                type="range"
                min={0.75}
                max={1.35}
                step={0.05}
                value={vForm.voiceSpeed}
                onChange={(e) => setVForm((p) => ({ ...p, voiceSpeed: Number(e.target.value) }))}
                className="mt-1 w-full accent-teal-700"
              />
            </label>
            <label className="font-semibold text-slate-700">
              Pitch ({vForm.voicePitch})
              <input
                type="range"
                min={0.75}
                max={1.3}
                step={0.05}
                value={vForm.voicePitch}
                onChange={(e) => setVForm((p) => ({ ...p, voicePitch: Number(e.target.value) }))}
                className="mt-1 w-full accent-teal-700"
              />
            </label>
            <label className="font-semibold text-slate-700">
              Volume ({vForm.voiceVolume})
              <input
                type="range"
                min={0.3}
                max={1.4}
                step={0.1}
                value={vForm.voiceVolume}
                onChange={(e) => setVForm((p) => ({ ...p, voiceVolume: Number(e.target.value) }))}
                className="mt-1 w-full accent-teal-700"
              />
            </label>
            <label className="font-semibold text-slate-700">
              Turn Pause ({vForm.pauseMs}ms)
              <input
                type="range"
                min={100}
                max={1500}
                step={50}
                value={vForm.pauseMs}
                onChange={(e) => setVForm((p) => ({ ...p, pauseMs: Number(e.target.value) }))}
                className="mt-1 w-full accent-teal-700"
              />
            </label>
          </div>

          {/* Pronunciation Dictionary */}
          <div className="border-t border-slate-100 pt-4 space-y-2">
            <p className="font-bold text-slate-800 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-teal-700" /> Pronunciation Corrections
            </p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(vForm.pronunciationMap).map(([term, spoken]) => (
                <span
                  key={term}
                  className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px]"
                >
                  <strong>{term}</strong> → {spoken}
                  <button
                    type="button"
                    onClick={() => {
                      const copy = { ...vForm.pronunciationMap };
                      delete copy[term];
                      setVForm((p) => ({ ...p, pronunciationMap: copy }));
                    }}
                    className="text-rose-600 font-bold"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={termKey}
                onChange={(e) => setTermKey(e.target.value)}
                placeholder="Acronym / word (e.g. ISRO)"
                className="rounded-xl border border-slate-300 px-3 py-1.5"
              />
              <input
                value={termSpoken}
                onChange={(e) => setTermSpoken(e.target.value)}
                placeholder="Spoken form (e.g. I S R O)"
                className="rounded-xl border border-slate-300 px-3 py-1.5"
              />
              <button
                type="button"
                onClick={() => {
                  if (!termKey.trim() || !termSpoken.trim()) return;
                  setVForm((p) => ({
                    ...p,
                    pronunciationMap: { ...p.pronunciationMap, [termKey.trim()]: termSpoken.trim() },
                  }));
                  setTermKey('');
                  setTermSpoken('');
                }}
                className="rounded-xl border border-slate-300 px-3 py-1.5 font-semibold hover:bg-slate-50"
              >
                Add Rule
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                void onSaveVoiceSettings({ ...vForm, updatedAt: new Date().toISOString() }).then(() =>
                  setNotice('Saved Podcast Voice Settings cleanly.'),
                )
              }
              className="rounded-xl bg-teal-700 text-white px-5 py-2 text-xs font-bold hover:bg-teal-800"
            >
              Save Voice Settings
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'podcast_video_settings') {
    return (
      <div className="space-y-5 max-w-4xl">
        <div className="rounded-2xl bg-slate-900 p-5 text-white">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Video className="w-5 h-5 text-amber-400" /> Podcast Video Settings & Output Formats
          </h2>
          <p className="text-xs text-slate-300 mt-1">
            Free client-side HTML5 Canvas + WebAudio MediaRecorder renderer supporting all 3 studio visual styles.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
          <h3 className="font-bold text-slate-900 text-sm">Supported Output Aspect Ratios</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(Object.entries(PODCAST_OUTPUT_SPECS) as Array<[PodcastOutputFormat, { label: string; width: number; height: number; ratio: string }]>).map(([k, spec]) => (
              <div key={k} className="rounded-xl border border-slate-200 p-3 space-y-1">
                <p className="font-bold text-slate-900">{spec.label}</p>
                <p className="text-slate-500">Aspect {spec.ratio} • {spec.width}×{spec.height}px</p>
              </div>
            ))}
          </div>

          {activeProject && (
            <div className="border-t border-slate-100 pt-4 space-y-3">
              <p className="font-bold text-slate-900">Active Project Video Style ({activeProject.podcastTitle || activeProject.announcementTitle})</p>
              <div className="flex flex-wrap gap-2">
                {(['podcast_studio', 'talking_presenter', 'information_explainer'] as PodcastVisualStyle[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => void onSaveProject({ ...activeProject, visualStyle: st })}
                    className={`rounded-xl px-4 py-2 font-semibold border ${
                      activeProject.visualStyle === st
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {st.replace(/_/g, ' ').toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (section === 'podcast_languages') {
    const filtered = ALL_LANGUAGES.filter(
      (l) =>
        !langSearch.trim() ||
        l.nameEn.toLowerCase().includes(langSearch.toLowerCase()) ||
        l.nameNative.toLowerCase().includes(langSearch.toLowerCase()),
    );

    async function handleBatchTranslatePodcast() {
      if (!activeProject) return;
      setBusy(`Translating podcast into ${selectedLangs.length} language(s)…`);
      setNotice(null);
      try {
        const nextTranslations = { ...activeProject.translations };
        for (const lc of selectedLangs) {
          const res = await podcastService.translateScript({
            targetLanguage: lc,
            script: {
              podcast_title: activeProject.podcastTitle || activeProject.announcementTitle,
              closing: activeProject.closing,
              presenters: activeProject.dialogues.map((d) => ({
                name: d.speakerName,
                role: d.speakerRole,
                voice: d.voiceGender,
                dialogue: d.dialogueText,
              })),
              youtube_title: activeProject.youtubeTitle,
              youtube_description: activeProject.youtubeDescription,
              instagram_caption: activeProject.instagramCaption,
              facebook_caption: activeProject.facebookCaption,
            },
          });
          const d = res.data ?? {};
          const dlgs: PodcastDialogueLine[] = (Array.isArray(d.presenters) ? d.presenters : []).map(
            (item, idx) => {
              const obj = item as Record<string, unknown>;
              return {
                id: crypto.randomUUID(),
                turnIndex: idx,
                speakerName: String(obj.name ?? activeProject.presenter1Name),
                speakerRole: String(obj.role ?? 'Host'),
                voiceGender: (String(obj.voice ?? 'female') === 'male' ? 'male' : 'female') as 'male' | 'female',
                dialogueText: String(obj.dialogue ?? ''),
                spokenCleanText: String(obj.spokenClean ?? obj.dialogue ?? ''),
                startMs: 0,
                endMs: 0,
                status: 'ready',
              };
            },
          );
          nextTranslations[lc] = {
            languageCode: lc,
            translatedTitle: String(d.podcast_title || activeProject.podcastTitle),
            translatedDescription: String(d.youtube_description || ''),
            translatedIgCaption: String(d.instagram_caption || ''),
            translatedFbCaption: String(d.facebook_caption || ''),
            closing: String(d.closing || activeProject.closing),
            dialogues: dlgs,
            voiceAvailable: res.voiceAvailable,
            fallbackNote: res.voiceAvailabilityNote,
            confidenceStatus: (d.confidence as 'high' | 'needs_review' | 'uncertain') ?? 'needs_review',
          };
        }
        await onSaveProject({
          ...activeProject,
          selectedLanguages: selectedLangs,
          translations: nextTranslations,
          updatedAt: new Date().toISOString(),
        });
        setNotice(`Translated podcast script & captions into ${selectedLangs.length} language(s)!`);
      } finally {
        setBusy(null);
      }
    }

    return (
      <div className="space-y-5 max-w-5xl">
        <div className="rounded-2xl bg-slate-900 p-5 text-white">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Languages className="w-5 h-5 text-amber-400" /> Multilingual Podcast Studio (All 23 Languages)
          </h2>
          <p className="text-xs text-slate-300 mt-1">
            Translate scripts, titles, subtitles, and captions across English + 22 scheduled Indian languages while
            transparently checking voice provider availability.
          </p>
        </div>

        {busy && <div className="rounded-xl bg-teal-50 border border-teal-200 px-4 py-2.5 text-xs text-teal-900">{busy}</div>}
        {notice && <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-900">{notice}</div>}

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={langSearch}
                onChange={(e) => setLangSearch(e.target.value)}
                placeholder="Search Tamil, Hindi, Malayalam…"
                className="w-full rounded-xl border border-slate-300 pl-8 pr-3 py-1.5"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedLangs([...CORE_LANGUAGE_CODES])}
                className="rounded-xl bg-teal-50 border border-teal-200 text-teal-800 px-3 py-1.5 font-semibold"
              >
                Core 6 ({CORE_LANGUAGES.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedLangs(ALL_LANGUAGES.map((l) => l.code))}
                className="rounded-xl border border-slate-300 px-3 py-1.5 font-semibold"
              >
                All 23 Languages
              </button>
              {activeProject && (
                <button
                  type="button"
                  disabled={Boolean(busy) || !isOnline}
                  onClick={() => void handleBatchTranslatePodcast()}
                  className="rounded-xl bg-teal-700 text-white px-4 py-1.5 font-bold hover:bg-teal-800 disabled:opacity-50"
                >
                  Translate Active Podcast ({selectedLangs.length})
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto p-2 rounded-xl bg-slate-50 border border-slate-200">
            {filtered.map((l) => {
              const active = selectedLangs.includes(l.code);
              return (
                <button
                  key={l.code}
                  type="button"
                  onClick={() =>
                    setSelectedLangs((prev) =>
                      prev.includes(l.code) ? prev.filter((c) => c !== l.code) : [...prev, l.code],
                    )
                  }
                  className={`rounded-full px-3 py-1 border font-semibold ${
                    active ? 'bg-teal-700 text-white border-teal-700' : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {l.nameEn} ({l.nameNative})
                </button>
              );
            })}
          </div>

          {activeProject && Object.values(activeProject.translations).length > 0 && (
            <div className="space-y-2 pt-2">
              <h3 className="font-bold text-slate-900">Translated Podcast Versions</h3>
              {Object.values(activeProject.translations).map((tr) => (
                <div key={tr.languageCode} className="rounded-xl border border-slate-200 p-3 space-y-1">
                  <div className="flex justify-between">
                    <strong className="text-slate-900">
                      {tr.languageCode.toUpperCase()} — {tr.translatedTitle}
                    </strong>
                    <span className="text-[11px] font-semibold text-teal-700">
                      {tr.voiceAvailable ? 'TTS Voice Supported' : 'Manual / Upload Audio Recommended'}
                    </span>
                  </div>
                  <p className="text-slate-600">{tr.fallbackNote}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (section === 'podcast_templates') {
    return (
      <div className="space-y-5 max-w-5xl">
        <div className="rounded-2xl bg-slate-900 p-5 text-white">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <LayoutTemplate className="w-5 h-5 text-amber-400" /> Podcast Production Templates
          </h2>
          <p className="text-xs text-slate-300 mt-1">
            Apply a pre-configured studio template directly into Create Podcast.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PODCAST_TEMPLATES.map((tpl) => (
            <div key={tpl.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="font-bold text-slate-900">{tpl.name}</h3>
              <p className="text-xs text-slate-600">{tpl.desc}</p>
              <button
                type="button"
                onClick={() => onApplyTemplateToCreator(tpl.patch)}
                className="rounded-xl bg-teal-700 text-white px-4 py-2 text-xs font-bold hover:bg-teal-800"
              >
                Use Template in Studio
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // podcast_history
  const allExports = projects.flatMap((p) =>
    p.exportHistory.map((ex) => ({ ...ex, projectTitle: p.podcastTitle || p.announcementTitle })),
  );

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="rounded-2xl bg-slate-900 p-5 text-white">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Clock className="w-5 h-5 text-amber-400" /> Podcast Generation & Export History
        </h2>
        <p className="text-xs text-slate-300 mt-1">
          Audit trail of scripts, WAV audio, subtitles, thumbnails, rendered videos, and publishing queue handoffs.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2 text-xs">
        {allExports.length === 0 ? (
          <p className="text-slate-500">No exports recorded yet.</p>
        ) : (
          allExports.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200 px-3.5 py-2.5 flex flex-wrap justify-between gap-2"
            >
              <div>
                <span className="font-bold uppercase text-teal-800">{item.exportType.replace(/_/g, ' ')}</span>{' '}
                • <strong>{item.projectTitle}</strong> ({item.languageCode.toUpperCase()})
                <p className="text-slate-500">{item.fileName}</p>
              </div>
              <span className="text-slate-400">{new Date(item.createdAt).toLocaleString()}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
