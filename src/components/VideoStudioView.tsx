import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileText,
  Film,
  ImagePlus,
  Play,
  Square,
  Volume2,
} from 'lucide-react';
import { ALL_LANGUAGES, getLanguageMeta } from '../data/indianLanguages';
import {
  getSupportedVideoMimeType,
  previewWebSpeech,
  renderSlideshowVideoInBrowser,
  type VideoRenderSlide,
} from '../lib/videoStudio';
import type {
  ContentVersion,
  LanguageCode,
  Opportunity,
  UILanguage,
  VideoMode,
  VideoProject,
} from '../types/studio';

interface VideoStudioViewProps {
  uiLang: UILanguage;
  opportunities: Opportunity[];
  contentVersions: ContentVersion[];
  videoProjects: VideoProject[];
  selectedOpportunityId?: string;
  onSelectOpportunity: (id: string) => void;
  onSaveVideoProject: (project: VideoProject) => Promise<void>;
  onRecordVideoExport: () => Promise<void>;
}

export const VideoStudioView: React.FC<VideoStudioViewProps> = ({
  opportunities,
  contentVersions,
  selectedOpportunityId,
  onSelectOpportunity,
  onSaveVideoProject,
  onRecordVideoExport,
}) => {
  const activeOpp = useMemo(
    () =>
      opportunities.find((o) => o.id === selectedOpportunityId) ?? opportunities[0] ?? null,
    [opportunities, selectedOpportunityId],
  );

  const [mode, setMode] = useState<VideoMode>('poster_slideshow');
  const [lang, setLang] = useState<LanguageCode>('en');
  const [aspect, setAspect] = useState<'landscape' | 'portrait'>('landscape');
  const [durationSec, setDurationSec] = useState(4);
  const [bgColor, setBgColor] = useState('#0F766E');
  const [disclosesAiMedia, setDisclosesAiMedia] = useState(true);
  const [presenterPhotoUrl, setPresenterPhotoUrl] = useState<string | undefined>(undefined);
  const [customScript, setCustomScript] = useState('');
  const [rendering, setRendering] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const activeVersion = useMemo(
    () =>
      contentVersions.find(
        (v) => v.opportunityId === activeOpp?.id && v.languageCode === lang,
      ),
    [contentVersions, activeOpp, lang],
  );

  const mimeSupport = useMemo(() => getSupportedVideoMimeType(), []);

  if (!activeOpp) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-600">
        Create an opportunity first to create optional videos or slideshow exports.
      </div>
    );
  }

  const effectiveScript =
    customScript.trim() ||
    activeVersion?.detailedPost ||
    `${activeOpp.title}. ${activeOpp.organisationName}. ${activeOpp.description}`;

  function handlePhotoUpload(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPresenterPhotoUrl(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  }

  function buildSlides(): VideoRenderSlide[] {
    const headline = activeVersion?.shortHeadline || activeOpp!.title;
    const details = activeVersion?.shortPosterText || activeOpp!.description.slice(0, 220);
    const eligibility = activeVersion?.datesEligibilitySummary || activeOpp!.eligibility;
    const cta = activeVersion?.callToAction || activeOpp!.applicationUrl || 'See official portal';

    if (mode === 'talking_photo') {
      return [
        {
          headline,
          body: effectiveScript.slice(0, 320),
          footer: cta,
          subtitle: effectiveScript.slice(0, 88),
          imageDataUrl: presenterPhotoUrl,
        },
      ];
    }

    return [
      {
        headline,
        body: details,
        footer: `${activeOpp!.organisationName} • Deadline: ${activeOpp!.applicationDeadline || 'Check official notice'}`,
        subtitle: headline,
        imageDataUrl: presenterPhotoUrl,
      },
      {
        headline: lang === 'ta' ? 'தகுதி மற்றும் விண்ணப்ப விவரங்கள்' : 'Eligibility & How to Apply',
        body: eligibility,
        footer: cta,
        subtitle: cta,
      },
    ];
  }

  async function handleExportVideo() {
    if (!activeOpp) return;
    if (mode === 'text_only') {
      const blob = new Blob([effectiveScript], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `announcement-script-${lang}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice('Downloaded text-only announcement script.');
      return;
    }

    setRendering(true);
    setProgressPct(0);
    setNotice('Rendering video frames directly in your browser (100% free, zero paid video API)…');
    try {
      const { blob, ext } = await renderSlideshowVideoInBrowser({
        slides: buildSlides(),
        slideDurationSec: durationSec,
        backgroundColor: bgColor,
        languageCode: lang,
        aspect,
        disclosesAiMedia,
        onProgress: setProgressPct,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `aathi-${mode}-${lang}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);

      const now = new Date().toISOString();
      await onSaveVideoProject({
        id: crypto.randomUUID(),
        opportunityId: activeOpp.id,
        contentVersionId: activeVersion?.id,
        mode,
        languageCode: lang,
        scriptText: effectiveScript,
        disclosesAiMedia,
        slideDurationSec: durationSec,
        backgroundColor: bgColor,
        status: 'rendered_local',
        createdAt: now,
        updatedAt: now,
      });
      await onRecordVideoExport();
      setNotice(
        `Exported playable ${ext.toUpperCase()} video (${(blob.size / 1024).toFixed(0)} KB). Ready for YouTube Studio / Reels upload.`,
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Browser video rendering failed.');
    } finally {
      setRendering(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Honest Free-First Video Notice */}
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-950 flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold">Optional Browser-Side Video Studio (Posters Remain Default)</p>
          <p className="mt-0.5">
            Poster Slideshows and Background Explainers render locally using HTML5 Canvas + MediaRecorder ({mimeSupport.mimeType ? `supported: ${mimeSupport.ext.toUpperCase()}` : 'unsupported in this browser'}) at zero cost. Neural lip-sync for Talking Photo requires a third-party paid GPU service — Talking Photo mode here generates a framed presenter card with Web Speech audio preview and script export without pretending to run paid lip-sync.
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Opportunity</label>
            <select
              value={activeOpp.id}
              onChange={(e) => onSelectOpportunity(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
            >
              {opportunities.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Video Mode</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as VideoMode)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
            >
              <option value="poster_slideshow">C. Poster Slideshow (YouTube/Reels)</option>
              <option value="background_explainer">B. Background Explainer</option>
              <option value="talking_photo">A. Talking Photo (Authorised Photo)</option>
              <option value="text_only">D. Text-Only Announcement</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Language</label>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as LanguageCode)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
            >
              {ALL_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nameEn} ({l.nameNative})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Aspect Ratio</label>
            <select
              value={aspect}
              onChange={(e) => setAspect(e.target.value as 'landscape' | 'portrait')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
            >
              <option value="landscape">YouTube 16:9 (1280×720)</option>
              <option value="portrait">Reels / Shorts 9:16 (720×1280)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <label className="text-xs font-semibold text-slate-700 space-y-1">
            Slide Duration: {durationSec}s
            <input
              type="range"
              min={2}
              max={8}
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              className="w-full"
            />
          </label>

          <label className="text-xs font-semibold text-slate-700 flex items-center gap-3">
            Background Color
            <input
              type="color"
              value={bgColor}
              onChange={(e) => setBgColor(e.target.value)}
              className="h-9 w-16 rounded border border-slate-300 cursor-pointer"
            />
          </label>

          <label className="inline-flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer justify-center">
            <ImagePlus className="w-4 h-4" />
            {mode === 'talking_photo' ? 'Upload Authorised Photo' : 'Optional Slide / Presenter Image'}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
            />
          </label>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-bold text-slate-800">
              Translated Script & Subtitles ({getLanguageMeta(lang).nameEn})
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => previewWebSpeech(effectiveScript, lang)}
                className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" /> Preview Voiceover
              </button>
              <button
                type="button"
                onClick={() => window.speechSynthesis?.cancel()}
                className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                <Square className="w-3 h-3" /> Stop
              </button>
            </div>
          </div>
          <textarea
            rows={4}
            dir={getLanguageMeta(lang).isRtl ? 'rtl' : 'ltr'}
            style={{ fontFamily: getLanguageMeta(lang).fontFamily }}
            value={effectiveScript}
            onChange={(e) => setCustomScript(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={disclosesAiMedia}
            onChange={(e) => setDisclosesAiMedia(e.target.checked)}
          />
          <span>
            Include AI-assisted media disclosure watermark / metadata (required by YouTube & Meta policies when synthetic voice or AI media is used)
          </span>
        </label>

        {rendering && (
          <div className="space-y-1">
            <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
              <div
                style={{ width: `${progressPct}%` }}
                className="h-full bg-teal-600 transition-all"
              />
            </div>
            <p className="text-[11px] text-slate-600">Rendering in browser: {progressPct}%</p>
          </div>
        )}

        {notice && (
          <div className="bg-teal-50 border border-teal-200 text-teal-900 text-xs font-semibold rounded-xl px-4 py-2.5">
            {notice}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={rendering}
            onClick={handleExportVideo}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shadow cursor-pointer disabled:opacity-50"
          >
            {mode === 'text_only' ? <FileText className="w-4 h-4" /> : <Film className="w-4 h-4" />}
            {rendering
              ? `Rendering ${progressPct}%…`
              : mode === 'text_only'
                ? 'Download Text Announcement'
                : `Render & Download Video (${mimeSupport.ext.toUpperCase()})`}
          </button>

          {presenterPhotoUrl && (
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
              <Play className="w-3.5 h-3.5" /> Photo attached to slide
            </span>
          )}
          <a
            href="https://studio.youtube.com/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" /> Upload in YouTube Studio
          </a>
        </div>
      </div>
    </div>
  );
};
