import { chromium } from '/home/user/my-hook/node_modules/playwright-core/index.mjs';
const BIN = '/home/user/my-hook/node_modules/.remotion/chrome-headless-shell/158.0.8127.2-remotion-v3/linux64/chrome-headless-shell-linux64/chrome-headless-shell';
const browser = await chromium.launch({ executablePath: BIN, args: ['--no-sandbox','--disable-gpu'] });
const page = await (await browser.newContext({ viewport: { width: 1568, height: 872 } })).newPage();
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle', timeout: 60000 });
await page.getByRole('button', { name: /carousel/i }).first().click();
await page.waitForTimeout(500);
await page.getByRole('button', { name: 'Separate posts', exact: true }).click();
await page.waitForTimeout(300);
await page.locator('.sidebar input[type=file][multiple]:not([webkitdirectory])').setInputFiles(['/tmp/kb/cz/img-03.jpg']);
await page.waitForTimeout(600);
await page.getByRole('button', { name: '1:1', exact: true }).click();
await page.waitForTimeout(400);
const probe = await page.evaluate(() => {
  const chain = (el) => { const out=[]; while (el && out.length < 6) { const b=el.getBoundingClientRect(); out.push([el.tagName, el.className && String(el.className).slice(0,60), Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]); el=el.parentElement; } return out; };
  const el = document.elementFromPoint(800, 500);
  const mainArea = document.querySelector('.main-area');
  return { hit: chain(el), mainArea: mainArea && (() => { const b = mainArea.getBoundingClientRect(); return [b.x,b.y,b.width,b.height, getComputedStyle(mainArea).display, getComputedStyle(mainArea).flexDirection]; })(), stageStyle: document.querySelector('.stage').getAttribute('style'), canvasCount: document.querySelectorAll('.canvas').length, mainChildren: [...document.querySelector('.main-area').children].map(c=>[c.className, Math.round(c.getBoundingClientRect().height)]) };
});
console.log(JSON.stringify(probe));
const info = await page.evaluate(() => {
  const c = document.querySelector('.carousel-canvas');
  const frame = c.parentElement;
  const r = (el) => { const b = el.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; };
  const cs = getComputedStyle(frame);
  return { frameStyleAttr: frame.getAttribute('style'), frame: r(frame), canvas: r(c), canvasAttr: [c.width, c.height],
    computed: { width: cs.width, height: cs.height, maxWidth: cs.maxWidth, aspect: cs.aspectRatio, position: cs.position, flex: cs.flex },
    parentClass: frame.parentElement.className, parent: r(frame.parentElement), stage: r(document.querySelector('.stage')) };
});
console.log(JSON.stringify(info));
await page.screenshot({ path: '/tmp/kb/cz/out/fresh-1x1.png' });
await browser.close();
