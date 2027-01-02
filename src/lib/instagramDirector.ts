/**
 * Instagram Director -> Kirkyboy Studio adapter.
 *
 * This module is deliberately pure: it validates and maps the portable handoff
 * without changing editor state, templates, presets, approvals, or export jobs.
 * The caller decides when to apply the returned plan.
 */

export type DirectorAssetType = 'feed_image' | 'carousel' | 'reel' | 'story_sequence';

export interface DirectorFrame {
  index: number;
  start_seconds?: number | null;
  duration_seconds?: number | null;
  purpose: string;
  visual: string;
  composition?: string | null;
  lighting?: string | null;
  camera?: string | null;
  on_screen_text: string;
  typography?: string | null;
  color?: string | null;
  motion?: string | null;
  audio?: string | null;
  generation_prompt?: string | null;
  negative_prompt?: string | null;
  source_claim_refs?: string[];
}

export interface DirectorAsset {
  id: string;
  type: DirectorAssetType;
  source_concept_id?: string | null;
  objective: string;
  caption?: string | null;
  cta?: string | null;
  canvas: { width: number; height: number; ratio: string; preview_crop?: string | null };
  export?: { format?: string | null; duration_seconds?: number | null; fps?: number | null; filename?: string | null };
  frames: DirectorFrame[];
  accessibility?: { alt_text?: string | null; captions_required?: boolean; subtitle_notes?: string | null };
  interaction?: { sticker_type?: string; prompt?: string; placement?: string | null } | null;
}

export interface InstagramDirectorHandoff {
  schema_version: '1.0';
  project: {
    brand_name: string;
    source_url: string | null;
    campaign_name?: string | null;
    creative_direction: string;
    brand_voice?: string[];
    content_pillars?: string[];
    source_notes?: string[];
  };
  assets: DirectorAsset[];
  renderer_notes?: string[];
}

export interface StudioFormat {
  id: '9:16' | '4:5' | '1:1' | '3:4' | '16:9' | '21:9';
  width: number;
  height: number;
}

export interface DirectorImportPlan {
  source: 'instagram-director';
  schemaVersion: '1.0';
  project: InstagramDirectorHandoff['project'];
  brandName: string;
  sourceUrl: string;
  activeSite: string;
  campaignName: string;
  creativeDirection: string;
  suggestedFormat: StudioFormat | null;
  assets: DirectorAsset[];
  rendererNotes: string[];
  warnings: string[];
}

