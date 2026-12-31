# Kirkyboy Studio — PROJECT.md

**Type:** Desktop-style React launch-video studio (web + Windows Tauri shell)
**Stack:** React 19 · TypeScript · Vite 6 · Node API (`server.mjs`) · Remotion 4.0.549 (render, bundled in this app) · Tauri v2 (Windows)
**Live:** UI `http://localhost:5173` · API `http://localhost:5174`

---

## 1. What it does

Paste a website URL → Kirkyboy scrapes the real brand (name, headline, hook, images) → pick a style template, typography, size, and speed → preview live → export a real `.mp4`.

Everything is built around **Instagram-first launch videos**: Reels `9:16`, Feed `4:5`, Square `1:1`, Profile `3:4`, Landscape `16:9`, Ultrawide `21:9`.

---

## 2. Feature checklist

| Area | Features |
|---|---|
| **Scraper** | `POST /api/scrape` — brand name, headline, hook, images; HTML-entity decoding; Next.js `/_next/image?url=` unwrapping; downloads to `public/scraped/` |
| **Templates** | 17 built-in style templates + **installable packs** from Kirkyboy Template Maker (style, typography, cinematic FX) |
| **Sizes** | 6 presets with Instagram safe zones + `3:4` grid-crop overlay |
| **Copy** | Brand, hook/shout, headline, CTA, domain/ticker — each with its own on/off toggle + master toggle |
| **Typography** | Font family (Inter / Georgia / Mono / Impact), weight `400/600/800`, scale `0.75–1.40×`, 6 animations |
| **Timing** | Duration `5–30s`, speed `0.5–2×`, FPS `24/30/60`, live frame count |
| **Assets** | Upload logo, multi-photo, `.mp3`/`.wav` audio with inline player |
| **Export** | `POST /api/export` → Remotion renders **the same `KirkyScene` the preview shows** (selected template, copy, images, typography, FX) → streams `.mp4` (see §9) |
| **Cinematic FX** | Installed from packs; 15 render in the MP4, 1 preview-only, 11 shown but not rendered (see §9.3) |
| **Capture tab** | 7 viewport presets, Image Snip / Video Scroll, `24/30/60 fps` |
| **Carousel** | 6-post continuous panorama carousel (see §6) |
| **Desktop** | Tauri v2 wrapper, Windows-only (`nsis`, `msi`) |

---

## 3. Repository layout

```
kirkyboy-app/
├── src/
│   ├── App.tsx              # Main studio UI (studio / capture / carousel modes)
│   ├── App.css              # All styles + animation keyframes
│   └── lib/
│       ├── templates.ts     # 12 style templates + 6 typography templates
│       └── pack.ts          # Pack parse / merge / dedupe / localStorage
├── server.mjs               # Scraper + Remotion export API (port 5174)
├── vite.config.ts           # Dev server + /api proxy
├── public/
│   ├── brand/               # Local brand assets (logo + photos)
│   └── scraped/             # Images downloaded by the scraper
├── src-tauri/               # Tauri v2 Windows wrapper
├── autorun.bat              # One-click Windows launcher
├── PROJECT.md               # This file
└── README.md                # Quick start
```

---

## 4. Run it

```bash
# Windows one-click
autorun.bat

# Manual
node server.mjs        # terminal 1 — API on 5174
npm run dev            # terminal 2 — UI on 5173
```

Build: `npm run build` → `dist/`
Windows installer: `cargo tauri build` (Rust + WebView2 required)

---

## 5. Pack pipeline (Template Maker → Kirkyboy)

1. **Kirkyboy Template Maker** exports `kirkyboy-template-pack.json`
   (`kind: "kirkyboy-template-pack"`, `version: 1`, arrays `style` / `typography` / `cinematic`).
2. Kirkyboy Studio → **Install Pack** button → `src/lib/pack.ts`:
   - validates kind/version/shape,
   - merges with **id + content-hash dedupe** (renamed duplicates are refused),
   - persists to `localStorage` (`kirkyboy.installedStyles`, `kirkyboy.installedTypography`).
3. Imported styles appear in the template list; imported typography appears in the
   "Imported typography" dropdown and applies font/weight/scale/animation in one click.

---

## 6. Carousel — 6-post continuous panorama

**Concept:** one wide **panorama** image, sliced into **6 equal `4:5` slides** (1080×1350 each). When swiped in Instagram, the slides read as **one continuous image** — not six separate posters.

**Workflow:**
1. Open the **Carousel** tab.
2. Upload a panorama (or use the sample). Recommended: `6480×1350` (6 × 1080×1350) or any `4.8:1` wide image.
3. Choose slide count (default **6**, range 2–10).
4. Preview shows:
   - a **strip overview** of all slices (numbered),
   - a **phone viewport** playing the Instagram swipe (auto-advance + dots).
5. Export:
   - **Download slides (.zip)** — `slide-01.png` … `slide-06.png`, each exactly `1080×1350`.
   - **Download swipe preview (.webm)** — records the panning viewport.

**Client-side slicing:** canvas `drawImage` per slice → PNG blob → minimal ZIP writer (STORE method, CRC32) → download. No server round-trip.

---

### 6.1 Carousel v2 — formats, templates, uploads (verified in headless Chromium, 1568×872)

- **Renderer:** `src/lib/carouselRender.ts` draws every slide on canvas. The preview, thumbnails, ZIP and WebM all call the same `renderSlide`.
- **No stretch:** photos use cover-fit crops (`drawCover`). Frames are sized in px to fit a 640×600 box, so every format stays inside the viewport. The thumbnail strip is a fixed-height horizontal row with outlines (not borders), so it can't push the preview off screen or stretch thumbnails.
- **Instagram sizes:** `src/lib/templates.ts` `IG_FORMATS` (5): 4:5 1080×1350, 1:1 1080×1080, 3:4 1080×1440, 9:16 1080×1920, 1.91:1 1080×566.
- **Sources:** continuous panorama (one photo cut into N slides, the default) or separate posts (multi-image, or folder upload via `webkitdirectory`, sorted by filename, max 10).
- **Templates:** `CAROUSEL_TEMPLATES` (10) now live in `src/lib/templates.ts`, the single template module. `carouselTemplates.ts` was removed. The 5 `carousel-*` entries in `STYLE_TEMPLATES` are video layouts for the studio pipeline, not still-slide templates, so they stay separate. Studio header still reads 17 style templates.
- **Sources (decided):** continuous panorama (default; one photo across the slides, the 6-post rule) and separate posts (multi-image or folder, one image per post). Both stay available, per the user's choice.
- **Clear All:** resets the panorama, uploads, slide count, slide text, format, template and the active slide. With no media the carousel shows its empty state.
- **Slide text:** per-slide title and body fields. Slide 1 defaults to the headline.

Verification (`/tmp/kb/carousel-test.mjs`, results in `/tmp/kb/cz/out/results.json`, actual run):
- Export sizes, 5 slides each, one ZIP per format: 4:5 1080×1350, 1:1 1080×1080, 3:4 1080×1440, 9:16 1080×1920, 1.91:1 1080×566. All correct.
- Square source, measured in the exported 1:1 slide PNG: outline bbox 539×539 (ratio 1.00). Preview box ratios match each format (0.8, 1.0, 0.75, 0.5633, 1.9104). Thumbnail ratios match within 0.02. Every frame fits the 1568×872 viewport (top, left, bottom, right checked).
- Browser-side 1:1 outline scan reads 539×9 (single-column probe artifact on a blurred outline); the exported PNG is the authoritative measurement.
- Multi-image upload: 5 slides. Folder upload: 5 slides. Clear All: 0 slides, empty state shown, format and template reset.
- All 10 templates render. No JS errors.
- Post-merge rerun (2026-12-29, `verify/carousel-test.mjs` against the merged `templates.ts`, `npm run build` exit 0): all checks above pass again; 10/10 templates; Clear All 0 slides; studio header "17 Style Templates"; `jsErrors []`.
- Not verified: Windows (Chromium only), the WebM swipe preview download, and Remotion export for carousels (carousels are canvas-only).

## 7. Anti-slop rules (locked)

- Dark-first cinematic base (`#0a0a0a` / `#141414`, hairlines `rgba(255,255,255,0.08)`).
- Max **2 typefaces**, **1 accent** (sampled from the site).
- GPU-accelerated only: `transform` + `opacity`.
- No gradient blobs, pastel arches, confetti, sticker pills, bounce easing, generic icon packs, fake UI mockups.

