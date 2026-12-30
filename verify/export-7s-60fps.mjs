// Phase 1 gap: the default-length export (7 s, 60 fps) through the real /api/export, then ffprobe on the file.
// Payload: the saved 9:16 job (out/jobs/1798609229867-fr4skh.json), only duration and fps change.
// Run: node verify/export-7s-60fps.mjs   (writes verify/results/export-7s-60fps-9x16.mp4 and export-7s-60fps.json)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FFPROBE = '/home/user/my-hook/node_modules/@remotion/compositor-linux-x64-gnu/ffprobe';
const base = JSON.parse(fs.readFileSync(path.join(APP, 'out/jobs/1798609229867-fr4skh.json'), 'utf8'));
const payload = { ...base, presetId: '9:16', durationSec: 7, fps: 60 };
delete payload.error;
const t0 = Date.now();
const res = await fetch('http://localhost:5174/api/export', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(3600000) });
const secs = Math.round((Date.now() - t0) / 1000);
const entry = { status: res.status, seconds: secs, jobId: res.headers.get('x-kirkyboy-job'), file: null, bytes: 0, error: null, probe: null };
if (res.ok) {
  const bytes = Buffer.from(await res.arrayBuffer());
  entry.file = 'verify/results/export-7s-60fps-9x16.mp4';
  entry.bytes = bytes.length;
  fs.writeFileSync(path.join(APP, entry.file), bytes);
  const out = execFileSync(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=width,height,r_frame_rate,nb_read_frames,codec_name,pix_fmt:format=duration', '-of', 'json', path.join(APP, entry.file)]).toString();
  entry.probe = JSON.parse(out);
} else {
  entry.error = (await res.text()).slice(0, 600);
}
fs.writeFileSync(path.join(APP, 'verify/results/export-7s-60fps.json'), JSON.stringify(entry, null, 2));
console.log(JSON.stringify(entry, null, 2));
