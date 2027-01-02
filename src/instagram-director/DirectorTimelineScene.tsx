import type { CSSProperties } from 'react';
import type { DirectorAsset, DirectorFrame } from '../lib/instagramDirector';

export type DirectorFrameWindow = { frame: DirectorFrame; start: number; end: number };

export function directorDuration(asset: DirectorAsset): number {
  const declared = Number(asset.export?.duration_seconds) || 0;
  const frameEnd = asset.frames.reduce((end, frame) =>
    Math.max(end, Math.max(0, frame.start_seconds ?? 0) + Math.max(0, frame.duration_seconds ?? 0)), 0);
  return Math.max(1, Math.min(60, Math.max(declared, frameEnd, asset.frames.length * 0.2)));
}

/** Resolve missing frame timings in storyboard order and prevent adjacent shots from overlapping. */
export function directorFrameWindows(frames: DirectorFrame[], duration: number): DirectorFrameWindow[] {
  let cursor = 0;
  return frames.map((frame, index) => {
    const start = Math.max(0, frame.start_seconds == null ? cursor : frame.start_seconds);
    const nextStart = frames[index + 1]?.start_seconds;
    const available = nextStart == null ? duration - start : Math.max(0.2, nextStart - start);
    const requested = frame.duration_seconds == null
      ? (available > 0 ? available : Math.max(0.2, (duration - start) / Math.max(1, frames.length - index)))
      : frame.duration_seconds;
    const length = Math.max(0.2, Math.min(Math.max(0.2, requested), Math.max(0.2, available)));
    const end = Math.min(duration, start + length);
    cursor = end;
    return { frame, start, end: Math.max(start + 0.01, end) };
  });
}

const PALETTES = [['#111827','#334155'],['#201a18','#704b3b'],['#111c1b','#28534a'],['#21152b','#543b68'],['#17191f','#50515d'],['#242016','#66552e']];

