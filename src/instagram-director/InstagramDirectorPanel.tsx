import { useRef, useState } from 'react';
import { mapInstagramDirectorToStudio, type DirectorAsset, type DirectorImportPlan } from '../lib/instagramDirector';
type Props = { onClose: () => void; onApply: (plan: DirectorImportPlan, asset: DirectorAsset) => void };
export function InstagramDirectorPanel({ onClose, onApply }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const [plan, setPlan] = useState<DirectorImportPlan | null>(null);
  const [assetId, setAssetId] = useState('');
  const [error, setError] = useState('');
  const asset = plan?.assets.find((item) => item.id === assetId) ?? plan?.assets[0] ?? null;
  const read = async (file?: File) => {
    if (!file) return;
    try { const next = mapInstagramDirectorToStudio(JSON.parse(await file.text()) as unknown); setPlan(next); setAssetId(next.assets[0]?.id ?? ''); setError(''); }
    catch (e) { setPlan(null); setError(e instanceof Error ? e.message : 'Invalid JSON'); }
  };
  const panel: React.CSSProperties = { position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,.75)', display: 'grid', placeItems: 'center', padding: 20 };
  const card: React.CSSProperties = { background: '#15151a', color: '#fff', border: '1px solid #444', borderRadius: 12, padding: 22, width: 'min(900px,96vw)', maxHeight: '90vh', overflow: 'auto' };
  const muted: React.CSSProperties = { color: '#aaa', fontSize: 12, lineHeight: 1.5 };
  return <div style={panel} role="dialog" aria-modal="true"><section style={card}>
    <button onClick={onClose} style={{ float: 'right' }}>Close</button>
    <h2>Instagram Director storyboard import</h2>
    <p style={muted}>Choose the Portable Build Handoff JSON. Inspect the asset and its ordered storyboard before applying.</p>
    <input ref={ref} type="file" accept=".json,application/json" onChange={(e) => { void read(e.target.files?.[0]); e.currentTarget.value = ''; }} />
    {error && <p style={{ color: '#ff8888' }}>{error}</p>}
    {plan && <><h3>{plan.brandName} · {plan.campaignName || 'Campaign'}</h3><p>{plan.creativeDirection}</p>
      <p style={muted}>{plan.assets.length} assets · Suggested format: {plan.suggestedFormat?.id ?? 'Custom'}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{plan.assets.map((item) => <button key={item.id} onClick={() => setAssetId(item.id)}>{item.type} · {item.id}</button>)}</div>
      {asset && <><h3>{asset.objective}</h3><p>{asset.canvas.width} × {asset.canvas.height} · {asset.canvas.ratio}</p><p>{asset.caption}</p><p>CTA: {asset.cta}</p>
        {asset.frames.map((frame) => <article key={frame.index} style={{ border: '1px solid #444', borderRadius: 8, padding: 12, margin: '8px 0' }}><strong>Frame {frame.index} · {frame.start_seconds ?? '—'}s · {frame.duration_seconds ?? '—'}s</strong><p>{frame.visual}</p><p style={muted}>{frame.purpose}</p><p><strong>{frame.on_screen_text}</strong></p>{frame.camera && <p style={muted}>Camera: {frame.camera}</p>}{frame.motion && <p style={muted}>Motion: {frame.motion}</p>}</article>)}
        <button disabled={!asset} onClick={() => asset && onApply(plan, asset)}>Apply selected asset to Studio</button>
      </>}
      {[...plan.warnings, ...plan.rendererNotes].map((note, i) => <p key={i} style={muted}>{note}</p>)}
    </>}
  </section></div>;
}
