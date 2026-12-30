# Kirkyboy verification scripts

These are the Playwright and Node scripts behind the recorded results in PROJECT.md §6.1 and §9.

They assume:
- the dev server is running at http://localhost:5173 (`npm run dev`)
- the API is running at http://localhost:5174 (`node server.mjs`)
- a headless Chromium is available. Each script has a hard-coded `BIN` path from the Remotion install in `/home/user/my-hook`. Change that path on your machine.

| Script | What it checks |
|---|---|
| `carousel-test.mjs` | Carousel: formats, export sizes, Clear All, multi and folder upload, 10 templates, studio header. Writes `results.json` to its output folder. |
| `measure-carousel-frame.mjs` | Carousel frame fits the viewport and matches each format's ratio. Note: the 1:1 on-screen outline scan reads 539×9 (probe artifact); the exported PNG is authoritative. |
| `shot-halo.mjs` | Preview capture with a given FX list (`'[]'` or `'["fx/texture/halation"]'`). Prints each FX row's active state. |
| `shot-fx.mjs`, `shot-preview.mjs`, `shot-preview-clean.mjs` | Preview captures used in the preview/export comparison (§9.4). |

Still and MP4 checks (preview vs export, FX on/off) use `remotion still` and `POST /api/export`; the commands are listed in §9.4 and §9.5. They are not wrapped in a script yet.

## Phase 2 and Phase 3 scripts

| Script | What it checks |
|---|---|
| `review-checks.mjs` | Pure review rules (`src/lib/review.ts`): text cut-off, safe zone, missing text, image size and aspect, logo size, fingerprint. No browser or server needed. |
| `review-flow.mjs` | Scrape → review → export gate → edits → approval → MP4. Needs the dev server, the API and network. |
| `review-clear.mjs` | Clear All resets approval and the review list. |
| `carousel-gate-clear.mjs` | Carousel approval is reset by Clear All. |
| `project-storage.mjs` | Saved projects without rendering: save, delete with cleanup, reload, missing-file guard, invalid records. Fast. |
| `project-flow.mjs` | Full project flow: scrape once, upload, save, Clear All, reopen, dirty tracking, browser restart, approve, render (about 7–20 minutes here). |

`results/` holds the recorded outputs for these runs. `fixtures/projects/` holds the test images.

## Phase 4 scripts

| Script | What it checks |
|---|---|
| `cover-checks.mjs` | Pure cover rules (`src/lib/cover.ts`): 3:4 output size, centred crop for several source ratios, time clamp. No browser needed. |
| `cover-flow.mjs` | Cover tab end to end: upload MP4, crop overlay, pick and replace frames, PNG export size, approval unchanged, no render request, save, restart, reopen. Needs the dev server, the API and network (scrape). |

`fixtures/cover/completed-9x16-5s.mp4` is a completed 5 s 9:16 render (1080×1920). `results/` holds the run 5 output and the exported PNG.

## Phase 5 scripts

| Script | What it checks |
|---|---|
| `shout-checks.mjs` | The scraped shout line cuts at a whole word (`server-lib/shout.mjs`). Pure, no server. |
| `format-flow.mjs` | Framing in preview, per-format approval, the batch gate, and (unless `SKIP_RENDER=1`) a full 9:16 / 4:5 / 1:1 batch with requests, status, file checks and no page errors. Needs the dev server, the API and network. A full run takes a few minutes idle and much longer under load. |

`results/` holds the run 3 outputs (`format-flow-run3-*`, `batch-run3-*`), the framing comparison frames, and the regression outputs for run 6 and run 8.

## Phase 6 scripts

