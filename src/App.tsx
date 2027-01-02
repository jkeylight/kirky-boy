import { useEffect, useMemo, useRef, useState } from 'react';
import {
  STYLE_TEMPLATES,
  TEMPLATE_CATEGORIES,
  TYPOGRAPHY_TEMPLATES,
  type StyleTemplate,
  type TemplateCategory,
  type TypographyTemplate,
} from './lib/templates';
import {
  loadActiveFxIds,
  loadInstalledFx,
  loadInstalledStyles,
  loadInstalledTypography,
  mergeTemplates,
  parsePack,
  saveActiveFxIds,
  saveInstalledFx,
  saveInstalledStyles,
  saveInstalledTypography,
  toAppFx,
  toAppStyle,
} from './lib/pack';
import { DEFAULT_FRAMING, PreviewScene, type Framing, type TypographyPresetFields } from './scene/KirkyScene';
import { ANIM_STATUS } from './scene/anim';
import { ReviewStage } from './review/ReviewStage';
import { ProjectsPanel } from './projects/ProjectsPanel';
import { RenderHistoryPanel } from './renders/RenderHistoryPanel';
import {
  RENDER_KIND,
  RENDER_SCHEMA,
  canRetry,
  deleteRender,
  listRenders,
  newJobId,
  newRenderId,
  pruneRenders,
  renderInputHash,
  putRender,
  reconcileRenders,
  updateRender,
  type RenderRecord,
} from './lib/renderHistory';
import { CoverStage } from './cover/CoverStage';
import type { CoverValue } from './lib/cover';
import {
  PROJECT_KIND,
  PROJECT_SCHEMA,
  collectAssets,
  creativeProjectFp,
  deleteProject,
  fileUrlsOf,
  getProject,
  listProjects,
  mapFileUrls,
  newProjectId,
  persistUrl,
  putProject,
  requestDurableStorage,
  resolveUrl,
  type ProjectRecord,
  type ProjectState,
} from './lib/projectStore';
import { creativeFingerprint } from './lib/review';
import { InstagramDirectorPanel } from './instagram-director/InstagramDirectorPanel';
import type { DirectorAsset, DirectorImportPlan } from './lib/instagramDirector';
import { DirectorTimelineScene, DirectorTimelineStrip, directorDuration } from './instagram-director/DirectorTimelineScene';
import { fxSupport, type FxInstance } from './scene/fx';
import {
  blobsToZipFile,
  downloadBlob,
  loadImage,
  CAROUSEL_DEFAULT_SLIDES,
} from './lib/carousel';
import { CAROUSEL_TEMPLATES, IG_FORMATS, findCarouselTemplate, findFormat } from './lib/templates';
import {
  buildPanoramaStrip,
  recordCarouselSwipe,
  renderSlide,
  slideCanvas,
  type SlideCopy,
  type SlideInput,
  type SlideSource,
} from './lib/carouselRender';

type Preset = {
  id: string;
  label: string;
  width: number;
  height: number;
  safeTop?: number;
  safeBottom?: number;
  safeRight?: number;
  has34Crop?: boolean;
};

const PRESETS: Preset[] = [
  { id: '9:16', label: 'Reels / Stories', width: 1080, height: 1920, safeTop: 14, safeBottom: 35, safeRight: 21, has34Crop: true },
  { id: '4:5',  label: 'IG Feed',         width: 1080, height: 1350, safeTop: 6,  safeBottom: 8,  safeRight: 4,  has34Crop: true },
  { id: '1:1',  label: 'Square',          width: 1080, height: 1080, safeTop: 5,  safeBottom: 5,  safeRight: 4 },
  { id: '3:4',  label: 'Profile Cover',   width: 1080, height: 1440, safeTop: 5,  safeBottom: 5,  safeRight: 4 },
  { id: '16:9', label: 'Landscape / X',   width: 1920, height: 1080, safeTop: 5,  safeBottom: 6,  safeRight: 4 },
  { id: '21:9', label: 'Ultrawide',       width: 2520, height: 1080, safeTop: 5,  safeBottom: 5,  safeRight: 3 },
];

/** Formats in the batch export (Phase 5). */
const BATCH_FORMATS = ['9:16', '4:5', '1:1'];

const DEFAULT_IMAGES = [
  '/brand/ed1.jpg',
  '/brand/ed2.jpg',
  '/brand/ed3.jpg',
  '/brand/ed4.jpg',
  '/brand/ed5.jpg',
  '/brand/ed6.jpg',
  '/brand/ed7.jpg',
  '/brand/ed8.jpg',
  '/brand/camp1.jpg',
];

