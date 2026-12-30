import { createContext, useContext, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { StyleTemplate } from '../lib/templates';
import { animFor } from './anim';
import { letterboxBarPx, resolveFx, type FxInstance } from './fx';

/**
 * KirkyScene — the ONE rendering component for Kirkyboy video.
 *
 * Used by:
 *  - the studio preview (src/App.tsx, via PreviewScene — scaled to fit)
 *  - the Remotion MP4 export (remotion/ExportScene.tsx — rendered at native size)
 *
 * Rules:
 *  - Designed at output resolution. All sizes are multiples of `u`, so the same
 *    layout is produced at any preset size.
 *  - Driven only by `progress` (0..1) and `durationSec`. No CSS keyframes, no timers.
 *  - Inline styles only. No dependency on App.css, so the export bundle is self-contained.
 */

export interface SceneCopy {
  brandName: string;
  headline: string;
  shout: string;
  ctaText: string;
  /** shown under the headline / on the end card */
  site: string;
}

export interface SceneToggles {
  text: boolean;
  brandName: boolean;
  shout: boolean;
  headline: boolean;
  cta: boolean;
  logo: boolean;
}

/** Fields of a typography preset that the render applies (PACK_SPEC §4). */
export interface TypographyPresetFields {
  lineHeight: number;
  letterSpacing: string;
  uppercase: boolean;
  durationMs: number;
  easing: string;
}

export interface SceneTypography {
  fontFamily: string;
  fontWeight: number;
  fontScale: number;
  textAnim: string;
  /** Set when a typography preset is chosen. Absent = the original look, unchanged. */
  preset?: TypographyPresetFields;
}

/** Per-format framing (Phase 5): zoom 1..1.6 and pan x/y in % of the frame. The default changes nothing. */
export interface Framing {
  zoom: number;
  x: number;
  y: number;
}
export const DEFAULT_FRAMING: Framing = { zoom: 1, x: 0, y: 0 };
const FramingCtx = createContext<Framing>(DEFAULT_FRAMING);

export interface SceneProps {
  width: number;
  height: number;
  /** 0..1 across the whole clip */
  progress: number;
  durationSec: number;
  template: StyleTemplate;
  copy: SceneCopy;
  toggles: SceneToggles;
  typography: SceneTypography;
  images: string[];
  logoUrl: string;
  panoramaUrl: string;
  slideCount: number;
  fx: FxInstance[];
  /** output frame rate — grain seeds from frame index, so preview and export must agree */
  fps?: number;
  /** framing of the photos for this format (Phase 5). Optional: missing means no change. */
  framing?: Framing;
}

function showTickerFor(layout: string, toggles: SceneToggles): number {
  return toggles.text && toggles.cta && (layout === 'magazine-cover' || layout === 'reel-story-cta') ? 56 : 24;
}

/**
 * Style-template layouts that Kirkyboy does not draw, mapped to the nearest layout it does draw (Phase 6 decision:
 * "map to nearest"). Every entry is listed in TEMPLATE_MATRIX.md as PARTIALLY SUPPORTED with its target.
 */
export const LAYOUT_ALIAS: Record<string, string> = {
  'before-after': 'split-screen',
  checker: 'grid-flash',
  crt: 'film-grain',
  diagonal: 'split-screen',
  'floating-card': 'magazine-cover',
  'gallery-frame': 'minimal-dark',
  'grid-2x2': 'triptych',
  'grid-3x3': 'grid-flash',
  halftone: 'film-grain',
  index: 'minimal-light',
  jitter: 'flash-cut',
  laptop: 'split-screen',
  letterbox: 'minimal-dark',
  matrix: 'grid-flash',
  mosh: 'flash-cut',
  'offset-duotone': 'split-screen',
  parallax: 'editorial-kenburns',
  phone: 'reel-story-cta',
  polaroid: 'magazine-cover',
  progress: 'editorial-kenburns',
  'rgb-split': 'flash-cut',
  'safe-zone': 'minimal-dark',
  scroll: 'editorial-kenburns',
  sepia: 'film-grain',
  'split-h': 'split-screen',
  sprocket: 'film-grain',
  sticker: 'magazine-cover',
  story: 'reel-story-cta',
  super8: 'film-grain',
  thirds: 'triptych',
  vignette: 'minimal-dark',
  'whip-pan': 'flash-cut',
  'wipe-h': 'split-screen',
  'wipe-v': 'split-screen',
};

/** Layouts this scene knows how to draw. Anything else falls back to editorial-kenburns. */
export const KNOWN_LAYOUTS = [
  'pinned-logo',
  'flash-cut',
  'editorial-kenburns',
  'magazine-cover',
  'kinetic-punch',
  'split-screen',
  'minimal-dark',
  'minimal-light',
  'grid-flash',
  'triptych',
  'reel-story-cta',
  'film-grain',
  'carousel-panorama',
  'carousel-continuity',
  'carousel-seam-cut',
  'carousel-slow-pan',
  'carousel-edge-match',
] as const;

export function resolveLayout(layout: string): string {
  if ((KNOWN_LAYOUTS as readonly string[]).includes(layout)) return layout;
  return LAYOUT_ALIAS[layout] ?? 'editorial-kenburns';
}

export function KirkyScene(props: SceneProps) {
  return (
    <FramingCtx.Provider value={props.framing ?? DEFAULT_FRAMING}>
      <KirkySceneBody {...props} />
    </FramingCtx.Provider>
  );
}

function KirkySceneBody(props: SceneProps) {
  const { width: W, height: H, progress, durationSec, template, copy, toggles, typography, images, logoUrl, panoramaUrl, slideCount, fx } = props;
  const fps = props.fps ?? 60;

  // Unit: reference px (designed for a 1080-wide frame) → output px.
  const S = Math.min(W, H) / 1080;
  const u = (v: number) => v * 2.9 * S;

  const t = progress * durationSec;
  const layout = resolveLayout(template.layout);

  // ── Cut timing (identical to the studio preview) ──────────────────────────
  const speedFactor = template.cutSpeed === 'fast' ? 28 : template.cutSpeed === 'medium' ? 12 : 5;
  const pinned = layout === 'pinned-logo';
  const cutIndex = pinned
    ? progress < 0.28
      ? Math.floor(progress * 32)
      : Math.floor(progress * 9)
    : Math.floor(progress * speedFactor);
  const seg = pinned
    ? progress < 0.28
      ? (progress * 32) % 1
      : (progress * 9) % 1
    : (progress * speedFactor) % 1;
  const cutStartSec = pinned
    ? progress < 0.28
      ? (cutIndex / 32) * durationSec
      : (cutIndex / 9) * durationSec
    : (cutIndex / speedFactor) * durationSec;
  const tSinceCut = Math.max(0, t - cutStartSec);

  const imgAt = (offset: number) => (images.length > 0 ? images[(cutIndex + offset) % images.length] : '');
  const isEndCard = progress > 0.8;
  const isFlash = layout === 'flash-cut' && cutIndex % 2 === 1;
  const imgScale = template.cutSpeed === 'fast' ? 1.14 - seg * 0.08 : 1.02 + seg * 0.1;

  const kineticWords = [
    toggles.brandName ? copy.brandName : '',
    toggles.shout ? copy.shout : '',
    toggles.headline ? copy.headline.split(' ').slice(0, 2).join(' ') : '',
    toggles.cta ? copy.ctaText : '',
    toggles.cta ? copy.site : '',
  ].filter(Boolean);
  const activeKineticWord = kineticWords.length
    ? kineticWords[Math.min(kineticWords.length - 1, Math.floor(progress * kineticWords.length))]
    : '';

  // ── FX ────────────────────────────────────────────────────────────────────
  const fxState = resolveFx(fx, { t, progress, durationSec, frame: Math.round(t * fps), tSinceCut, S });
  const bar = letterboxBarPx(fx, W, H, t);
  const fxLetterboxColor = fxState.letterboxColor;

  const logoFilter = layout === 'minimal-light' || isFlash ? 'none' : 'invert(1)';
  const preset = typography.preset;
  const anim = animFor(typography.textAnim, t, u(1), { durationMs: preset?.durationMs, easing: preset?.easing });
  const textFx: CSSProperties = {
    transform: `scale(${typography.fontScale}) ${anim.transform}`,
    opacity: anim.opacity,
    letterSpacing: anim.letterSpacing ?? preset?.letterSpacing,
    textShadow: anim.textShadow,
  };
  // Headline line height and case: the preset's values when a preset is chosen, otherwise the original values.
  const headlineLineHeight = preset?.lineHeight ?? 1.3;
  const headlineTransform: CSSProperties = preset ? { textTransform: preset.uppercase ? 'uppercase' : 'none' } : {};
  const textGlitch: CSSProperties | undefined = layout === 'flash-cut'
    ? { textShadow: `${2 * u(1)}px 0 rgba(255,0,80,0.8), ${-2 * u(1)}px 0 rgba(0,229,255,0.8)` }
    : undefined;

  const rootStyle: CSSProperties = {
    position: 'absolute',
    left: 0,
    top: 0,
    width: W,
    height: H,
    overflow: 'hidden',
    background: isFlash ? '#ffffff' : template.bg,
    color: isFlash ? '#000000' : template.fg,
    fontFamily: typography.fontFamily,
    fontWeight: typography.fontWeight,
  };

  const layerFilter = [
    fxState.blurPx > 0.05 ? `blur(${fxState.blurPx.toFixed(2)}px)` : '',
    ...fxState.filters,
  ].filter(Boolean).join(' ') || 'none';

  // ── Backgrounds ───────────────────────────────────────────────────────────
  let background: ReactNode;
  if (layout.startsWith('carousel')) {
    // One panorama strip. Each carousel layout moves the strip differently:
    // panorama = linear swipe across the whole strip; continuity = eased swipe across the whole strip;
    // seam-cut = hard cut to each slide; slow-pan = eased pan inside each slide, stop, then the next;
    // edge-match = hard cut, with a crossfade into the next slide over the last 40% of each slide.
    const n = Math.max(1, slideCount);
    const eio = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const seg = Math.min(n - 1, Math.floor(progress * n));
    const local = Math.min(1, Math.max(0, progress * n - seg));
    let pos = seg;
    let blendTo = -1;
    let blend = 0;
    if (layout === 'carousel-panorama') pos = progress * (n - 1);
    else if (layout === 'carousel-continuity') pos = eio(progress) * (n - 1);
    else if (layout === 'carousel-slow-pan') pos = seg + eio(local);
    else if (layout === 'carousel-edge-match' && seg < n - 1) {
      blendTo = seg + 1;
      blend = eio(Math.max(0, (local - 0.6) / 0.4));
    }
    pos = Math.min(n - 1, Math.max(0, pos));
    // The strip is n slides wide; moving one slide is 100/n % of the strip's own width (GPU transform, no layout change).
    const strip = (at: number, opacity: number) => (
      <img
        src={panoramaUrl}
        alt=""
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          height: '100%',
          width: `${n * 100}%`,
          transform: `translate3d(${((-at * 100) / n).toFixed(4)}%, 0, 0)`,
          opacity,
          objectFit: 'fill',
          filter: template.imageFilter,
        }}
      />
    );
    background = (
      <>
        {strip(pos, 1)}
        {blendTo >= 0 && blend > 0 ? strip(blendTo, blend) : null}
      </>
    );
  } else if (layout === 'split-screen') {
    background = (
      <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
        <Photo src={imgAt(0)} filter={template.imageFilter} transform={`scale(${imgScale.toFixed(3)})`} />
        <Photo src={imgAt(1)} filter={template.imageFilter} transform={`scale(${(1.16 - seg * 0.1).toFixed(3)})`} />
      </div>
    );
  } else if (layout === 'grid-flash') {
    background = (
      <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: 2 }}>
        {[0, 1, 2, 3].map((o) => (
          <Photo key={o} src={imgAt(o)} filter={template.imageFilter} />
        ))}
      </div>
    );
  } else if (layout === 'triptych') {
    background = (
      <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 3 }}>
        {[0, 1, 2].map((o) => (
          <Photo
            key={o}
            src={imgAt(o)}
            filter={template.imageFilter}
            transform={`translateY(${((o % 2 === 0 ? 1 : -1) * (seg - 0.5) * 6).toFixed(2)}%) scale(1.1)`}
          />
        ))}
      </div>
    );
  } else {
    background = (
      <Photo
        src={imgAt(0)}
        filter={template.imageFilter}
        transform={`scale(${imgScale.toFixed(3)})`}
        opacity={isEndCard ? 0.25 : layout === 'minimal-dark' ? 0.35 : 0.82}
      />
    );
  }

  const logoImg = (extra: CSSProperties) => (
    <img
      src={logoUrl}
      alt=""
      style={{ height: u(54), maxWidth: '70%', objectFit: 'contain', opacity: 0.96, filter: logoFilter, ...extra }}
    />
  );

  // ── Foreground text per layout ────────────────────────────────────────────
  let foreground: ReactNode = null;
  if (toggles.text) {
    if (layout === 'magazine-cover') {
      foreground = (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 4,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            // bottom padding reserves room for the ticker
            padding: `${u(24)}px ${u(20)}px ${u(showTickerFor(layout, toggles))}px`,
            textAlign: 'center',
            ...textFx,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: u(4) }}>
            {toggles.shout && (
              <span style={{ fontSize: u(10), fontWeight: 700, letterSpacing: '0.2em', opacity: 0.85 }}>{copy.shout}</span>
            )}
            {toggles.brandName && (
              <span style={{ fontSize: u(32), fontWeight: 800, letterSpacing: '0.08em' }}>{copy.brandName}</span>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: u(6), alignItems: 'center' }}>
            {toggles.headline && (
              <div style={{ fontSize: u(14), fontWeight: 500, maxWidth: u(260), lineHeight: headlineLineHeight, ...headlineTransform }}>{copy.headline}</div>
            )}
            {toggles.cta && <div style={{ fontSize: u(12), opacity: 0.8 }}>{copy.site}</div>}
          </div>
        </div>
      );
    } else if (layout === 'kinetic-punch') {
      foreground = (
        <div style={centerStyle(u, typography.fontScale)}>
          <div
            style={{
              fontSize: u(38),
              fontWeight: 900,
              lineHeight: preset?.lineHeight ?? 1,
              textAlign: 'center',
              transform: `scale(${(1.12 - seg * 0.14).toFixed(3)})`,
              letterSpacing: preset?.letterSpacing ?? template.letterSpacing,
            }}
          >
            {activeKineticWord.toUpperCase()}
          </div>
        </div>
      );
    } else if (layout === 'reel-story-cta') {
      foreground = (
        <div style={{ ...centerStyle(u, typography.fontScale), ...textFx }}>
          {toggles.shout && (
            <div style={{ fontSize: u(11), fontWeight: 700, textTransform: 'uppercase', opacity: 0.9 }}>{copy.shout}</div>
          )}
          {toggles.logo && logoUrl && logoImg({})}
          {toggles.headline && (
            <div style={{ fontSize: u(14), fontWeight: 500, maxWidth: u(260), lineHeight: headlineLineHeight, ...headlineTransform }}>{copy.headline}</div>
          )}
          {toggles.cta && (
            <div
              style={{
                marginTop: u(6),
                padding: `${u(7)}px ${u(16)}px`,
                borderRadius: 99,
                background: '#ffffff',
                color: '#000000',
                fontSize: u(11),
                fontWeight: 700,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
              }}
            >
              {copy.ctaText}
            </div>
          )}
        </div>
      );
    } else if (isEndCard) {
      foreground = (
        <div style={{ ...centerStyle(u, typography.fontScale), ...textFx }}>
          {toggles.brandName && (
            <div
              style={{
                fontSize: u(28),
                fontWeight: 800,
                letterSpacing: preset?.letterSpacing ?? template.letterSpacing,
                textTransform: template.uppercase ? 'uppercase' : 'none',
              }}
            >
              {copy.brandName}
            </div>
          )}
          {toggles.cta && <div style={{ fontSize: u(12), opacity: 0.8 }}>{copy.site}</div>}
        </div>
      );
    } else {
      foreground = (
        <div style={{ ...centerStyle(u, typography.fontScale), ...textFx }}>
          {toggles.shout && (
            <div
              style={{
                fontSize: u(11),
                fontWeight: 700,
                textTransform: 'uppercase',
                opacity: 0.9,
                letterSpacing: template.letterSpacing,
                ...(layout === 'flash-cut' ? textGlitch : {}),
              }}
            >
              {copy.shout}
            </div>
          )}
          {toggles.logo && logoUrl && logoImg({})}
          {toggles.headline && (
            <div
              style={{
                fontSize: u(14),
                fontWeight: 500,
                maxWidth: u(260),
                lineHeight: headlineLineHeight,
                ...headlineTransform,
                ...(layout === 'flash-cut' ? textGlitch : {}),
              }}
            >
              {copy.headline}
            </div>
          )}
        </div>
      );
    }
  }

  // Ticker (magazine & reel layouts). Scrolls on time, not on CSS animation.
  const tickerText = `${toggles.brandName ? copy.brandName + ' · ' : ''}${toggles.shout ? copy.shout + ' · ' : ''}${copy.ctaText} · ${copy.site} · `.repeat(6);
  const showTicker = toggles.text && toggles.cta && (layout === 'magazine-cover' || layout === 'reel-story-cta');

  return (
    <div style={rootStyle} data-kb-scene data-scene-layout={layout} data-cut={cutIndex}>
      {/* Camera layer: background + text move together under FX */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `translate(${fxState.tx.toFixed(2)}px, ${fxState.ty.toFixed(2)}px) scale(${fxState.scale.toFixed(4)})`,
          transformOrigin: 'center center',
          filter: layerFilter,
        }}
      >
        <div style={{ position: 'absolute', inset: 0, zIndex: 1 }}>{background}</div>

        {layout === 'film-grain' && (
          <>
            <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '10%', background: '#000', zIndex: 3 }} />
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '10%', background: '#000', zIndex: 3 }} />
          </>
        )}

        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 2,
            background: layout === 'minimal-light' ? 'rgba(245,244,240,0.72)' : `rgba(0,0,0,${template.scrimOpacity})`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 3,
            pointerEvents: 'none',
            background: 'radial-gradient(circle at center, transparent 52%, rgba(0,0,0,0.42) 100%)',
          }}
        />

        {foreground}

        {showTicker && (
          <div
            data-kb-ticker
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: u(18),
              overflow: 'hidden',
              whiteSpace: 'nowrap',
              zIndex: 4,
              background: 'rgba(0,0,0,0.55)',
              borderTop: '1px solid rgba(255,255,255,0.16)',
              borderBottom: '1px solid rgba(255,255,255,0.16)',
              padding: `${u(4)}px 0`,
            }}
          >
            <div
              style={{
                display: 'inline-block',
                fontSize: u(10),
                fontWeight: 700,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                transform: `translateX(${(-((t / 10) % 1) * 50).toFixed(3)}%)`,
              }}
            >
              {tickerText}
            </div>
          </div>
        )}
      </div>

      {/* Grain sits above the camera layer, like film */}
      {fxState.grain && <GrainLayer W={W} H={H} grain={fxState.grain} id={`grain-${cutIndex % 2}`} />}

      {/* Cinema letterbox from FX (framing/dynamic-letterbox) */}
      {bar > 0 && (
        <>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: bar, background: fxLetterboxColor, zIndex: 8 }} />
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: bar, background: fxLetterboxColor, zIndex: 8 }} />
        </>
      )}
    </div>
  );
}

