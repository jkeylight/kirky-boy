export type TemplateCategory =
  | 'Fast Hook'
  | 'Editorial / Luxury'
  | 'Kinetic Type'
  | 'Minimal'
  | 'Collage / Grid'
  | 'Social / CTA';

export interface StyleTemplate {
  id: string;
  name: string;
  category: TemplateCategory;
  description: string;
  layout:
    | 'pinned-logo'
    | 'flash-cut'
    | 'editorial-kenburns'
    | 'magazine-cover'
    | 'kinetic-punch'
    | 'split-screen'
    | 'minimal-dark'
    | 'minimal-light'
    | 'grid-flash'
    | 'triptych'
    | 'reel-story-cta'
    | 'film-grain'
    | 'carousel-panorama'
    | 'carousel-continuity'
    | 'carousel-seam-cut'
    | 'carousel-slow-pan'
    | 'carousel-edge-match';
  bg: string;
  fg: string;
  letterSpacing: string;
  uppercase: boolean;
  scrimOpacity: number;
  imageFilter: string;
  cutSpeed: 'fast' | 'medium' | 'slow';
  /** Optional metadata carried by packs from Kirkyboy Template Maker. */
  accent?: string;
  motion?: string;
  family?: string;
}

export interface TypographyTemplate {
  id: string;
  name: string;
  family: string;
  description: string;
  animation: string;
  fontFamily: string;
  fontWeight: number;
  scale: number;
  lineHeight: number;
  letterSpacing: string;
  uppercase: boolean;
  durationMs: number;
  easing: string;
}

export const TYPOGRAPHY_TEMPLATES: TypographyTemplate[] = [
  {
    id: 'none',
    name: 'None',
    family: 'Static',
    description: 'No animation — type holds perfectly still.',
    animation: 'none',
    fontFamily: 'inherit',
    fontWeight: 700,
    scale: 1,
    lineHeight: 1.1,
    letterSpacing: '0em',
    uppercase: false,
    durationMs: 0,
    easing: 'linear',
  },
  {
    id: 'fade-rise',
    name: 'Fade Rise',
    family: 'Entrance Fades',
    description: 'Opacity and a short upward drift ease into place.',
    animation: 'fade-rise',
    fontFamily: 'inherit',
    fontWeight: 700,
    scale: 1,
    lineHeight: 1.1,
    letterSpacing: '-0.02em',
    uppercase: false,
    durationMs: 700,
    easing: 'cubic-bezier(0.22,1,0.36,1)',
  },
  {
    id: 'punch',
    name: 'Punch',
    family: 'Scale & Punch',
    description: 'Words slam in at 130% and punch back to 100% on the beat.',
    animation: 'punch',
    fontFamily: 'inherit',
    fontWeight: 800,
    scale: 1.05,
    lineHeight: 1,
    letterSpacing: '-0.03em',
    uppercase: true,
    durationMs: 500,
    easing: 'cubic-bezier(0.22,1,0.36,1)',
  },
  {
    id: 'tracking',
    name: 'Tracking',
    family: 'Tracking & Spacing',
    description: 'Wide tracking slowly tightens as the headline lands.',
    animation: 'tracking',
    fontFamily: 'inherit',
    fontWeight: 600,
    scale: 1,
    lineHeight: 1.1,
    letterSpacing: '0.24em',
    uppercase: true,
    durationMs: 1100,
    easing: 'cubic-bezier(0.22,1,0.36,1)',
  },
  {
    id: 'glitch',
    name: 'Glitch RGB',
    family: 'Distortion & Edge',
    description: 'RGB channel offsets jitter and snap back to clean type.',
    animation: 'glitch',
    fontFamily: 'inherit',
    fontWeight: 800,
    scale: 1,
    lineHeight: 1,
    letterSpacing: '-0.02em',
    uppercase: true,
    durationMs: 700,
    easing: 'linear',
  },
  {
    id: 'float',
    name: 'Float',
    family: 'Ambient Loops',
    description: 'A slow vertical float keeps the type weightless.',
    animation: 'float',
    fontFamily: 'inherit',
    fontWeight: 600,
    scale: 1,
    lineHeight: 1.1,
    letterSpacing: '-0.01em',
    uppercase: false,
    durationMs: 2200,
    easing: 'ease-in-out',
  },
];

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  'Fast Hook',
  'Editorial / Luxury',
  'Kinetic Type',
  'Minimal',
  'Collage / Grid',
  'Social / CTA',
];

