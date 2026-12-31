// Checks that Clear All resets the carousel panorama (brief requirement).
// carousel-test.mjs only checked that a file input exists; this checks the panorama itself is gone.
// Run (dev server on 5173 must be up): node verify/carousel-clear-panorama.mjs
import { chromium } from '/home/user/my-hook/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const BIN = '/home/user/my-hook/node_modules/.remotion/chrome-headless-shell/158.0.8127.2-remotion-v3/linux64/chrome-headless-shell-linux64/chrome-headless-shell';
const APP_URL = 'http://localhost:5173/';
const OUT = '/tmp/kb/cz/out';
const PANO = new URL('../public/brand/panorama.jpg', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: BIN, args: ['--no-sandbox', '--disable-gpu'] });
const context = await browser.newContext({ viewport: { width: 1568, height: 872 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(APP_URL, { waitUntil: 'networkidle', timeout: 60000 });
await page.getByRole('button', { name: /carousel/i }).first().click();
await page.waitForTimeout(800);

const panoInput = page.locator('.sidebar input[type=file]:not([multiple]):not([webkitdirectory])').first();
const state = () => page.evaluate(() => ({
  panoFiles: (document.querySelector('.sidebar input[type=file]:not([multiple]):not([webkitdirectory])')?.files?.length) ?? -1,
  blobImgs: [...document.querySelectorAll('img')].filter((i) => i.src.startsWith('blob:') || i.src.startsWith('data:')).length,
  slides: document.querySelectorAll('.carousel-strip .slice').length,
  emptyState: document.querySelectorAll('.carousel-empty').length,
}));

await panoInput.setInputFiles(PANO);
await page.waitForTimeout(1200);
const before = await state();
await page.screenshot({ path: `${OUT}/clear-pano-before.png` });

await page.getByRole('button', { name: 'Clear All', exact: true }).click();
await page.waitForTimeout(800);
const after = await state();
await page.screenshot({ path: `${OUT}/clear-pano-after.png` });

const result = {
  before, after,
  panoramaLoadedBefore: before.panoFiles === 1 || before.blobImgs > 0 || before.slides > 0,
  panoramaClearedAfter: after.panoFiles === 0 && after.blobImgs === 0 && after.emptyState >= 1,
  jsErrors: errors,
};
fs.writeFileSync(`${OUT}/clear-panorama-results.json`, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
await browser.close();
process.exit(result.panoramaClearedAfter && result.panoramaLoadedBefore && errors.length === 0 ? 0 : 1);
