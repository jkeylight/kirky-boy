/**
 * Cinematic FX engine — shared by the studio preview and the Remotion MP4 export.
 *
 * Every value here is a pure function of (time, frame, params). No wall-clock time,
 * no CSS keyframes, no random numbers — so the same FX produce the same frame in
 * the browser and in the render.
 *
 * FX definitions come from Kirkyboy Template Maker packs (kind "kirkyboy-template-pack").
 * Each FX id maps to a support level below. Anything not marked 'export' is NOT
 * rendered into the MP4 and is listed in PROJECT.md › KNOWN ISSUES.
 */

export type FxSupport = 'export' | 'preview-only' | 'unsupported';

export interface FxInstance {
  id: string;
  name: string;
  category: string;
  description?: string;
  params: Record<string, number | string | boolean>;
}

/** Authoritative support table for the 27 Template Maker FX ids. Unknown ids = unsupported. */
export const FX_SUPPORT: Record<string, FxSupport> = {
  // Camera & Lens
  'fx/camera/speed-ramp': 'export',
  'fx/camera/impact-shake': 'export',
  'fx/camera/rack-focus': 'export',
  'fx/camera/handheld-drift': 'export',
  'fx/camera/slow-mo-burst': 'unsupported',
  // Transitions (none rendered yet — cuts are hard cuts)
  'fx/transition/whip-pan': 'unsupported',
  'fx/transition/iris-reveal': 'unsupported',
  'fx/transition/vertical-slit': 'unsupported',
  'fx/transition/luma-flash': 'unsupported',
  'fx/transition/match-cut-zoom': 'unsupported',
  // Film texture & grading
  'fx/texture/film-grain-8mm': 'export',
  'fx/texture/film-grain-16mm': 'export',
  'fx/texture/film-grain-35mm': 'export',
  'fx/texture/light-leaks': 'unsupported',
  'fx/texture/halation': 'export',
  'fx/texture/chromatic-aberration': 'unsupported',
  'fx/grade/bw-high-contrast': 'export',
  'fx/grade/warm-kodak': 'export',
  'fx/grade/cool-teal': 'export',
  'fx/grade/bleach-bypass': 'export',
  'fx/grade/faded-matte': 'export',
  'fx/grade/golden-hour': 'export',
  // Framing & sync
  'fx/framing/dynamic-letterbox': 'export',
  'fx/framing/end-card-freeze': 'unsupported',
  'fx/framing/safe-zone-guides': 'preview-only', // editor overlay, deliberately never exported
  'fx/sync/beat-sync-cuts': 'unsupported',
  'fx/sync/audio-tail-fade': 'unsupported',
};

export function fxSupport(id: string): FxSupport {
  return FX_SUPPORT[id] ?? 'unsupported';
}

export interface FxFrameContext {
  /** seconds from clip start */
  t: number;
  /** 0..1 across the clip */
  progress: number;
  /** total clip length in seconds */
  durationSec: number;
  /** output frame index (drives grain seed) */
  frame: number;
  /** seconds since the current hard cut started */
  tSinceCut: number;
  /** pixel scale: output px per reference px (min(w,h)/1080) */
  S: number;
}

export interface FxFrameState {
  scale: number;
  tx: number;
  ty: number;
  blurPx: number;
  filters: string[];
  grain: null | { opacity: number; baseFrequency: number; seed: number; weave: number };
  letterboxPx: number;
  letterboxColor: string;
}

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const easeOutCubic = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

