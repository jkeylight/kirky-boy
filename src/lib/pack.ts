import type { StyleTemplate, TemplateCategory, TypographyTemplate } from './templates';
import type { FxInstance } from '../scene/fx';

export const PACK_KIND = 'kirkyboy-template-pack';
export const PACK_VERSION = 1;

const STORAGE_STYLES = 'kirkyboy.installedStyles';
const STORAGE_TYPOGRAPHY = 'kirkyboy.installedTypography';
const STORAGE_FX = 'kirkyboy.installedFx';
const STORAGE_ACTIVE_FX = 'kirkyboy.activeFx';

export interface PackStyle {
  id: string;
  name: string;
  family: string;
  description: string;
  layout: string;
  bg: string;
  fg: string;
  accent: string;
  letterSpacing: string;
  uppercase: boolean;
  scrimOpacity: number;
  imageFilter: string;
  cutSpeed: 'fast' | 'medium' | 'slow';
  motion: string;
}

export interface PackTypography {
  id: string;
  name: string;
  family: string;
  description: string;
  animation: string;
  fontFamily: string;
  fontWeight: number;
  scale: number;
  lineHeight: number;
  letterSpacing: string;
  uppercase: boolean;
  durationMs: number;
  easing: string;
}

export interface KirkyboyPack {
  kind: string;
  version: number;
  /** Optional pack identity (PACK_SPEC §1). Stable across re-exports of the same library. */
  packId?: string;
  /** Optional content hash over style, typography and cinematic (PACK_SPEC §1). Checked when present. */
  packHash?: string;
  exportedAt: string;
  style: PackStyle[];
  typography: PackTypography[];
  /** Cinematic FX (Template Maker). Optional for backward compatibility with v1 packs. */
  cinematic?: unknown[];
}

export class InvalidPackError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidPackError';
  }
}

export function parsePack(json: string): KirkyboyPack {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new InvalidPackError('File is not valid JSON.');
  }
  const pack = data as Partial<KirkyboyPack>;
  if (!pack || pack.kind !== PACK_KIND) {
    throw new InvalidPackError(`Not a Kirkyboy pack (expected kind "${PACK_KIND}").`);
  }
  if (pack.version !== PACK_VERSION) {
    throw new InvalidPackError(
      `Unsupported pack version "${String(pack.version)}" (expected ${PACK_VERSION}).`
    );
  }
  if (!Array.isArray(pack.style) || !Array.isArray(pack.typography)) {
    throw new InvalidPackError('Pack is missing the "style" or "typography" array.');
  }
  // Each entry needs a string id and name (same rule as Template Maker's parsePack, brief §8).
  for (const key of ['style', 'typography'] as const) {
    for (const item of pack[key] as unknown[]) {
      const r = item as { id?: unknown; name?: unknown } | null;
      if (!r || typeof r !== 'object' || typeof r.id !== 'string' || typeof r.name !== 'string') {
        throw new InvalidPackError(`A "${key}" entry is missing a string id/name.`);
      }
    }
  }
  if (pack.cinematic !== undefined && !Array.isArray(pack.cinematic)) {
    throw new InvalidPackError('Pack "cinematic" must be an array when present.');
  }
  if (pack.packId !== undefined && (typeof pack.packId !== 'string' || !PACK_ID_RE.test(pack.packId))) {
    throw new InvalidPackError('Pack "packId" must be a lowercase slug (a-z, 0-9, ".", "_", "-"; 3–64 characters).');
  }
  if (pack.packHash !== undefined) {
    if (typeof pack.packHash !== 'string' || !PACK_HASH_RE.test(pack.packHash)) {
      throw new InvalidPackError('Pack "packHash" must be 16 lowercase hex characters.');
    }
    if (packContentHash(pack as KirkyboyPack) !== pack.packHash) {
      throw new InvalidPackError('Pack "packHash" does not match the pack contents (file edited or damaged).');
    }
  }
  return pack as KirkyboyPack;
}

/** Stable JSON: sorted keys, no whitespace, `undefined` keys dropped (as JSON.stringify does). */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? 'null' : stableStringify(v))).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .filter((k) => record[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stableStringify(record[k])}`)
    .join(',')}}`;
}

/**
 * 64-bit content hash (PACK_SPEC §6): two independent 32-bit lanes over the stable JSON string,
 * written as 16 lowercase hex characters. Lane A is FNV-1a; lane B is a murmur-style mix.
 */
export function hashContent(value: unknown): string {
  const str = stableStringify(value);
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x85ebca6b);
    b ^= b >>> 13;
  }
  b = Math.imul(b ^ (b >>> 16), 0xc2b2ae35);
  b ^= b >>> 15;
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

