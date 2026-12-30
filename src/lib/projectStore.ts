// Saved projects in IndexedDB (Phase 3).
//
// A project stores everything needed to reopen, edit and re-render without scraping again:
// URL, scrape result, copy, style and typography choices, FX, carousel settings, output settings
// and every file (images, logo, panorama, carousel files, audio). Files live in an assets store as
// Blobs, so a saved project does not depend on session-only blob: URLs.
//
// Approval is not stored. Reopening a project requires a fresh approval, because the approved
// fingerprint covered the previous asset URLs.

import type { SlideCopy } from './carouselRender';
import { creativeFingerprint } from './review';
import type { CoverValue } from './cover';
import type { Framing } from '../scene/KirkyScene';
import { ASSETS, PROJECTS, run } from './db';

export { PROJECTS, ASSETS };

export const PROJECT_KIND = 'kirkyboy-project';
export const PROJECT_SCHEMA = 1;
const ASSET_PREFIX = 'asset:';

export interface ProjectState {
  url: string;
  activeSite: string;
  brandName: string;
  headline: string;
  shout: string;
  ctaText: string;
  presetId: string;
  duration: number;
  studioFps: 24 | 30 | 60;
  toggles: {
    showSafe: boolean;
    showCrop: boolean;
    showText: boolean;
    showBrandName: boolean;
    showShout: boolean;
    showHeadline: boolean;
    showCta: boolean;
    showLogo: boolean;
  };
  styleTemplateId: string;
  fontFamily: string;
  fontWeight: number;
  fontScale: number;
  textAnim: string;
  /** Typography preset id chosen in the picker ('' or absent = none). */
  typoPresetId?: string;
  activeFxIds: string[];
  images: string[];
  scrapedImages: string[];
  logoUrl: string;
  audioUrl: string | null;
  audioName: string;
  carousel: {
    source: 'panorama' | 'images';
    panoramaUrl: string;
    files: string[];
    slideCount: number;
    formatId: string;
    templateId: string;
    slideTexts: SlideCopy[];
  };
  /** Reel cover frame (Phase 4). Optional in schema 1: records saved before Phase 4 have none. */
  cover?: CoverValue | null;
  /** Per-format framing (Phase 5). Optional: records saved before Phase 5 get {}. */
  framing?: Record<string, Framing>;
  /** Formats selected for batch export (Phase 5). */
  batchIds?: string[];
}

export interface ProjectRecord {
  kind: typeof PROJECT_KIND;
  schema: number;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  state: ProjectState;
}

interface AssetRecord {
  id: string;
  blob: Blob;
  name: string;
  type: string;
  size: number;
  createdAt: number;
}

export class InvalidProjectError extends Error {}

