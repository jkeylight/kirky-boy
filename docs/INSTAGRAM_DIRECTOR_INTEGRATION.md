# Instagram Director handoff integration

## Contract
Kirkyboy accepts the portable Instagram Director handoff with `schema_version: "1.0"`.
The authoritative contract is `schemas/instagram-director-handoff.schema.json`.

## Mapping
- `project.brand_name` -> Studio brand-name copy field.
- `project.source_url` -> source URL; hostname may populate the active-site label.
- `project.campaign_name` -> campaign/project label.
- `project.creative_direction`, `brand_voice`, `content_pillars`, `source_notes` -> retained creative brief metadata.
- `assets[].canvas` -> match against existing PRESETS by exact width and height. Never create or replace a preset from an import.
- `assets[].caption` and `cta` -> copy suggestions; user chooses which asset/copy to apply.
- `assets[].frames[]` -> ordered storyboard data, including exact on-screen text, timing, composition, lighting, camera, motion, audio and generation prompts.
- `assets[].accessibility` and `interaction` -> retained production metadata.
- `renderer_notes` -> handoff notes for the renderer.

## Renderer boundary
The current `KirkyScene` is a continuous, progress-driven single-scene renderer. It must not be treated as a frame-sequence renderer by stuffing all storyboard text into the four existing copy fields. Reels and Story sequences require a dedicated shot/timeline renderer extension. Carousel handoffs should feed the existing Carousel slide workflow. Until those renderer extensions exist, the adapter retains all frame data and emits explicit warnings.

## Non-destructive rules
1. Parse and validate before touching editor state.
2. Import creates a new draft; it must not mutate an already-open saved project.
3. Never overwrite built-in `STYLE_TEMPLATES`, `TYPOGRAPHY_TEMPLATES`, `PRESETS`, carousel templates, or FX.
4. Do not mark imported work approved. The existing Review stage and fingerprint approval gate remain mandatory.
5. Use the existing preview and export pipeline after an explicit user apply/approval action.
6. Persist the original handoff (or the full normalized plan) as optional project metadata so no storyboard fields are lost.

## Current import UI
`src/instagram-director/InstagramDirectorPanel.tsx` provides the toolbar-launched JSON import panel. It validates the file through the pure adapter, lets the user select an asset, and displays ordered storyboard frames and production notes. Applying an asset updates Studio brand/copy and selects a preset only when canvas dimensions exactly match an existing preset. It clears prior approval fingerprints so the imported creative must pass Review again.

The current UI includes a dedicated Reel/Story shot timeline. Each storyboard frame is assigned a time window, can be selected directly in the timeline strip, and is rendered by the same `DirectorTimelineScene` in the live preview and Remotion export. The renderer displays the shot's on-screen text, visual direction, purpose, and available camera/lighting/composition/typography notes. The current handoff schema carries descriptive art direction rather than generated media URLs, so this stage renders a designed typographic storyboard treatment; it does not synthesize or attach finished photographic/video assets. The selected handoff is not yet persisted as a full storyboard object in saved projects.

## Code
`src/lib/instagramDirector.ts` contains the pure validator and mapper. It deliberately has no React, DOM, storage, or renderer dependency so it can be unit-tested independently.
