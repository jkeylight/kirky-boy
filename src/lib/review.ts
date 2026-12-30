// Post-scrape creative review — pure checks and approval fingerprint.
// No DOM and no React here. The caller measures text boxes and image sizes and passes them in,
// so these rules can be tested in Node (see verify/review-checks.mjs).

export type IssueSeverity = 'error' | 'warning' | 'info';

export type IssueKind =
  | 'missing-text'
  | 'copy-hidden'
  | 'text-cutoff'
  | 'text-safe-zone'
  | 'image-missing'
  | 'image-unsuitable'
  | 'image-lowres'
  | 'logo-missing'
  | 'logo-lowres';

export interface ReviewIssue {
  /** stable key, e.g. "text-cutoff:Brand name" */
  id: string;
  severity: IssueSeverity;
  kind: IssueKind;
  message: string;
}

/** Subset of the studio preset that the checks need. */
export interface ReviewPreset {
  id: string;
  width: number;
  height: number;
  /** percentages of frame height / width, as in the studio PRESETS table */
  safeTop?: number;
  safeBottom?: number;
  safeRight?: number;
}

/** A text box in output pixels (layout frame, not screen pixels). */
export interface MeasuredBox {
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** An image as the checks see it. width/height 0 and !failed means "still loading" (skipped). */
export interface MeasuredImage {
  url: string;
  width: number;
  height: number;
  failed?: boolean;
}

export interface ReviewInput {
  preset: ReviewPreset;
  copy: { brandName: string; shout: string; headline: string; ctaText: string };
  toggles: { text: boolean; brandName: boolean; shout: boolean; headline: boolean; cta: boolean; logo: boolean };
  images: MeasuredImage[];
  logo: MeasuredImage | null;
  textBoxes: MeasuredBox[];
}

/** Logo height in reference px (KirkyScene `logoImg` uses u(54), and u(v) = v * 2.9 * S). Keep in sync. */
export const LOGO_DISPLAY_UNITS = 54 * 2.9;
/** Images whose short side is below this cannot fill a frame without looking soft or being an icon. */
export const MIN_IMAGE_SHORT_SIDE = 300;
/** Cover-fit upscale above this factor is flagged as low resolution. */
export const MAX_UPSCALE = 2;
/** Aspect ratios beyond this (either way) lose most of the image to cropping. */
export const MAX_ASPECT = 3;

export function safeInsets(p: ReviewPreset) {
  return {
    top: (p.safeTop ?? 0) / 100,
    bottom: (p.safeBottom ?? 0) / 100,
    side: (p.safeRight ?? 0) / 100,
  };
}

/** Cover-fit: the scale factor needed to fill the frame with this image. */
export function coverScale(img: { width: number; height: number }, W: number, H: number): number {
  return Math.max(W / img.width, H / img.height);
}

export type BoxStatus = 'ok' | 'safe-zone' | 'cutoff';

/** Classify one measured box against the frame and the preset's safe zones. */
export function classifyBox(b: MeasuredBox, p: ReviewPreset): BoxStatus {
  const W = p.width;
  const H = p.height;
  if (b.x < -1 || b.y < -1 || b.x + b.w > W + 1 || b.y + b.h > H + 1) return 'cutoff';
  const ins = safeInsets(p);
  const top = ins.top * H;
  const bottom = H - ins.bottom * H;
  const left = ins.side * W;
  const right = W - ins.side * W;
  if (b.y < top || b.y + b.h > bottom || b.x < left || b.x + b.w > right) return 'safe-zone';
  return 'ok';
}

function snip(s: string): string {
  const t = s.trim();
  return t.length > 28 ? `${t.slice(0, 28)}…` : t;
}

/**
 * Run every creative check. Returns issues sorted by severity (errors first).
 * Pending images (width 0, not failed) are skipped, not reported.
 */
export function checkCreative(input: ReviewInput): ReviewIssue[] {
  const { preset: p, copy, toggles, images, logo, textBoxes } = input;
  const W = p.width;
  const H = p.height;
  const issues: ReviewIssue[] = [];
  const push = (severity: IssueSeverity, kind: IssueKind, id: string, message: string) =>
    issues.push({ id: `${kind}:${id}`, severity, kind, message });

  // ── Copy ────────────────────────────────────────────────────────────────
  const fields: Array<{ key: 'brandName' | 'shout' | 'headline' | 'cta'; label: string; value: string }> = [
    { key: 'brandName', label: 'Brand name', value: copy.brandName },
    { key: 'shout', label: 'Hook text', value: copy.shout },
    { key: 'headline', label: 'Headline', value: copy.headline },
    { key: 'cta', label: 'CTA text', value: copy.ctaText },
  ];
  if (!toggles.text) {
    push('info', 'copy-hidden', 'text', 'All text is hidden for this clip.');
  } else {
    let shown = 0;
    for (const f of fields) {
      if (!toggles[f.key]) continue;
      if (f.value.trim()) shown += 1;
      else push('warning', 'missing-text', f.label, `${f.label} is switched on but empty.`);
    }
    if (shown === 0) push('error', 'missing-text', 'all', 'No text will appear: every text field is empty or switched off.');
  }

  // ── Text placement (measured from the rendered scene) ───────────────────
  for (const b of textBoxes) {
    if (b.w <= 0 || b.h <= 0) continue;
    const status = classifyBox(b, p);
    if (status === 'cutoff') {
      push('error', 'text-cutoff', b.label, `"${snip(b.label)}" runs past the frame edge and will be cut off.`);
    } else if (status === 'safe-zone') {
      push('warning', 'text-safe-zone', b.label, `"${snip(b.label)}" sits inside a ${p.id} safe-zone margin (platform UI may cover it).`);
    }
  }

  // ── Images ──────────────────────────────────────────────────────────────
  if (images.length === 0) {
    push('error', 'image-missing', 'none', 'No images. Add at least one photo.');
  }
  images.forEach((img, i) => {
    const n = i + 1;
    if (img.failed) {
      push('error', 'image-missing', `img-${n}`, `Image ${n} failed to load.`);
      return;
    }
    if (!img.width || !img.height) return; // still loading
    const short = Math.min(img.width, img.height);
    if (short < MIN_IMAGE_SHORT_SIDE) {
      push('error', 'image-unsuitable', `img-${n}`, `Image ${n} is ${img.width}×${img.height}: too small to fill the frame (possibly an icon or logo).`);
    } else {
      const ar = img.width / img.height;
      if (ar > MAX_ASPECT || ar < 1 / MAX_ASPECT) {
        push('warning', 'image-unsuitable', `img-${n}`, `Image ${n} is ${ar.toFixed(1)}:1, so most of it will be cropped away.`);
      }
    }
    const s = coverScale(img, W, H);
    if (s > MAX_UPSCALE) {
      push('warning', 'image-lowres', `img-${n}`, `Image ${n} (${img.width}×${img.height}) is upscaled ${s.toFixed(1)}× for ${p.id}; it may look soft.`);
    }
  });

  // ── Logo ────────────────────────────────────────────────────────────────
  if (toggles.logo) {
    if (!logo) {
      push('warning', 'logo-missing', 'logo', 'Logo is switched on but no logo is set. Upload one or switch the logo off.');
    } else if (logo.failed) {
      push('error', 'logo-missing', 'logo', 'Logo failed to load.');
    } else if (logo.height > 0) {
      const shown = (LOGO_DISPLAY_UNITS * Math.min(W, H)) / 1080;
      if (logo.height < shown * 0.9) {
        push('warning', 'logo-lowres', 'logo', `Logo is ${logo.height}px tall but is shown at about ${Math.round(shown)}px; it may look soft.`);
      }
    }
  }

  const rank: Record<IssueSeverity, number> = { error: 0, warning: 1, info: 2 };
  return issues.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

export function summarize(issues: ReviewIssue[]) {
  return {
    errors: issues.filter((i) => i.severity === 'error').length,
    warnings: issues.filter((i) => i.severity === 'warning').length,
    info: issues.filter((i) => i.severity === 'info').length,
  };
}

/** FNV-1a 32-bit over the JSON of `value`. Changes whenever anything that is rendered changes. */
export function creativeFingerprint(value: unknown): string {
  const s = JSON.stringify(value);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0') + '-' + s.length.toString(36);
}