const FORMATS: StudioFormat[] = [
  { id: '9:16', width: 1080, height: 1920 },
  { id: '4:5', width: 1080, height: 1350 },
  { id: '1:1', width: 1080, height: 1080 },
  { id: '3:4', width: 1080, height: 1440 },
  { id: '16:9', width: 1920, height: 1080 },
  { id: '21:9', width: 2520, height: 1080 },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredString(value: unknown, path: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Invalid Instagram Director handoff: ${path} must be a non-empty string.`);
  return value;
}

function nullableString(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw new Error(`Invalid Instagram Director handoff: ${path} must be a string or null.`);
  return value;
}

/** Validate the portable handoff's required contract before it reaches editor state. */
export function parseInstagramDirectorHandoff(raw: unknown): InstagramDirectorHandoff {
  if (!isRecord(raw)) throw new Error('Invalid Instagram Director handoff: root must be an object.');
  if (raw.schema_version !== '1.0') throw new Error('Unsupported Instagram Director schema version. Expected 1.0.');
  if (!isRecord(raw.project)) throw new Error('Invalid Instagram Director handoff: project must be an object.');
  const project = raw.project;
  requiredString(project.brand_name, 'project.brand_name');
  nullableString(project.source_url, 'project.source_url');
  requiredString(project.creative_direction, 'project.creative_direction');
  if (!Array.isArray(raw.assets)) throw new Error('Invalid Instagram Director handoff: assets must be an array.');

  const allowed = new Set<DirectorAssetType>(['feed_image', 'carousel', 'reel', 'story_sequence']);
  const assets = raw.assets.map((item, assetIndex) => {
    const path = `assets[${assetIndex}]`;
    if (!isRecord(item)) throw new Error(`Invalid Instagram Director handoff: ${path} must be an object.`);
    const type = requiredString(item.type, `${path}.type`) as DirectorAssetType;
    if (!allowed.has(type)) throw new Error(`Invalid Instagram Director handoff: unsupported ${path}.type "${type}".`);
    if (!isRecord(item.canvas)) throw new Error(`Invalid Instagram Director handoff: ${path}.canvas must be an object.`);
    const width = item.canvas.width;
    const height = item.canvas.height;
    if (!Number.isInteger(width) || Number(width) < 1 || !Number.isInteger(height) || Number(height) < 1) {
      throw new Error(`Invalid Instagram Director handoff: ${path}.canvas width and height must be positive integers.`);
    }
    if (!Array.isArray(item.frames)) throw new Error(`Invalid Instagram Director handoff: ${path}.frames must be an array.`);
    const frames = item.frames.map((frame, frameIndex) => {
      const framePath = `${path}.frames[${frameIndex}]`;
      if (!isRecord(frame)) throw new Error(`Invalid Instagram Director handoff: ${framePath} must be an object.`);
      if (!Number.isInteger(frame.index) || Number(frame.index) < 1) throw new Error(`Invalid Instagram Director handoff: ${framePath}.index must be a positive integer.`);
      return {
        ...frame,
        index: Number(frame.index),
        purpose: requiredString(frame.purpose, `${framePath}.purpose`),
        visual: requiredString(frame.visual, `${framePath}.visual`),
        on_screen_text: requiredString(frame.on_screen_text, `${framePath}.on_screen_text`),
      } as DirectorFrame;
    });
    return {
      ...item,
      id: requiredString(item.id, `${path}.id`),
      type,
      objective: requiredString(item.objective, `${path}.objective`),
      canvas: {
        ...item.canvas,
        width: Number(width),
        height: Number(height),
        ratio: requiredString(item.canvas.ratio, `${path}.canvas.ratio`),
      },
      frames,
    } as DirectorAsset;
  });

  const listOfStrings = (value: unknown, path: string) => {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.some((x) => typeof x !== 'string')) throw new Error(`Invalid Instagram Director handoff: ${path} must be an array of strings.`);
    return value as string[];
  };

  return {
    schema_version: '1.0',
    project: {
      brand_name: project.brand_name as string,
      source_url: nullableString(project.source_url, 'project.source_url'),
      campaign_name: nullableString(project.campaign_name, 'project.campaign_name'),
      creative_direction: project.creative_direction as string,
      brand_voice: listOfStrings(project.brand_voice, 'project.brand_voice'),
      content_pillars: listOfStrings(project.content_pillars, 'project.content_pillars'),
      source_notes: listOfStrings(project.source_notes, 'project.source_notes'),
    },
    assets,
    renderer_notes: listOfStrings(raw.renderer_notes, 'renderer_notes'),
  };
}

/** Convert handoff into a non-destructive import plan; no editor or export state is mutated. */
export function mapInstagramDirectorToStudio(raw: unknown): DirectorImportPlan {
  const handoff = parseInstagramDirectorHandoff(raw);
  const firstAsset = handoff.assets[0];
  const format = firstAsset
    ? FORMATS.find((candidate) => candidate.width === firstAsset.canvas.width && candidate.height === firstAsset.canvas.height) ?? null
    : null;
  const warnings: string[] = [];
  if (!handoff.assets.length) warnings.push('The handoff contains no assets.');
  if (firstAsset && !format) warnings.push(`Canvas ${firstAsset.canvas.width}×${firstAsset.canvas.height} is not one of Kirkyboy's six existing presets; no preset will be changed.`);
  if (handoff.assets.some((asset) => asset.type === 'reel' || asset.type === 'story_sequence')) {
    warnings.push('Shot-level storyboard data is retained in the import plan. It is not silently flattened into Kirkyboy\'s single-scene renderer.');
  }
  if (handoff.assets.some((asset) => asset.type === 'carousel')) {
    warnings.push('Carousel frames are retained as slide direction. Existing Carousel rendering/export remains the authoritative output path.');
  }
  let activeSite = '';
  if (handoff.project.source_url) {
    try { activeSite = new URL(handoff.project.source_url).hostname; } catch { warnings.push('source_url is not a valid absolute URL; it is retained as supplied.'); }
  }
  return {
    source: 'instagram-director',
    schemaVersion: handoff.schema_version,
    project: handoff.project,
    brandName: handoff.project.brand_name,
    sourceUrl: handoff.project.source_url ?? '',
    activeSite,
    campaignName: handoff.project.campaign_name ?? '',
    creativeDirection: handoff.project.creative_direction,
    suggestedFormat: format,
    assets: handoff.assets,
    rendererNotes: handoff.renderer_notes ?? [],
    warnings,
  };
}
