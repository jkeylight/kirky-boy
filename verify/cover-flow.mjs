// Reel cover (Phase 4), end to end in headless Chromium with a persistent profile.
// Scrape and approve, pick a frame from a completed MP4, check the 3:4 crop and the exported PNG size,
// replace the cover and check approval is unchanged and no render was started, then save, restart,
// reopen the project and check the cover is back.
// Needs: dev server :5173, API :5174 (for the scrape), network, fixtures in verify/fixtures.
// Run: node verify/cover-flow.mjs [outDir]
import { chromium } from '/home/user/my-hook/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const APP = 'http://localhost:5173/';
const SITE = 'https://empathy-studio.vercel.app/';
const OUT = process.argv[2] ?? '/tmp/kb/cover-flow';
const PROFILE = '/tmp/kb/cover-profile';
const FIX = new URL('./fixtures', import.meta.url).pathname;
const BIN = '/home/user/my-hook/node_modules/.remotion/chrome-headless-shell/158.0.8127.2-remotion-v3/linux64/chrome-headless-shell-linux64/chrome-headless-shell';
fs.rmSync(PROFILE, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, cond, detail = '') => {
  results.push({ name, pass: Boolean(cond), detail: String(detail).slice(0, 200) });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${String(detail).slice(0, 160)}]` : ''}`);
};
const launch = () =>
  chromium.launchPersistentContext(PROFILE, {
    executablePath: BIN,
    args: ['--no-sandbox', '--disable-gpu'],
    viewport: { width: 1568, height: 872 },
    acceptDownloads: true,
  });
