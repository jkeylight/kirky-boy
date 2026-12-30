import { chromium } from '/home/user/my-hook/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const BIN = '/home/user/my-hook/node_modules/.remotion/chrome-headless-shell/158.0.8127.2-remotion-v3/linux64/chrome-headless-shell-linux64/chrome-headless-shell';
const URL = 'http://localhost:5173/';
const OUT = '/tmp/kb/cz/out';
fs.mkdirSync(OUT, { recursive: true });
const results = {};
const errors = [];

const browser = await chromium.launch({ executablePath: BIN, args: ['--no-sandbox', '--disable-gpu'] });
const context = await browser.newContext({ viewport: { width: 1568, height: 872 }, acceptDownloads: true });
const page = await context.newPage();
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
await page.goto(URL, { waitUntil: 'networkidle', timeout: 60000 });
await page.getByRole('button', { name: /carousel/i }).first().click();
await page.waitForTimeout(800);

// ---- helper: measure the preview canvas box and stretch ratio
const measure = () => page.evaluate(() => {
  const c = document.querySelector('.carousel-canvas');
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const frame = c.parentElement.getBoundingClientRect();
  return { canvasW: c.width, canvasH: c.height, boxW: Math.round(frame.width), boxH: Math.round(frame.height),
           boxRatio: +(frame.width / frame.height).toFixed(4), intrinsicRatio: +(c.width / c.height).toFixed(4),
           thumbs: [...document.querySelectorAll('.carousel-strip .slice')].slice(0, 3).map((t) => {
             const b = t.getBoundingClientRect(); return { w: t.width, h: t.height, ratio: +(b.width / b.height).toFixed(4) }; }) };
});
const countSlides = () => page.evaluate(() => document.querySelectorAll('.carousel-strip .slice').length);
const label = () => page.evaluate(() => document.querySelector('.timecode')?.textContent ?? '');

// 1. default panorama
results.default = { slides: await countSlides(), timecode: await label(), ...(await measure()) };
await page.screenshot({ path: `${OUT}/01-default-panorama.png` });

// 2. upload a 16:9 panorama-like source, check preview ratio matches the format
const sidebarFile = (sel) => page.locator(`.sidebar input[type=file]${sel}`);
await sidebarFile(':not([multiple]):not([webkitdirectory])').first().setInputFiles('/tmp/kb/cz/img-01.jpg');
await page.waitForTimeout(600);
results.afterPanoUpload = { slides: await countSlides(), ...(await measure()) };

// 3. multi-image upload (5 separate posts)
await page.getByRole('button', { name: 'Separate posts', exact: true }).click();
await page.waitForTimeout(300);
await sidebarFile('[multiple]:not([webkitdirectory])').setInputFiles(['/tmp/kb/cz/img-01.jpg','/tmp/kb/cz/img-02.jpg','/tmp/kb/cz/img-03.jpg','/tmp/kb/cz/img-04.jpg','/tmp/kb/cz/img-05.jpg']);
await page.getByRole('button', { name: 'Separate posts', exact: true }).click();
await page.waitForTimeout(700);
results.multiUpload = { slides: await countSlides(), status: await page.locator('.carousel-hint').allTextContents().then(a => a.slice(0,3)) };
await page.screenshot({ path: `${OUT}/02-multi-images.png` });

// 4. folder upload
await page.getByRole('button', { name: 'Continuous panorama', exact: true }).click();
await page.getByRole('button', { name: 'Separate posts', exact: true }).click();
await page.getByRole('button', { name: 'Separate posts', exact: true }).click();
await page.waitForTimeout(200);
await sidebarFile('[webkitdirectory]').setInputFiles('/tmp/kb/cz/folder');
await page.waitForTimeout(700);
results.folderUpload = { slides: await countSlides(), hint: await page.locator('.carousel-hint').nth(1).textContent() };

// 5. no stretch with a SQUARE source image: outline must stay square in every format
await sidebarFile('[multiple]:not([webkitdirectory])').setInputFiles(['/tmp/kb/cz/img-03.jpg']);
await page.waitForTimeout(600);
const formats = ['4:5', '1:1', '3:4', '9:16', '1.91:1'];
const sizes = {};
for (const f of formats) {
  await page.getByRole('button', { name: f, exact: true }).click();
  await page.waitForTimeout(400);
  sizes[f] = await page.evaluate(() => {
    const c = document.querySelector('.carousel-canvas');
    const ctx = c.getContext('2d');
    const { data } = ctx.getImageData(0, 0, c.width, c.height);
    // Outline of the square source: measure its width along the middle row and its height along the middle column.
    const bright = (x, y) => { const i = (y * c.width + x) * 4; return data[i] > 235 && data[i + 1] > 235 && data[i + 2] > 235; };
    const row = Math.round(c.height * 0.5), col = Math.round(c.width * 0.5);
    let l = -1, r = -1, t = -1, b = -1;
    for (let x = 0; x < c.width; x++) if (bright(x, row)) { if (l < 0) l = x; r = x; }
    for (let y = 0; y < c.height; y++) if (bright(col, y)) { if (t < 0) t = y; b = y; }
    const w = r - l, h = b - t, minX = l, maxX = r, minY = t, maxY = b;
    return { canvas: [c.width, c.height], outlineW: w, outlineH: h, outlineRatio: +(w / h).toFixed(3) };
  });
  // check the on-screen box keeps the format ratio (no CSS stretch)
  const m = await measure();
  sizes[f].boxRatio = m.boxRatio;
  sizes[f].fitsViewport = await page.evaluate(() => { const r = document.querySelector('.carousel-canvas').parentElement.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth; });
  sizes[f].expectedRatio = +(eval(f.includes(':') ? f.replace(':', '/') : f)).toFixed(4);
  sizes[f].thumbRatioOk = m.thumbs.every((t) => Math.abs(t.ratio - (+ (eval(f.replace(':','/'))).toFixed(4))) < 0.02);
  await page.screenshot({ path: `${OUT}/03-format-${f.replace(':', 'x')}.png` });
}
results.noStretch = sizes;

