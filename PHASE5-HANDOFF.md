# Kirkyboy — Phase 5 handoff (batch export) and plan for next session

Saved 2026-12-29 (end of session). Read this first, then PROJECT.md §9.9 and §10.

## 0. Status update (2026-12-30): Phase 5 verified, awaiting acceptance

- Batch run 3: 26/26 (`verify/results/format-flow-run3-batch.txt`).
- Framing confirmed in the MP4 (`verify/results/framing-compare-9x16-3s-zoom1.{0,1.3}.png`).
- Tagline clip fixed and tested (`verify/shout-checks.mjs` 7/7).
- Regression: project-storage 14/14, carousel-gate 5/5, cover-flow 20/20, review-checks 27/27.
- Docs: `PROJECT.md` §9.10 and KNOWN ISSUES updated. Zip rebuilt.
- Remaining: the user's acceptance of Phase 5.

## 1. State at save time

| Area | State |
|---|---|
| Phase 1–3 | Accepted (earlier sessions). |
| Phase 4 (reel cover) | Accepted by the user. Verified: `verify/cover-checks.mjs` 11/11, `verify/cover-flow.mjs` 20/20. |
| Phase 5 (batch export + per-format framing) | **In progress, not accepted.** Code is written and compiles (`tsc` 0, build 0). |
| Open defect | Clipped headline in the Phase 4 test render ("EMPATHY IS A FULL-SERVICE CR"). Not investigated. |
| 4:5 render | DONE (checked 05:06 UTC): `out/kirkyboy-4x5-1798554293883-54676f.mp4`, H.264 1080×1350, 30 fps, 5.000 s, 892,213 bytes. Copied to `verify/results/batch-4x5-5s-30fps.mp4`. |
| Headline clipping: ROOT CAUSE FOUND AND FIXED (2026-12-30). The clipped line is the scraped *shout* line, not the headline. `server.mjs` cut it with `slice(0, 28)`, with no word boundary. Fixed with `server-lib/shout.mjs` (`trimShout`, whole-word cut). Live scrape now returns "EMPATHY IS A FULL-SERVICE". Tests: `verify/shout-checks.mjs` 7/7 (`verify/results/shout-checks.txt`). Earlier note: also present in the 4:5 frame (`verify/results/batch-4x5-frame-2s.png`): "EMPATHY IS A FULL-SERVICE CR" is cut off at the right edge. The same text is clipped in 9:16 (Phase 4). This is a shared text-fit problem, not one format. Also check the thin dark strip on the left edge of the 4:5 frame, which may come from the pan X 5% framing. |

## 2. Phase 5 — what was built

- **Per-format framing** (zoom 1.00–1.60, pan X/Y ±20 %). Stored per format in `framing` (App state, saved in projects). Applied in the shared scene (`src/scene/KirkyScene.tsx`) through a React context (`FramingCtx`). The default framing changes nothing.
- **Per-format approval.** Approval is a map keyed by format (`approvals`). Each format's fingerprint includes its own framing, so changing one format does not revoke another. Scrape, project load and Clear All reset all approvals.
- **Batch export.** Select formats (9:16, 4:5, 1:1). The batch renders them one at a time through `/api/export`. Each format shows its own status and error. The batch is blocked until every selected format is approved for its current creative.
- **Server:** unchanged. The payload's `framing` field passes through to the Remotion props.
- **Projects:** `framing` and `batchIds` are saved with the project. Old records normalise to `{}` and `['9:16']`.

## 3. Phase 5 — verification so far

| Check | Script / file | Result |
|---|---|---|
| Framing in preview, per-format approval, batch gate (14 checks, no render) | `verify/format-flow.mjs` with `SKIP_RENDER=1` | 14/14 — `verify/results/format-flow-fast-run3.txt` |
| Full batch render (9:16, 4:5, 1:1, 5 s, 30 fps) | `verify/format-flow.mjs` | 19/23 — `verify/results/format-flow-run2-batch.txt` |
| 1:1 MP4 alone | ffprobe | PASS: H.264, 1080×1080, 30 fps, 5.000 s, 794,465 bytes — `verify/results/batch-1x1-5s-30fps.mp4` |

Failures in the full batch run:
- **9:16 killed by the server's 30-minute limit** (`execFile` timeout 1800000 ms). This happened in two separate runs (`kby50g`, `4ytpvn`). Under load the 9:16 render takes longer than 30 minutes.
- **4:5** was requested second. Its job was still rendering when the test ended.
- **1:1 was never requested** in that run, because the batch was still on 4:5.
- **"1:1 request carries default framing" and "three MP4 files downloaded"** failed as a consequence of the above, not because of the framing code.

Earlier test-script bugs, all fixed: a toggle that turned 4:5 off, a status wait that never saw three items, no download capture, and a test wait that ended before the server finished.

## 4. Known Phase 5 limits (write into KNOWN ISSUES when Phase 5 is documented)

