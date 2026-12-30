import { useRef, useState, type CSSProperties } from 'react';
import { COVER_SAFE_INSET, captureCoverFrame, clampTime, coverCrop, type CoverValue } from '../lib/cover';

/**
 * Reel cover (Phase 4). Pick a frame from a completed MP4, preview it as the Instagram 3:4
 * profile-grid tile, export it as PNG, or replace it. Nothing here re-renders the video.
 */
export interface CoverStageProps {
  source: { url: string; name: string } | null;
  lastRender: { url: string; name: string } | null;
  cover: CoverValue | null;
  onSource: (s: { url: string; name: string }) => void;
  onCover: (c: CoverValue | null) => void;
  approved: boolean;
}

const fmt = (t: number) => `${t.toFixed(2)} s`;

export function CoverStage(p: CoverStageProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [size, setSize] = useState({ w: 1080, h: 1920 });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const crop = coverCrop(size.w, size.h);
  const pct = (v: number, total: number) => `${(v / total) * 100}%`;
  const cropStyle: CSSProperties = {
    left: pct(crop.sx, size.w),
    top: pct(crop.sy, size.h),
    width: pct(crop.sw, size.w),
    height: pct(crop.sh, size.h),
  };
  const inset = `${COVER_SAFE_INSET * 100}%`;
  const safeStyle: CSSProperties = { position: 'absolute', inset, border: '1px dashed rgba(255,255,255,0.7)' };

  const seek = (t: number) => {
    const next = clampTime(t, duration || (videoRef.current?.duration ?? 0));
    setTime(next);
    if (videoRef.current && Number.isFinite(next)) videoRef.current.currentTime = next;
  };

  const takeFrame = async (verb: 'Set' | 'Replaced') => {
    const v = videoRef.current;
    if (!v || !p.source) return;
    setBusy(true);
    setMsg('Reading the frame…');
    try {
      const r = await captureCoverFrame(v, time);
      const url = URL.createObjectURL(r.blob);
      p.onCover({ url, timeSec: r.timeSec, width: r.width, height: r.height });
      setMsg(`${verb} the cover at ${fmt(r.timeSec)}. The video was not re-rendered and approval is unchanged.`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Could not read that frame.');
    } finally {
      setBusy(false);
    }
  };

  const exportCover = () => {
    if (!p.cover) return;
    const a = document.createElement('a');
    a.href = p.cover.url;
    a.download = `kirkyboy-cover-3x4-${p.cover.timeSec.toFixed(2).replace('.', '_')}s.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setMsg(`Exported the cover (${p.cover.width}×${p.cover.height} PNG).`);
  };

  return (
    <div className="cover-stage">
      <div className="cover-col">
        <div className="label">Source video</div>
        <div className="review-note">
          Choose a completed MP4. The frame is read from that file. The video is not re-rendered.
        </div>
        <div className="cover-source-row">
          <button
            className="btn-sm"
            onClick={() => p.lastRender && p.onSource(p.lastRender)}
            disabled={!p.lastRender}
            title={p.lastRender ? `Use ${p.lastRender.name}` : 'Render an MP4 first, or upload one'}
          >
            Use last render
          </button>
          <button className="btn-sm" onClick={() => fileRef.current?.click()}>Upload MP4</button>
          <input
            ref={fileRef}
            type="file"
            accept="video/mp4,video/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                p.onSource({ url: URL.createObjectURL(f), name: f.name });
                setTime(0);
                setMsg(`Loaded ${f.name}.`);
              }
              e.target.value = '';
            }}
          />
        </div>
        {p.source && <div className="review-note">Source: {p.source.name}</div>}

        {p.source ? (
          <>
            <div className="cover-frame" style={{ aspectRatio: `${size.w} / ${size.h}` }}>
              <video
                ref={videoRef}
                src={p.source.url}
                preload="auto"
                muted
                playsInline
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  setDuration(v.duration);
                  setSize({ w: v.videoWidth, h: v.videoHeight });
                }}
              />
              {/* Shade everything outside the 3:4 crop. */}
              <div className="cover-crop" style={cropStyle}>
                <div style={safeStyle} />
              </div>
            </div>
            <div className="cover-scrub">
              <input
                type="range"
                min={0}
                max={duration || 0}
                step={0.04}
                value={Math.min(time, duration || 0)}
                onChange={(e) => seek(Number(e.target.value))}
                disabled={!duration}
              />
              <span className="timecode">{fmt(time)} / {fmt(duration)}</span>
            </div>
            <div className="cover-actions">
              {p.cover ? (
                <button className="btn-sm" onClick={() => takeFrame('Replaced')} disabled={busy}>
                  Replace cover with this frame
                </button>
              ) : (
                <button className="btn-sm" onClick={() => takeFrame('Set')} disabled={busy || !duration}>
                  Use this frame as cover
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="review-ok" style={{ marginTop: 12 }}>
            No video yet. Render an MP4 in the studio and use it here, or upload a completed MP4.
          </div>
        )}
      </div>

      <div className="cover-col">
        <div className="label">Cover (Instagram 3:4 grid)</div>
        {p.cover ? (
          <>
            <div className="cover-preview" style={{ aspectRatio: '3 / 4' }}>
              <img src={p.cover.url} alt="Cover preview" />
              <div style={{ ...safeStyle, pointerEvents: 'none' }} />
            </div>
            <div className="review-note">
              {p.cover.width}×{p.cover.height} PNG · frame at {fmt(p.cover.timeSec)} · dashed line = crop-safe area ({COVER_SAFE_INSET * 100}% inset)
            </div>
            <div className="cover-actions">
              <button className="btn-sm" onClick={exportCover}>Export cover (.png)</button>
              <button className="btn-sm" onClick={() => p.onCover(null)}>Remove cover</button>
            </div>
          </>
        ) : (
          <div className="review-ok">No cover selected yet. Scrub to a frame and use it as the cover.</div>
        )}
        <div className="review-note" style={{ marginTop: 12 }}>
          The cover is saved with the project. Replacing it never re-renders the video and never revokes render approval.
        </div>
        {msg && <div className="review-approval" style={{ marginTop: 8 }}>{msg}</div>}
        <div className="review-note">{p.approved ? 'Render approval: approved (unchanged by cover edits).' : 'Render approval: not approved (cover edits do not change this).'}</div>
      </div>
    </div>
  );
}
