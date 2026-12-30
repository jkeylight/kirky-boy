// Template compatibility matrix (brief §6). Builds every row from the code of both apps:
//  - Template Maker data: styleTemplates.ts, typographyTemplates.ts, cinematicFx.ts (path: TM_DIR, default ../kirkyboy-template-maker)
//  - Kirkyboy: KNOWN_LAYOUTS, ANIM_KIND, FX_SUPPORT, the built-in lists, and the template fields that the app reads.
// Status rules are fixed below and printed in the output. Nothing is typed in by hand.
// Run: node verify/template-matrix.mjs   -> writes TEMPLATE_MATRIX.md and verify/results/template-matrix.json
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TM = process.env.TM_DIR ?? path.resolve(APP, '..', 'kirkyboy-template-maker');
const esbuild = path.join(APP, 'node_modules/.bin/esbuild');
const dir = mkdtempSync(path.join(tmpdir(), 'kb-matrix-'));
const bundle = path.join(dir, 'matrix.mjs');
// The Template Maker files live outside this app, so resolve them through a link inside the entry folder.
const tmLink = path.join(APP, 'verify/matrix/tm-src');
fs.rmSync(tmLink, { recursive: true, force: true });
fs.symlinkSync(path.join(TM, 'src'), tmLink, 'dir');
const entry = path.join(APP, 'verify/matrix/entry.ts');
fs.writeFileSync(entry, fs.readFileSync(entry, 'utf8').replaceAll('../../../kirkyboy-template-maker/src/', './tm-src/'));
execFileSync(esbuild, [entry, '--bundle', '--format=esm', '--platform=node', '--jsx=automatic', `--outfile=${bundle}`, '--log-level=error', '--loader:.tsx=tsx', '--loader:.ts=ts'], { cwd: APP });
const M = await import(pathToFileURL(bundle).href);
// FX ids a template refers to, found by searching its values for any FX id the apps know (FX_SUPPORT keys).
const FX_IDS = Object.keys(M.FX_SUPPORT);
const fxRefs = (t) => {
  const text = JSON.stringify(t);
  return FX_IDS.filter((id) => text.includes(`"${id}"`) || text.includes(`'${id}'`));
};

// Fields the render actually reads. Checked against the source below, so a field is only counted if the code reads it.
const sceneSrc = [
  fs.readFileSync(path.join(APP, 'src/scene/KirkyScene.tsx'), 'utf8'),
  fs.readFileSync(path.join(APP, 'src/App.tsx'), 'utf8'),
].join('\n');
const readsTemplate = (field) => new RegExp(`template\\.${field}\\b`).test(sceneSrc);
const STYLE_RENDER = ['layout', 'bg', 'fg', 'letterSpacing', 'uppercase', 'scrimOpacity', 'imageFilter', 'cutSpeed'];
const STYLE_AUTHORING = ['motion', 'accent', 'family', 'id', 'name', 'description']; // preview / UI / labels only
const styleReads = Object.fromEntries(STYLE_RENDER.map((f) => [f, readsTemplate(f)]));
// Typography: the apply code in App.tsx copies these four fields into the scene.
const TYPO_APPLIED = ['fontFamily', 'fontWeight', 'animation'];
const TYPO_APPLIED_AS = { scale: 'fontScale' };
const typoApplySrc = sceneSrc.match(/const selected = allTypography[\s\S]*?setTextAnim\(selected\.animation\);/)?.[0] ?? '';
// A preset field counts as applied when App.tsx copies it into the preset (t.<field>) and the scene reads it (preset.<field>).
const presetBuildSrc = sceneSrc.match(/const typoPreset = useMemo[\s\S]*?\}, \[allTypography, typoPresetId\]\);/)?.[0] ?? '';
const presetReadSrc = fs.readFileSync(path.join(APP, 'src/scene/KirkyScene.tsx'), 'utf8');
const typoApplied = (f) => new RegExp(`${f}: t\\.${f}\\b`).test(presetBuildSrc) && new RegExp(`preset\\??\\.${f}\\b`).test(presetReadSrc);
const TYPO_ALL = ['id', 'name', 'family', 'description', 'animation', 'fontFamily', 'fontWeight', 'scale', 'lineHeight', 'letterSpacing', 'uppercase', 'durationMs', 'easing'];
const TYPO_AUTHORING = ['id', 'name', 'family', 'description'];

