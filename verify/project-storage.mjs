// Saved projects: storage rules, without rendering. Needs dev server :5173.
// Covers: save two projects, delete one (its files are cleared, shared-nothing), reload keeps state,
// invalid and newer-schema records are not listed, and a missing file blocks opening without changing the session.
// Run: node verify/project-storage.mjs [outDir]
import { chromium } from '/home/user/my-hook/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const OUT = process.argv[2] ?? '/tmp/kb/project-storage';
const PROFILE = '/tmp/kb/storage-profile';
const BIN = '/home/user/my-hook/node_modules/.remotion/chrome-headless-shell/158.0.8127.2-remotion-v3/linux64/chrome-headless-shell-linux64/chrome-headless-shell';
fs.rmSync(PROFILE, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, cond, detail = '') => { results.push(!!cond); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${String(detail).slice(0, 160)}]` : ''}`); };
const context = await chromium.launchPersistentContext(PROFILE, { executablePath: BIN, args: ['--no-sandbox', '--disable-gpu'], viewport: { width: 1568, height: 872 } });
const page = context.pages()[0] ?? (await context.newPage());
const errs = []; page.on('pageerror', (e) => errs.push(String(e))); page.on('dialog', (d) => d.accept());
const idb = (fn, arg) => page.evaluate(fn, arg);
const countStore = (store) => idb((store) => new Promise((res, rej) => {
  const r = indexedDB.open('kirkyboy');
  r.onsuccess = () => { try { const c = r.result.transaction(store, 'readonly').objectStore(store).count(); c.onsuccess = () => res(c.result); c.onerror = () => rej(c.error); } catch (e) { rej(e); } };
  r.onerror = () => rej(r.error);
}), store);
const openPanel = async () => { await page.getByTitle('Saved projects').click(); await page.waitForSelector('.proj-panel'); await page.waitForTimeout(250); };
const closePanel = async () => { await page.getByRole('button', { name: 'Close', exact: true }).click(); await page.waitForTimeout(150); };
const saveAsNew = async (name) => {
  await openPanel();
  await page.locator('.proj-save input').fill(name);
  await page.getByRole('button', { name: 'Save as new', exact: true }).click();
  await page.waitForFunction((n) => (document.querySelector('.proj-panel')?.innerText ?? '').includes(`Saved "${n}"`), name, { timeout: 60000 });
  await closePanel();
};
const rows = () => page.locator('.proj-row');
const panelStatus = () => page.locator('.proj-panel').innerText();

await page.goto('http://localhost:5173/', { waitUntil: 'networkidle', timeout: 60000 });
// Opening the panel makes the app create its database (stores included) before we count anything.
await openPanel();
await closePanel();
const baseAssets0 = await countStore('assets');
// Give the project a brand name that is not the default, so restoring it can be checked.
const brandInput = await page.evaluateHandle(() => [...document.querySelectorAll('input')].find((i) => i.value === 'BJORN ELSA'));
await brandInput.asElement().fill('Acme Brand');
await saveAsNew('Storage A');
const assetsA = await countStore('assets');
check('save writes files as assets', assetsA > baseAssets0, `${baseAssets0} -> ${assetsA}`);
await saveAsNew('Storage B');
const assetsAB = await countStore('assets');
check('second project adds its own asset copies', assetsAB > assetsA, `${assetsA} -> ${assetsAB}`);

await openPanel();
check('two projects listed', (await rows().count()) === 2, `rows=${await rows().count()}`);
await rows().filter({ hasText: 'Storage B' }).getByRole('button', { name: 'Delete', exact: true }).click();
check('delete asks for confirmation first (still listed)', (await rows().count()) === 2);
await rows().filter({ hasText: 'Storage B' }).getByRole('button', { name: 'Confirm delete', exact: true }).click();
// The app reports "Project deleted." only after the files are cleared and the list is reloaded.
await page.waitForFunction(() => (document.querySelector('.proj-panel')?.innerText ?? '').includes('Project deleted.'), null, { timeout: 60000 });
check('confirmed delete removes the project', (await rows().count()) === 1 && (await rows().first().innerText()).includes('Storage A'));
check('delete clears the files only that project used', (await countStore('assets')) === assetsA, `assets=${await countStore('assets')} want ${assetsA}`);
await closePanel();

// Reload: the saved project and its files come back from IndexedDB.
await page.reload({ waitUntil: 'networkidle' });
await openPanel();
check('project list survives a page reload', (await rows().count()) === 1);
await rows().first().getByRole('button', { name: 'Open', exact: true }).click();
await page.waitForFunction(() => !document.querySelector('.proj-panel'), null, { timeout: 60000 });
await page.waitForTimeout(400);
const brandAfterReopen = await page.evaluate(() => [...document.querySelectorAll('input')].some((i) => i.value === 'Acme Brand'));
check('reopen after reload restores the saved brand name', brandAfterReopen);
check('header shows the opened project', /Storage A/.test(await page.getByTitle('Saved projects').innerText()));

// Missing file: delete one asset behind the app's back, then opening must refuse and keep the session.
const beforeBrand = await page.locator('.topbar').innerText();
const firstAssetId = await idb(() => new Promise((res, rej) => {
  const r = indexedDB.open('kirkyboy');
  r.onsuccess = () => { const q = r.result.transaction('assets', 'readonly').objectStore('assets').getAllKeys(); q.onsuccess = () => res(q.result[0]); q.onerror = () => rej(q.error); };
  r.onerror = () => rej(r.error);
}));
await idb((id) => new Promise((res, rej) => {
  const r = indexedDB.open('kirkyboy');
  r.onsuccess = () => { const t = r.result.transaction('assets', 'readwrite'); t.objectStore('assets').delete(id); t.oncomplete = () => res(); t.onerror = () => rej(t.error); };
  r.onerror = () => rej(r.error);
}), firstAssetId);
// Mark the current session as different so a successful open would be visible.
await page.locator('.review-workspace, .topbar').first().waitFor().catch(() => {});
await page.getByRole('button', { name: 'Clear All', exact: true }).click();
await page.waitForTimeout(400);
const clearedBrand = await page.locator('.topbar').innerText();
await openPanel();
await rows().first().getByRole('button', { name: 'Open', exact: true }).click();
await page.waitForTimeout(1200);
const status = await panelStatus();
check('missing file: open reports it', /no longer|missing|Re-upload/i.test(status), status.slice(-200));
check('missing file: session is not replaced', (await page.getByTitle('Saved projects').innerText()).includes('Projects'));
await closePanel();

// Invalid records are kept in storage but never listed.
await idb(() => new Promise((res, rej) => {
  const r = indexedDB.open('kirkyboy');
  r.onsuccess = () => { const t = r.result.transaction('projects', 'readwrite'); const s = t.objectStore('projects');
    s.put({ kind: 'kirkyboy-project', schema: 9, id: 'bad-schema', name: 'Future', createdAt: 1, updatedAt: 1, state: {} });
    s.put({ kind: 'something-else', schema: 1, id: 'bad-kind', name: 'Other', createdAt: 1, updatedAt: 1, state: {} });
    t.oncomplete = () => res(); t.onerror = () => rej(t.error); };
  r.onerror = () => rej(r.error);
}));
await openPanel();
check('invalid records are not listed (only the valid project)', (await rows().count()) === 1, `rows=${await rows().count()}`);
await closePanel();
check('invalid records remain in storage', (await countStore('projects')) === 3, `records=${await countStore('projects')}`);
check('no JS page errors', errs.length === 0, errs.join(' | '));

await context.close();
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} checks passed`);
process.exit(pass === results.length ? 0 : 1);
