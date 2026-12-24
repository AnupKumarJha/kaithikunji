import type { Mask } from './ink.ts';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PageShapes {
  readonly cell: number;
  readonly columns: number;
  readonly rows: number;
  readonly data: Float32Array;
  readonly scale: number;
  readonly width: number;
  readonly height: number;
}

const BINS = 8;
const CELL = 3;

function gaussian2d(src: Float32Array, w: number, h: number, sigma: number): Float32Array {
  const radius = Math.max(1, Math.ceil(sigma * 3));
  const kernel = new Float32Array(radius * 2 + 1);
  let total = 0;
  for (let k = -radius; k <= radius; k++) {
    const v = Math.exp(-(k * k) / (2 * sigma * sigma));
    kernel[k + radius] = v;
    total += v;
  }
  for (let k = 0; k < kernel.length; k++) kernel[k] = (kernel[k] as number) / total;

  const tmp = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        const xx = x + k < 0 ? 0 : x + k >= w ? w - 1 : x + k;
        acc += (src[row + xx] as number) * (kernel[k + radius] as number);
      }
      tmp[row + x] = acc;
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        const yy = y + k < 0 ? 0 : y + k >= h ? h - 1 : y + k;
        acc += (tmp[yy * w + x] as number) * (kernel[k + radius] as number);
      }
      out[y * w + x] = acc;
    }
  }
  return out;
}

/**
 * Builds an 8-bin gradient-orientation cell grid over an ink mask scaled so a line is about 45 px tall.
 * Used by "और कहाँ?" (query-by-example word spotting, spec section 11).
 */
export function describePage(mask: Mask, lineHeight: number): PageShapes {
  const { width: W, height: H, data } = mask;
  const scale = Math.max(1, lineHeight / 45);
  const sw = Math.max(CELL, Math.floor(W / scale));
  const sh = Math.max(CELL, Math.floor(H / scale));

  // Box-average downscale
  const small = new Float32Array(sw * sh);
  for (let y = 0; y < sh; y++) {
    const y0 = Math.floor(y * scale);
    const y1 = Math.min(H, Math.max(y0 + 1, Math.floor((y + 1) * scale)));
    for (let x = 0; x < sw; x++) {
      const x0 = Math.floor(x * scale);
      const x1 = Math.min(W, Math.max(x0 + 1, Math.floor((x + 1) * scale)));
      let sum = 0;
      for (let yy = y0; yy < y1; yy++) {
        const row = yy * W;
        for (let xx = x0; xx < x1; xx++) sum += data[row + xx] as number;
      }
      small[y * sw + x] = sum / ((x1 - x0) * (y1 - y0));
    }
  }

  const g = gaussian2d(small, sw, sh, 0.8);
  const cols = Math.floor(sw / CELL);
  const rows = Math.floor(sh / CELL);
  const planes: Float32Array[] = Array.from({ length: BINS }, () => new Float32Array(rows * cols));

  for (let y = 0; y < rows * CELL; y++) {
    const ym = y > 0 ? y - 1 : 0;
    const yp = y + 1 < sh ? y + 1 : sh - 1;
    const cy = Math.floor(y / CELL);
    for (let x = 0; x < cols * CELL; x++) {
      const xm = x > 0 ? x - 1 : 0;
      const xp = x + 1 < sw ? x + 1 : sw - 1;
      const gx = ((g[y * sw + xp] as number) - (g[y * sw + xm] as number)) * (x > 0 && x + 1 < sw ? 0.5 : 1);
      const gy = ((g[yp * sw + x] as number) - (g[ym * sw + x] as number)) * (y > 0 && y + 1 < sh ? 0.5 : 1);
      const mag = Math.hypot(gx, gy);
      if (mag === 0) continue;
      let ang = Math.atan2(gy, gx) % Math.PI;
      if (ang < 0) ang += Math.PI;
      const bin = Math.min(BINS - 1, Math.floor((ang / Math.PI) * BINS));
      const cx = Math.floor(x / CELL);
      const plane = planes[bin] as Float32Array;
      plane[cy * cols + cx] = (plane[cy * cols + cx] as number) + mag;
    }
  }

  const smoothed = planes.map((p) => gaussian2d(p, cols, rows, 0.6));
  const packed = new Float32Array(rows * cols * BINS);
  for (let i = 0; i < rows * cols; i++) {
    const off = i * BINS;
    for (let b = 0; b < BINS; b++) packed[off + b] = (smoothed[b] as Float32Array)[i] as number;
  }
  return { cell: CELL, columns: cols, rows, data: packed, scale, width: W, height: H };
}

