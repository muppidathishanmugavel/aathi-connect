import React, { useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import {
  CheckCircle2,
  Download,
  FileAudio,
  FileText,
  FileUp,
  Film,
  Image as ImageIcon,
  Layers,
  Mic,
  Play,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  Wand2,
} from 'lucide-react';
import { ALL_LANGUAGES, CORE_LANGUAGE_CODES, CORE_LANGUAGES } from '../../data/indianLanguages';
import { CATEGORY_LABELS } from '../../data/uiStrings';
import { processUploadedDocument } from '../../lib/documentExtractor';
import {
  buildScriptTxtContent,
  buildSrtAndVttFromDialogues,
  estimateTurnTimings,
  PODCAST_OUTPUT_SPECS,
  renderPodcastVideoInBrowser,
} from '../../lib/podcastMedia';
import { createDialogueTurnsLocally, podcastService } from '../../lib/podcastService';
import { storageService } from '../../lib/storageService';
import { pcm16Base64ToWavBlob, previewWebSpeech, sanitizeTextForSpeech } from '../../lib/videoStudio';
import type {
  PodcastDialogueLine,
  PodcastDurationPreset,
  PodcastFormat,
  PodcastOutputFormat,
  PodcastProject,
  PodcastVisualStyle,
  PodcastVoiceSettings,
} from '../../types/podcast';
import type { ContentVersion, LanguageCode, Opportunity } from '../../types/studio';

interface PodcastCreatorEditorViewProps {
  initialFormatLock?: PodcastFormat;
  initialPreset?: Partial<PodcastProject> | null;
  opportunities: Opportunity[];
  contentVersions?: ContentVersion[];
  selectedOpportunityId?: string;
  projects: PodcastProject[];
  activeProjectId?: string;
  voiceSettings: PodcastVoiceSettings;
  isOnline: boolean;
  onSelectProject: (id: string) => void;
  onSaveProject: (project: PodcastProject) => Promise<void>;
  onSendToPublishingMatrix: (params: {
    project: PodcastProject;
    languageCode: LanguageCode;
    videoStoragePath?: string;
  }) => Promise<void>;
}

function buildBlankPodcastProject(format: PodcastFormat = 'two_presenter'): PodcastProject {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    topic: '',
    announcementTitle: '',
    fullInformation: '',
    sourceUrl: '',
    applicationUrl: '',
    deadline: '',
    contactDetails: '',
    importantInfo: '',
    additionalInstructions: '',
    locationLabel: 'India',
    category: 'government_scheme',
    format,
    durationPreset: '90s',
    visualStyle: format === 'single_presenter' ? 'talking_presenter' : 'podcast_studio',
    outputFormat: 'youtube_landscape',
    primaryLanguage: 'en',
    selectedLanguages: ['en', 'ta'],
    shortFormMode: false,
    presenter1Name: format === 'single_presenter' ? 'Aathi' : 'Arjun',
    presenter2Name: 'Divya',
    podcastTitle: '',
    introduction: '',
    conclusion: '',
    callToAction: '',
    closing: 'Stay informed. Stay empowered. Stay connected with Aathi Connect.',
    youtubeTitle: '',
    youtubeDescription: '',
    instagramCaption: '',
    facebookCaption: '',
    hashtags: [],
    seoKeywords: [],
    dialogues: [],
    translations: {},
    srtText: '',
    vttText: '',
    thumbnail: {
      headline: '',
      keywordsBadge: 'AATHI CONNECT PODCAST',
      bgColor: '#0F172A',
      primaryColor: '#0F766E',
      accentColor: '#F59E0B',
      textColor: '#FFFFFF',
      showPresenters: true,
    },
    disclosesAiMedia: true,
    status: 'draft',
    exportHistory: [],
    createdAt: now,
    updatedAt: now,
  };
}

function hydrateProjectFromOpp(
  base: PodcastProject,
  opp: Opportunity,
  versions: ContentVersion[] = [],
): PodcastProject {
  const oppVersions = versions.filter((v) => v.opportunityId === opp.id);
  const bestVer =
    oppVersions.find((v) => v.status === 'approved') ??
    oppVersions.find((v) => v.languageCode === base.primaryLanguage) ??
    oppVersions[0];

  const contact = [opp.contactPerson, opp.contactMobile, opp.contactEmail].filter(Boolean).join(' • ');
  const important = [
    opp.eligibility ? `Eligibility: ${opp.eligibility}` : '',
    opp.qualification ? `Qualification: ${opp.qualification}` : '',
    opp.fees ? `Fees: ${opp.fees}` : '',
    opp.benefits ? `Benefits: ${opp.benefits}` : '',
    bestVer?.datesEligibilitySummary ?? '',
  ]
    .filter(Boolean)
    .join(' | ');

  const richDescription =
    bestVer?.detailedPost && bestVer.detailedPost.length > opp.description.length
      ? `${opp.description ? `${opp.description}\n\n` : ''}${bestVer.detailedPost}`
      : opp.description || bestVer?.detailedPost || '';

  return {
    ...base,
    opportunityId: opp.id,
    topic: opp.title,
    announcementTitle: opp.title,
    fullInformation: richDescription,
    sourceUrl: opp.sourceUrl,
    applicationUrl: opp.applicationUrl || opp.sourceUrl,
    deadline: opp.applicationDeadline || opp.importantDates,
    contactDetails: contact,
    importantInfo: important,
    locationLabel: bestVer?.locationLabel || opp.locationDetails || 'India',
    category: opp.category,
    primaryLanguage: bestVer?.languageCode ?? base.primaryLanguage,
    podcastTitle: bestVer?.shortHeadline || opp.title,
    youtubeTitle: (bestVer?.youtubeTitle || opp.title).slice(0, 96),
    youtubeDescription: bestVer?.youtubeDescription || richDescription,
    instagramCaption: bestVer?.instagramCaption || '',
    facebookCaption: bestVer?.facebookDescription || '',
    hashtags: bestVer?.hashtags?.length ? bestVer.hashtags : base.hashtags,
    seoKeywords: bestVer?.seoKeywords?.length ? bestVer.seoKeywords : base.seoKeywords,
    thumbnail: {
      ...base.thumbnail,
      headline: (bestVer?.shortHeadline || opp.title).slice(0, 72),
      keywordsBadge: CATEGORY_LABELS[opp.category]?.en ?? 'Public Opportunity',
    },
    updatedAt: new Date().toISOString(),
  };
}

