import type { MeasuredBox } from '../lib/review';

/**
 * Measure the rendered text of the shared scene, in output pixels.
 *
 * Reads the scene root marked `data-kb-scene` (KirkyScene). Each text leaf is measured with
 * Range.getBoundingClientRect over its contents (the glyph extent, so overflow is seen), so transforms (font scale, camera zoom, text animation) are included,
 * exactly as the viewer sees them at the current playhead. The ticker is skipped because it
 * scrolls off the edge on purpose.
 */
export function measureSceneText(container: HTMLElement | null, W: number, H: number): MeasuredBox[] {
  if (!container) return [];
  const root = container.querySelector<HTMLElement>('[data-kb-scene]');
  if (!root) return [];
  const rc = root.getBoundingClientRect();
  if (rc.width <= 0 || rc.height <= 0) return [];
  const sx = W / rc.width;
  const sy = H / rc.height;

  const out: MeasuredBox[] = [];
  root.querySelectorAll<HTMLElement>('div, span, p, b, strong, em, li, h1, h2, h3').forEach((el) => {
    if (el.children.length > 0) return; // leaves only
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!text) return;
    if (el.closest('[data-kb-ticker]')) return;
    // Use the glyph extent, not the element box: text that overflows its element (a long
    // unbreakable word) still reaches the frame edge, and the element box would hide that.
    const range = document.createRange();
    range.selectNodeContents(el);
    const glyphs = range.getBoundingClientRect();
    const r = glyphs.width > 0 && glyphs.height > 0 ? glyphs : el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    out.push({
      label: text.slice(0, 40),
      x: (r.left - rc.left) * sx,
      y: (r.top - rc.top) * sy,
      w: r.width * sx,
      h: r.height * sy,
    });
  });
  return out;
}
