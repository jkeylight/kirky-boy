// Batch export and per-format framing (Phase 5), end to end in headless Chromium.
// Checks: framing reaches the preview, framing changes only their own format's approval, the batch is
// blocked until every selected format is approved, and (unless SKIP_RENDER=1) the batch renders
// 9:16, 4:5 and 1:1 one at a time, each with its own framing, and each MP4 has the right size.
// Needs: dev server :5173, API :5174, network (scrape). A full run takes about 15–25 minutes.
// Run: node verify/format-flow.mjs [outDir]    (SKIP_RENDER=1 for the fast checks only)
import { chromium } from '/home/user/my-hook/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const APP = 'http://localhost:5173/';
const SITE = 'https://empathy-studio.vercel.app/';
const OUT = process.argv[2] ?? '/tmp/kb/format-flow';
const PROFILE = '/tmp/kb/format-profile';
const FIX = new URL('./fixtures', import.meta.url).pathname;
const FFPROBE = '/home/user/kirkyboy-app/node_modules/@remotion/compositor-linux-x64-gnu/ffprobe';
const BIN = '/home/user/my-hook/node_modules/.remotion/chrome-headless-shell/158.0.8127.2-remotion-v3/linux64/chrome-headless-shell-linux64/chrome-headless-shell';
const SKIP_RENDER = process.env.SKIP_RENDER === '1';
fs.rmSync(PROFILE, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, cond, detail = '') => {
  results.push({ name, pass: Boolean(cond), detail: String(detail).slice(0, 200) });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${String(detail).slice(0, 160)}]` : ''}`);
};

const context = await chromium.launchPersistentContext(PROFILE, {
  executablePath: BIN,
  args: ['--no-sandbox', '--disable-gpu'],
  viewport: { width: 1568, height: 872 },
  acceptDownloads: true,
});
const page = context.pages()[0] ?? (await context.newPage());
const downloads = [];
page.on('download', (d) => downloads.push(d.saveAs(`${OUT}/${d.suggestedFilename()}`).then(() => d.suggestedFilename())));
const jsErrors = [];
const exportRequests = [];
page.on('pageerror', (e) => jsErrors.push(String(e)));
page.on('dialog', (d) => d.accept());
page.on('request', (r) => {
  if (r.method() === 'POST' && r.url().includes('/api/export')) {
    try { const b = JSON.parse(r.postData() || '{}'); exportRequests.push({ presetId: b.presetId, framing: b.framing, fps: b.fps, durationSec: b.durationSec }); } catch { /* ignore */ }
  }
});

