import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  ImagePlus,
  Move,
  Palette,
  RefreshCw,
  Save,
  Sparkles,
} from 'lucide-react';
import { getLanguageMeta } from '../data/indianLanguages';
import { LanguageSelectOptions } from './LanguageSelectOptions';
import { AATHI_PROFILES } from '../data/uiStrings';
import { translateContentWithGemini } from '../lib/contentGenerator';
import {
  POSTER_FORMATS,
  POSTER_STYLES,
  createDefaultPosterProject,
  exportPosterNodeToImage,
  renderPosterNodeToBlob,
} from '../lib/posterEngine';
import { storageService } from '../lib/storageService';
import type {
  ContentVersion,
  LanguageCode,
  Opportunity,
  PosterDesignStyle,
  PosterElement,
  PosterFormatKey,
  PosterProject,
  UILanguage,
} from '../types/studio';

interface PosterStudioViewProps {
  uiLang: UILanguage;
  opportunities: Opportunity[];
  contentVersions: ContentVersion[];
  posters: PosterProject[];
  selectedOpportunityId?: string;
  initialLang?: LanguageCode;
  onSavePoster: (poster: PosterProject, dims: { w: number; h: number }) => Promise<void>;
  onSaveVersion: (version: ContentVersion) => Promise<void>;
  onBumpAiUsage: () => Promise<void>;
  onRecordExport: () => Promise<void>;
  onOpenVideoStudio?: (oppId: string) => void;
  onOpenReview?: (oppId: string) => void;
}

