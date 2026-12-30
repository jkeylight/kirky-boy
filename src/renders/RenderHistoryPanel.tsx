import { useState } from 'react';
import { canRetry, type RenderRecord, type RenderStatus } from '../lib/renderHistory';

const LABEL: Record<RenderStatus, string> = {
  rendering: 'Rendering…',
  done: 'Done',
  failed: 'Failed',
  interrupted: 'Interrupted',
};

export interface RenderHistoryPanelProps {
  records: RenderRecord[];
  status: string;
  busy: boolean;
  onRetry: (r: RenderRecord) => void;
  onDownload: (r: RenderRecord) => void;
  onDelete: (id: string) => void;
  onRefresh: () => void;
  onClose: () => void;
}

/** Render history (Phase 7). Lists every render attempt in this browser; see lib/renderHistory.ts. */
export function RenderHistoryPanel(p: RenderHistoryPanelProps) {
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  return (
    <div className="proj-overlay" role="dialog" aria-label="Render history" onClick={p.onClose}>
      <div className="proj-panel" onClick={(e) => e.stopPropagation()}>
        <div className="proj-head">
          <div>
            <div className="label">Render history</div>
            <div className="review-note">
              Every render attempt, kept in this browser. Failed and interrupted renders can be retried without rebuilding the project.
              A retry needs the same creative to be approved again in this session.
            </div>
          </div>
          <button className="btn-sm" onClick={p.onClose}>Close</button>
        </div>

        <div className="proj-save">
          <button className="btn-sm" disabled={p.busy} onClick={p.onRefresh} title="Ask the server about renders that were still running">
            Check server status
          </button>
        </div>
        {p.status && <div className="review-approval" style={{ marginBottom: 8 }}>{p.status}</div>}

        {p.records.length === 0 ? (
          <div className="review-ok">No renders yet. Export an MP4 and it appears here.</div>
        ) : (
          <ul className="proj-list">
            {p.records.map((r) => (
              <li key={r.id} className="proj-row">
                <div className="proj-meta">
                  <div className="proj-name">
                    {r.projectName || 'Unsaved project'} · {r.presetId} · {r.templateName}
                  </div>
                  <div className="review-note">
                    {new Date(r.createdAt).toLocaleString()} · {r.settings.durationSec}s @ {r.settings.fps} fps
                    {r.attempt > 1 ? ` · attempt ${r.attempt}` : ''}
                    {r.batchId ? ' · batch' : ''}
                  </div>
                  <div className="review-note">
                    <span className={`rh-status rh-${r.status}`}>{LABEL[r.status]}</span>
                    {r.status === 'done' && r.outputFile ? ` · server file ${r.outputFile}` : ''}
                    {r.bytes ? ` · ${(r.bytes / 1024 / 1024).toFixed(1)} MB` : ''}
                  </div>
                  {r.error && <div className="review-note" style={{ color: '#ff6b6b' }}>{r.error}</div>}
                </div>
                <div className="proj-actions">
                  {r.status === 'done' && r.outputFile && (
                    <button className="btn-sm" disabled={p.busy} onClick={() => p.onDownload(r)}>
                      Download again
                    </button>
                  )}
                  {canRetry(r) && (
                    <button className="btn-sm" disabled={p.busy} onClick={() => p.onRetry(r)}>
                      Retry
                    </button>
                  )}
                  {r.status !== 'rendering' &&
                    (pendingDelete === r.id ? (
                      <button
                        className="btn-sm"
                        style={{ color: '#ff6b6b' }}
                        onClick={() => {
                          setPendingDelete(null);
                          p.onDelete(r.id);
                        }}
                      >
                        Confirm delete
                      </button>
                    ) : (
                      <button className="btn-sm" onClick={() => setPendingDelete(r.id)}>
                        Delete
                      </button>
                    ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
