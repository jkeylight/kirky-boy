// Pure checks for the reel cover crop and time clamp (src/lib/cover.ts). Run: node verify/cover-checks.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const app = resolve(new URL('..', import.meta.url).pathname);
const out = join(mkdtempSync(join(tmpdir(), 'kb-cover-')), 'cover.mjs');
execFileSync(join(app, 'node_modules/.bin/esbuild'), [join(app, 'src/lib/cover.ts'), '--bundle', '--format=esm', `--outfile=${out}`, '--log-level=error']);
const C = await import(pathToFileURL(out).href);

let pass = 0, fail = 0;
const check = (name, cond, detail = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : `  [${detail}]`}`); };
const close = (a, b) => Math.abs(a - b) < 1e-9;
const fits = (c, w, h) => c.sx >= -1e-9 && c.sy >= -1e-9 && c.sx + c.sw <= w + 1e-9 && c.sy + c.sh <= h + 1e-9;

check('output is 1080×1440 (3:4)', C.COVER_W === 1080 && C.COVER_H === 1440 && close(C.COVER_W / C.COVER_H, 0.75));

const tall = C.coverCrop(1080, 1920);
check('9:16 source: keeps full width, cuts 240 px top and bottom', close(tall.sx, 0) && close(tall.sy, 240) && close(tall.sw, 1080) && close(tall.sh, 1440), JSON.stringify(tall));
const wide = C.coverCrop(1920, 1080);
check('16:9 source: keeps full height, cuts sides', close(wide.sy, 0) && close(wide.sh, 1080) && close(wide.sx, 555) && close(wide.sw, 810), JSON.stringify(wide));
const exact = C.coverCrop(1080, 1440);
check('already 3:4: no crop', close(exact.sx, 0) && close(exact.sy, 0) && close(exact.sw, 1080) && close(exact.sh, 1440), JSON.stringify(exact));
const fourFive = C.coverCrop(1080, 1350);
check('4:5 source: crop is 3:4 and inside the frame', close(fourFive.sw / fourFive.sh, 0.75) && fits(fourFive, 1080, 1350), JSON.stringify(fourFive));
const sizes = [[1080, 1920], [1920, 1080], [1080, 1080], [720, 1280], [3000, 1000], [1000, 3000]];
check('crop ratio is 3:4 and inside the frame for odd sizes', sizes.every(([w, h]) => { const c = C.coverCrop(w, h); return close(c.sw / c.sh, 0.75) && fits(c, w, h); }), JSON.stringify(sizes.map(([w, h]) => C.coverCrop(w, h))));

check('clampTime: negative → 0', C.clampTime(-1, 5) === 0);
check('clampTime: NaN → 0', C.clampTime(NaN, 5) === 0);
check('clampTime: no duration → 0', C.clampTime(3, 0) === 0 && C.clampTime(3, NaN) === 0);
check('clampTime: inside the video is unchanged', C.clampTime(2.5, 5) === 2.5);
check('clampTime: past the end stops just before it', C.clampTime(9, 5) < 5 && C.clampTime(9, 5) > 4.99);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