export function DirectorTimelineScene({ asset, brandName, progress, durationSec, width, height }: {
  asset: DirectorAsset; brandName: string; progress: number; durationSec: number; width: number; height: number;
}) {
  const windows = directorFrameWindows(asset.frames, durationSec);
  const time = Math.max(0, Math.min(durationSec - 0.001, progress * durationSec));
  const found = windows.findIndex((item) => time >= item.start && time < item.end);
  const activeIndex = found < 0 ? Math.max(0, windows.findIndex((item) => time < item.start)) : found;
  const active = windows[Math.max(0, activeIndex)] ?? windows[windows.length - 1];
  if (!active) return <div style={{ position:'absolute', inset:0, background:'#111', color:'#fff', display:'grid', placeItems:'center' }}>No storyboard frames</div>;

  const colors = PALETTES[windows.indexOf(active) % PALETTES.length];
  const local = Math.max(0, Math.min(1, (time-active.start)/Math.max(0.2,active.end-active.start)));
  const fade = Math.min(1, local*7, (1-local)*7);
  const u = Math.min(width,height)/1080;
  const f = active.frame;
  const customColor = f.color?.match(/#[0-9a-fA-F]{6}/)?.[0];
  const accent = customColor ?? '#ffffff';
  const base: CSSProperties = {
    position:'absolute', inset:0, overflow:'hidden', color:'#fff',
    background:'radial-gradient(ellipse at '+(35+local*30)+'% '+(25+local*25)+'%, '+colors[1]+', '+colors[0]+' 72%)',
    fontFamily:'Inter, Arial, sans-serif',
  };
  const small: CSSProperties = { fontSize:Math.max(10,12*u), letterSpacing:'.12em', textTransform:'uppercase', opacity:.7 };
  return <div style={base} data-director-frame={f.index}>
    <div style={{ position:'absolute', inset:'7%', border:'1px solid rgba(255,255,255,.18)', opacity:.55 }} />
    <div style={{ position:'absolute', left:'9%', top:'8%', right:'9%', display:'flex', justifyContent:'space-between', ...small }}>
      <span>{brandName}</span><span>{String(f.index).padStart(2,'0')} / {String(asset.frames.length).padStart(2,'0')}</span>
    </div>
    <div style={{ position:'absolute', inset:'18% 9% 22%', display:'flex', flexDirection:'column', justifyContent:'center', alignItems:'flex-start', opacity:fade, transform:'translateY('+(1-local)*18+'px)' }}>
      <div style={{ ...small, letterSpacing:'.2em', marginBottom:'4%' }}>{f.purpose}</div>
      <div style={{ fontSize:'clamp(28px, '+Math.min(12,8+(f.on_screen_text.length<22?2:0))+'vw, '+Math.round(Math.min(width,height)*.105)+'px)', lineHeight:.98, fontWeight:850, letterSpacing:'-.045em', maxWidth:'95%', whiteSpace:'pre-wrap', textShadow:'0 3px 24px rgba(0,0,0,.2)' }}>
        {f.on_screen_text || f.visual}
      </div>
      {f.typography && <div style={{ ...small, marginTop:'4%', opacity:.8 }}>TYPE · {f.typography}</div>}
      <div style={{ width:'18%', height:3, background:accent, marginTop:'6%', transform:'scaleX('+(0.4+local*.6)+')', transformOrigin:'left' }} />
    </div>
    <div style={{ position:'absolute', left:'9%', right:'9%', bottom:'8%', fontSize:Math.max(10,12*u), lineHeight:1.4, opacity:.76, maxHeight:'16%', overflow:'hidden' }}>
      <div>{f.visual}</div>
      {(f.camera || f.lighting || f.composition) && <div style={{ ...small, marginTop:7, fontSize:Math.max(9,10*u) }}>
        {[f.camera && 'CAMERA · '+f.camera, f.lighting && 'LIGHT · '+f.lighting, f.composition && 'FRAME · '+f.composition].filter(Boolean).join('  /  ')}
      </div>}
    </div>
    <div style={{ position:'absolute', left:0, bottom:0, height:4, width:(progress*100)+'%', background:accent }} />
  </div>;
}

export function DirectorTimelineStrip({ asset, durationSec, progress, onSeek }: {
  asset: DirectorAsset; durationSec: number; progress: number; onSeek: (progress: number) => void;
}) {
  const windows = directorFrameWindows(asset.frames, durationSec);
  const time = progress * durationSec;
  const active = windows.findIndex((item) => time >= item.start && time < item.end);
  const muted: CSSProperties = { color:'#9696a3', fontSize:10, letterSpacing:'.08em', textTransform:'uppercase' };
  return <div style={{ display:'grid', gap:7, padding:'0 2px 10px' }}>
    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
      <span style={muted}>SHOT TIMELINE · {asset.frames.length} FRAMES</span>
      <span style={muted}>{active >= 0 ? 'SHOT '+String(active+1).padStart(2,'0') : 'GAP'} · {time.toFixed(1)}s</span>
    </div>
    <div style={{ display:'flex', gap:4, width:'100%', minHeight:36 }}>
      {windows.map((item, index) => {
        const widthPct = Math.max(3, ((item.end-item.start)/durationSec)*100);
        const selected = index === active;
        return <button key={item.frame.index} title={'Frame '+item.frame.index+' · '+item.frame.purpose+' · '+item.start.toFixed(1)+'–'+item.end.toFixed(1)+'s'}
          onClick={() => onSeek(Math.max(0, Math.min(.999, item.start/durationSec)))}
          style={{ flex:widthPct+' 1 0%', minWidth:24, border:selected?'2px solid #fff':'1px solid #494953', borderRadius:5, background:selected?'#555562':'#25252d', color:'#fff', cursor:'pointer', padding:'4px 5px', textAlign:'left', overflow:'hidden' }}>
          <span style={{ display:'block', fontSize:10, fontWeight:800 }}>{String(item.frame.index).padStart(2,'0')}</span>
          <span style={{ display:'block', fontSize:9, opacity:.72, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{item.frame.purpose}</span>
        </button>;
      })}
    </div>
  </div>;
}