---

## 8. Roadmap (Instagram-first)

See `/home/user/instagram-feature-roadmap.md`.

Next up: **IG Chrome overlay**, **auto-captions**, **grid cover**, **batch export**, **caption suite**.

---

## 9. Shared scene & export pipeline (Phase 1 — Preview/export stabilisation)

Added 2026-12-29. Replaces the earlier behaviour in which Export rewrote three fields in `/home/user/my-hook/src/brand.json` and rendered the fixed launch film (`Hook.tsx`). That is no longer what Export does.

### 9.1 One rendering component

| File | Role |
|---|---|
| `src/scene/KirkyScene.tsx` | The only Kirkyboy video renderer. Pure React, inline styles, no CSS classes, no timers. Props: `progress` (0–1), `durationSec`, `fps`, template, copy, toggles, typography, images, logo, panorama, FX. |
| `src/scene/PreviewScene` (same file) | Renders the scene at native output size and scales it to the preview box. |
| `src/scene/anim.ts` | Typography animations as functions of time (fade, punch, tracking, glitch, float). Replaces the old CSS keyframes, which ran on wall-clock time and could not match a render. |
| `src/scene/fx.ts` | Cinematic FX engine and the authoritative FX support table (`FX_SUPPORT`). |
| `remotion/Root.tsx`, `remotion/ExportScene.tsx`, `remotion/index.ts` | Remotion entry. Renders `KirkyScene` from a JSON props file. Progress = `frame / durationInFrames`, the same 0–1 the preview uses. Images are preloaded with `delayRender` so no frame is captured half-loaded. |
| `server.mjs` → `POST /api/export` | Writes a per-job props file and output file under `out/`, then runs the Remotion CLI with `process.execPath` (no shell, so paths with spaces or parentheses work, and no `npx.cmd` issue on Windows). |

Sizes are designed at output resolution (`u = 2.9 × min(w,h)/1080`), so the same layout is drawn at every preset size.

### 9.2 Request contract (`POST /api/export`)

`presetId` (`9:16`, `4:5`, `1:1`, `3:4`, `16:9`, `21:9`), `durationSec` (5–30), `fps` (24/30/60), `template` (full object), `copy`, `toggles`, `typography`, `images` and `logoUrl` and `panoramaUrl` as **data URLs** (the render process cannot reach browser blob URLs), `slideCount`, `fx` (installed FX objects). Response: `video/mp4` with `X-Kirkyboy-Job` header.

### 9.3 Cinematic FX — install, persistence, support

- **Install:** `Install Pack` reads `cinematic[]` from the pack. Entries are validated (`toAppFx`), then merged with the same id + content-hash dedupe used for styles. Duplicates are skipped, never overwritten.
- **Persistence:** localStorage keys `kirkyboy.installedFx` (definitions) and `kirkyboy.activeFx` (enabled ids). Both reload on app start.
- **Preview:** the same `resolveFx` runs in the preview and in the export.
- **Support levels** (`FX_SUPPORT` in `src/scene/fx.ts`):
  - **Exports (14):** Speed Ramp, Impact Shake, Rack Focus, Handheld Drift, Film Grain 8/16/35mm, B&W High Contrast, Warm Kodak, Cool Teal, Bleach Bypass, Faded Matte, Golden Hour, Dynamic Letterbox.
  - **Editor only (1):** Safe-Zone Guides. Deliberately never exported.
  - **Not rendered (11):** Slow-Mo Burst, Whip Pan, Iris Reveal, Vertical Slit, Luma Flash, Match-Cut Zoom, Light Leaks, Chromatic Aberration, End-Card Freeze, Beat-Synced Cuts, Audio Tail Fade. Halation now renders (Phase 1, see §9.5). These are listed in the panel as "Not rendered" and cannot be enabled.
  - Grade FX are **approximations** (CSS filter), not true LUTs.
- Unknown FX ids are treated as "Not rendered".

### 9.4 Verification — actual results (2026-12-29)

| Check | Method | Result |
|---|---|---|
| Typecheck | `npx tsc --noEmit` (app now has a real `tsconfig.json`) | exit 0 |
| Production build | `npm run build` | JS 241.59 kB (75.03 kB gzip), CSS 13.63 kB |
| Remotion still render | `remotion still` on `Kirkyboy-9x16-Reels`, frame 120 | renders correctly; magazine-cover layout fixed (ticker no longer overlaps the site line) |
| Preview ↔ export, 9:16, frame 120 (pinned-logo, default copy/images/logo) | Playwright screenshot of `?freeze=` preview with editor overlays hidden vs Remotion still, both resized to 1080 wide | mean abs diff **3.41 / 255**; **1.5 %** of pixels differ by >24 (resampling and font hinting) |
| Preview ↔ export with FX, 9:16, frame 20 (Speed Ramp + Dynamic Letterbox + Film Grain 16mm + Warm Kodak) | same method | mean abs diff **2.02 / 255**; **1.88 %** of pixels >24. Zoom, letterbox, grain and grade all visible in both |
| MP4 via `/api/export` | `curl` POST, 5 s, 30 fps, 9:16, FX payload | HTTP 200, 1,706,872 bytes; `ffprobe`: **5.00 s, 1080×1920, 30 fps, H.264 yuv420p**; frame at 0.5 s shows the scene and FX |

### 9.4.1 Full-length export, 7 s at 60 fps — results (2026-12-28)

The default length and frame rate, through the real `POST /api/export` (`verify/export-7s-60fps.mjs`). Payload: the saved 9:16 job, with duration 7 and fps 60.

| Check | Result |
|---|---|
| HTTP status | 200, job `1798620115511-tus9e5`, 91 s |
| ffprobe | H.264, 1080×1920, yuv420p, 60/1 fps, 420 frames, duration 7.000 s |
| File | `verify/results/export-7s-60fps-9x16.mp4`, 1,354,017 bytes; metadata in `verify/results/export-7s-60fps.json` |
| Picture | not blank: mean luma 55.5 at 0.5 s, 28.8 at 3.5 s, 55.8 at 5.5 s, 10.6 at 6.8 s (the dark end card). Bright pixels present at 2.0 s and 5.5 s. |

Render time is much shorter here than the 7-minute figure in §10. That earlier figure was taken under load. The timing was 91 s with little other load on the host. Timing under load is not re-measured.

Not covered by this check: 30 s clips, and presets other than 9:16 at 7 s / 60 fps.

**Phase 1 acceptance (2026-12-28):** the user accepted Phase 1 (ask_user) with these gaps, which stay listed: transitions are **not rendered** (Whip Pan, Iris Reveal, Vertical Slit, Luma Flash, Match-Cut Zoom; §10), and Windows is **unverified**. The Windows checks are in `WINDOWS-CHECKLIST.md`.

### 9.5 Halation — export and preview

- Halation (`fx/texture/halation`) is now `export` in `src/scene/fx.ts` (was `unsupported`). It is a **drop-shadow glow approximation**, not a true highlight bloom. The same `resolveFx` path drives preview and export.
- MP4 pair, same 5 s 9:16 payload, Halation on vs off (`/api/export`): both 1080×1920, 30 fps, 150 frames. Frame at 2.5 s: mean abs diff **1.54 / 255**, max 37, 1.0 % of pixels >3. This frame is dark (mean luma 36, 0.02 % of pixels above 200), so there is little highlight to glow.
- Preview pair, same frame, Halation on vs off (Playwright, `?freeze=0.5`, overlays hidden): mean abs diff **1.45 / 255**, max 15; mean luma 35.8 → 37.2. The FX panel shows only Halation active in the "on" run and no rows active in the "off" run.
- **Result:** the effect is present in both preview and MP4 but subtle on dark footage. Treat it as a soft glow, not a visible bloom, until it is checked on a brighter template.
- FX counts (computed from `FX_SUPPORT`): **15 export · 1 preview-only · 11 unsupported** (27 total). Previously stated as 14 / 1 / 12 before Halation moved.
- No-FX vs FX still at frame 20 (`remotion still`, 9:16): mean abs diff **16.6 / 255**, 17.5 % of pixels >24; mean luma 19.6 (no FX) → 13.2 (FX). The FX stack is visibly applied in the export.
- The "BE" seen in the earlier 9:16 test stills is the pinned-logo asset in the test payload (`logoUrl`, a two-letter wordmark PNG, 385×219). It is not a headline cut or a render bug.
- Scripts: `verify/shot-halo.mjs` (preview on/off capture and active-state readout).

