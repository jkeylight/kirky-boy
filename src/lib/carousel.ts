/**
 * 6-post continuous panorama carousel.
 * One wide image is sliced into N equal 4:5 slides (1080×1350) that read as a
 * single continuous image when swiped in Instagram.
 */

export const CAROUSEL_DEFAULT_SLIDES = 6;
export const CAROUSEL_OUTPUT_WIDTH = 1080;
export const CAROUSEL_OUTPUT_HEIGHT = 1350;

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load the panorama image.'));
    img.src = url;
  });
}

/** Slice a panorama into `count` equal 4:5 PNG blobs, center-cropping each slice. */
export async function slicePanorama(
  img: HTMLImageElement,
  count: number,
  width = CAROUSEL_OUTPUT_WIDTH,
  height = CAROUSEL_OUTPUT_HEIGHT
): Promise<Blob[]> {
  const sliceW = img.width / count;
  const targetRatio = width / height;
  const sourceRatio = sliceW / img.height;

  let sw = sliceW;
  let sh = img.height;
  let sy = 0;
  if (sourceRatio > targetRatio) {
    sw = img.height * targetRatio;
  } else {
    sh = sliceW / targetRatio;
    sy = (img.height - sh) / 2;
  }

  const blobs: Blob[] = [];
  for (let i = 0; i < count; i++) {
    const sx = i * sliceW + (sliceW - sw) / 2;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available.');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode slide.'))),
        'image/png'
      )
    );
    blobs.push(blob);
  }
  return blobs;
}

export function downloadBlob(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ── Minimal ZIP writer (STORE method, no compression) ───────────────────── */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date): { time: number; day: number } {
  return {
    time:
      ((date.getHours() << 11) |
        (date.getMinutes() << 5) |
        (date.getSeconds() >> 1)) &
      0xffff,
    day:
      (((date.getFullYear() - 1980) << 9) |
        ((date.getMonth() + 1) << 5) |
        date.getDate()) &
      0xffff,
  };
}

export function buildZip(
  files: { name: string; data: Uint8Array<ArrayBuffer> }[]
): Blob {
  const chunks: BlobPart[] = [];
  const central: BlobPart[] = [];
  const encoder = new TextEncoder();
  const { time, day } = dosDateTime(new Date());
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const crc = crc32(file.data);

    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 0x0800, true);
    header.setUint16(8, 0, true);
    header.setUint16(10, time, true);
    header.setUint16(12, day, true);
    header.setUint32(14, crc, true);
    header.setUint32(18, file.data.length, true);
    header.setUint32(22, file.data.length, true);
    header.setUint16(26, nameBytes.length, true);
    header.setUint16(28, 0, true);
    chunks.push(new Uint8Array(header.buffer), nameBytes, file.data);

    const record = new DataView(new ArrayBuffer(46));
    record.setUint32(0, 0x02014b50, true);
    record.setUint16(4, 20, true);
    record.setUint16(6, 20, true);
    record.setUint16(8, 0x0800, true);
    record.setUint16(10, 0, true);
    record.setUint16(12, time, true);
    record.setUint16(14, day, true);
    record.setUint32(16, crc, true);
    record.setUint32(20, file.data.length, true);
    record.setUint32(24, file.data.length, true);
    record.setUint16(28, nameBytes.length, true);
    record.setUint32(42, offset, true);
    central.push(new Uint8Array(record.buffer), nameBytes);

    offset += 30 + nameBytes.length + file.data.length;
  }

  const centralStart = offset;
  const centralSize = central.reduce(
    (sum, part) => sum + (part as Uint8Array).length,
    0
  );
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, centralStart, true);

  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], {
    type: 'application/zip',
  });
}

export async function blobsToZipFile(
  blobs: Blob[],
  nameFor: (index: number) => string
): Promise<Blob> {
  const files = await Promise.all(
    blobs.map(async (blob, index) => ({
      name: nameFor(index),
      data: new Uint8Array(await blob.arrayBuffer()),
    }))
  );
  return buildZip(files);
}

/* ── Swipe preview recorder ──────────────────────────────────────────────── */

/**
 * Records the panning viewport as a `.webm` swipe preview — exactly what the
 * carousel looks like when a viewer swipes through it in Instagram.
 */
export async function recordSwipePreview(
  img: HTMLImageElement,
  count: number,
  onProgress?: (index: number) => void
): Promise<Blob> {
  const width = CAROUSEL_OUTPUT_WIDTH;
  const height = CAROUSEL_OUTPUT_HEIGHT;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available.');

  const scale = height / img.height;
  const panWidth = img.width * scale;
  const slideWidth = panWidth / count;

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 8_000_000,
  });
  const parts: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) parts.push(event.data);
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  recorder.start(200);
  const perSlide = 900;
  const total = perSlide * count + 250;
  const start = performance.now();

  await new Promise<void>((resolve) => {
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / total);
      const panX = t * (panWidth - slideWidth);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, -panX, 0, panWidth, height);

      const active = Math.min(count - 1, Math.floor(t * count));
      onProgress?.(active);
      const dotGap = 14;
      const startX = width / 2 - ((count - 1) * dotGap) / 2;
      for (let i = 0; i < count; i++) {
        ctx.beginPath();
        ctx.arc(startX + i * dotGap, height - 26, i === active ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = i === active ? '#ffffff' : 'rgba(255,255,255,0.4)';
        ctx.fill();
      }

      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });

  recorder.stop();
  await stopped;
  return new Blob(parts, { type: 'video/webm' });
}
