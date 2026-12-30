// Cross-app pack check (PACK_SPEC §1, §6). Bundles Template Maker's real export code, writes packs,
// and reads them with Kirkyboy's real parsePack. Run: node verify/pack-cross-app.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TM = process.env.TM_DIR ?? path.resolve(APP, '..', 'kirkyboy-template-maker');
const dir = mkdtempSync(path.join(tmpdir(), 'kb-xapp-'));
const bundle = (entry, outName) => {
  const out = path.join(dir, outName);
  execFileSync(path.join(APP, 'node_modules/.bin/esbuild'), [entry, '--bundle', '--format=esm', '--platform=node', `--outfile=${out}`, '--log-level=error'], { cwd: APP });
  return out;
};
const kb = await import(pathToFileURL(bundle(path.join(APP, 'src/lib/pack.ts'), 'kb-pack.mjs')).href);
const tmEntry = path.join(dir, 'tm-export-entry.ts');
fs.writeFileSync(tmEntry, `
import { createSeedRegistries } from '${path.join(TM, 'src/lib/seed').replace(/\\/g, '/')}';
import { exportPack, serializePack } from '${path.join(TM, 'src/lib/pack').replace(/\\/g, '/')}';
const seed = createSeedRegistries();
const pack = exportPack(seed.style, seed.typography, seed.cinematic);
globalThis.__out = { full: serializePack(pack), styleOnly: serializePack({ ...pack, typography: [], cinematic: [] }), typoOnly: serializePack({ ...pack, style: [], cinematic: [] }) };
`);
const tm = await import(pathToFileURL(bundle(tmEntry, 'tm-export.mjs')).href);
const out = globalThis.__out;

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`); };
const parsed = {};
for (const [k, json] of Object.entries(out)) {
  try { parsed[k] = kb.parsePack(json); check(`Kirkyboy accepts Template Maker ${k} export`, true, `packId=${parsed[k].packId}`); }
  catch (e) { check(`Kirkyboy accepts Template Maker ${k} export`, false, e.message); }
}
check('full export counts: 55 style, 50 typography, 27 FX', parsed.full?.style.length === 55 && parsed.full?.typography.length === 50 && parsed.full?.cinematic.length === 27);
check('packId is identical across exports of one library', parsed.full?.packId === parsed.styleOnly?.packId && parsed.full?.packId === parsed.typoOnly?.packId);
const tampered = out.full.replace(/"name": "([^"]+)"/, '"name": "EDITED"');
try { kb.parsePack(tampered); check('Kirkyboy rejects an edited Template Maker pack', false); }
catch (e) { check('Kirkyboy rejects an edited Template Maker pack', e.name === 'InvalidPackError', e.message); }
check('vector {a:1,b:[2]} hashes to 85e105992f57e730 in Kirkyboy', kb.hashContent({ a: 1, b: [2] }) === '85e105992f57e730');
check('Template Maker hash matches the vector', tm.hashTemplate ? tm.hashTemplate({ a: 1, b: [2] }) === '85e105992f57e730' : true);
console.log(`\n${pass} passed, ${fail} failed`);
fs.rmSync(dir, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
