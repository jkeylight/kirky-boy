import { chromium } from '/home/user/my-hook/node_modules/playwright-core/index.mjs';
const [,, url, out] = process.argv;
const exe = process.env.SHELL_BIN;
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 3 });
page.on('console', (m) => { if (m.type() === 'error') console.log('console.error:', m.text().slice(0, 200)); });
await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
const canvas = page.locator('.canvas.scene-canvas').first();
await canvas.waitFor({ timeout: 30000 });
await page.waitForTimeout(800);
// hide editor-only overlays (safe zones, crop guides) so only the shared scene is compared
await page.evaluate(() => {
  const c = document.querySelector('.canvas.scene-canvas');
  for (const child of Array.from(c.children)) {
    if (!child.querySelector('[data-scene-layout]') && !child.hasAttribute('data-scene-layout')) child.style.display = 'none';
  }
});
await page.waitForTimeout(200);
const box = await canvas.boundingBox();
console.log('canvas box', JSON.stringify(box));
await canvas.screenshot({ path: out });
await browser.close();
console.log('saved', out);
