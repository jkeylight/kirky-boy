// Render history limit (Phase 7, brief §9): pruneRenders keeps the newest 50 and never drops a record still rendering.
// Calls the real module (src/lib/renderHistory.ts) from the page through Vite, so no copy of the logic is tested.
// Needs dev server :5173. Run: node verify/history-limit.mjs   (writes verify/results/history-limit.txt)
import { chromium } from '/home/user/my-hook/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = 'http://localhost:5173/';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROFILE = '/tmp/kb/history-limit-profile';
const BIN = '/home/user/my-hook/node_modules/.remotion/chrome-headless-shell/158.0.8127.2-remotion-v3/linux64/chrome-headless-shell-linux64/chrome-headless-shell';
fs.rmSync(PROFILE, { recursive: true, force: true });

const lines = [];
const results = [];
const check = (name, cond, detail = '') => {
  results.push(!!cond);
  const l = `${cond ? 'PASS' : 'FAIL'}  ${name}${detail !== '' ? `  [${String(detail).slice(0, 220)}]` : ''}`;
  console.log(l); lines.push(l);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const context = await chromium.launchPersistentContext(PROFILE, { executablePath: BIN, args: ['--no-sandbox', '--disable-gpu'], viewport: { width: 1568, height: 872 } });
const page = context.pages()[0] ?? (await context.newPage());
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));
await page.goto(APP, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForSelector('.mode-tab', { timeout: 60000 });

// Writes records through the real putRender, then calls the real pruneRenders.
// mode 'finished': n finished records. mode 'mixed': n finished + `rendering` still-running records (oldest).
const seed = (args) => page.evaluate(async ({ n, rendering, mode }) => {
  const m = await import('/src/lib/renderHistory.ts');
  const del = await new Promise((res, rej) => { const r = indexedDB.open('kirkyboy'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  // clear the store the app uses
  if (del.objectStoreNames.contains('renders')) {
    await new Promise((res, rej) => { const t = del.transaction('renders', 'readwrite'); t.objectStore('renders').clear(); t.oncomplete = res; t.onerror = () => rej(t.error); });
  }
  del.close();
  const base = Date.UTC(2026, 11, 1);
  const total = n + rendering;
  for (let i = 0; i < total; i++) {
    const isRendering = i < rendering; // the oldest records are the ones still rendering
    const createdAt = base + i * 60000;
    const rec = {
      kind: m.RENDER_KIND, schema: m.RENDER_SCHEMA, id: `limit-${String(i).padStart(3, '0')}`,
      jobId: `${1798600000000 + i}-lim${String(i).padStart(3, '0')}`, attempt: 1, retryOf: null, batchId: null,
      createdAt, finishedAt: isRendering ? null : createdAt + 30000,
      status: isRendering ? 'rendering' : 'done', projectId: null, projectName: 'Limit test',
      templateId: 'limit-template', templateName: 'Limit template', presetId: '1:1', width: 1080, height: 1080,
      settings: { durationSec: 5, fps: 30, framing: {}, typography: { fontFamily: 'inherit', fontWeight: 700, fontScale: 1, textAnim: 'fade-rise' }, toggles: {}, fx: null, slideCount: 1 },
      creativeFp: 'limit', renderInputHash: `hash-${i}`, outputFile: isRendering ? null : `out/limit-${i}.mp4`,
      downloadName: null, bytes: isRendering ? null : 1000, error: null, request: null,
    };
    await m.putRender(rec);
  }
  const before = (await m.listRenders()).length;
  const dropped = await m.pruneRenders();
  const after = await m.listRenders();
  return {
    before, dropped, after: after.length,
    rendering: after.filter((r) => r.status === 'rendering').map((r) => r.id),
    newestKept: after.length ? after[0].id : null,
    oldestKept: after.length ? after[after.length - 1].id : null,
    newestFinishedKept: after.filter((r) => r.status !== 'rendering').length,
    droppedSecondCall: await m.pruneRenders(),
  };
}, args);

// A. 55 finished records: keep the newest 50, drop the 5 oldest
const A = await seed({ n: 55, rendering: 0, mode: 'finished' });
check('finished only: 55 stored before prune', A.before === 55, A.before);
check('finished only: prune drops 5', A.dropped === 5, A.dropped);
check('finished only: 50 remain', A.after === 50, A.after);
check('finished only: newest record kept (limit-054)', A.newestKept === 'limit-054', A.newestKept);
check('finished only: oldest kept is limit-005 (0–4 dropped)', A.oldestKept === 'limit-005', A.oldestKept);
check('finished only: a second prune drops nothing', A.droppedSecondCall === 0, A.droppedSecondCall);

// B. 52 finished + 3 rendering (the 3 oldest): the cap counts rendering records, so 47 finished are kept and 5 are dropped
const B = await seed({ n: 52, rendering: 3, mode: 'mixed' });
check('mixed: 55 stored before prune', B.before === 55, B.before);
check('mixed: prune drops 5 finished', B.dropped === 5, B.dropped);
check('mixed: 50 remain', B.after === 50, B.after);
check('mixed: the 3 rendering records are kept even though they are the oldest', B.rendering.length === 3, B.rendering.join(','));
check('mixed: 47 finished kept (50 − 3 rendering)', B.newestFinishedKept === 47, B.newestFinishedKept);

// C. History panel after a reload shows the same 50 rows
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector('.mode-tab', { timeout: 60000 });
await seed({ n: 55, rendering: 0, mode: 'finished' }); // re-seed 50 kept
await page.getByRole('button', { name: /^History/ }).click();
await page.waitForSelector('[aria-label="Render history"] .proj-panel', { timeout: 10000 });
await sleep(400);
const rows = await page.locator('[aria-label="Render history"] .proj-row').count();
check('panel after reload lists 50 rows', rows === 50, rows);

check('no JS page errors', pageErrors.length === 0, pageErrors.join(' | '));
await context.close();

const summary = `${results.filter(Boolean).length}/${results.length} checks passed`;
console.log(`\n${summary}`);
lines.push('', summary);
fs.writeFileSync(path.join(HERE, 'results', 'history-limit.txt'), lines.join('\n') + '\n');
process.exit(results.every(Boolean) ? 0 : 1);