export const STYLE_TEMPLATES: StyleTemplate[] = [
  {
    id: 'pinned-logo-hook',
    name: 'Pinned-Logo Hook',
    category: 'Fast Hook',
    description: 'Logo dead center while 30 cuts accelerate then slow into the name.',
    layout: 'pinned-logo',
    bg: '#000000',
    fg: '#ffffff',
    letterSpacing: '0.06em',
    uppercase: false,
    scrimOpacity: 0.48,
    imageFilter: 'grayscale(1) contrast(1.1)',
    cutSpeed: 'fast',
  },
  {
    id: 'flash-cut-strobe',
    name: 'Flash Cut Strobe',
    category: 'Fast Hook',
    description: 'High-energy monochrome flashes switching between dark and bright frames.',
    layout: 'flash-cut',
    bg: '#050506',
    fg: '#ffffff',
    letterSpacing: '0.14em',
    uppercase: true,
    scrimOpacity: 0.4,
    imageFilter: 'grayscale(1) contrast(1.35)',
    cutSpeed: 'fast',
  },
  {
    id: 'editorial-slow',
    name: 'Editorial Slow',
    category: 'Editorial / Luxury',
    description: 'Calm Ken Burns pans, generous tracking, and soft cinema framing.',
    layout: 'editorial-kenburns',
    bg: '#0a0a0c',
    fg: '#f5f2eb',
    letterSpacing: '0.18em',
    uppercase: true,
    scrimOpacity: 0.35,
    imageFilter: 'grayscale(0.6) contrast(1.05)',
    cutSpeed: 'slow',
  },
  {
    id: 'magazine-cover',
    name: 'Magazine Cover',
    category: 'Editorial / Luxury',
    description: 'Bold masthead at top, issue tag, and clean bottom headline.',
    layout: 'magazine-cover',
    bg: '#0d0d10',
    fg: '#ffffff',
    letterSpacing: '0.08em',
    uppercase: true,
    scrimOpacity: 0.38,
    imageFilter: 'contrast(1.08) saturate(0.9)',
    cutSpeed: 'slow',
  },
  {
    id: 'kinetic-type',
    name: 'Kinetic Type',
    category: 'Kinetic Type',
    description: 'Oversized bold words punching in sync with rapid photo swaps.',
    layout: 'kinetic-punch',
    bg: '#09090b',
    fg: '#ffffff',
    letterSpacing: '-0.04em',
    uppercase: true,
    scrimOpacity: 0.56,
    imageFilter: 'grayscale(0.85) contrast(1.2)',
    cutSpeed: 'fast',
  },
  {
    id: 'split-screen',
    name: 'Split Screen',
    category: 'Kinetic Type',
    description: 'Sharp dual-pane vertical reveal pairing two live website visuals.',
    layout: 'split-screen',
    bg: '#000000',
    fg: '#ffffff',
    letterSpacing: '0.08em',
    uppercase: true,
    scrimOpacity: 0.34,
    imageFilter: 'contrast(1.1)',
    cutSpeed: 'medium',
  },
  {
    id: 'minimal-dark',
    name: 'Minimal Dark',
    category: 'Minimal',
    description: 'Quiet dark ground, generous whitespace, and crisp centered mark.',
    layout: 'minimal-dark',
    bg: '#09090b',
    fg: '#f4f4f6',
    letterSpacing: '0.1em',
    uppercase: false,
    scrimOpacity: 0.68,
    imageFilter: 'grayscale(1) brightness(0.75)',
    cutSpeed: 'slow',
  },
  {
    id: 'minimal-light',
    name: 'Minimal Light',
    category: 'Minimal',
    description: 'Bright gallery canvas with crisp ink typography and airy framing.',
    layout: 'minimal-light',
    bg: '#f5f4f0',
    fg: '#111113',
    letterSpacing: '0.08em',
    uppercase: false,
    scrimOpacity: 0.12,
    imageFilter: 'grayscale(0.4) brightness(1.06)',
    cutSpeed: 'slow',
  },
  {
    id: 'grid-flash',
    name: 'Grid Flash 2×2',
    category: 'Collage / Grid',
    description: 'Rapid 2×2 contact sheet cycling four website photos simultaneously.',
    layout: 'grid-flash',
    bg: '#050506',
    fg: '#ffffff',
    letterSpacing: '0.12em',
    uppercase: true,
    scrimOpacity: 0.42,
    imageFilter: 'grayscale(0.5) contrast(1.12)',
    cutSpeed: 'medium',
  },
  {
    id: 'triptych-strip',
    name: 'Triptych Strip',
    category: 'Collage / Grid',
    description: 'Three vertical editorial panels moving in staggered rhythm.',
    layout: 'triptych',
    bg: '#0a0a0c',
    fg: '#ffffff',
    letterSpacing: '0.14em',
    uppercase: true,
    scrimOpacity: 0.42,
    imageFilter: 'grayscale(0.8) contrast(1.08)',
    cutSpeed: 'medium',
  },
  {
    id: 'reel-story-cta',
    name: 'Reel Story CTA',
    category: 'Social / CTA',
    description: 'Built for Instagram safe zones with clear hook, body, and CTA pill.',
    layout: 'reel-story-cta',
    bg: '#0a0a0c',
    fg: '#ffffff',
    letterSpacing: '0.03em',
    uppercase: false,
    scrimOpacity: 0.5,
    imageFilter: 'contrast(1.08)',
    cutSpeed: 'medium',
  },
  {
    id: 'film-grain-cinema',
    name: 'Film Grain Cinema',
    category: 'Social / CTA',
    description: 'Widescreen letterbox feel with subtle film texture and moody pacing.',
    layout: 'film-grain',
    bg: '#08080a',
    fg: '#eae6de',
    letterSpacing: '0.16em',
    uppercase: true,
    scrimOpacity: 0.36,
    imageFilter: 'grayscale(0.9) contrast(1.18) brightness(0.9)',
    cutSpeed: 'slow',
  },
  {
    id: 'carousel-panorama-swipe',
    name: 'Panorama Swipe',
    category: 'Social / CTA',
    description: 'One wide panorama sliced into 6 continuous 4:5 slides — the swipe reveals the next part.',
    layout: 'carousel-panorama',
    bg: '#0a0a0c',
    fg: '#ffffff',
    letterSpacing: '0.08em',
    uppercase: true,
    scrimOpacity: 0.3,
    imageFilter: 'contrast(1.08)',
    cutSpeed: 'medium',
    accent: '#c9a96e',
    motion: 'panorama',
  },
  {
    id: 'carousel-continuity-reveal',
    name: 'Continuity Reveal',
    category: 'Social / CTA',
    description: 'A slow cross-dissolve keeps the horizon continuous as slides advance.',
    layout: 'carousel-continuity',
    bg: '#0b0b0d',
    fg: '#f5f2eb',
    letterSpacing: '0.1em',
    uppercase: true,
    scrimOpacity: 0.34,
    imageFilter: 'grayscale(0.5) contrast(1.06)',
    cutSpeed: 'slow',
    accent: '#39d0d8',
    motion: 'pan',
  },
  {
    id: 'carousel-seam-cut',
    name: 'Seam Cut',
    category: 'Social / CTA',
    description: 'Hard seam-to-seam cuts land exactly on the slice boundary for a punchy swipe.',
    layout: 'carousel-seam-cut',
    bg: '#08080a',
    fg: '#ffffff',
    letterSpacing: '0.08em',
    uppercase: true,
    scrimOpacity: 0.28,
    imageFilter: 'grayscale(0.8) contrast(1.15)',
    cutSpeed: 'fast',
    accent: '#e0393e',
    motion: 'wipe-h',
  },
  {
    id: 'carousel-slow-pan',
    name: 'Slow Pan',
    category: 'Social / CTA',
    description: 'A cinematic slow pan drifts across the panorama from slide to slide.',
    layout: 'carousel-slow-pan',
    bg: '#0a0a0c',
    fg: '#eae6de',
    letterSpacing: '0.12em',
    uppercase: true,
    scrimOpacity: 0.32,
    imageFilter: 'grayscale(0.6) contrast(1.08)',
    cutSpeed: 'slow',
    accent: '#c9a96e',
    motion: 'float',
  },
  {
    id: 'carousel-edge-match',
    name: 'Edge Match',
    category: 'Social / CTA',
    description: 'Edge-matched slices line up perfectly so the swipe reads as one unbroken frame.',
    layout: 'carousel-edge-match',
    bg: '#0d0d10',
    fg: '#ffffff',
    letterSpacing: '0.08em',
    uppercase: true,
    scrimOpacity: 0.3,
    imageFilter: 'contrast(1.1) saturate(0.9)',
    cutSpeed: 'medium',
    accent: '#c8f04a',
    motion: 'scan',
  },
];