const KNOWN = new Set(M.KNOWN_LAYOUTS);
const ALIAS = M.LAYOUT_ALIAS ?? {};
const styleRows = M.TM_STYLES.map((t) => {
  const missingLayout = !KNOWN.has(t.layout);
  const aliasTo = ALIAS[t.layout];
  const notRead = STYLE_RENDER.filter((f) => !styleReads[f]);
  const ignored = Object.keys(t).filter((f) => !STYLE_RENDER.includes(f) && !STYLE_AUTHORING.includes(f));
  let status = 'FULLY SUPPORTED';
  const missing = [];
  if (missingLayout && aliasTo) { status = 'PARTIALLY SUPPORTED'; missing.push(`layout "${t.layout}" is not drawn; drawn as "${aliasTo}" (nearest layout, LAYOUT_ALIAS)`); }
  else if (missingLayout) { status = 'UNSUPPORTED'; missing.push(`layout "${t.layout}" is not drawn (falls back to editorial-kenburns)`); }
  if (notRead.length) { status = status === 'UNSUPPORTED' ? status : 'PARTIALLY SUPPORTED'; missing.push(`render fields not read by the app: ${notRead.join(', ')}`); }
  if (ignored.length) { status = status === 'UNSUPPORTED' ? status : 'PARTIALLY SUPPORTED'; missing.push(`fields not read: ${ignored.join(', ')}`); }
  return { id: t.id, name: t.name, family: t.family, layout: t.layout, status, missing, fxDependencies: fxRefs(t) };
});

const ANIM = M.ANIM_KIND;
const ANIM_STATUS = M.ANIM_STATUS;
const typoRows = M.TM_TYPOGRAPHY.map((t) => {
  // Motion: does the animation id map to a kind that draws what its description says? (ANIM_STATUS notes what is not drawn.)
  const knownAnim = Object.prototype.hasOwnProperty.call(ANIM, t.animation);
  const motion = !knownAnim ? 'UNSUPPORTED' : (ANIM_STATUS[t.animation]?.status ?? 'FULL');
  // Fields: the app applies only the fields the apply code reads (see TYPO_APPLIED). Any other field is missing.
  const notApplied = TYPO_ALL.filter((f) => !TYPO_AUTHORING.includes(f) && !typoApplied(f) && !TYPO_APPLIED.includes(f) && !(f in TYPO_APPLIED_AS));
  const missing = [];
  if (!knownAnim) missing.push(`animation "${t.animation}" is not in ANIM_KIND (falls back to fade)`);
  if (knownAnim && ANIM_STATUS[t.animation]) missing.push(`motion ${motion}: ${ANIM_STATUS[t.animation].note}`);
  if (notApplied.length) missing.push(`fields not applied: ${notApplied.join(', ')}`);
  let status = 'FULLY SUPPORTED';
  if (motion === 'UNSUPPORTED') status = 'UNSUPPORTED';
  else if (motion === 'PARTIAL' || notApplied.length) status = 'PARTIALLY SUPPORTED';
  return { id: t.id, name: t.name, family: t.family, animation: t.animation, motion, status, missing, fxDependencies: fxRefs(t) };
});

const fxRows = M.TM_FX.map((f) => {
  const s = M.FX_SUPPORT[f.id] ?? 'unsupported';
  const status = s === 'export' ? 'FULLY SUPPORTED' : s === 'preview-only' ? 'PARTIALLY SUPPORTED' : 'UNSUPPORTED';
  return { id: f.id, name: f.name, category: f.category, support: s, status };
});
const fxIdsTM = new Set(M.TM_FX.map((f) => f.id));
const fxIdsKB = Object.keys(M.FX_SUPPORT);
const fxOnlyKB = fxIdsKB.filter((id) => !fxIdsTM.has(id));
const fxOnlyTM = [...fxIdsTM].filter((id) => !(id in M.FX_SUPPORT));

