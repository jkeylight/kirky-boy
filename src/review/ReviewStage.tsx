import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { PreviewScene, type SceneProps } from '../scene/KirkyScene';
import {
  checkCreative,
  classifyBox,
  safeInsets,
  summarize,
  type MeasuredBox,
  type MeasuredImage,
  type ReviewInput,
  type ReviewPreset,
} from '../lib/review';
import { measureSceneText } from './measure';

/**
 * Post-scrape creative review. Sits between scraping and rendering.
 * Edits the same App state as the studio (copy, toggles, images, logo); it adds no second copy of the data.
 * Rendering is locked until the current creative is approved (see App.tsx `creativeFp`).
 */

type CopyKey = 'brandName' | 'shout' | 'headline' | 'ctaText';
type ToggleKey = 'text' | 'brandName' | 'shout' | 'headline' | 'cta' | 'logo';
type Dims = { width: number; height: number; failed?: boolean };

export interface ReviewStageProps {
  scene: Omit<SceneProps, 'width' | 'height' | 'progress'>;
  preset: ReviewPreset & { label: string };
  presets: Array<ReviewPreset & { label: string }>;
  onPreset: (id: string) => void;
  progress: number;
  setProgress: (p: number) => void;
  playing: boolean;
  setPlaying: (p: boolean) => void;
  sourceUrl: string;
  status: string;
  setCopy: (key: CopyKey, value: string) => void;
  setToggle: (key: ToggleKey, value: boolean) => void;
  images: string[];
  scrapedImages: string[];
  onImages: (urls: string[]) => void;
  onAddImages: (files: FileList | null) => void;
  onUploadLogo: (files: FileList | null) => void;
  onRemoveLogo: () => void;
  fingerprint: string;
  approvedFp: string | null;
  onApprove: (fp: string) => void;
  onRevoke: () => void;
  onRender: () => void;
  exporting: boolean;
}

function toMeasured(url: string, d?: Dims): MeasuredImage {
  return { url, width: d?.width ?? 0, height: d?.height ?? 0, failed: d?.failed };
}

const pct = (v: number, total: number) => `${(v / total) * 100}%`;

const BOX_COLORS = {
  ok: 'rgba(255,255,255,0.7)',
  'safe-zone': '#f5b955',
  cutoff: '#ff6b6b',
} as const;

