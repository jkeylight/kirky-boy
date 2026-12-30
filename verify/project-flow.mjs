// Saved projects (Phase 3), end to end in headless Chromium with a persistent profile.
// Session 1: scrape, edit, upload, save, Clear All, reopen, dirty tracking.
// Restart: the browser is closed and relaunched on the same profile.
// Session 2: the project is listed and reopened with no scrape, approved and rendered to MP4.
// Needs: dev server :5173, API :5174, network (scrape), and test files from /tmp/kb/projtest.
// Run: node verify/project-flow.mjs [outDir]
import { chromium } from '/home/user/my-hook/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const APP = 'http://localhost:5173/';
const SITE = 'https://empathy-studio.vercel.app/';
const OUT = process.argv[2] ?? '/tmp/kb/project-flow';
const PROFILE = '/tmp/kb/project-profile';
const TEST = new URL('./fixtures/projects', import.meta.url).pathname;
const BIN = '/home/user/my-hook/node_modules/.remotion/chrome-headless-shell/158.0.8127.2-remotion-v3/linux64/chrome-headless-shell-linux64/chrome-headless-shell';
const FFPROBE = 'node_modules/@remotion/compositor-linux-x64-gnu/ffprobe';
fs.rmSync(PROFILE, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, cond, detail = '') => {
  results.push({ name, pass: Boolean(cond), detail: String(detail).slice(0, 200) });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${String(detail).slice(0, 150)}]` : ''}`);
};
const launch = () =>
  chromium.launchPersistentContext(PROFILE, {
    executablePath: BIN,
    args: ['--no-sandbox', '--disable-gpu'],
    viewport: { width: 1568, height: 872 },
    acceptDownloads: true,
  });

let context = await launch();
let page = context.pages()[0] ?? (await context.newPage());
let jsErrors = [];
let scrapeCalls = 0;
const hook = (p) => {
  p.on('pageerror', (e) => jsErrors.push(String(e)));
  p.on('dialog', (d) => d.accept());
  p.on('request', (r) => { if (r.url().includes('/api/scrape')) scrapeCalls += 1; });
};
hook(page);

const openPanel = async () => {
  await page.getByTitle('Saved projects').click();
  await page.waitForSelector('.proj-panel', { timeout: 10000 });
  await page.waitForTimeout(300);
};
const closePanel = async () => {
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.waitForTimeout(200);
};
const rows = () => page.locator('.proj-row');
const rowNamed = (name) => rows().filter({ hasText: name });
const headerProjectLabel = () => page.getByTitle('Saved projects').innerText();
const reviewThumbs = () => page.locator('.review-thumb').count();
const brandValue = () => page.locator('.review-workspace input[placeholder="Brand name"]').inputValue().catch(() => '');
const assetCount = () =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('kirkyboy');
        req.onsuccess = () => {
          const tx = req.result.transaction('assets', 'readonly');
          const c = tx.objectStore('assets').count();
          c.onsuccess = () => resolve(c.result);
          c.onerror = () => reject(c.error);
        };
        req.onerror = () => reject(req.error);
      }),
  );
const rawRecordCount = () =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('kirkyboy');
        req.onsuccess = () => {
          const tx = req.result.transaction('projects', 'readonly');
          const c = tx.objectStore('projects').count();
          c.onsuccess = () => resolve(c.result);
          c.onerror = () => reject(c.error);
        };
        req.onerror = () => reject(req.error);
      }),
  );

// ── Session 1 ─────────────────────────────────────────────────────────────
await page.goto(APP, { waitUntil: 'networkidle', timeout: 60000 });
await page.locator('input[placeholder="https://your-site.com"]').first().fill(SITE);
await page.getByRole('button', { name: 'Scrape', exact: true }).click();
await page.waitForSelector('.review-workspace', { timeout: 90000 });
await page.waitForFunction(() => document.querySelectorAll('.review-thumb').length > 0, null, { timeout: 60000 });
await page.waitForTimeout(800);
check('session 1: scrape ran once', scrapeCalls === 1, `scrapeCalls=${scrapeCalls}`);

await page.locator('.review-workspace input[placeholder="Brand name"]').fill('Project Test Brand');
// The review stage has three file inputs: per-image replace, add photos (multiple), and logo (last).
// Count inputs at the moment of each upload: adding photos adds per-image replace inputs.
const fileInputs = page.locator('.review-workspace input[type=file]');
await fileInputs.nth((await fileInputs.count()) - 2).setInputFiles([`${TEST}/photo1.jpg`, `${TEST}/photo2.jpg`]);
await page.waitForTimeout(500);
await fileInputs.last().setInputFiles(`${TEST}/logo.png`);
await page.waitForTimeout(700);
const thumbsBeforeSave = await reviewThumbs();
check('session 1: uploaded photos added to the list', thumbsBeforeSave >= 5, `thumbs=${thumbsBeforeSave}`);
check('session 1: uploaded logo shown', (await page.locator('.review-logo img').getAttribute('src'))?.startsWith('blob:') === true);