export const PodcastCreatorEditorView: React.FC<PodcastCreatorEditorViewProps> = ({
  initialFormatLock,
  initialPreset,
  opportunities,
  contentVersions = [],
  selectedOpportunityId,
  projects,
  activeProjectId,
  voiceSettings,
  isOnline,
  onSelectProject,
  onSaveProject,
  onSendToPublishingMatrix,
}) => {
  const matchedExisting = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId],
  );

  const defaultSourceOpp = useMemo(() => {
    if (selectedOpportunityId) {
      const m = opportunities.find((o) => o.id === selectedOpportunityId);
      if (m) return m;
    }
    return (
      opportunities.find((o) => o.workflowStatus === 'approved') ??
      opportunities.find((o) => o.workflowStatus === 'awaiting_approval') ??
      opportunities[0] ??
      null
    );
  }, [opportunities, selectedOpportunityId]);

  const [selectedLibraryOppId, setSelectedLibraryOppId] = useState<string>(
    defaultSourceOpp?.id ?? '',
  );

  const [project, setProject] = useState<PodcastProject>(() => {
    if (matchedExisting) return matchedExisting;
    const base = buildBlankPodcastProject(initialFormatLock ?? initialPreset?.format ?? 'two_presenter');
    const withPreset = initialPreset ? { ...base, ...initialPreset } : base;
    return defaultSourceOpp
      ? hydrateProjectFromOpp(withPreset, defaultSourceOpp, contentVersions)
      : withPreset;
  });
  const [inputMode, setInputMode] = useState<'library' | 'manual'>(
    opportunities.length > 0 ? 'library' : 'manual',
  );
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [videoMimeExt, setVideoMimeExt] = useState<'mp4' | 'webm'>('webm');
  const [renderPct, setRenderPct] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [recordingMic, setRecordingMic] = useState(false);

  const micRecorderRef = useRef<MediaRecorder | null>(null);
  const micChunksRef = useRef<BlobPart[]>([]);
  const thumbnailRef = useRef<HTMLDivElement | null>(null);

  function loadOpportunityIntoPodcast(oppId: string) {
    const opp = opportunities.find((o) => o.id === oppId);
    if (!opp) return;
    setSelectedLibraryOppId(oppId);
    setProject((prev) => hydrateProjectFromOpp(prev, opp, contentVersions));
    setNotice(
      `Loaded "${opp.title}" (${opp.workflowStatus.replace(/_/g, ' ')}) with Approval Centre details — click Generate AI Podcast Script!`,
    );
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setBusy(`Reading "${file.name}"…`);
    try {
      const doc = await processUploadedDocument(file);
      if (doc.previewDataUrl) {
        setProject((p) => ({ ...p, posterImageUrl: doc.previewDataUrl }));
      }
      if (doc.extractedText) {
        setProject((p) => ({
          ...p,
          fullInformation: p.fullInformation
            ? `${p.fullInformation}\n\n${doc.extractedText.slice(0, 4000)}`
            : doc.extractedText.slice(0, 4000),
          announcementTitle: p.announcementTitle || file.name.replace(/\.[^.]+$/, ''),
        }));
        setNotice(`Extracted text from "${file.name}" cleanly.`);
      } else if (doc.previewDataUrl) {
        setNotice(`Attached "${file.name}" as Explainer visual.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'File upload failed');
    } finally {
      setBusy(null);
      e.target.value = '';
    }
  }

  async function handleImagePick(target: 'p1' | 'p2' | 'poster', e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result ?? '');
      setProject((p) => ({
        ...p,
        ...(target === 'p1'
          ? { presenter1AvatarUrl: url }
          : target === 'p2'
            ? { presenter2AvatarUrl: url }
            : { posterImageUrl: url }),
      }));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function handleGenerateScript() {
    setErrorMsg(null);
    setNotice(null);

    let workingProject = project;
    if (!workingProject.announcementTitle.trim() && !workingProject.fullInformation.trim()) {
      const selectedOpp =
        opportunities.find((o) => o.id === selectedLibraryOppId) ?? opportunities[0];
      if (selectedOpp) {
        workingProject = hydrateProjectFromOpp(workingProject, selectedOpp, contentVersions);
        setProject(workingProject);
      } else {
        setErrorMsg('Enter an Announcement Title / Topic or load one from Approval Centre / Content Library first.');
        return;
      }
    }

    setBusy(`Generating ${workingProject.format === 'single_presenter' ? 'Single-Presenter' : 'Two-Presenter'} script via Groq/Gemini…`);
    try {
      const res = await podcastService.generateScriptWithAi({
        format: workingProject.format,
        durationPreset: workingProject.durationPreset,
        customDurationSec: workingProject.customDurationSec,
        languageCode: workingProject.primaryLanguage,
        shortFormMode: workingProject.shortFormMode,
        presenter1Name: workingProject.presenter1Name,
        presenter2Name: workingProject.presenter2Name,
        input: {
          topic: workingProject.topic || workingProject.announcementTitle,
          announcementTitle: workingProject.announcementTitle,
          fullInformation: workingProject.fullInformation,
          sourceUrl: workingProject.sourceUrl,
          applicationUrl: workingProject.applicationUrl,
          deadline: workingProject.deadline,
          contactDetails: workingProject.contactDetails,
          importantInfo: workingProject.importantInfo,
          additionalInstructions: workingProject.additionalInstructions,
          locationLabel: workingProject.locationLabel,
          category: workingProject.category,
        },
      });

      const d = res.data ?? {};
      const presenters = Array.isArray(d.presenters) ? d.presenters : [];
      const rawTurns: PodcastDialogueLine[] = presenters.map((item, idx) => {
        const o = item as Record<string, unknown>;
        const txt = String(o.dialogue ?? '').trim();
        return {
          id: crypto.randomUUID(),
          turnIndex: idx,
          speakerName: String(o.name ?? (idx % 2 === 0 ? project.presenter1Name : project.presenter2Name)),
          speakerRole: String(o.role ?? (idx % 2 === 0 ? 'Host' : 'Co-host')),
          voiceGender: (String(o.voice ?? 'female') === 'male' ? 'male' : 'female') as 'male' | 'female',
          dialogueText: txt,
          spokenCleanText: String(
            o.spokenClean ?? sanitizeTextForSpeech(txt, project.primaryLanguage),
          ),
          startMs: 0,
          endMs: 0,
          status: 'ready',
        };
      });

      const timed = estimateTurnTimings(rawTurns, voiceSettings.pauseMs, voiceSettings.voiceSpeed);
      const { srtText, vttText } = buildSrtAndVttFromDialogues(timed);

      const updated: PodcastProject = {
        ...workingProject,
        podcastTitle: String(d.podcast_title || workingProject.announcementTitle),
        introduction: String(d.introduction || ''),
        conclusion: String(d.conclusion || ''),
        callToAction: String(d.call_to_action || ''),
        closing: String(d.closing || workingProject.closing),
        youtubeTitle: String(d.youtube_title || workingProject.announcementTitle).slice(0, 96),
        youtubeDescription: String(d.youtube_description || ''),
        instagramCaption: String(d.instagram_caption || ''),
        facebookCaption: String(d.facebook_caption || ''),
        hashtags: Array.isArray(d.hashtags) ? d.hashtags.map(String) : [],
        seoKeywords: Array.isArray(d.seo_keywords) ? d.seo_keywords.map(String) : [],
        shortVersionSummary: String(d.short_version_summary || ''),
        longVersionSummary: String(d.long_version_summary || ''),
        dialogues: timed,
        srtText,
        vttText,
        aiProviderUsed: res.provider,
        thumbnail: {
          ...workingProject.thumbnail,
          headline: String(d.thumbnail_headline || d.podcast_title || workingProject.announcementTitle),
          keywordsBadge: String(d.thumbnail_keywords || workingProject.thumbnail.keywordsBadge),
        },
        status: 'script_ready',
        updatedAt: new Date().toISOString(),
      };

      setProject(updated);
      await onSaveProject(updated);
      onSelectProject(updated.id);
      setNotice(`Generated full podcast package via ${res.provider}! Edit any line below before generating voice.`);
    } catch (err) {
      // Honest local fallback script so the user is never blocked even offline/quota exhausted
      const fallbackTurns = createDialogueTurnsLocally({
        title: project.announcementTitle || project.topic || 'Public Announcement',
        fullInfo: project.fullInformation,
        format: project.format,
        presenter1Name: project.presenter1Name,
        presenter2Name: project.presenter2Name,
      });
      const { srtText, vttText } = buildSrtAndVttFromDialogues(fallbackTurns);
      const updated: PodcastProject = {
        ...project,
        podcastTitle: project.announcementTitle || project.topic,
        dialogues: fallbackTurns,
        srtText,
        vttText,
        aiProviderUsed: 'local-template-fallback',
        status: 'script_ready',
        updatedAt: new Date().toISOString(),
      };
      setProject(updated);
      await onSaveProject(updated);
      setErrorMsg(
        `AI provider note (${err instanceof Error ? err.message : 'unavailable'}). Created an editable structured fallback script instead.`,
      );
    } finally {
      setBusy(null);
    }
  }

  async function handleRegenerateLine(idx: number) {
    if (!isOnline) {
      setErrorMsg('Internet connection required to rewrite a dialogue line with AI.');
      return;
    }
    setBusy(`Rewriting line #${idx + 1}…`);
    try {
      const res = await podcastService.regenerateSingleLine({
        languageCode: project.primaryLanguage,
        turnIndex: idx,
        script: {
          podcast_title: project.podcastTitle,
          presenters: project.dialogues.map((d) => ({ name: d.speakerName, dialogue: d.dialogueText })),
        },
      });
      if (!res.dialogue) return;
      const next = project.dialogues.map((d, i) =>
        i === idx
          ? {
              ...d,
              dialogueText: res.dialogue,
              spokenCleanText: res.spokenClean || sanitizeTextForSpeech(res.dialogue, project.primaryLanguage),
              status: 'edited' as const,
            }
          : d,
      );
      const timed = estimateTurnTimings(next, voiceSettings.pauseMs, voiceSettings.voiceSpeed);
      const { srtText, vttText } = buildSrtAndVttFromDialogues(timed);
      const updated = { ...project, dialogues: timed, srtText, vttText, updatedAt: new Date().toISOString() };
      setProject(updated);
      await onSaveProject(updated);
      setNotice(`Regenerated line #${idx + 1} (${res.provider}).`);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to regenerate line.');
    } finally {
      setBusy(null);
    }
  }

  async function handleGenerateVoice() {
    setErrorMsg(null);
    setNotice(null);
    if (project.dialogues.length === 0) {
      setErrorMsg('Generate or add dialogue turns first.');
      return;
    }
    if (voiceSettings.ttsProvider === 'browser_preview') {
      previewWebSpeech({
        text: project.dialogues.map((d) => d.dialogueText).join('. '),
        langCode: project.primaryLanguage,
        rate: voiceSettings.voiceSpeed,
        pitch: voiceSettings.voicePitch,
      });
      setNotice('Playing free browser voice preview. Select Gemini TTS, Google Cloud TTS, or record/upload audio for downloadable video export.');
      return;
    }

    setBusy(
      `Synthesizing ${project.format === 'two_presenter' ? 'two-voice staggered' : 'single-presenter'} audio…`,
    );
    try {
      const res = await podcastService.generateVoiceAudio({
        languageCode: project.primaryLanguage,
        ttsProvider: voiceSettings.ttsProvider,
        presenter1Voice:
          project.format === 'single_presenter'
            ? voiceSettings.singleVoiceId
            : voiceSettings.presenter1VoiceId,
        presenter2Voice: voiceSettings.presenter2VoiceId,
        pauseMs: voiceSettings.pauseMs,
        voiceSpeed: voiceSettings.voiceSpeed,
        voicePitch: voiceSettings.voicePitch,
        pronunciationMap: voiceSettings.pronunciationMap,
        turns: project.dialogues.map((d) => ({
          speakerName: d.speakerName,
          voiceGender: d.voiceGender,
          voiceId:
            d.voiceGender === 'male'
              ? voiceSettings.presenter1VoiceId
              : project.format === 'single_presenter'
                ? voiceSettings.singleVoiceId
                : voiceSettings.presenter2VoiceId,
          text: d.dialogueText,
        })),
      });

      if (res.voiceUnavailable) {
        setErrorMsg(res.message || 'Configured TTS provider unavailable.');
        return;
      }

      if (res.audioBase64) {
        const wav = pcm16Base64ToWavBlob(res.audioBase64, res.sampleRate || 24000);
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        setAudioBlob(wav);
        setAudioUrl(URL.createObjectURL(wav));

        const updatedDialogues = project.dialogues.map((d, i) => {
          const t = res.segmentTimingsMs?.find((x) => x.turnIndex === i);
          return t
            ? { ...d, startMs: t.startMs, endMs: t.endMs, status: 'audio_generated' as const }
            : d;
        });
        const { srtText, vttText } = buildSrtAndVttFromDialogues(updatedDialogues);

        const audioPath = `podcasts/${project.id}/audio-${project.primaryLanguage}.wav`;
        const uploadedAudioPath = await storageService.uploadMediaBlob(audioPath, wav, 'audio/wav');

        const updated: PodcastProject = {
          ...project,
          dialogues: updatedDialogues,
          srtText,
          vttText,
          audioProviderUsed: res.provider,
          audioStoragePath: uploadedAudioPath ?? project.audioStoragePath,
          status: 'audio_ready',
          updatedAt: new Date().toISOString(),
        };
        setProject(updated);
        await onSaveProject(updated);
        setNotice(`Generated natural multi-segment WAV audio via ${res.provider} with exact SRT/VTT sync!`);
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Voice generation failed.');
    } finally {
      setBusy(null);
    }
  }

  async function toggleManualMic() {
    if (recordingMic && micRecorderRef.current) {
      micRecorderRef.current.stop();
      setRecordingMic(false);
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
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
        for (const t of stream.getTracks()) t.stop();
        setNotice('Custom microphone recording attached cleanly!');
      };
      micRecorderRef.current = rec;
      rec.start();
      setRecordingMic(true);
    } catch {
      setErrorMsg('Microphone permission unavailable; upload an MP3/WAV file instead.');
    }
  }

  async function handleExportThumbnailPng() {
    if (!thumbnailRef.current) return;
    setBusy('Rendering Thumbnail PNG…');
    try {
      const dataUrl = await toPng(thumbnailRef.current, { pixelRatio: 2 });
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const thumbPath = `podcasts/${project.id}/thumbnail-${project.primaryLanguage}.png`;
      const uploaded = await storageService.uploadMediaBlob(thumbPath, blob, 'image/png');

      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `podcast-thumbnail-${project.primaryLanguage}.png`;
      a.click();

      const updated: PodcastProject = {
        ...project,
        thumbnail: { ...project.thumbnail, storagePath: uploaded ?? project.thumbnail.storagePath },
        exportHistory: [
          {
            id: crypto.randomUUID(),
            exportType: 'thumbnail_png',
            languageCode: project.primaryLanguage,
            fileName: `podcast-thumbnail-${project.primaryLanguage}.png`,
            storagePath: uploaded ?? undefined,
            createdAt: new Date().toISOString(),
          },
          ...project.exportHistory,
        ],
        updatedAt: new Date().toISOString(),
      };
      setProject(updated);
      await onSaveProject(updated);
      setNotice('Thumbnail PNG downloaded & saved cleanly!');
    } finally {
      setBusy(null);
    }
  }

  async function handleRenderPodcastVideo(sendAfter = false) {
    setErrorMsg(null);
    setBusy('Rendering podcast video with audio waveform & synchronized captions…');
    setRenderPct(0);
    try {
      const out = await renderPodcastVideoInBrowser({
        project,
        languageCode: project.primaryLanguage,
        audioBlob,
        voiceVolume: voiceSettings.voiceVolume,
        voiceSpeed: voiceSettings.voiceSpeed,
        onProgress: setRenderPct,
      });

      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
      setVideoPreviewUrl(URL.createObjectURL(out.blob));
      setVideoMimeExt(out.ext);

      const fileName = `aathi-podcast-${project.outputFormat}-${project.primaryLanguage}.${out.ext}`;
      const videoPath = `podcasts/${project.id}/${fileName}`;
      const uploadedVideoPath = await storageService.uploadMediaBlob(videoPath, out.blob, out.mimeType);

      if (!sendAfter) {
        const dlUrl = URL.createObjectURL(out.blob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(dlUrl);
      }

      const updated: PodcastProject = {
        ...project,
        videoStoragePath: uploadedVideoPath ?? project.videoStoragePath,
        status: 'ready_for_review',
        exportHistory: [
          {
            id: crypto.randomUUID(),
            exportType: 'video',
            languageCode: project.primaryLanguage,
            fileName,
            storagePath: uploadedVideoPath ?? undefined,
            createdAt: new Date().toISOString(),
          },
          ...project.exportHistory,
        ],
        updatedAt: new Date().toISOString(),
      };
      setProject(updated);
      await onSaveProject(updated);

      if (sendAfter) {
        await onSendToPublishingMatrix({
          project: updated,
          languageCode: project.primaryLanguage,
          videoStoragePath: uploadedVideoPath ?? undefined,
        });
        setNotice('Rendered podcast video staged to cloud & queued in Publishing Matrix (Pending Approval)!');
      } else {
        setNotice(
          `Podcast video (${out.ext.toUpperCase()}, ${(out.blob.size / 1024).toFixed(0)} KB${out.hasAudio ? ' with audio' : ''}) rendered & uploaded!`,
        );
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Podcast video rendering failed.');
    } finally {
      setBusy(null);
    }
  }

  function downloadTextFile(content: string, fileName: string) {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  }

  function updateTurnText(idx: number, newText: string) {
    const next = project.dialogues.map((d, i) =>
      i === idx
        ? {
            ...d,
            dialogueText: newText,
            spokenCleanText: sanitizeTextForSpeech(newText, project.primaryLanguage),
            status: 'edited' as const,
          }
        : d,
    );
    const { srtText, vttText } = buildSrtAndVttFromDialogues(next);
    setProject((p) => ({ ...p, dialogues: next, srtText, vttText }));
  }

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="rounded-2xl bg-gradient-to-r from-indigo-950 via-teal-900 to-slate-900 p-6 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-amber-300 font-semibold">
              AI Podcast Studio • Single & Two Presenters • Free-First Architecture
            </p>
            <h2 className="text-2xl font-bold mt-1">
              {initialFormatLock === 'single_presenter'
                ? 'Single Presenter AI Podcast Studio'
                : initialFormatLock === 'two_presenter'
                  ? 'Two Presenters Conversational Podcast Studio'
                  : 'Create & Edit AI Podcast'}
            </h2>
            <p className="text-sm text-teal-100 mt-1">
              Load any announcement or enter manually → generate conversational Groq script → synthesize multi-speaker voice
              → render audio-waveform video, SRT/VTT subtitles, and PNG thumbnail.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setProject(buildBlankPodcastProject(initialFormatLock ?? project.format))}
            className="rounded-xl bg-white/15 px-3.5 py-2 text-xs font-semibold hover:bg-white/25"
          >
            + New Blank Podcast
          </button>
        </div>
      </div>

      {busy && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900 flex items-center justify-between">
          <span>{busy}</span>
          {renderPct > 0 && renderPct < 100 && <span className="font-bold">{renderPct}%</span>}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          {errorMsg}
        </div>
      )}

      {/* 1. Content Source Selection (Existing Library vs Manual Input) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setInputMode('library')}
              className={`rounded-xl px-4 py-2 text-xs font-bold ${
                inputMode === 'library' ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              Existing Content Library ({opportunities.length})
            </button>
            <button
              type="button"
              onClick={() => setInputMode('manual')}
              className={`rounded-xl px-4 py-2 text-xs font-bold ${
                inputMode === 'manual' ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              Manual Input & Docs
            </button>
          </div>
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 cursor-pointer">
            <FileUp className="w-3.5 h-3.5" /> Upload PDF / Word / Image
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp"
              onChange={(e) => void handleFileUpload(e)}
              className="hidden"
            />
          </label>
        </div>

        {inputMode === 'library' && opportunities.length > 0 && (
          <div className="flex flex-col sm:flex-row gap-2 bg-slate-50 border border-slate-200 p-3 rounded-xl overflow-hidden">
            <select
              value={selectedLibraryOppId}
              onChange={(e) => loadOpportunityIntoPodcast(e.target.value)}
              className="flex-1 min-w-0 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm truncate"
            >
              {opportunities.map((o) => {
                const badge =
                  o.workflowStatus === 'approved'
                    ? '✓ Approved'
                    : o.workflowStatus.replace(/_/g, ' ');
                return (
                  <option key={o.id} value={o.id}>
                    [{badge}] {o.title} ({o.locationDetails || 'India'})
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={() => loadOpportunityIntoPodcast(selectedLibraryOppId)}
              className="rounded-xl bg-slate-900 text-white px-4 py-2 text-xs font-bold shrink-0 cursor-pointer"
            >
              Reload Details
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <label className="font-semibold text-slate-700">
            Announcement Title / Topic *
            <input
              value={project.announcementTitle}
              onChange={(e) => setProject((p) => ({ ...p, announcementTitle: e.target.value, topic: e.target.value }))}
              placeholder="e.g., Good Governance Day Quiz / TNPSC Recruitment"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>
          <label className="font-semibold text-slate-700">
            Deadline & Location
            <div className="mt-1 grid grid-cols-2 gap-2">
              <input
                value={project.deadline}
                onChange={(e) => setProject((p) => ({ ...p, deadline: e.target.value }))}
                placeholder="Deadline (YYYY-MM-DD)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
              />
              <input
                value={project.locationLabel}
                onChange={(e) => setProject((p) => ({ ...p, locationLabel: e.target.value }))}
                placeholder="Location (e.g. Tamil Nadu)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </div>
          </label>
          <label className="font-semibold text-slate-700">
            Application / Official Source URL
            <input
              value={project.applicationUrl}
              onChange={(e) => setProject((p) => ({ ...p, applicationUrl: e.target.value }))}
              placeholder="https://official-portal.gov.in"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>
          <label className="font-semibold text-slate-700">
            Contact Details & Important Notes
            <input
              value={project.contactDetails}
              onChange={(e) => setProject((p) => ({ ...p, contactDetails: e.target.value }))}
              placeholder="Phone / email / helpline"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>
          <label className="md:col-span-2 font-semibold text-slate-700">
            Full Information & Additional Script Instructions
            <textarea
              rows={3}
              value={project.fullInformation}
              onChange={(e) => setProject((p) => ({ ...p, fullInformation: e.target.value }))}
              placeholder="Paste complete scheme/internship/job details. Verified dates and links are preserved verbatim."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>
        </div>
      </div>

      {/* 2. Podcast Format, Presenters, Duration, Visual Style & Output Size */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
          <Layers className="w-4 h-4 text-teal-700" /> Format, Visual Style, Duration & Language
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <label className="font-semibold text-slate-700">
            Podcast Mode
            <select
              value={project.format}
              onChange={(e) =>
                setProject((p) => ({
                  ...p,
                  format: e.target.value as PodcastFormat,
                  visualStyle:
                    e.target.value === 'single_presenter' && p.visualStyle === 'podcast_studio'
                      ? 'talking_presenter'
                      : p.visualStyle,
                }))
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="single_presenter">Mode A: Single Presenter</option>
              <option value="two_presenter">Mode B: Two Presenters</option>
            </select>
          </label>

          <label className="font-semibold text-slate-700">
            Duration Preset
            <select
              value={project.durationPreset}
              onChange={(e) =>
                setProject((p) => ({
                  ...p,
                  durationPreset: e.target.value as PodcastDurationPreset,
                  shortFormMode: e.target.value === '30s' || e.target.value === '60s',
                }))
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="30s">30-sec Announcement</option>
              <option value="60s">60-sec Short Podcast</option>
              <option value="90s">90-sec Podcast</option>
              <option value="2m">2-minute Podcast</option>
              <option value="3m">3-minute Podcast</option>
              <option value="5m">5-minute Podcast</option>
              <option value="custom">Custom Duration</option>
            </select>
          </label>

          <label className="font-semibold text-slate-700">
            Video Visual Style
            <select
              value={project.visualStyle}
              onChange={(e) =>
                setProject((p) => ({ ...p, visualStyle: e.target.value as PodcastVisualStyle }))
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="podcast_studio">Style A: Podcast Studio</option>
              <option value="talking_presenter">Style B: Talking Presenter</option>
              <option value="information_explainer">Style C: Information Explainer</option>
            </select>
          </label>

          <label className="font-semibold text-slate-700">
            Video Output Format
            <select
              value={project.outputFormat}
              onChange={(e) =>
                setProject((p) => ({ ...p, outputFormat: e.target.value as PodcastOutputFormat }))
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {Object.entries(PODCAST_OUTPUT_SPECS).map(([k, spec]) => (
                <option key={k} value={k}>
                  {spec.label}
                </option>
              ))}
            </select>
          </label>

          <label className="font-semibold text-slate-700">
            Script Language
            <select
              value={project.primaryLanguage}
              onChange={(e) =>
                setProject((p) => ({ ...p, primaryLanguage: e.target.value as LanguageCode }))
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {CORE_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nameEn} ({l.nameNative})
                </option>
              ))}
              {ALL_LANGUAGES.filter((l) => !CORE_LANGUAGE_CODES.includes(l.code)).map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nameEn} ({l.nameNative})
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
          <input
            value={project.presenter1Name}
            onChange={(e) => setProject((p) => ({ ...p, presenter1Name: e.target.value }))}
            placeholder="Presenter 1 Name"
            className="rounded-xl border border-slate-300 px-3 py-1.5"
          />
          <label className="rounded-xl border border-slate-300 px-3 py-1.5 cursor-pointer hover:bg-slate-50">
            Avatar 1
            <input type="file" accept="image/*" onChange={(e) => void handleImagePick('p1', e)} className="hidden" />
          </label>

          {project.format === 'two_presenter' && (
            <>
              <input
                value={project.presenter2Name}
                onChange={(e) => setProject((p) => ({ ...p, presenter2Name: e.target.value }))}
                placeholder="Presenter 2 Name"
                className="rounded-xl border border-slate-300 px-3 py-1.5"
              />
              <label className="rounded-xl border border-slate-300 px-3 py-1.5 cursor-pointer hover:bg-slate-50">
                Avatar 2
                <input type="file" accept="image/*" onChange={(e) => void handleImagePick('p2', e)} className="hidden" />
              </label>
            </>
          )}

          <label className="rounded-xl border border-slate-300 px-3 py-1.5 cursor-pointer hover:bg-slate-50">
            Poster / Background Photo
            <input type="file" accept="image/*" onChange={(e) => void handleImagePick('poster', e)} className="hidden" />
          </label>

          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => void handleGenerateScript()}
            className="ml-auto inline-flex items-center gap-2 rounded-xl bg-teal-700 text-white px-5 py-2.5 text-sm font-bold hover:bg-teal-800 disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" /> Generate AI Podcast Script (Groq)
          </button>
        </div>
      </div>

      {/* 3. Interactive Podcast Editor: Script Lines, Voice, Timeline, Subtitles & Thumbnail */}
      {project.dialogues.length > 0 && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-slate-900">
                Podcast Script Editor ({project.dialogues.length} turns • {project.podcastTitle})
              </h3>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setProject((p) => ({
                      ...p,
                      dialogues: [
                        ...p.dialogues,
                        {
                          id: crypto.randomUUID(),
                          turnIndex: p.dialogues.length,
                          speakerName:
                            p.format === 'two_presenter' && p.dialogues.length % 2 === 1
                              ? p.presenter2Name
                              : p.presenter1Name,
                          speakerRole: p.dialogues.length % 2 === 1 ? 'Co-host' : 'Host',
                          voiceGender: p.dialogues.length % 2 === 1 ? 'female' : 'male',
                          dialogueText: '',
                          spokenCleanText: '',
                          startMs: 0,
                          endMs: 4000,
                          status: 'edited',
                        },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Turn
                </button>
                <button
                  type="button"
                  onClick={() => void onSaveProject(project)}
                  className="rounded-xl bg-slate-900 text-white px-3.5 py-1.5 text-xs font-semibold"
                >
                  Save Script Changes
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {project.dialogues.map((line, idx) => (
                <div key={line.id} className="rounded-xl border border-slate-200 p-3 space-y-2 bg-slate-50/70">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-bold text-white ${
                          line.voiceGender === 'male' ? 'bg-teal-700' : 'bg-indigo-700'
                        }`}
                      >
                        #{idx + 1} {line.speakerName} ({line.voiceGender})
                      </span>
                      <span className="text-slate-500">
                        {(line.startMs / 1000).toFixed(1)}s – {(line.endMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          previewWebSpeech({
                            text: line.dialogueText,
                            langCode: project.primaryLanguage,
                            rate: voiceSettings.voiceSpeed,
                            pitch: voiceSettings.voicePitch,
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Play className="w-3 h-3 inline mr-1" /> Preview Line
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRegenerateLine(idx)}
                        disabled={Boolean(busy)}
                        className="rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1 font-semibold text-teal-800 hover:bg-teal-100"
                      >
                        <RefreshCw className="w-3 h-3 inline mr-1" /> Regenerate Line
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setProject((p) => ({
                            ...p,
                            dialogues: p.dialogues.filter((_, i) => i !== idx),
                          }))
                        }
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={line.dialogueText}
                    onChange={(e) => updateTurnText(idx, e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              ))}
            </div>

            {/* Voice Synthesis Controls & Custom Upload */}
            <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-indigo-700" />
                    Voice Engine ({voiceSettings.ttsProvider.replace(/_/g, ' ')}) • Pause: {voiceSettings.pauseMs}ms
                  </p>
                  <p className="text-[11px] text-indigo-800">
                    Raw URLs and labels are automatically stripped from spoken voice lines while staying clickable in descriptions.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => void handleGenerateVoice()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 text-white px-4 py-2 text-xs font-bold hover:bg-indigo-800 disabled:opacity-50"
                  >
                    <Wand2 className="w-3.5 h-3.5" /> Generate Voice Audio
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleManualMic()}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                      recordingMic ? 'bg-rose-600 text-white' : 'bg-white border border-slate-300 text-slate-800'
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5" /> {recordingMic ? 'Stop Recording' : 'Record Mic'}
                  </button>
                  <label className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 cursor-pointer">
                    <FileAudio className="w-3.5 h-3.5" /> Upload Audio
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        if (audioUrl) URL.revokeObjectURL(audioUrl);
                        setAudioBlob(f);
                        setAudioUrl(URL.createObjectURL(f));
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {audioUrl && (
                <div className="flex flex-wrap items-center gap-3 bg-white border border-indigo-200 rounded-xl p-3">
                  <audio controls src={audioUrl} className="flex-1 min-w-[220px]" />
                  {audioBlob && (
                    <a
                      href={audioUrl}
                      download={`aathi-podcast-${project.primaryLanguage}.wav`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <Download className="w-3.5 h-3.5" /> Download WAV
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 4. Thumbnail Editor, Subtitles & Complete Video Export */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-teal-700" /> Automatic Thumbnail Editor
                </h3>
                <button
                  type="button"
                  onClick={() => void handleExportThumbnailPng()}
                  disabled={Boolean(busy)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 text-white px-3.5 py-1.5 text-xs font-bold hover:bg-teal-800"
                >
                  <Download className="w-3.5 h-3.5" /> Export Thumbnail PNG
                </button>
              </div>

              <div
                ref={thumbnailRef}
                style={{ backgroundColor: project.thumbnail.bgColor, color: project.thumbnail.textColor }}
                className="aspect-video rounded-xl p-5 flex flex-col justify-between relative overflow-hidden border border-slate-300"
              >
                <div className="flex items-center justify-between z-10">
                  <span
                    style={{ backgroundColor: project.thumbnail.primaryColor }}
                    className="px-3 py-1 rounded-full text-[11px] font-bold text-white"
                  >
                    AATHI CONNECT PODCAST
                  </span>
                  <span
                    style={{ backgroundColor: project.thumbnail.accentColor }}
                    className="px-3 py-1 rounded-full text-[11px] font-bold text-slate-950"
                  >
                    {project.thumbnail.keywordsBadge}
                  </span>
                </div>
                <div className="my-auto z-10">
                  <h4 className="text-xl sm:text-2xl font-extrabold leading-tight">
                    {project.thumbnail.headline || project.podcastTitle}
                  </h4>
                </div>
                <div className="flex items-center justify-between text-xs opacity-90 z-10">
                  <span>
                    {project.format === 'two_presenter'
                      ? `🎙 ${project.presenter1Name} & ${project.presenter2Name}`
                      : `🎙 ${project.presenter1Name}`}
                  </span>
                  <span>{project.locationLabel}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <input
                  value={project.thumbnail.headline}
                  onChange={(e) =>
                    setProject((p) => ({
                      ...p,
                      thumbnail: { ...p.thumbnail, headline: e.target.value },
                    }))
                  }
                  placeholder="Edit thumbnail headline"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  value={project.thumbnail.keywordsBadge}
                  onChange={(e) =>
                    setProject((p) => ({
                      ...p,
                      thumbnail: { ...p.thumbnail, keywordsBadge: e.target.value },
                    }))
                  }
                  placeholder="Badge text (e.g. Govt Scheme)"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            {/* Subtitles & Export Center */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-teal-700" /> Subtitles (SRT / VTT) & Video Renderer
              </h3>

              <textarea
                rows={6}
                value={project.srtText}
                onChange={(e) => setProject((p) => ({ ...p, srtText: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono"
                placeholder="SRT subtitle cues…"
              />

              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => downloadTextFile(project.srtText, `podcast-${project.primaryLanguage}.srt`)}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 font-semibold hover:bg-slate-50"
                >
                  Download .SRT
                </button>
                <button
                  type="button"
                  onClick={() => downloadTextFile(project.vttText, `podcast-${project.primaryLanguage}.vtt`)}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 font-semibold hover:bg-slate-50"
                >
                  Download .VTT
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      buildScriptTxtContent(project, project.primaryLanguage),
                      `podcast-script-${project.primaryLanguage}.txt`,
                    )
                  }
                  className="rounded-xl border border-slate-300 px-3 py-1.5 font-semibold hover:bg-slate-50"
                >
                  Download Script .TXT
                </button>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => void handleRenderPodcastVideo(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-xs font-bold hover:bg-slate-800 disabled:opacity-50"
                >
                  <Film className="w-4 h-4" /> Render & Download Video
                </button>
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => void handleRenderPodcastVideo(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 text-white px-4 py-2.5 text-xs font-bold hover:bg-emerald-800 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" /> Render & Queue for Publishing Approval
                </button>
              </div>

              {videoPreviewUrl && (
                <div className="space-y-2 pt-2">
                  <video controls src={videoPreviewUrl} className="w-full rounded-xl border border-slate-200 max-h-56 bg-black" />
                  <p className="text-[11px] text-slate-500">
                    Rendered in browser ({videoMimeExt.toUpperCase()}). Paid talking-avatar APIs are never required.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
