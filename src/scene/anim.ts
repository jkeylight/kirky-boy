/**
 * Typography animation presets — deterministic functions of time.
 *
 * These replace the old CSS keyframe classes (textFadeRise, textPunch, …). CSS animations
 * run on wall-clock time, so the MP4 export could never match the preview. Here every
 * value is computed from `t` (seconds), so the browser and the Remotion render agree.
 *
 * Only `transform`, `opacity`, `letterSpacing` and `textShadow` are produced here, which
 * keeps the motion on GPU-friendly properties (locked rule: no blur or clip-path animation).
 */

export type AnimKind =
  | 'none' | 'fade' | 'punch' | 'tracking' | 'glitch' | 'float'
  | 'rise' | 'breathe' | 'settle' | 'tighten' | 'wide-hold' | 'drift-diagonal' | 'orbit'
  | 'dissolve' | 'beat-flip' | 'reveal-open' | 'reveal-x' | 'flicker-on' | 'opacity-breathe'
  | 'tilt-settle' | 'shake' | 'shear' | 'slam' | 'slide-in-left' | 'slide-in-right'
  | 'sway' | 'wave' | 'strobe';

/** Maps a typography `animation` id to its motion kind. Same ids as the old ANIM_CLASS_MAP. */
export const ANIM_KIND: Record<string, AnimKind> = {
  // original 29
  'fade-rise': 'fade',
  'fade-drop': 'fade',
  'blur-focus-in': 'fade',
  'soft-dissolve': 'fade',
  'horizon-reveal': 'fade',
  punch: 'punch',
  'beat-punch': 'punch',
  'elastic-pop': 'punch',
  'zoom-slam': 'punch',
  'shrink-settle': 'punch',
  'pulse-breathe': 'float',
  tracking: 'tracking',
  'luxury-expand': 'tracking',
  'tight-compress': 'tracking',
  'accordion-line': 'tracking',
  'split-kerning': 'tracking',
  'wide-cinema': 'tracking',
  glitch: 'glitch',
  'glitch-rgb': 'glitch',
  'shear-skew': 'glitch',
  'flicker-neon': 'glitch',
  'shake-impact': 'glitch',
  'wave-ripple': 'float',
  float: 'float',
  'gentle-float': 'float',
  'pendulum-sway': 'float',
  'orbit-drift': 'float',
  'slow-roll': 'float',
  'breathing-opacity': 'float',
  // added in Phase 6 for the 45 Template Maker animation names (see ANIM_STATUS for what is not drawn)
  accordion: 'tracking',
  'blur-in': 'rise',
  breathe: 'breathe',
  cascade: 'fade',
  cinema: 'wide-hold',
  compress: 'tighten',
  curtain: 'rise',
  diagonal: 'drift-diagonal',
  dissolve: 'dissolve',
  duotone: 'beat-flip',
  expand: 'tighten',
  'heavy-thin': 'fade',
  horizon: 'reveal-open',
  index: 'fade',
  invert: 'fade',
  italic: 'fade',
  kerning: 'tracking',
  mask: 'reveal-x',
  masthead: 'settle',
  neon: 'flicker-on',
  opacity: 'opacity-breathe',
  orbit: 'orbit',
  pill: 'fade',
  pop: 'punch',
  quote: 'rise',
  roll: 'tilt-settle',
  scramble: 'fade',
  'serif-mono': 'fade',
  settle: 'settle',
  shake: 'shake',
  shear: 'shear',
  slam: 'slam',
  'slide-left': 'slide-in-left',
  'slide-right': 'slide-in-right',
  spine: 'fade',
  stamp: 'fade',
  'strobe-words': 'strobe',
  stroke: 'fade',
  swap: 'fade',
  sweep: 'fade',
  sway: 'sway',
  ticker: 'fade',
  typewriter: 'fade',
  underline: 'fade',
  wave: 'wave',
};

/**
 * What the animation does NOT draw. Names listed here are PARTIAL (the motion is approximated)
 * or UNSUPPORTED (the described element or effect is not drawn; the name plays a plain fade or
 * its nearest motion). Names not listed here are FULL for motion. The matrix reads this table.
 */