// ── Carousel (still-image Instagram posts) ─────────────────────────────────
// Merged from the former carouselTemplates.ts so there is one template module.
// These are slide designs rendered on canvas by src/lib/carouselRender.ts.
// The five video carousel layouts above (carousel-*) are separate video templates.

export interface IgFormat {
  id: string;
  label: string;
  w: number;
  h: number;
}

/** Instagram carousel sizes (1080 px wide). */
export const IG_FORMATS: IgFormat[] = [
  { id: '4:5', label: 'Feed 4:5 (1080×1350)', w: 1080, h: 1350 },
  { id: '1:1', label: 'Square 1:1 (1080×1080)', w: 1080, h: 1080 },
  { id: '3:4', label: 'Profile 3:4 (1080×1440)', w: 1080, h: 1440 },
  { id: '9:16', label: 'Story / Reel 9:16 (1080×1920)', w: 1080, h: 1920 },
  { id: '1.91:1', label: 'Landscape 1.91:1 (1080×566)', w: 1080, h: 566 },
];

export interface CarouselTemplate {
  id: string;
  name: string;
  family: string;
  description: string;
  bg: string;
  fg: string;
  accent: string;
  /** canvas filter applied to photos ('none' = untouched) */
  imageFilter: string;
  /** share of the slide height used by the photo (1 = full bleed) */
  photoFrac: number;
  /** flat, semi-opaque panel behind the text */
  scrim: number;
  scrimArea: 'none' | 'full' | 'top' | 'bottom';
  position: 'top' | 'middle' | 'bottom';
  align: 'left' | 'center';
  titleSize: number;
  bodySize: number;
  uppercase: boolean;
  /** letter spacing in px at 1080 px width */
  tracking: number;
  brandLabel: boolean;
  counter: boolean;
  rule: boolean;
  letterbox: boolean;
  bigNumber: boolean;
  ctaOnLast: boolean;
  /** true = no title or body text, only the photo (and CTA on the last slide) */
  hideCopy: boolean;
}