const jsErrors = [];
let exportPosts = 0;
const hook = (p) => {
  p.on('pageerror', (e) => jsErrors.push(String(e)));
  p.on('dialog', (d) => d.accept());
  p.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/api/export')) exportPosts += 1; });
};
// Set a range input through React's value setter, so React sees the change.
const setRange = (page, value) =>
  page.evaluate((v) => {
    const el = document.querySelector('.cover-scrub input[type=range]');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
const pngSize = (file) => {
  const b = fs.readFileSync(file);
  const sig = b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
  return { sig, w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};
const openTab = async (page, label) => {
  await page.locator('.mode-tab', { hasText: label }).click();
  await page.waitForTimeout(300);
};

// ── Session 1 ─────────────────────────────────────────────────────────────
let context = await launch();
let page = context.pages()[0] ?? (await context.newPage());
hook(page);
await page.goto(APP, { waitUntil: 'networkidle', timeout: 60000 });
await page.locator('input[placeholder="https://your-site.com"]').first().fill(SITE);
await page.getByRole('button', { name: 'Scrape', exact: true }).click();
await page.waitForSelector('.review-workspace', { timeout: 90000 });
await page.waitForFunction(() => document.querySelectorAll('.review-thumb').length > 0, null, { timeout: 60000 });
await page.locator('.review-workspace input[placeholder="Brand name"]').fill('Cover Test Brand');
const fileInputs = page.locator('.review-workspace input[type=file]');
await fileInputs.nth((await fileInputs.count()) - 2).setInputFiles([`${FIX}/projects/photo1.jpg`, `${FIX}/projects/photo2.jpg`]);
await page.waitForTimeout(500);
await fileInputs.last().setInputFiles(`${FIX}/projects/logo.png`);
await page.waitForTimeout(700);
const ackBox = page.locator('.review-approval').locator('..').locator('input[type=checkbox]');
if (await ackBox.count()) await ackBox.first().check();
await page.getByRole('button', { name: 'Approve creative' }).click();
await page.waitForTimeout(300);
const approvedBefore = /Approved/.test(await page.locator('.review-approval').innerText());
check('approval: creative approved before cover work', approvedBefore);

// Cover tab, empty state.
await openTab(page, 'Cover');
check('cover: tab opens with no video yet', (await page.locator('.cover-stage').innerText()).includes('No video yet'));
check('cover: "Use last render" disabled before any render', await page.getByRole('button', { name: 'Use last render' }).isDisabled());

// Upload the completed MP4 as the source (the render path is covered by project-flow.mjs).
await page.locator('.cover-stage input[type=file]').setInputFiles(`${FIX}/cover/completed-9x16-5s.mp4`);
await page.waitForFunction(() => Number(document.querySelector('.cover-scrub input[type=range]')?.max) > 0, null, { timeout: 30000 });
const duration = Number(await page.locator('.cover-scrub input[type=range]').getAttribute('max'));
check('cover: MP4 loads and reports a duration', Math.abs(duration - 5) < 0.2, `duration=${duration}`);

// Crop overlay for a 1080×1920 source: full width, 75% height (3:4 inside 9:16), 12.5% top.
const crop = await page.locator('.cover-crop').evaluate((el) => ({ top: el.style.top, height: el.style.height, width: el.style.width }));
check('crop: 3:4 overlay inside 9:16 (height 75%, top 12.5%)', crop.height === '75%' && crop.top === '12.5%' && crop.width === '100%', JSON.stringify(crop));
check('crop: dashed safe boundary is drawn', (await page.locator('.cover-crop > div').count()) === 1);

// Pick a frame and set it as the cover.
await setRange(page, 2);
await page.waitForTimeout(400);
check('scrub: timecode follows the slider', (await page.locator('.timecode').innerText()).startsWith('2.00 s'), await page.locator('.timecode').innerText());
await page.getByRole('button', { name: 'Use this frame as cover', exact: true }).click();
await page.waitForFunction(() => document.querySelector('.cover-preview img'), null, { timeout: 60000 });
await page.waitForFunction(() => { const i = document.querySelector('.cover-preview img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 30000 });
const preview = await page.locator('.cover-preview img').evaluate((i) => ({ w: i.naturalWidth, h: i.naturalHeight }));
check('preview: cover is 1080×1440 (3:4)', preview.w === 1080 && preview.h === 1440, JSON.stringify(preview));
check('preview: status says the frame was set at 2.00 s', (await page.locator('.cover-stage').innerText()).includes('Set the cover at 2.00 s'));

// Export the cover as a PNG.
const dl1 = page.waitForEvent('download', { timeout: 30000 });
await page.getByRole('button', { name: 'Export cover (.png)', exact: true }).click();
const d1 = await dl1;
const png1 = `${OUT}/${d1.suggestedFilename()}`;
await d1.saveAs(png1);
const s1 = pngSize(png1);
check('export: file is a PNG', s1.sig, d1.suggestedFilename());
check('export: PNG is 1080×1440', s1.w === 1080 && s1.h === 1440, JSON.stringify(s1));

// Replace the cover at another frame. Approval must stay, and no render must start.
await openTab(page, 'Cover');
await setRange(page, 3.6); // slider step is 0.04; 3.5 would snap to 3.52
await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Replace cover with this frame', exact: true }).click();
try {
  await page.waitForFunction(() => (document.querySelector('.cover-stage')?.innerText ?? '').includes('Replaced the cover at 3.60 s'), null, { timeout: 60000 });
} catch (err) {
  console.log('DEBUG replace stage text:', JSON.stringify(await page.locator('.cover-stage').innerText()));
  console.log('DEBUG timecode:', await page.locator('.timecode').innerText());
  await page.screenshot({ path: `${OUT}/replace-timeout.png` });
  throw err;
}
check('replace: status confirms the new frame and approval unchanged', (await page.locator('.cover-stage').innerText()).includes('approval is unchanged'));
check('replace: cover-stage still says approved', (await page.locator('.cover-stage').innerText()).includes('Render approval: approved'));
await openTab(page, 'Review');
check('replace: creative stays approved after replacing the cover', /Approved/.test(await page.locator('.review-approval').innerText()));
check('replace: no export/render request was sent', exportPosts === 0, `posts=${exportPosts}`);

// Save the project with the cover, then restart the browser on the same profile.
await page.getByTitle('Saved projects').click();
await page.waitForSelector('.proj-panel');
await page.locator('.proj-save input').fill('Cover Project');
await page.getByRole('button', { name: 'Save as new', exact: true }).click();
await page.waitForFunction(() => /Saved "Cover Project"/.test(document.querySelector('.proj-panel')?.innerText ?? ''), null, { timeout: 60000 });
await page.getByRole('button', { name: 'Close', exact: true }).click();
await context.close();

// ── Session 2 (restart) ───────────────────────────────────────────────────
context = await launch();
page = context.pages()[0] ?? (await context.newPage());
hook(page);
await page.goto(APP, { waitUntil: 'networkidle', timeout: 60000 });
await page.getByTitle('Saved projects').click();
await page.waitForSelector('.proj-panel');
await page.waitForTimeout(300);
await page.locator('.proj-row').filter({ hasText: 'Cover Project' }).getByRole('button', { name: 'Open', exact: true }).click();
await page.waitForFunction(() => !document.querySelector('.proj-panel'), null, { timeout: 60000 });
await page.waitForTimeout(600);
await openTab(page, 'Cover');
await page.waitForFunction(() => document.querySelector('.cover-preview img'), null, { timeout: 30000 });
await page.waitForFunction(() => { const i = document.querySelector('.cover-preview img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 30000 });
const reopened = await page.locator('.cover-preview img').evaluate((i) => ({ w: i.naturalWidth, h: i.naturalHeight }));
check('persist: cover restored after restart and reopen', reopened.w === 1080 && reopened.h === 1440, JSON.stringify(reopened));
check('persist: restored cover is the replaced frame (3.60 s)', (await page.locator('.cover-col').nth(1).innerText()).includes('frame at 3.60 s'), await page.locator('.cover-col').nth(1).innerText());
await openTab(page, 'Review');
await page.waitForSelector('.review-approval', { timeout: 10000 });
check('persist: reopened project needs a new approval (approval is not saved)', /Not approved/.test(await page.locator('.review-approval').innerText()));
await openTab(page, 'Cover');
await page.waitForFunction(() => document.querySelector('.cover-preview img'), null, { timeout: 30000 });
const dl2 = page.waitForEvent('download', { timeout: 30000 });
await page.getByRole('button', { name: 'Export cover (.png)', exact: true }).click();
const d2 = await dl2;
const png2 = `${OUT}/reopened-${d2.suggestedFilename()}`;
await d2.saveAs(png2);
const s2 = pngSize(png2);
check('persist: reopened cover exports as 1080×1440 PNG', s2.sig && s2.w === 1080 && s2.h === 1440, JSON.stringify(s2));

check('no JS page errors', jsErrors.length === 0, jsErrors.join(' | '));
await context.close();

const passed = results.filter((r) => r.pass).length;
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ passed, total: results.length, results, jsErrors }, null, 2));
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