const sizeBtn = (id) => page.locator('.preset-grid').first().locator('.preset-btn').filter({ has: page.locator('.preset-ratio', { hasText: new RegExp(`^${id.replace(':', '\\:')}$`) }) });
const setRangeEl = (loc, value) =>
  loc.evaluate((el, v) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
const studio = async () => { await page.locator('.mode-tab', { hasText: 'Studio' }).click(); await page.waitForTimeout(300); };
const review = async () => { await page.locator('.mode-tab', { hasText: 'Review' }).click(); await page.waitForSelector('.review-workspace', { timeout: 10000 }); await page.waitForTimeout(300); };
const approvalText = async () => (await page.locator('.review-approval').innerText().catch(() => '')).trim();
const approveCurrent = async () => {
  const ack = page.locator('.review-approval').locator('..').locator('input[type=checkbox]');
  if (await ack.count()) await ack.first().check();
  await page.getByRole('button', { name: 'Approve creative' }).click();
  await page.waitForTimeout(300);
};
const batchButton = () => page.getByRole('button', { name: /^(Render \d+ formats?|Rendering…)$/ });
const batchToggle = (id) => page.locator('.fmt-panel').nth(1).locator('.preset-btn').filter({ has: page.locator('.preset-ratio', { hasText: new RegExp(`^${id.replace(':', '\\:')}$`) }) });

// ── Setup: scrape, brand, uploads, 5 s / 30 fps (fingerprint inputs, so set before any approval) ──
await page.goto(APP, { waitUntil: 'networkidle', timeout: 60000 });
await page.locator('input[placeholder="https://your-site.com"]').first().fill(SITE);
await page.getByRole('button', { name: 'Scrape', exact: true }).click();
await page.waitForSelector('.review-workspace', { timeout: 90000 });
await page.waitForFunction(() => document.querySelectorAll('.review-thumb').length > 0, null, { timeout: 60000 });
await page.locator('.review-workspace input[placeholder="Brand name"]').fill('Format Test Brand');
const fileInputs = page.locator('.review-workspace input[type=file]');
await fileInputs.nth((await fileInputs.count()) - 2).setInputFiles([`${FIX}/projects/photo1.jpg`, `${FIX}/projects/photo2.jpg`]);
await page.waitForTimeout(500);
await fileInputs.last().setInputFiles(`${FIX}/projects/logo.png`);
await page.waitForTimeout(700);
await studio();
await page.getByRole('button', { name: '30 fps', exact: true }).click();
await setRangeEl(page.locator('input[type=range][min="5"][max="30"]'), 5);
await page.waitForTimeout(300);

// ── 1. Framing reaches the preview, and is per format ──
await sizeBtn('9:16').click();
await setRangeEl(page.locator('.fmt-panel').first().locator('input[type=range]').nth(0), 1.3);
await page.waitForTimeout(400);
const zoomText = await page.locator('.fmt-panel').first().innerText();
check('framing: zoom 1.30× shown for 9:16', zoomText.includes('1.30×'), zoomText.slice(0, 80));
const previewZoomed = await page.evaluate(() => [...document.querySelectorAll('img')].some((i) => (i.style.transform || '').includes('scale(1.3)')));
check('framing: preview image gets scale(1.3) for 9:16', previewZoomed);
await sizeBtn('4:5').click();
await page.waitForTimeout(300);
const zoomFor45 = await page.locator('.fmt-panel').first().innerText();
check('framing: 4:5 keeps its own framing (1.00×)', zoomFor45.includes('1.00×'), zoomFor45.slice(0, 80));
const previewUnzoomed = await page.evaluate(() => ![...document.querySelectorAll('img')].some((i) => (i.style.transform || '').includes('scale(1.3)')));
check('framing: 4:5 preview is not zoomed by 9:16 framing', previewUnzoomed);

// ── 2. Approval is per format; framing change does not revoke another format ──
await review();
check('approval: 4:5 not approved yet', /Not approved/.test(await approvalText()), await approvalText());
await studio();
await sizeBtn('9:16').click();
await review();
await approveCurrent();
check('approval: 9:16 approved (with its framing)', /Approved/.test(await approvalText()), await approvalText());
await studio();
await sizeBtn('4:5').click();
await setRangeEl(page.locator('.fmt-panel').first().locator('input[type=range]').nth(1), 5);
await page.waitForTimeout(300);
await sizeBtn('9:16').click();
await review();
check('approval: 4:5 framing change leaves 9:16 approved', /Approved/.test(await approvalText()), await approvalText());

// ── 3. Batch is blocked until every selected format is approved ──
await studio();
await batchToggle('4:5').click();
await page.waitForTimeout(200);
check('batch: blocked while 4:5 is selected but not approved', await batchButton().isDisabled(), await batchButton().innerText().catch(() => 'n/a'));
await batchToggle('4:5').click(); // deselect

// approve 4:5 and 1:1
await sizeBtn('4:5').click();
await review();
await approveCurrent();
check('approval: 4:5 approved', /Approved/.test(await approvalText()), await approvalText());
await studio();
await sizeBtn('1:1').click();
await review();
await approveCurrent();
check('approval: 1:1 approved', /Approved/.test(await approvalText()), await approvalText());
await studio();

await batchToggle('4:5').click();
await batchToggle('1:1').click();
await page.waitForTimeout(300);
check('batch: all three selected and approved, button enabled', (await batchButton().innerText()).includes('Render 3 formats') && await batchButton().isEnabled(), await batchButton().innerText().catch(() => 'n/a'));

// A copy edit changes every format's fingerprint, so the batch must be blocked until the copy is approved again.
// The brand field lives in the Review workspace.
await review();
await page.locator('.review-workspace input[placeholder="Brand name"]').fill('Format Test Brand 2');
await page.waitForTimeout(300);
await studio();
check('batch: a copy edit blocks the batch again', await batchButton().isDisabled(), await batchButton().innerText().catch(() => 'n/a'));
// Restore the exact copy. Each format's approval was for this exact creative, so the batch should unlock again.
await review();
await page.locator('.review-workspace input[placeholder="Brand name"]').fill('Format Test Brand');
await page.waitForTimeout(300);
await studio();
const restored = await batchButton().isEnabled().catch(() => false);
check('batch: restoring the exact copy unlocks the batch again', restored, await batchButton().innerText().catch(() => 'n/a'));

if (!SKIP_RENDER) {
  // The live preview animates on every load. Pause it so the render gets the CPU (the Remotion render shares this host).
  await studio();
  const playBtn = page.locator('.play-btn').first();
  if ((await playBtn.innerText()).includes('⏸')) await playBtn.click();
  await page.waitForTimeout(300);
  const selectedCount = await page.locator('.fmt-panel').nth(1).locator('.preset-btn.active').count();
  check('render: exactly three formats selected before the batch', selectedCount === 3, `selected=${selectedCount}`);
  await batchButton().click();
  const t0 = Date.now();
  await page.waitForFunction(() => {
    const items = [...document.querySelectorAll('.fmt-status li')];
    return items.length === 3 && items.every((li) => /· (done|error) ·/.test(li.textContent || ''));
  }, null, { timeout: 5400000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const statuses = await page.locator('.fmt-status li').allInnerTexts();
  check('render: three formats reported', statuses.length === 3, statuses.join(' | '));
  check('render: every format done (no errors)', statuses.length === 3 && statuses.every((s) => / · done · /.test(s)), statuses.join(' | '));
  check('render: took ' + Math.round((Date.now() - t0) / 1000) + ' s', true);
  const seen = exportRequests.map((r) => r.presetId);
  const last3 = seen.slice(-3);
  check('render: requests one format at a time in order 9:16, 4:5, 1:1', JSON.stringify(last3) === JSON.stringify(['9:16', '4:5', '1:1']), JSON.stringify(seen));
  const reqs = exportRequests.slice(-3);
  const req916 = reqs.find((r) => r.presetId === '9:16');
  check('render: 9:16 request carries its framing (zoom 1.3)', req916 && req916.framing && req916.framing.zoom === 1.3, JSON.stringify(req916?.framing));
  const req45 = reqs.find((r) => r.presetId === '4:5');
  check('render: 4:5 request carries its own framing (pan X 5, zoom 1)', req45 && req45.framing && req45.framing.x === 5 && req45.framing.zoom === 1, JSON.stringify(req45?.framing));
  const req11 = reqs.find((r) => r.presetId === '1:1');
  check('render: 1:1 request carries the default framing', req11 && req11.framing && req11.framing.zoom === 1 && req11.framing.x === 0 && req11.framing.y === 0, JSON.stringify(req11?.framing));
  // Downloaded files: each MP4 must be its own size, not a resize of the 9:16 output.
  const files = fs.readdirSync(OUT).filter((f) => f.endsWith('.mp4'));
  check('render: three MP4 files downloaded', files.length === 3, files.join(', '));
  for (const f of files) {
    const probe = execFileSync(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,width,height,r_frame_rate:format=duration', '-of', 'csv=p=0', `${OUT}/${f}`]).toString().trim();
    const want = f.includes('9x16') ? '1080,1920' : f.includes('4x5') ? '1080,1350' : f.includes('1x1') ? '1080,1080' : '?';
    check(`file: ${f} is ${want}, H.264, 30 fps, 5 s`, probe.includes(`h264,${want}`) && /30\/1/.test(probe) && /5\.0/.test(probe), probe.replace(/\n/g, ' | '));
  }
}

await Promise.all(downloads);
check('no JS page errors', jsErrors.length === 0, jsErrors.join(' | '));
const passed = results.filter((r) => r.pass).length;
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ passed, total: results.length, results, jsErrors, exportRequests }, null, 2));
console.log(`\n${passed}/${results.length} passed`);
await context.close();
process.exit(passed === results.length ? 0 : 1);
