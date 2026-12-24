import { findInk, findLines, findTilt, flatten, type Transcript } from '../core/index.ts';

export type Edges = { left: number; right: number; top: number; bottom: number };
export const whole: Edges = { left: 0, top: 0, right: 0, bottom: 0 };

function surface(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  return ctx;
}

// Expand the rotated bounds so a quarter-turn never clips a portrait document.
// The preview, detector, bands, tracing layer and exports all use this same raster.
export function straighten(
  img: HTMLImageElement,
  degrees: number,
  edges: Edges,
  contrast: number,
  bw: boolean,
  limit = 2400,
) {
  const w = img.naturalWidth,
    h = img.naturalHeight;
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad)),
    sin = Math.abs(Math.sin(rad));
  const rw = w * cos + h * sin,
    rh = h * cos + w * sin;
  const scale = Math.min(1, limit / Math.max(rw, rh));
  const W = Math.round(rw * scale),
    H = Math.round(rh * scale);
  const ctx = surface(
    Math.max(1, Math.round((W * (100 - edges.left - edges.right)) / 100)),
    Math.max(1, Math.round((H * (100 - edges.top - edges.bottom)) / 100)),
  );
  ctx.translate(W * (0.5 - edges.left / 100), H * (0.5 - edges.top / 100));
  ctx.rotate(rad);
  ctx.scale(scale, scale);
  ctx.filter = `grayscale(1) contrast(${contrast})`;
  ctx.drawImage(img, -w / 2, -h / 2);
  if (bw) {
    const { width, height } = ctx.canvas;
    const pixels = ctx.getImageData(0, 0, width, height);
    const data = Uint8Array.from({ length: width * height }, (_, i) => pixels.data[4 * i]!);
    const mask = findInk(flatten({ data, width, height }), { minSpeck: 4 });
    for (let i = 0; i < data.length; i++) pixels.data.fill(mask.data[i] ? 0 : 255, 4 * i, 4 * i + 3);
    ctx.putImageData(pixels, 0, 0);
  }
  return ctx.canvas;
}

function ink(photo: HTMLCanvasElement) {
  const scale = Math.min(1, 900 / photo.width);
  const width = Math.round(photo.width * scale),
    height = Math.round(photo.height * scale);
  const ctx = surface(width, height);
  ctx.drawImage(photo, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const data = Uint8Array.from({ length: width * height }, (_, i) =>
    Math.round((pixels[4 * i]! + pixels[4 * i + 1]! + pixels[4 * i + 2]!) / 3),
  );
  return findInk(flatten({ data, width, height }), { minSpeck: 9 });
}
export function autoTilt(photo: HTMLCanvasElement) {
  return findTilt(ink(photo));
}
export function bandsFor(photo: HTMLCanvasElement) {
  const mask = ink(photo);
  const scale = photo.height / mask.height;
  return findLines(mask).map((b) => ({
    top: Math.round(b.top * scale),
    bottom: Math.min(photo.height, Math.round(b.bottom * scale)),
    words: [],
    done: false,
  }));
}

export async function checkedPhoto(url: unknown, t: Transcript) {
  // Never hand an arbitrary saved URL to the browser. Accept our own JPEG exports only.
  if (typeof url !== 'string' || !url.startsWith('data:image/jpeg;base64,/9j/'))
    throw new Error('Missing photo');
  const img = new Image();
  img.src = url;
  await img.decode();
  if (
    img.naturalWidth !== t.block.width ||
    img.naturalHeight !== t.block.height ||
    Math.max(img.naturalWidth, img.naturalHeight) > 2400
  )
    throw new Error('Photo dimensions do not match');
  return url;
}
