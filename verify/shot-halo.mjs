import { chromium } from '/home/user/my-hook/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const [,, out, activeJson] = process.argv;
const BIN = '/home/user/my-hook/node_modules/.remotion/chrome-headless-shell/158.0.8127.2-remotion-v3/linux64/chrome-headless-shell-linux64/chrome-headless-shell';
const browser = await chromium.launch({ executablePath: BIN, args: ['--no-sandbox','--disable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1 });
const installed = fs.readFileSync('/tmp/fx-installed.json','utf8');
await page.addInitScript(({installed, activeJson}) => {
  localStorage.setItem('kirkyboy.installedFx', installed);
  localStorage.setItem('kirkyboy.activeFx', activeJson);
}, { installed, activeJson });
await page.goto('http://localhost:5173/?freeze=0.5', { waitUntil: 'networkidle', timeout: 60000 });
const canvas = page.locator('.canvas.scene-canvas').first();
await canvas.waitFor({ timeout: 30000 });
await page.waitForTimeout(1200);
await page.evaluate(() => {
  const c = document.querySelector('.canvas.scene-canvas');
  for (const child of Array.from(c.children)) if (!child.querySelector('[data-scene-layout]') && !child.hasAttribute('data-scene-layout')) child.style.display='none';
});
await page.waitForTimeout(300);
await canvas.screenshot({ path: out });
const rows = await page.locator('.fx-row').allTextContents();
const act = await page.evaluate(() => [...document.querySelectorAll('.fx-row')].map(r => (r.className || '') + ':' + (r.querySelector('input')?.checked ?? '')));
console.log('rows:', act.join(' | '), '| stored:', await page.evaluate(() => localStorage.getItem('kirkyboy.activeFx')));
await browser.close();