**Not yet verified:** full 7 s @ 60 fps export; presets other than 9:16 (only the still and 5 s MP4 were checked); every typography animation; each of the 17 built-in layouts individually; ticker motion; audio. **Windows export has not been run on Windows.**

---

### 9.6 Post-scrape creative review (Phase 2) — results (2026-12-29)

**What it is.** After a scrape the studio opens a Review stage (`src/review/ReviewStage.tsx`). It edits the same App state as the studio (brand name, headline, hook, CTA, toggles, images, logo). It shows quality checks and a preview with safe-zone bands and text-box overlays. Rendering is locked until the exact current creative is approved (`creativeFp` in `src/App.tsx`). Any edit changes the fingerprint and revokes approval. Restoring the approved content makes the fingerprint match again.

**Rules** (`src/lib/review.ts`): text runs past the frame edge = error `text-cutoff`; text inside the preset's safe margins = warning `text-safe-zone`; empty enabled field = warning `missing-text` (error if no text at all); no images = error; failed load = error; image under 300 px short side or upscaled over 2× = error/warning `image-lowres` / `image-unsuitable`; aspect over 3:1 = warning; logo missing or under the display size = warning. Warnings need an acknowledgement checkbox. Errors block approval.

**Measurement** (`src/review/measure.ts`): text boxes come from leaf elements under `[data-kb-scene]`, using the glyph extent (`Range` over the leaf contents). The ticker (`[data-kb-ticker]`) is skipped by design. The first browser run showed that the element box hides text that overflows it. That was fixed, and the overflow now reports `text-cutoff`.

**Results**

| Check | Command | Result |
|---|---|---|
| Rule and fingerprint unit checks | `node verify/review-checks.mjs` | 27 passed, 0 failed |
| Browser flow (Chromium, 1568×872) | `node verify/review-flow.mjs` | 25 of 26 in the final run. The one failure is the ffprobe path (`spawnSync ffprobe ENOENT`), not the app. Log: `verify/results/review-flow-run2.txt` |
| Clear All | `node verify/review-clear.mjs` | 5 of 5 |
| MP4 from approved creative | probed manually with Remotion's bundled ffprobe | H.264, 1080×1920, yuv420p, 30 fps, 150 frames, 5.000 s, 1,534,714 bytes |
| Typecheck | `npx tsc --noEmit` | exit 0 |
| Build | `npm run build` | exit 0. JS 268.85 kB (83.34 kB gzip); CSS 17.06 kB |

Two failures from the first run are recorded here. Its log was overwritten by the second run, so it is not in `verify/results/`. (a) The 60-W headline was reported as a safe-zone warning, not a cut-off error. Cause: the element box was measured, not the glyph extent. Fixed in `measure.ts`, and the second run passes. (b) The test expected "Approve creative" right after approval had been restored. That was a wrong test expectation, now corrected.

**Covered by the browser flow:** scrape opens review; export blocked before approval (no `/api/export` POST); Render MP4 disabled; move down; remove; restore scraped set; empty brand name warning; acknowledgement checkbox; cut-off error for an unbreakable 60-char headline; approve; header changes to "Export .mp4"; copy edit revokes approval; restoring the copy restores approval; Revoke locks render; fps and duration change in studio revokes approval; approved render downloads an MP4; no JS page errors. Clear All resets approval and empties the review list.

**Not verified yet:** replace image; upload images; upload and remove logo; "Add photos"; the ticker exclusion by name (the skip is in the code but not tested with a rendered ticker); the 9:16 `safeBottom` for the ticker; whether review thresholds are right for real clients; carousel export gating (not decided, see KNOWN ISSUES); Windows.

Screenshots: `verify/results/02-cutoff-error.png`, `verify/results/03-approved-review.png`, `verify/results/after-clear.png`.

### 9.7 Carousel approval gate — results (2026-12-29)

The user chose "Studio and carousel": the carousel ZIP and swipe export also need approval. The carousel has its own approval (`carouselApprovedFp`, separate from the studio `approvedFp`). The fingerprint (`carouselFp` in `src/App.tsx`) covers: source, panorama URL, uploaded file URLs, format, template, slide count, per-slide text, count, brand, headline and CTA. Any change revokes approval. Export handlers refuse without approval, and the buttons are disabled.

| Check | Command | Result |
|---|---|---|
| Export locked after a format change, swipe too; unlocked after approval; ZIP per format | `node verify/carousel-test.mjs` (`results.gate`) | 5 of 5 formats pass. ZIP 5 PNG each: 4:5 1080×1350, 1:1 1080×1080, 3:4 1080×1440, 9:16 1080×1920, 1.91:1 1080×566. `jsErrors []` |
| Approve, then Clear All resets approval; ZIP stays locked | `node verify/carousel-gate-clear.mjs` | 5 of 5 |
| Typecheck and build | `npx tsc --noEmit`; `npm run build` | exit 0 both. JS 269.81 kB (83.56 kB gzip) |

Not covered: the swipe `.webm` download itself after approval (the gate is tested; the file path is unchanged from v2).

### 9.8 Saved projects (Phase 3) — results (2026-12-29)