export const ANIM_STATUS: Record<string, { status: 'PARTIAL' | 'UNSUPPORTED'; note: string }> = {
  accordion: { status: 'PARTIAL', note: 'per-line tracking sequence is not drawn; the whole headline tracks together' },
  'blur-in': { status: 'PARTIAL', note: 'no defocus blur (transform and opacity only); the headline rises and fades in' },
  cascade: { status: 'PARTIAL', note: 'no stacked-line stagger; the headline fades as one block' },
  cinema: { status: 'PARTIAL', note: 'tracking holds; the letterbox frame comes from the FX choice, not this animation' },
  curtain: { status: 'PARTIAL', note: 'no mask; the headline rises into place instead of lifting from a curtain' },
  duotone: { status: 'PARTIAL', note: 'the beat changes opacity only; the colour swap is not drawn' },
  horizon: { status: 'PARTIAL', note: 'no mask edges; the headline opens from its centre line' },
  kerning: { status: 'PARTIAL', note: 'per-letter anchors are not drawn; all letters track together' },
  mask: { status: 'PARTIAL', note: 'no solid box mask; the headline scales open from its centre' },
  masthead: { status: 'PARTIAL', note: 'the oversized top-third placement is not drawn; the headline settles at the template position' },
  pop: { status: 'PARTIAL', note: 'uses the 7% overshoot of punch, not an elastic curve (anti-slop rule)' },
  quote: { status: 'PARTIAL', note: 'the attribution line is not drawn; the quote rises as one block' },
  roll: { status: 'PARTIAL', note: 'tilt only; the vertical credits crawl is not drawn' },
  slam: { status: 'PARTIAL', note: 'no motion blur; zooms from 200% to 100%' },
  'strobe-words': { status: 'PARTIAL', note: 'strobes the whole headline; word-by-word cuts are not drawn' },
  wave: { status: 'PARTIAL', note: 'bobs the whole headline; the per-letter ripple is not drawn' },
  'heavy-thin': { status: 'UNSUPPORTED', note: 'needs a second thin caption element and weight; not drawn' },
  index: { status: 'UNSUPPORTED', note: 'numbered lines 01–04 are not drawn' },
  invert: { status: 'UNSUPPORTED', note: 'frame colour inversion is not drawn' },
  italic: { status: 'UNSUPPORTED', note: 'italic accent word needs per-word styling; not drawn' },
  pill: { status: 'UNSUPPORTED', note: 'pill badge element is not drawn' },
  scramble: { status: 'UNSUPPORTED', note: 'character decode needs per-character text replacement; not drawn' },
  'serif-mono': { status: 'UNSUPPORTED', note: 'second typeface and monospace metadata are not drawn' },
  spine: { status: 'UNSUPPORTED', note: 'vertical placement along the left edge is not drawn' },
  stamp: { status: 'UNSUPPORTED', note: 'stamp label element is not drawn' },
  stroke: { status: 'UNSUPPORTED', note: 'hollow outline needs text-stroke styling; not drawn' },
  swap: { status: 'UNSUPPORTED', note: 'word swap inside a fixed lockup is not drawn' },
  sweep: { status: 'UNSUPPORTED', note: 'accent bar element is not drawn' },
  ticker: { status: 'UNSUPPORTED', note: 'scrolling ticker tape element is not drawn' },
  typewriter: { status: 'UNSUPPORTED', note: 'per-character reveal and caret are not drawn' },
  underline: { status: 'UNSUPPORTED', note: 'underline element is not drawn' },
};

export interface AnimResult {
  /** CSS transform fragment (no scale — the caller composes fontScale around it) */
  transform: string;
  opacity: number;
  letterSpacing?: string;
  textShadow?: string;
}

const TAU = Math.PI * 2;
const easeOut = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const local = (t: number, period: number, span: number) => Math.min(1, (t % period) / span);
const r = (n: number) => n.toFixed(4);

/** Optional per-preset motion settings (typography presets, PACK_SPEC §4). */
export interface AnimOptions {
  /** Preset duration in ms. Scales the animation clock: t × (1000 / durationMs). Undefined = native speed. */
  durationMs?: number;
  /** Preset easing: 'linear', 'ease-in', 'ease-out', 'ease-in-out', 'steps(n)', 'cubic-bezier(x1,y1,x2,y2)'. Undefined = ease-out. */
  easing?: string;
}

/** Cubic bezier easing (CSS semantics). Bisection on x, so the same input gives the same output in preview and render. */
function cubicBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const bx = (s: number) => 3 * (1 - s) * (1 - s) * s * x1 + 3 * (1 - s) * s * s * x2 + s * s * s;
  const by = (s: number) => 3 * (1 - s) * (1 - s) * s * y1 + 3 * (1 - s) * s * s * y2 + s * s * s;
  return (x: number) => {
    const target = Math.min(1, Math.max(0, x));
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (bx(mid) < target) lo = mid; else hi = mid;
    }
    return by((lo + hi) / 2);
  };
}

