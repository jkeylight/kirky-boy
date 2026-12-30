// Real Remotion failure (Phase 7, brief §9). Not an injected HTTP error: the payload is a valid saved export
// with `images` set to a number, so ExportScene's `[...props.images]` throws inside Remotion's render.
// Checks the server contract for a failed job: 500 with Remotion's error text, status file "failed" with that error,
// no output file, the file endpoint refuses it (409). Needs the API on :5174.
// Run: node verify/remotion-failure.mjs   (writes verify/results/remotion-failure.txt)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '..');
const API = 'http://localhost:5174';
const SOURCE = path.join(APP, 'out/jobs/1798609317742-noghoa.json');
const lines = [];
const results = [];
const check = (name, cond, detail = '') => {
  results.push(!!cond);
  const l = `${cond ? 'PASS' : 'FAIL'}  ${name}${detail !== '' ? `  [${String(detail).slice(0, 300)}]` : ''}`;
  console.log(l); lines.push(l);
};
if (!fs.existsSync(SOURCE)) { console.error('missing source payload ' + SOURCE); process.exit(2); }
const base = JSON.parse(fs.readFileSync(SOURCE, 'utf8'));
const jobId = `${Date.now()}-fail${Math.random().toString(36).slice(2, 6)}`;
const payload = { ...base, presetId: '1:1', durationSec: 5, fps: 30, images: 42, jobId };

const t0 = Date.now();
const res = await fetch(`${API}/api/export`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
const body = await res.json().catch(() => ({}));
const secs = Math.round((Date.now() - t0) / 1000);
check('export: Remotion failure returns HTTP 500', res.status === 500, `${res.status} after ${secs}s`);
check('export: response carries the client job id', body.jobId === jobId, body.jobId);
check('export: response has a non-empty error from Remotion', typeof body.error === 'string' && body.error.length > 0, body.error?.slice(-200));
check('export: error is not the injected test message', !String(body.error).includes('Injected'), '');

const st = await (await fetch(`${API}/api/jobs/${jobId}`)).json();
check('status: job is "failed"', st.state === 'failed', st.state);
check('status: failed job stores the same error', typeof st.error === 'string' && st.error.length > 0, String(st.error).slice(-200));
check('status: no output file is recorded', !st.outputFile, st.outputFile ?? '');

const file = await fetch(`${API}/api/jobs/${jobId}/file`);
check('file: a failed job has no file to download (409)', file.status === 409, file.status);

const outPath = path.join(APP, 'out', `kirkyboy-1x1-${jobId}.mp4`);
check('disk: no MP4 was written', !fs.existsSync(outPath), outPath);

const summary = `${results.filter(Boolean).length}/${results.length} checks passed`;
console.log(`\n${summary}`);
lines.push('', summary, `job ${jobId}`, `error (tail): ${String(body.error ?? '').slice(-600)}`);
fs.writeFileSync(path.join(HERE, 'results', 'remotion-failure.txt'), lines.join('\n') + '\n');
process.exit(results.every(Boolean) ? 0 : 1);