export function newProjectId(): string {
  return `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Validate a stored or imported record. Rejects unknown kinds and newer schemas. */
export function parseProjectRecord(raw: unknown): ProjectRecord {
  const r = raw as Partial<ProjectRecord> | null;
  if (!r || typeof r !== 'object') throw new InvalidProjectError('Not a project record.');
  if (r.kind !== PROJECT_KIND) throw new InvalidProjectError(`Unknown record kind "${String(r.kind)}".`);
  if (typeof r.schema !== 'number' || r.schema > PROJECT_SCHEMA) {
    throw new InvalidProjectError(`Project schema ${String(r.schema)} is newer than this app supports (${PROJECT_SCHEMA}).`);
  }
  if (typeof r.id !== 'string' || !r.id) throw new InvalidProjectError('Project has no id.');
  if (typeof r.name !== 'string') throw new InvalidProjectError('Project has no name.');
  const s = r.state as Partial<ProjectState> | undefined;
  if (!s || typeof s !== 'object') throw new InvalidProjectError('Project has no state.');
  for (const key of ['images', 'scrapedImages', 'activeFxIds'] as const) {
    if (!Array.isArray(s[key])) throw new InvalidProjectError(`Project field "${key}" must be a list.`);
  }
  if (!s.carousel || !Array.isArray(s.carousel.files)) throw new InvalidProjectError('Project carousel settings are missing.');
  // schema 1 is the only version; add migrations here when schema 2 exists. Records saved before Phase 4 get cover: null.
  return { ...(r as ProjectRecord), state: { ...s, cover: s.cover ?? null, framing: s.framing ?? {}, batchIds: s.batchIds ?? ['9:16'] } as ProjectState };
}

/** Valid projects, newest first. Invalid or newer-schema records are skipped, not shown. */
export async function listProjects(): Promise<ProjectRecord[]> {
  const all = await run<unknown[]>(PROJECTS, 'readonly', (s) => s.getAll());
  const valid: ProjectRecord[] = [];
  for (const raw of all) {
    try {
      valid.push(parseProjectRecord(raw));
    } catch {
      // Skipped on purpose: see the verification notes in PROJECT.md §9.8.
    }
  }
  return valid.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getProject(id: string): Promise<ProjectRecord | undefined> {
  const raw = await run<unknown>(PROJECTS, 'readonly', (s) => s.get(id));
  return raw ? parseProjectRecord(raw) : undefined;
}

export async function putProject(record: ProjectRecord): Promise<void> {
  await run(PROJECTS, 'readwrite', (s) => s.put(record));
}

export async function putAsset(blob: Blob, name: string): Promise<string> {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const rec: AssetRecord = { id, blob, name, type: blob.type, size: blob.size, createdAt: Date.now() };
  await run(ASSETS, 'readwrite', (s) => s.put(rec));
  return id;
}

async function getAssetBlob(id: string): Promise<Blob | undefined> {
  const rec = await run<AssetRecord | undefined>(ASSETS, 'readonly', (s) => s.get(id));
  return rec?.blob;
}

function stateRefs(state: ProjectState): string[] {
  const values: string[] = [
    ...state.images,
    ...state.scrapedImages,
    ...state.carousel.files,
    state.logoUrl,
    state.carousel.panoramaUrl,
    state.audioUrl ?? '',
    state.cover?.url ?? '',
  ];
  return values.filter((v) => v.startsWith(ASSET_PREFIX)).map((v) => v.slice(ASSET_PREFIX.length));
}

/** Delete assets that no saved project references. Called after every save and delete. */
export async function collectAssets(): Promise<number> {
  const records = await listProjects();
  const used = new Set<string>();
  records.forEach((r) => stateRefs(r.state).forEach((id) => used.add(id)));
  const keys = await run<IDBValidKey[]>(ASSETS, 'readonly', (s) => s.getAllKeys());
  let removed = 0;
  for (const key of keys) {
    if (!used.has(String(key))) {
      await run(ASSETS, 'readwrite', (s) => s.delete(key));
      removed += 1;
    }
  }
  return removed;
}

export async function deleteProject(id: string): Promise<void> {
  await run(PROJECTS, 'readwrite', (s) => s.delete(id));
  await collectAssets();
}

/**
 * Convert a session URL into a stored reference.
 * blob: and same-origin paths are copied into the assets store. Remote URLs are kept as text.
 * Throws if a blob: URL is no longer readable (for example after a page reload).
 */
export async function persistUrl(url: string, cache: Map<string, string>): Promise<string> {
  if (!url || url.startsWith(ASSET_PREFIX)) return url;
  const hit = cache.get(url);
  if (hit) return hit;
  let ref = url;
  if (url.startsWith('blob:') || url.startsWith('/')) {
    let blob: Blob;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(String(res.status));
      blob = await res.blob();
    } catch {
      throw new Error(
        url.startsWith('blob:')
          ? 'A file uploaded in this session is no longer readable. Upload it again, then save.'
          : `Could not read ${url}.`,
      );
    }
    const name = url.startsWith('blob:') ? 'upload' : url.split('/').pop() || 'file';
    ref = `${ASSET_PREFIX}${await putAsset(blob, name)}`;
  }
  cache.set(url, ref);
  return ref;
}

/** Turn a stored reference back into a usable URL. Assets become object URLs. */
export async function resolveUrl(ref: string, cache: Map<string, string>): Promise<string> {
  if (!ref || !ref.startsWith(ASSET_PREFIX)) return ref;
  const hit = cache.get(ref);
  if (hit) return hit;
  const blob = await getAssetBlob(ref.slice(ASSET_PREFIX.length));
  if (!blob) throw new Error('A saved file is missing from storage. Re-upload it and save again.');
  const url = URL.createObjectURL(blob);
  cache.set(ref, url);
  return url;
}

export async function requestDurableStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

/** Every file reference in a project state (blob:, /path or asset:), without duplicates. */
export function fileUrlsOf(s: ProjectState): string[] {
  const all = [...s.images, ...s.scrapedImages, ...s.carousel.files, s.logoUrl, s.carousel.panoramaUrl, s.audioUrl ?? '', s.cover?.url ?? ''];
  return [...new Set(all.filter(Boolean))];
}

/** Rewrite every file reference with `m`. Other fields are unchanged and keep their key order. */
export function mapFileUrls(s: ProjectState, m: (u: string) => string): ProjectState {
  const mm = (u: string) => (u ? m(u) : u);
  return {
    ...s,
    images: s.images.map(mm),
    scrapedImages: s.scrapedImages.map(mm),
    logoUrl: mm(s.logoUrl),
    audioUrl: s.audioUrl ? mm(s.audioUrl) : null,
    carousel: { ...s.carousel, panoramaUrl: mm(s.carousel.panoramaUrl), files: s.carousel.files.map(mm) },
    cover: s.cover ? { ...s.cover, url: mm(s.cover.url) } : null,
  };
}

/** Fingerprint of a project state (after file URLs are mapped to stored references). */
export function creativeProjectFp(s: ProjectState): string {
  return creativeFingerprint(s);
}
