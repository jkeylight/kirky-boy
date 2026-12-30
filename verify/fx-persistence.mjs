// Cinematic FX install and persistence across a real browser restart (brief §7). Needs dev server :5173.
// Two browser launches share one profile: launch 1 installs, toggles and closes; launch 2 is the restart.
// Fixture: verify/fixtures/tm-full-pack.json (a Template Maker export, 55 style · 50 typography · 27 FX).
// Run: node verify/fx-persistence.mjs
import { chromium } from '/home/user/my-hook/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = 'http://localhost:5173/';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(HERE, 'fixtures', 'tm-full-pack.json');
const TAMPERED = '/tmp/kb/fx-tampered-pack.json';
const PROFILE = '/tmp/kb/fx-profile';
const BIN = '/home/user/my-hook/node_modules/.remotion/chrome-headless-shell/158.0.8127.2-remotion-v3/linux64/chrome-headless-shell-linux64/chrome-headless-shell';
const OUT = path.join(HERE, 'results', 'fx-persistence.txt');
fs.rmSync(PROFILE, { recursive: true, force: true });

const lines = [];
let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  const line = `${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${String(detail).slice(0, 220)}]` : ''}`;
  lines.push(line); console.log(line);
};
const launch = () => chromium.launchPersistentContext(PROFILE, { executablePath: BIN, args: ['--no-sandbox', '--disable-gpu'], viewport: { width: 1568, height: 872 } });
const storage = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const count = async (page, key) => { const raw = await storage(page, key); return raw ? JSON.parse(raw).length : 0; };
const fileInput = 'input[type="file"][accept="application/json,.json"]';

// Tampered copy: one name edited, so packHash no longer matches.
fs.writeFileSync(TAMPERED, fs.readFileSync(FIXTURE, 'utf8').replace(/"name": "([^"]+)"/, '"name": "EDITED"'));

// ── Launch 1: install, reject tampered, reinstall (dedupe), turn one FX on ──
{
  const ctx = await launch();
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  await page.goto(APP, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  check('launch 1: starts with no installed FX', (await count(page, 'kirkyboy.installedFx')) === 0);

  await page.setInputFiles(fileInput, FIXTURE);
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem('kirkyboy.installedFx') || '[]')).length > 0, null, { timeout: 15000 });
  check('install: 27 FX stored in localStorage', (await count(page, 'kirkyboy.installedFx')) === 27, await count(page, 'kirkyboy.installedFx'));
  check('install: 55 imported style templates stored', (await count(page, 'kirkyboy.installedStyles')) === 55);
  check('install: 50 imported typography templates stored', (await count(page, 'kirkyboy.installedTypography')) === 50);
  check('install: header shows 27 FX installed', await page.locator('.fx-row').count() === 27, await page.locator('.fx-row').count());
  const typoOptions = await page.locator('select option', { hasText: 'Typography presets' }).count();
  check('picker: typography presets select is shown', typoOptions === 1);
  const fadeRise = await page.locator('select option').filter({ hasText: 'Fade Rise' }).count();
  check('picker: built-in typography (Fade Rise) is listed', fadeRise >= 1, fadeRise);

  // Tampered pack: must be rejected, installed FX unchanged
  const before = await storage(page, 'kirkyboy.installedFx');
  await page.setInputFiles(fileInput, TAMPERED);
  await page.waitForTimeout(1500);
  check('tampered pack: installed FX unchanged after rejection', (await storage(page, 'kirkyboy.installedFx')) === before);
  check('tampered pack: the app shows the packHash error', (await page.getByText('does not match the pack contents').count()) >= 1);

  // Reinstall the same pack: everything is a duplicate, nothing is added
  await page.setInputFiles(fileInput, FIXTURE);
  await page.waitForTimeout(2500);
  check('reinstall: still 27 FX (no duplicates)', (await count(page, 'kirkyboy.installedFx')) === 27, await count(page, 'kirkyboy.installedFx'));
  check('reinstall: still 55 style templates (no duplicates)', (await count(page, 'kirkyboy.installedStyles')) === 55);

  // Turn one FX on
  const row = page.locator('.fx-row').filter({ has: page.locator('input:not([disabled])') }).first();
  const fxName = (await row.locator('.fx-name').textContent())?.trim();
  await row.locator('input').check();
  await page.waitForTimeout(300);
  const activeRaw = await storage(page, 'kirkyboy.activeFx');
  check('toggle: active FX id saved', !!activeRaw && activeRaw.length > 2, activeRaw);
  check('toggle: header reads 1 on', (await page.locator('text=Cinematic FX · 1 on').count()) === 1, fxName);
  await ctx.close();
}

// ── Launch 2: browser restart on the same profile ──
{
  const ctx = await launch();
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  await page.goto(APP, { waitUntil: 'networkidle' });
  await page.waitForSelector('.fx-row', { timeout: 15000 });
  check('restart: 27 FX still installed', (await page.locator('.fx-row').count()) === 27);
  check('restart: the FX that was on is still on', (await page.locator('text=Cinematic FX · 1 on').count()) === 1);
  check('restart: checked FX count is 1', (await page.locator('.fx-row input:checked').count()) === 1);
  check('restart: installed styles survive (55)', (await count(page, 'kirkyboy.installedStyles')) === 55);

  // Missing FX: an active id that is not installed is ignored without breaking the page
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('kirkyboy.activeFx') || '[]');
    localStorage.setItem('kirkyboy.activeFx', JSON.stringify([...raw, 'fx/none/missing-one']));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.fx-row', { timeout: 15000 });
  check('missing FX: page still renders with 1 FX on', (await page.locator('text=Cinematic FX · 1 on').count()) === 1);
  await ctx.close();
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
lines.push(`\n${pass} passed, ${fail} failed`);
fs.writeFileSync(OUT, lines.join('\n') + '\n');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
