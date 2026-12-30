import { Composition } from 'remotion';
import { STYLE_TEMPLATES } from '../src/lib/templates';
import { ExportScene, type ExportProps } from './ExportScene';

/** Same composition IDs the server maps presets to (server.mjs › PRESET_TO_COMP). */
const PRESETS = [
  { id: 'Kirkyboy-16x9-Landscape', width: 1920, height: 1080 },
  { id: 'Kirkyboy-9x16-Reels', width: 1080, height: 1920 },
  { id: 'Kirkyboy-4x5-IGFeed', width: 1080, height: 1350 },
  { id: 'Kirkyboy-1x1-Square', width: 1080, height: 1080 },
  { id: 'Kirkyboy-3x4-Cover', width: 1080, height: 1440 },
  { id: 'Kirkyboy-21x9-Ultrawide', width: 2520, height: 1080 },
];

const DEFAULT_PROPS: ExportProps = {
  template: STYLE_TEMPLATES[0],
  copy: { brandName: 'Kirkyboy', headline: '', shout: '', ctaText: '', site: '' },
  toggles: { text: true, brandName: true, shout: true, headline: true, cta: true, logo: true },
  typography: { fontFamily: 'Inter, sans-serif', fontWeight: 700, fontScale: 1, textAnim: 'fade-rise' },
  images: [],
  logoUrl: '',
  panoramaUrl: '',
  slideCount: 6,
  fx: [],
  fps: 60,
  durationSec: 7,
};

export const RemotionRoot = () => (
  <>
    {PRESETS.map((p) => (
      <Composition
        key={p.id}
        id={p.id}
        component={ExportScene}
        width={p.width}
        height={p.height}
        fps={60}
        durationInFrames={420}
        defaultProps={DEFAULT_PROPS as unknown as Record<string, unknown>}
        calculateMetadata={({ props }) => {
          const real = props as unknown as ExportProps;
          const fps = real.fps === 24 || real.fps === 30 || real.fps === 60 ? real.fps : 60;
          const durationSec = Math.min(30, Math.max(5, Number(real.durationSec) || 7));
          return {
            width: p.width,
            height: p.height,
            fps,
            durationInFrames: Math.round(durationSec * fps),
            props: { ...real, fps, durationSec } as unknown as Record<string, unknown>,
          };
        }}
      />
    ))}
  </>
);
