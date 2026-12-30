import { chromium } from '/home/user/my-hook/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const [,, url, out] = process.argv;
const browser = await chromium.launch({ executablePath: process.env.SHELL_BIN, args: ['--no-sandbox','--disable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 3 });
page.on('console', (m) => { if (m.type()==='error') console.log('console.error:', m.text().slice(0,200)); });
const installed = fs.readFileSync('/tmp/fx-installed.json','utf8');
await page.addInitScript(({installed}) => {
  localStorage.setItem('kirkyboy.installedFx', installed);
  localStorage.setItem('kirkyboy.activeFx', JSON.stringify(['fx/camera/speed-ramp','fx/framing/dynamic-letterbox','fx/texture/film-grain-16mm','fx/grade/warm-kodak']));
}, { installed });
await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
const canvas = page.locator('.canvas.scene-canvas').first();
await canvas.waitFor({ timeout: 30000 });
await page.evaluate(() => {
  const c = document.querySelector('.canvas.scene-canvas');
  for (const child of Array.from(c.children)) if (!child.querySelector('[data-scene-layout]')) child.style.display='none';
});
await page.waitForTimeout(300);
await canvas.screenshot({ path: out });
const count = await page.locator('.fx-row').count();
console.log('fx rows in panel:', count, 'text:', (await page.locator('.fx-list').innerText().catch(()=>'')).replace(/\n/g,' | '));
await browser.close();
