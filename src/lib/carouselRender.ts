import type { CarouselTemplate, IgFormat } from './templates';

/**
 * Canvas renderer for Instagram carousels.
 *
 * - Photos are always cropped to fill (cover), never stretched.
 * - Everything is drawn in 1080-px reference units and scaled to the output size,
 *   so the same code renders the on-screen preview, the thumbnails and the exported PNGs.
 */

const FONT = 'Inter, "Segoe UI", system-ui, -apple-system, Arial, sans-serif';

export interface SlideCopy {
  title: string;
  body: string;
}

export type SlideSource =
  | { kind: 'strip'; strip: HTMLCanvasElement; slideW: number; index: number }
  | { kind: 'image'; img: HTMLImageElement | null }
  | { kind: 'none' };

export interface SlideInput {
  template: CarouselTemplate;
  source: SlideSource;
  index: number;
  count: number;
  copy: SlideCopy;
  brand: string;
  cta: string;
}

/** Draw `src` so it fills the destination box, keeping its aspect ratio (crops the overflow). */
export function drawCover(
  ctx: CanvasRenderingContext2D,
  src: CanvasImageSource,
  srcW: number,
  srcH: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  focusX = 0.5,
  focusY = 0.5
): void {
  const scale = Math.max(dw / srcW, dh / srcH);
  const cropW = dw / scale;
  const cropH = dh / scale;
  const sx = (srcW - cropW) * focusX;
  const sy = (srcH - cropH) * focusY;
  ctx.drawImage(src, sx, sy, cropW, cropH, dx, dy, dw, dh);
}

/**
 * One wide canvas holding N slides side by side: the panorama is cover-fitted into
 * N×slideW × slideH, so its proportions never change.
 */
export function buildPanoramaStrip(img: HTMLImageElement, count: number, format: IgFormat): HTMLCanvasElement {
  const strip = document.createElement('canvas');
  strip.width = format.w * count;
  strip.height = format.h;
  const ctx = strip.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available.');
  drawCover(ctx, img, img.naturalWidth || img.width, img.naturalHeight || img.height, 0, 0, strip.width, strip.height);
  return strip;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !line) {
        line = candidate;
      } else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