function centerStyle(u: (v: number) => number, fontScale: number): CSSProperties {
  return {
    position: 'absolute',
    inset: 0,
    zIndex: 4,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: u(12),
    textAlign: 'center',
    padding: `0 ${u(20)}px`,
    transform: `scale(${fontScale})`,
  };
}

function Photo({
  src,
  filter,
  transform,
  opacity,
}: {
  src: string;
  filter: string;
  transform?: string;
  opacity?: number;
}) {
  const f = useContext(FramingCtx);
  const framed = f.zoom !== 1 || f.x !== 0 || f.y !== 0;
  // A pan moves the photo by x% of its own width, so the photo must be at least (1 + 2·pan%) wide
  // to still cover the frame. Without this, a pan leaves an uncovered edge (Phase 8: the 4:5 left-edge strip).
  const coverZoom = 1 + (2 * Math.max(Math.abs(f.x), Math.abs(f.y))) / 100;
  const zoom = Math.max(f.zoom, coverZoom);
  const imgTransform = framed ? `translate(${f.x}%, ${f.y}%) scale(${zoom.toFixed(4)}) ${transform ?? ''}` : transform;
  return (
    <div style={{ position: 'relative', overflow: 'hidden', width: '100%', height: '100%' }}>
      {src && (
        <img
          src={src}
          alt=""
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            filter,
            transform: imgTransform,
            opacity,
          }}
        />
      )}
    </div>
  );
}

function GrainLayer({
  W,
  H,
  grain,
  id,
}: {
  W: number;
  H: number;
  grain: { opacity: number; baseFrequency: number; seed: number; weave: number };
  id: string;
}) {
  return (
    <svg
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        zIndex: 6,
        pointerEvents: 'none',
        opacity: grain.opacity,
        mixBlendMode: 'overlay',
        transform: `translateX(${grain.weave.toFixed(2)}px)`,
      }}
    >
      <filter id={id} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency={grain.baseFrequency} numOctaves={2} seed={grain.seed} stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width={W} height={H} filter={`url(#${id})`} />
    </svg>
  );
}

/** Preview wrapper: renders the scene at native size and scales it to fill its (absolutely positioned) parent. */
export function PreviewScene(props: SceneProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const k = box.w > 0 && box.h > 0 ? Math.min(box.w / props.width, box.h / props.height) : 0;
  return (
    <div ref={ref} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      {k > 0 && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: props.width,
            height: props.height,
            transform: `translate(-50%, -50%) scale(${k})`,
            transformOrigin: 'center center',
          }}
        >
          <KirkyScene {...props} />
        </div>
      )}
    </div>
  );
}
