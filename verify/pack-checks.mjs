// Pack validation and merge checks (brief §8, §11). Bundles the real pack modules; nothing is copied.
// Run: node verify/pack-checks.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(path.join(tmpdir(), 'kb-pack-'));
const out = path.join(dir, 'pack.mjs');
execFileSync(path.join(APP, 'node_modules/.bin/esbuild'), [path.join(APP, 'src/lib/pack.ts'), '--bundle', '--format=esm', '--platform=node', `--outfile=${out}`, '--log-level=error'], { cwd: APP });
const P = await import(pathToFileURL(out).href);
const { parsePack, mergeTemplates, toAppFx, hashContent, PACK_KIND, PACK_VERSION } = P;
const TM_DIR = process.env.TM_DIR ?? path.resolve(APP, '..', 'kirkyboy-template-maker');
const tmPack = fs.readFileSync(path.join(TM_DIR, 'src/lib/pack.ts'), 'utf8');

let pass = 0, fail = 0, gaps = [];
const check = (name, ok, detail = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`); };
const rejects = (json) => { try { parsePack(json); return false; } catch (e) { return e.name === 'InvalidPackError'; } };
const style = (o = {}) => ({ id: 'style/x/a', name: 'A', family: 'Fast Hook & Strobe', description: 'd', layout: 'pinned-logo', bg: '#000', fg: '#fff', accent: '#fff', letterSpacing: '0em', uppercase: false, scrimOpacity: 0.4, imageFilter: 'none', cutSpeed: 'fast', motion: 'pulse', ...o });
const pack = (o = {}) => JSON.stringify({ kind: PACK_KIND, version: PACK_VERSION, exportedAt: 'x', style: [style()], typography: [], ...o });

check('valid pack is accepted', !rejects(pack()));
check('invalid JSON is rejected', rejects('{nope'));
check('wrong kind is rejected', rejects(pack({ kind: 'other' })));
check('wrong version is rejected', rejects(pack({ version: 99 })));
check('missing style array is rejected', rejects(JSON.stringify({ kind: PACK_KIND, version: PACK_VERSION, typography: [] })));
check('style item without id is rejected', rejects(pack({ style: [{ ...style(), id: undefined }] })));
check('style item without name is rejected', rejects(pack({ style: [{ ...style(), name: 42 }] })));
check('style item that is not an object is rejected', rejects(pack({ style: ['nope'] })));
check('typography item without id is rejected', rejects(pack({ typography: [{ name: 'T' }] })));
// Template Maker checks each item's id and name. Kirkyboy must do the same (see §8 validation).
const tmChecksItems = /item\.id !== 'string'|typeof item\.id/.test(tmPack);
check('Template Maker checks item id and name (reference)', tmChecksItems);

// merge: duplicate id and duplicate content are skipped, never overwritten
const existing = [style()];
const sameId = mergeTemplates([style({ name: 'changed' })], existing);
check('same id is skipped, existing kept', sameId.added === 0 && sameId.merged[0].name === 'A', `added=${sameId.added}`);
const sameContent = mergeTemplates([style({ id: 'style/x/copy' })], existing, (t) => ({ ...t, id: undefined }));
check('same content with new id is skipped', sameContent.added === 0, `added=${sameContent.added}`);
const noKey = mergeTemplates([style({ id: 'style/x/copy' })], existing);
check('same content with new id is skipped by the default content key too', noKey.added === 0, `added=${noKey.added}`);
// reimport: a pack merged twice adds nothing the second time
const once = mergeTemplates([style({ id: 'style/x/b', layout: 'flash-cut' })], existing, (t) => t);
const twice = mergeTemplates([style({ id: 'style/x/b', layout: 'flash-cut' })], once.merged, (t) => t);
check('reimport adds nothing the second time', twice.added === 0 && twice.merged.length === once.merged.length, `second added=${twice.added}`);
check('hash is stable for equal content', hashContent({ a: 1, b: [2] }) === hashContent({ b: [2], a: 1 }));
check('hash changes when content changes', hashContent({ a: 1 }) !== hashContent({ a: 2 }));
// 64-bit hash (PACK_SPEC §6): fixed vector, 16 hex characters, undefined keys ignored
check('hash is 16 lowercase hex characters', /^[0-9a-f]{16}$/.test(hashContent({ a: 1 })));
check('hash test vector hashContent({a:1,b:[2]}) is 85e105992f57e730', hashContent({ a: 1, b: [2] }) === '85e105992f57e730', hashContent({ a: 1, b: [2] }));
check('undefined keys do not change the hash', hashContent({ a: 1, id: undefined }) === hashContent({ a: 1 }));
// pack identity and content hash (PACK_SPEC §1, v1.1 additive)
const withHash = (o = {}) => { const base = JSON.parse(pack()); const p = { ...base, ...o }; return JSON.stringify({ ...p, packHash: P.packContentHash(p) }); };
check('valid packId is accepted', !rejects(pack({ packId: 'kb.library-01' })));
check('packId with uppercase is rejected', rejects(pack({ packId: 'Kb-Library' })));
check('packId that is not a string is rejected', rejects(pack({ packId: 7 })));
check('packHash that matches the contents is accepted', !rejects(withHash({ packId: 'kb.library-01' })));
check('packHash that does not match is rejected', rejects(JSON.stringify({ ...JSON.parse(pack()), packHash: '0000000000000000' })));
check('packHash edited after export is rejected', rejects(withHash().replace('"name": "A"', '"name": "B"').replace('"name":"A"', '"name":"B"')));
check('malformed packHash is rejected', rejects(pack({ packHash: 'xyz' })));
check('packs without packHash are still accepted (v1)', !rejects(pack()));

// Built-in + imported lists (brief §13): one registry, built-ins first, duplicates skipped
execFileSync(path.join(APP, 'node_modules/.bin/esbuild'), [path.join(APP, 'src/lib/templates.ts'), '--bundle', '--format=esm', '--platform=node', `--outfile=${path.join(dir, 'tpl.mjs')}`, '--log-level=error'], { cwd: APP });
const T = await import(pathToFileURL(path.join(dir, 'tpl.mjs')).href);
const builtinTypo = T.TYPOGRAPHY_TEMPLATES;
const typoIn = (o) => ({ id: 'typo/x/a', name: 'Typo A', family: 'F', description: 'd', animation: 'slam', fontFamily: 'inherit', fontWeight: 700, scale: 1, lineHeight: 1, letterSpacing: '0em', uppercase: false, durationMs: 500, easing: 'linear', ...o });
const typoBuiltinCopy = mergeTemplates([typoIn({ id: builtinTypo[1].id })], builtinTypo);
check('imported typography with a built-in id is skipped', typoBuiltinCopy.added === 0, `added=${typoBuiltinCopy.added}`);
const typoNew = mergeTemplates([typoIn({ id: 'typo/x/new' })], builtinTypo);
check('imported typography with a new id is added after the built-ins', typoNew.added === 1 && typoNew.merged.length === builtinTypo.length + 1 && typoNew.merged[builtinTypo.length].id === 'typo/x/new');
check('built-in typography list has 6 entries', builtinTypo.length === 6, `count=${builtinTypo.length}`);
const styleBuiltinCopy = mergeTemplates([style({ id: T.STYLE_TEMPLATES[0].id })], T.STYLE_TEMPLATES);
check('imported style with a built-in id is skipped', styleBuiltinCopy.added === 0, `added=${styleBuiltinCopy.added}`);
// FX entries
check('FX with a non-fx id is rejected', toAppFx({ id: 'camera/x', name: 'x', category: 'camera' }) === null);
check('FX entry without a category is rejected', toAppFx({ id: 'fx/camera/x', name: 'x' }) === null);
check('valid FX entry is accepted', toAppFx({ id: 'fx/camera/x', name: 'x', category: 'camera' })?.id === 'fx/camera/x');

console.log(`\n${pass} passed, ${fail} failed`);
fs.rmSync(dir, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
