// Render history (Phase 7, brief §9). One record per render attempt, kept in IndexedDB.
//
// A record says what was rendered (project, template, format, settings), when, and how it ended
// (done, failed or interrupted), and where the MP4 is on the server. A failed or interrupted record
// keeps the exact request it sent, so it can be retried without scraping, rebuilding or editing the project.
// A finished record drops the request, so history does not keep every photo.
//
// The server writes the job's state to out/jobs/<jobId>.status.json. See server.mjs (GET /api/jobs/:id).

import { RENDERS, run } from './db';
import type { Framing } from '../scene/KirkyScene';

export const RENDER_KIND = 'kirkyboy-render';
export const RENDER_SCHEMA = 1;
export const RENDER_HISTORY_MAX = 50;
/** Same shape the server accepts for a job id (server.mjs JOB_ID_RE). */
const JOB_ID_RE = /^\d{10,}-[a-z0-9]{4,12}$/;

export type RenderStatus = 'rendering' | 'done' | 'failed' | 'interrupted';

export interface RenderSettings {
  durationSec: number;
  fps: number;
  framing: Framing;
  typography: {
    fontFamily: string;
    fontWeight: number;
    fontScale: number;
    textAnim: string;
    preset?: { lineHeight: number; letterSpacing: string; uppercase: boolean; durationMs: number; easing: string };
  };
  toggles: Record<string, boolean>;
  fx: unknown;
  slideCount: number;
}

export interface RenderRecord {
  kind: typeof RENDER_KIND;
  schema: number;
  id: string;
  /** Server job id, chosen by the client so the render can be found after a page reload. */
  jobId: string;
  /** 1 for a first render, 2+ for retries. */
  attempt: number;
  /** Record this one retried, if any. */
  retryOf: string | null;
  /** Batch this render belongs to (Phase 5), if any. */
  batchId: string | null;
  createdAt: number;
  finishedAt: number | null;
  status: RenderStatus;
  projectId: string | null;
  projectName: string;
  templateId: string;
  templateName: string;
  presetId: string;
  width: number;
  height: number;
  settings: RenderSettings;
  /** Fingerprint of the approved creative this render used (session URLs included; changes on reload). */
  creativeFp: string;
  /** SHA-256 of the exact render inputs, with image and logo bytes inlined. Stable across reloads. Retry compares this. */
  renderInputHash: string;
  /** Path on the server, relative to the app folder, e.g. out/kirkyboy-1x1-<jobId>.mp4. */
  outputFile: string | null;
  /** Name the browser downloaded the file as. */
  downloadName: string | null;
  bytes: number | null;
  error: string | null;
  /** The exact /api/export body. Kept only while the render may be retried. */
  request: Record<string, unknown> | null;
}

export class InvalidRenderError extends Error {}

/** SHA-256 (hex) of the render inputs: the /api/export body without its job id. */
export async function renderInputHash(body: Record<string, unknown>): Promise<string> {
  const { jobId: _jobId, ...inputs } = body;
  const bytes = new TextEncoder().encode(JSON.stringify(inputs));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function newJobId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8).padEnd(6, '0')}`;
}

export function newRenderId(): string {
  return `render-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** A record is retryable when it failed or was interrupted and still holds its request. */
export function canRetry(r: RenderRecord): boolean {
  return (r.status === 'failed' || r.status === 'interrupted') && r.request !== null;
}

/** Validate a stored record. Unknown kinds, newer schemas and broken records are skipped, not shown. */
export function parseRenderRecord(raw: unknown): RenderRecord {
  const r = raw as Partial<RenderRecord> | null;
  if (!r || typeof r !== 'object') throw new InvalidRenderError('Not a render record.');
  if (r.kind !== RENDER_KIND) throw new InvalidRenderError(`Unknown record kind "${String(r.kind)}".`);
  if (typeof r.schema !== 'number' || r.schema > RENDER_SCHEMA) {
    throw new InvalidRenderError(`Render record schema ${String(r.schema)} is newer than this app supports (${RENDER_SCHEMA}).`);
  }
  if (typeof r.id !== 'string' || !r.id) throw new InvalidRenderError('Render record has no id.');
  if (typeof r.jobId !== 'string' || !JOB_ID_RE.test(r.jobId)) throw new InvalidRenderError('Render record has no valid job id.');
  if (!['rendering', 'done', 'failed', 'interrupted'].includes(String(r.status))) throw new InvalidRenderError('Render record has an unknown status.');
  if (typeof r.createdAt !== 'number') throw new InvalidRenderError('Render record has no date.');
  if (!r.settings || typeof r.settings !== 'object') throw new InvalidRenderError('Render record has no settings.');
  if (typeof r.renderInputHash !== 'string') throw new InvalidRenderError('Render record has no input hash.');
  return { ...(r as RenderRecord), request: r.request ?? null, finishedAt: r.finishedAt ?? null, error: r.error ?? null, outputFile: r.outputFile ?? null, downloadName: r.downloadName ?? null, bytes: r.bytes ?? null, retryOf: r.retryOf ?? null, batchId: r.batchId ?? null, attempt: r.attempt ?? 1 };
}

