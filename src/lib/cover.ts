// Reel cover frames (Phase 4).
//
// A cover is one frame of a completed MP4, cropped to the Instagram profile-grid ratio (3:4) and
// saved as a PNG. The frame is read in the browser from the video file, so the video is never
// re-rendered, and replacing the cover does not touch the render approval.

export const COVER_W = 1080;
export const COVER_H = 1440; // 3:4, the profile-grid tile size
/** Crop-safe boundary: keep key text inside this share of each edge. A design guide, not a platform rule. */
export const COVER_SAFE_INSET = 0.06;

export interface CoverValue {
  url: string; // blob: URL for this session; stored as an asset in saved projects
  timeSec: number;
  width: number;
  height: number;
}

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/** Centred 3:4 crop of a source frame. Wider sources lose their sides; taller sources lose top and bottom. */
export function coverCrop(srcW: number, srcH: number): CropRect {
  const target = COVER_W / COVER_H;
  if (srcW / srcH > target) {
    const sw = srcH * target;
    return { sx: (srcW - sw) / 2, sy: 0, sw, sh: srcH };
  }
  const sh = srcW / target;
  return { sx: 0, sy: (srcH - sh) / 2, sw: srcW, sh };
}

/** Keep a requested time inside the video. Bad or missing values become 0. */
export function clampTime(t: number, duration: number): number {
  if (!Number.isFinite(t) || t < 0 || !Number.isFinite(duration) || duration <= 0) return 0;
  return Math.min(t, Math.max(0, duration - 0.001));
}

/** Seek the video to `timeSec` and draw its 3:4 crop to a 1080×1440 PNG. */
export async function captureCoverFrame(
  video: HTMLVideoElement,
  timeSec: number,
): Promise<{ blob: Blob; width: number; height: number; timeSec: number }> {
  if (video.readyState < 1 || !video.videoWidth || !video.videoHeight) {
    throw new Error('The video is not loaded yet.');
  }
  const t = clampTime(timeSec, video.duration);
  if (Math.abs(video.currentTime - t) > 0.0005 || video.seeking) {
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        video.removeEventListener('seeked', onSeeked);
        video.removeEventListener('error', onError);
      };
      const onSeeked = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error('Could not seek the video.'));
      };
      video.addEventListener('seeked', onSeeked);
      video.addEventListener('error', onError);
      video.currentTime = t;
    });
  }
  const canvas = document.createElement('canvas');
  canvas.width = COVER_W;
  canvas.height = COVER_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');
  const crop = coverCrop(video.videoWidth, video.videoHeight);
  ctx.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, COVER_W, COVER_H);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed.'))), 'image/png'),
  );
  return { blob, width: COVER_W, height: COVER_H, timeSec: t };
}