const BASE: Omit<CarouselTemplate, 'id' | 'name' | 'family' | 'description'> = {
  bg: '#0a0a0a',
  fg: '#f4f4f6',
  accent: '#c9a96e',
  imageFilter: 'none',
  photoFrac: 1,
  scrim: 0,
  scrimArea: 'none',
  position: 'bottom',
  align: 'left',
  titleSize: 0.07,
  bodySize: 0.03,
  uppercase: false,
  tracking: 0,
  brandLabel: false,
  counter: false,
  rule: false,
  letterbox: false,
  bigNumber: false,
  ctaOnLast: false,
  hideCopy: false,
};

export const CAROUSEL_TEMPLATES: CarouselTemplate[] = [
  {
    ...BASE,
    id: 'panorama-swipe',
    name: 'Continuous Panorama',
    family: 'Continuous',
    description: 'One unbroken photo across all slides. No text, only the swipe and the CTA on the last slide.',
    hideCopy: true,
    ctaOnLast: true,
    scrimArea: 'none',
  },
  {
    ...BASE,
    id: 'cover-title',
    name: 'Cover Title',
    family: 'Cover',
    description: 'Large centred title over a dimmed photo. Good for a launch or a single big idea.',
    position: 'middle',
    align: 'center',
    titleSize: 0.09,
    bodySize: 0.032,
    scrim: 0.38,
    scrimArea: 'full',
    brandLabel: true,
    counter: true,
    ctaOnLast: true,
  },
  {
    ...BASE,
    id: 'editorial-magazine',
    name: 'Editorial Magazine',
    family: 'Editorial',
    description: 'Uppercase headline, rule and issue counter, like a magazine spread.',
    position: 'bottom',
    titleSize: 0.075,
    bodySize: 0.028,
    uppercase: true,
    tracking: 2,
    scrim: 0.5,
    scrimArea: 'bottom',
    brandLabel: true,
    counter: true,
    rule: true,
    ctaOnLast: true,
  },
  {
    ...BASE,
    id: 'numbered-steps',
    name: 'Numbered Steps',
    family: 'Steps',
    description: 'Big slide number in the accent colour for step-by-step or list carousels.',
    position: 'bottom',
    titleSize: 0.068,
    bodySize: 0.03,
    scrim: 0.55,
    scrimArea: 'bottom',
    bigNumber: true,
    counter: true,
    ctaOnLast: true,
  },
  {
    ...BASE,
    id: 'lower-third',
    name: 'Lower Third Bar',
    family: 'Caption',
    description: 'Solid caption bar across the bottom of every slide. Clean for product or quote posts.',
    position: 'bottom',
    titleSize: 0.055,
    bodySize: 0.03,
    scrim: 0.74,
    scrimArea: 'bottom',
    ctaOnLast: true,
  },
  {
    ...BASE,
    id: 'film-frame',
    name: 'Film Frame',
    family: 'Film',
    description: 'Cinema letterbox bars, desaturated grade and tracked uppercase caption.',
    imageFilter: 'grayscale(0.25) contrast(1.08)',
    position: 'bottom',
    align: 'center',
    titleSize: 0.04,
    bodySize: 0.025,
    uppercase: true,
    tracking: 6,
    scrim: 0.22,
    scrimArea: 'full',
    letterbox: true,
    counter: true,
    ctaOnLast: true,
  },
  {
    ...BASE,
    id: 'minimal-light',
    name: 'Minimal Light',
    family: 'Minimal',
    description: 'Photo on top, light panel with dark text below. Quiet and editorial.',
    bg: '#f5f4f0',
    fg: '#111114',
    accent: '#8a6d3b',
    photoFrac: 0.66,
    position: 'bottom',
    titleSize: 0.062,
    bodySize: 0.03,
    rule: true,
    brandLabel: true,
    counter: true,
    ctaOnLast: true,
  },
  {
    ...BASE,
    id: 'bold-kinetic',
    name: 'Bold Kinetic',
    family: 'Kinetic',
    description: 'Huge uppercase words centred on the photo. High-energy, fast-scroll posts.',
    position: 'middle',
    align: 'center',
    titleSize: 0.13,
    bodySize: 0.03,
    uppercase: true,
    tracking: -2,
    scrim: 0.45,
    scrimArea: 'full',
    ctaOnLast: true,
  },
  {
    ...BASE,
    id: 'index-grid',
    name: 'Index Grid',
    family: 'Grid',
    description: 'Brand label, counter and a small caption block. Works as a catalogue or index.',
    position: 'bottom',
    titleSize: 0.046,
    bodySize: 0.026,
    scrim: 0.6,
    scrimArea: 'bottom',
    brandLabel: true,
    counter: true,
    ctaOnLast: true,
  },
  {
    ...BASE,
    id: 'brand-outro',
    name: 'Brand Outro',
    family: 'Outro',
    description: 'Centred text over a dimmed photo with the CTA pill on the last slide.',
    position: 'middle',
    align: 'center',
    titleSize: 0.06,
    bodySize: 0.03,
    scrim: 0.3,
    scrimArea: 'full',
    ctaOnLast: true,
  },
];

export function findFormat(id: string): IgFormat {
  return IG_FORMATS.find((f) => f.id === id) ?? IG_FORMATS[0];
}

export function findCarouselTemplate(id: string): CarouselTemplate {
  return CAROUSEL_TEMPLATES.find((t) => t.id === id) ?? CAROUSEL_TEMPLATES[0];
}