/** Maps a preset `easing` string to a function on 0..1. Unknown strings fall back to the original ease-out. */
export function easingFn(easing: string | undefined): (x: number) => number {
  const e = (easing ?? '').trim();
  if (e === 'linear') return (x) => Math.min(1, Math.max(0, x));
  if (e === 'ease-in') return cubicBezier(0.42, 0, 1, 1);
  if (e === 'ease-out') return cubicBezier(0, 0, 0.58, 1);
  if (e === 'ease-in-out' || e === 'ease') return cubicBezier(0.42, 0, 0.58, 1);
  const steps = /^steps\((\d+)\)$/.exec(e);
  if (steps) {
    const n = Math.max(1, Number(steps[1]));
    return (x) => Math.min(1, Math.floor(Math.min(1, Math.max(0, x)) * n) / n);
  }
  const bez = /^cubic-bezier\(([^)]+)\)$/.exec(e);
  if (bez) {
    const v = bez[1].split(',').map((n) => Number(n.trim()));
    if (v.length === 4 && v.every((n) => Number.isFinite(n)) && v[0] >= 0 && v[0] <= 1 && v[2] >= 0 && v[2] <= 1) {
      return cubicBezier(v[0], v[1], v[2], v[3]);
    }
  }
  return easeOut;
}

/**
 * @param anim   typography animation id ('none' or unknown → static)
 * @param t      seconds from clip start
 * @param u      unit: output px per reference px (2.9 × min(w,h)/1080)
 */
