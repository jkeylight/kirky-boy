// Render history and retry (Phase 7, brief §9). Needs dev server :5173 and API :5174.
// Covers:
//  - server job contract (status, file, bad ids, no job created for a bad request)
//  - a real render recorded as done, with its server file, and "Download again"
//  - a failed render (failure injected at the HTTP layer; NOT a Remotion failure) keeps its request
//  - retry in the same session re-sends the same request, with no scrape and no rebuild
//  - history survives a reload
//  - retry after a reload: refused when the project differs, and needs approval when it matches
//  - a saved project reopened after a reload can retry a failed render (the hash rule)
//  - a render the page loses (reload during render) is finished from the server status
// Run: node verify/render-history.mjs [outDir]
import { chromium } from '/home/user/my-hook/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = 'http://localhost:5173/';
const API = 'http://localhost:5174';
const SITE = 'https://empathy-studio.vercel.app/';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(HERE, 'fixtures');
const OUT = process.argv[2] ?? '/tmp/kb/render-history';
const PROFILE = '/tmp/kb/render-history-profile';
const BIN = '/home/user/my-hook/node_modules/.remotion/chrome-headless-shell/158.0.8127.2-remotion-v3/linux64/chrome-headless-shell-linux64/chrome-headless-shell';
fs.rmSync(PROFILE, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, cond, detail = '') => {
  results.push(!!cond);
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${String(detail).slice(0, 220)}]` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── A. Server contract (no browser) ──────────────────────────────────────────
{
  const j = async (p, opts) => fetch(API + p, opts);
  const bad = await j('/api/jobs/not-a-job');
  check('server: malformed job id is rejected (400)', bad.status === 400, bad.status);
  const none = await j('/api/jobs/1234567890-zzzzzz');
  check('server: unknown job is 404', none.status === 404, none.status);
  const legacy = await j('/api/jobs/1798612772587-l13kvk');
  const lj = await legacy.json();
  check('server: job recorded before status files is found by its output name', lj.state === 'done' && lj.outputFile?.startsWith('out/kirkyboy-1x1-'), JSON.stringify(lj));
  const file = await j('/api/jobs/1798612772587-l13kvk/file');
  check('server: finished job file downloads (video/mp4)', file.status === 200 && (file.headers.get('content-type') || '').includes('video/mp4'), file.status);
  const trav = await j('/api/jobs/..%2Fserver.mjs/file');
  check('server: path traversal in job id is refused', trav.status === 400 || trav.status === 404, trav.status);
  const probeId = '1790000000000-abcdef';
  const badReq = await j('/api/export', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jobId: probeId, presetId: '1:1' }) });
  const probe = await j(`/api/jobs/${probeId}`);
  check('server: a request without template creates no job', badReq.status === 400 && probe.status === 404, `${badReq.status}/${probe.status}`);
}

// ── B. Browser flow ──────────────────────────────────────────────────────────
const context = await chromium.launchPersistentContext(PROFILE, { executablePath: BIN, args: ['--no-sandbox', '--disable-gpu'], viewport: { width: 1568, height: 872 } });
let page = context.pages()[0] ?? (await context.newPage());
const pageErrors = [];
const attach = (pg) => { pg.on('pageerror', (e) => pageErrors.push(String(e))); pg.on('dialog', (d) => d.accept()); };
attach(page);

let scrapeCalls = 0;
const exportBodies = [];
const hookRequests = (pg) => pg.on('request', (r) => {
  if (r.method() === 'POST' && r.url().includes('/api/scrape')) scrapeCalls++;
  if (r.method() === 'POST' && r.url().includes('/api/export')) exportBodies.push(r.postData() || '');
});
hookRequests(page);
let failNext = 0;
const routeExport = async (route) => {
  if (failNext > 0) {
    failNext--;
    const body = JSON.parse(route.request().postData() || '{}');
    return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Injected failure for the Phase 7 check (HTTP layer, not a Remotion error).', jobId: body.jobId }) });
  }
  return route.continue();
};
await page.route('**/api/export', routeExport);

const readRenders = () => page.evaluate(() => new Promise((res, rej) => {
  const r = indexedDB.open('kirkyboy');
  r.onsuccess = () => {
    const db = r.result;
    if (!db.objectStoreNames.contains('renders')) { db.close(); res([]); return; }
    const q = db.transaction('renders').objectStore('renders').getAll();
    q.onsuccess = () => { db.close(); res(q.result); };
    q.onerror = () => rej(q.error);
  };
  r.onerror = () => rej(r.error);
}));
const waitRender = async (pred, label, timeoutMs = 300000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const recs = await readRenders().catch(() => []);
    const hit = recs.find(pred);
    if (hit) return hit;
    await sleep(2000);
  }
  throw new Error(`timed out waiting for: ${label}`);
};
const openHistory = async () => {
  await page.getByRole('button', { name: /^History/ }).click();
  await page.waitForSelector('[aria-label="Render history"] .proj-panel', { timeout: 10000 });
  await sleep(300);
};
const closeHistory = async () => {
  await page.locator('[aria-label="Render history"]').getByRole('button', { name: 'Close', exact: true }).click();
  await sleep(200);
};
const historyRows = () => page.locator('[aria-label="Render history"] .proj-row');
const historyMsg = () => page.locator('[aria-label="Render history"] .review-approval').innerText().catch(() => '');
const setRangeEl = (loc, value) => loc.evaluate((el, v) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(el, String(v));
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, value);
const studio = async () => { await page.locator('.mode-tab', { hasText: 'Studio' }).click(); await sleep(300); };
const review = async () => { await page.locator('.mode-tab', { hasText: 'Review' }).click(); await page.waitForSelector('.review-workspace', { timeout: 10000 }); await sleep(300); };
const approveCurrent = async () => {
  const ack = page.locator('.review-approval').locator('..').locator('input[type=checkbox]');
  if (await ack.count()) await ack.first().check();
  await page.getByRole('button', { name: 'Approve creative' }).click();
  await sleep(300);
};
const sizeBtn = (id) => page.locator('.preset-grid').first().locator('.preset-btn').filter({ has: page.locator('.preset-ratio', { hasText: new RegExp('^' + id + '$') }) });
const openProjects = async () => { await page.getByTitle('Saved projects').click(); await page.waitForSelector('.proj-panel'); await sleep(250); };
const closeProjects = async () => { await page.getByRole('button', { name: 'Close', exact: true }).click(); await sleep(150); };

// Setup: scrape, brand, uploads, 1:1, 5 s, 30 fps; approve; save as a project.
await page.goto(APP, { waitUntil: 'networkidle', timeout: 60000 });
await page.locator('input[placeholder="https://your-site.com"]').first().fill(SITE);
await page.getByRole('button', { name: 'Scrape', exact: true }).click();
await page.waitForSelector('.review-workspace', { timeout: 90000 });
await page.waitForFunction(() => document.querySelectorAll('.review-thumb').length > 0, null, { timeout: 60000 });
await page.locator('.review-workspace input[placeholder="Brand name"]').fill('History Test Brand');
const fileInputs = page.locator('.review-workspace input[type=file]');
await fileInputs.nth((await fileInputs.count()) - 2).setInputFiles([path.join(FIX, 'projects/photo1.jpg'), path.join(FIX, 'projects/photo2.jpg')]);
await sleep(500);
await fileInputs.last().setInputFiles(path.join(FIX, 'projects/logo.png'));
await sleep(700);
await studio();
await page.getByRole('button', { name: '30 fps', exact: true }).click();
await setRangeEl(page.locator('input[type=range][min="5"][max="30"]'), 5);
await sizeBtn('1:1').click();
await sleep(300);
await review();
await approveCurrent();
check('setup: 1:1 approved', /Approved/.test(await page.locator('.review-approval').innerText()));
await studio();

// Save as a project, so it can be reopened after a reload.
await openProjects();
await page.locator('.proj-save input').fill('Phase 7 Project');
await page.getByRole('button', { name: 'Save as new', exact: true }).click();
await page.waitForFunction(() => (document.querySelector('.proj-panel')?.innerText ?? '').includes('Saved "Phase 7 Project"'), null, { timeout: 60000 });
await closeProjects();

// B1. Injected failure: the record is failed, keeps its request, and has a hash.
failNext = 1;
await page.getByRole('button', { name: 'Export .mp4', exact: true }).click();
const failed1 = await waitRender((r) => r.status === 'failed', 'failed render');
check('failed render: recorded as failed with the error', failed1.error?.includes('Injected'), failed1.error);
check('failed render: keeps its request for retry', failed1.request !== null && failed1.outputFile === null);
check('failed render: has an input hash (64 hex chars)', /^[0-9a-f]{64}$/.test(failed1.renderInputHash));
check('failed render: project name and format are recorded', failed1.projectName === 'Phase 7 Project' && failed1.presetId === '1:1' && failed1.settings.durationSec === 5 && failed1.settings.fps === 30, `${failed1.projectName} ${failed1.presetId} ${failed1.settings.durationSec}/${failed1.settings.fps}`);

await openHistory();
const failedRow = historyRows().filter({ hasText: /failed/i }).first();
check('history: failed row shows Failed and Retry', /failed/i.test(await failedRow.innerText()) && (await failedRow.getByRole('button', { name: 'Retry', exact: true }).count()) === 1);

// B2. Retry in the same session: same request, no scrape, a done record linked to the failed one.
const scrapesBefore = scrapeCalls;
const bodiesBefore = exportBodies.length;
await failedRow.getByRole('button', { name: 'Retry', exact: true }).click();
const done2 = await waitRender((r) => r.retryOf === failed1.id && r.status === 'done', 'retry finished', 300000);
check('retry: finished as done with its file on the server', done2.status === 'done' && done2.outputFile?.startsWith('out/kirkyboy-1x1-') && done2.attempt === 2, `${done2.status} ${done2.outputFile} attempt ${done2.attempt}`);
check('retry: no scrape was made', scrapeCalls === scrapesBefore, `${scrapesBefore} -> ${scrapeCalls}`);
const retryBody = JSON.parse(exportBodies[bodiesBefore] || '{}');
const origBody = JSON.parse(exportBodies[0] || '{}');
delete retryBody.jobId; delete origBody.jobId;
check('retry: re-sent the same request (all fields except job id)', JSON.stringify(retryBody) === JSON.stringify(origBody) && exportBodies.length === bodiesBefore + 1);
const failedAfter = (await readRenders()).find((r) => r.id === failed1.id);
check('retry: the failed record stays failed (history is not overwritten)', failedAfter?.status === 'failed');

// B3. Download again from the server.
const downloadRow = historyRows().filter({ hasText: /done/i }).first();
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), downloadRow.getByRole('button', { name: 'Download again', exact: true }).click()]);
const dlPath = path.join(OUT, dl.suggestedFilename());
await dl.saveAs(dlPath);
const dlSize = fs.statSync(dlPath).size;
check('download again: file name and size match the record', dl.suggestedFilename() === 'kirkyboy-1x1.mp4' && dlSize === done2.bytes, `${dl.suggestedFilename()} ${dlSize} vs ${done2.bytes}`);
await closeHistory();

// B4. Reload keeps history.
const before = (await readRenders()).length;
await page.reload({ waitUntil: 'networkidle' });
attach(page); hookRequests(page); await page.route('**/api/export', routeExport);
const after = (await readRenders()).length;
check('reload: history is kept', after === before && after >= 2, `${before} -> ${after}`);
await openHistory();
check('reload: failed record still offers Retry', (await historyRows().filter({ hasText: 'Failed' }).first().getByRole('button', { name: 'Retry', exact: true }).count()) === 1);

// B5. Retry after reload with an unsaved, reset project: must be refused (the project differs), and no render starts.
const countBeforeRetry = (await readRenders()).length;
await historyRows().filter({ hasText: 'Failed' }).first().getByRole('button', { name: 'Retry', exact: true }).click();
await sleep(1500);
const msg5 = await historyMsg();
check('retry after reload: refused when the project differs', /changed|Approve/.test(msg5) && (await readRenders()).length === countBeforeRetry, msg5);
await closeHistory().catch(() => {});

// B6. Reopen the saved project; the failed render can now be retried after approval (hash matches).
await openProjects();
const row = page.locator('.proj-row').filter({ hasText: 'Phase 7 Project' });
await row.getByRole('button', { name: 'Open', exact: true }).click();
await sleep(2500);
await closeProjects().catch(() => {});
check('reopen: header shows the saved project name', (await page.getByTitle('Saved projects').innerText()).includes('Phase 7 Project'), await page.getByTitle('Saved projects').innerText().catch(() => ''));
await review();
await approveCurrent();
await studio();
await openHistory();
await historyRows().filter({ hasText: 'Failed' }).first().getByRole('button', { name: 'Retry', exact: true }).click();
const done6 = await waitRender((r) => r.retryOf === failed1.id && r.status === 'done' && r.attempt === 2 && r.id !== done2.id, 'retry after reopen', 300000).catch((e) => null);
const msg6 = await historyMsg();
check('retry after reopen: same render inputs as the failed render, so it finishes', !!done6, done6 ? '' : msg6);
await closeHistory().catch(() => {});

// B7. Reload during a render: the page loses the request; the server finishes; history catches up.
await studio();
await page.getByRole('button', { name: 'Export .mp4', exact: true }).click();
const running = await waitRender((r) => r.status === 'rendering', 'render started', 30000);
await sleep(3000);
await page.reload({ waitUntil: 'networkidle' });
attach(page); hookRequests(page); await page.route('**/api/export', routeExport);
const stillRec = (await readRenders()).find((r) => r.id === running.id);
check('reload during render: record kept as rendering', stillRec?.status === 'rendering', stillRec?.status);
await openHistory();
let finished = null;
for (let i = 0; i < 150 && !finished; i++) {
  await page.getByRole('button', { name: 'Check server status', exact: true }).click({ noWaitAfter: true }); // plain button, no navigation
  await sleep(2000);
  const r = (await readRenders()).find((x) => x.id === running.id);
  if (r && r.status !== 'rendering') finished = r;
  else await sleep(3000);
}
check('reload during render: server finishes it and history shows done with the file', finished?.status === 'done' && finished.outputFile?.startsWith('out/kirkyboy-1x1-'), finished ? `${finished.status} ${finished.outputFile}` : 'still rendering');
await closeHistory().catch(() => {});

check('no JS page errors', pageErrors.length === 0, pageErrors.join(' | '));
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} checks passed`);
await context.close();
process.exit(passed === results.length ? 0 : 1);