await openPanel();
await page.locator('.proj-save input').fill('Phase 3 Test');
await page.getByRole('button', { name: 'Save as new', exact: true }).click();
await page.waitForFunction(() => /Saved "Phase 3 Test"/.test(document.querySelector('.proj-panel')?.innerText ?? ''), null, { timeout: 60000 });
check('session 1: save as new reports saved', true);
check('session 1: one project listed', (await rows().count()) === 1, `rows=${await rows().count()}`);
const assetsAfterSave = await assetCount();
check('session 1: files stored as assets (scraped + uploads + logo)', assetsAfterSave >= thumbsBeforeSave, `assets=${assetsAfterSave}`);
await closePanel();
check('session 1: header shows the project name, not dirty', /Phase 3 Test/.test(await headerProjectLabel()) && !/•/.test(await headerProjectLabel()), await headerProjectLabel());

// Clear All detaches the project but keeps it saved.
await page.getByRole('button', { name: 'Clear All', exact: true }).click();
await page.waitForTimeout(600);
check('session 1: Clear All clears the brand', (await brandValue()) !== 'Project Test Brand', `brand="${await brandValue()}"`);
check('session 1: Clear All detaches the project', /Projects/.test(await headerProjectLabel()), await headerProjectLabel());

// Reopen from the list: no scrape, all state back.
await openPanel();
await rowNamed('Phase 3 Test').getByRole('button', { name: 'Open', exact: true }).click();
await page.waitForFunction(() => !document.querySelector('.proj-panel'), null, { timeout: 60000 });
await page.waitForTimeout(600);
await page.locator('.mode-tab', { hasText: 'Review' }).click();
await page.waitForSelector('.review-workspace', { timeout: 10000 });
await page.waitForTimeout(500);
check('session 1: reopen restores brand name', (await brandValue()) === 'Project Test Brand', `brand="${await brandValue()}"`);
check('session 1: reopen restores image list', (await reviewThumbs()) === thumbsBeforeSave, `thumbs=${await reviewThumbs()} want ${thumbsBeforeSave}`);
check('session 1: reopen restores logo', (await page.locator('.review-logo img').getAttribute('src'))?.startsWith('blob:') === true);
check('session 1: reopen needs a new approval', /Not approved/.test(await page.locator('.review-approval').innerText()));
check('session 1: reopen is clean (not dirty)', !/•/.test(await headerProjectLabel()), await headerProjectLabel());
check('session 1: reopen did not scrape', scrapeCalls === 1, `scrapeCalls=${scrapeCalls}`);

// Edit, then the header marks the project dirty; saving clears it.
await page.locator('.review-workspace input[placeholder="Headline"]').fill('Edited after reopen');
await page.waitForTimeout(400);
check('session 1: edit marks the project unsaved', /•/.test(await headerProjectLabel()), await headerProjectLabel());
await openPanel();
await page.getByRole('button', { name: 'Save changes', exact: true }).click();
await page.waitForFunction(() => /Saved "Phase 3 Test"/.test(document.querySelector('.proj-panel')?.innerText ?? ''), null, { timeout: 60000 });
await closePanel();
check('session 1: save changes clears the unsaved mark', !/•/.test(await headerProjectLabel()), await headerProjectLabel());
check('session 1: still one project (overwritten, not duplicated)', (await rawRecordCount()) === 1, `records=${await rawRecordCount()}`);

// ── Restart ───────────────────────────────────────────────────────────────
await context.close();
context = await launch();
page = context.pages()[0] ?? (await context.newPage());
hook(page);
const scrapeAfterRestart = scrapeCalls;
await page.goto(APP, { waitUntil: 'networkidle', timeout: 60000 });
await openPanel();
check('restart: project survives the browser restart', (await rowNamed('Phase 3 Test').count()) === 1);
await rowNamed('Phase 3 Test').getByRole('button', { name: 'Open', exact: true }).click();
await page.waitForFunction(() => !document.querySelector('.proj-panel'), null, { timeout: 60000 });
await page.waitForTimeout(600);
await page.locator('.mode-tab', { hasText: 'Review' }).click();
await page.waitForSelector('.review-workspace', { timeout: 10000 });
await page.waitForTimeout(500);
check('restart: brand name restored', (await brandValue()) === 'Project Test Brand');
check('restart: headline edit restored', (await page.locator('.review-workspace input[placeholder="Headline"]').inputValue()) === 'Edited after reopen');
check('restart: image list restored', (await reviewThumbs()) === thumbsBeforeSave, `thumbs=${await reviewThumbs()}`);
check('restart: no scrape needed', scrapeCalls === scrapeAfterRestart && scrapeCalls === 1, `scrapeCalls=${scrapeCalls}`);

