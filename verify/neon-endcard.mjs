// Neon flicker in the end card (4.0–4.6 s). The end card shows the brand name and site only when those toggles are on.
// The cut-free clips (verify/anim-cutfree.mjs) had brandName off, so the end card was empty. This renders `none`
// (control) and `neon` with brandName and cta on, through /api/export. Measure with verify/neon-endcard-frames.py.
// Run: node verify/neon-endcard.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = JSON.parse(fs.readFileSync(path.join(APP, 'out/jobs/1798609317742-noghoa.json'), 'utf8'));
const results = [];
for (const anim of ['none', 'neon']) {
  const payload = {
    ...base,
    durationSec: 5, fps: 30, presetId: '1:1',
    images: [], fx: [],
    toggles: { text: true, brandName: true, shout: false, headline: true, cta: true, logo: false },
    typography: { ...base.typography, textAnim: anim },
  };
  delete payload.error;
  const res = await fetch('http://localhost:5174/api/export', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(3600000) });
  const entry = { animation: anim, status: res.status, jobId: res.headers.get('x-kirkyboy-job'), file: null };
  if (res.ok) {
    entry.file = `verify/results/neon-endcard-${anim}-5s-30fps-1x1.mp4`;
    fs.writeFileSync(path.join(APP, entry.file), Buffer.from(await res.arrayBuffer()));
  } else entry.error = (await res.text()).slice(0, 300);
  results.push(entry);
  console.log(JSON.stringify(entry));
}
fs.writeFileSync(path.join(APP, 'verify/results/neon-endcard.json'), JSON.stringify(results, null, 2));