export const PosterStudioView: React.FC<PosterStudioViewProps> = ({
  opportunities,
  contentVersions,
  posters,
  selectedOpportunityId,
  initialLang = 'en',
  onSavePoster,
  onSaveVersion,
  onBumpAiUsage,
  onRecordExport,
  onOpenVideoStudio,
  onOpenReview,
}) => {
  const [oppId, setOppId] = useState<string>(
    selectedOpportunityId || opportunities[0]?.id || '',
  );
  const [lang, setLang] = useState<LanguageCode>(initialLang);
  const [formatKey, setFormatKey] = useState<PosterFormatKey>('instagram_portrait');
  const [styleId, setStyleId] = useState<PosterDesignStyle>('modern');
  const [poster, setPoster] = useState<PosterProject | null>(null);
  const [selectedElementId, setSelectedElementId] = useState<string>('headline');
  const [exporting, setExporting] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const styleIdRef = useRef<PosterDesignStyle>(styleId);
  useEffect(() => {
    styleIdRef.current = styleId;
  }, [styleId]);
  const dragStateRef = useRef<{
    elementId: string;
    startX: number;
    startY: number;
    origXPct: number;
    origYPct: number;
  } | null>(null);

  const activeOpp = useMemo(
    () => opportunities.find((o) => o.id === oppId) ?? opportunities[0] ?? null,
    [opportunities, oppId],
  );

  const activeVersion = useMemo(
    () =>
      contentVersions.find(
        (v) => v.opportunityId === activeOpp?.id && v.languageCode === lang,
      ),
    [contentVersions, activeOpp, lang],
  );

  useEffect(() => {
    let cancelled = false;
    async function syncPosterForSelection() {
      if (!activeOpp) {
        if (!cancelled) setPoster(null);
        return;
      }
      const existing = posters.find(
        (p) =>
          p.opportunityId === activeOpp.id &&
          p.languageCode === lang &&
          p.formatKey === formatKey,
      );
      const existingIsFresh =
        existing &&
        (!activeVersion || existing.updatedAt >= activeVersion.updatedAt);

      if (existingIsFresh && existing) {
        if (!cancelled) {
          setPoster(existing);
          setStyleId(existing.style);
        }
        return;
      }
      const built = await createDefaultPosterProject(
        activeOpp,
        activeVersion,
        lang,
        formatKey,
        existing?.style ?? styleIdRef.current,
      );
      if (!cancelled) {
        setPoster(existing ? { ...built, id: existing.id } : built);
      }
    }
    syncPosterForSelection();
    return () => {
      cancelled = true;
    };
  }, [activeOpp, activeVersion, posters, lang, formatKey]);

  async function rebuildTemplate(newStyle: PosterDesignStyle) {
    if (!activeOpp) return;
    setStyleId(newStyle);
    const built = await createDefaultPosterProject(
      activeOpp,
      activeVersion,
      lang,
      formatKey,
      newStyle,
    );
    setPoster((prev) => ({
      ...built,
      id: prev?.id ?? built.id,
    }));
  }

  async function translatePosterWithGemini() {
    if (!activeOpp) return;
    const sourceVer =
      contentVersions.find(
        (v) => v.opportunityId === activeOpp.id && v.languageCode === activeOpp.sourceLanguage,
      ) ??
      contentVersions.find((v) => v.opportunityId === activeOpp.id) ??
      null;

    if (!sourceVer) {
      setNotice('Please click GENERATE CONTENT on this opportunity first.');
      return;
    }

    setTranslating(true);
    setNotice(`Translating poster content into ${getLanguageMeta(lang).nameEn} with Gemini AI…`);
    try {
      const res = await translateContentWithGemini(activeOpp, sourceVer, lang);
      const existingVer = contentVersions.find(
        (v) => v.opportunityId === activeOpp.id && v.languageCode === lang,
      );
      const savedVer: ContentVersion = existingVer
        ? { ...res.version, id: existingVer.id, createdAt: existingVer.createdAt }
        : res.version;
      await onSaveVersion(savedVer);
      if (res.usedAi) await onBumpAiUsage();

      const built = await createDefaultPosterProject(
        activeOpp,
        savedVer,
        lang,
        formatKey,
        styleId,
      );
      setPoster((prev) => ({
        ...built,
        id: prev?.id ?? built.id,
      }));
      setNotice(res.note);
    } finally {
      setTranslating(false);
    }
  }

  function updateElement(id: string, patch: Partial<PosterElement>) {
    setPoster((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        elements: prev.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)),
        updatedAt: new Date().toISOString(),
      };
    });
  }

  function handlePointerDown(e: React.PointerEvent, el: PosterElement) {
    e.stopPropagation();
    setSelectedElementId(el.id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      elementId: el.id,
      startX: e.clientX,
      startY: e.clientY,
      origXPct: el.xPct,
      origYPct: el.yPct,
    };
  }

  function handlePointerMove(e: React.PointerEvent) {
    const drag = dragStateRef.current;
    const container = canvasRef.current;
    if (!drag || !container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;

    updateElement(drag.elementId, {
      xPct: Math.max(0, Math.min(92, Math.round(drag.origXPct + dxPct))),
      yPct: Math.max(0, Math.min(94, Math.round(drag.origYPct + dyPct))),
    });
  }

  function handlePointerUp() {
    dragStateRef.current = null;
  }

  function addOfficialLogo() {
    if (!poster) return;
    const existing = poster.elements.find((e) => e.kind === 'uploaded_logo');
    if (existing) {
      updateElement(existing.id, { imageDataUrl: AATHI_PROFILES.logoPath, visible: true });
      setSelectedElementId(existing.id);
    } else {
      const newEl: PosterElement = {
        id: `uploaded_logo_${Date.now()}`,
        kind: 'uploaded_logo',
        label: 'Aathi Connect Logo',
        xPct: 76,
        yPct: 4,
        widthPct: 18,
        heightPct: 14,
        imageDataUrl: AATHI_PROFILES.logoPath,
        visible: true,
      };
      setPoster((prev) =>
        prev
          ? {
              ...prev,
              elements: [...prev.elements, newEl],
              updatedAt: new Date().toISOString(),
            }
          : prev,
      );
      setSelectedElementId(newEl.id);
    }
  }

  function handleImageUpload(kind: 'uploaded_logo' | 'uploaded_photo', file: File | undefined) {
    if (!file || !poster) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const existing = poster.elements.find((e) => e.kind === kind);
      if (existing) {
        updateElement(existing.id, { imageDataUrl: dataUrl, visible: true });
        setSelectedElementId(existing.id);
      } else {
        const newEl: PosterElement = {
          id: `${kind}_${Date.now()}`,
          kind,
          label: kind === 'uploaded_logo' ? 'Uploaded Logo' : 'Uploaded Photo',
          xPct: kind === 'uploaded_logo' ? 74 : 62,
          yPct: kind === 'uploaded_logo' ? 4 : 38,
          widthPct: kind === 'uploaded_logo' ? 20 : 32,
          heightPct: kind === 'uploaded_logo' ? 12 : 24,
          imageDataUrl: dataUrl,
          visible: true,
        };
        setPoster((prev) =>
          prev
            ? {
                ...prev,
                elements: [...prev.elements, newEl],
                updatedAt: new Date().toISOString(),
              }
            : prev,
        );
        setSelectedElementId(newEl.id);
      }
    };
    reader.readAsDataURL(file);
  }

  async function stagePosterJpegToCloud(targetPoster: PosterProject): Promise<PosterProject> {
    if (!canvasRef.current) return targetPoster;
    try {
      const rendered = await renderPosterNodeToBlob(
        canvasRef.current,
        targetPoster.formatKey,
        'jpeg',
      );
      const path = `posters/${targetPoster.opportunityId}/${targetPoster.id}.jpg`;
      const uploaded = await storageService.uploadMediaBlob(path, rendered.blob, 'image/jpeg');
      if (uploaded) {
        const updated: PosterProject = {
          ...targetPoster,
          storagePath: uploaded,
          updatedAt: new Date().toISOString(),
        };
        setPoster(updated);
        return updated;
      }
    } catch {
      // Fall back to saving layout locally if offline
    }
    return targetPoster;
  }

  async function saveCurrentPoster() {
    if (!poster) return;
    setExporting(true);
    setSelectedElementId('');
    try {
      await new Promise((r) => setTimeout(r, 60));
      const updated = await stagePosterJpegToCloud(poster);
      const fmt = POSTER_FORMATS[updated.formatKey];
      await onSavePoster(updated, { w: fmt.width, h: fmt.height });
      setNotice(
        updated.storagePath
          ? 'Poster saved & uploaded to Aathi Connect cloud — Publishing Centre will attach it automatically!'
          : 'Poster layout saved to library (offline). Connect online to auto-stage for publishing.',
      );
      setTimeout(() => setNotice(null), 4000);
    } finally {
      setExporting(false);
    }
  }

  async function downloadImage(type: 'png' | 'jpeg') {
    if (!canvasRef.current || !poster || !activeOpp) return;
    setExporting(true);
    setSelectedElementId('');
    try {
      await new Promise((r) => setTimeout(r, 60));
      const slug = activeOpp.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 32);
      const exported = await exportPosterNodeToImage(
        canvasRef.current,
        poster.formatKey,
        type,
        `${slug || 'aathi-poster'}-${poster.languageCode}`,
      );
      let updatedPoster = poster;
      if (type === 'jpeg') {
        const path = `posters/${poster.opportunityId}/${poster.id}.jpg`;
        const uploaded = await storageService.uploadMediaBlob(path, exported.blob, 'image/jpeg');
        if (uploaded) {
          updatedPoster = { ...poster, storagePath: uploaded, updatedAt: new Date().toISOString() };
          setPoster(updatedPoster);
        }
      } else {
        updatedPoster = await stagePosterJpegToCloud(poster);
      }
      const fmt = POSTER_FORMATS[updatedPoster.formatKey];
      await onSavePoster(updatedPoster, { w: fmt.width, h: fmt.height });
      await onRecordExport();
      setNotice(
        `Exported ${fmt.width}×${fmt.height} ${type.toUpperCase()}${updatedPoster.storagePath ? ' & synced to cloud (auto-attached in Publishing Centre)!' : '.'}`,
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  }

  if (!activeOpp || !poster) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-600">
        Create an opportunity first to design a poster.
      </div>
    );
  }

  const dims = POSTER_FORMATS[poster.formatKey];
  const selectedEl = poster.elements.find((e) => e.id === selectedElementId) ?? null;
  const previewMaxWidth = dims.width > dims.height ? 620 : 420;
  const previewScale = previewMaxWidth / dims.width;

  return (
    <div className="space-y-5">
      {/* Top Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Opportunity</label>
          <select
            value={activeOpp.id}
            onChange={(e) => setOppId(e.target.value)}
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
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Poster Language (Core 6 first)
          </label>
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as LanguageCode)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
          >
            <LanguageSelectOptions
              readyCodes={
                new Set(
                  contentVersions
                    .filter((v) => v.opportunityId === activeOpp.id)
                    .map((v) => v.languageCode),
                )
              }
              readySuffix=" ✓ Ready"
            />
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Poster Size</label>
          <select
            value={formatKey}
            onChange={(e) => setFormatKey(e.target.value as PosterFormatKey)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
          >
            {Object.entries(POSTER_FORMATS).map(([k, f]) => (
              <option key={k} value={k}>
                {f.label} ({f.width}×{f.height})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Design Style</label>
          <select
            value={styleId}
            onChange={(e) => rebuildTemplate(e.target.value as PosterDesignStyle)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
          >
            {POSTER_STYLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Translation Status & Sync Bar */}
      <div
        className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
          activeVersion && activeVersion.translationConfidence !== 'incomplete'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
            : 'bg-amber-50 border-amber-200 text-amber-950'
        }`}
      >
        <div>
          {activeVersion && activeVersion.translationConfidence !== 'incomplete' ? (
            <p>
              <strong>{getLanguageMeta(lang).nameEn}</strong> content loaded ({activeVersion.generationMode === 'ai' ? 'Gemini AI' : 'Template / Manual'}). Click <strong>Sync Latest Text</strong> if you edited it in Translation Centre.
            </p>
          ) : (
            <p>
              No <strong>{getLanguageMeta(lang).nameEn}</strong> translation exists for this opportunity yet — poster text is showing the source language until translated.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {activeVersion && (
            <button
              type="button"
              onClick={() => rebuildTemplate(styleId)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sync Latest Text
            </button>
          )}
          <button
            type="button"
            disabled={translating}
            onClick={translatePosterWithGemini}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-bold cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {translating ? 'Translating…' : `Translate Poster to ${getLanguageMeta(lang).nameEn} (Gemini AI)`}
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-teal-50 border border-teal-200 text-teal-900 text-xs font-semibold rounded-xl px-4 py-2.5">
          {notice}
        </div>
      )}

      {/* Workspace: Left Canvas + Right Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Interactive Canvas */}
        <div className="lg:col-span-7 bg-slate-200/70 rounded-2xl border border-slate-300 p-4 flex flex-col items-center gap-3 overflow-x-auto">
          <div className="flex items-center justify-between w-full text-xs text-slate-600">
            <span className="flex items-center gap-1.5 font-semibold">
              <Move className="w-3.5 h-3.5" />
              Tap & drag any block to reposition • {dims.width}×{dims.height}px
            </span>
            <button
              type="button"
              onClick={() => rebuildTemplate(styleId)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Reset Layout
            </button>
          </div>

          <div
            ref={canvasRef}
            dir={getLanguageMeta(lang).isRtl ? 'rtl' : 'ltr'}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onClick={() => setSelectedElementId('')}
            style={{
              width: `${previewMaxWidth}px`,
              height: `${Math.round(dims.height * previewScale)}px`,
              backgroundColor: poster.palette.background,
              fontFamily: getLanguageMeta(lang).fontFamily,
            }}
            className="relative shadow-xl overflow-hidden select-none touch-none border border-slate-300 shrink-0"
          >
            {/* Subtle decorative accent bar */}
            <div
              style={{ backgroundColor: poster.palette.primary }}
              className="absolute top-0 left-0 right-0 h-2"
            />
            <div
              style={{ backgroundColor: poster.palette.accent }}
              className="absolute bottom-0 left-0 right-0 h-1.5"
            />

            {poster.elements
              .filter((el) => el.visible)
              .map((el) => {
                const isSelected = el.id === selectedElementId;
                const scaledFont = Math.max(9, Math.round((el.fontSizePx ?? 24) * previewScale));
                return (
                  <div
                    key={el.id}
                    onPointerDown={(e) => handlePointerDown(e, el)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedElementId(el.id);
                    }}
                    style={{
                      left: `${el.xPct}%`,
                      top: `${el.yPct}%`,
                      width: `${el.widthPct}%`,
                      height: `${el.heightPct}%`,
                      color: el.color,
                      backgroundColor: el.backgroundColor,
                      fontSize: `${scaledFont}px`,
                      fontWeight: el.fontWeight,
                      textAlign: el.textAlign,
                      lineHeight: 1.28,
                    }}
                    className={`absolute rounded-lg px-2 py-1 overflow-hidden cursor-move transition-shadow ${
                      isSelected ? 'ring-2 ring-sky-500 ring-offset-1' : ''
                    } ${el.backgroundColor ? 'flex items-center' : ''}`}
                  >
                    {el.imageDataUrl ? (
                      <img
                        src={el.imageDataUrl}
                        alt={el.label}
                        className="w-full h-full object-contain pointer-events-none bg-white rounded p-1"
                      />
                    ) : (
                      <span className="w-full break-words whitespace-pre-wrap">{el.text}</span>
                    )}
                  </div>
                );
              })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={exporting}
              onClick={saveCurrentPoster}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {exporting ? 'Saving & Uploading…' : 'Save Poster to Studio'}
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => downloadImage('png')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              {exporting ? 'Rendering…' : 'Download PNG'}
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => downloadImage('jpeg')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              Download JPG
            </button>
            {onOpenVideoStudio && (
              <button
                type="button"
                disabled={exporting}
                onClick={async () => {
                  await saveCurrentPoster();
                  onOpenVideoStudio(activeOpp.id);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Save & Next: Video Generator →
              </button>
            )}
            {onOpenReview && (
              <button
                type="button"
                disabled={exporting}
                onClick={async () => {
                  await saveCurrentPoster();
                  onOpenReview(activeOpp.id);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Save & Next: Approval Centre →
              </button>
            )}
          </div>
        </div>

        {/* Right Inspector Panel */}
        <div className="lg:col-span-5 space-y-4">
          {/* Palette & Assets */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-teal-700" />
              Colors, Logo & Photo
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              {(
                [
                  ['background', 'Background'],
                  ['primary', 'Primary'],
                  ['accent', 'Accent'],
                  ['textPrimary', 'Text'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex flex-col gap-1 font-semibold text-slate-600">
                  {label}
                  <input
                    type="color"
                    value={poster.palette[key]}
                    onChange={(e) =>
                      setPoster((prev) =>
                        prev
                          ? {
                              ...prev,
                              palette: { ...prev.palette, [key]: e.target.value },
                            }
                          : prev,
                      )
                    }
                    className="h-8 w-full rounded border border-slate-300 cursor-pointer"
                  />
                </label>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={addOfficialLogo}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 cursor-pointer"
              >
                <img src={AATHI_PROFILES.logoPath} alt="Aathi Connect" className="w-4 h-4 rounded-full object-cover" />
                Add Aathi Logo
              </button>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                Upload Logo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleImageUpload('uploaded_logo', e.target.files?.[0])}
                />
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                Upload Photo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleImageUpload('uploaded_photo', e.target.files?.[0])}
                />
              </label>
            </div>
          </div>

          {/* Element Layer List */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
            <h3 className="text-xs font-bold text-slate-900">Poster Layers</h3>
            <div className="flex flex-wrap gap-1.5">
              {poster.elements.map((el) => (
                <button
                  key={el.id}
                  type="button"
                  onClick={() => setSelectedElementId(el.id)}
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg border cursor-pointer ${
                    selectedElementId === el.id
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {el.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 opacity-50" />}
                  {el.label}
                </button>
              ))}
            </div>
          </div>

          {/* Selected Element Editor */}
          {selectedEl && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900">Edit: {selectedEl.label}</h3>
                <button
                  type="button"
                  onClick={() => updateElement(selectedEl.id, { visible: !selectedEl.visible })}
                  className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                >
                  {selectedEl.visible ? 'Hide Layer' : 'Show Layer'}
                </button>
              </div>

              {!selectedEl.imageDataUrl && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Text (Editable Unicode / Multilingual)
                  </label>
                  <textarea
                    rows={3}
                    dir={getLanguageMeta(lang).isRtl ? 'rtl' : 'ltr'}
                    style={{ fontFamily: getLanguageMeta(lang).fontFamily }}
                    value={selectedEl.text ?? ''}
                    onChange={(e) => updateElement(selectedEl.id, { text: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 text-[11px]">
                <label className="space-y-1 font-semibold text-slate-600">
                  Width: {selectedEl.widthPct}%
                  <input
                    type="range"
                    min={10}
                    max={96}
                    value={selectedEl.widthPct}
                    onChange={(e) => updateElement(selectedEl.id, { widthPct: Number(e.target.value) })}
                    className="w-full"
                  />
                </label>
                <label className="space-y-1 font-semibold text-slate-600">
                  Height: {selectedEl.heightPct}%
                  <input
                    type="range"
                    min={4}
                    max={60}
                    value={selectedEl.heightPct}
                    onChange={(e) => updateElement(selectedEl.id, { heightPct: Number(e.target.value) })}
                    className="w-full"
                  />
                </label>
                {!selectedEl.imageDataUrl && (
                  <>
                    <label className="space-y-1 font-semibold text-slate-600">
                      Font Size: {selectedEl.fontSizePx ?? 24}px
                      <input
                        type="range"
                        min={14}
                        max={72}
                        value={selectedEl.fontSizePx ?? 24}
                        onChange={(e) =>
                          updateElement(selectedEl.id, { fontSizePx: Number(e.target.value) })
                        }
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1 font-semibold text-slate-600">
                      Text Color
                      <input
                        type="color"
                        value={selectedEl.color ?? '#0F172A'}
                        onChange={(e) => updateElement(selectedEl.id, { color: e.target.value })}
                        className="h-8 w-full rounded border border-slate-300"
                      />
                    </label>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