- A 5 s / 30 fps 9:16 render takes about 7 min quiet and 20–30+ min under load on this 2-vCPU, 2 GB host. It has hit the 30-min server limit twice.
- The batch renders formats one at a time. Three formats take roughly 30–60 min on this host.
- The live preview keeps animating during a render and competes for CPU. The test pauses it; the app does not.
- Format safe zones are the existing `PRESETS` values. Each format is rendered as its own composition, but the layouts have not been checked visually per format yet.
- Browsers may ask permission before saving several downloads at once. Not verified.
- Framing is not yet checked in an MP4 (only the request payload and the preview).

## 5. Plan for next session (ordered)

1. **4:5 result: done** (see §1). Still missing: a 9:16 render that finishes inside the time limit, and a framed 1:1 render in the same batch.
2. **DONE (2026-12-30): server limit raised to 3600000 ms; live preview paused when a render starts (`App.tsx`, `handleExportMp4` and `handleBatchExport`). Backup: `backups/phase5/server.before-timeout60.mjs`.** Old note: decide the render time limit with the user. Options: (a) raise the server `execFile` timeout to 3600000 ms; (b) keep 30 min and test with 5 s / 24 fps; (c) pause the preview during renders in the app. Recommended: (a) plus (c). Get approval before changing `server.mjs`.
3. **Fix the test wait.** `verify/format-flow.mjs` must wait for all three status lines (or the job files) before closing the browser. The current version closes it early.
4. **Run the full batch again.** Run 9:16 alone first if time is short. Then the full three-format batch with `timeout` above the expected total.
5. **Check the framing in the MP4s.** Extract a frame from each file with ffmpeg and compare: the 9:16 file should show the 1.3× zoom, and the 4:5 file the pan X 5 %. Save the frames to `verify/results/`.
6. **Visual check per format.** Look at one frame per format for clipped text and safe-zone overflow. Log any issues.
7. **Rerun regressions:** `verify/review-checks.mjs` (27), `verify/project-storage.mjs` (14), `verify/cover-flow.mjs` (20), `verify/carousel-gate-clear.mjs` (5). All must pass.
8. **Investigate the Phase 4 headline clipping.** Reproduce it from `verify/fixtures/cover/completed-9x16-5s.mp4` source settings, find which path clips the text (scene or review measurement), and fix it only if the cause is clear. Add a test to `review-checks`.
9. **Document Phase 5.** Add `PROJECT.md` §9.10 with results, the limits above, and the verify table. Add `verify/README.md` rows for `format-flow.mjs`. Update KNOWN ISSUES. Do not remove an issue until its fix is tested.
10. **Rebuild the zip** (`/home/user/kirkyboy-app.zip`) and run `unzip -tq`.
11. **Check in with the user** for Phase 5 acceptance.

## 6. Plan after Phase 5 (in brief-order)

- **Phase 6 — template compatibility and pack spec.**
  - Compatibility matrix: every template marked FULLY, PARTIALLY or UNSUPPORTED, with missing behaviours and FX dependencies. Source: the layout list in `src/scene/KirkyScene.tsx` (`KNOWN_LAYOUTS`) and the 55 Template Maker styles. Explain 55 vs 50 from the actual data; do not guess.
  - Shared pack spec: identity and version, style/typography/FX schemas, unique IDs, content-hash rules, validation, compatibility and migration policy. Both apps reference the spec; keep the apps separate.
  - Verification: style, typography and FX counts, duplicate detection, reimport, invalid-pack rejection.
- **Phase 7 — render history and recovery.** Store project, template, format, settings, date, status and output path for each render. Retry a failed format without rebuilding the project. Show status in the UI.

## 7. Decisions still open (ask the user)

- Render time limit (see step 2).
- Whether the 4:5 and 1:1 formats need their own visual layout, not only the safe zones.
- Whether the Phase 4 headline defect should be fixed before Phase 5 is accepted.

## 8. Files

- App: `src/App.tsx`, `src/scene/KirkyScene.tsx`, `src/lib/projectStore.ts`, `src/App.css` (`.fmt-*`, `.cover-*`, `.proj-*`).
- Verify: `verify/format-flow.mjs`, `verify/cover-flow.mjs`, `verify/cover-checks.mjs`, `verify/project-storage.mjs`, `verify/review-checks.mjs`, `verify/carousel-gate-clear.mjs`.
- Results: `verify/results/format-flow-*.{txt,json}`, `verify/results/batch-1x1-5s-30fps.mp4`, `verify/results/cover-*`.
- Backups before Phase 5 (copied into the project): `backups/phase5/App.before-phase5.tsx`, `backups/phase5/KirkyScene.before-phase5.tsx`, `backups/phase5/projectStore.before-phase5.ts`.
- Server: `server.mjs` (port 5174). Output: `out/` (jobs in `out/jobs/`).
