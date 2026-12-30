# Kirkyboy Studio

Launch video studio built with **React + TypeScript + Vite**, a local **Node scraper & Remotion export API**, and a **Windows-only Tauri v2** desktop wrapper.

## Features
- **Live Website URL Scraping (`server.mjs`):** Extracts brand name, headline, hook copy, and real high-res images (including Next.js `/_next/image` unwrapping).
- **12 Style Templates (6 categories)** with animated preview thumbnails, RGB glitch, and kinetic ticker tape.
- **6 Output Size Presets:** `9:16` Reels/Stories, `4:5` IG Feed, `1:1` Square, `3:4` Profile Cover, `16:9` Landscape/X, `21:9` Ultrawide — with toggleable Instagram safe-zone & `3:4` grid-crop overlays.
- **Typography Controls:** Font family, weight (`400 / 600 / 800`), scale (`0.75×–1.40×`), and **6 text animations** (*None*, *Fade Rise*, *Punch*, *Tracking*, *Glitch RGB*, *Float*).
- **Individual Text Toggles:** Turn Brand Name, Hook, Headline, CTA/Domain/Ticker, or Logo on/off independently (plus master toggle).
- **Speed, FPS & Duration:** `0.5×–2×` playback speed, `24 / 30 / 60 fps`, `5s–30s` duration with live frame count.
- **Offline Custom Assets:** Upload custom logo, multiple photos, and `.mp3`/`.wav` audio with inline preview player.
- **Full-Screen Capture Tab:** 7 viewport presets (Desktop, Laptop, Mobile, IG `9:16`, `4:5`, `1:1`, `3:4`), Image Snip / Video Scroll (`24 / 30 / 60 fps`).
- **One-Click `Export .mp4` & `Clear All`.**

## Run Locally
```bash
# Terminal 1 — API server (scraper + Remotion export)
node server.mjs

# Terminal 2 — Studio UI
npm run dev
```

## Build Windows Installer (`.exe` / `.msi`)
Requires Rust + WebView2 + Tauri CLI on Windows:
```bash
cargo tauri build
```
Output targets are locked to `["nsis", "msi"]` in `src-tauri/tauri.conf.json`.
