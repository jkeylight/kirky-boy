// Renders one 5 s / 30 fps 1:1 clip per typography animation through the real /api/export path.
// Base payload = a saved job (verify uses out/jobs/1798609317742-noghoa.json); only typography.textAnim changes.
// Run: node verify/anim-render.mjs compress neon shake   (sequential; logs to stdout; results in verify/results/anim-render.json)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = JSON.parse(fs.readFileSync(path.join(APP, 'out/jobs/1798609317742-noghoa.json'), 'utf8'));
const kinds = process.argv.slice(2);
if (!kinds.length) { console.error('usage: node verify/anim-render.mjs <animation> ...'); process.exit(2); }
const results = [];
for (const anim of kinds) {
  const payload = { ...base, durationSec: 5, fps: 30, presetId: '1:1', typography: { ...base.typography, textAnim: anim } };
  delete payload.error;
  const t0 = Date.now();
  let res, bytes = null, errText = '';
  try {
    res = await fetch('http://localhost:5174/api/export', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(3600000) });
    if (res.ok) bytes = Buffer.from(await res.arrayBuffer()); else errText = (await res.text()).slice(0, 300);
  } catch (e) { errText = String(e); }
  const secs = Math.round((Date.now() - t0) / 1000);
  const jobId = res?.headers.get('x-kirkyboy-job') ?? null;
  let file = null;
  if (bytes) {
    file = `verify/results/anim-${anim}-5s-30fps-1x1.mp4`;
    fs.writeFileSync(path.join(APP, file), bytes);
  }
  const entry = { animation: anim, status: res?.status ?? 0, seconds: secs, jobId, file, bytes: bytes?.length ?? 0, error: errText || null };
  results.push(entry);
  console.log(`${anim}: HTTP ${entry.status} in ${secs}s job=${jobId} bytes=${entry.bytes} ${errText}`);
}
fs.mkdirSync(path.join(APP, 'verify/results'), { recursive: true });
fs.writeFileSync(path.join(APP, 'verify/results/anim-render.json'), JSON.stringify(results, null, 2));
console.log('done');
