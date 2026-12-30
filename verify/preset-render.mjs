// Typography preset + mapped layout, through the real /api/export path (Phase 6 follow-up).
// Two 5 s / 30 fps 1:1 clips from one saved job, same template (layout split-h, which Kirkyboy maps to split-screen):
//   A = with a typography preset (lineHeight, letterSpacing, uppercase, durationMs, easing)
//   B = no preset (original look)
// Results: verify/results/preset-render.json and the two MP4s. Run: node verify/preset-render.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = JSON.parse(fs.readFileSync(path.join(APP, 'out/jobs/1798609317742-noghoa.json'), 'utf8'));
const template = { ...base.template, layout: 'split-h' };
const preset = { lineHeight: 0.95, letterSpacing: '0.04em', uppercase: true, durationMs: 900, easing: 'cubic-bezier(0.65,0,0.35,1)' };
const runs = [
  { key: 'A-preset', typography: { ...base.typography, textAnim: 'fade-rise', preset } },
  { key: 'B-no-preset', typography: { ...base.typography, textAnim: 'fade-rise' } },
];
const results = [];
for (const r of runs) {
  const payload = { ...base, durationSec: 5, fps: 30, presetId: '1:1', template, typography: r.typography };
  delete payload.error;
  const t0 = Date.now();
  let res, bytes = null, errText = '';
  try {
    res = await fetch('http://localhost:5174/api/export', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(3600000) });
    if (res.ok) bytes = Buffer.from(await res.arrayBuffer()); else errText = (await res.text()).slice(0, 300);
  } catch (e) { errText = String(e); }
  const secs = Math.round((Date.now() - t0) / 1000);
  let file = null;
  if (bytes) { file = `verify/results/preset-${r.key}-5s-30fps-1x1.mp4`; fs.writeFileSync(path.join(APP, file), bytes); }
  const entry = { run: r.key, status: res?.status ?? 0, seconds: secs, jobId: res?.headers.get('x-kirkyboy-job') ?? null, file, bytes: bytes?.length ?? 0, error: errText || null };
  results.push(entry);
  console.log(`${r.key}: HTTP ${entry.status} in ${secs}s job=${entry.jobId} bytes=${entry.bytes} ${errText}`);
}
fs.writeFileSync(path.join(APP, 'verify/results/preset-render.json'), JSON.stringify({ preset, layoutSent: 'split-h', results }, null, 2));
console.log('done');