export function animFor(anim: string, time: number, u: number, opts: AnimOptions = {}): AnimResult {
  // durationMs: the animation clock runs at 1000 / durationMs of real time (a larger value slows the motion).
  const t = opts.durationMs && opts.durationMs > 0 ? time * (1000 / opts.durationMs) : time;
  // easing: the preset's curve for the one-shot entrances. Without a preset it is the original ease-out.
  const ease = opts.easing !== undefined ? easingFn(opts.easing) : easeOut;
  const kind = anim === 'none' ? 'none' : (ANIM_KIND[anim] ?? 'fade');
  switch (kind) {
    case 'fade': {
      // 1.6s ease-in-out, alternate → 3.2s full cycle
      const p = (1 - Math.cos((TAU * t) / 3.2)) / 2;
      return { transform: `translateY(${(10 - 12 * p) * u}px)`, opacity: 0.55 + 0.45 * p };
    }
    case 'punch': {
      // 0.75s loop: 0.92 → 1.07 (35%) → 1.0
      const l = (t % 0.75) / 0.75;
      const s = l < 0.35 ? 0.92 + 0.15 * (l / 0.35) : 1.07 - 0.07 * ((l - 0.35) / 0.65);
      return { transform: `scale(${s.toFixed(4)})`, opacity: 1 };
    }
    case 'tracking': {
      // 2.6s ease-in-out, alternate → 5.2s cycle
      const p = (1 - Math.cos((TAU * t) / 5.2)) / 2;
      return { transform: '', opacity: 0.82 + 0.18 * p, letterSpacing: `${(0.02 + 0.22 * p).toFixed(4)}em` };
    }
    case 'glitch': {
      // 0.45s steps(2)
      const phase = (t % 0.45) / 0.45;
      const [gx, gy] = phase < 0.5 ? [-1, 0] : [2, -1];
      return {
        transform: `translate(${gx * u}px, ${gy * u}px)`,
        opacity: 1,
        textShadow: `${2 * u}px 0 rgba(255,0,80,0.85), ${-2 * u}px 0 rgba(0,229,255,0.85)`,
      };
    }
    case 'float': {
      // 2.8s ease-in-out loop: -5 → 6 → -5
      const p = (1 - Math.cos((TAU * t) / 2.8)) / 2;
      return { transform: `translateY(${(-5 + 11 * p) * u}px)`, opacity: 1 };
    }
    case 'rise': {
      // 3.2s ease-in-out loop: 16 → 0 px travel, opacity 0.4 → 1
      const p = (1 - Math.cos((TAU * t) / 3.2)) / 2;
      return { transform: `translateY(${(16 - 16 * p) * u}px)`, opacity: 0.4 + 0.6 * p };
    }
    case 'breathe': {
      // 2.4s cycle, scale 1 ± 3%
      return { transform: `scale(${r(1 + 0.03 * Math.sin((TAU * t) / 2.4))})`, opacity: 1 };
    }
    case 'settle': {
      // 3.6s loop: scale 1.25 → 1.0 over 1.2s, then hold
      const e = ease(local(t, 3.6, 1.2));
      return { transform: `scale(${r(1.25 - 0.25 * e)})`, opacity: 0.3 + 0.7 * e };
    }
    case 'tighten': {
      // 4s loop: tracking 0.22em → -0.02em over 2.5s, then hold
      const e = ease(local(t, 4, 2.5));
      return { transform: '', opacity: 1, letterSpacing: `${r(0.22 - 0.24 * e)}em` };
    }
    case 'wide-hold': {
      // tracking held at 0.3em, opacity breathes 0.9 → 1
      return { transform: '', opacity: 0.9 + 0.1 * (1 - Math.cos((TAU * t) / 4)) / 2, letterSpacing: '0.3em' };
    }
    case 'drift-diagonal': {
      // 3.2s loop: slides 60 units along a 12° line into place over 1.6s
      const e = ease(local(t, 3.2, 1.6));
      const k = (1 - e) * 60 * u;
      const a = (12 * Math.PI) / 180;
      return { transform: `translate(${r(-k * Math.cos(a))}px, ${r(k * Math.sin(a))}px)`, opacity: 0.3 + 0.7 * e };
    }
    case 'orbit': {
      // 6s orbit, radius 6 units
      const a = (TAU * t) / 6;
      return { transform: `translate(${r(6 * u * Math.cos(a))}px, ${r(6 * u * Math.sin(a))}px)`, opacity: 1 };
    }
    case 'dissolve': {
      // 4.5s loop: opacity eases 0 → 1 over 3s, then holds 1.5s (no travel)
      const l = local(t, 4.5, 3);
      return { transform: '', opacity: (1 - Math.cos(Math.PI * l)) / 2 };
    }
    case 'beat-flip': {
      // 1.2s beat: full for half a beat, then dim
      return { transform: '', opacity: (t % 1.2) / 1.2 < 0.5 ? 1 : 0.55 };
    }
    case 'reveal-open': {
      // 3.2s loop: opens vertically from the centre line over 1.2s
      const e = ease(local(t, 3.2, 1.2));
      return { transform: `scaleY(${r(0.04 + 0.96 * e)})`, opacity: 0.2 + 0.8 * e };
    }
    case 'reveal-x': {
      // 3.2s loop: opens horizontally from the centre over 1.2s
      const e = ease(local(t, 3.2, 1.2));
      return { transform: `scaleX(${r(0.02 + 0.98 * e)})`, opacity: 0.2 + 0.8 * e };
    }
    case 'flicker-on': {
      // 4s loop: 0.6s of tube flicker, then steady glow
      const l = t % 4;
      const pattern = [0, 1, 0.2, 1, 0.5, 1, 0.8, 1, 0.3, 1];
      const o = l < 0.6 ? pattern[Math.floor(l / 0.06) % pattern.length] : 1;
      return { transform: '', opacity: o, textShadow: `0 0 ${r(10 * u)}px currentColor` };
    }
    case 'opacity-breathe': {
      // 4s cycle, opacity 0.6 → 1
      return { transform: '', opacity: 0.6 + 0.4 * (1 - Math.cos((TAU * t) / 4)) / 2 };
    }
    case 'tilt-settle': {
      // 4s loop: tilts −4° and settles to 0 over 2s
      const e = ease(local(t, 4, 2));
      return { transform: `rotate(${r(-4 * (1 - e))}deg)`, opacity: 1 };
    }
    case 'shake': {
      // 3s loop: 0.6s of decaying jitter, then rest
      const l = t % 3;
      if (l >= 0.6) return { transform: '', opacity: 1 };
      const a = 6 * (1 - l / 0.6) * u;
      return { transform: `translate(${r(a * Math.sin(l * 60))}px, ${r(0.5 * a * Math.cos(l * 47))}px)`, opacity: 1 };
    }
    case 'shear': {
      // 3s loop: skew −12° → 0 over 0.8s
      const e = ease(local(t, 3, 0.8));
      return { transform: `skewX(${r(-12 * (1 - e))}deg)`, opacity: 1 };
    }
    case 'slam': {
      // 2.5s loop: 200% → 100% over 0.35s, then hold
      const e = ease(local(t, 2.5, 0.35));
      return { transform: `scale(${r(2 - e)})`, opacity: 0.3 + 0.7 * e };
    }
    case 'slide-in-left':
    case 'slide-in-right': {
      // 3.2s loop: enters over 1s from 40 units away, on the side named by the kind
      const e = ease(local(t, 3.2, 1));
      const sign = kind === 'slide-in-left' ? 1 : -1;
      return { transform: `translateX(${r(sign * 40 * (1 - e) * u)}px)`, opacity: 0.3 + 0.7 * e };
    }
    case 'sway': {
      // 3.2s pendulum, ±2°
      return { transform: `rotate(${r(2 * Math.sin((TAU * t) / 3.2))}deg)`, opacity: 1 };
    }
    case 'wave': {
      // 2s bob, 4 units
      return { transform: `translateY(${r(4 * u * Math.sin((TAU * t) / 2))}px)`, opacity: 1 };
    }
    case 'strobe': {
      // 1s hard cut: on for half, dim for half
      return { transform: '', opacity: (t % 1) < 0.5 ? 1 : 0.15 };
    }
    default:
      return { transform: '', opacity: 1 };
  }
}
