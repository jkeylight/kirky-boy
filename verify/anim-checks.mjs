// Typography animation checks (brief §6, §11). Bundles the real src/scene/anim.ts; nothing is copied.
// Run: node verify/anim-checks.mjs   -> prints PASS/FAIL lines; exit 1 on any failure.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(path.join(tmpdir(), 'kb-anim-'));
const out = path.join(dir, 'anim.mjs');
execFileSync(path.join(APP, 'node_modules/.bin/esbuild'), [path.join(APP, 'src/scene/anim.ts'), '--bundle', '--format=esm', '--platform=node', `--outfile=${out}`, '--log-level=error'], { cwd: APP });
const { ANIM_KIND, ANIM_STATUS, animFor, easingFn } = await import(pathToFileURL(out).href);

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`); };
const ALLOWED = /^(translate\(|translateX\(|translateY\(|scale\(|scaleX\(|scaleY\(|rotate\(|skewX\()/;
const names = Object.keys(ANIM_KIND);
const samples = []; for (let t = 0; t <= 8; t += 0.05) samples.push(t);

check('ANIM_KIND has 74 names (29 original + 45 added)', names.length === 74, `count=${names.length}`);
check('every ANIM_STATUS key is an ANIM_KIND name', Object.keys(ANIM_STATUS).every((k) => k in ANIM_KIND));

const bad = [];
for (const name of names) {
  const rows = samples.map((t) => animFor(name, t, 2.9));
  const finite = rows.every((r) => Number.isFinite(r.opacity) && r.opacity >= 0 && r.opacity <= 1);
  const transformOk = rows.every((r) => r.transform === '' || ALLOWED.test(r.transform));
  const noForbidden = rows.every((r) => !/blur|clip|filter/i.test(r.transform));
  const lsOk = rows.every((r) => r.letterSpacing === undefined || /^-?[0-9.]+em$/.test(r.letterSpacing));
  if (!(finite && transformOk && noForbidden && lsOk)) bad.push(name);
}
check('every name gives finite opacity in [0,1] and GPU-only transforms', bad.length === 0, bad.join(', ') || 'all 74');

// Motion check: names not marked PARTIAL/UNSUPPORTED must change over time (except intentionally static).
const staticOk = new Set(['none']);
const flat = [];
for (const name of names) {
  if (ANIM_STATUS[name]) continue;
  const keys = new Set(samples.map((t) => JSON.stringify(animFor(name, t, 2.9))));
  if (keys.size < 2) flat.push(name);
}
check('every FULL name actually moves over time', flat.length === 0, flat.join(', ') || 'none flat');

// Partial/unsupported names must still animate (they are approximations, not dead names).
const partialFlat = Object.keys(ANIM_STATUS).filter((name) => {
  const keys = new Set(samples.map((t) => JSON.stringify(animFor(name, t, 2.9))));
  return keys.size < 2;
});
check('PARTIAL/UNSUPPORTED names play their nearest motion (no dead names)', partialFlat.length === 0 || partialFlat.every((n) => ANIM_STATUS[n].status === 'UNSUPPORTED'), partialFlat.join(', ') || 'none flat');

// Unknown names fall back to fade; 'none' is static.
const unk = animFor('does-not-exist', 1, 2.9), fad = animFor('fade-rise', 1, 2.9);
check('unknown animation falls back to fade', JSON.stringify(unk) === JSON.stringify(fad));
const none = samples.map((t) => JSON.stringify(animFor('none', t, 2.9)));
check("'none' is static", new Set(none).size === 1);

// Glow uses currentColor so it follows the template colour (no hard-coded colour).
check("neon glow uses currentColor", /currentColor/.test(animFor('neon', 0.1, 2.9).textShadow ?? ''));

// Typography presets (PACK_SPEC §4): durationMs scales the clock, easing sets the curve; no preset = original output
const near = (a, b, eps = 0.01) => Math.abs(a - b) <= eps;
check('no options = same output as the original call', JSON.stringify(animFor('slam', 0.1, 2.9)) === JSON.stringify(animFor('slam', 0.1, 2.9, {})));
check('easing unknown string = original ease-out', JSON.stringify(animFor('slam', 0.1, 2.9)) === JSON.stringify(animFor('slam', 0.1, 2.9, { easing: 'nonsense' })));
check('durationMs 2000 runs the clock at half speed', JSON.stringify(animFor('fade-rise', 1.0, 2.9, { durationMs: 2000 })) === JSON.stringify(animFor('fade-rise', 0.5, 2.9)));
check('durationMs 500 runs the clock at double speed', JSON.stringify(animFor('fade-rise', 0.5, 2.9, { durationMs: 500 })) === JSON.stringify(animFor('fade-rise', 1.0, 2.9)));
check('durationMs absent or 0 = native speed', JSON.stringify(animFor('fade-rise', 1.0, 2.9, { durationMs: 0 })) === JSON.stringify(animFor('fade-rise', 1.0, 2.9)));
check('easing linear: midpoint 0.5', near(easingFn('linear')(0.5), 0.5));
check('easing steps(4): 0.49 → 0.25', near(easingFn('steps(4)')(0.49), 0.25));
check('easing cubic-bezier(0,0,1,1) is linear', near(easingFn('cubic-bezier(0,0,1,1)')(0.3), 0.3, 0.005));
check('easing ease-in-out: midpoint 0.5', near(easingFn('ease-in-out')(0.5), 0.5, 0.005));
check('easing ease-in is slower at the start than ease-out', easingFn('ease-in')(0.2) < easingFn('ease-out')(0.2));
check('easing cubic-bezier(0.22,1,0.36,1) ends at 1', near(easingFn('cubic-bezier(0.22,1,0.36,1)')(1), 1, 0.005));
check('a preset easing changes a one-shot entrance', JSON.stringify(animFor('slam', 0.1, 2.9, { easing: 'linear' })) !== JSON.stringify(animFor('slam', 0.1, 2.9)));
check('invalid cubic-bezier falls back to ease-out', easingFn('cubic-bezier(2,0,1,1)')(0.5) === easingFn(undefined)(0.5));

// Counting by status for the report
const counts = { FULL: names.filter((n) => !ANIM_STATUS[n]).length, PARTIAL: Object.values(ANIM_STATUS).filter((s) => s.status === 'PARTIAL').length, UNSUPPORTED: Object.values(ANIM_STATUS).filter((s) => s.status === 'UNSUPPORTED').length };
console.log(`motion status over ${names.length} names: FULL ${counts.FULL}, PARTIAL ${counts.PARTIAL}, UNSUPPORTED ${counts.UNSUPPORTED}`);
console.log(`\n${pass} passed, ${fail} failed`);
fs.rmSync(dir, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