function resizePatch(
  src: Float32Array,
  srcCols: number,
  srcRows: number,
  x0: number,
  y0: number,
  qw: number,
  qh: number,
  dstW: number,
  dstH: number,
): Float32Array {
  const out = new Float32Array(dstW * dstH * BINS);
  for (let dy = 0; dy < dstH; dy++) {
    const sy = y0 + ((dy + 0.5) * qh) / dstH - 0.5;
    const iy0 = Math.max(0, Math.min(srcRows - 1, Math.floor(sy)));
    const iy1 = Math.max(0, Math.min(srcRows - 1, iy0 + 1));
    const fy = Math.max(0, Math.min(1, sy - iy0));
    for (let dx = 0; dx < dstW; dx++) {
      const sx = x0 + ((dx + 0.5) * qw) / dstW - 0.5;
      const ix0 = Math.max(0, Math.min(srcCols - 1, Math.floor(sx)));
      const ix1 = Math.max(0, Math.min(srcCols - 1, ix0 + 1));
      const fx = Math.max(0, Math.min(1, sx - ix0));
      const dstOff = (dy * dstW + dx) * BINS;
      const o00 = (iy0 * srcCols + ix0) * BINS;
      const o10 = (iy0 * srcCols + ix1) * BINS;
      const o01 = (iy1 * srcCols + ix0) * BINS;
      const o11 = (iy1 * srcCols + ix1) * BINS;
      for (let b = 0; b < BINS; b++) {
        const top = (src[o00 + b] as number) * (1 - fx) + (src[o10 + b] as number) * fx;
        const bot = (src[o01 + b] as number) * (1 - fx) + (src[o11 + b] as number) * fx;
        out[dstOff + b] = top * (1 - fy) + bot * fy;
      }
    }
  }
  return out;
}

function overlapRatio(a: Box, b: Box): number {
  const ix0 = Math.max(a.x, b.x);
  const iy0 = Math.max(a.y, b.y);
  const ix1 = Math.min(a.x + a.width, b.x + b.width);
  const iy1 = Math.min(a.y + a.height, b.y + b.height);
  if (ix1 <= ix0 || iy1 <= iy0) return 0;
  const inter = (ix1 - ix0) * (iy1 - iy0);
  const minArea = Math.min(a.width * a.height, b.width * b.height);
  return minArea > 0 ? inter / minArea : 0;
}

/**
 * Slides a chosen word's cell descriptor over the page at 0.9x, 1.0x and 1.1x scale,
 * returning up to `limit` non-overlapping look-alike places (excluding the query word itself).
 */
export function findAgain(
  page: PageShapes,
  word: Box,
  limit = 6,
  lineBands?: readonly { top: number; bottom: number }[],
): { box: Box; likeness: number }[] {
  const step = page.scale * page.cell;
  const x0 = Math.max(0, Math.min(page.columns - 1, Math.round(word.x / step)));
  const y0 = Math.max(0, Math.min(page.rows - 1, Math.round(word.y / step)));
  const x1 = Math.max(x0 + 1, Math.min(page.columns, Math.round((word.x + word.width) / step)));
  const y1 = Math.max(y0 + 1, Math.min(page.rows, Math.round((word.y + word.height) / step)));
  const qw = x1 - x0;
  const qh = y1 - y0;
  if (qw < 2 || qh < 2) return [];

  // Optional row allowlist from detected lines (± 25% of line height)
  let allowedRows: Uint8Array | null = null;
  if (lineBands && lineBands.length > 0) {
    allowedRows = new Uint8Array(page.rows);
    for (const band of lineBands) {
      const pad = (band.bottom - band.top) * 0.25;
      const r0 = Math.max(0, Math.floor((band.top - pad) / step));
      const r1 = Math.min(page.rows - 1, Math.ceil((band.bottom + pad) / step));
      for (let r = r0; r <= r1; r++) allowedRows[r] = 1;
    }
  }

  const hits: { box: Box; likeness: number }[] = [];
  const { data, columns: cols, rows } = page;

  for (const sc of [0.9, 1, 1.1]) {
    const rw = Math.max(3, Math.round(qw * sc));
    const rh = Math.max(3, Math.round(qh * sc));
    if (rw >= cols || rh >= rows) continue;

    const qi = resizePatch(data, cols, rows, x0, y0, qw, qh, rw, rh);
    const nElem = qi.length;
    let qMean = 0;
    for (let i = 0; i < nElem; i++) qMean += qi[i] as number;
    qMean /= nElem;
    let qNormSq = 0;
    for (let i = 0; i < nElem; i++) {
      const v = (qi[i] as number) - qMean;
      qi[i] = v;
      qNormSq += v * v;
    }
    const qNorm = Math.sqrt(qNormSq);
    if (qNorm < 1e-6) continue;

    for (let yy = 0; yy <= rows - rh; yy++) {
      if (allowedRows && !allowedRows[yy + Math.floor(rh / 2)]) continue;
      for (let xx = 0; xx <= cols - rw; xx++) {
        let pSum = 0;
        let pSq = 0;
        let dot = 0;
        let k = 0;
        for (let dy = 0; dy < rh; dy++) {
          const base = ((yy + dy) * cols + xx) * BINS;
          for (let dx = 0; dx < rw * BINS; dx++) {
            const pv = data[base + dx] as number;
            pSum += pv;
            pSq += pv * pv;
            dot += pv * (qi[k++] as number);
          }
        }
        const pVar = Math.max(0, pSq - (pSum * pSum) / nElem);
        const denom = qNorm * (Math.sqrt(pVar) + 1e-6);
        const likeness = dot / denom;
        if (likeness > 0.25) {
          hits.push({
            box: { x: xx * step, y: yy * step, width: rw * step, height: rh * step },
            likeness,
          });
        }
      }
    }
  }

  hits.sort((a, b) => b.likeness - a.likeness);
  const out: { box: Box; likeness: number }[] = [];
  for (const h of hits) {
    if (overlapRatio(h.box, word) > 0.3) continue;
    if (out.some((o) => overlapRatio(h.box, o.box) >= 0.3)) continue;
    out.push(h);
    if (out.length >= limit) break;
  }
  return out;
}