export function ReviewStage(p: ReviewStageProps) {
  const { scene, preset, progress } = p;
  const W = preset.width;
  const H = preset.height;
  const playhead = progress * scene.durationSec;
  const logoUrl = scene.logoUrl;

  const sceneHostRef = useRef<HTMLDivElement>(null);
  const requestedRef = useRef(new Set<string>());
  const [dims, setDims] = useState<Record<string, Dims>>({});
  const [boxes, setBoxes] = useState<MeasuredBox[]>([]);
  const [ackFp, setAckFp] = useState<string | null>(null);

  // Image sizes: needed for resolution and aspect checks. Loaded once per URL.
  const allUrls = [...p.images, logoUrl].filter((u): u is string => Boolean(u));
  const urlKey = allUrls.join('|');
  useEffect(() => {
    allUrls.forEach((url) => {
      if (requestedRef.current.has(url)) return;
      requestedRef.current.add(url);
      const im = new Image();
      im.onload = () => setDims((d) => ({ ...d, [url]: { width: im.naturalWidth, height: im.naturalHeight } }));
      im.onerror = () => setDims((d) => ({ ...d, [url]: { width: 0, height: 0, failed: true } }));
      im.src = url;
    });
    // urlKey tracks the list contents; allUrls is rebuilt each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlKey]);

  // Text placement, measured from the rendered scene at the playhead.
  useEffect(() => {
    const id = window.setTimeout(() => setBoxes(measureSceneText(sceneHostRef.current, W, H)), 0);
    return () => window.clearTimeout(id);
  }, [scene, W, H, progress]);

  const input: ReviewInput = {
    preset,
    copy: {
      brandName: scene.copy.brandName,
      shout: scene.copy.shout,
      headline: scene.copy.headline,
      ctaText: scene.copy.ctaText,
    },
    toggles: scene.toggles,
    images: p.images.map((url) => toMeasured(url, dims[url])),
    logo: logoUrl ? toMeasured(logoUrl, dims[logoUrl]) : null,
    textBoxes: boxes,
  };
  const issues = checkCreative(input);
  const counts = summarize(issues);
  const pending = allUrls.some((u) => !dims[u]);

  const isApproved = p.approvedFp === p.fingerprint;
  const acked = ackFp === p.fingerprint;
  const canApprove = !pending && counts.errors === 0 && (counts.warnings === 0 || acked);

  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= p.images.length) return;
    const next = [...p.images];
    [next[i], next[j]] = [next[j], next[i]];
    p.onImages(next);
  };
  const remove = (i: number) => p.onImages(p.images.filter((_, j) => j !== i));
  const replace = (i: number, file: File) => {
    const next = [...p.images];
    next[i] = URL.createObjectURL(file);
    p.onImages(next);
  };

  const issuesFor = (imgIndex: number) => issues.filter((x) => x.id.endsWith(`:img-${imgIndex + 1}`));
  const ins = safeInsets(preset);
  const isPortrait = H > W;
  const canvasStyle: CSSProperties = {
    aspectRatio: `${W} / ${H}`,
    height: isPortrait ? 'min(74vh, 650px)' : 'auto',
    width: isPortrait ? 'auto' : 'min(760px, 92%)',
    maxWidth: '100%',
    maxHeight: '74vh',
    background: scene.template.bg,
    color: scene.template.fg,
    fontFamily: scene.typography.fontFamily,
    fontWeight: scene.typography.fontWeight,
  };

  const copyRows: Array<{ key: CopyKey; toggle: ToggleKey; label: string }> = [
    { key: 'brandName', toggle: 'brandName', label: 'Brand name' },
    { key: 'shout', toggle: 'shout', label: 'Hook text' },
    { key: 'headline', toggle: 'headline', label: 'Headline' },
    { key: 'ctaText', toggle: 'cta', label: 'CTA text' },
  ];

  return (
    <div className="workspace review-workspace">
      {/* Left: images and logo */}
      <aside className="sidebar">
        <div>
          <div className="label">Scraped images ({p.images.length})</div>
          <div className="review-note">{p.status || (p.sourceUrl ? `Source: ${p.sourceUrl}` : 'No source scraped. Using the built-in set.')}</div>
          <div className="review-thumbs">
            {p.images.map((url, i) => {
              const d = dims[url];
              const mine = issuesFor(i);
              const worst = mine.find((x) => x.severity === 'error') ? 'error' : mine.length ? 'warning' : 'ok';
              return (
                <div className={`review-thumb ${worst}`} key={`${url}-${i}`}>
                  {d?.failed ? (
                    <div className="review-thumb-missing">Failed to load</div>
                  ) : (
                    <img src={url} alt="" />
                  )}
                  <div className="review-thumb-meta">
                    <span>#{i + 1}</span>
                    <span>{d?.failed ? 'failed' : d ? `${d.width}×${d.height}` : 'loading…'}</span>
                  </div>
                  <div className="review-thumb-actions">
                    <button className="review-mini" onClick={() => move(i, -1)} disabled={i === 0} title="Move up">↑</button>
                    <button className="review-mini" onClick={() => move(i, 1)} disabled={i === p.images.length - 1} title="Move down">↓</button>
                    <label className="review-mini" title="Replace this image">
                      Replace
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) replace(i, f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <button className="review-mini" onClick={() => remove(i)} title="Remove from this creative">Remove</button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="field-stack" style={{ marginTop: 8 }}>
            <label className="upload-btn">
              + Add photos
              <input type="file" accept="image/*" multiple hidden onChange={(e) => { p.onAddImages(e.target.files); e.target.value = ''; }} />
            </label>
            <button
              className="btn-sm"
              onClick={() => p.onImages([...p.scrapedImages])}
              disabled={p.scrapedImages.length === 0}
              style={{ fontSize: 11 }}
            >
              Restore scraped set ({p.scrapedImages.length})
            </button>
          </div>
        </div>

        <div className="divider" />

        <div>
          <div className="label">Logo</div>
          {logoUrl ? (
            <div className="review-logo">
              <img src={logoUrl} alt="" />
              <div className="review-thumb-meta">
                <span>{dims[logoUrl]?.failed ? 'failed' : dims[logoUrl] ? `${dims[logoUrl].width}×${dims[logoUrl].height}` : 'loading…'}</span>
              </div>
            </div>
          ) : (
            <div className="fx-empty">No logo set.</div>
          )}
          <div className="field-stack" style={{ marginTop: 6 }}>
            <label className="upload-btn">
              + Upload logo
              <input type="file" accept="image/*" hidden onChange={(e) => { p.onUploadLogo(e.target.files); e.target.value = ''; }} />
            </label>
            <button className="btn-sm" onClick={p.onRemoveLogo} disabled={!logoUrl} style={{ fontSize: 11 }}>
              Remove logo
            </button>
          </div>
        </div>
      </aside>

      {/* Centre: preview with placement overlays */}
      <main className="main-area">
        <div className="stage">
          <div className="canvas scene-canvas" style={canvasStyle}>
            <div ref={sceneHostRef} style={{ position: 'absolute', inset: 0 }}>
              <PreviewScene {...scene} width={W} height={H} progress={progress} />
            </div>
            <div className="review-overlay">
              {ins.top > 0 && <div className="rv-band" style={{ top: 0, left: 0, right: 0, height: pct(ins.top * H, H) }} />}
              {ins.bottom > 0 && <div className="rv-band" style={{ bottom: 0, left: 0, right: 0, height: pct(ins.bottom * H, H) }} />}
              {ins.side > 0 && <div className="rv-band" style={{ top: 0, bottom: 0, right: 0, width: pct(ins.side * W, W) }} />}
              {boxes.map((b, i) => {
                const st = classifyBox(b, preset);
                return (
                  <div
                    key={`${b.label}-${i}`}
                    className="rv-box"
                    title={`${st}: ${b.label}`}
                    style={{
                      left: pct(b.x, W),
                      top: pct(b.y, H),
                      width: pct(b.w, W),
                      height: pct(b.h, H),
                      borderColor: BOX_COLORS[st],
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>
        <div className="controls">
          <button className="play-btn" onClick={() => p.setPlaying(!p.playing)}>{p.playing ? '⏸' : '▶'}</button>
          <input
            type="range"
            className="scrubber"
            min={0}
            max={1000}
            value={Math.round(progress * 1000)}
            onChange={(e) => { p.setPlaying(false); p.setProgress(Number(e.target.value) / 1000); }}
          />
          <span className="timecode">{playhead.toFixed(2)}s / {scene.durationSec}.00s</span>
        </div>
        <div className="review-legend">
          Dashed white = text inside the frame · amber = inside a {preset.id} safe-zone margin · red = runs past the frame edge · shaded bands = safe-zone margins.
          Checks run at the playhead ({playhead.toFixed(2)} s); scrub to test other frames.
        </div>
      </main>

      {/* Right: issues, approval, copy */}
      <aside className="sidebar right">
        <div>
          <div className="label">Quality checks · {preset.id} {preset.width}×{preset.height}</div>
          <div className="review-counts">
            <span className="error">{counts.errors} error{counts.errors === 1 ? '' : 's'}</span>
            <span className="warning">{counts.warnings} warning{counts.warnings === 1 ? '' : 's'}</span>
            <span className="info">{counts.info} note{counts.info === 1 ? '' : 's'}</span>
            {pending && <span className="info">checking images…</span>}
          </div>
          {issues.length === 0 ? (
            <div className="review-ok">No issues at this frame.</div>
          ) : (
            <ul className="review-issues">
              {issues.map((x) => (
                <li key={x.id} className={`review-issue ${x.severity}`}>{x.message}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="divider" />

        <div>
          <div className="label">Approval</div>
          <div className={`review-approval ${isApproved ? 'approved' : ''}`}>
            {isApproved ? 'Approved. Rendering is unlocked for this exact creative.' : 'Not approved. Rendering is locked until you approve.'}
          </div>
          {!isApproved && counts.warnings > 0 && (
            <label className="toggle" style={{ marginTop: 6 }}>
              <span>I have reviewed the {counts.warnings} warning{counts.warnings === 1 ? '' : 's'}</span>
              <input type="checkbox" checked={acked} onChange={(e) => setAckFp(e.target.checked ? p.fingerprint : null)} />
            </label>
          )}
          {!isApproved && counts.errors > 0 && <div className="review-note">Fix the errors above to approve.</div>}
          <div className="field-stack" style={{ marginTop: 6 }}>
            {isApproved ? (
              <button className="btn-sm" onClick={p.onRevoke} style={{ fontSize: 11 }}>Revoke approval</button>
            ) : (
              <button className="btn-sm" onClick={() => p.onApprove(p.fingerprint)} disabled={!canApprove} style={{ fontSize: 11 }}>
                Approve creative
              </button>
            )}
            <button
              className="btn-sm"
              onClick={p.onRender}
              disabled={!isApproved || p.exporting}
              style={{ fontSize: 11, background: '#fff', color: '#0c0c0e' }}
            >
              {p.exporting ? 'Rendering…' : 'Render MP4'}
            </button>
          </div>
        </div>

        <div className="divider" />

        <div>
          <div className="label">Copy (edit here, or in the studio)</div>
          <div className="field-stack">
            {copyRows.map((row) => {
              const on = scene.toggles[row.toggle];
              return (
                <div className="row" style={{ alignItems: 'center' }} key={row.key}>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) => p.setToggle(row.toggle, e.target.checked)}
                    title={`Show ${row.label}`}
                  />
                  <input
                    className="input"
                    value={scene.copy[row.key]}
                    onChange={(e) => p.setCopy(row.key, e.target.value)}
                    placeholder={row.label}
                    style={{ opacity: on ? 1 : 0.45 }}
                  />
                </div>
              );
            })}
            <label className="toggle" style={{ padding: '6px 9px' }}>
              <span>Show text layer</span>
              <input type="checkbox" checked={scene.toggles.text} onChange={(e) => p.setToggle('text', e.target.checked)} />
            </label>
            <label className="toggle" style={{ padding: '6px 9px' }}>
              <span>Show center logo</span>
              <input type="checkbox" checked={scene.toggles.logo} onChange={(e) => p.setToggle('logo', e.target.checked)} />
            </label>
          </div>
        </div>

        <div className="divider" />

        <div>
          <div className="label">Size (safe zones follow the format)</div>
          <div className="cat-pills" style={{ marginBottom: 0 }}>
            {p.presets.map((pr) => (
              <button key={pr.id} className={`cat-pill ${preset.id === pr.id ? 'active' : ''}`} onClick={() => p.onPreset(pr.id)}>
                {pr.id}
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
