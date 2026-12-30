// Renders for the four verification gaps (2026-12-28), sequential, through the real /api/export:
//  A. 30 s clip, 9:16, 30 fps (length gap)
//  B. 7 s, 60 fps, presets other than 9:16 (preset gap)
//  C. one 5 s, 30 fps, 1:1 clip per layout, all 17 KNOWN_LAYOUTS (layout gap; magazine-cover also shows the ticker)
// Base payload = saved job out/jobs/1798609229867-fr4skh.json (9:16 job; full toggles, images, FX as saved).
// Results: verify/results/gaps-renders.json (written after every render). Run: node verify/gaps-renders.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RESULTS = path.join(APP, 'verify/results/gaps-renders.json');
const base = JSON.parse(fs.readFileSync(path.join(APP, 'out/jobs/1798609229867-fr4skh.json'), 'utf8'));
const LAYOUTS = ['pinned-logo', 'flash-cut', 'editorial-kenburns', 'magazine-cover', 'kinetic-punch', 'split-screen', 'minimal-dark', 'minimal-light', 'grid-flash', 'triptych', 'reel-story-cta', 'film-grain', 'carousel-panorama', 'carousel-continuity', 'carousel-seam-cut', 'carousel-slow-pan', 'carousel-edge-match'];
const jobs = [
  { group: 'length', name: '30s-9x16-30fps', presetId: '9:16', durationSec: 30, fps: 30 },
  ...['4:5', '1:1', '3:4', '16:9', '21:9'].map((p) => ({ group: 'preset', name: `7s-60fps-${p.replace(':', 'x')}`, presetId: p, durationSec: 7, fps: 60 })),
  ...LAYOUTS.map((l) => ({ group: 'layout', name: `layout-${l}`, presetId: '1:1', durationSec: 5, fps: 30, layout: l })),
];
const results = [];
for (const j of jobs) {
  const payload = { ...base, presetId: j.presetId, durationSec: j.durationSec, fps: j.fps };
  if (j.layout) payload.template = { ...base.template, layout: j.layout };
  delete payload.error;
  const t0 = Date.now();
  let res, bytes = null, errText = '';
  try {
    res = await fetch('http://localhost:5174/api/export', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(3600000) });
    if (res.ok) bytes = Buffer.from(await res.arrayBuffer()); else errText = (await res.text()).slice(0, 300);
  } catch (e) { errText = String(e); }
  const entry = { group: j.group, name: j.name, presetId: j.presetId, durationSec: j.durationSec, fps: j.fps, layout: j.layout ?? null, status: res?.status ?? 0, seconds: Math.round((Date.now() - t0) / 1000), jobId: res?.headers.get('x-kirkyboy-job') ?? null, file: null, bytes: bytes?.length ?? 0, error: errText || null };
  if (bytes) { entry.file = `verify/results/gaps-${j.name}.mp4`; fs.writeFileSync(path.join(APP, entry.file), bytes); }
  results.push(entry);
  fs.writeFileSync(RESULTS, JSON.stringify(results, null, 2));
  console.log(`${j.name}: HTTP ${entry.status} in ${entry.seconds}s bytes=${entry.bytes} ${errText}`);
}
console.log('ALL DONE');