// Re-render from the reopened project. The default 7 s at 60 fps (420 frames) ran past 7 minutes
// on this host, so the render check uses 5 s at 30 fps, as the other MP4 checks do.
await page.locator('.mode-tab', { hasText: 'Studio' }).click();
await page.waitForTimeout(300);
await page.getByRole('button', { name: '30 fps', exact: true }).click();
await page.locator('input[type=range][min="5"][max="30"]').evaluate((el) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(el, '5');
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.waitForTimeout(300);
await page.locator('.mode-tab', { hasText: 'Review' }).click();
await page.waitForSelector('.review-workspace', { timeout: 10000 });
const exportPosts = [];
page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/api/export')) exportPosts.push(r.url()); });
const ackBox = page.locator('.review-approval').locator('..').locator('input[type=checkbox]');
if (await ackBox.count()) await ackBox.first().check();
const canApprove = await page.getByRole('button', { name: 'Approve creative' }).isEnabled();
check('rerender: approval is possible (no blocking errors)', canApprove, canApprove ? '' : await page.locator('.review-counts').innerText());
await page.getByRole('button', { name: 'Approve creative' }).click();
await page.waitForTimeout(300);
check('rerender: approved after reopen', /Approved/.test(await page.locator('.review-approval').innerText()));
// A 5 s / 30 fps render took about 7 minutes on the 2-vCPU sandbox, so allow 20 minutes.
const downloadPromise = page.waitForEvent('download', { timeout: 1200000 });
await page.getByRole('button', { name: 'Render MP4' }).click();
const download = await downloadPromise;
const mp4 = `${OUT}/${download.suggestedFilename()}`;
await download.saveAs(mp4);
check('rerender: MP4 downloaded from the reopened project', fs.statSync(mp4).size > 10000 && exportPosts.length === 1, `${fs.statSync(mp4).size} bytes, posts=${exportPosts.length}`);
const probe = execFileSync(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,width,height,r_frame_rate:format=duration', '-of', 'csv=p=0', mp4]).toString().trim();
check('rerender: MP4 is H.264 1080×1920 at 30 fps, 5 s', /h264,1080,1920,30\/1/.test(probe) && /5\.0/.test(probe), probe.replace(/\n/g, ' | '));
await page.screenshot({ path: `${OUT}/reopened-review.png` });

// ── Delete and storage cleanup ──────────────────────────────────────────────
await openPanel();
await rowNamed('Phase 3 Test').getByRole('button', { name: 'Delete', exact: true }).click();
await rowNamed('Phase 3 Test').getByRole('button', { name: 'Confirm delete', exact: true }).click();
await page.waitForTimeout(500);
check('delete: project removed from the list', (await rows().count()) === 0);
check('delete: unused assets are cleared', (await assetCount()) === 0, `assets=${await assetCount()}`);
await closePanel();

// ── Invalid records are rejected, not listed ───────────────────────────────
await page.evaluate(
  () =>
    new Promise((resolve, reject) => {
      const req = indexedDB.open('kirkyboy');
      req.onsuccess = () => {
        const tx = req.result.transaction('projects', 'readwrite');
        tx.objectStore('projects').put({ kind: 'kirkyboy-project', schema: 9, id: 'bad-schema', name: 'Future', createdAt: 1, updatedAt: 1, state: {} });
        tx.objectStore('projects').put({ kind: 'something-else', schema: 1, id: 'bad-kind', name: 'Other', createdAt: 1, updatedAt: 1, state: {} });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
    }),
);
await openPanel();
check('invalid: newer-schema and wrong-kind records are not listed', (await rows().count()) === 0, `rows=${await rows().count()}`);
check('invalid: records stay in storage (not deleted silently)', (await rawRecordCount()) === 2, `raw=${await rawRecordCount()}`);
await closePanel();

check('no JS page errors during the flow', jsErrors.length === 0, jsErrors.join(' | '));

await context.close();
const pass = results.filter((r) => r.pass).length;
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
console.log(`\n${pass}/${results.length} checks passed`);
process.exit(pass === results.length ? 0 : 1);
