// Cut-free motion clips for `neon` and `shake` (Phase 6 caveat). Same saved payload as anim-render.mjs, but:
//  - images: [] and fx: []  (no image cycling, no grain layer; the scene's cut index then changes nothing visible)
//  - only the headline is on
//  - `none` is the control (static text): any change in the frames is then not from the motion
// Renders through the real /api/export. Measure with verify/anim-cutfree-frames.py.
// Run: node verify/anim-cutfree.mjs   (writes verify/results/anim-cutfree-*.mp4 and anim-cutfree.json)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = JSON.parse(fs.readFileSync(path.join(APP, 'out/jobs/1798609317742-noghoa.json'), 'utf8'));
const kinds = process.argv.slice(2).length ? process.argv.slice(2) : ['none', 'neon', 'shake'];
const results = [];
for (const anim of kinds) {
  const payload = {
    ...base,
    durationSec: 5, fps: 30, presetId: '1:1',
    images: [], fx: [],
    toggles: { text: true, brandName: false, shout: false, headline: true, cta: false, logo: false },
    typography: { ...base.typography, textAnim: anim },
  };
  delete payload.error;
  const t0 = Date.now();
  let res, bytes = null, errText = '';
  try {
    res = await fetch('http://localhost:5174/api/export', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(3600000) });
    if (res.ok) bytes = Buffer.from(await res.arrayBuffer()); else errText = (await res.text()).slice(0, 300);
  } catch (e) { errText = String(e); }
  const secs = Math.round((Date.now() - t0) / 1000);
  let file = null;
  if (bytes) { file = `verify/results/anim-cutfree-${anim}-5s-30fps-1x1.mp4`; fs.writeFileSync(path.join(APP, file), bytes); }
  const entry = { animation: anim, status: res?.status ?? 0, seconds: secs, jobId: res?.headers.get('x-kirkyboy-job') ?? null, file, bytes: bytes?.length ?? 0, error: errText || null };
  results.push(entry);
  console.log(`${anim}: HTTP ${entry.status} in ${secs}s job=${entry.jobId} bytes=${entry.bytes} ${errText}`);
}
fs.writeFileSync(path.join(APP, 'verify/results/anim-cutfree.json'), JSON.stringify(results, null, 2));
console.log('done');
