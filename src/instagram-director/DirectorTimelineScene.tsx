import type { CSSProperties } from 'react';
import type { DirectorAsset, DirectorFrame } from '../lib/instagramDirector';
export function directorDuration(asset: DirectorAsset): number {
  const declared = asset.export?.duration_seconds;
  const frameEnd = asset.frames.reduce((end, frame) => Math.max(end, (frame.start_seconds ?? 0) + (frame.duration_seconds ?? 0)), 0);
  return Math.max(1, Math.min(60, Number(declared) > 0 ? Number(declared) : frameEnd || asset.frames.length * 2));
}
function frameWindow(frames: DirectorFrame[], duration: number) {
  let cursor = 0;
  return frames.map((frame, index) => {
    const start = frame.start_seconds == null ? cursor : Math.max(0, frame.start_seconds);
    const nextStart = frames[index + 1]?.start_seconds;
    const fallback = nextStart != null ? Math.max(0.2, nextStart - start) : Math.max(0.2, (duration - start) / Math.max(1, frames.length - index));
    const length = Math.max(0.2, frame.duration_seconds ?? fallback); cursor = start + length;
    return { frame, start, end: Math.min(duration, start + length) };
  });
}
const PALETTES = [['#111827','#334155'],['#201a18','#704b3b'],['#111c1b','#28534a'],['#21152b','#543b68'],['#17191f','#50515d'],['#242016','#66552e']];
export function DirectorTimelineScene({ asset, brandName, progress, durationSec, width, height }: { asset: DirectorAsset; brandName: string; progress: number; durationSec: number; width: number; height: number }) {
  const windows = frameWindow(asset.frames, durationSec);
  const time = Math.max(0, Math.min(durationSec - 0.001, progress * durationSec));
  const found = windows.findIndex((item) => time >= item.start && time < item.end);
  const activeIndex = found < 0 ? Math.max(0, windows.length - 1) : found;
  const active = windows[activeIndex];
  if (!active) return <div style={{ position:'absolute', inset:0, background:'#111', color:'#fff', display:'grid', placeItems:'center' }}>No storyboard frames</div>;
  const colors = PALETTES[activeIndex % PALETTES.length];
  const local = Math.max(0, Math.min(1, (time-active.start)/Math.max(0.2,active.end-active.start)));
  const fade = Math.min(1, local*5, (1-local)*5);
  const u = Math.min(width,height)/1080; const f = active.frame;
  const base: CSSProperties = { position:'absolute', inset:0, overflow:'hidden', color:'#fff', background:'radial-gradient(ellipse at '+(35+local*30)+'% '+(25+local*25)+'%, '+colors[1]+', '+colors[0]+' 72%)', fontFamily:'Inter, Arial, sans-serif' };
  return <div style={base} data-director-frame={f.index}>
    <div style={{ position:'absolute', inset:'7%', border:'1px solid rgba(255,255,255,.18)', opacity:.55 }} />
    <div style={{ position:'absolute', left:'9%', top:'8%', right:'9%', display:'flex', justifyContent:'space-between', fontSize:Math.max(10,12*u), letterSpacing:'.16em', textTransform:'uppercase', opacity:.72 }}><span>{brandName}</span><span>{String(f.index).padStart(2,'0')} / {String(asset.frames.length).padStart(2,'0')}</span></div>
    <div style={{ position:'absolute', inset:'18% 9% 20%', display:'flex', flexDirection:'column', justifyContent:'center', alignItems:'flex-start', opacity:fade, transform:'translateY('+(1-local)*18+'px)' }}>
      <div style={{ fontSize:Math.max(10,13*u), letterSpacing:'.2em', textTransform:'uppercase', opacity:.72, marginBottom:'4%' }}>{f.purpose}</div>
      <div style={{ fontSize:'clamp(28px, '+Math.min(12,8+(f.on_screen_text.length<22?2:0))+'vw, '+Math.round(Math.min(width,height)*.105)+'px)', lineHeight:.98, fontWeight:850, letterSpacing:'-.045em', maxWidth:'95%', whiteSpace:'pre-wrap' }}>{f.on_screen_text || f.visual}</div>
      <div style={{ width:'18%', height:3, background:'#fff', marginTop:'7%', transform:'scaleX('+(0.4+local*.6)+')', transformOrigin:'left' }} />
    </div>
    <div style={{ position:'absolute', left:'9%', right:'9%', bottom:'9%', fontSize:Math.max(10,13*u), lineHeight:1.45, opacity:.72, maxHeight:'13%', overflow:'hidden' }}>{f.visual}</div>
    <div style={{ position:'absolute', left:0, bottom:0, height:4, width:(progress*100)+'%', background:'#fff' }} />
  </div>;
}