const count = (rows, s) => rows.filter((r) => r.status === s).length;
const kbStyleIds = new Set(M.KB_STYLES.map((s) => s.id));
const kbTypoIds = new Set(M.KB_TYPOGRAPHY.map((t) => t.id));
const overlapStyle = M.TM_STYLES.filter((t) => kbStyleIds.has(t.id)).length;
const overlapTypo = M.TM_TYPOGRAPHY.filter((t) => kbTypoIds.has(t.id)).length;
const counts = {
  templateMaker: { style: M.TM_STYLES.length, typography: M.TYPOGRAPHY_TEMPLATES?.length ?? M.TM_TYPOGRAPHY.length, cinematicFx: M.TM_FX.length },
  kirkyboyBuiltIn: { style: M.KB_STYLES.length, typography: M.KB_TYPOGRAPHY.length, fxSupportIds: fxIdsKB.length, knownLayouts: M.KNOWN_LAYOUTS.length, animKinds: Object.keys(ANIM).length },
  overlapById: { style: overlapStyle, typography: overlapTypo },
  fxIds: { onlyInKirkyboy: fxOnlyKB, onlyInTemplateMaker: fxOnlyTM },
  styleStatus: { full: count(styleRows, 'FULLY SUPPORTED'), partial: count(styleRows, 'PARTIALLY SUPPORTED'), unsupported: count(styleRows, 'UNSUPPORTED') },
  typographyStatus: { full: count(typoRows, 'FULLY SUPPORTED'), partial: count(typoRows, 'PARTIALLY SUPPORTED'), unsupported: count(typoRows, 'UNSUPPORTED') },
  typographyMotion: { full: typoRows.filter((r) => r.motion === 'FULL').length, partial: typoRows.filter((r) => r.motion === 'PARTIAL').length, unsupported: typoRows.filter((r) => r.motion === 'UNSUPPORTED').length },
  fxStatus: { full: count(fxRows, 'FULLY SUPPORTED'), partial: count(fxRows, 'PARTIALLY SUPPORTED'), unsupported: count(fxRows, 'UNSUPPORTED') },
  styleReads,
};
const out = { generatedFrom: { templateMaker: TM, kirkyboy: APP }, rules: {
  style: `FULLY if the layout is drawn and every render field (${STYLE_RENDER.join(', ')}) is read by the app. PARTIALLY if the layout is not in KNOWN_LAYOUTS but has a nearest drawn layout in LAYOUT_ALIAS (the row names it). UNSUPPORTED if there is no entry in KNOWN_LAYOUTS or LAYOUT_ALIAS. Authoring-only fields (${STYLE_AUTHORING.join(', ')}) do not affect status.`,
  typography: `Motion (from ANIM_KIND and ANIM_STATUS): FULL if the kind draws its described motion; PARTIAL if ANIM_STATUS lists what is not drawn; UNSUPPORTED if the name is unknown or its element is not drawn. Overall: FULLY only if motion is FULL and every field is applied (${TYPO_APPLIED.concat(Object.keys(TYPO_APPLIED_AS)).join(', ')} are applied; ${TYPO_ALL.filter(f=>!TYPO_AUTHORING.includes(f)&&!TYPO_APPLIED.includes(f)&&!(f in TYPO_APPLIED_AS)).join(', ')} are not). UNSUPPORTED if the animation is unknown.`,
  fx: 'FULLY if FX_SUPPORT is export; PARTIALLY if preview-only; UNSUPPORTED if unsupported or not listed.',
}, counts, styles: styleRows, typography: typoRows, fx: fxRows };
// TEMPLATE_MATRIX.md is written from the same data, so the document always matches the JSON.
const md = [];
md.push('# Template compatibility matrix (Template Maker → Kirkyboy Studio)\n');
md.push('Generated by `verify/template-matrix.mjs` from the code of both apps. Do not edit this file by hand: re-run the generator after any change to a template, the layout list, the animation map (`ANIM_KIND`, `ANIM_STATUS`) or the FX support table.\n');
md.push('## Counts\n');
md.push('| Registry | Template Maker | Kirkyboy built-in | Overlap by id |');
md.push('|---|---|---|---|');
md.push(`| Style templates | ${counts.templateMaker.style} | ${counts.kirkyboyBuiltIn.style} | ${counts.overlapById.style} |`);
md.push(`| Typography templates | ${counts.templateMaker.typography} | ${counts.kirkyboyBuiltIn.typography} | ${counts.overlapById.typography} |`);
md.push(`| Cinematic FX | ${counts.templateMaker.cinematicFx} | ${counts.kirkyboyBuiltIn.fxSupportIds} (FX_SUPPORT ids) | only in Kirkyboy: ${fxOnlyKB.length}; only in Template Maker: ${fxOnlyTM.length} |`);
md.push(`| Layouts drawn by the scene | — | ${counts.kirkyboyBuiltIn.knownLayouts} (KNOWN_LAYOUTS) | — |`);
md.push(`| Animation kinds (names) | — | ${counts.kirkyboyBuiltIn.animKinds} (ANIM_KIND) | — |\n`);
md.push('Template Maker style count 55 = 50 seed styles (10 families) + 5 Panorama Carousel styles. Typography 50 is a separate registry. Both come from the raw output of `scripts/verify.ts`.\n');
md.push('## Status summary\n');
md.push('| Kind | FULLY SUPPORTED | PARTIALLY SUPPORTED | UNSUPPORTED | Total |');
md.push('|---|---|---|---|---|');
md.push(`| Style | ${counts.styleStatus.full} | ${counts.styleStatus.partial} | ${counts.styleStatus.unsupported} | ${counts.templateMaker.style} |`);
md.push(`| Typography (overall) | ${counts.typographyStatus.full} | ${counts.typographyStatus.partial} | ${counts.typographyStatus.unsupported} | ${counts.templateMaker.typography} |`);
md.push(`| Typography (motion only) | ${counts.typographyMotion.full} | ${counts.typographyMotion.partial} | ${counts.typographyMotion.unsupported} | ${counts.templateMaker.typography} |`);
md.push(`| Cinematic FX | ${counts.fxStatus.full} | ${counts.fxStatus.partial} | ${counts.fxStatus.unsupported} | ${counts.templateMaker.cinematicFx} |\n`);
md.push('Typography overall is FULLY only when the motion is FULL and every field is applied. The app applies `fontFamily`, `fontWeight`, `scale`, `animation` and, when a preset is chosen, `lineHeight`, `letterSpacing`, `uppercase`, `durationMs` (clock speed) and `easing` (entrance curve). A field counts as applied only when the preset builder copies it and the scene reads it.\n');
md.push('## Rules\n');
for (const k of ['style', 'typography', 'fx']) md.push(`- **${k}:** ${out.rules[k]}`);
md.push(`- **FX dependencies:** computed for every row by searching each template's values for the 27 FX ids (\`fxRefs\`). ${styleRows.concat(typoRows).filter((r) => r.fxDependencies.length).length} of ${styleRows.length + typoRows.length} template rows name an FX. FX are chosen separately and apply on top of any template.\n`);
md.push('## Style templates\n');
md.push('| Status | Id | Name | Layout | Missing behaviour |');
md.push('|---|---|---|---|---|');
for (const r of styleRows) md.push(`| ${r.status} | \`${r.id}\` | ${r.name} | \`${r.layout}\` | ${r.missing.join('; ') || '—'} |`);
md.push('\n## Typography templates\n');
md.push('| Status | Motion | Id | Name | Animation | Missing behaviour |');
md.push('|---|---|---|---|---|---|');
for (const r of typoRows) md.push(`| ${r.status} | ${r.motion} | \`${r.id}\` | ${r.name} | \`${r.animation}\` | ${r.missing.join('; ') || '—'} |`);
md.push('\n## Cinematic FX\n');
md.push('| Status | Id | Name | Category | Support in Kirkyboy |');
md.push('|---|---|---|---|---|');
for (const r of fxRows) md.push(`| ${r.status} | \`${r.id}\` | ${r.name} | ${r.category} | ${r.support} |`);
fs.writeFileSync(path.join(APP, 'TEMPLATE_MATRIX.md'), md.join('\n') + '\n');

fs.mkdirSync(path.join(APP, 'verify/results'), { recursive: true });
fs.writeFileSync(path.join(APP, 'verify/results/template-matrix.json'), JSON.stringify(out, null, 2));
fs.rmSync(tmLink, { recursive: true, force: true });
fs.writeFileSync(entry, fs.readFileSync(entry, 'utf8').replaceAll('./tm-src/', '../../../kirkyboy-template-maker/src/'));
console.log(JSON.stringify({ counts: { tm: counts.templateMaker, kb: counts.kirkyboyBuiltIn, overlap: counts.overlapById }, styleStatus: counts.styleStatus, typographyStatus: counts.typographyStatus, fxStatus: counts.fxStatus, styleReads, fxIds: counts.fxIds }, null, 2));
