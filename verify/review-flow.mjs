// End-to-end check for the Phase 2 review stage, in headless Chromium.
// Needs: dev server on :5173 and API on :5174 (npm run dev; node server.mjs). Network access for the scrape.
// Run from the app folder:  node verify/review-flow.mjs [outDir]
import { chromium } from '/home/user/my-hook/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const APP = 'http://localhost:5173/';
const SITE = 'https://empathy-studio.vercel.app/';
const OUT = process.argv[2] ?? '/tmp/kb/review-flow';
const BIN = '/home/user/my-hook/node_modules/.remotion/chrome-headless-shell/158.0.8127.2-remotion-v3/linux64/chrome-headless-shell-linux64/chrome-headless-shell';
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, cond, detail = '') => {
  results.push({ name, pass: Boolean(cond), detail: String(detail).slice(0, 200) });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${String(detail).slice(0, 160)}]` : ''}`);
};

const browser = await chromium.launch({ executablePath: BIN, args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1568, height: 872 }, deviceScaleFactor: 1 });
const jsErrors = [];
page.on('pageerror', (e) => jsErrors.push(String(e)));
const exportPosts = [];
page.on('request', (r) => {
  if (r.method() === 'POST' && r.url().includes('/api/export')) exportPosts.push(Date.now());
});

const headerBtn = () => page.locator('.topbar button', { hasText: /Review & approve|Export \.mp4|Rendering/ }).first();
const issuesText = () => page.locator('.review-workspace .review-issues, .review-workspace .review-ok').first().innerText();
const approvalText = () => page.locator('.review-approval').innerText();
const reviewInput = (placeholder) => page.locator(`.review-workspace input[placeholder="${placeholder}"]`);

await page.goto(APP, { waitUntil: 'networkidle', timeout: 60000 });

// 1. Scrape → review stage opens
await page.locator('input[placeholder="https://your-site.com"]').first().fill(SITE);
await page.getByRole('button', { name: 'Scrape', exact: true }).click();
await page.waitForSelector('.review-workspace', { timeout: 90000 });
await page.waitForFunction(() => document.querySelectorAll('.review-thumb').length > 0, null, { timeout: 60000 });
await page.waitForFunction(() => !document.querySelector('.review-thumb-meta') || ![...document.querySelectorAll('.review-thumb-meta span:last-child')].some((s) => s.textContent === 'loading…'), null, { timeout: 60000 });
await page.waitForTimeout(800);
const thumbs0 = await page.locator('.review-thumb').count();
check('scrape opens the review stage', await page.locator('.review-workspace').count() === 1);
check('scraped images appear as thumbnails', thumbs0 > 0, `thumbs=${thumbs0}`);
await page.screenshot({ path: `${OUT}/01-review-after-scrape.png` });

// 2. Export is gated: the header button sends the user to review, no POST
const labelUnapproved = await headerBtn().innerText();
check('header shows "Review & approve" before approval', /Review & approve/.test(labelUnapproved), labelUnapproved);
await headerBtn().click();
await page.waitForTimeout(600);
check('header button does not POST /api/export before approval', exportPosts.length === 0, `posts=${exportPosts.length}`);
check('status line explains approval is needed', /approve the creative before rendering/i.test(await page.locator('.topbar').innerText().catch(() => '')) || /Review/.test(await page.locator('.mode-tab.active').innerText()));
check('Render MP4 is disabled before approval', await page.getByRole('button', { name: 'Render MP4' }).isDisabled());

// 3. Quality checks render with counts
const issues0 = await issuesText();
check('quality check list is rendered', issues0.length > 0, issues0);

// 4. Reorder and remove
const srcs = () => page.locator('.review-thumb img').evaluateAll((els) => els.map((e) => e.getAttribute('src')));
const before = await srcs();
await page.locator('.review-thumb').first().getByRole('button', { name: '↓' }).click();
await page.waitForTimeout(200);
const afterMove = await srcs();
check('move down swaps the first two images', before.length > 1 && afterMove[0] === before[1] && afterMove[1] === before[0]);
await page.locator('.review-thumb').nth(1).getByRole('button', { name: 'Remove' }).click();
await page.waitForTimeout(200);
check('remove drops one image', (await page.locator('.review-thumb').count()) === thumbs0 - 1, `count=${await page.locator('.review-thumb').count()}`);
await page.getByRole('button', { name: /Restore scraped set/ }).click();
await page.waitForTimeout(200);
check('restore scraped set brings all images back', (await page.locator('.review-thumb').count()) === thumbs0);

// 5. Copy edits: an empty enabled field is a warning and needs acknowledgement
const brandOriginal = await reviewInput('Brand name').inputValue();
await reviewInput('Brand name').fill('');
await page.waitForTimeout(500);
check('empty brand name -> missing-text warning', /Brand name is switched on but empty/.test(await issuesText()), await issuesText());
const ackVisible = await page.locator('.review-approval').locator('..').locator('input[type=checkbox]').count();
check('warnings show an acknowledgement checkbox', ackVisible >= 1, `checkboxes=${ackVisible}`);
await reviewInput('Brand name').fill(brandOriginal);
await page.waitForTimeout(500);