/** Pack identity (PACK_SPEC §1, v1.1 additive): lowercase slug. */
export const PACK_ID_RE = /^[a-z0-9][a-z0-9._-]{2,63}$/;
/** Pack content hash (PACK_SPEC §1): 16 lowercase hex characters. */
export const PACK_HASH_RE = /^[0-9a-f]{16}$/;

/** Hash over style, typography and cinematic arrays, ids included. `exportedAt` is excluded. */
export function packContentHash(pack: { style: unknown[]; typography: unknown[]; cinematic?: unknown[] }): string {
  return hashContent({ style: pack.style, typography: pack.typography, cinematic: pack.cinematic ?? [] });
}

const FAMILY_TO_CATEGORY: Record<string, TemplateCategory> = {
  'Fast Hook & Strobe': 'Fast Hook',
  'Editorial & Luxury': 'Editorial / Luxury',
  'Kinetic & Motion': 'Kinetic Type',
  'Split & Geometry': 'Collage / Grid',
  'Grid & Collage': 'Collage / Grid',
  'Minimal & Clean': 'Minimal',
  'Social & Reels Native': 'Social / CTA',
  'Film & Analog': 'Social / CTA',
  'Glitch & Cyber': 'Fast Hook',
  'Showcase & UI': 'Social / CTA',
};

export function toAppStyle(t: PackStyle): StyleTemplate {
  return {
    id: t.id,
    name: t.name,
    category: FAMILY_TO_CATEGORY[t.family] ?? 'Fast Hook',
    description: t.description,
    layout: t.layout as StyleTemplate['layout'],
    bg: t.bg,
    fg: t.fg,
    letterSpacing: t.letterSpacing,
    uppercase: t.uppercase,
    scrimOpacity: t.scrimOpacity,
    imageFilter: t.imageFilter,
    cutSpeed: t.cutSpeed,
    accent: t.accent,
    motion: t.motion,
    family: t.family,
  };
}

export interface MergeResult<T> {
  merged: T[];
  added: number;
  skipped: number;
}

/** Merge incoming templates into an existing list — duplicates are skipped, never overwritten. */
export function mergeTemplates<T extends { id: string }>(
  incoming: T[],
  existing: T[],
  toKey: (t: T) => unknown = (t) => t
): MergeResult<T> {
  const merged = [...existing];
  const ids = new Set(merged.map((t) => t.id));
  const hashes = new Set(
    merged.map((t) => hashContent({ ...(toKey(t) as object), id: undefined }))
  );
  let added = 0;
  let skipped = 0;
  for (const item of incoming) {
    if (ids.has(item.id)) {
      skipped++;
      continue;
    }
    const hash = hashContent({ ...(toKey(item) as object), id: undefined });
    if (hashes.has(hash)) {
      skipped++;
      continue;
    }
    merged.push(item);
    ids.add(item.id);
    hashes.add(hash);
    added++;
  }
  return { merged, added, skipped };
}

export function loadInstalledStyles(): StyleTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_STYLES);
    return raw ? (JSON.parse(raw) as StyleTemplate[]) : [];
  } catch {
    return [];
  }
}

export function loadInstalledTypography(): TypographyTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_TYPOGRAPHY);
    return raw ? (JSON.parse(raw) as TypographyTemplate[]) : [];
  } catch {
    return [];
  }
}

export function saveInstalledStyles(styles: StyleTemplate[]): void {
  try {
    localStorage.setItem(STORAGE_STYLES, JSON.stringify(styles));
  } catch {
    /* storage unavailable */
  }
}

export function saveInstalledTypography(items: TypographyTemplate[]): void {
  try {
    localStorage.setItem(STORAGE_TYPOGRAPHY, JSON.stringify(items));
  } catch {
    /* storage unavailable */
  }
}

/** Validate one cinematic FX entry from a pack. Returns null for malformed entries (skipped, not fatal). */
export function toAppFx(raw: unknown): FxInstance | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id.startsWith('fx/')) return null;
  if (typeof r.name !== 'string' || typeof r.category !== 'string') return null;
  const params = r.params && typeof r.params === 'object' ? (r.params as Record<string, number | string | boolean>) : {};
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    description: typeof r.description === 'string' ? r.description : undefined,
    params,
  };
}

export function loadInstalledFx(): FxInstance[] {
  try {
    const raw = localStorage.getItem(STORAGE_FX);
    return raw ? (JSON.parse(raw) as FxInstance[]) : [];
  } catch {
    return [];
  }
}

export function saveInstalledFx(items: FxInstance[]): void {
  try {
    localStorage.setItem(STORAGE_FX, JSON.stringify(items));
  } catch {
    /* storage unavailable */
  }
}

export function loadActiveFxIds(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_ACTIVE_FX);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function saveActiveFxIds(ids: string[]): void {
  try {
    localStorage.setItem(STORAGE_ACTIVE_FX, JSON.stringify(ids));
  } catch {
    /* storage unavailable */
  }
}