async function toDataUrl(src: string): Promise<string> {
  if (!src || src.startsWith('data:')) return src;
  const blob = await (await fetch(src)).blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function App() {
  const [url, setUrl] = useState('https://bjorn-elsa.vercel.app/');
  const [activeSite, setActiveSite] = useState('bjorn-elsa.vercel.app');
  const [brandName, setBrandName] = useState('BJORN ELSA');
  const [headline, setHeadline] = useState('International runway, artist, muse.');
  const [shout, setShout] = useState('PARIS FW27');
  const [ctaText, setCtaText] = useState('Link in bio');
  const [preset, setPreset] = useState<Preset>(PRESETS[0]);
  const [duration, setDuration] = useState(7);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [studioFps, setStudioFps] = useState<24 | 30 | 60>(60);
  const [showSafe, setShowSafe] = useState(true);
  const [showCrop, setShowCrop] = useState(true);
  const [showText, setShowText] = useState(true);
  const [showBrandName, setShowBrandName] = useState(true);
  const [showShout, setShowShout] = useState(true);
  const [showHeadline, setShowHeadline] = useState(true);
  const [showCta, setShowCta] = useState(true);
  const [showLogo, setShowLogo] = useState(true);
  // ?freeze=0.42 pins the preview at a fixed point in the clip (used for preview-vs-export checks)
  const [freezeAt] = useState<number | null>(() => {
    const v = new URLSearchParams(window.location.search).get('freeze');
    if (v === null || Number.isNaN(Number(v))) return null;
    return Math.min(0.999, Math.max(0, Number(v)));
  });
  const [playing, setPlaying] = useState(freezeAt === null);
  const [progress, setProgress] = useState(freezeAt ?? 0);

  const [images, setImages] = useState<string[]>(DEFAULT_IMAGES);
  const [logoUrl, setLogoUrl] = useState<string>('/brand/logo.png');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioName, setAudioName] = useState<string>('');
  const [exporting, setExporting] = useState(false);
  const [fontFamily, setFontFamily] = useState<string>('-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif');
  const [fontWeight, setFontWeight] = useState<number>(700);
  const [fontScale, setFontScale] = useState<number>(1);
  const [textAnim, setTextAnim] = useState<string>('fade-rise');
  // Id of the typography preset chosen in the picker ('' = none). The preset's fields are applied in the render.
  const [typoPresetId, setTypoPresetId] = useState<string>('');
  const [importedStyles, setImportedStyles] = useState<StyleTemplate[]>([]);
  const [importedTypography, setImportedTypography] = useState<TypographyTemplate[]>([]);
  const [installedFx, setInstalledFx] = useState<FxInstance[]>([]);
  const [activeFxIds, setActiveFxIds] = useState<string[]>([]);
  const packInputRef = useRef<HTMLInputElement>(null);
  const [scraping, setScraping] = useState(false);
  const [scrapeStatus, setScrapeStatus] = useState<string>('');
  // Post-scrape review: the originally scraped set (for "Restore") and the approved creative fingerprint.
  const [scrapedImages, setScrapedImages] = useState<string[]>(DEFAULT_IMAGES);
  // Approval is per format: each format is approved for the exact creative (with its own framing) it was approved on.
  const [approvals, setApprovals] = useState<Record<string, string>>({});
  const [framing, setFraming] = useState<Record<string, Framing>>({});
  const [batchIds, setBatchIds] = useState<string[]>(['9:16']);
  const [batch, setBatch] = useState<Record<string, { state: 'queued' | 'rendering' | 'done' | 'error'; msg: string }>>({});
  const [batchBusy, setBatchBusy] = useState(false);
  // Carousel approval is separate from the studio creative: it gates the ZIP and swipe export.
  const [carouselApprovedFp, setCarouselApprovedFp] = useState<string | null>(null);
  const [mode, setMode] = useState<'studio' | 'capture' | 'carousel' | 'review' | 'cover'>('studio');
  const [panoramaUrl, setPanoramaUrl] = useState<string>('/brand/panorama.jpg');
  const [carouselSource, setCarouselSource] = useState<'panorama' | 'images'>('panorama');
  const [carouselFiles, setCarouselFiles] = useState<string[]>([]);
  const [slideCount, setSlideCount] = useState<number>(CAROUSEL_DEFAULT_SLIDES);
  const [carouselFormatId, setCarouselFormatId] = useState('4:5');
  const [carouselTemplateId, setCarouselTemplateId] = useState('panorama-swipe');
  const [slideTexts, setSlideTexts] = useState<SlideCopy[]>([]);
  const [panoImg, setPanoImg] = useState<HTMLImageElement | null>(null);
  const [slideImgs, setSlideImgs] = useState<HTMLImageElement[]>([]);
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [carouselBusy, setCarouselBusy] = useState(false);
  const [carouselStatus, setCarouselStatus] = useState('');
  // Saved projects (Phase 3). fileRefs maps this session's file URLs to stored asset references.
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState('');
  const [projectRecords, setProjectRecords] = useState<ProjectRecord[]>([]);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [directorImportOpen, setDirectorImportOpen] = useState(false);
  const [directorAsset, setDirectorAsset] = useState<DirectorAsset | null>(null);
  const [projectStatus, setProjectStatus] = useState('');
  // Render history (Phase 7). Job ids started in this page session; reconciliation must not touch them.
  const [renderRecords, setRenderRecords] = useState<RenderRecord[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyStatus, setHistoryStatus] = useState('');
  const sessionJobIds = useRef(new Set<string>());
  const [projectBusy, setProjectBusy] = useState(false);
  const [savedFp, setSavedFp] = useState<string | null>(null);
  const fileRefs = useRef(new Map<string, string>());
  // Bumped whenever fileRefs changes, so the dirty fingerprint is recomputed.
  const [refsVersion, setRefsVersion] = useState(0);
  // Reel cover (Phase 4). lastRender is the MP4 this session downloaded; a cover is one frame of a video.
  const [coverSource, setCoverSource] = useState<{ url: string; name: string } | null>(null);
  const [lastRender, setLastRender] = useState<{ url: string; name: string } | null>(null);
  const [cover, setCover] = useState<CoverValue | null>(null);
  const carouselPreviewRef = useRef<HTMLCanvasElement>(null);
  const thumbRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const carouselFormat = findFormat(carouselFormatId);
  const carouselTemplate = findCarouselTemplate(carouselTemplateId);
  // No media loaded means no slides, so the empty state shows after Clear All.
  const carouselCount =
    carouselSource === 'images'
      ? Math.min(10, carouselFiles.length)
      : panoramaUrl
        ? Math.max(0, Math.min(10, slideCount))
        : 0;
  // Frame size in px: scaled to fit a fixed box so every format stays inside the viewport.
  const frameScale = Math.min(640 / carouselFormat.w, 600 / carouselFormat.h);
  const carouselFrameStyle: React.CSSProperties = {
    width: Math.round(carouselFormat.w * frameScale),
    height: Math.round(carouselFormat.h * frameScale),
    flex: '0 0 auto',
    background: '#09090b',
  };
  const [capFps, setCapFps] = useState<24 | 30 | 60>(60);
  const [capKind, setCapKind] = useState<'image' | 'video'>('video');
  const [capPreset, setCapPreset] = useState<'desktop' | 'laptop' | 'mobile' | 'ig-reels' | 'ig-feed' | 'ig-square' | 'ig-cover'>('desktop');
  const [capDuration, setCapDuration] = useState(8);

  const [categoryFilter, setCategoryFilter] = useState<TemplateCategory | 'All'>('All');
  const [template, setTemplate] = useState<StyleTemplate>(STYLE_TEMPLATES[0]);

  const allTemplates = useMemo(
    () => mergeTemplates(importedStyles, STYLE_TEMPLATES).merged,
    [importedStyles]
  );
  const allTypography = useMemo(
    () => mergeTemplates(importedTypography, TYPOGRAPHY_TEMPLATES).merged,
    [importedTypography]
  );
  const typoPreset = useMemo<TypographyPresetFields | undefined>(() => {
    const t = allTypography.find((x) => x.id === typoPresetId);
    if (!t) return undefined;
    return {
      lineHeight: t.lineHeight,
      letterSpacing: t.letterSpacing,
      uppercase: t.uppercase,
      durationMs: t.durationMs,
      easing: t.easing,
    };
  }, [allTypography, typoPresetId]);

  useEffect(() => {
    if (!projectsOpen) return;
    listProjects().then(setProjectRecords).catch(() => setProjectRecords([]));
  }, [projectsOpen]);

  // Render history: load, then check renders that were still running when the page closed.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const recs = await listRenders();
        const fixed = await reconcileRenders(recs, sessionJobIds.current);
        if (alive) setRenderRecords(fixed);
      } catch {
        if (alive) setRenderRecords([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    setImportedStyles(loadInstalledStyles());
    setImportedTypography(loadInstalledTypography());
    setInstalledFx(loadInstalledFx());
    setActiveFxIds(loadActiveFxIds());
  }, []);

  const activeFx = useMemo(
    () => installedFx.filter((f) => activeFxIds.includes(f.id)),
    [installedFx, activeFxIds]
  );

  // Everything that reaches a carousel export. Any change revokes carousel approval.
  const carouselFp = useMemo(
    () =>
      creativeFingerprint({
        kind: 'carousel',
        source: carouselSource,
        panoramaUrl,
        files: carouselFiles,
        format: carouselFormatId,
        template: carouselTemplateId,
        slideCount,
        slideTexts,
        count: carouselCount,
        copy: { brandName, headline, ctaText },
      }),
    [carouselSource, panoramaUrl, carouselFiles, carouselFormatId, carouselTemplateId, slideCount, slideTexts, carouselCount, brandName, headline, ctaText],
  );

  // Everything a saved project stores. File URLs are compared as stored references, so a reload
  // (new blob: URLs for the same files) does not look like an edit.
  const buildProjectState = (): ProjectState => ({
    url,
    activeSite,
    brandName,
    headline,
    shout,
    ctaText,
    presetId: preset.id,
    duration,
    studioFps,
    toggles: { showSafe, showCrop, showText, showBrandName, showShout, showHeadline, showCta, showLogo },
    styleTemplateId: template.id,
    fontFamily,
    fontWeight,
    fontScale,
    textAnim,
    typoPresetId,
    activeFxIds,
    images,
    scrapedImages,
    logoUrl,
    audioUrl,
    audioName,
    carousel: {
      source: carouselSource,
      panoramaUrl,
      files: carouselFiles,
      slideCount,
      formatId: carouselFormatId,
      templateId: carouselTemplateId,
      slideTexts,
    },
    cover: cover ? { url: cover.url, timeSec: cover.timeSec, width: cover.width, height: cover.height } : null,
    framing,
    batchIds,
  });
  const projectFp = useMemo(
    () => creativeProjectFp(mapFileUrls(buildProjectState(), (u) => fileRefs.current.get(u) ?? u)),
    [
      url, activeSite, brandName, headline, shout, ctaText, preset, duration, studioFps,
      showSafe, showCrop, showText, showBrandName, showShout, showHeadline, showCta, showLogo,
      template, fontFamily, fontWeight, fontScale, textAnim, typoPresetId, activeFxIds, images, scrapedImages,
      logoUrl, audioUrl, audioName, carouselSource, panoramaUrl, carouselFiles, slideCount,
      carouselFormatId, carouselTemplateId, slideTexts, refsVersion, cover, framing, batchIds,
    ],
  );
  const projectDirty = projectId !== null && savedFp !== projectFp;

  // Everything that reaches the MP4. Any change here revokes approval (approvedFp no longer matches).
  // Fingerprint of the exact creative for one format. Each format's framing is part of its own fingerprint,
  // so changing one format's framing does not revoke another format's approval.
  const frameOf = (id: string): Framing => framing[id] ?? DEFAULT_FRAMING;
  const setFrame = (id: string, next: Partial<Framing>) =>
    setFraming((prev) => ({ ...prev, [id]: { ...(prev[id] ?? DEFAULT_FRAMING), ...next } }));
  const fpFor = (id: string) =>
    creativeFingerprint({
      presetId: id,
      durationSec: duration,
      fps: studioFps,
      template,
      copy: { brandName, headline, shout, ctaText, site: activeSite },
      toggles: { text: showText, brandName: showBrandName, shout: showShout, headline: showHeadline, cta: showCta, logo: showLogo },
      typography: { fontFamily, fontWeight, fontScale, textAnim, preset: typoPreset },
      images,
      logoUrl,
      fx: activeFx,
      framing: frameOf(id),
    });
  const creativeFp = fpFor(preset.id);
  const approvedFp = approvals[preset.id] ?? null;

  const toggleFx = (id: string) => {
    setActiveFxIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveActiveFxIds(next);
      return next;
    });
  };

  const handleApplyDirectorAsset = (plan: DirectorImportPlan, asset: DirectorAsset) => {
    setBrandName(plan.brandName);
    if (plan.sourceUrl) setUrl(plan.sourceUrl);
    if (plan.activeSite) setActiveSite(plan.activeSite);
    const firstFrame = asset.frames[0];
    setHeadline(asset.caption || firstFrame?.visual || plan.creativeDirection);
    setShout(firstFrame?.on_screen_text || asset.objective);
    setCtaText(asset.cta || '');
    const match = PRESETS.find((item) => item.width === asset.canvas.width && item.height === asset.canvas.height);
    if (match) setPreset(match);
    const isTimeline = (asset.type === 'reel' || asset.type === 'story_sequence') && asset.frames.length > 0;
    setDirectorAsset(isTimeline ? asset : null);
    if (isTimeline) {
      setDuration(directorDuration(asset));
      if (asset.export?.fps === 24 || asset.export?.fps === 30 || asset.export?.fps === 60) setStudioFps(asset.export.fps);
    }
    setApprovals({});
    setCarouselApprovedFp(null);
    setPlaying(false);
    setProgress(0);
    setDirectorImportOpen(false);
    setScrapeStatus(isTimeline
      ? 'Director timeline loaded. Review the timed storyboard, then approve before MP4 export.'
      : 'Imported ' + asset.type.replace('_', ' ') + ' direction. Review the creative before export.');
  };

  const handleInstallPack = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    try {
      const text = await files[0].text();
      const pack = parsePack(text);
      const styleResult = mergeTemplates(
        pack.style.map(toAppStyle),
        [...STYLE_TEMPLATES, ...importedStyles]
      );
      const typoResult = mergeTemplates(
        pack.typography,
        [...TYPOGRAPHY_TEMPLATES, ...importedTypography]
      );
      const nextStyles = styleResult.merged.slice(STYLE_TEMPLATES.length);
      const nextTypography = typoResult.merged.slice(TYPOGRAPHY_TEMPLATES.length);
      const incomingFx = (pack.cinematic ?? [])
        .map(toAppFx)
        .filter((x): x is FxInstance => x !== null);
      const fxResult = mergeTemplates(incomingFx, installedFx);
      setImportedStyles(nextStyles);
      setImportedTypography(nextTypography);
      saveInstalledStyles(nextStyles);
      saveInstalledTypography(nextTypography);
      setInstalledFx(fxResult.merged);
      saveInstalledFx(fxResult.merged);
      setScrapeStatus(
        `Pack installed: ${styleResult.added + typoResult.added} added, ${
          styleResult.skipped + typoResult.skipped
        } duplicate(s) skipped · FX ${fxResult.added} added, ${fxResult.skipped} skipped.`
      );
    } catch (err) {
      setScrapeStatus(err instanceof Error ? err.message : 'Pack import failed');
    }
  };

  useEffect(() => {
    const carouselActive =
      mode === 'carousel' || (mode === 'studio' && template.layout.startsWith('carousel'));
    if (!carouselActive || !playing) return;
    const id = window.setInterval(
      () => setCarouselIdx((index) => (index + 1) % Math.max(1, carouselCount)),
      1600
    );
    return () => window.clearInterval(id);
  }, [mode, playing, carouselCount, template.layout]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setProgress((p) => (p + (dt * playbackSpeed) / duration) % 1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, duration, playbackSpeed]);

  // Entering review pauses on a settled frame so the checks are stable.
  useEffect(() => {
    if (mode !== 'review') return;
    setPlaying(false);
    setProgress(0.5);
  }, [mode]);

  const setCopyField = (key: 'brandName' | 'shout' | 'headline' | 'ctaText', value: string) => {
    if (key === 'brandName') setBrandName(value);
    else if (key === 'shout') setShout(value);
    else if (key === 'headline') setHeadline(value);
    else setCtaText(value);
  };

  const setToggleField = (
    key: 'text' | 'brandName' | 'shout' | 'headline' | 'cta' | 'logo',
    value: boolean
  ) => {
    if (key === 'text') setShowText(value);
    else if (key === 'brandName') setShowBrandName(value);
    else if (key === 'shout') setShowShout(value);
    else if (key === 'headline') setShowHeadline(value);
    else if (key === 'cta') setShowCta(value);
    else setShowLogo(value);
  };

  const handleAddImages = (files: FileList | null) => {
    if (!files) return;
    const urls = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .map((f) => URL.createObjectURL(f));
    if (urls.length > 0) setImages([...images, ...urls]);
  };

  const handleLoad = async () => {
    const trimmed = url.trim();
    if (!trimmed) return;
    setScraping(true);
    setScrapeStatus('Scraping website…');
    try {
      const resp = await fetch('/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Scrape failed');
      setActiveSite(data.domain);
      setApprovals({});
      setMode('review');
      if (data.brandName) setBrandName(data.brandName);
      if (data.headline) setHeadline(data.headline);
      if (data.shout) setShout(data.shout);
      if (Array.isArray(data.images) && data.images.length > 0) {
        setImages(data.images);
        setScrapedImages(data.images);
        setScrapeStatus(`Loaded ${data.images.length} images from ${data.domain}`);
      } else {
        setScrapeStatus(`Loaded copy from ${data.domain} (0 static images found)`);
      }
    } catch (err) {
      setScrapeStatus(err instanceof Error ? err.message : 'Scrape failed');
    } finally {
      setScraping(false);
    }
  };

  const handleUploadImages = (files: FileList | null) => {
    if (!files) return;
    const urls = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .map((f) => URL.createObjectURL(f));
    if (urls.length > 0) setImages(urls);
  };

  const handleUploadLogo = (files: FileList | null) => {
    if (!files || !files[0]) return;
    setLogoUrl(URL.createObjectURL(files[0]));
  };

  // One format through the Remotion endpoint. Each format is its own composition with its own framing.
  // The /api/export body for one format. Blob and relative URLs are inlined as data URLs (the render process cannot reach them).
  const buildExportRequest = async (target: Preset, jobId: string): Promise<Record<string, unknown>> => {
    const needsPanorama = template.layout.startsWith('carousel');
    const [imagesData, logoData, panoData] = await Promise.all([
      Promise.all(images.map(toDataUrl)),
      logoUrl ? toDataUrl(logoUrl) : Promise.resolve(''),
      needsPanorama ? toDataUrl(panoramaUrl) : Promise.resolve(''),
    ]);
    return {
      jobId,
      presetId: target.id,
      durationSec: duration,
      fps: studioFps,
      template,
      copy: { brandName, headline, shout, ctaText, site: activeSite },
      toggles: {
        text: showText,
        brandName: showBrandName,
        shout: showShout,
        headline: showHeadline,
        cta: showCta,
        logo: showLogo,
      },
      typography: { fontFamily, fontWeight, fontScale, textAnim, preset: typoPreset },
      framing: frameOf(target.id),
      images: imagesData,
      logoUrl: logoData,
      panoramaUrl: panoData,
      slideCount,
      fx: activeFx,
      ...(directorAsset ? { directorTimeline: true, asset: directorAsset } : {}),
    };
  };

  // One recorded render attempt (Phase 7). The record is written before the request is sent, so a render
  // the page loses (reload, closed tab) is still in history and can be checked against the server.
  // A failed record keeps its request, so it can be retried.
  const refreshRenders = async () => setRenderRecords(await listRenders());
  const executeRender = async (
    target: Preset,
    meta: { batchId: string | null; retryOf: string | null; attempt: number; creativeFp: string },
    prebuilt?: Record<string, unknown>,
  ): Promise<{ blob: Blob; name: string }> => {
    const jobId = newJobId();
    const body = prebuilt ? { ...prebuilt, jobId } : await buildExportRequest(target, jobId);
    const inputHash = await renderInputHash(body);
    const name = `kirkyboy-${target.id.replace(':', 'x')}.mp4`;
    const rec: RenderRecord = {
      kind: RENDER_KIND,
      schema: RENDER_SCHEMA,
      id: newRenderId(),
      jobId,
      attempt: meta.attempt,
      retryOf: meta.retryOf,
      batchId: meta.batchId,
      createdAt: Date.now(),
      finishedAt: null,
      status: 'rendering',
      projectId,
      projectName: projectName || '',
      templateId: template.id,
      templateName: template.name,
      presetId: target.id,
      width: target.width,
      height: target.height,
      settings: {
        durationSec: duration,
        fps: studioFps,
        framing: frameOf(target.id),
        typography: { fontFamily, fontWeight, fontScale, textAnim, preset: typoPreset },
        toggles: { text: showText, brandName: showBrandName, shout: showShout, headline: showHeadline, cta: showCta, logo: showLogo },
        fx: activeFx,
        slideCount,
      },
      creativeFp: meta.creativeFp,
      renderInputHash: inputHash,
      outputFile: null,
      downloadName: null,
      bytes: null,
      error: null,
      request: body,
    };
    sessionJobIds.current.add(jobId);
    await putRender(rec);
    await pruneRenders();
    await refreshRenders();
    try {
      const resp = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ error: 'Export failed' }));
        throw new Error(err.error || 'Export failed');
      }
      const blob = await resp.blob();
      await updateRender(rec.id, {
        status: 'done',
        finishedAt: Date.now(),
        outputFile: resp.headers.get('x-kirkyboy-output'),
        bytes: blob.size,
        downloadName: name,
        error: null,
        request: null,
      });
      await refreshRenders();
      return { blob, name };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Export failed';
      await updateRender(rec.id, { status: 'failed', finishedAt: Date.now(), error: message });
      await refreshRenders();
      throw err;
    }
  };

  // Retry re-sends the saved request. Nothing is scraped or rebuilt by hand. Before it sends, the current project
  // must give the same render inputs as the failed render (same hash), and the current creative must be approved.
  // The hash, not the session URLs, is what is compared, so a saved project can be reopened and retried.
  const retryRender = async (rec: RenderRecord) => {
    if (!canRetry(rec) || !rec.request) return;
    if (exporting || batchBusy) {
      setHistoryStatus('Wait for the current render to finish.');
      return;
    }
    const target = PRESETS.find((x) => x.id === rec.presetId);
    if (!target) {
      setHistoryStatus(`Format ${rec.presetId} is not available in this build.`);
      return;
    }
    const current = await buildExportRequest(target, 'check');
    if ((await renderInputHash(current)) !== rec.renderInputHash) {
      setHistoryStatus('The project has changed since this render, so it cannot be retried as it was. Start a new render from the current project.');
      return;
    }
    if (approvals[rec.presetId] !== fpFor(rec.presetId)) {
      setHistoryStatus('Approve this creative first. Approval is kept only for this session.');
      setHistoryOpen(false);
      setMode('review');
      return;
    }
    setExporting(true);
    setPlaying(false);
    setHistoryStatus(`Retrying ${rec.presetId} (attempt ${rec.attempt + 1})…`);
    try {
      const { name } = await executeRender(
        target,
        { batchId: rec.batchId, retryOf: rec.id, attempt: rec.attempt + 1, creativeFp: fpFor(rec.presetId) },
        rec.request,
      );
      setHistoryStatus(`Retry finished: ${name}`);
    } catch (err) {
      setHistoryStatus(err instanceof Error ? `Retry failed: ${err.message}` : 'Retry failed');
    } finally {
      setExporting(false);
    }
  };

  const downloadRecord = async (rec: RenderRecord) => {
    if (!rec.outputFile) return;
    const res = await fetch(`/api/jobs/${encodeURIComponent(rec.jobId)}/file`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Download failed' }));
      setHistoryStatus(err.error || 'Download failed');
      return;
    }
    downloadBlob(rec.downloadName ?? 'kirkyboy.mp4', await res.blob());
    setHistoryStatus(`Downloaded ${rec.downloadName ?? 'the file'} from the server.`);
  };

  const checkServerStatus = async () => {
    setHistoryStatus('Checking the server…');
    try {
      const recs = await listRenders();
      setRenderRecords(await reconcileRenders(recs, sessionJobIds.current));
      setHistoryStatus('Server status checked.');
    } catch {
      setHistoryStatus('Could not check the server.');
    }
  };

  const removeRender = async (id: string) => {
    await deleteRender(id);
    await refreshRenders();
    setHistoryStatus('Render removed from history. Its file on the server is not deleted.');
  };

  const handleExportMp4 = async () => {
    // Rendering waits for approval of the exact creative being rendered.
    if (approvedFp !== creativeFp) {
      setMode('review');
      setScrapeStatus('Review and approve the creative before rendering.');
      return;
    }
    if (batchBusy) return;
    setPlaying(false); // pause the live preview so the render gets the CPU
    setExporting(true);
    setScrapeStatus(`Rendering ${preset.id} MP4 · ${duration}s @ ${studioFps} fps via Remotion…`);
    try {
      const { blob, name } = await executeRender(preset, { batchId: null, retryOf: null, attempt: 1, creativeFp });
      // Keep this completed render for the Cover tool. A cover is one frame of this file.
      const renderUrl = URL.createObjectURL(blob);
      if (lastRender && coverSource?.url === lastRender.url) setCoverSource({ url: renderUrl, name });
      if (lastRender) URL.revokeObjectURL(lastRender.url);
      setLastRender({ url: renderUrl, name });
      const a = document.createElement('a');
      a.href = renderUrl;
      a.download = name;
      a.click();
      setScrapeStatus(`Downloaded ${name}`);
    } catch (err) {
      setScrapeStatus(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  // Batch: every selected format must be approved for the creative it will render. Formats render one at a time.
  const batchReady = batchIds.length > 0 && batchIds.every((id) => approvals[id] === fpFor(id));
  const handleBatchExport = async () => {
    if (!batchReady || batchBusy) return;
    const targets = PRESETS.filter((p) => batchIds.includes(p.id));
    const batchId = newJobId();
    setBatchBusy(true);
    setPlaying(false); // pause the live preview so the render gets the CPU
    setBatch(Object.fromEntries(targets.map((p) => [p.id, { state: 'queued' as const, msg: 'Waiting' }])));
    for (const t of targets) {
      setBatch((b) => ({ ...b, [t.id]: { state: 'rendering', msg: `Rendering ${t.width}×${t.height}…` } }));
      try {
        const { blob, name } = await executeRender(t, { batchId, retryOf: null, attempt: 1, creativeFp: fpFor(t.id) });
        downloadBlob(name, blob);
        setBatch((b) => ({ ...b, [t.id]: { state: 'done', msg: `Downloaded ${name}` } }));
      } catch (err) {
        setBatch((b) => ({ ...b, [t.id]: { state: 'error', msg: err instanceof Error ? err.message : 'Export failed' } }));
      }
    }
    setBatchBusy(false);
  };

  // ── Carousel: sources, copy, render, export ────────────────────────────────
  useEffect(() => {
    if (!panoramaUrl) {
      setPanoImg(null);
      return;
    }
    let alive = true;
    loadImage(panoramaUrl)
      .then((img) => alive && setPanoImg(img))
      .catch(() => alive && setPanoImg(null));
    return () => {
      alive = false;
    };
  }, [panoramaUrl]);

  useEffect(() => {
    if (carouselFiles.length === 0) {
      setSlideImgs([]);
      return;
    }
    let alive = true;
    Promise.all(carouselFiles.map((u) => loadImage(u)))
      .then((imgs) => alive && setSlideImgs(imgs))
      .catch(() => alive && setSlideImgs([]));
    return () => {
      alive = false;
    };
  }, [carouselFiles]);

  const stripCanvas = useMemo(
    () =>
      carouselSource === 'panorama' && panoImg && carouselCount > 0
        ? buildPanoramaStrip(panoImg, carouselCount, carouselFormat)
        : null,
    [carouselSource, panoImg, carouselCount, carouselFormat]
  );

  const slideCopy = (i: number): SlideCopy =>
    slideTexts[i] ?? { title: i === 0 ? headline : '', body: '' };

  const setSlideText = (i: number, field: keyof SlideCopy, value: string) =>
    setSlideTexts((prev) => {
      const next = Array.from({ length: Math.max(prev.length, i + 1) }, (_, k) =>
        prev[k] ?? { title: k === 0 ? headline : '', body: '' }
      );
      next[i] = { ...next[i], [field]: value };
      return next;
    });

  const buildSlideInput = (i: number): SlideInput => {
    let source: SlideSource = { kind: 'none' };
    if (carouselSource === 'panorama') {
      if (stripCanvas) source = { kind: 'strip', strip: stripCanvas, slideW: carouselFormat.w, index: i };
    } else if (slideImgs.length > 0) {
      source = { kind: 'image', img: slideImgs[i % slideImgs.length] ?? null };
    }
    return {
      template: carouselTemplate,
      source,
      index: i,
      count: carouselCount,
      copy: slideCopy(i),
      brand: brandName,
      cta: ctaText,
    };
  };

  // Preview of the current slide (same renderer as the export).
  useEffect(() => {
    if (mode !== 'carousel') return;
    const c = carouselPreviewRef.current;
    if (!c || carouselCount === 0) return;
    const idx = Math.min(carouselIdx, carouselCount - 1);
    c.width = carouselFormat.w;
    c.height = carouselFormat.h;
    const ctx = c.getContext('2d');
    if (ctx) renderSlide(ctx, carouselFormat.w, carouselFormat.h, buildSlideInput(idx));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, carouselIdx, carouselCount, carouselFormat, carouselTemplate, stripCanvas, slideImgs, slideTexts, brandName, ctaText, headline, carouselSource]);

  // Thumbnail strip, rendered from the same function.
  useEffect(() => {
    if (mode !== 'carousel') return;
    for (let i = 0; i < carouselCount; i++) {
      const c = thumbRefs.current[i];
      if (!c) continue;
      const tw = 132;
      const th = Math.round((tw * carouselFormat.h) / carouselFormat.w);
      c.width = tw;
      c.height = th;
      const ctx = c.getContext('2d');
      if (ctx) renderSlide(ctx, tw, th, buildSlideInput(i));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, carouselCount, carouselFormat, carouselTemplate, stripCanvas, slideImgs, slideTexts, brandName, ctaText, headline, carouselSource]);

  const handleUploadPanorama = (files: FileList | null) => {
    if (!files || !files[0]) return;
    if (panoramaUrl.startsWith('blob:')) URL.revokeObjectURL(panoramaUrl);
    setPanoramaUrl(URL.createObjectURL(files[0]));
    setCarouselSource('panorama');
    setCarouselIdx(0);
    setCarouselStatus('Panorama loaded. Slides are cropped to fill, never stretched.');
  };

  const handleUploadCarouselImages = (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .sort((a, b) =>
        (a.webkitRelativePath || a.name).localeCompare(b.webkitRelativePath || b.name, undefined, { numeric: true })
      );
    if (list.length === 0) {
      setCarouselStatus('No image files found in that selection.');
      return;
    }
    carouselFiles.forEach((u) => u.startsWith('blob:') && URL.revokeObjectURL(u));
    const used = list.slice(0, 10);
    setCarouselFiles(used.map((f) => URL.createObjectURL(f)));
    setCarouselSource('images');
    setCarouselIdx(0);
    setCarouselStatus(
      list.length > 10
        ? `Loaded the first 10 of ${list.length} images (Instagram carousels hold 10 slides).`
        : `Loaded ${used.length} image(s) as separate posts.`
    );
  };

  const renderCarouselSlides = (): HTMLCanvasElement[] =>
    Array.from({ length: carouselCount }, (_, i) => slideCanvas(carouselFormat, buildSlideInput(i)));

  const handleExportCarouselZip = async () => {
    if (carouselCount === 0) return;
    if (carouselApprovedFp !== carouselFp) {
      setCarouselStatus('Approve the carousel before exporting.');
      return;
    }
    setCarouselBusy(true);
    try {
      const canvases = renderCarouselSlides();
      const blobs = await Promise.all(
        canvases.map(
          (c) =>
            new Promise<Blob>((resolve, reject) =>
              c.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode a slide.'))), 'image/png')
            )
        )
      );
      const zip = await blobsToZipFile(blobs, (i) => `slide-${String(i + 1).padStart(2, '0')}.png`);
      downloadBlob(`kirkyboy-carousel-${carouselFormat.id.replace(':', 'x')}-${carouselCount}.zip`, zip);
      setCarouselStatus(`Downloaded ${carouselCount} slides (${carouselFormat.w}×${carouselFormat.h} PNG) as a zip.`);
    } catch (err) {
      setCarouselStatus(err instanceof Error ? err.message : 'Carousel export failed.');
    } finally {
      setCarouselBusy(false);
    }
  };

  const handleExportSwipePreview = async () => {
    if (carouselCount === 0) return;
    if (carouselApprovedFp !== carouselFp) {
      setCarouselStatus('Approve the carousel before exporting.');
      return;
    }
    setCarouselBusy(true);
    try {
      const blob = await recordCarouselSwipe(renderCarouselSlides(), carouselFormat, (index) => setCarouselIdx(index));
      downloadBlob(`kirkyboy-carousel-${carouselFormat.id.replace(':', 'x')}-swipe.webm`, blob);
      setCarouselStatus('Downloaded swipe preview (.webm).');
    } catch (err) {
      setCarouselStatus(err instanceof Error ? err.message : 'Swipe preview failed.');
    } finally {
      setCarouselBusy(false);
    }
  };

  const handleUploadAudio = (files: FileList | null) => {
    if (!files || !files[0]) return;
    setAudioUrl(URL.createObjectURL(files[0]));
    setAudioName(files[0].name);
  };

  // ── Saved projects ───────────────────────────────────────────────────────
  const handleSaveProject = async (name: string, asNew: boolean) => {
    setProjectBusy(true);
    setProjectStatus('Saving…');
    try {
      const raw = buildProjectState();
      const cache = new Map<string, string>();
      for (const f of fileUrlsOf(raw)) await persistUrl(f, cache);
      const stored = mapFileUrls(raw, (u) => cache.get(u) ?? u);
      fileRefs.current = new Map([...fileRefs.current, ...cache]);
      setRefsVersion((v) => v + 1);

      const existing = !asNew && projectId ? await getProject(projectId) : undefined;
      const now = Date.now();
      const id = existing?.id ?? newProjectId();
      await putProject({
        kind: PROJECT_KIND,
        schema: PROJECT_SCHEMA,
        id,
        name,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        state: stored,
      });
      const removed = await collectAssets();
      const durable = await requestDurableStorage();
      setProjectId(id);
      setProjectName(name);
      setSavedFp(creativeProjectFp(stored));
      setProjectRecords(await listProjects());
      setProjectStatus(
        `Saved "${name}". ${removed ? `Removed ${removed} unused file(s). ` : ''}${durable ? '' : 'The browser may clear storage under pressure. '}`.trim(),
      );
    } catch (err) {
      setProjectStatus(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setProjectBusy(false);
    }
  };

  const handleOpenProject = async (id: string) => {
    setProjectBusy(true);
    setProjectStatus('Opening…');
    try {
      const rec = await getProject(id);
      if (!rec) throw new Error('That project no longer exists.');
      const s = rec.state;
      const cache = new Map<string, string>();
      const resolved = new Map<string, string>();
      for (const ref of fileUrlsOf(s)) resolved.set(ref, await resolveUrl(ref, cache));
      // Every file is resolved before anything changes. A missing file leaves the session untouched.
      fileRefs.current = new Map([...resolved].filter(([ref, u]) => u !== ref).map(([ref, u]): [string, string] => [u, ref]));
      setRefsVersion((v) => v + 1);
      const live = mapFileUrls(s, (u) => resolved.get(u) ?? u);

      const tpl = allTemplates.find((t) => t.id === s.styleTemplateId);
      const pr = PRESETS.find((x) => x.id === s.presetId);
      const notes: string[] = [];
      if (!tpl) notes.push(`Style "${s.styleTemplateId}" is not installed here. Kept the current style.`);
      if (!pr) notes.push(`Preset "${s.presetId}" is unknown. Kept the current preset.`);
      const fxOk = s.activeFxIds.filter((fid) => installedFx.some((f) => f.id === fid));
      if (fxOk.length !== s.activeFxIds.length) {
        notes.push(`${s.activeFxIds.length - fxOk.length} FX not installed here were left off.`);
      }

      setUrl(live.url);
      setActiveSite(live.activeSite);
      setBrandName(live.brandName);
      setHeadline(live.headline);
      setShout(live.shout);
      setCtaText(live.ctaText);
      if (pr) setPreset(pr);
      setDuration(live.duration);
      setStudioFps(live.studioFps);
      setShowSafe(live.toggles.showSafe);
      setShowCrop(live.toggles.showCrop);
      setShowText(live.toggles.showText);
      setShowBrandName(live.toggles.showBrandName);
      setShowShout(live.toggles.showShout);
      setShowHeadline(live.toggles.showHeadline);
      setShowCta(live.toggles.showCta);
      setShowLogo(live.toggles.showLogo);
      if (tpl) setTemplate(tpl);
      setFontFamily(live.fontFamily);
      setFontWeight(live.fontWeight);
      setFontScale(live.fontScale);
      setTextAnim(live.textAnim);
      setTypoPresetId(live.typoPresetId ?? '');
      setActiveFxIds(fxOk);
      saveActiveFxIds(fxOk);
      setImages(live.images);
      setScrapedImages(live.scrapedImages);
      setLogoUrl(live.logoUrl);
      setAudioUrl(live.audioUrl);
      setAudioName(live.audioName);
      setPanoramaUrl(live.carousel.panoramaUrl);
      setCarouselSource(live.carousel.source);
      setCarouselFiles(live.carousel.files);
      setSlideCount(live.carousel.slideCount);
      setCarouselFormatId(live.carousel.formatId);
      setCarouselTemplateId(live.carousel.templateId);
      setSlideTexts(live.carousel.slideTexts);
      setCarouselIdx(0);
      setCover(live.cover ?? null);
      setFraming(live.framing ?? {});
      setBatchIds(live.batchIds ?? ['9:16']);
      setBatch({});
      setCoverSource(null);
      setApprovals({});
      setCarouselApprovedFp(null);

      setProjectId(rec.id);
      setProjectName(rec.name);
      // Saved state, not the applied one: any fallback above shows as unsaved changes.
      setSavedFp(creativeProjectFp(s));
      setProjectsOpen(false);
      setScrapeStatus(`Opened "${rec.name}". Approve the creative again before rendering.`);
      setProjectStatus(notes.join(' '));
    } catch (err) {
      setProjectStatus(err instanceof Error ? err.message : 'Could not open the project.');
    } finally {
      setProjectBusy(false);
    }
  };

  const handleDeleteProject = async (id: string) => {
    setProjectBusy(true);
    try {
      await deleteProject(id);
      if (id === projectId) {
        setProjectId(null);
        setProjectName('');
        setSavedFp(null);
      }
      setProjectRecords(await listProjects());
      setProjectStatus('Project deleted.');
    } catch (err) {
      setProjectStatus(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setProjectBusy(false);
    }
  };

  // ── Reel cover (Phase 4) ─────────────────────────────────────────────────
  // Replacing a cover or source only changes the saved cover. The render approval is not touched.
  const handleSetCoverSource = (src: { url: string; name: string }) => {
    if (coverSource && coverSource.url !== lastRender?.url && coverSource.url.startsWith('blob:')) {
      URL.revokeObjectURL(coverSource.url);
    }
    setCoverSource(src);
  };
  const handleSetCover = (next: CoverValue | null) => {
    if (cover && cover.url !== next?.url) URL.revokeObjectURL(cover.url);
    setCover(next);
  };

  const handleClearAll = () => {
    setUrl('');
    setActiveSite('');
    setBrandName('');
    setHeadline('');
    setShout('');
    setCtaText('');
    setImages([]);
    setLogoUrl('');
    setApprovals({});
    setCarouselApprovedFp(null);
    if (cover) URL.revokeObjectURL(cover.url);
    if (lastRender) URL.revokeObjectURL(lastRender.url);
    setCover(null);
    setCoverSource(null);
    setLastRender(null);
    setProjectId(null);
    setProjectName('');
    setSavedFp(null);
    fileRefs.current = new Map();
    setRefsVersion((v) => v + 1);
    setScrapedImages([]);
    setAudioUrl(null);
    setAudioName('');
    if (panoramaUrl.startsWith('blob:')) URL.revokeObjectURL(panoramaUrl);
    carouselFiles.forEach((u) => u.startsWith('blob:') && URL.revokeObjectURL(u));
    setPanoramaUrl('');
    setCarouselFiles([]);
    setCarouselSource('panorama');
    setSlideCount(CAROUSEL_DEFAULT_SLIDES);
    setCarouselFormatId('4:5');
    setCarouselTemplateId('panorama-swipe');
    setSlideTexts([]);
    setCarouselIdx(0);
    setCarouselStatus('');
    setScrapeStatus('Cleared all fields, media and carousel.');
    setProgress(0);
    setPlaying(false);
  };

  const imgAt = (offset: number) => (images.length > 0 ? images[offset % images.length] : '');
  const isPortrait = preset.height > preset.width;
  const canvasStyle: React.CSSProperties = {
    aspectRatio: `${preset.width} / ${preset.height}`,
    height: isPortrait ? 'min(74vh, 650px)' : 'auto',
    width: isPortrait ? 'auto' : 'min(760px, 92%)',
    maxWidth: '100%',
    maxHeight: '74vh',
    background: template.bg,
    color: template.fg,
    fontFamily,
    fontWeight,
  };

  const curRatio = preset.width / preset.height;
  const target34 = 3 / 4;
  const cropStyle: React.CSSProperties =
    curRatio < target34
      ? { left: 0, right: 0, height: `${(curRatio / target34) * 100}%`, top: `${((1 - curRatio / target34) / 2) * 100}%` }
      : { top: 0, bottom: 0, width: `${(target34 / curRatio) * 100}%`, left: `${((1 - target34 / curRatio) / 2) * 100}%` };

  const visibleTemplates =
    categoryFilter === 'All'
      ? allTemplates
      : allTemplates.filter((t) => t.category === categoryFilter);


  const sceneProps = {
    framing: framing[preset.id] ?? DEFAULT_FRAMING,
    template,
    copy: { brandName, headline, shout, ctaText, site: activeSite },
    toggles: {
      text: showText,
      brandName: showBrandName,
      shout: showShout,
      headline: showHeadline,
      cta: showCta,
      logo: showLogo,
    },
    typography: { fontFamily, fontWeight, fontScale, textAnim, preset: typoPreset },
    images,
    logoUrl,
    panoramaUrl,
    slideCount: Math.max(1, carouselCount),
    fx: activeFx,
    fps: studioFps,
    durationSec: duration,
  };

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="dot" />
          <span>KIRKYBOY</span>
          <div className="mode-tabs">
            <button className={`mode-tab ${mode === 'studio' ? 'active' : ''}`} onClick={() => setMode('studio')}>
              Studio
            </button>
            <button className={`mode-tab ${mode === 'capture' ? 'active' : ''}`} onClick={() => setMode('capture')}>
              Full-Screen Capture
            </button>
            <button className={`mode-tab ${mode === 'carousel' ? 'active' : ''}`} onClick={() => setMode('carousel')}>
              Panorama Carousel
            </button>
            <button className={`mode-tab ${mode === 'review' ? 'active' : ''}`} onClick={() => setMode('review')}>
              Review{approvedFp === creativeFp ? ' · Approved' : ''}
            </button>
            <button className={`mode-tab ${mode === 'cover' ? 'active' : ''}`} onClick={() => setMode('cover')}>
              Cover{cover ? ' · Set' : ''}
            </button>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button className="btn-sm" onClick={() => setDirectorImportOpen(true)} title="Import an Instagram Director storyboard JSON" style={{ padding: '5px 10px', background: '#1c1c22', color: '#f4f4f6', border: '1px solid #77778a' }}>Director Import</button>
          <button
            className="btn-sm"
            onClick={handleExportMp4}
            disabled={exporting}
            style={{ padding: '5px 12px', background: '#fff', color: '#0c0c0e', opacity: exporting ? 0.65 : 1 }}
          >
            {exporting ? 'Rendering…' : approvedFp === creativeFp ? 'Export .mp4' : 'Review & approve'}
          </button>
          <button
            className="btn-sm"
            onClick={() => setHistoryOpen(true)}
            style={{ padding: '5px 10px', background: '#1c1c22', color: '#f4f4f6', border: '1px solid #2e2e38' }}
            title="Render history"
          >
            {`History${renderRecords.some(canRetry) ? ` · ${renderRecords.filter(canRetry).length} to retry` : ''}`}
          </button>
          <button
            className="btn-sm"
            onClick={() => setProjectsOpen(true)}
            style={{ padding: '5px 10px', background: '#1c1c22', color: '#f4f4f6', border: '1px solid #2e2e38' }}
            title="Saved projects"
          >
            {projectName ? `${projectName.slice(0, 18)}${projectDirty ? ' •' : ''}` : 'Projects'}
          </button>
          <button className="btn-sm" onClick={handleClearAll} style={{ padding: '5px 10px', background: '#1c1c22', color: '#f4f4f6', border: '1px solid #2e2e38' }}>
            Clear All
          </button>
          <span className="step-badge">{allTemplates.length} Style Templates · {template.name}</span>
        </div>
      </header>
      {directorImportOpen && <InstagramDirectorPanel onClose={() => setDirectorImportOpen(false)} onApply={handleApplyDirectorAsset} />}
      {historyOpen && (
        <RenderHistoryPanel
          records={renderRecords}
          status={historyStatus}
          busy={exporting || batchBusy}
          onRetry={retryRender}
          onDownload={downloadRecord}
          onDelete={removeRender}
          onRefresh={checkServerStatus}
          onClose={() => setHistoryOpen(false)}
        />
      )}
      {projectsOpen && (
        <ProjectsPanel
          records={projectRecords}
          currentId={projectId}
          currentName={projectName}
          dirty={projectDirty}
          status={projectStatus}
          busy={projectBusy}
          onSave={handleSaveProject}
          onOpen={handleOpenProject}
          onDelete={handleDeleteProject}
          onClose={() => setProjectsOpen(false)}
        />
      )}

      {mode === 'carousel' ? (
        <div className="workspace capture-workspace">
          <aside className="sidebar">
            <div>
              <div className="label">Source</div>
              <div className="cat-pills">
                <button
                  className={`cat-pill ${carouselSource === 'panorama' ? 'active' : ''}`}
                  onClick={() => {
                    setCarouselSource('panorama');
                    setCarouselIdx(0);
                  }}
                >
                  Continuous panorama
                </button>
                <button
                  className={`cat-pill ${carouselSource === 'images' ? 'active' : ''}`}
                  onClick={() => {
                    setCarouselSource('images');
                    setCarouselIdx(0);
                  }}
                >
                  Separate posts
                </button>
              </div>
            </div>

            {carouselSource === 'panorama' ? (
              <div>
                <label className="upload-btn">
                  + Upload panorama
                  <input type="file" accept="image/*" hidden onChange={(e) => handleUploadPanorama(e.target.files)} />
                </label>
                <div className="row" style={{ marginTop: 6 }}>
                  <button
                    className="btn-sm"
                    onClick={() => {
                      setPanoramaUrl('/brand/panorama.jpg');
                      setCarouselIdx(0);
                    }}
                  >
                    Use sample panorama
                  </button>
                </div>
                <div className="carousel-hint">One wide photo, split across the slides. Cropped to fill, never stretched.</div>
                <div className="label" style={{ marginTop: 10 }}>Slides ({slideCount})</div>
                <div className="cat-pills">
                  {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                    <button
                      key={n}
                      className={`cat-pill ${slideCount === n ? 'active' : ''}`}
                      onClick={() => {
                        setSlideCount(n);
                        setCarouselIdx(0);
                      }}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <label className="upload-btn">
                  + Upload images
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    onChange={(e) => handleUploadCarouselImages(e.target.files)}
                  />
                </label>
                <label className="upload-btn" style={{ marginTop: 6 }}>
                  + Upload folder
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    ref={(el) => {
                      if (el) el.setAttribute('webkitdirectory', '');
                    }}
                    onChange={(e) => handleUploadCarouselImages(e.target.files)}
                  />
                </label>
                <div className="carousel-hint">
                  {carouselFiles.length} image(s) loaded. Each image becomes one separate post, in filename order (max 10).
                </div>
              </div>
            )}

            <div className="divider" />

            <div>
              <div className="label">Instagram size</div>
              <div className="cat-pills">
                {IG_FORMATS.map((f) => (
                  <button
                    key={f.id}
                    className={`cat-pill ${carouselFormatId === f.id ? 'active' : ''}`}
                    onClick={() => setCarouselFormatId(f.id)}
                  >
                    {f.id}
                  </button>
                ))}
              </div>
              <div className="carousel-hint">{carouselFormat.label}</div>
            </div>

            <div className="divider" />

            <div>
              <div className="label">Template ({CAROUSEL_TEMPLATES.length})</div>
              <div className="carousel-template-list">
                {CAROUSEL_TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    className={`ctpl ${carouselTemplateId === t.id ? 'active' : ''}`}
                    onClick={() => setCarouselTemplateId(t.id)}
                  >
                    <span className="ctpl-name">{t.name}</span>
                    <span className="ctpl-family">{t.family}</span>
                  </button>
                ))}
              </div>
              <div className="carousel-hint">{carouselTemplate.description}</div>
            </div>

            <div className="divider" />

            <div>
              <div className="label">Slide text</div>
              {carouselCount === 0 && <div className="carousel-hint">Add a panorama or images first.</div>}
              {Array.from({ length: carouselCount }).map((_, i) => (
                <div className="slide-text" key={i}>
                  <div className="slide-text-label">Slide {i + 1}</div>
                  <input
                    className="input"
                    placeholder={i === 0 ? 'Title (defaults to headline)' : 'Title'}
                    value={slideCopy(i).title}
                    onChange={(e) => setSlideText(i, 'title', e.target.value)}
                  />
                  <input
                    className="input"
                    placeholder="Body (optional)"
                    value={slideCopy(i).body}
                    onChange={(e) => setSlideText(i, 'body', e.target.value)}
                  />
                </div>
              ))}
            </div>

            <div className="divider" />

            <div>
              <div className="label">Approval</div>
              <div className={`review-approval ${carouselApprovedFp === carouselFp ? 'approved' : ''}`}>
                {carouselApprovedFp === carouselFp
                  ? 'Approved. Export is unlocked for this exact carousel.'
                  : 'Not approved. Approve the carousel before exporting.'}
              </div>
              <div className="field-stack" style={{ marginTop: 6 }}>
                {carouselApprovedFp === carouselFp ? (
                  <button className="btn-sm" onClick={() => setCarouselApprovedFp(null)} style={{ fontSize: 11 }}>Revoke approval</button>
                ) : (
                  <button className="btn-sm" onClick={() => setCarouselApprovedFp(carouselFp)} disabled={carouselCount === 0} style={{ fontSize: 11 }}>
                    Approve carousel
                  </button>
                )}
              </div>
              <div className="label" style={{ marginTop: 10 }}>Export</div>
              <button
                className="btn-sm"
                style={{ width: '100%', padding: '8px 10px', background: '#fff', color: '#0c0c0e' }}
                onClick={handleExportCarouselZip}
                disabled={carouselBusy || carouselCount === 0 || carouselApprovedFp !== carouselFp}
              >
                {carouselBusy ? 'Working…' : `Download ${carouselCount} slide(s) (.zip)`}
              </button>
              <button
                className="btn-sm"
                style={{ width: '100%', marginTop: 6, padding: '8px 10px', background: '#1c1c22', color: '#f4f4f6', border: '1px solid #2e2e38' }}
                onClick={handleExportSwipePreview}
                disabled={carouselBusy || carouselCount === 0 || carouselApprovedFp !== carouselFp}
              >
                Download swipe preview (.webm)
              </button>
              {carouselStatus && <div className="carousel-hint">{carouselStatus}</div>}
            </div>
          </aside>

          <main className="main-area">
            <div className="stage">
              {carouselCount === 0 ? (
                <div className="canvas carousel-empty" style={carouselFrameStyle}>
                  <div>Upload a panorama or images to start.</div>
                </div>
              ) : (
                <div className="canvas" style={carouselFrameStyle}>
                  <canvas ref={carouselPreviewRef} className="carousel-canvas" />
                  <div className="ig-carousel-top">
                    <span className="ig-avatar" />
                    <span className="ig-username">{brandName || 'yourbrand'}</span>
                  </div>
                  <div className="ig-carousel-counter">
                    {carouselIdx + 1}/{carouselCount}
                  </div>
                  <div className="carousel-dots-dark">
                    {Array.from({ length: carouselCount }).map((_, i) => (
                      <span key={i} className={i === carouselIdx ? 'dot active' : 'dot'} />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="controls">
              <button className="play-btn" onClick={() => setPlaying((p) => !p)} disabled={carouselCount === 0}>
                {playing ? '⏸' : '▶'}
              </button>
              <input
                type="range"
                className="scrubber"
                min={0}
                max={Math.max(0, carouselCount - 1)}
                step={1}
                value={Math.min(carouselIdx, Math.max(0, carouselCount - 1))}
                onChange={(e) => setCarouselIdx(Number(e.target.value))}
              />
              <span className="timecode">
                Slide {carouselCount ? carouselIdx + 1 : 0} / {carouselCount}
              </span>
            </div>

            <div className="carousel-strip">
              {Array.from({ length: carouselCount }).map((_, i) => (
                <canvas
                  key={i}
                  ref={(el) => {
                    thumbRefs.current[i] = el;
                  }}
                  className={i === carouselIdx ? 'slice active' : 'slice'}
                  onClick={() => setCarouselIdx(i)}
                />
              ))}
            </div>
          </main>
        </div>
      ) : mode === 'capture' ? (
        <div className="workspace capture-workspace">
          <aside className="sidebar">
            <div>
              <div className="label">Target URL</div>
              <div className="row">
                <input
                  className="input"
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://your-site.com"
                />
                <button className="btn-sm" onClick={handleLoad} disabled={scraping}>
                  {scraping ? '…' : 'Load'}
                </button>
              </div>
              {scrapeStatus && <div style={{ fontSize: 10, color: '#8a8a98', marginTop: 6 }}>{scrapeStatus}</div>}
            </div>

            <div className="divider" />

            <div>
              <div className="label">Capture Type</div>
              <div className="preset-grid">
                <button className={`preset-btn ${capKind === 'image' ? 'active' : ''}`} onClick={() => setCapKind('image')}>
                  <span className="preset-ratio">Image Snip</span>
                  <span className="preset-meta">Full-page PNG</span>
                </button>
                <button className={`preset-btn ${capKind === 'video' ? 'active' : ''}`} onClick={() => setCapKind('video')}>
                  <span className="preset-ratio">Video Scroll</span>
                  <span className="preset-meta">Top → bottom MP4</span>
                </button>
              </div>
            </div>

            <div className="divider" />

            <div>
              <div className="label">Separate Viewport Preset</div>
              <div className="cat-pills">
                {([
                  ['desktop', 'Desktop 1920×1080'],
                  ['laptop', 'Laptop 1440×900'],
                  ['mobile', 'Mobile 390×844'],
                  ['ig-reels', 'IG Reels 9:16'],
                  ['ig-feed', 'IG Feed 4:5'],
                  ['ig-square', 'IG Square 1:1'],
                  ['ig-cover', 'IG Cover 3:4'],
                ] as const).map(([id, lbl]) => (
                  <button
                    key={id}
                    className={`cat-pill ${capPreset === id ? 'active' : ''}`}
                    onClick={() => setCapPreset(id)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {capKind === 'video' && (
              <>
                <div className="divider" />
                <div>
                  <div className="label">Frame Rate</div>
                  <div className="cat-pills">
                    {([24, 30, 60] as const).map((fps) => (
                      <button
                        key={fps}
                        className={`cat-pill ${capFps === fps ? 'active' : ''}`}
                        onClick={() => setCapFps(fps)}
                      >
                        {fps} fps
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="label">Scroll Duration: {capDuration}s</div>
                  <input
                    type="range"
                    min={3}
                    max={30}
                    step={1}
                    value={capDuration}
                    onChange={(e) => setCapDuration(Number(e.target.value))}
                    className="scrubber"
                    style={{ width: '100%' }}
                  />
                </div>
              </>
            )}

            <div className="divider" />

            <div style={{ fontSize: 11, color: '#8a8a98', lineHeight: 1.5 }}>
              <strong style={{ color: '#f4f4f6' }}>Separate Output Spec:</strong><br />
              Type: {capKind === 'image' ? 'Full-Page PNG Snip' : `Scroll Video MP4 (${capFps} fps)`}<br />
              Viewport:{' '}
              {capPreset === 'desktop'
                ? '1920×1080 (16:9)'
                : capPreset === 'laptop'
                ? '1440×900 (16:10)'
                : capPreset === 'mobile'
                ? '390×844 (Mobile)'
                : capPreset === 'ig-reels'
                ? '1080×1920 (IG Reels 9:16)'
                : capPreset === 'ig-feed'
                ? '1080×1350 (IG Feed 4:5)'
                : capPreset === 'ig-square'
                ? '1080×1080 (IG Square 1:1)'
                : '1080×1440 (IG Cover 3:4)'}
              <br />
              {capKind === 'video' && `Frames: ${capDuration * capFps} (${capDuration}s top → bottom)`}
            </div>
          </aside>

          <main className="main-area">
            <div className="stage">
              <div
                className="canvas"
                style={{
                  aspectRatio:
                    capPreset === 'mobile'
                      ? '390 / 844'
                      : capPreset === 'laptop'
                      ? '1440 / 900'
                      : capPreset === 'ig-reels'
                      ? '9 / 16'
                      : capPreset === 'ig-feed'
                      ? '4 / 5'
                      : capPreset === 'ig-square'
                      ? '1 / 1'
                      : capPreset === 'ig-cover'
                      ? '3 / 4'
                      : '16 / 9',
                  height: ['mobile', 'ig-reels', 'ig-feed', 'ig-cover'].includes(capPreset) ? 'min(74vh, 640px)' : 'auto',
                  width: ['mobile', 'ig-reels', 'ig-feed', 'ig-cover'].includes(capPreset) ? 'auto' : 'min(820px, 92%)',
                  background: '#09090b',
                }}
              >
                {images.length > 0 ? (
                  <img
                    src={imgAt(0)}
                    alt="Capture preview"
                    className="canvas-bg"
                    style={{
                      transform: capKind === 'video' ? `translateY(${(-progress * 18).toFixed(1)}%) scale(1.18)` : 'none',
                      opacity: 0.9,
                    }}
                  />
                ) : (
                  <div className="center-content">
                    <div className="canvas-sub">Paste a URL and click Load to preview capture</div>
                  </div>
                )}
                <div
                  style={{
                    position: 'absolute',
                    top: 12,
                    left: 12,
                    zIndex: 10,
                    background: 'rgba(0,0,0,0.75)',
                    border: '1px solid rgba(255,255,255,0.18)',
                    borderRadius: 6,
                    padding: '4px 9px',
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                  }}
                >
                  {capKind === 'image' ? 'FULL-PAGE SNIP' : `TOP → BOTTOM · ${capFps} FPS`}
                </div>
              </div>
            </div>
            <div className="controls">
              <button className="play-btn" onClick={() => setPlaying((p) => !p)}>
                {playing ? '⏸' : '▶'}
              </button>
              <input
                type="range"
                className="scrubber"
                min={0}
                max={1000}
                value={Math.round(progress * 1000)}
                onChange={(e) => setProgress(Number(e.target.value) / 1000)}
              />
              <span className="timecode">
                {capKind === 'image' ? 'STATIC' : `${(progress * capDuration).toFixed(1)}s / ${capDuration}.0s`}
              </span>
            </div>
          </main>
        </div>
      ) : mode === 'cover' ? (
        <CoverStage
          source={coverSource}
          lastRender={lastRender}
          cover={cover}
          onSource={handleSetCoverSource}
          onCover={handleSetCover}
          approved={approvedFp === creativeFp}
        />
      ) : mode === 'review' ? (
        <ReviewStage
          scene={sceneProps}
          preset={preset}
          presets={PRESETS}
          onPreset={(id) => setPreset(PRESETS.find((x) => x.id === id) ?? preset)}
          progress={progress}
          setProgress={setProgress}
          playing={playing}
          setPlaying={setPlaying}
          sourceUrl={url}
          status={scrapeStatus}
          setCopy={setCopyField}
          setToggle={setToggleField}
          images={images}
          scrapedImages={scrapedImages}
          onImages={setImages}
          onAddImages={handleAddImages}
          onUploadLogo={handleUploadLogo}
          onRemoveLogo={() => setLogoUrl('')}
          fingerprint={creativeFp}
          approvedFp={approvedFp}
          onApprove={(fp) => setApprovals((prev) => ({ ...prev, [preset.id]: fp }))}
          onRevoke={() => setApprovals((prev) => { const n = { ...prev }; delete n[preset.id]; return n; })}
          onRender={handleExportMp4}
          exporting={exporting}
        />
      ) : (
      <div className="workspace">
        {/* Left Sidebar: Templates + Size Presets */}
        <aside className="sidebar">
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <div className="label" style={{ marginBottom: 0 }}>
                Style Templates ({visibleTemplates.length})
              </div>
              <button
                className="btn-sm"
                onClick={() => packInputRef.current?.click()}
                style={{ fontSize: 10, padding: '3px 8px', background: '#1c1c22', color: '#f4f4f6', border: '1px solid #2e2e38' }}
                title="Install a pack exported from Kirkyboy Template Maker"
              >
                Install Pack
              </button>
              <input
                ref={packInputRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => {
                  handleInstallPack(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>
            <div className="cat-pills">
              {(['All', ...TEMPLATE_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  className={`cat-pill ${categoryFilter === cat ? 'active' : ''}`}
                  onClick={() => setCategoryFilter(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="template-list">
              {visibleTemplates.map((t) => (
                <button
                  key={t.id}
                  className={`template-card ${template.id === t.id ? 'active' : ''}`}
                  onClick={() => setTemplate(t)}
                >
                  <div className={`template-thumb thumb-${t.layout}`} />
                  <div className="template-info">
                    <div className="template-top">
                      <span className="template-name">{t.name}</span>
                      <span className="template-cat">{t.category}</span>
                    </div>
                    <div className="template-desc">{t.description}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="divider" />

          <div>
            <div className="label">Size Presets (6 Outputs)</div>
            <div className="preset-grid">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  className={`preset-btn ${preset.id === p.id ? 'active' : ''}`}
                  onClick={() => setPreset(p)}
                >
                  <span className="preset-ratio">{p.id}</span>
                  <span className="preset-meta">{p.label}</span>
                  <span className="preset-meta">{p.width}×{p.height}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="fmt-panel">
            <div className="label">Framing · {preset.id}</div>
            <div className="fmt-row">
              <span>Zoom</span>
              <input type="range" min={1} max={1.6} step={0.01} value={frameOf(preset.id).zoom}
                onChange={(e) => setFrame(preset.id, { zoom: Number(e.target.value) })} />
              <span>{frameOf(preset.id).zoom.toFixed(2)}×</span>
            </div>
            <div className="fmt-row">
              <span>Pan X</span>
              <input type="range" min={-20} max={20} step={0.5} value={frameOf(preset.id).x}
                onChange={(e) => setFrame(preset.id, { x: Number(e.target.value) })} />
              <span>{frameOf(preset.id).x}%</span>
            </div>
            <div className="fmt-row">
              <span>Pan Y</span>
              <input type="range" min={-20} max={20} step={0.5} value={frameOf(preset.id).y}
                onChange={(e) => setFrame(preset.id, { y: Number(e.target.value) })} />
              <span>{frameOf(preset.id).y}%</span>
            </div>
            <button className="btn-sm" onClick={() => setFraming((prev) => ({ ...prev, [preset.id]: DEFAULT_FRAMING }))}>Reset framing</button>
            <div className="review-note">Framing applies to this format only. Changing it needs a new approval for this format.</div>
          </div>

          <div className="fmt-panel">
            <div className="label">Batch export · one format at a time</div>
            <div className="preset-grid">
              {PRESETS.filter((p) => BATCH_FORMATS.includes(p.id)).map((p) => {
                const on = batchIds.includes(p.id);
                const ok = approvals[p.id] === fpFor(p.id);
                return (
                  <button
                    key={p.id}
                    className={`preset-btn ${on ? 'active' : ''}`}
                    disabled={batchBusy}
                    onClick={() => setBatchIds((prev) => (on ? prev.filter((x) => x !== p.id) : [...prev, p.id]))}
                  >
                    <span className="preset-ratio">{p.id}</span>
                    <span className="preset-meta">{on ? 'Selected' : 'Not selected'} · {ok ? 'Approved' : 'Needs approval'}</span>
                  </button>
                );
              })}
            </div>
            <button className="btn-sm" onClick={handleBatchExport} disabled={!batchReady || batchBusy}>
              {batchBusy ? 'Rendering…' : `Render ${batchIds.length} format${batchIds.length === 1 ? '' : 's'}`}
            </button>
            {batchIds.length === 0 && <div className="review-note">Select at least one format.</div>}
            {batchIds.length > 0 && !batchReady && !batchBusy && (
              <div className="review-note">Approve each selected format in Review first. Approval is per format and per exact creative.</div>
            )}
            {Object.keys(batch).length > 0 && (
              <ul className="fmt-status">
                {PRESETS.filter((p) => batch[p.id]).map((p) => (
                  <li key={p.id}>
                    <strong>{p.id}</strong> · {batch[p.id].state} · {batch[p.id].msg}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        {/* Center Stage */}
        <main className="main-area">
          <div className="stage">
            <div className="canvas scene-canvas" style={canvasStyle}>
              {directorAsset && <div style={{ position:'absolute', zIndex:9, top:8, left:8, display:'flex', gap:8, alignItems:'center', background:'rgba(0,0,0,.72)', color:'#fff', padding:'6px 9px', borderRadius:6, fontSize:11 }}>
                <strong>DIRECTOR TIMELINE · {directorAsset.frames.length} SHOTS</strong>
                <button className="btn-sm" onClick={() => { setDirectorAsset(null); setApprovals({}); setProgress(0); }} style={{ padding:'3px 7px' }}>Use Studio renderer</button>
              </div>}
              {/* Shared scene — identical component to the MP4 export, or the Director shot timeline */}
              {directorAsset ? (
                <DirectorTimelineScene asset={directorAsset} brandName={brandName} progress={progress} durationSec={duration} width={preset.width} height={preset.height} />
              ) : (
              <PreviewScene
                width={preset.width}
                height={preset.height}
                progress={progress}
                durationSec={duration}
                template={template}
                copy={{ brandName, headline, shout, ctaText, site: activeSite }}
                toggles={{
                  text: showText,
                  brandName: showBrandName,
                  shout: showShout,
                  headline: showHeadline,
                  cta: showCta,
                  logo: showLogo,
                }}
                framing={framing[preset.id] ?? DEFAULT_FRAMING}
                typography={{ fontFamily, fontWeight, fontScale, textAnim, preset: typoPreset }}
                images={images}
                logoUrl={logoUrl}
                panoramaUrl={panoramaUrl}
                slideCount={Math.max(1, carouselCount)}
                fx={activeFx}
                fps={studioFps}
              />
              )}
              {/* Safe zones */}
              {showSafe && (
                <div className="overlay">
                  {preset.id === '9:16' ? (
                    <>
                      <div className="sz-zone" style={{ top: 0, left: 0, right: 0, height: `${preset.safeTop}%` }}>
                        Top UI 14%
                      </div>
                      <div className="sz-zone" style={{ bottom: 0, left: 0, right: 0, height: `${preset.safeBottom}%` }}>
                        Caption / CTA 35%
                      </div>
                      <div
                        className="sz-zone"
                        style={{ top: `${preset.safeTop}%`, bottom: `${preset.safeBottom}%`, right: 0, width: `${preset.safeRight}%` }}
                      >
                        UI
                      </div>
                    </>
                  ) : (
                    <div
                      className="sz-margin"
                      style={{ inset: `${preset.safeTop}% ${preset.safeRight}% ${preset.safeBottom}%` }}
                    />
                  )}
                </div>
              )}

              {showCrop && preset.has34Crop && (
                <div className="crop-box" style={cropStyle}>
                  <span className="crop-tag">3:4 Grid Crop</span>
                </div>
              )}

              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  bottom: 0,
                  height: 3,
                  width: `${(progress * 100).toFixed(2)}%`,
                  background: '#ffffff',
                  boxShadow: '0 0 10px rgba(255,255,255,0.75)',
                  zIndex: 8,
                  pointerEvents: 'none',
                }}
              />
            </div>
          </div>

          {directorAsset && (
            <DirectorTimelineStrip
              asset={directorAsset}
              durationSec={duration}
              progress={progress}
              onSeek={(next) => { setPlaying(false); setProgress(next); }}
            />
          )}
          <div className="controls">
            <button className="play-btn" onClick={() => setPlaying((p) => !p)}>
              {playing ? '⏸' : '▶'}
            </button>
            <input
              type="range"
              className="scrubber"
              min={0}
              max={1000}
              value={Math.round(progress * 1000)}
              onChange={(e) => setProgress(Number(e.target.value) / 1000)}
            />
            <span className="timecode">
              {(progress * duration).toFixed(1)}s / {duration}.0s
            </span>
          </div>
        </main>

        {/* Right Sidebar: Copy, Duration, Upload, Overlays */}
        <aside className="sidebar right">
          <div>
            <div className="label">Project URL</div>
            <div className="row">
              <input
                className="input"
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://your-site.com"
              />
              <button className="btn-sm" onClick={handleLoad} disabled={scraping}>
                {scraping ? '…' : 'Scrape'}
              </button>
            </div>
            {scrapeStatus && (
              <div style={{ fontSize: 10, color: '#8a8a98', marginTop: 6 }}>{scrapeStatus}</div>
            )}
          </div>

          <div className="divider" />

          <div>
            <div className="label">Copy (Toggle each)</div>
            <div className="field-stack">
              <div className="row" style={{ alignItems: 'center' }}>
                <input type="checkbox" checked={showBrandName} onChange={(e) => setShowBrandName(e.target.checked)} title="Show Brand Name" />
                <input className="input" value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="Brand name" style={{ opacity: showBrandName ? 1 : 0.45 }} />
              </div>
              <div className="row" style={{ alignItems: 'center' }}>
                <input type="checkbox" checked={showShout} onChange={(e) => setShowShout(e.target.checked)} title="Show Hook Text" />
                <input className="input" value={shout} onChange={(e) => setShout(e.target.value)} placeholder="Hook text" style={{ opacity: showShout ? 1 : 0.45 }} />
              </div>
              <div className="row" style={{ alignItems: 'center' }}>
                <input type="checkbox" checked={showHeadline} onChange={(e) => setShowHeadline(e.target.checked)} title="Show Headline" />
                <input className="input" value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="Headline" style={{ opacity: showHeadline ? 1 : 0.45 }} />
              </div>
              <div className="row" style={{ alignItems: 'center' }}>
                <input type="checkbox" checked={showCta} onChange={(e) => setShowCta(e.target.checked)} title="Show CTA / Domain / Ticker" />
                <input className="input" value={ctaText} onChange={(e) => setCtaText(e.target.value)} placeholder="CTA text" style={{ opacity: showCta ? 1 : 0.45 }} />
              </div>
              <label className="toggle" style={{ padding: '6px 9px' }}>
                <span>Show Center Logo</span>
                <input type="checkbox" checked={showLogo} onChange={(e) => setShowLogo(e.target.checked)} />
              </label>
            </div>
          </div>

          <div className="divider" />

          <div>
            <div className="label">Typography</div>
            <div className="field-stack">
              <select className="input" value={fontFamily} onChange={(e) => setFontFamily(e.target.value)}>
                <option value='-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif'>Modern Sans (Inter)</option>
                <option value='Georgia, "Times New Roman", serif'>Editorial Serif (Georgia)</option>
                <option value='ui-monospace, SFMono-Regular, Menlo, monospace'>Tech Mono (Courier)</option>
                <option value='Impact, "Arial Black", sans-serif'>Heavy Display (Impact)</option>
              </select>
              <div className="cat-pills" style={{ marginBottom: 0 }}>
                {([400, 600, 800] as const).map((w) => (
                  <button
                    key={w}
                    className={`cat-pill ${fontWeight === w ? 'active' : ''}`}
                    onClick={() => setFontWeight(w)}
                  >
                    {w === 400 ? 'Regular' : w === 600 ? 'Semibold' : 'Black'}
                  </button>
                ))}
              </div>
              <div>
                <div className="label" style={{ marginBottom: 4 }}>Animation</div>
                <div className="cat-pills" style={{ marginBottom: 0 }}>
                  {([
                    ['none', 'None'],
                    ['fade-rise', 'Fade Rise'],
                    ['punch', 'Punch'],
                    ['tracking', 'Tracking'],
                    ['glitch', 'Glitch RGB'],
                    ['float', 'Float'],
                  ] as const).map(([id, lbl]) => (
                    <button
                      key={id}
                      className={`cat-pill ${textAnim === id ? 'active' : ''}`}
                      onClick={() => {
                        setTextAnim(id);
                        setTypoPresetId('');
                      }}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                {allTypography.length > 0 && (
                  <select
                    className="input"
                    style={{ marginTop: 6 }}
                    value=""
                    onChange={(e) => {
                      const selected = allTypography.find((t) => t.id === e.target.value);
                      if (!selected) return;
                      setFontFamily(selected.fontFamily);
                      setFontWeight(selected.fontWeight);
                      setFontScale(selected.scale);
                      setTextAnim(selected.animation);
                      setTypoPresetId(selected.id);
                    }}
                  >
                    <option value="" disabled>
                      Typography presets ({allTypography.length})…
                    </option>
                    {allTypography.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} — {t.family}
                        {importedTypography.some((i) => i.id === t.id) ? ' (imported)' : ''}
                        {ANIM_STATUS[t.animation]?.status === 'UNSUPPORTED'
                          ? ' · motion not drawn'
                          : ANIM_STATUS[t.animation]?.status === 'PARTIAL'
                            ? ' · partial motion'
                            : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <div className="label" style={{ marginBottom: 4 }}>Scale: {fontScale.toFixed(2)}×</div>
                <input
                  type="range"
                  min={0.75}
                  max={1.4}
                  step={0.05}
                  value={fontScale}
                  onChange={(e) => setFontScale(Number(e.target.value))}
                  className="scrubber"
                  style={{ width: '100%' }}
                />
              </div>
            </div>
          </div>

          <div className="divider" />

          <div>
            <div className="label">Cinematic FX · {activeFx.length} on</div>
            {installedFx.length === 0 ? (
              <div className="fx-empty">
                No FX installed. Export a pack with cinematic FX from Kirkyboy Template Maker, then click Install Pack.
              </div>
            ) : (
              <div className="fx-list">
                {installedFx.map((fx) => {
                  const sup = fxSupport(fx.id);
                  const on = activeFxIds.includes(fx.id);
                  return (
                    <label key={fx.id} className={`fx-row ${sup}`} title={fx.description ?? fx.name}>
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={sup !== 'export'}
                        onChange={() => toggleFx(fx.id)}
                      />
                      <span className="fx-name">{fx.name}</span>
                      <span className={`fx-badge ${sup}`}>
                        {sup === 'export' ? 'Exports' : sup === 'preview-only' ? 'Editor only' : 'Not rendered'}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="divider" />

          <div>
            <div className="label">Duration: {duration}s · {duration * studioFps} frames</div>
            <input
              type="range"
              min={5}
              max={30}
              step={1}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="scrubber"
              style={{ width: '100%' }}
            />
            <div style={{ marginTop: 8 }}>
              <div className="label" style={{ marginBottom: 4 }}>Speed</div>
              <div className="cat-pills" style={{ marginBottom: 6 }}>
                {[0.5, 1, 1.5, 2].map((spd) => (
                  <button
                    key={spd}
                    className={`cat-pill ${playbackSpeed === spd ? 'active' : ''}`}
                    onClick={() => setPlaybackSpeed(spd)}
                  >
                    {spd}×
                  </button>
                ))}
              </div>
              <div className="label" style={{ marginBottom: 4 }}>Frame Rate</div>
              <div className="cat-pills" style={{ marginBottom: 0 }}>
                {([24, 30, 60] as const).map((fps) => (
                  <button
                    key={fps}
                    className={`cat-pill ${studioFps === fps ? 'active' : ''}`}
                    onClick={() => setStudioFps(fps)}
                  >
                    {fps} fps
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="divider" />

          <div>
            <div className="label">Custom Assets (Offline)</div>
            <div className="field-stack">
              <label className="upload-btn">
                + Upload Logo
                <input type="file" accept="image/*" hidden onChange={(e) => handleUploadLogo(e.target.files)} />
              </label>
              <label className="upload-btn">
                + Upload Photos ({images.length})
                <input type="file" accept="image/*" multiple hidden onChange={(e) => handleUploadImages(e.target.files)} />
              </label>
              <label className="upload-btn">
                {audioName ? `♪ ${audioName.slice(0, 22)}` : '+ Upload Audio (.mp3 / .wav)'}
                <input type="file" accept="audio/*" hidden onChange={(e) => handleUploadAudio(e.target.files)} />
              </label>
              {audioUrl && (
                <audio
                  src={audioUrl}
                  controls
                  loop
                  style={{ width: '100%', height: 28, marginTop: 2 }}
                />
              )}
            </div>
          </div>

          <div className="divider" />

          <div className="toggles">
            <label className="toggle">
              <span>Show Copy / Text</span>
              <input type="checkbox" checked={showText} onChange={(e) => setShowText(e.target.checked)} />
            </label>
            <label className="toggle">
              <span>Safe-Zone Overlay</span>
              <input type="checkbox" checked={showSafe} onChange={(e) => setShowSafe(e.target.checked)} />
            </label>
            <label className="toggle">
              <span>3:4 Profile Grid Crop</span>
              <input type="checkbox" checked={showCrop} onChange={(e) => setShowCrop(e.target.checked)} />
            </label>
          </div>
        </aside>
      </div>
      )}
    </div>
  );
}