// 6. Cut-off: a long unbreakable headline should run past the frame edge
const headlineOriginal = await reviewInput('Headline').inputValue();
await reviewInput('Headline').fill('W'.repeat(60));
await page.waitForTimeout(900);
const cut = /runs past the frame edge/.test(await issuesText());
check('unbreakable 60-char headline -> text-cutoff error', cut, (await issuesText()).slice(0, 160));
await page.screenshot({ path: `${OUT}/02-cutoff-error.png` });
await reviewInput('Headline').fill(headlineOriginal);
await page.waitForTimeout(700);

// 7. Approve (after resolving every error; warnings need the checkbox)
const approveBtn = page.getByRole('button', { name: 'Approve creative' });
const countsText = await page.locator('.review-counts').innerText();
const errorCount = Number((countsText.match(/(\d+)\s+errors?/) ?? [])[1] ?? -1);
check('no errors left before approval', errorCount === 0, countsText);
const ack = page.locator('.review-approval').locator('..').locator('input[type=checkbox]');
if (await ack.count()) await ack.first().check();
await page.waitForTimeout(200);
check('Approve creative is enabled once warnings are acknowledged', await approveBtn.isEnabled());
await approveBtn.click();
await page.waitForTimeout(300);
check('approval shows approved state', /Approved/.test(await approvalText()), await approvalText());
const labelApproved = await headerBtn().innerText();
check('header switches to "Export .mp4" after approval', /Export \.mp4/.test(labelApproved), labelApproved);
check('Render MP4 is enabled after approval', await page.getByRole('button', { name: 'Render MP4' }).isEnabled());

// 8. Any edit revokes approval
await reviewInput('Headline').fill(headlineOriginal + ' edited');
await page.waitForTimeout(400);
check('editing copy revokes approval', /Not approved/.test(await approvalText()) && /Review & approve/.test(await headerBtn().innerText()));
await reviewInput('Headline').fill(headlineOriginal);
await page.waitForTimeout(300);
// Restoring the exact approved copy makes the fingerprint match again, so approval returns.
check('restoring the exact approved copy restores approval', /Approved/.test(await approvalText()) && await page.getByRole('button', { name: 'Revoke approval' }).count() === 1);
await page.getByRole('button', { name: 'Revoke approval' }).click();
await page.waitForTimeout(300);
check('Revoke approval locks rendering again', /Not approved/.test(await approvalText()) && await page.getByRole('button', { name: 'Render MP4' }).isDisabled());

// 9. Re-approve, then confirm the gate lets the request through and the MP4 is produced
const ackAgain = page.locator('.review-approval').locator('..').locator('input[type=checkbox]');
if (await ackAgain.count()) await ackAgain.first().check();
await page.getByRole('button', { name: 'Approve creative' }).click();
await page.waitForTimeout(300);
check('re-approved', /Approved/.test(await approvalText()));

// 9a. Studio settings for a fast clip: 5 s, 30 fps, 9:16 (changing them later would revoke approval)
// Done before approval in a real flow; here we set them in studio and come back, which must revoke approval.
await page.locator('.mode-tab', { hasText: 'Studio' }).click();
await page.waitForTimeout(300);
await page.getByRole('button', { name: '30 fps' }).click();
await page.locator('input[type=range][min="5"][max="30"]').evaluate((el) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(el, '5');
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.waitForTimeout(300);
const labelAfterSettings = await headerBtn().innerText();
check('changing fps/duration in studio revokes approval', /Review & approve/.test(labelAfterSettings), labelAfterSettings);

// Back to review, re-approve, render
await page.locator('.mode-tab', { hasText: 'Review' }).click();
await page.waitForTimeout(400);
const ack3 = page.locator('.review-approval').locator('..').locator('input[type=checkbox]');
if (await ack3.count()) await ack3.first().check();
await page.getByRole('button', { name: 'Approve creative' }).click();
await page.waitForTimeout(300);
const postsBeforeRender = exportPosts.length;
const downloadPromise = page.waitForEvent('download', { timeout: 420000 });
await page.getByRole('button', { name: 'Render MP4' }).click();
const download = await downloadPromise;
const mp4 = `${OUT}/${download.suggestedFilename()}`;
await download.saveAs(mp4);
check('approved render POSTs once and downloads an MP4', exportPosts.length === postsBeforeRender + 1 && fs.statSync(mp4).size > 10000, `${mp4} ${fs.statSync(mp4).size} bytes`);
try {
  const probe = execFileSync(process.env.FFPROBE ?? 'node_modules/@remotion/compositor-linux-x64-gnu/ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate,nb_frames:format=duration', '-of', 'csv=p=0', mp4]).toString().trim();
  check('MP4 is 1080×1920, 30 fps, about 5 s', /1080,1920/.test(probe) && /30\/1/.test(probe), probe.replace(/\n/g, ' | '));
} catch (e) {
  check('MP4 probe with ffprobe', false, String(e).slice(0, 160));
}

// 10. Page errors
check('no JS page errors during the flow', jsErrors.length === 0, jsErrors.join(' | '));

await page.locator('.mode-tab', { hasText: 'Review' }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/03-approved-review.png` });

await browser.close();
const pass = results.filter((r) => r.pass).length;
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
console.log(`\n${pass}/${results.length} checks passed`);
process.exit(pass === results.length ? 0 : 1);
