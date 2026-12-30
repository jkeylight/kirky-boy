// Unit checks for src/lib/review.ts (Phase 2 creative review).
// Run from the app folder:  node verify/review-checks.mjs
// It bundles the TypeScript module with the project's esbuild, then asserts each rule.
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const app = resolve(new URL('..', import.meta.url).pathname);
const out = join(mkdtempSync(join(tmpdir(), 'kb-review-')), 'review.mjs');
execFileSync(join(app, 'node_modules/.bin/esbuild'), [
  join(app, 'src/lib/review.ts'), '--bundle', '--format=esm', `--outfile=${out}`, '--log-level=error',
]);
const R = await import(pathToFileURL(out).href);

let pass = 0;
let fail = 0;
const check = (name, cond, detail = '') => {
  if (cond) pass += 1;
  else fail += 1;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : `  ${detail}`}`);
};
const kinds = (issues, sev) => issues.filter((i) => !sev || i.severity === sev).map((i) => i.kind);

const NINE_16 = { id: '9:16', width: 1080, height: 1920, safeTop: 14, safeBottom: 35, safeRight: 21 };
const ONE_ONE = { id: '1:1', width: 1080, height: 1080, safeTop: 5, safeBottom: 5, safeRight: 4 };
const okCopy = { brandName: 'Brand', shout: 'HOOK', headline: 'A headline', ctaText: 'Link in bio' };
const allOn = { text: true, brandName: true, shout: true, headline: true, cta: true, logo: false };
const goodImg = (url = 'a.jpg') => ({ url, width: 1080, height: 1920 });
const centred = [{ label: 'A headline', x: 300, y: 900, w: 480, h: 120 }];
const base = (over = {}) => ({
  preset: NINE_16,
  copy: okCopy,
  toggles: allOn,
  images: [goodImg()],
  logo: null,
  textBoxes: centred,
  ...over,
});

// ── Copy ──────────────────────────────────────────────────────────────────
{
  const iss = R.checkCreative(base({ copy: { ...okCopy, brandName: '' } }));
  check('empty enabled field -> warning missing-text', iss.some((i) => i.kind === 'missing-text' && i.severity === 'warning'));
  const off = R.checkCreative(base({ copy: { ...okCopy, brandName: '' }, toggles: { ...allOn, brandName: false } }));
  check('empty field with its toggle off -> no warning', !off.some((i) => i.kind === 'missing-text'));
}
{
  const iss = R.checkCreative(base({ copy: { brandName: '', shout: '', headline: '', ctaText: '' } }));
  check('every field empty -> error missing-text', iss.some((i) => i.kind === 'missing-text' && i.severity === 'error'));
}
{
  const iss = R.checkCreative(base({ toggles: { ...allOn, text: false } }));
  check('text layer off -> info copy-hidden only', kinds(iss, 'info').includes('copy-hidden') && !kinds(iss, 'error').includes('missing-text'));
}

// ── Text placement ────────────────────────────────────────────────────────
{
  const iss = R.checkCreative(base({ textBoxes: [{ label: 'WIDE', x: 1000, y: 900, w: 300, h: 80 }] }));
  check('text past right edge -> error text-cutoff', kinds(iss, 'error').includes('text-cutoff'));
}
{
  const iss = R.checkCreative(base({ textBoxes: [{ label: 'TOP', x: 300, y: 40, w: 480, h: 60 }] }));
  check('text in 9:16 top 14% -> warning text-safe-zone', kinds(iss, 'warning').includes('text-safe-zone'));
}
{
  const iss = R.checkCreative(base({ textBoxes: [{ label: 'LOW', x: 300, y: 1500, w: 480, h: 100 }] }));
  check('text in 9:16 bottom 35% -> warning text-safe-zone', kinds(iss, 'warning').includes('text-safe-zone'));
}
{
  const iss = R.checkCreative(base({ preset: ONE_ONE, textBoxes: [{ label: 'SQ', x: 300, y: 300, w: 480, h: 100 }] }));
  check('centred text on 1:1 -> no placement issue', !iss.some((i) => i.kind === 'text-safe-zone' || i.kind === 'text-cutoff'));
}
{
  const iss = R.checkCreative(base({ textBoxes: [{ label: 'EMPTY', x: 0, y: 0, w: 0, h: 0 }] }));
  check('zero-size measured box is ignored', !iss.some((i) => i.kind === 'text-cutoff' || i.kind === 'text-safe-zone'));
}

// ── Images ────────────────────────────────────────────────────────────────
{
  const iss = R.checkCreative(base({ images: [] }));
  check('no images -> error image-missing', iss.some((i) => i.kind === 'image-missing' && i.severity === 'error'));
}
{
  const iss = R.checkCreative(base({ images: [{ url: 'x', width: 0, height: 0, failed: true }] }));
  check('failed image -> error image-missing', iss.some((i) => i.id === 'image-missing:img-1' && i.severity === 'error'));
}
{
  const iss = R.checkCreative(base({ images: [{ url: 'x', width: 200, height: 200 }] }));
  check('200x200 image -> error image-unsuitable (too small)', iss.some((i) => i.kind === 'image-unsuitable' && i.severity === 'error'));
}
{
  const iss = R.checkCreative(base({ images: [{ url: 'x', width: 3000, height: 600 }] }));
  check('5:1 image -> warning image-unsuitable (heavy crop)', iss.some((i) => i.kind === 'image-unsuitable' && i.severity === 'warning'));
}
{
  const iss = R.checkCreative(base({ images: [{ url: 'x', width: 600, height: 900 }] }));
  check('600x900 on 9:16 -> warning image-lowres (upscale > 2x)', iss.some((i) => i.kind === 'image-lowres'));
}
{
  const iss = R.checkCreative(base({ images: [{ url: 'x', width: 1080, height: 1920 }] }));
  check('1080x1920 on 9:16 -> no image issues', !iss.some((i) => i.kind.startsWith('image')));
}
{
  const iss = R.checkCreative(base({ images: [{ url: 'x', width: 0, height: 0 }] }));
  check('image still loading -> skipped, not reported', !iss.some((i) => i.kind.startsWith('image')));
}

// ── Logo ──────────────────────────────────────────────────────────────────
{
  const iss = R.checkCreative(base({ toggles: { ...allOn, logo: true }, logo: null }));
  check('logo on with no logo -> warning logo-missing', iss.some((i) => i.kind === 'logo-missing' && i.severity === 'warning'));
}
{
  const iss = R.checkCreative(base({ toggles: { ...allOn, logo: true }, logo: { url: 'l', width: 300, height: 100 } }));
  check('100px-tall logo shown at ~157px -> warning logo-lowres', iss.some((i) => i.kind === 'logo-lowres'));
}
{
  const iss = R.checkCreative(base({ toggles: { ...allOn, logo: true }, logo: { url: 'l', width: 385, height: 219 } }));
  check('219px-tall logo -> no logo issue', !iss.some((i) => i.kind.startsWith('logo')));
}

// ── Ordering, summary, classification ─────────────────────────────────────
{
  const iss = R.checkCreative(base({ images: [], copy: { brandName: '', shout: '', headline: '', ctaText: '' }, textBoxes: [{ label: 'W', x: 1000, y: 900, w: 300, h: 80 }] }));
  const rank = { error: 0, warning: 1, info: 2 };
  const sorted = iss.every((x, i) => i === 0 || rank[iss[i - 1].severity] <= rank[x.severity]);
  check('issues sorted errors first', sorted);
  const s = R.summarize(iss);
  check('summary counts match list', s.errors + s.warnings + s.info === iss.length, JSON.stringify(s));
}
{
  check('classifyBox: centred = ok', R.classifyBox({ label: '', x: 300, y: 900, w: 480, h: 100 }, NINE_16) === 'ok');
  check('classifyBox: off-frame = cutoff', R.classifyBox({ label: '', x: -20, y: 900, w: 480, h: 100 }, NINE_16) === 'cutoff');
  check('classifyBox: top band = safe-zone', R.classifyBox({ label: '', x: 300, y: 20, w: 480, h: 60 }, NINE_16) === 'safe-zone');
}

// ── Fingerprint ───────────────────────────────────────────────────────────
{
  const a = { copy: okCopy, images: ['a', 'b'], preset: '9:16' };
  const b = { copy: { ...okCopy }, images: ['a', 'b'], preset: '9:16' };
  const c = { copy: { ...okCopy, headline: 'Changed' }, images: ['a', 'b'], preset: '9:16' };
  const d = { copy: okCopy, images: ['b', 'a'], preset: '9:16' };
  check('fingerprint stable for equal content', R.creativeFingerprint(a) === R.creativeFingerprint(b));
  check('fingerprint changes on copy edit', R.creativeFingerprint(a) !== R.creativeFingerprint(c));
  check('fingerprint changes on image reorder', R.creativeFingerprint(a) !== R.creativeFingerprint(d));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
