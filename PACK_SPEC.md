# Kirkyboy template pack specification (shared)

**Authoritative spec for the pack format.** Template Maker writes packs and Kirkyboy Studio reads them. Both apps must follow this file. If the two apps disagree, this file wins and the app with the disagreement is the one to fix. Keep this file in the Kirkyboy repo (`PACK_SPEC.md`). Template Maker's `PROJECT.md` points here and must not define its own format.

Status: **version 1**, with the additive v1.1 fields `packId` and `packHash` (§1). Both apps implement everything in this file. Nothing is marked *Planned*.

## 1. Identity and version

| Field | Required | Rule |
|---|---|---|
| `kind` | yes | Exactly `"kirkyboy-template-pack"`. Anything else is rejected. |
| `version` | yes | Exactly `1`. Any other value is rejected (see §8). |
| `exportedAt` | yes (Template Maker writes it) | ISO-8601 string. Informational. Not used for dedupe. |
| `style` | yes | Array of style templates (§3). May be empty. |
| `typography` | yes | Array of typography templates (§4). May be empty. |
| `cinematic` | Template Maker: yes. Kirkyboy: optional | Array of cinematic FX (§5). A missing array in a v1 pack is accepted by Kirkyboy for backward compatibility. |

Optional v1.1 fields (additive, still version 1; both apps implement them):

| Field | Required | Rule |
|---|---|---|
| `packId` | no | Lowercase slug, `^[a-z0-9][a-z0-9._-]{2,63}$`. Identifies a pack library. Template Maker creates one per library (kept in `localStorage` under `templatemaker.packId`), so re-exports carry the same id. A pack with a malformed `packId` is rejected. |
| `packHash` | no | 16 lowercase hex characters: `hashContent({ style, typography, cinematic })` over the arrays as written, ids included. `exportedAt` and `packId` are not hashed. When present, a reader recomputes it and **rejects the pack on mismatch** (the file was edited or damaged). Template Maker writes it in `serializePack`, from the arrays it actually writes, so style-only and typography-only exports carry their own hash. |

Packs without these fields stay valid. `packId` is an identity label, not an access control. `packHash` detects accidental edits. It does not prove who made the file.

## 2. Unique identifiers

- Every style, typography and FX entry has an `id` string that is unique **within its registry**.
- Style ids start with `style/`. Typography ids start with `type/`. FX ids start with `fx/`. Kirkyboy rejects FX entries whose id does not start with `fx/`.
- An id is the identity of an entry. Two entries with the same id are duplicates, even if their content differs.

## 3. Style schema

Required fields: `id`, `name` (strings). Other fields as in Template Maker `StyleTemplate`:
`family`, `description`, `layout`, `bg`, `fg`, `accent`, `letterSpacing`, `uppercase` (bool), `scrimOpacity` (number), `imageFilter` (string), `cutSpeed` (`fast` | `medium` | `slow`), `motion` (string).

Which fields the render uses is recorded in `TEMPLATE_MATRIX.md`. Fields that only affect previews or labels (`motion`, `accent`, `family`) do not change a template's status.

**Layouts.** A `layout` that Kirkyboy does not draw is mapped to the nearest drawn layout by `LAYOUT_ALIAS` in `src/scene/KirkyScene.tsx` (34 entries). Such a template is PARTIALLY SUPPORTED and its row names the layout it is drawn as. A layout with no entry in either table falls back to `editorial-kenburns` and is UNSUPPORTED.

## 4. Typography schema

Required fields: `id`, `name` (strings). Other fields: `family`, `description`, `animation`, `fontFamily`, `fontWeight`, `scale`, `lineHeight`, `letterSpacing`, `uppercase` (bool), `durationMs`, `easing`.

Kirkyboy applies `fontFamily`, `fontWeight`, `scale` and `animation` from the chosen preset, as before. When a preset is chosen it also applies the other five fields (Phase 6 follow-up, 2026-12-28):

- `lineHeight`: the headline line height (the default is the original value when no preset is chosen).
- `letterSpacing`: the headline and the big title letter spacing. The animation's own tracking (if it has one) still wins while it runs.
- `uppercase`: the headline is set to upper case when true, and to normal case when false.
- `durationMs`: the animation clock runs at `1000 / durationMs` of real time. A larger value slows the motion. Absent or 0 = native speed.
- `easing`: the curve for one-shot entrances. Accepted: `linear`, `ease-in`, `ease-out`, `ease-in-out`, `steps(n)`, `cubic-bezier(x1,y1,x2,y2)`. Any other string uses the original ease-out.

Without a preset, the render is unchanged from before. Templates that set the five fields are FULLY SUPPORTED on those fields. The motion status (see `ANIM_STATUS`) still decides whether a template is FULLY or PARTIALLY or UNSUPPORTED as a whole. An `animation` value that is not in Kirkyboy's animation map (`ANIM_KIND`) falls back to `fade`. Animation names listed in `ANIM_STATUS` (`src/scene/anim.ts`) are PARTIAL or UNSUPPORTED, with the missing behaviour written in the note. The matrix reads both tables.

## 5. Cinematic FX schema

Each entry: `id` (starts with `fx/`), `name`, `category` (`camera` | `transition` | `texture` | `grade` | `framing` | `sync`), `description`, `params` (object of string, number or boolean values).

