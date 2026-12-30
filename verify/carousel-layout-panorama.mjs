// Carousel layout check with a panorama. The layout gap run (verify/gaps-renders.mjs) had no panorama, and the five
// carousel-* layouts drew black. This renders carousel-panorama with public/brand/panorama.jpg as panoramaUrl.
// Run: node verify/carousel-layout-panorama.mjs   (writes verify/results/carousel-panorama-with-panorama-5s-30fps-1x1.mp4)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = JSON.parse(fs.readFileSync(path.join(APP, 'out/jobs/1798609229867-fr4skh.json'), 'utf8'));
const pano = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(APP, 'public/brand/panorama.jpg')).toString('base64');
const payload = { ...base, presetId: '1:1', durationSec: 5, fps: 30, template: { ...base.template, layout: process.env.LAYOUT || 'carousel-panorama' }, panoramaUrl: pano, slideCount: 6 };
delete payload.error;
const res = await fetch('http://localhost:5174/api/export', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(3600000) });
if (!res.ok) { console.log('HTTP', res.status, (await res.text()).slice(0, 300)); process.exit(1); }
const file = 'verify/results/' + (process.env.LAYOUT || 'carousel-panorama') + '-with-panorama-5s-30fps-1x1.mp4';
fs.writeFileSync(path.join(APP, file), Buffer.from(await res.arrayBuffer()));
console.log('ok', file);
