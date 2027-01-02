import { useEffect } from 'react';
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion';
import type { DirectorAsset } from '../src/lib/instagramDirector';
import { DirectorTimelineScene } from '../src/instagram-director/DirectorTimelineScene';
export type DirectorExportProps = { asset: DirectorAsset; brandName: string; durationSec: number };
export const DirectorExportScene: React.FC<DirectorExportProps> = ({ asset, brandName, durationSec }) => {
  const frame = useCurrentFrame(); const { durationInFrames, width, height } = useVideoConfig();
  useEffect(() => { const handle = delayRender('Preparing Director timeline'); Promise.resolve().then(() => continueRender(handle)); }, []);
  const progress = durationInFrames > 0 ? frame/durationInFrames : 0;
  return <AbsoluteFill style={{ background:'#111' }}><DirectorTimelineScene asset={asset} brandName={brandName} progress={progress} durationSec={durationSec} width={width} height={height} /></AbsoluteFill>;
};