Support is decided by Kirkyboy's `FX_SUPPORT` table, not by the pack: `export` (rendered in the MP4), `preview-only`, or `unsupported` (listed in the panel as "Not rendered"). An id that is not in the table is treated as `unsupported`. Packs never change support on their own.

## 6. Content-hash rules (dedupe)

- **Stable JSON:** object keys sorted at every level, arrays in order, no whitespace. Object keys whose value is `undefined` are dropped (as `JSON.stringify` does). An `undefined` array item is written as `null`.
- **`hashContent(value)` (v1.1):** 64-bit, written as 16 lowercase hex characters. It is two independent 32-bit lanes over the stable JSON string. Lane A is FNV-1a (offset `0x811c9dc5`, prime `0x01000193`). Lane B starts at `0x9e3779b9`, and each character does `b = imul(b ^ c, 0x85ebca6b); b ^= b >>> 13`. A final mix runs `b = imul(b ^ (b >>> 16), 0xc2b2ae35); b ^= b >>> 15`. Output is lane A then lane B.
- **Test vector:** `hashContent({"a":1,"b":[2]})` = `85e105992f57e730`. Both apps must produce this. Checked by `verify/pack-checks.mjs`, `verify/pack-cross-app.mjs` and `scripts/verify.ts` (Template Maker). An independent Python implementation of this section also gives the same value.
- **Dedupe:** for dedupe, the `id` field is **excluded** from the hash. A renamed copy with the same content is a duplicate.
- Two entries with the same id are duplicates. Two entries with different ids and the same content hash are duplicates.
- **Limit:** this is a non-cryptographic hash. Collisions are very unlikely at pack sizes in use (about 130 entries), but they are not impossible. Dedupe is not a security check. Use SHA-256 if packs ever need to be checked against forgery.
- **Previous version:** before v1.1 the hash was 32-bit FNV-1a (8 hex characters). Nothing stored the old hashes (they are computed on each import), so no data needs migrating. Dedupe results are the same, apart from the collision risk the new hash removes.

## 7. Validation (what a reader must check)

A reader **rejects the whole pack** (nothing is installed) when:
1. The text is not valid JSON.
2. `kind` is not `"kirkyboy-template-pack"`.
3. `version` is not `1`.
4. `style` or `typography` is missing or not an array. `cinematic`, when present, must be an array.
5. An entry in `style` or `typography` is not an object, or its `id` or `name` is not a string.
6. (v1.1) `packId` is present and does not match the slug rule in §1.
7. (v1.1) `packHash` is present and is not 16 lowercase hex characters, or it does not match the recomputed hash of `style`, `typography` and `cinematic`.

A reader **skips one entry** (the rest of the pack is installed) when an entry has a duplicate id or duplicate content. It reports the skip. It **never overwrites** an installed entry.

An FX entry that fails the FX checks (not an object, id not starting with `fx/`, `name` or `category` not a string) is skipped, not fatal.

Kirkyboy's validation: `src/lib/pack.ts` `parsePack`. Template Maker's: `src/lib/pack.ts` `parsePack`. Tests: `verify/pack-checks.mjs` (Kirkyboy, 34 checks), `verify/pack-cross-app.mjs` (Template Maker's export read by Kirkyboy's parser, including a tampered file), and `scripts/verify.ts` (Template Maker: invalid pack, tampered pack, hash vector).

## 8. Compatibility and migration policy

- **Same version (1):** always readable by both apps.
- **Additive changes stay at version 1:** new optional fields may be added. Readers ignore fields they do not know. Old packs stay valid, and missing optional fields get defaults (for example, `cinematic` missing → no FX).
- **Breaking changes bump `version`:** a reader rejects a version it does not know. It does not guess.
- **Migration:** when version 2 is introduced, add a `migratePack(from, to)` function in Kirkyboy's `pack.ts` and the matching one in Template Maker. Both must produce the same output for the same input. Add a test to `verify/pack-checks.mjs` before the new version is released. Keep version 1 readers working for at least one release.
- **Installed packs:** an installed pack is never removed or rewritten by an app update. Migration runs on import, not in place.

## 9. Known gaps (as implemented)

- Template Maker requires `cinematic`; Kirkyboy accepts its absence. Both are allowed by this spec.
- `packId` persistence in Template Maker's `localStorage` is not browser-tested (the Node verify cannot reach `localStorage`). The export code path is tested.
- Kirkyboy stores installed styles and typography in `localStorage` and installed FX there too. Saved projects use IndexedDB. Install, dedupe, rejection and persistence across a browser restart are tested by `verify/fx-persistence.mjs` (Chromium, two launches on one profile). A real OS restart of the browser is not tested.
- Kirkyboy's picker lists the built-in typography (6) and style (17) templates with the imported ones. Imported entries whose id matches a built-in are skipped (`verify/pack-checks.mjs`). The two apps keep separate built-in lists because their ids do not overlap.
- Typography presets apply the five extra fields (§4). Their effect on the headline is checked in `verify/preset-render.mjs` (a rendered clip) and `verify/typography-picker.mjs` (the browser).
- Layouts not drawn by Kirkyboy use the nearest drawn layout (§3). That is a visual approximation, not the layout as designed.
- The picker marks typography motions that are PARTIAL or UNSUPPORTED (labels only; the motion itself is as described in §4 and `ANIM_STATUS`).