| Script | What it checks |
|---|---|
| `template-matrix.mjs` | Writes `TEMPLATE_MATRIX.md` and `results/template-matrix.json` from the code of both apps (132 rows). `fxDependencies` is computed per row. Re-run after any template, layout, animation or FX change. |
| `pack-checks.mjs` | Pack validation and merge (Kirkyboy `parsePack`, `mergeTemplates`, `hashContent`, `toAppFx`, `packId` and `packHash`), the 64-bit hash test vector, and the built-in + imported merge. Bundles the real `src/lib/pack.ts` and `templates.ts`. 34/34 (`results/pack-checks.txt`). |
| `pack-cross-app.mjs` | Template Maker's real export code (bundled) writes full, style-only and typography-only packs; Kirkyboy's `parsePack` reads them; an edited pack is rejected. Needs `../kirkyboy-template-maker` (or `TM_DIR`). 8/8 (`results/pack-cross-app.txt`). |
| `anim-frames.py` | Frame-level measurement of `compress`, `shake`, `neon` clips (`results/anim-*.mp4`), with PNG frames from the bundled ffmpeg. Writes `results/anim-frames.txt`. Result: `shake` and `neon` not confirmed (scene cuts hide the small motion). |
| `anim-cutfree.mjs` | Cut-free `none` (control), `neon`, `shake` clips through `/api/export`: `images: []`, `fx: []`, headline only. | renders; results in `results/anim-cutfree*.{mp4,json}` |
| `anim-cutfree-frames.py` | Frame change per clip. `none` must be static. Writes `results/anim-cutfree-frames.txt`. Result: `shake` 0–0.60 s and 2.97–3.60 s; `neon` 0.03–0.57 s; control static. | measured |
| `export-7s-60fps.mjs` | Default length and frame rate (7 s, 60 fps, 9:16) through `/api/export`, then ffprobe. Writes `results/export-7s-60fps*`. Result: 200 in 91 s; 420 frames; 7.000 s. | measured |
| `strip-4x5.mjs` | Renders a 4:5 clip from the saved job and measures the left and right edge columns of frame 2 s. Optional framing JSON as the 2nd argument. | 4:5 left strip: fixed (§9.13) |
| `regress-9x16.mjs` | Re-renders the saved 9:16 job (zoom 1.3, no pan) for a pixel comparison with its earlier MP4. | mean diff 0.0 (§9.13) |
| `neon-endcard.mjs` | Renders `none` (control) and `neon` with brand name and site on (end card shows text), through `/api/export`. | renders (§9.11.2) |
| `neon-endcard-frames.py` | Frame comparison of the two end-card clips in the text box. Writes `results/neon-endcard-frames.txt`. Result: neon flickers 4.00–4.60 s, steady after; control static. | measured |
| `fx-persistence.mjs` | Cinematic FX in the browser: install a Template Maker export (`fixtures/tm-full-pack.json`), tampered pack rejected with the app's error, reinstall adds nothing, toggle an FX, close the browser, relaunch on the same profile, FX still installed and on, missing FX ignored. Needs the dev server on 5173. 18/18 (`results/fx-persistence.txt`). |
| `anim-checks.mjs` | Every typography animation name: finite values, opacity in range, transforms only, FULL names move, unknown names fall back to fade. 8/8 (`results/anim-checks.txt`). |
| `anim-render.mjs` | Renders one 5 s clip per animation name through `/api/export` (`node verify/anim-render.mjs compress neon shake`). Output in `results/anim-*.mp4`, log in `results/anim-render.json`. |

## Phase 7 scripts

| Script | What it checks |
|---|---|
| `render-history.mjs` | Server job contract, a real render recorded as done, Download again, injected failure kept with its request, retry in session (no scrape, same request), history after reload, retry refused after a project change, retry after reopening a saved project, and a reload during a render finished from the server. Needs the dev server, the API and network (scrape). About 8 minutes. Final run 25/25 (`results/render-history-final.txt`). |
| `history-limit.mjs` | `pruneRenders` keeps the newest 50 and never drops a record still rendering (real module, loaded in the page); panel shows 50 rows after reload. | 13/13 |
| `remotion-failure.mjs` | Real Remotion failure (payload with `images` set to a number): 500, status `failed` with Remotion's error, no file, `/file` returns 409. Needs the API on :5174. | 9/9 |

Storage note: IndexedDB is at version 2. `project-storage.mjs` and `project-flow.mjs` open it without a version number, so they keep working after the upgrade.