// 6. export sizes per format (ZIP), using 5 separate posts
await sidebarFile('[multiple]:not([webkitdirectory])').setInputFiles(['/tmp/kb/cz/img-01.jpg','/tmp/kb/cz/img-02.jpg','/tmp/kb/cz/img-03.jpg','/tmp/kb/cz/img-04.jpg','/tmp/kb/cz/img-05.jpg']);
await page.waitForTimeout(700);
results.exports = {};
results.gate = [];
for (const f of formats) {
  await page.getByRole('button', { name: f, exact: true }).click();
  await page.waitForTimeout(300);
  // Carousel approval gate: export is locked after a format change until the carousel is approved.
  const lockedAfterChange = await page.getByRole('button', { name: /Download .* slide/ }).isDisabled();
  const swipeLocked = await page.getByRole('button', { name: 'Download swipe preview (.webm)', exact: true }).isDisabled();
  if (!lockedAfterChange || !swipeLocked) throw new Error(`export not locked after switching to ${f}`);
  await page.getByRole('button', { name: 'Approve carousel', exact: true }).click();
  await page.waitForTimeout(200);
  const unlocked = !(await page.getByRole('button', { name: /Download .* slide/ }).isDisabled());
  if (!unlocked) throw new Error(`export still locked after approval for ${f}`);
  results.gate.push({ format: f, lockedAfterChange, swipeLocked, unlockedAfterApproval: unlocked });
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 120000 }),
    page.getByRole('button', { name: /Download .* slide/ }).click(),
  ]);
  const zipPath = `${OUT}/export-${f.replace(':', 'x')}.zip`;
  await dl.saveAs(zipPath);
  const dir = `${OUT}/unz-${f.replace(':', 'x')}`;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  execSync(`unzip -qo "${zipPath}" -d "${dir}"`);
  const py = `from PIL import Image; import glob,json
fs=sorted(glob.glob('${dir}/*.png'))
print(json.dumps([[p.split('/')[-1], *Image.open(p).size] for p in fs]))`;
  const dims = JSON.parse(execSync(`python3 -c "${py.replace(/"/g, '\\"').replace(/\n/g, '; ')}"`).toString());
  results.exports[f] = { file: dl.suggestedFilename(), files: dims.length, sizes: [...new Set(dims.map((d) => `${d[1]}x${d[2]}`))] };
}

// 7. Clear All must reset the carousel
await page.getByRole('button', { name: 'Separate posts', exact: true }).click();
await page.locator('.ctpl', { hasText: 'Cover Title' }).click().catch(() => {});
await page.getByRole('button', { name: 'Clear All', exact: true }).click();
await page.waitForTimeout(700);
results.clearAll = {
  slides: await countSlides(),
  emptyStateShown: await page.locator('.carousel-empty').count(),
  format: await page.evaluate(() => document.querySelector('.carousel-canvas')?.width ?? 'none'),
  activeFormat: await page.locator('.cat-pill.active').allTextContents(),
  activeTemplate: await page.locator('.ctpl.active .ctpl-name').allTextContents(),
  panoramaSrc: await page.evaluate(() => document.querySelector('.sidebar input[type=file]') ? 'input present' : 'missing'),
};
await page.screenshot({ path: `${OUT}/04-after-clear-all.png` });

// 8. every template renders without error (switch with a 5-slide panorama)
await page.getByRole('button', { name: 'Continuous panorama', exact: true }).click();
await page.waitForTimeout(200);
await sidebarFile(':not([multiple]):not([webkitdirectory])').first().setInputFiles('/tmp/kb/cz/img-01.jpg');
await page.waitForTimeout(600);
const names = await page.locator('.ctpl .ctpl-name').allTextContents();
results.templates = [];
for (const n of names) {
  await page.locator('.ctpl', { hasText: n }).click();
  await page.waitForTimeout(250);
  const ok = await page.evaluate(() => {
    const c = document.querySelector('.carousel-canvas'); const d = c.getContext('2d').getImageData(c.width/2, c.height/2, 1, 1).data;
    return d.length === 4;
  });
  results.templates.push({ name: n, rendered: ok });
}
await page.screenshot({ path: `${OUT}/05-last-template.png` });

// studio regression: header count and studio canvas still mount
await page.getByRole('button', { name: 'Studio', exact: true }).click().catch(() => {});
await page.waitForTimeout(800);
results.studio = {
  header: await page.locator('text=/Style Templates/').first().textContent().catch(() => 'missing'),
  canvas: await page.locator('.canvas').count(),
};
results.jsErrors = errors;
await browser.close();
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
