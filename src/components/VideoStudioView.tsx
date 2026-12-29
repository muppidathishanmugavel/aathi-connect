import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileAudio,
  FileText,
  Film,
  ImagePlus,
  Mic,
  Music,
  Play,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { getLanguageMeta } from '../data/indianLanguages';
import { generatePodcastWithGemini } from '../lib/contentGenerator';
import { storageService } from '../lib/storageService';
import { LanguageSelectOptions } from './LanguageSelectOptions';
import {
  createLocalPodcastFallbackTurns,
  getSupportedVideoMimeType,
  parsePodcastTranscriptTurns,
  pcm16Base64ToWavBlob,
  previewWebSpeech,
  renderSlideshowVideoInBrowser,
  type AmbientPreset,
  type PodcastDialogueTurn,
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
  onOpenReview?: (oppId: string) => void;
}

export const VideoStudioView: React.FC<VideoStudioViewProps> = ({
  opportunities,
  contentVersions,
  selectedOpportunityId,
  onSelectOpportunity,
  onSaveVideoProject,
  onRecordVideoExport,
  onOpenReview,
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
  const [slide1HeadlineEdit, setSlide1HeadlineEdit] = useState('');
  const [slide1BodyEdit, setSlide1BodyEdit] = useState('');

  // Audio & Manual Voiceover controls
  const [ambientPreset, setAmbientPreset] = useState<AmbientPreset>('none');
  const [voiceoverBlob, setVoiceoverBlob] = useState<Blob | null>(null);
  const [voiceoverUrl, setVoiceoverUrl] = useState<string | null>(null);
  const [voiceoverName, setVoiceoverName] = useState<string | null>(null);
  const [recordingMic, setRecordingMic] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const micRecorderRef = useRef<MediaRecorder | null>(null);
  const micChunksRef = useRef<BlobPart[]>([]);
  const micTimerRef = useRef<number | null>(null);

  // System Speech Voices (more voices + speed/pitch tuning)
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>('');
  const [speechRate, setSpeechRate] = useState(0.95);
  const [speechPitch, setSpeechPitch] = useState(1.0);

  const [rendering, setRendering] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  // Solo / 2-Host Gemini AI Podcast state
  const [podcastFormat, setPodcastFormat] = useState<'two_host' | 'solo'>('solo');
  const [podcastVoiceA, setPodcastVoiceA] = useState('Kore');
  const [podcastVoiceB, setPodcastVoiceB] = useState('Puck');
  const [podcastTurns, setPodcastTurns] = useState<PodcastDialogueTurn[]>([]);
  const [generatingPodcast, setGeneratingPodcast] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    function loadVoices() {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) {
        const sorted = [...list].sort((a, b) => {
          const aInd = a.lang.includes('IN') || a.name.toLowerCase().includes('natural') ? 0 : 1;
          const bInd = b.lang.includes('IN') || b.name.toLowerCase().includes('natural') ? 0 : 1;
          return aInd - bInd || a.name.localeCompare(b.name);
        });
        setAvailableVoices(sorted);
      }
    }
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, []);

  const activeVersion = useMemo(
    () =>
      contentVersions.find(
        (v) => v.opportunityId === activeOpp?.id && v.languageCode === lang,
      ),
    [contentVersions, activeOpp, lang],
  );

  const mimeSupport = useMemo(
    () => getSupportedVideoMimeType(Boolean(voiceoverBlob || ambientPreset !== 'none')),
    [voiceoverBlob, ambientPreset],
  );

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

  function handleAudioUpload(file: File | undefined) {
    if (!file) return;
    if (voiceoverUrl) URL.revokeObjectURL(voiceoverUrl);
    setVoiceoverBlob(file);
    setVoiceoverUrl(URL.createObjectURL(file));
    setVoiceoverName(file.name);
    setNotice(`Attached audio "${file.name}" — it will be merged into your exported video.`);
  }

  function clearVoiceover() {
    if (voiceoverUrl) URL.revokeObjectURL(voiceoverUrl);
    setVoiceoverBlob(null);
    setVoiceoverUrl(null);
    setVoiceoverName(null);
  }

  function downloadVoiceoverOnly() {
    if (!voiceoverUrl || !voiceoverBlob) return;
    const ext = voiceoverBlob.type.includes('wav')
      ? 'wav'
      : voiceoverBlob.type.includes('mpeg') || voiceoverBlob.type.includes('mp3')
        ? 'mp3'
        : voiceoverBlob.type.includes('mp4')
          ? 'm4a'
          : 'webm';
    const a = document.createElement('a');
    a.href = voiceoverUrl;
    a.download = `aathi-voiceover-${lang}.${ext}`;
    a.click();
  }

  async function handleGenerateAiPodcast(useEditedScript = false) {
    if (!activeOpp) return;
    const isSolo = podcastFormat === 'solo';
    setGeneratingPodcast(true);
    setNotice(
      useEditedScript
        ? `Synthesizing ${isSolo ? 'solo presenter' : '2-host'} Gemini voice from your edited script…`
        : `Generating ${isSolo ? 'single-person' : '2-host'} ${getLanguageMeta(lang).nameEn} podcast script & audio via Gemini AI…`,
    );
    try {
      const res = await generatePodcastWithGemini({
        opportunity: activeOpp,
        sourceContent: activeVersion,
        targetLang: lang,
        podcastFormat,
        voiceA: podcastVoiceA,
        voiceB: podcastVoiceB,
        customTranscript: useEditedScript ? customScript : undefined,
      });

      setPodcastTurns(res.turns);
      setCustomScript(res.transcript);
      setDisclosesAiMedia(true);

      if (res.audioBase64) {
        const wavBlob = pcm16Base64ToWavBlob(res.audioBase64, res.sampleRate);
        if (voiceoverUrl) URL.revokeObjectURL(voiceoverUrl);
        setVoiceoverBlob(wavBlob);
        setVoiceoverUrl(URL.createObjectURL(wavBlob));
        setVoiceoverName(
          isSolo
            ? `Gemini Solo Podcast (${podcastVoiceA})`
            : `Gemini 2-Host Podcast (${podcastVoiceA} & ${podcastVoiceB})`,
        );
        setNotice(
          `${isSolo ? 'Single-person' : '2-host'} AI Podcast ready (${res.turns.length} segments, generated via ${res.provider})! Preview the audio below, then click "Merge & Download Video".`,
        );
      } else {
        setNotice(
          `Podcast script generated (${res.turns.length} segments), but audio TTS returned a notice: ${res.audioWarning ?? 'unavailable'}. You can edit the script or record voice below.`,
        );
      }
    } catch (err) {
      const fallbackTurns = createLocalPodcastFallbackTurns({
        title: activeOpp.title,
        organisation: activeOpp.organisationName,
        details: activeVersion?.shortPosterText || activeOpp.description,
        eligibility: activeOpp.eligibility || activeOpp.qualification,
        deadline: activeOpp.applicationDeadline || activeOpp.importantDates,
        applyUrl: activeOpp.applicationUrl || activeOpp.sourceUrl,
        lang,
        podcastFormat,
      });
      setPodcastTurns(fallbackTurns);
      setCustomScript(
        isSolo
          ? fallbackTurns.map((t) => t.text).join('\n')
          : fallbackTurns.map((t) => `${t.speaker}: ${t.text}`).join('\n'),
      );
      setNotice(
        `Gemini Podcast error (${err instanceof Error ? err.message : 'unavailable'}). Created an editable ${isSolo ? 'single-host' : '2-host'} script draft so you can still record or adjust lines.`,
      );
    } finally {
      setGeneratingPodcast(false);
    }
  }

  async function toggleMicRecording() {
    if (recordingMic && micRecorderRef.current) {
      micRecorderRef.current.stop();
      setRecordingMic(false);
      if (micTimerRef.current) window.clearInterval(micTimerRef.current);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      micChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) micChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(micChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        if (voiceoverUrl) URL.revokeObjectURL(voiceoverUrl);
        setVoiceoverBlob(blob);
        setVoiceoverUrl(URL.createObjectURL(blob));
        setVoiceoverName(`Manual Voice Explanation (${recordingSec}s)`);
        for (const t of stream.getTracks()) t.stop();
        setNotice(
          'Manual voiceover recorded! You can download the audio file directly for social media OR merge it into your video below.',
        );
      };
      micRecorderRef.current = rec;
      setRecordingSec(0);
      micTimerRef.current = window.setInterval(() => setRecordingSec((s) => s + 1), 1000);
      rec.start();
      setRecordingMic(true);
      setNotice('Recording your manual explanation… Speak clearly, then click Stop Recording.');
    } catch {
      setNotice(
        'Microphone access denied or unavailable. You can still upload an audio recording (.mp3/.wav/.m4a) below.',
      );
    }
  }

  function buildSlides(): VideoRenderSlide[] {
    const headline = slide1HeadlineEdit.trim() || activeVersion?.shortHeadline || activeOpp!.title;
    const details =
      slide1BodyEdit.trim() ||
      activeVersion?.shortPosterText ||
      activeOpp!.description.slice(0, 220);
    const eligibility = activeVersion?.datesEligibilitySummary || activeOpp!.eligibility;
    const cta = activeVersion?.callToAction || activeOpp!.applicationUrl || 'See official portal';

    const deadlineVal = activeOpp!.applicationDeadline || activeOpp!.importantDates;
    const footerSummary = [
      activeOpp!.organisationName,
      deadlineVal ? `Deadline: ${deadlineVal}` : '',
    ]
      .filter(Boolean)
      .join(' • ');

    if (mode === 'ai_podcast') {
      const isSolo = podcastFormat === 'solo';
      const turns = customScript.trim()
        ? parsePodcastTranscriptTurns(customScript, isSolo, lang)
        : podcastTurns.length > 0
          ? podcastTurns
          : createLocalPodcastFallbackTurns({
              title: headline,
              organisation: activeOpp!.organisationName,
              details,
              eligibility,
              deadline: deadlineVal,
              applyUrl: activeOpp!.applicationUrl || activeOpp!.sourceUrl,
              lang,
              podcastFormat,
            });
      return turns.map((turn, idx) => ({
        speakerLabel: turn.speaker === 'Host' ? 'Solo Podcast' : `Podcast • ${turn.speaker}`,
        headline,
        body: turn.text,
        footer:
          idx === turns.length - 1
            ? [cta, 't.me/aathisidea'].filter(Boolean).join(' • ')
            : footerSummary || 'Aathi Connect Studio',
        subtitle: turn.speaker === 'Host' ? turn.text : `${turn.speaker}: ${turn.text}`,
        imageDataUrl: presenterPhotoUrl,
      }));
    }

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
        footer: footerSummary || 'Aathi Connect Studio',
        subtitle: headline,
        imageDataUrl: presenterPhotoUrl,
      },
      {
        headline: lang === 'ta' ? 'தகுதி மற்றும் விண்ணப்ப விவரங்கள்' : 'Eligibility & How to Apply',
        body: eligibility || details,
        footer: cta,
        subtitle: cta || headline,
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
    setNotice('Merging slides, edits, and audio tracks in browser…');
    try {
      const { blob, ext, hasAudio } = await renderSlideshowVideoInBrowser({
        slides: buildSlides(),
        slideDurationSec: durationSec,
        backgroundColor: bgColor,
        languageCode: lang,
        aspect,
        disclosesAiMedia,
        voiceoverBlob,
        ambientPreset,
        onProgress: setProgressPct,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `aathi-${mode}-${lang}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);

      const projectId = crypto.randomUUID();
      const cloudPath = `videos/${activeOpp.id}/${projectId}.${ext}`;
      setNotice('Uploading rendered video to Aathi Connect cloud…');
      const uploadedPath = await storageService.uploadMediaBlob(
        cloudPath,
        blob,
        blob.type || `video/${ext}`,
      );

      const now = new Date().toISOString();
      await onSaveVideoProject({
        id: projectId,
        opportunityId: activeOpp.id,
        contentVersionId: activeVersion?.id,
        mode,
        languageCode: lang,
        scriptText: effectiveScript,
        disclosesAiMedia,
        slideDurationSec: durationSec,
        backgroundColor: bgColor,
        exportStoragePath: uploadedPath ?? undefined,
        status: uploadedPath ? 'uploaded_cloud' : 'rendered_local',
        createdAt: now,
        updatedAt: now,
      });
      await onRecordVideoExport();
      setNotice(
        `Exported ${ext.toUpperCase()} video (${(blob.size / 1024).toFixed(0)} KB)${hasAudio ? ' WITH audio track' : ' (silent)'}${uploadedPath ? ' & auto-staged in cloud for Publishing Centre!' : '.'}`,
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Browser video rendering failed.');
    } finally {
      setRendering(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-950 flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold">Manual Voice Recording + Softer Soundscapes</p>
          <p className="mt-0.5">
            Record your own natural Tamil/English explanation directly below (you can download just the voice file for Reels/WhatsApp OR merge it into the video), upload any audio file, or choose a gentle low-pass filtered background soundscape (set to <strong>None (Silent / Voice Only)</strong> by default so there is zero harsh sound).
          </p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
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
              <option value="ai_podcast">E. AI Podcast Video (Solo / 2-Host Gemini)</option>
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
              <LanguageSelectOptions />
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

        {mode === 'ai_podcast' && (
          <div className="p-4 rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-teal-50 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-indigo-700" />
                  AI Podcast Generator (Gemini Single-Person or 2-Host Voices)
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {podcastFormat === 'solo'
                    ? 'Generates a natural single-presenter podcast episode with clear captions and AI voice via your Gemini key.'
                    : 'Automatically writes a factual 2-host dialogue (Arjun & Divya) and synthesizes natural podcast voices via your Gemini API key.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  disabled={generatingPodcast}
                  onClick={() => handleGenerateAiPodcast(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {generatingPodcast
                    ? 'Generating Podcast…'
                    : podcastFormat === 'solo'
                      ? 'Generate Solo Podcast (Gemini AI)'
                      : 'Generate 2-Host Podcast (Gemini AI)'}
                </button>
                {customScript.trim() && (
                  <button
                    type="button"
                    disabled={generatingPodcast}
                    onClick={() => handleGenerateAiPodcast(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-300 bg-white hover:bg-indigo-50 text-indigo-900 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Re-Synthesize Audio from Script
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPodcastFormat('solo')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                  podcastFormat === 'solo'
                    ? 'bg-indigo-700 text-white border-indigo-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                Solo Podcast (1 Person)
              </button>
              <button
                type="button"
                onClick={() => setPodcastFormat('two_host')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                  podcastFormat === 'two_host'
                    ? 'bg-indigo-700 text-white border-indigo-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                2-Host Podcast (Arjun &amp; Divya)
              </button>
            </div>

            <div className={`grid grid-cols-1 ${podcastFormat === 'two_host' ? 'sm:grid-cols-2' : ''} gap-3 text-xs`}>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {podcastFormat === 'solo' ? 'Podcast Presenter Voice' : 'Host 1 (Arjun) Voice'}
                </label>
                <select
                  value={podcastVoiceA}
                  onChange={(e) => setPodcastVoiceA(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white font-semibold"
                >
                  <option value="Kore">Kore (Clear Friendly)</option>
                  <option value="Puck">Puck (Warm Conversational)</option>
                  <option value="Aoede">Aoede (Warm Expressive)</option>
                  <option value="Charon">Charon (Clear Informative)</option>
                  <option value="Fenrir">Fenrir (Energetic)</option>
                  <option value="Orus">Orus (Steady Anchor)</option>
                  <option value="Leda">Leda (Youthful)</option>
                  <option value="Zephyr">Zephyr (Bright Presenter)</option>
                </select>
              </div>
              {podcastFormat === 'two_host' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Host 2 (Divya) Voice
                  </label>
                  <select
                    value={podcastVoiceB}
                    onChange={(e) => setPodcastVoiceB(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white font-semibold"
                  >
                    <option value="Puck">Puck (Warm Conversational)</option>
                    <option value="Kore">Kore (Clear Friendly)</option>
                    <option value="Aoede">Aoede (Warm Expressive)</option>
                    <option value="Leda">Leda (Youthful)</option>
                    <option value="Zephyr">Zephyr (Bright Presenter)</option>
                    <option value="Charon">Charon (Clear Informative)</option>
                  </select>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Slide Text Edit Overrides */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Slide 1 Headline Override (Optional)
            </label>
            <input
              type="text"
              dir={getLanguageMeta(lang).isRtl ? 'rtl' : 'ltr'}
              value={slide1HeadlineEdit}
              onChange={(e) => setSlide1HeadlineEdit(e.target.value)}
              placeholder={activeVersion?.shortHeadline || activeOpp.title}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Slide 1 Details Override (Optional)
            </label>
            <input
              type="text"
              dir={getLanguageMeta(lang).isRtl ? 'rtl' : 'ltr'}
              value={slide1BodyEdit}
              onChange={(e) => setSlide1BodyEdit(e.target.value)}
              placeholder={activeVersion?.shortPosterText || activeOpp.description.slice(0, 90)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
            />
          </div>
        </div>

        {/* Manual Voiceover Recorder + Soft Background Music Presets */}
        <div className="p-4 rounded-xl border border-teal-200 bg-teal-50/50 space-y-3">
          <h3 className="text-xs font-bold text-teal-950 flex items-center gap-1.5">
            <Music className="w-4 h-4 text-teal-700" />
            Manual Voiceover Studio & Background Audio
          </h3>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={toggleMicRecording}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                recordingMic
                  ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse'
                  : 'bg-teal-700 hover:bg-teal-800 text-white'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              {recordingMic ? `Stop Recording (${recordingSec}s)` : 'Record My Voice Explanation'}
            </button>

            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer">
              <FileAudio className="w-3.5 h-3.5" />
              Upload Audio (MP3, WAV, M4A)
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => handleAudioUpload(e.target.files?.[0])}
              />
            </label>

            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-700">Background Music:</label>
              <select
                value={ambientPreset}
                onChange={(e) => setAmbientPreset(e.target.value as AmbientPreset)}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs bg-white font-semibold"
              >
                <option value="none">None (Voice Only / Silent)</option>
                <option value="warm_pad">Soft Warm Chord Pad (Filtered)</option>
                <option value="calm_chime">Calm Minimal Chime</option>
              </select>
            </div>
          </div>

          {voiceoverUrl && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 bg-white border border-slate-200 rounded-xl p-2.5">
              <span className="text-xs font-semibold text-slate-800 shrink-0">
                🎙 {voiceoverName}
              </span>
              <audio src={voiceoverUrl} controls className="h-8 flex-1" />
              <button
                type="button"
                onClick={downloadVoiceoverOnly}
                className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1.5 rounded-lg bg-teal-50 text-teal-800 hover:bg-teal-100 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Save Audio
              </button>
              <button
                type="button"
                onClick={clearVoiceover}
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove
              </button>
            </div>
          )}
        </div>

        {/* Browser Voice Preview Picker (Multiple Voices + Rate/Pitch) */}
        <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-800">
              Script / Teleprompter & Browser Voice Preview ({availableVoices.length} voices installed on your device)
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  previewWebSpeech({
                    text: effectiveScript,
                    langCode: lang,
                    voiceURI: selectedVoiceUri || undefined,
                    rate: speechRate,
                    pitch: speechPitch,
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" /> Read Script Aloud
              </button>
              <button
                type="button"
                onClick={() => window.speechSynthesis?.cancel()}
                className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 cursor-pointer"
              >
                <Square className="w-3 h-3" /> Stop
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Choose Installed Voice
              </label>
              <select
                value={selectedVoiceUri}
                onChange={(e) => setSelectedVoiceUri(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="">Auto ({lang}-IN)</option>
                {availableVoices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>

            <label className="space-y-1 font-semibold text-slate-600">
              Speed: {speechRate.toFixed(2)}x
              <input
                type="range"
                min={0.75}
                max={1.25}
                step={0.05}
                value={speechRate}
                onChange={(e) => setSpeechRate(Number(e.target.value))}
                className="w-full"
              />
            </label>

            <label className="space-y-1 font-semibold text-slate-600">
              Pitch / Tone: {speechPitch.toFixed(2)}
              <input
                type="range"
                min={0.8}
                max={1.2}
                step={0.05}
                value={speechPitch}
                onChange={(e) => setSpeechPitch(Number(e.target.value))}
                className="w-full"
              />
            </label>
          </div>

          <textarea
            rows={4}
            dir={getLanguageMeta(lang).isRtl ? 'rtl' : 'ltr'}
            style={{ fontFamily: getLanguageMeta(lang).fontFamily }}
            value={effectiveScript}
            onChange={(e) => setCustomScript(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <label className="text-xs font-semibold text-slate-700 space-y-1">
            Min Slide Duration: {durationSec}s (auto-extends to fit voiceover)
            <input
              type="range"
              min={2}
              max={10}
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

        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={disclosesAiMedia}
            onChange={(e) => setDisclosesAiMedia(e.target.checked)}
          />
          <span>
            Include AI-assisted media disclosure watermark / metadata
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
            <p className="text-[11px] text-slate-600">Rendering video + audio in browser: {progressPct}%</p>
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
                : `Merge & Download Video (${mimeSupport.ext.toUpperCase()})`}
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
          {onOpenReview && (
            <button
              type="button"
              onClick={() => onOpenReview(activeOpp.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
            >
              Next Step: Approval Centre →
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