/** Draw one carousel slide at `w`×`h` output pixels. */
export function renderSlide(ctx: CanvasRenderingContext2D, w: number, h: number, input: SlideInput): void {
  const t = input.template;
  const k = w / 1080; // reference-unit scale
  const pad = 0.08 * w;
  const photoH = Math.round(h * t.photoFrac);

  // 1. background
  ctx.save();
  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, w, h);

  // 2. photo
  const drawPhoto = (sx: CanvasImageSource, sw: number, sh: number) => {
    ctx.filter = t.imageFilter;
    drawCover(ctx, sx, sw, sh, 0, 0, w, photoH);
    ctx.filter = 'none';
  };
  const src = input.source;
  if (src.kind === 'strip') {
    ctx.filter = t.imageFilter;
    ctx.drawImage(src.strip, src.index * src.slideW, 0, src.slideW, src.strip.height, 0, 0, w, photoH);
    ctx.filter = 'none';
  } else if (src.kind === 'image' && src.img) {
    drawPhoto(src.img, src.img.naturalWidth || src.img.width, src.img.naturalHeight || src.img.height);
  }

  // 3. flat scrim panels (no gradients)
  if (t.scrim > 0 && t.scrimArea !== 'none') {
    ctx.globalAlpha = t.scrim;
    ctx.fillStyle = '#000000';
    if (t.scrimArea === 'full') ctx.fillRect(0, 0, w, h);
    if (t.scrimArea === 'top') ctx.fillRect(0, 0, w, h * 0.34);
    if (t.scrimArea === 'bottom') ctx.fillRect(0, h * 0.42, w, h * 0.58);
    ctx.globalAlpha = 1;
  }

  // 4. letterbox
  if (t.letterbox) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h * 0.1);
    ctx.fillRect(0, h * 0.9, w, h * 0.1);
  }

  const isLast = input.index === input.count - 1;
  const counterText = `${String(input.index + 1).padStart(2, '0')} / ${String(input.count).padStart(2, '0')}`;

  // 5. brand label + counter
  ctx.textBaseline = 'top';
  if (t.brandLabel && input.brand) {
    ctx.font = `700 ${Math.round(26 * k)}px ${FONT}`;
    ctx.fillStyle = t.fg;
    ctx.textAlign = 'left';
    ctx.letterSpacing = `${(2 * k).toFixed(2)}px`;
    ctx.fillText(input.brand.toUpperCase(), pad, pad);
    ctx.letterSpacing = '0px';
  }
  if (t.counter) {
    ctx.font = `600 ${Math.round(26 * k)}px ${FONT}`;
    ctx.fillStyle = t.fg;
    ctx.textAlign = 'right';
    ctx.fillText(counterText, w - pad, pad);
  }

  // 6. big slide number
  if (t.bigNumber) {
    ctx.font = `800 ${Math.round(260 * k)}px ${FONT}`;
    ctx.fillStyle = t.accent;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(String(input.index + 1).padStart(2, '0'), pad, pad + 260 * k);
    ctx.textBaseline = 'top';
  }

  // 7. title + body text block
  const title = t.hideCopy ? '' : (t.uppercase ? input.copy.title.toUpperCase() : input.copy.title);
  const body = t.hideCopy ? '' : input.copy.body;
  const maxW = w - pad * 2;
  const titleSize = Math.round(t.titleSize * w);
  const bodySize = Math.round(t.bodySize * w);
  const lineGap = 1.18;

  let titleLines: string[] = [];
  let bodyLines: string[] = [];
  if (title) {
    ctx.font = `800 ${titleSize}px ${FONT}`;
    ctx.letterSpacing = `${(t.tracking * k).toFixed(2)}px`;
    titleLines = wrapText(ctx, title, maxW);
  }
  if (body) {
    ctx.font = `500 ${bodySize}px ${FONT}`;
    ctx.letterSpacing = '0px';
    bodyLines = wrapText(ctx, body, maxW);
  }
  ctx.letterSpacing = '0px';

  const titleBlockH = titleLines.length * titleSize * lineGap;
  const bodyBlockH = bodyLines.length * bodySize * lineGap;
  const gap = titleLines.length && bodyLines.length ? bodySize * 0.9 : 0;
  const ruleH = t.rule && titleLines.length ? bodySize * 0.3 + Math.max(3, 5 * k) + bodySize * 0.6 : 0;
  const blockH = titleBlockH + gap + bodyBlockH + ruleH;

  const regionTop = 0;
  const regionH = photoH;
  let y: number;
  if (t.position === 'top') y = pad * 2.2;
  else if (t.position === 'middle') y = regionTop + (regionH - blockH) / 2;
  else y = regionTop + regionH - blockH - pad * 1.6;
  if (t.photoFrac < 1) {
    // text lives in the light panel below the photo
    const panelTop = photoH;
    const panelH = h - photoH;
    y = panelTop + (panelH - blockH) / 2;
  }
  if (t.position === 'bottom' && t.photoFrac >= 1 && t.ctaOnLast && isLast) {
    y -= 0.07 * w; // leave room for the CTA pill
  }

  const x = t.align === 'center' ? w / 2 : pad;
  ctx.textAlign = t.align === 'center' ? 'center' : 'left';
  ctx.fillStyle = t.fg;

  if (titleLines.length) {
    ctx.font = `800 ${titleSize}px ${FONT}`;
    ctx.letterSpacing = `${(t.tracking * k).toFixed(2)}px`;
    for (const line of titleLines) {
      ctx.fillText(line, x, y);
      y += titleSize * lineGap;
    }
    ctx.letterSpacing = '0px';
  }
  if (t.rule && titleLines.length) {
    y += bodySize * 0.3;
    ctx.fillStyle = t.accent;
    const ruleW = 0.12 * w;
    const ruleX = t.align === 'center' ? w / 2 - ruleW / 2 : pad;
    ctx.fillRect(ruleX, y, ruleW, Math.max(3, 5 * k));
    ctx.fillStyle = t.fg;
    y += Math.max(3, 5 * k) + bodySize * 0.6;
  }
  y += gap;
  if (bodyLines.length) {
    ctx.font = `500 ${bodySize}px ${FONT}`;
    for (const line of bodyLines) {
      ctx.fillText(line, x, y);
      y += bodySize * lineGap;
    }
  }

  // 8. CTA pill on the last slide
  if (t.ctaOnLast && isLast && input.cta) {
    const fontSize = Math.round(0.034 * w);
    ctx.font = `700 ${fontSize}px ${FONT}`;
    const label = input.cta.toUpperCase();
    const textW = ctx.measureText(label).width;
    const padX = 0.04 * w;
    const pillW = textW + padX * 2;
    const pillH = fontSize * 2.2;
    const pillX = w / 2 - pillW / 2;
    const pillY = h - pad * 2.4 - pillH;
    ctx.fillStyle = t.accent;
    roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.fillStyle = t.bg === '#f5f4f0' ? '#ffffff' : '#0a0a0a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = `${(1.5 * k).toFixed(2)}px`;
    ctx.fillText(label, w / 2, pillY + pillH / 2);
    ctx.letterSpacing = '0px';
  }
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function slideCanvas(format: IgFormat, input: SlideInput): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = format.w;
  c.height = format.h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available.');
  renderSlide(ctx, format.w, format.h, input);
  return c;
}

/** Records a swipe through the slides as a WebM (what a viewer sees when swiping). */
export async function recordCarouselSwipe(
  slides: HTMLCanvasElement[],
  format: IgFormat,
  onIndex?: (index: number) => void
): Promise<Blob> {
  const count = slides.length;
  const strip = document.createElement('canvas');
  strip.width = format.w * count;
  strip.height = format.h;
  const sctx = strip.getContext('2d');
  if (!sctx) throw new Error('Canvas 2D is not available.');
  slides.forEach((s, i) => sctx.drawImage(s, i * format.w, 0));

  const canvas = document.createElement('canvas');
  canvas.width = format.w;
  canvas.height = format.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available.');

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
  const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType, videoBitsPerSecond: 8_000_000 });
  const parts: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) parts.push(e.data);
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  recorder.start(200);
  const total = 900 * count + 250;
  const start = performance.now();
  const travel = format.w * Math.max(0, count - 1);
  await new Promise<void>((resolve) => {
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / total);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, format.w, format.h);
      ctx.drawImage(strip, t * travel, 0, format.w, format.h, 0, 0, format.w, format.h);
      onIndex?.(Math.min(count - 1, Math.floor(t * count)));
      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
  recorder.stop();
  await stopped;
  return new Blob(parts, { type: 'video/webm' });
}
