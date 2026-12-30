import { useState } from 'react';
import type { ProjectRecord } from '../lib/projectStore';

/** Saved projects. Opens over the studio; all data lives in IndexedDB (see lib/projectStore.ts). */
export interface ProjectsPanelProps {
  records: ProjectRecord[];
  currentId: string | null;
  currentName: string;
  dirty: boolean;
  status: string;
  busy: boolean;
  onSave: (name: string, asNew: boolean) => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function ProjectsPanel(p: ProjectsPanelProps) {
  const [name, setName] = useState(p.currentName || 'Untitled project');
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  return (
    <div className="proj-overlay" role="dialog" aria-label="Saved projects" onClick={p.onClose}>
      <div className="proj-panel" onClick={(e) => e.stopPropagation()}>
        <div className="proj-head">
          <div>
            <div className="label">Saved projects</div>
            <div className="review-note">
              Stored in this browser (IndexedDB). Reopen, edit and re-render without scraping again. Opening a project needs a new approval.
            </div>
          </div>
          <button className="btn-sm" onClick={p.onClose}>Close</button>
        </div>

        <div className="proj-save">
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Project name"
            maxLength={80}
          />
          <button
            className="btn-sm"
            disabled={p.busy || !name.trim() || !p.currentId}
            onClick={() => p.onSave(name.trim(), false)}
            title={p.currentId ? 'Overwrite the open project' : 'Open a project first, or use Save as new'}
          >
            Save changes
          </button>
          <button className="btn-sm" disabled={p.busy || !name.trim()} onClick={() => p.onSave(name.trim(), true)}>
            Save as new
          </button>
        </div>
        <div className="review-note">
          {p.currentId ? `Open: ${p.currentName}${p.dirty ? ' (unsaved changes)' : ' (saved)'}` : 'No project open. Save to create one.'}
        </div>
        {p.status && <div className="review-approval" style={{ marginBottom: 8 }}>{p.status}</div>}

        {p.records.length === 0 ? (
          <div className="review-ok">No saved projects yet.</div>
        ) : (
          <ul className="proj-list">
            {p.records.map((r) => (
              <li key={r.id} className={`proj-row ${r.id === p.currentId ? 'current' : ''}`}>
                <div className="proj-meta">
                  <div className="proj-name">{r.name}</div>
                  <div className="review-note">
                    {r.state.brandName || 'No brand'} · {r.state.presetId} · {r.state.styleTemplateId} · {r.state.images.length} image(s)
                    {' · '}updated {new Date(r.updatedAt).toLocaleString()}
                  </div>
                </div>
                <div className="proj-actions">
                  <button className="btn-sm" disabled={p.busy} onClick={() => p.onOpen(r.id)}>
                    {r.id === p.currentId ? 'Reopen' : 'Open'}
                  </button>
                  {pendingDelete === r.id ? (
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
                    <button className="btn-sm" onClick={() => setPendingDelete(r.id)}>Delete</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