/** Records, newest first. Invalid records are skipped. */
export async function listRenders(): Promise<RenderRecord[]> {
  const all = await run<unknown[]>(RENDERS, 'readonly', (s) => s.getAll());
  const valid: RenderRecord[] = [];
  for (const raw of all) {
    try {
      valid.push(parseRenderRecord(raw));
    } catch {
      // skipped on purpose; see PROJECT.md §9.11 (Phase 7)
    }
  }
  return valid.sort((a, b) => b.createdAt - a.createdAt);
}

export async function putRender(record: RenderRecord): Promise<void> {
  await run(RENDERS, 'readwrite', (s) => s.put(record));
}

export async function getRender(id: string): Promise<RenderRecord | undefined> {
  const raw = await run<unknown>(RENDERS, 'readonly', (s) => s.get(id));
  return raw ? parseRenderRecord(raw) : undefined;
}

export async function updateRender(id: string, patch: Partial<RenderRecord>): Promise<RenderRecord> {
  const current = await getRender(id);
  if (!current) throw new InvalidRenderError('That render is no longer in history.');
  const next = { ...current, ...patch };
  await putRender(next);
  return next;
}

export async function deleteRender(id: string): Promise<void> {
  await run(RENDERS, 'readwrite', (s) => s.delete(id));
}

/** Keep the newest `max` records. Records still rendering are never removed. */
export async function pruneRenders(max = RENDER_HISTORY_MAX): Promise<number> {
  const records = await listRenders(); // newest first
  const rendering = records.filter((r) => r.status === 'rendering').length;
  const finished = records.filter((r) => r.status !== 'rendering');
  const drop = finished.slice(Math.max(0, max - rendering));
  for (const r of drop) await deleteRender(r.id);
  return drop.length;
}

/** What the server says about a job. Shape of GET /api/jobs/:id. */
export interface JobState {
  state: 'running' | 'done' | 'failed' | 'lost' | 'unknown';
  outputFile?: string;
  bytes?: number;
  error?: string;
  note?: string;
}

/** Map a server job state to the record status. Returns null when the job is still running on the server. */
export function statusFromJob(job: JobState | null): { status: RenderStatus; error?: string | null; outputFile?: string | null; bytes?: number | null } | null {
  if (!job) return { status: 'interrupted', error: 'The server has no record of this render. It did not start or the server restarted.' };
  switch (job.state) {
    case 'done':
      return { status: 'done', outputFile: job.outputFile ?? null, bytes: job.bytes ?? null, error: null };
    case 'failed':
      return { status: 'failed', error: job.error ?? 'Render failed.' };
    case 'lost':
      return { status: 'failed', error: job.note ?? 'The render did not finish in time.' };
    case 'unknown':
      return { status: 'interrupted', error: job.note ?? 'The render did not finish.' };
    case 'running':
      return null;
    default:
      return { status: 'interrupted', error: 'Unknown server state.' };
  }
}

/** Server state of one job. Null when the server has no such job (404). */
export async function fetchJob(jobId: string): Promise<JobState | null> {
  const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Job status request failed (${res.status}).`);
  return (await res.json()) as JobState;
}

function fileNameOf(path: string): string {
  return path.split('/').pop() || 'kirkyboy.mp4';
}

/**
 * Bring records that were still "rendering" up to date with the server. Called when the page loads
 * (the render may have finished while the page was closed) and from "Check server status".
 * Records whose job started in this page session are skipped: their request is still in flight.
 */
export async function reconcileRenders(records: RenderRecord[], inFlight: Set<string>): Promise<RenderRecord[]> {
  const out: RenderRecord[] = [];
  for (const r of records) {
    if (r.status !== 'rendering' || inFlight.has(r.jobId)) {
      out.push(r);
      continue;
    }
    let job: JobState | null;
    try {
      job = await fetchJob(r.jobId);
    } catch {
      out.push(r); // server unreachable: keep as rendering, check again later
      continue;
    }
    const m = statusFromJob(job);
    if (!m) {
      out.push(r); // still running on the server
      continue;
    }
    out.push(
      await updateRender(r.id, {
        status: m.status,
        finishedAt: Date.now(),
        error: m.error ?? null,
        outputFile: m.outputFile ?? null,
        bytes: m.bytes ?? null,
        downloadName: m.status === 'done' && m.outputFile ? fileNameOf(m.outputFile) : null,
        request: m.status === 'done' ? null : r.request,
      }),
    );
  }
  return out;
}
