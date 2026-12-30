// Typography presets in the browser (Phase 6 follow-up). Needs dev server :5173.
//  - picker: built-in and imported presets listed together; motion labels on PARTIAL/UNSUPPORTED presets
//  - choosing a preset changes the preview's headline (text-transform and line height), measured by diff against the state before
//  - clicking a motion pill clears the preset, and the headline goes back to its previous style
//  - node part: resolveLayout maps all 34 undrawn layouts to a drawn layout; unknown names fall back to editorial-kenburns
// Run: node verify/typography-picker.mjs   -> verify/results/typography-picker.txt
import { chromium } from '/home/user/my-hook/node_modules/playwright-core/index.mjs';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = 'http://localhost:5173/';
const FIXTURE = path.join(APP_DIR, 'verify', 'fixtures', 'tm-full-pack.json');
const PROFILE = '/tmp/kb/typo-profile';
const BIN = '/home/user/my-hook/node_modules/.remotion/chrome-headless-shell/158.0.8127.2-remotion-v3/linux64/chrome-headless-shell-linux64/chrome-headless-shell';
const OUT = path.join(APP_DIR, 'verify', 'results', 'typography-picker.txt');
fs.rmSync(PROFILE, { recursive: true, force: true });

const lines = [];
let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  const line = `${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${String(detail).slice(0, 240)}]` : ''}`;
  lines.push(line); console.log(line);
};

// ── node part: layout mapping through the real module ──
{
  const dir = mkdtempSync(path.join(tmpdir(), 'kb-layout-'));
  const out = path.join(dir, 'scene.mjs');
  execFileSync(path.join(APP_DIR, 'node_modules/.bin/esbuild'), [path.join(APP_DIR, 'src/scene/KirkyScene.tsx'), '--bundle', '--format=esm', '--platform=node', '--jsx=automatic', `--outfile=${out}`, '--log-level=error'], { cwd: APP_DIR });
  const M = await import(pathToFileURL(out).href);
  const aliases = Object.keys(M.LAYOUT_ALIAS);
  const known = new Set(M.KNOWN_LAYOUTS);
  check('LAYOUT_ALIAS has 34 entries', aliases.length === 34, `count=${aliases.length}`);
  check('every alias target is a drawn layout', aliases.every((k) => known.has(M.LAYOUT_ALIAS[k])));
  check('every undrawn layout from the matrix maps to a drawn layout', aliases.every((k) => known.has(M.resolveLayout(k))));
  check('drawn layouts are unchanged', M.KNOWN_LAYOUTS.every((k) => M.resolveLayout(k) === k));
  check('unknown layout falls back to editorial-kenburns', M.resolveLayout('nonsense-layout') === 'editorial-kenburns');
  check('split-h resolves to split-screen', M.resolveLayout('split-h') === 'split-screen');
  fs.rmSync(dir, { recursive: true, force: true });
}

const ctx = await chromium.launchPersistentContext(PROFILE, { executablePath: BIN, args: ['--no-sandbox', '--disable-gpu'], viewport: { width: 1568, height: 872 } });
const page = ctx.pages()[0] ?? (await ctx.newPage());
await page.goto(APP, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.setInputFiles('input[type="file"][accept="application/json,.json"]', FIXTURE);
await page.waitForFunction(() => (JSON.parse(localStorage.getItem('kirkyboy.installedTypography') || '[]')).length > 0, null, { timeout: 15000 });

// Pause the live preview: its copy and cuts change with time, so snapshots must be taken at one moment
const playBtn = page.locator('.play-btn');
if ((await playBtn.count()) > 0 && (await playBtn.first().textContent())?.includes('⏸')) await playBtn.first().click();
await page.waitForTimeout(300);
const presetSelect = page.locator('select', { has: page.locator('option', { hasText: 'Typography presets' }) });
check('picker: one presets select is shown', (await presetSelect.count()) === 1);
const optionTexts = await presetSelect.locator('option').allTextContents();
check('picker: built-in presets listed (Fade Rise, Punch)', optionTexts.some((t) => t.includes('Fade Rise')) && optionTexts.some((t) => t.includes('Punch')));
check('picker: imported presets listed with (imported)', optionTexts.some((t) => t.includes('(imported)')), optionTexts.filter((t) => t.includes('(imported)')).length);
check('picker: motion labels present (partial and not drawn)', optionTexts.some((t) => t.includes('partial motion')) && optionTexts.some((t) => t.includes('motion not drawn')));

// Snapshot of leaf text elements in the preview: computed text-transform and line height
const snap = () => page.evaluate(() => {
  const root = document.querySelector('[data-kb-scene]');
  if (!root) return { layout: null, leaves: [] };
  const leaves = [...root.querySelectorAll('div,span')].filter((el) => el.children.length === 0 && el.textContent.trim().length > 3).map((el) => {
    const cs = getComputedStyle(el);
    return { text: el.textContent.trim().slice(0, 40), tt: cs.textTransform, lh: cs.lineHeight, ls: cs.letterSpacing };
  });
  return { layout: root.getAttribute('data-scene-layout'), leaves };
});
const before = await snap();
check('preview: scene root found', before.leaves.length > 0, `layout=${before.layout} leaves=${before.leaves.length}`);

// Choose a built-in preset with uppercase true and a line height other than the default (Punch: 800 weight, 1.05 line height)
const punch = presetSelect.locator('option', { hasText: 'Punch' }).first();
const punchValue = await punch.getAttribute('value');
await presetSelect.selectOption(punchValue);
await page.waitForTimeout(800);
const afterPreset = await snap();
// Match leaves by text (the preview keeps playing, so list order can shift). The copy under the playhead can differ
// between runs, so the check is: the same text gets a different case, tracking or line height after the preset.
const byText = (leaves) => new Map(leaves.map((l) => [l.text, l]));
const beforeMap = byText(before.leaves);
const afterMap = byText(afterPreset.leaves);
const styleChanged = [...beforeMap.keys()].filter((k) => afterMap.has(k)).filter((k) => {
  const a = beforeMap.get(k);
  const b = afterMap.get(k);
  return a.tt !== b.tt || a.lh !== b.lh || a.ls !== b.ls;
});
check('preset: headline style changes (case, tracking or line height)', styleChanged.length > 0, styleChanged.map((k) => k.slice(0, 24)).join(' | ') || 'no matching text');
const pillStatus = await page.locator('.cat-pill', { hasText: 'Punch' }).first().getAttribute('class');
check('preset: the matching motion pill (Punch) is active', /active/.test(pillStatus ?? ''), pillStatus);

// Clicking a motion pill clears the preset: the headline returns to its earlier case and line height
await page.locator('.cat-pill', { hasText: 'Fade Rise' }).first().click();
await page.waitForTimeout(800);
const afterPill = await snap();
const pillMap = byText(afterPill.leaves);
const back = [...beforeMap.keys()].filter((k) => pillMap.has(k)).every((k) => beforeMap.get(k).tt === pillMap.get(k).tt && beforeMap.get(k).lh === pillMap.get(k).lh);
const diffs = [...beforeMap.keys()].filter((k) => pillMap.has(k)).map((k) => ({ k: k.slice(0, 20), before: [beforeMap.get(k).tt, beforeMap.get(k).lh], after: [pillMap.get(k).tt, pillMap.get(k).lh] }));
check('pill click: the same headline text is back to its earlier style', back && diffs.length > 0, JSON.stringify(diffs));

await ctx.close();

fs.mkdirSync(path.dirname(OUT), { recursive: true });
lines.push(`\n${pass} passed, ${fail} failed`);
fs.writeFileSync(OUT, lines.join('\n') + '\n');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