/** Apply every enabled export-supported FX to one frame. Order matters only for stacking scale/translate. */
export function resolveFx(fx: FxInstance[], ctx: FxFrameContext): FxFrameState {
  const state: FxFrameState = {
    scale: 1,
    tx: 0,
    ty: 0,
    blurPx: 0,
    filters: [],
    grain: null,
    letterboxPx: 0,
    letterboxColor: '#000000',
  };
  const { t, S, tSinceCut } = ctx;

  for (const item of fx) {
    if (fxSupport(item.id) !== 'export') continue;
    const p = item.params;

    switch (item.id) {
      case 'fx/camera/speed-ramp': {
        const start = num(p.startScale, 1.6);
        const end = num(p.endScale, 1);
        const rampSec = num(p.rampMs, 900) / 1000;
        const k = rampSec > 0 ? easeOutCubic(t / rampSec) : 1;
        state.scale *= start + (end - start) * k;
        break;
      }
      case 'fx/camera/impact-shake': {
        const amp = num(p.amplitude, 6) * S;
        const decaySec = Math.max(0.001, num(p.decayMs, 350) / 1000);
        const freq = num(p.frequency, 28);
        const env = Math.exp(-tSinceCut / decaySec);
        state.tx += amp * env * Math.sin(2 * Math.PI * freq * tSinceCut);
        state.ty += amp * 0.5 * env * Math.cos(2 * Math.PI * freq * tSinceCut);
        break;
      }
      case 'fx/camera/rack-focus': {
        const settleSec = Math.max(0.001, num(p.settleMs, 700) / 1000);
        const blur = num(p.blurPx, 14) * S;
        state.blurPx = Math.max(state.blurPx, blur * (1 - easeOutCubic(t / settleSec)));
        break;
      }
      case 'fx/camera/handheld-drift': {
        const amp = num(p.amplitude, 2.5) * S * 4; // reference px → output px at 1080 scale
        const period = Math.max(0.001, num(p.periodMs, 4200) / 1000);
        state.tx += amp * Math.sin((2 * Math.PI * t) / period);
        state.ty += amp * 0.6 * Math.cos((2 * Math.PI * t) / (period * 1.3));
        break;
      }
      case 'fx/texture/film-grain-8mm':
      case 'fx/texture/film-grain-16mm':
      case 'fx/texture/film-grain-35mm': {
        const size = num(p.size, 1.2);
        const weave = p.weave === true ? 1 : 0;
        state.grain = {
          opacity: num(p.opacity, 0.1),
          baseFrequency: 0.9 / Math.max(0.5, size),
          seed: ctx.frame % 1000,
          weave: weave * Math.sin(ctx.frame * 0.9) * 1.5 * S,
        };
        break;
      }
      case 'fx/grade/bw-high-contrast':
      case 'fx/grade/warm-kodak':
      case 'fx/grade/cool-teal':
      case 'fx/grade/bleach-bypass':
      case 'fx/grade/faded-matte':
      case 'fx/grade/golden-hour': {
        const sat = num(p.saturation, 1);
        const con = num(p.contrast, 1);
        const bri = num(p.brightness, 1);
        const warmth = num(p.warmth, 0);
        state.filters.push(`saturate(${sat}) contrast(${con}) brightness(${bri})`);
        if (warmth > 0) state.filters.push(`sepia(${Math.min(1, warmth * 0.6)})`);
        if (warmth < 0) state.filters.push(`hue-rotate(${Math.round(-warmth * 40)}deg)`);
        break;
      }
      case 'fx/texture/halation': {
        // Approximation: a warm drop-shadow glow around the frame. It is not a true highlight-threshold bloom.
        const radius = Math.max(0, num(p.radius, 18)) * S;
        const intensity = Math.min(1, Math.max(0, num(p.intensity, 0.18)));
        state.filters.push(`drop-shadow(0 0 ${radius.toFixed(2)}px ${hexToRgba(typeof p.color === 'string' ? p.color : '#ff6a3d', intensity)})`);
        break;
      }
      case 'fx/framing/dynamic-letterbox': {
        // Bar geometry depends on the output aspect ratio — see letterboxBarPx().
        state.letterboxColor = typeof p.barColor === 'string' ? p.barColor : '#000000';
        break;
      }
      default:
        break;
    }
  }

  return state;
}

function hexToRgba(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `rgba(255,106,61,${alpha})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** Letterbox bar height in output px for a 2.39:1-style cinema bar on a given frame. */
export function letterboxBarPx(fx: FxInstance[], width: number, height: number, t: number): number {
  let bar = 0;
  for (const item of fx) {
    if (item.id !== 'fx/framing/dynamic-letterbox' || fxSupport(item.id) !== 'export') continue;
    const ratio = Math.max(1, num(item.params.ratio, 2.39));
    const target = Math.max(0, (height - width / ratio) / 2);
    const open = item.params.animate === true ? 0.6 + 0.4 * ((1 - Math.cos((2 * Math.PI * t) / 2.4)) / 2) : 1;
    bar = Math.max(bar, target * open);
  }
  return bar;
}
