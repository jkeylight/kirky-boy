// Reproduce the 4:5 left-edge strip (Phase 5 open item). Renders a 4:5, 5 s, 30 fps clip through /api/export
// from the saved 4:5 job, then measures the left and right edge columns of frame 2 s.
// Run: node verify/strip-4x5.mjs [outName] [framingJSON]   (writes verify/results/strip-4x5-<outName>.mp4 and .json)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FF = '/home/user/my-hook/node_modules/@remotion/compositor-linux-x64-gnu/ffmpeg';
const name = process.argv[2] ?? 'current';
const base = JSON.parse(fs.readFileSync(path.join(APP, 'out/jobs/1798609275659-s60plq.json'), 'utf8'));
const framingOverride = process.argv[3] ? JSON.parse(process.argv[3]) : null; // e.g. '{"zoom":1,"x":0,"y":0}'
const payload = { ...base, presetId: '4:5', durationSec: 5, fps: 30, ...(framingOverride ? { framing: framingOverride } : {}) };
delete payload.error;
const res = await fetch('http://localhost:5174/api/export', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(3600000) });
const entry = { name, status: res.status, jobId: res.headers.get('x-kirkyboy-job'), framing: payload.framing, file: null };
if (res.ok) {
  const file = `verify/results/strip-4x5-${name}.mp4`;
  fs.writeFileSync(path.join(APP, file), Buffer.from(await res.arrayBuffer()));
  entry.file = file;
  const png = `/tmp/kb/strip-${name}-2s.png`;
  execFileSync(FF, ['-v', 'error', '-y', '-ss', '2', '-i', path.join(APP, file), '-frames:v', '1', '-vf', 'format=gray', png]);
  entry.frame = png;
} else {
  entry.error = (await res.text()).slice(0, 400);
}
fs.writeFileSync(path.join(APP, `verify/results/strip-4x5-${name}.json`), JSON.stringify(entry, null, 2));
console.log(JSON.stringify(entry));