**What it is.** Projects are stored in IndexedDB (`kirkyboy` v1; stores `projects` and `assets`), in `src/lib/projectStore.ts`. Manage them from the header **Projects** button (`src/projects/ProjectsPanel.tsx`).
- A project holds: URL, active site, brand, headline, hook (shout), CTA, preset, duration, FPS, the toggles, style template id, typography (font, weight, scale, animation), FX ids, images, scraped images, logo, audio, and carousel settings with per-slide copy.
- Every file (images, logo, panorama, carousel files, audio) is copied into the `assets` store. The project refers to it as `asset:<id>`, so a project does not depend on session-only `blob:` URLs.
- **Approval is not saved.** Reopening needs a fresh approval, because the approved fingerprint covered the previous file URLs.
- Dirty state: the header shows `•` when the open project has unsaved changes. Files are compared by stored reference, so a reload does not look like an edit.
- Clear All detaches the open project. The saved project stays.
- After every save or delete, files that no saved project uses are removed.
- Records with the wrong kind or a schema newer than 1 are not listed. They stay in storage and are not deleted. Schema 1 is the only version; `parseProjectRecord` is where migrations go.
- A missing file blocks opening and leaves the session unchanged. A missing style, preset or FX falls back and says so.
- Delete takes two clicks (no `window.confirm`, which the preview iframe's sandbox may block).

**Results**

| Check | Command | Result |
|---|---|---|
| Storage rules: save copies files as assets; a second project adds its own copies; delete clears only that project's files; list and brand survive a reload; missing file blocks open; invalid records not listed but kept | `node verify/project-storage.mjs` | 14 of 14 (`verify/results/project-storage-results.txt`) |
| Full flow: scrape once; upload 2 photos and a logo; save as new; Clear All; reopen with no scrape; edit (marked •), save changes; **browser closed and relaunched on the same profile**; reopen; approve; render | `node verify/project-flow.mjs` | 25 checks passed (`verify/results/project-flow-run6.txt`). The run stopped at the MP4 download step: the render finished about 1 minute after the test's 20-minute wait. The delete, invalid-record and error checks in this file did not run here; `project-storage.mjs` covers them. |
| Reopened-project MP4 (server-side, run 6) | `ffprobe` on `verify/results/reopened-render-run6.mp4`; job `out/jobs/1798544225034-ruhl74.json` | H.264, 1080×1920, yuv420p, 30/1, 150 frames, 5.000 s. Job: brand "Project Test Brand", headline "Edited after reopen", 5 images, logo present. |
| Typecheck and build | `npx tsc --noEmit`; `npm run build` | exit 0. JS 280.10 kB (87.14 kB gzip); CSS 18.07 kB |
| Earlier checks, rerun on the final code | `verify/review-checks.mjs`; `verify/carousel-gate-clear.mjs` | 27 of 27; 5 of 5 |

**Changes made while testing (server)**
- `/api/export` timeout raised from 10 min to 30 min (`execFile` timeout). A slow render was getting killed.
- Remotion `--timeout` raised from 120 s to 300 s. This is the per-frame wait. One render under load failed with "waiting for the page to render the React component failed: timeout 123000ms exceeded". The failure is now logged to `/tmp/kb/server.log` (the `[export <jobId>] failed:` line). Before, the server stayed silent.
- Caveat: the 300 s change is not confirmed as a fix. Only one such failure was seen, under load.

**Render time on this host (2 vCPU, shared).** A 5 s / 30 fps render took about 7 minutes with little load, and about 20 minutes under load (job `…ruhl74`). The default 7 s / 60 fps did not finish within 7 minutes and was stopped. See KNOWN ISSUES.

**Not verified:** saved projects inside the Windows Tauri app (WebView2 IndexedDB); project export or import as a file (not built); storage quota at scale; migrations (none needed yet).

**Test fixtures:** `verify/fixtures/projects/` (logo and two photos). `verify/README.md` lists the scripts.

### 9.9 Reel cover frames (Phase 4) — results (2026-12-29; accepted by the user the same day)

A cover is one frame of a completed MP4, read in the browser and cropped to the Instagram profile-grid ratio (3:4). It is exported as a PNG. Nothing is re-rendered, and replacing the cover does not change render approval.

- **Source:** the last MP4 downloaded in this session ("Use last render"), or an uploaded MP4.
- **Preview:** the 3:4 crop is drawn over the source video. A dashed line marks the crop-safe area, a 6% inset that is a design guide, not a platform rule.
- **Output:** `1080×1440` PNG, file name `kirkyboy-cover-3x4-<time>s.png`.
- **Storage:** the cover is saved with the project as a blob asset. The cover is not part of the creative fingerprint, so replacing it keeps approval.
- **Code:** `src/lib/cover.ts` (crop, time clamp, frame capture), `src/cover/CoverStage.tsx` (UI), Cover tab in `App.tsx`, `cover` field in `projectStore.ts`.

Verification (headless Chromium, 1568×872, 2-vCPU sandbox):

| Check | Script | Result |
|---|---|---|
| Crop and time maths (6 source sizes incl. 9:16, 16:9, 4:5, 1:1 and odd ratios, plus clamp rules) | `verify/cover-checks.mjs` | 11/11 pass |
| Browser flow: crop overlay (9:16 source → 100% wide, 75% tall, 12.5% top), frame pick at 2.00 s, preview 1080×1440, PNG export 1080×1440 (checked from the PNG header), replace at 3.60 s, approval unchanged, no render request, save, restart, reopen, cover restored at 3.60 s, PNG export after reopen 1080×1440, no page errors | `verify/cover-flow.mjs` (run 5) | 20/20 pass; results in `verify/results/cover-flow-results.json` |
| Existing suites rerun after the App wiring: `review-checks` 27/27, `carousel-gate-clear` 5/5, `project-storage` 14/14 | — | all pass |
| `npx tsc --noEmit` and `npm run build` | — | exit 0 |

Crop check against the source: the exported cover (`verify/results/cover-export-3x4-2s.png`) matches a 1080×1440 crop of the same frame extracted with ffmpeg from the source MP4 (`verify/fixtures/cover/completed-9x16-5s.mp4`).

Found while checking: the headline in that source render reads "EMPATHY IS A FULL-SERVICE CR" and is cut off at the right edge. The clipping came from the scraper, which cut the tagline mid-word, not from the cover crop or the renderer. Fixed in Phase 5 (§9.10).

Not verified in Phase 4: the real "Use last render" path after an in-app MP4 download (the upload path was tested, and the render path only shares code with the earlier export test); Windows Tauri storage; cover download on Windows.

### 9.10 Multi-format batch export and per-format framing (Phase 5) — results (2026-12-28; accepted by the user the same day)

One creative project renders 9:16, 4:5 and 1:1 in one batch. Each format is its own render with its own framing and its own approval.

- **Batch:** choose formats (9:16, 4:5, 1:1). The batch is blocked until every selected format is approved for its exact creative. Formats render one at a time. Each format shows queued, rendering, done or error, with its message.
- **Framing:** per format, zoom 1.00–1.60 and pan X/Y ±20 %. It applies to the photos only, not to the text. Shared scene: `FramingCtx` in `src/scene/KirkyScene.tsx`. The default framing changes nothing.
- **Approval:** one approval per format, keyed to that format's fingerprint, which includes its framing. Changing one format's framing does not revoke another's approval. Scrape, project load and Clear All reset all approvals.
- **Projects:** `framing` and `batchIds` are saved with the project (§9.8). Older records get `{}` and `['9:16']`.
- **Preview pause:** the live preview pauses when a render starts, so the render gets the CPU. Fixed this session.
- **Tagline fix (Priority 0):** the scraper cut the shout line to 28 characters mid-word. The clipped text in the 9:16 and 4:5 renders was that line. It now cuts at a whole word (`server-lib/shout.mjs`). A live scrape now returns "EMPATHY IS A FULL-SERVICE".
- **Server limit:** `execFile` timeout is 3600000 ms (60 min), up from 30 min. Two 9:16 renders were killed at the old 30-min limit under load.

Verification (headless Chromium, 1568×872; API and dev server on this 2-vCPU host):

| Check | Script / file | Result |
|---|---|---|
| Framing in preview, per-format approval, batch gate (no render) | `verify/format-flow.mjs` with `SKIP_RENDER=1` | 14/14 (`verify/results/format-flow-fast-run3.txt`) |
| Full batch: 9:16, 4:5, 1:1, 5 s, 30 fps, one at a time, status per format, requests and framing, three files, ffprobe, no page errors | `verify/format-flow.mjs` (run 3) | 26/26 (`verify/results/format-flow-run3-batch.txt`, `format-flow-run3-results.json`) |
| Output sizes and codec (ffprobe) | run 3 | 9:16 1080×1920 986,268 B; 4:5 1080×1350 881,953 B; 1:1 1080×1080 797,101 B. All H.264, 30 fps, 5.000 s. Files: `verify/results/batch-run3-*-5s-30fps.mp4` |
| Framing in the MP4: same 9:16 frame at 3.0 s rendered at zoom 1.0 and zoom 1.3 | ffmpeg frame compare | The photo edge moves outward from centre by about 1.3× (279 → 359 px from centre). The headline is unchanged. Frames: `verify/results/framing-compare-9x16-3s-zoom1.{0,1.3}.png` |
| Headline in full in the 9:16 render | frame at 2.0 s | "EMPATHY IS A FULL-SERVICE" is complete (`verify/results/batch-run3-9x16-frame-2s.png`) |
| Tagline cut checks | `verify/shout-checks.mjs` | 7/7 (`verify/results/shout-checks.txt`) |
| Pure review rules | `verify/review-checks.mjs` | 27/27 |
| Saved projects (regression) | `verify/project-storage.mjs` | 14/14 |
| Carousel approval gate (regression) | `verify/carousel-gate-clear.mjs` | 5/5 |
| Cover flow (regression) | `verify/cover-flow.mjs` | 20/20 |
| Build and typecheck | `npx tsc --noEmit`, `npm run build` | pass |

Run history for this phase (for transparency): run 1 and run 2 failed. Both were test-script bugs or the old 30-min limit, not the batch code. Run 2's 9:16 was killed at the old limit. Run 3 passed after the limit change and the preview pause.

Phase 5 limits (open):
- Render time on this host: a 5 s / 30 fps 9:16 render took about 1 min on an idle machine (run 3), but 20–30+ min under load. Full-length 7 s / 60 fps renders are not measured.
- The batch is serial. Three formats take a few minutes idle and much longer under load.
- Browser permission for several downloads at once is not verified.
- Each format's layout is checked by one frame and the safe-zone numbers. A full visual pass per format is not done.
- A thin dark strip on the left edge of the 4:5 frame (`verify/results/batch-4x5-frame-2s.png`) was **fixed** in Phase 8 (§9.13).
- Windows (Tauri) is not verified.

### 9.11 Template compatibility matrix, shared pack spec, pack validation (Phase 6) — results (2026-12-28)

- **Matrix:** `TEMPLATE_MATRIX.md` (generated by `verify/template-matrix.mjs` from the code of both apps; data in `verify/results/template-matrix.json`). Every template has one status: FULLY SUPPORTED, PARTIALLY SUPPORTED or UNSUPPORTED. Each row lists the missing behaviour. FX dependencies: none declared. A check of all 27 FX ids against the three template files (Template Maker `styleTemplates.ts`, `typographyTemplates.ts`; Kirkyboy `templates.ts`) found 0 references. The generator still writes `fxDependencies: []` for every row, so the matrix does not compute this itself; the 0-hit check is a one-off grep.
- **Counts (current run, not edited by hand):** Template Maker 55 style · 50 typography · 27 cinematic FX. Kirkyboy built-in 17 style · 6 typography · 27 FX support ids · 17 known layouts · 29 animation kinds. Ids shared between the two lists: 0 style, 0 typography.
- **Status results:**

| Kind | FULLY | PARTIALLY | UNSUPPORTED | Total |
|---|---|---|---|---|
| Style | 21 | 0 | 34 | 55 |
| Typography (overall) | 0 | 35 | 15 | 50 |
| Typography (motion only) | 19 | 16 | 15 | 50 |
| Cinematic FX | 15 | 1 | 11 | 27 |

  - The 34 unsupported style templates are the ones whose layout the scene does not draw. The list matches §10.
  - Typography animation names: all 50 templates now map to a motion kind (`ANIM_KIND` has 74 names: the original 29 plus 45 added in Phase 6). `ANIM_STATUS` in `src/scene/anim.ts` lists what each name does not draw. Motion: 19 FULL, 16 PARTIAL (e.g. no blur, no per-letter stagger, no mask), 15 UNSUPPORTED (the described element is not drawn, e.g. ticker, typewriter, underline, pill, stamp). The UNSUPPORTED names still play a plain fade or their nearest motion.
  - Typography overall: 0 FULLY, 35 PARTIALLY, 15 UNSUPPORTED. Nothing is FULLY yet because `lineHeight`, `letterSpacing`, `uppercase`, `durationMs` and `easing` are not read by the app.
  - FX: 15 render in the MP4 export, 1 is preview-only (`fx/framing/safe-zone-guides`), 11 are unsupported. This matches §9.3.
- **55 vs 50 (explained):** the current Template Maker run prints `counts: 55 50 27`. 55 is the style count (50 seed styles + 5 Panorama Carousel styles). The earlier `50 50 27` output was recorded before the carousel styles were added, so it was stale. 50 is the typography count, which is a separate registry. Both numbers are the raw output of `scripts/verify.ts`.
- **Shared pack spec:** `PACK_SPEC.md` (kind, version, identity, style/typography/FX schemas, id rules, content-hash rules, validation, compatibility and migration policy). Template Maker's `PROJECT.md` now points to it.
- **Pack validation fix:** Kirkyboy's `parsePack` accepted style and typography entries with no id, no name, or that were not objects. It now rejects them, as Template Maker already did. It also rejects a non-array `cinematic` when present. Before/after: `verify/results/pack-checks.txt` 19/19 (before the fix, 4 of these checks failed). Backup: `backups/phase5/pack.before-validation.ts`.
- **Easing:** the bounce curve `cubic-bezier(0.34,1.56,0.64,1)` was in template data (4 typography templates in Template Maker, 1 built-in typography in Kirkyboy). Replaced with `cubic-bezier(0.22,1,0.36,1)`, an ease-out with no overshoot. The app does not apply easing, so the render does not change.

Verification (Phase 6):

| Check | Script / file | Result |
|---|---|---|
| Template Maker verify suite (rerun, not edited) | `scripts/verify.ts` (Template Maker) | counts 55 50 27; duplicates at seed 0; same-id and same-content skipped; reimport added 0, skipped 132; invalid pack rejected (InvalidPackError); audit 0 |
| Pack validation and merge | `verify/pack-checks.mjs` | 19/19 (`verify/results/pack-checks.txt`) |
| Matrix (132 rows = 55 + 50 + 27) | `verify/template-matrix.mjs` | written to `TEMPLATE_MATRIX.md` and `verify/results/template-matrix.json` |
| Typecheck | `npx tsc --noEmit` | pass |

Not done in Phase 6 (open, see §10): FX install and persistence across a real browser restart (not tested); the 15 UNSUPPORTED and 16 PARTIAL typography animations are not labelled in the UI; the two template lists in Kirkyboy (built-in and imported) are still separate; the 32-bit content hash can collide.

- **Correction (2026-12-28, after the follow-up below):** the counts line above says 29 animation kinds. The current value is `ANIM_KIND` 74 names. The FX dependency sentence above is out of date: the generator now computes `fxDependencies` for every row, and the count is 0 of 105 template rows.

### 9.11.1 Phase 6 follow-up — results (2026-12-28)

Open items from §9.11 that were worked on in this pass. Each result is from a run in this session.

| Item | Change | Test and result |
|---|---|---|
| Hash collision risk (32-bit) | `hashContent` is now 64-bit (two 32-bit lanes), identical in Kirkyboy `src/lib/pack.ts` and Template Maker `src/lib/registry.ts`. `undefined` keys are dropped. Nothing stored the old hashes. | `verify/pack-checks.mjs` 34/34 (vector `{a:1,b:[2]}` → `85e105992f57e730`; undefined keys ignored). Independent Python implementation gives the same vector and the same `packHash` for a Template Maker export. Template Maker `scripts/verify.ts`: vector MATCH. |
| Pack identity and hash missing from the spec | Optional v1.1 fields `packId` and `packHash` (`PACK_SPEC.md` §1, §6, §7). Template Maker writes both (`serializePack` computes the hash from the arrays it writes). Kirkyboy rejects a malformed `packId` and a `packHash` that does not match. | `verify/pack-cross-app.mjs` 8/8 (`verify/results/pack-cross-app.txt`): Kirkyboy accepts Template Maker's full, style-only and typography-only exports; an edited export is rejected. Template Maker verify: tampered pack rejected. Not tested: the `packId` `localStorage` round trip in a browser. |
| Kirkyboy built-in lists not merged with imported packs (brief §13) | The typography picker listed only imported packs, so the 6 built-in typography templates could not be chosen. It now lists built-in and imported together (imported ones marked). The style picker already did. Imported entries with a built-in id are skipped. | `verify/fx-persistence.mjs` (picker shows the presets select and `Fade Rise`). `verify/pack-checks.mjs`: imported typography and style with a built-in id skipped; built-in typography list is 6. |
| FX install and persistence across a browser restart | Not changed. Tested for the first time. | `verify/fx-persistence.mjs` 18/18 (`verify/results/fx-persistence.txt`). Install 27 FX, 55 styles, 50 typography. A tampered pack is rejected and the app shows the error. Reinstalling adds nothing. The FX toggled on is still on after a close and relaunch on the same profile. An active id that is not installed is ignored. This is a close and relaunch of the browser context, not an OS restart. |
| `fxDependencies: []` hard-coded | The generator searches each template's values for the 27 FX ids. | `verify/template-matrix.mjs` rerun. Result: 0 of 105 template rows name an FX. `TEMPLATE_MATRIX.md` regenerated. |
| `/tmp/kb/tm-verify-after.txt` not in `verify/results/` | Rerun after the hash change; saved. | `verify/results/tm-verify-after.txt`. |
| `neon` and `shake` not confirmed on screen (superseded by the cut-free check in §9.11.2) | Frame measurement attempted with `verify/anim-frames.py`. Result: **not confirmed**. Scene cuts change the whole frame every few frames (changes of 20–70 grey levels), and the cuts hide the small text motion. The method needs a cut-free clip. | `verify/results/anim-frames.txt`. The code path is still covered by `verify/anim-checks.mjs` (8/8). |

Build: `npm run build` passed after these edits (`/tmp/kb/build5.txt`). `npx tsc --noEmit` passed. `verify/project-storage.mjs` and `verify/render-history.mjs` were not rerun after these edits, because they do not touch the pack code. Rerun before acceptance.

### 9.11.2 Phase 6 decisions applied — results (2026-12-28)

The user answered the three open decisions in §9.11.1 (ask_user, 2026-12-28). Each one changes what the render or the picker shows.

1. **34 undrawn style layouts → mapped to the nearest drawn layout.** `LAYOUT_ALIAS` in `src/scene/KirkyScene.tsx` has 34 entries, one per previously undrawn layout (`sticker` was added in a second pass). `resolveLayout` checks it before the old fallback. A mapped template is PARTIALLY SUPPORTED, and its matrix row names the drawn layout it uses. Result: style 21 FULLY · 34 PARTIALLY · 0 UNSUPPORTED (before: 21 · 0 · 34). Check: `verify/typography-picker.mjs` node part (34 aliases; every target is a drawn layout; drawn layouts unchanged; unknown names fall back to the default).
2. **Five typography fields applied when a preset is chosen.** `lineHeight` and `letterSpacing` set the headline's line height and tracking; `uppercase` sets the text case; `durationMs` scales the animation clock (`t × 1000 / durationMs`); `easing` sets the entrance curve (`linear`, `ease-in`, `ease-out`, `ease-in-out`, `steps(n)`, `cubic-bezier(...)`; an unknown value falls back to the original ease-out). With no preset, output is unchanged. The chosen preset is sent in the export as `typography.preset` and saved with the project as `typoPresetId`. Typography status is now 19 FULLY · 16 PARTIALLY · 15 UNSUPPORTED, and those counts follow the motion status, since all five fields count as applied.
   - Unit check: `verify/anim-checks.mjs` 21/21 (13 new: clock scaling, the easing curves, unknown-easing fallback, no-option output unchanged).
   - Render check: `verify/preset-render.mjs`. Two 5 s, 30 fps, 1:1 clips through `/api/export`, same template (`split-h`, drawn as `split-screen`). Run A has the preset `{ lineHeight 0.95, letterSpacing 0.04em, uppercase true, durationMs 900, easing cubic-bezier(0.65,0,0.35,1) }`; run B has no preset. Both finished with HTTP 200 (A: 43 s, 1,182,790 bytes; B: 24 s, 1,166,716 bytes). At 2.5 s, A's headline is in capitals with wider tracking and B's keeps its original case. Mean absolute pixel difference 2.291 (0–255 scale). Files: `verify/results/preset-A-preset-5s-30fps-1x1.mp4`, `verify/results/preset-B-no-preset-5s-30fps-1x1.mp4`, `verify/results/preset-render.json`. `durationMs` and `easing` were checked by unit tests and this one render, not frame by frame.
3. **Motion labels in the picker.** A typography preset with PARTIAL motion shows "partial motion"; one with UNSUPPORTED motion shows "motion not drawn". The labels come from `ANIM_STATUS`.
   - Browser check: `verify/typography-picker.mjs`, 14/14 in three consecutive runs. It covers the picker (built-in and imported presets), the motion labels, choosing Punch (the headline's case, tracking and line height change), and clicking the Punch-style pill (the preset is cleared and the headline returns to its earlier style). The preview is paused before the snapshots are taken.
   - Test fixes (in the test, not the app): the first versions matched leaves by list index while the preview kept playing, and they assumed fixed headline copy. The check now compares the same text before and after the preset, with playback paused.

**Regressions after these edits:** `verify/fx-persistence.mjs` 18/18; `verify/project-storage.mjs` 14/14 (`verify/results/regression-project-storage-presets.txt`); `verify/anim-checks.mjs` 21/21 (`verify/results/anim-checks.txt`); `verify/pack-checks.mjs` 34/34; `verify/pack-cross-app.mjs` 8/8; `npx tsc --noEmit` pass; `npm run build` pass (`/tmp/kb/build6.txt`).

**Checked in this pass:**
- `creativeFp` (the approval fingerprint, `fpFor` in `src/App.tsx`) includes `typography` and `preset`, so a changed typography preset makes an approval stale. The earlier question about this is answered.
- `src/lib/review.ts` `creativeFingerprint` is a 32-bit FNV-1a plus the string length. It is used only to compare the current creative with the approved one, not as a pack identity. A collision would need a change that keeps the same hash and length, so the risk is low. Not changed (no request).
- `verify/anim-frames.py` now writes PNG frames, so the earlier rawvideo failure (ffmpeg exit 234) no longer blocks it. The cause of the exit 234 was not found.
- `neon` and `shake` were **not confirmed on screen** at that point (the clip had hard cuts). A cut-free check was made after acceptance; see below.

**Reruns after these edits:** `verify/project-flow.mjs` 32/32 (`verify/results/project-flow-run7.txt`; the DB version change is covered); `verify/format-flow.mjs` 26/26 with real renders (`verify/results/regression-format-flow-presets.txt`); `verify/render-history.mjs` 25/25 (`verify/results/render-history-run4.txt`). The first render-history run failed on a click that waited for a navigation the button never makes (`verify/results/render-history-run4-failed-click-navwait.txt`). The click now uses `noWaitAfter`; the rerun passed.

**Phase 6 acceptance (2026-12-28):** the user accepted Phase 6 (ask_user) with `neon` and `shake` listed as **unconfirmed on screen**. They stayed in §10 KNOWN ISSUES until a cut-free clip was measured (§9.11.2).

**Cut-free check of `neon` and `shake` (2026-12-28, after the Phase 6 acceptance):** `verify/anim-cutfree.mjs` renders 5 s, 30 fps, 1:1 clips through `/api/export` with `images: []`, `fx: []` and only the headline on. The scene's cut index then changes nothing visible. `none` is the control (static text). `verify/anim-cutfree-frames.py` measures the change between frames (`verify/results/anim-cutfree-frames.txt`):
- `none` (control): no change at all in frames 0–119 (max 0.001).
- `shake`: the picture changes only at 0.00–0.60 s and 2.97–3.60 s, the windows the motion was designed for. At frame 10 the headline's bright-pixel box sits 7 px further left than in the control clip at the same frame (262 vs 269 px). The shake frame was checked by its numbers only.
- `neon`: the picture changes at 0.03–0.57 s, the flicker-on window. At frame 10 the headline shows a soft glow around the letters (checked by eye).
- **Not separated (closed later in this section):** the end card starts at 80 % (about 4.0 s, frame 120), and the control also changes there (max 1.00), so the neon flicker at 4.0–4.6 s could not be told apart from the end card in that clip. The clip had the brand name off, so the end card showed no text. See the end-card test below.

Result for §10: `shake` is confirmed on screen. `neon` is confirmed at 0–0.6 s only.

**`neon` in the end card (4.0–4.6 s), closed 2026-12-28.** The end card shows the brand name and site address only when those toggles are on, so the cut-free clips did not cover it. `verify/neon-endcard.mjs` renders `none` (control) and `neon` with brand name and site on, through `/api/export`. `verify/neon-endcard-frames.py` compares them frame by frame in the end-card text box (`verify/results/neon-endcard-frames.txt`):
- **4.00–4.60 s:** the neon text changes from one frame to the next (text box brightness 0, 10, 15, 25, 41 and 51 in turn). The control stays at 31.8. The flicker is there.
- **4.63–5.00 s:** the neon text holds steady at 51.5. The flicker stops at 4.60 s.
- **0–3.97 s:** the neon headline is brighter than the control (box luma 12.6 against 7.4), which is the glow.

Result: `neon` is confirmed on screen for 0–0.6 s and for 4.0–4.6 s. Full-length renders. Windows.

### 9.13 4:5 left-edge strip — fixed (Phase 8, 2026-12-28)

**Cause (measured).** A pan moves the photo by x % of its own width. With zoom 1.0 and pan X 5 %, the photo moved 54 px to the right and left the left edge of the frame uncovered. In the 4:5 test frame the uncovered columns 0–3 were almost black (mean 0.1–0.9; the rest of the frame is about 27). With the pan set to 0, the same job has no dark columns (`verify/strip-4x5.mjs` with `nopan`).

**Fix.** `src/scene/KirkyScene.tsx`, `Photo`: the photo is scaled to at least `1 + 2 × max(|pan X|, |pan Y|) / 100`, so it still covers the frame after the move. Zoom above that is kept. Backup: `backups/phase8/KirkyScene.before-strip.tsx`.

**Visible change.** A photo with a pan now appears slightly larger (pan 5 % → at least 1.10×). Only framed photos with a pan are affected. Zoom-only framing and the default framing are unchanged. The fix is in the shared scene, so the preview and the MP4 both change.

| Check | Method | Result |
|---|---|---|
| Left edge, 4:5, pan X 5, frame 2 s (job 1798609275659-s60plq) | `verify/strip-4x5.mjs current` (before the fix) and `fixed` (after) | before: columns 0–3 below half the median (0.1–0.9 vs 31.7). After: none below half the median; left columns 26.9–27.1 |
| Pan 0 control | `verify/strip-4x5.mjs nopan` | no dark columns (before the fix) |
| 9:16, zoom 1.3, no pan (unchanged path) | `verify/regress-9x16.mjs` vs the earlier MP4 `out/kirkyboy-9x16-1798609229867-fr4skh.mp4`, frame 2 s | mean abs difference 0.0, max 0.0 |
| Batch regression (9:16, 4:5, 1:1, one at a time, approval per format) | `verify/format-flow.mjs` | 26/26 (`verify/results/regression-format-flow-strip-fix.txt`) |
| Type check and build | `npx tsc --noEmit`, `npm run build` | pass (`/tmp/kb/build8.txt`) |

**Not checked:** other pan values across the full range (±20 %) frame by frame; the fix was measured at pan 5 only. The pan range in the app is −20 % to +20 %, which needs a scale up to 1.40×, inside the zoom range (1.0–1.6).

### 9.12 Render history and recovery (Phase 7) — results (2026-12-28)

Every render attempt is recorded in this browser, and a failed or interrupted render can be retried without rebuilding the project. Brief §9.

- **What is recorded:** project name and id, template, format (preset), width and height, duration and fps, settings (framing, typography, toggles, FX, slide count), date created and finished, status (`rendering`, `done`, `failed`, `interrupted`), the error, the server file path (`out/kirkyboy-<format>-<jobId>.mp4`), the download name, the size, the attempt number, the batch id, and the render-input hash.
- **When it is written:** the record is saved before the request is sent. A render the page loses (reload, closed tab) stays `rendering` until it is checked against the server, which happens on load and on "Check server status".
- **Server (`server.mjs`):** the client picks the job id, so it can find the job after a reload. Each job writes `out/jobs/<jobId>.status.json` (`running`, `done` or `failed`, with the output path). New endpoints: `GET /api/jobs/:id` (state) and `GET /api/jobs/:id/file` (the finished MP4). Ids are checked against a fixed pattern, and files are only served from `out/`. A job from before status files existed is found by its MP4 name.
- **Retry:** re-sends the stored request. Nothing is scraped and no project is rebuilt. It is allowed only when both hold: (1) the current project gives the same render inputs as the failed render (SHA-256 over the request, with photos and logo inlined), and (2) the current creative is approved in this session. Otherwise the panel says why, and nothing is sent. The hash, not the session blob URLs, is compared, so a saved project can be reopened and retried.
- **Storage:** a finished render drops its request (photos are large). A failed or interrupted render keeps it until retried or deleted. History keeps the newest 50; `rendering` records are never removed.
- **Delete** removes the history entry only. The server file stays in `out/`.
- **Database:** IndexedDB moved to version 2 with a `renders` store (`src/lib/db.ts`). Version 1 data is kept. Verify scripts now open the database without naming a version.
- **UI:** a "History" button in the header (it shows how many renders can be retried), and a panel with status, server file, error, Download again, Retry, Delete and Check server status. Batch renders share a batch id.

Verification (Phase 7):

| Check | Script / file | Result |
|---|---|---|
| Server job contract: bad id 400, unknown job 404, legacy job found, file downloads, traversal refused, bad request creates no job | `verify/render-history.mjs` (part A) | pass (in the final run) |
| Real render recorded as done; Download again returns the same bytes as the record | same, part B | pass |
| Failed render kept with its request and hash; failure injected at the HTTP layer | same | pass |
| Retry in session: same request, no scrape, new record linked to the failed one; failed record kept | same | pass |
| History survives reload | same | pass |
| Retry after reload is refused when the project differs; no render starts | same | pass |
| Saved project reopened after reload: retry allowed after approval (hash matches) | same | pass |
| Reload during a render: server finishes it; history shows done with the file | same | pass |
| Final run | `verify/results/render-history-final.txt` | 25/25 |
| Earlier run: 24/25. The one failure was a case-sensitive check in the test (the status pill is uppercase by CSS). Fixed in the test, not the app. | `verify/results/` (not kept) | — |
| Project storage after the database move | `verify/project-storage.mjs` | 14/14 |
| Batch export through the recorded path (regression, real render, 3 formats) | `verify/format-flow.mjs` | 26/26 (`verify/results/regression-format-flow-phase7.txt`). The batch records themselves are not checked by this script. |

**Tests added after the review (2026-12-28, approved by the user):**

| Item | Script | Result |
|---|---|---|
| 50-record limit. `pruneRenders` runs on the real module (`src/lib/renderHistory.ts`, loaded through Vite in the page). Cases: 55 finished → 50 kept, newest kept, 5 oldest dropped, second prune drops 0; 52 finished + 3 still rendering (the 3 oldest) → 50 kept, all 3 rendering kept, 47 finished kept; history panel after reload shows 50 rows. | `verify/history-limit.mjs` | 13/13 (`verify/results/history-limit.txt`) |
| Real Remotion failure. A valid saved payload with `images` set to a number. `ExportScene` spreads `props.images`, so the render throws inside Remotion. Server returned HTTP 500 after 24 s with the error `TypeError: props.images is not iterable`. Job status file: `failed`, same error, no output file. `GET /file` returns 409. No MP4 on disk. | `verify/remotion-failure.mjs` | 9/9 (`verify/results/remotion-failure.txt`) |

The browser flow for a real failure (the failed record in the panel, then retry from it) was not run separately. It uses the same HTTP path as the injected-500 test in `verify/render-history.mjs`, which passed.

**Accepted (2026-12-28):** the user approved the Phase 7 plan (two tests, then acceptance with the gaps listed below).

Not verified (open, see §10): the 65-minute "lost" state, a server restart during a render, Windows, and the browser's own download folder.

### 9.14 Verification gaps (2026-12-30)

Renders run by `verify/gaps-renders.mjs` (23 MP4s, all HTTP 200). Analysis by `verify/gaps-analyze.py` (`verify/results/gaps-analysis.json`, `gaps-layouts-montage.png`). Carousel checks by `verify/carousel-layout-panorama.mjs` (`verify/results/gaps-carousel-panorama.txt`, `gaps-carousel-motion.txt`).

| Gap | Result | Evidence |
|---|---|---|
| 30 s clip, 9:16, 30 fps | Pass: 900 frames, 30.0 s, 1080×1920, H.264, no audio stream. Render took 125 s. | ffprobe, job 1798609229867-fr4skh-based payload |
| 7 s / 60 fps, presets other than 9:16 | Pass for stream properties: 4:5 1080×1350, 1:1 1080×1080, 3:4 1080×1440, 16:9 1920×1080, 21:9 2520×1080. Each 420 frames, 60 fps, 7.0 s. Renders took 67–95 s on a loaded host. | ffprobe. Visual checks not repeated for these presets. |
| 17 built-in layouts (5 s, 1:1) | 12 pass: each draws photo and text, and none is identical to another. | `gaps-layouts-montage.png` |
| Carousel layouts (5) | Were blank black without a panorama in the test payload. With the panorama all five were identical (a real duplicate). Fixed in the scene (see below). | `gaps-carousel-panorama.txt` (before), `gaps-carousel-motion.txt` (after) |
| Ticker | `magazine-cover` band moves: best match is a shift of −189 px, residual 15.6 against 33.3 with no shift. Not a clean loop check. | `gaps-analysis.json` |
| Audio | No audio stream in any of the 23 MP4s. These renders had no audio input, so this only shows that none is added when none is supplied. Audio mixing is not tested. | ffprobe |

**Carousel motion (decided by the user, 2026-12-30: each carousel layout gets its own motion).** `src/scene/KirkyScene.tsx`, carousel branch (backup `backups/phase8/KirkyScene.before-carousel-motion.tsx`). The strip now moves with a GPU `translate3d` instead of `left`:
- `carousel-panorama`: linear swipe across the whole strip.
- `carousel-continuity`: eased swipe across the whole strip.
- `carousel-seam-cut`: hard cut to each slide.
- `carousel-slow-pan`: eased pan inside each slide, then the next slide.
- `carousel-edge-match`: hard cut, with a crossfade into the next slide over the last 40% of each slide. The first version used 20% and matched seam-cut on 46 of 52 sampled frames. Widening it gave 39 of 52.

Full-clip comparison (10 fps, 52 frames, 1:1, 5 s): every pair differs. The closest pair is seam-cut vs edge-match, at 5.43 mean abs diff, with 39 of 52 frames identical. The crossfade is the only difference between them.

**Not verified:** carousel layouts on Windows; whether the carousel motions look right to the user (they are a design choice, not a design review); the ticker loop; a full 7 s/60 fps visual check for the presets other than 9:16. `public/brand/logo.png` is the pinned-logo test asset ("BE"); the user chose to keep it.

## 10. KNOWN ISSUES

Remove an item only after its fix has been tested and recorded in §9.4.

**Current limitations**
- Export length is limited by Remotion render time on the host. Local tests ran at 5 s and at the default 7 s / 60 fps (§9.4.1, 91 s). 30 s clips are untested.
- The first export downloads Remotion's headless Chromium if it is missing. This needs network access.
- Windows: `autorun.bat` now checks for `node_modules\remotion` and installs if missing. The export path is **unverified on Windows**.
- Desktop (Tauri) wrapper is scaffolded but not built or run in this environment.

**Incomplete integrations**
- 11 of 27 cinematic FX are not rendered (see §9.3). They appear in the panel as "Not rendered".
- No transitions are rendered. Every cut is a hard cut, so Whip Pan, Iris Reveal, Vertical Slit, Luma Flash and Match-Cut Zoom are not active.
- Beat sync and audio-driven FX are not implemented. Audio is not mixed into the MP4.
- Grade FX are CSS-filter approximations, not LUTs.

**Unsupported template behaviours** (Template Maker packs)
- **34 of the 55 Template Maker style templates** use a layout id the app does not draw: `before-after, checker, crt, diagonal, floating-card, gallery-frame, grid-2x2, grid-3x3, halftone, index, jitter, laptop, letterbox, matrix, mosh, offset-duotone, parallax, phone, polaroid, progress, rgb-split, safe-zone, scroll, sepia, split-h, sprocket, sticker, story, super8, thirds, vignette, whip-pan, wipe-h, wipe-v`. Since §9.11.2 they are **mapped to the nearest drawn layout** (`LAYOUT_ALIAS`) and shown as PARTIALLY SUPPORTED with the target named. The mapped look is an approximation of the design. Drawing those layouts is not done.
- The 21 remaining templates use layouts the app draws, but their per-template motion and image filter have not been verified one by one.
- Unknown `layout` values from packs fall back to `editorial-kenburns` (see above). Only names with no `LAYOUT_ALIAS` entry fall back.

**Preview / export differences**
- Editor overlays (safe zones, 3:4 crop, grid guides) appear in the preview only, by design.
- Preview shows a rounded frame border; the MP4 does not.
- Grade FX are approximations and may differ slightly from a true grade.
- Small text-rendering differences (font hinting, resampling) remain: mean difference 2–3 / 255 in the checks above.

**Unverified functionality**
- See §9.4 for the full list.
- Carousel export (`slideCount`, panorama) is not tested in Remotion.
- Capture tab and scraper behaviour were not re-tested after this change.
- Export history, cover frames, saved projects and batch formats are not implemented (Phases 3–7).

**Phase 2 — creative review (open items, added 2026-12-29; accepted by the user the same day)**
- The 9:16 preset's `safeBottom` does not account for the ticker band. The ticker is excluded from checks, so text placed over it is not flagged.
- Review thresholds (`MIN_IMAGE_SHORT_SIDE` 300, `MAX_UPSCALE` 2, `MAX_ASPECT` 3) are first-pass values and have not been tuned on real scraped sites.
- Replace image, upload images, logo upload and remove, and "Add photos" are not yet covered by the browser test.
- Review is a studio flow. Preview placement is checked at the playhead only; other frames need scrubbing.
- The 1:1 on-screen outline scan issue from Phase 1 is still open.

**Phase 3 — saved projects (open items, added 2026-12-29)**
- Renders are very slow on this 2-vCPU sandbox: about 7 minutes for 5 s / 30 fps with little load and about 20 minutes under load. The default 7 s / 60 fps did not finish in 7 minutes and was stopped. Full-length renders are not measured to completion. Windows speed is unknown.
- One per-frame render timeout (Remotion: "waiting for the page to render the React component") under load, out of about six renders. The timeout is now 300 s. Not confirmed fixed.
- Each save copies all of a project's files. Projects that share files (for example, the same scraped photos) store separate copies. There is no de-duplication yet.
- Saved projects are stored per browser profile. Not verified in the Windows Tauri app.
- No project export or import file yet.
- The carousel test (`verify/carousel-test.mjs`) and the review flow (`verify/review-flow.mjs`) were not rerun after Phase 3 changes. Rerun before the next release.

**Phase 4 — reel cover (open items, added 2026-12-29)**
- "Use last render" after an in-app MP4 download is not browser-tested. The upload path is tested.
- The 6% crop-safe inset is a design guide. It is not checked against any platform's real profile-grid crop.
- Cover PNGs are not re-checked against the preview at other frames. Only frames at 2.00 s and 3.60 s were checked.

**Phase 5 — batch export (open items, added 2026-12-28)**
- Render time on this host depends heavily on load. A 9:16 render has been killed at the old 30-min limit under load. The limit is now 60 min. Full-length (7 s / 60 fps) renders are not measured.
- The batch renders formats one at a time. There is no parallel option.
- Browser permission for several downloads at once is not verified.
- Each format's layout has one checked frame. A full visual pass per format is not done.
- Windows (Tauri) is not verified.

**Phase 6 — templates and pack (open items, added 2026-12-28)**
- 15 typography animations are UNSUPPORTED (their element is not drawn: ticker, typewriter, underline, pill, stamp, swap, sweep, spine, serif-mono, stroke, scramble, index, italic, invert, heavy-thin). They play a plain fade. 16 more are PARTIAL (`ANIM_STATUS` in `src/scene/anim.ts` says what is missing). The picker now labels both groups (§9.11.2). The animations themselves are still not drawn. See `TEMPLATE_MATRIX.md`.
- The five typography fields are applied when a preset is chosen (§9.11.2). Typography status is 19 FULLY, 16 PARTIALLY, 15 UNSUPPORTED, and those counts follow motion status.
- 34 style templates use a layout the scene does not draw. They are mapped to the nearest drawn layout and are PARTIALLY SUPPORTED (§9.11.2).
- The new typography kinds were checked at unit level (`verify/anim-checks.mjs`, 21/21) and by 5 s clips. `compress` was confirmed on screen (the body line tracks from about 620 px to 533 px wide). `shake` was confirmed by a cut-free clip (§9.11.2). `neon` flicker is confirmed at 0–0.6 s and at 4.0–4.6 s in the end card (§9.11.2).
- Layout mapping and the five typography fields were decided by the user and applied (§9.11.2). The mapped looks have not been compared with the original designs.
- `packId` persistence in Template Maker's `localStorage` is not browser-tested (§9.11.1).
- `durationMs` and `easing` are checked by unit tests and one render, not frame by frame (§9.11.2).

**Phase 7 — render history (open items, added 2026-12-28)**
- History is per browser profile (IndexedDB). Clearing site data removes it. The MP4s in `out/` are not deleted by the app and have no cleanup yet.
- Retry needs the same render inputs and a new approval after a reload. An unsaved project loses its state on reload, so its failed renders cannot be retried. Save the project first.
- A real Remotion failure is tested (`verify/remotion-failure.mjs`, §9.12). The browser flow for that failure (the record in the panel, retry from it) has not been run separately; the injected-500 browser test covers the same HTTP path.
- The "lost" state (still running after 65 minutes) is not tested. Neither is a server restart during a render.
- Download location is the browser's own download folder. The app does not record it.
- Windows: not tested.

**Gaps verification open items (added 2026-12-30)**
- The ticker is checked for motion only (best shift −189 px, residual 15.6). A clean loop has not been measured.
- Audio mixing is not tested. The renders had no audio input.
- The 7 s / 60 fps visual check for presets other than 9:16 is stream-level only.
- Carousel motion needs a design review on a real panorama before acceptance.

**Carousel regression and Clear All (2026-12-30, after the motion change)**
- `verify/carousel-test.mjs`: 10/10 templates render, no JS errors, no stretch at all five formats, 5 ZIP exports. Results: `verify/results/carousel-test-after-motion.json`.
- `verify/carousel-gate-clear.mjs`: 5/5. Results: `verify/results/carousel-gate-clear-after-motion.txt`.
- `verify/format-flow.mjs`: 26/26 (about 19 min under load). Results: `verify/results/format-flow-after-carousel.txt`.
- Clear All did not empty the hidden file inputs, so the old panorama stayed in the input. Found by the new check `verify/carousel-clear-panorama.mjs`. Fixed in `src/App.tsx` `handleClearAll` (backup `backups/phase8/App.before-clear-inputs.tsx`). After the fix the panorama is gone, and the check passes (`verify/results/carousel-clear-panorama.json`, screenshot `carousel-clear-panorama-after.png`).
- Carousel-test previously checked only that a file input exists. Its `panoramaSrc` field is a weak check and should be read with that in mind.
- Still open: user review of the five carousel motions (MP4s above).
