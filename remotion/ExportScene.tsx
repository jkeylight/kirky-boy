import { useEffect } from 'react';
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion';
import { KirkyScene, type SceneProps } from '../src/scene/KirkyScene';

/**
 * Remotion wrapper around the shared KirkyScene.
 * Progress is frame / durationInFrames — the same 0..1 the studio preview uses.
 */
export type ExportProps = Omit<SceneProps, 'width' | 'height' | 'progress'> & {
  durationSec: number;
  fps: number;
};

function loadImage(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = () => resolve(); // a broken asset must not hang the render
    img.src = src;
  });
}

export const ExportScene: React.FC<ExportProps> = (props) => {
  const frame = useCurrentFrame();
  const { durationInFrames, width, height } = useVideoConfig();

  useEffect(() => {
    // Every image is decoded before the first frame is captured — no blank or half-loaded frames.
    const handle = delayRender('Loading scene images');
    const srcs = [...props.images, props.logoUrl, props.panoramaUrl].filter(Boolean);
    Promise.all(srcs.map(loadImage)).then(() => continueRender(handle));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const progress = durationInFrames > 0 ? frame / durationInFrames : 0;

  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <KirkyScene {...props} width={width} height={height} progress={progress} />
    </AbsoluteFill>
  );
};
