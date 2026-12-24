export interface Grey {
  width: number;
  height: number;
  data: Uint8Array;
}

/** Binary ink mask: 1 is ink, 0 is background. */
export interface Mask {
  width: number;
  height: number;
  data: Uint8Array;
}

export type Point = readonly [number, number];

function integral(data: Uint8Array, w: number, h: number): { sum: Float64Array; sumSq: Float64Array } {
  const stride = w + 1;
  const sum = new Float64Array((h + 1) * stride);
  const sumSq = new Float64Array((h + 1) * stride);
  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    let rowSq = 0;
    const rowOff = y * w;
    const outOff = (y + 1) * stride;
    const prevOff = y * stride;
    for (let x = 0; x < w; x++) {
      const v = data[rowOff + x] as number;
      rowSum += v;
      rowSq += v * v;
      sum[outOff + x + 1] = (sum[prevOff + x + 1] as number) + rowSum;
      sumSq[outOff + x + 1] = (sumSq[prevOff + x + 1] as number) + rowSq;
    }
  }
  return { sum, sumSq };
}

function boxSum(sat: Float64Array, stride: number, x0: number, y0: number, x1: number, y1: number): number {
  return (
    (sat[y1 * stride + x1] as number) -
    (sat[y0 * stride + x1] as number) -
    (sat[y1 * stride + x0] as number) +
    (sat[y0 * stride + x0] as number)
  );
}

/**
 * Flattens uneven page illumination by dividing by the local mean over a square window and scaling to 200.
 * Matches the prototype setting (window 61 px at 1,000 px block width).
 */
export function flatten(grey: Grey, window = 61): Grey {
  const { width: w, height: h, data } = grey;
  const out = new Uint8Array(w * h);
  if (w === 0 || h === 0) return { width: w, height: h, data: out };
  const half = Math.max(1, Math.floor(window / 2));
  const { sum } = integral(data, w, h);
  const stride = w + 1;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - half);
    const y1 = Math.min(h, y + half + 1);
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - half);
      const x1 = Math.min(w, x + half + 1);
      const area = (x1 - x0) * (y1 - y0);
      const bg = boxSum(sum, stride, x0, y0, x1, y1) / area;
      const v = ((data[row + x] as number) / Math.max(bg, 1)) * 200;
      out[row + x] = v >= 255 ? 255 : v <= 0 ? 0 : Math.round(v);
    }
  }
  return { width: w, height: h, data: out };
}

/**
 * Separates ink from paper using Sauvola's local threshold (window 31, k 0.2, R 128) and removes small specks.
 */
export function findInk(grey: Grey, options: { window?: number; k?: number; minSpeck?: number } = {}): Mask {
  const { width: w, height: h, data } = grey;
  const out = new Uint8Array(w * h);
  if (w === 0 || h === 0) return { width: w, height: h, data: out };
  const win = options.window ?? 31;
  const k = options.k ?? 0.2;
  const minSpeck = options.minSpeck ?? 9;
  const half = Math.max(1, Math.floor(win / 2));
  const { sum, sumSq } = integral(data, w, h);
  const stride = w + 1;
  const R = 128;

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - half);
    const y1 = Math.min(h, y + half + 1);
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - half);
      const x1 = Math.min(w, x + half + 1);
      const area = (x1 - x0) * (y1 - y0);
      const mean = boxSum(sum, stride, x0, y0, x1, y1) / area;
      const meanSq = boxSum(sumSq, stride, x0, y0, x1, y1) / area;
      const std = Math.sqrt(Math.max(0, meanSq - mean * mean));
      const thresh = mean * (1 + k * (std / R - 1));
      if ((data[row + x] as number) < thresh) out[row + x] = 1;
    }
  }

  if (minSpeck > 1) removeSpecks(out, w, h, minSpeck);
  return { width: w, height: h, data: out };
}

function removeSpecks(mask: Uint8Array, w: number, h: number, minSpeck: number): void {
  const n = w * h;
  const visited = new Uint8Array(n);
  const queue = new Int32Array(n);
  const comp: number[] = [];

  for (let i = 0; i < n; i++) {
    if (!mask[i] || visited[i]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;
    comp.length = 0;

    while (head < tail) {
      const cur = queue[head++] as number;
      comp.push(cur);
      const x = cur % w;
      const y = (cur - x) / w;
      if (x > 0 && mask[cur - 1] && !visited[cur - 1]) {
        visited[cur - 1] = 1;
        queue[tail++] = cur - 1;
      }
      if (x + 1 < w && mask[cur + 1] && !visited[cur + 1]) {
        visited[cur + 1] = 1;
        queue[tail++] = cur + 1;
      }
      if (y > 0 && mask[cur - w] && !visited[cur - w]) {
        visited[cur - w] = 1;
        queue[tail++] = cur - w;
      }
      if (y + 1 < h && mask[cur + w] && !visited[cur + w]) {
        visited[cur + w] = 1;
        queue[tail++] = cur + w;
      }
    }
    if (comp.length < minSpeck) {
      for (const idx of comp) mask[idx] = 0;
    }
  }
}

function gaussian1d(input: Float64Array, sigma: number): Float64Array {
  const n = input.length;
  const out = new Float64Array(n);
  if (n === 0 || sigma <= 0) {
    out.set(input);
    return out;
  }
  const radius = Math.max(1, Math.ceil(sigma * 3));
  const kernel = new Float64Array(radius * 2 + 1);
  let total = 0;
  for (let k = -radius; k <= radius; k++) {
    const v = Math.exp(-(k * k) / (2 * sigma * sigma));
    kernel[k + radius] = v;
    total += v;
  }
  for (let k = 0; k < kernel.length; k++) kernel[k] = (kernel[k] as number) / total;

  for (let i = 0; i < n; i++) {
    let acc = 0;
    for (let k = -radius; k <= radius; k++) {
      const idx = i + k < 0 ? 0 : i + k >= n ? n - 1 : i + k;
      acc += (input[idx] as number) * (kernel[k + radius] as number);
    }
    out[i] = acc;
  }
  return out;
}

/**
 * Estimates page tilt between -4 and +4 degrees (in 0.5-degree steps) by maximising row-profile sharpness.
 */
export function findTilt(mask: Mask): number {
  const { width: w, height: h, data } = mask;
  if (w === 0 || h === 0) return 0;
  // Collect ink coordinates (subsampled on huge masks so tilt stays well under 50 ms on a phone).
  const step = w * h > 400_000 ? 2 : 1;
  const xs: number[] = [];
  const ys: number[] = [];
  const cx = w / 2;
  const cy = h / 2;
  for (let y = 0; y < h; y += step) {
    const row = y * w;
    for (let x = 0; x < w; x += step) {
      if (data[row + x]) {
        xs.push(x - cx);
        ys.push(y - cy);
      }
    }
  }
  if (xs.length < 16) return 0;

  let bestScore = -1;
  let bestAngle = 0;
  const profile = new Float64Array(h);

  for (let deg = -4; deg <= 4.001; deg += 0.5) {
    const rad = (deg * Math.PI) / 180;
    const sin = Math.sin(rad);
    const cos = Math.cos(rad);
    profile.fill(0);
    for (let i = 0; i < xs.length; i++) {
      const ry = Math.round((xs[i] as number) * sin + (ys[i] as number) * cos + cy);
      if (ry >= 0 && ry < h) profile[ry] = (profile[ry] as number) + 1;
    }
    const smooth = gaussian1d(profile, 2);
    let score = 0;
    for (let i = 1; i < h; i++) {
      const d = (smooth[i] as number) - (smooth[i - 1] as number);
      score += d * d;
    }
    if (score > bestScore) {
      bestScore = score;
      bestAngle = Math.round(deg * 2) / 2;
    }
  }
  return bestAngle;
}

function percentile(values: Float64Array, p: number): number {
  if (values.length === 0) return 0;
  const sorted = Float64Array.from(values).sort();
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((p / 100) * (sorted.length - 1))));
  return sorted[idx] as number;
}

/**
 * Finds horizontal text-line bands inside a cropped writing block using autocorrelation spacing and profile peaks.
 */
export function findLines(mask: Mask): { top: number; bottom: number }[] {
  const { width: w, height: h, data } = mask;
  if (w === 0 || h < 8) return [];
  const profile = new Float64Array(h);
  let totalInk = 0;
  for (let y = 0; y < h; y++) {
    let s = 0;
    const row = y * w;
    for (let x = 0; x < w; x++) s += data[row + x] as number;
    profile[y] = s;
    totalInk += s;
  }
  if (totalInk === 0) return [];

  const g3 = gaussian1d(profile, 3);
  const g60 = gaussian1d(profile, 60);
  const detrend = new Float64Array(h);
  for (let i = 0; i < h; i++) detrend[i] = (g3[i] as number) - (g60[i] as number);

  const lo = Math.min(22, Math.max(8, Math.floor(h / 8)));
  const hi = Math.min(180, Math.floor(h / 2));
  const ac = new Float64Array(hi + 1);
  for (let lag = Math.max(1, lo - 1); lag <= hi; lag++) {
    let s = 0;
    const n = h - lag;
    for (let i = 0; i < n; i++) s += (detrend[i] as number) * (detrend[i + lag] as number);
    ac[lag] = s / n;
  }

  const acPeaks: number[] = [];
  let maxAc = 0;
  for (let i = lo; i < hi; i++) {
    const v = ac[i] as number;
    if (v >= (ac[i - 1] as number) && v > (ac[i + 1] as number)) {
      acPeaks.push(i);
      if (v > maxAc) maxAc = v;
    }
  }
  const period =
    acPeaks.find((i) => (ac[i] as number) > 0.6 * maxAc) ?? Math.min(60, Math.max(24, Math.floor(h / 6)));

  const smooth = gaussian1d(profile, Math.max(2, period * 0.13));
  const threshold = 0.18 * percentile(smooth, 95);
  const candidates: number[] = [];
  for (let i = 1; i < h - 1; i++) {
    const v = smooth[i] as number;
    if (v >= (smooth[i - 1] as number) && v > (smooth[i + 1] as number) && v > threshold) {
      candidates.push(i);
    }
  }
  candidates.sort((a, b) => (smooth[b] as number) - (smooth[a] as number));

  const centres: number[] = [];
  for (const idx of candidates) {
    if (centres.every((c) => Math.abs(idx - c) > 0.55 * period)) centres.push(idx);
  }
  centres.sort((a, b) => a - b);

  const halfBand = Math.round(period * 0.52);
  return centres.map((c, idx) => {
    const prev = idx > 0 ? Math.round(((centres[idx - 1] as number) + c) / 2) : c - halfBand;
    const next = idx + 1 < centres.length ? Math.round((c + (centres[idx + 1] as number)) / 2) : c + halfBand;
    const top = Math.max(0, Math.max(c - halfBand, prev));
    const bottom = Math.min(h, Math.min(c + halfBand, next));
    return { top, bottom: Math.max(top + 4, bottom) };
  });
}

/** Zhang and Suen (1984) morphological skeletonisation, returning thinned ink coordinates `[x, y]`. */
export function thin(mask: Mask): Point[] {
  const { width: w, height: h, data } = mask;
  if (w === 0 || h === 0) return [];
  const W = w + 2;
  const a = new Uint8Array((w + 2) * (h + 2));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[y * w + x]) a[(y + 1) * W + x + 1] = 1;
    }
  }
  const N = [-W, -W + 1, 1, W + 1, W, W - 1, -1, -W - 1];
  const del: number[] = [];
  let changed = true;

  while (changed) {
    changed = false;
    for (let sub = 0; sub < 2; sub++) {
      del.length = 0;
      for (let y = 1; y <= h; y++) {
        const row = y * W;
        for (let x = 1; x <= w; x++) {
          const i = row + x;
          if (!a[i]) continue;
          const p0 = a[i + (N[0] as number)] as number;
          const p1 = a[i + (N[1] as number)] as number;
          const p2 = a[i + (N[2] as number)] as number;
          const p3 = a[i + (N[3] as number)] as number;
          const p4 = a[i + (N[4] as number)] as number;
          const p5 = a[i + (N[5] as number)] as number;
          const p6 = a[i + (N[6] as number)] as number;
          const p7 = a[i + (N[7] as number)] as number;
          const b = p0 + p1 + p2 + p3 + p4 + p5 + p6 + p7;
          if (b < 2 || b > 6) continue;
          const t =
            (!p0 && p1 ? 1 : 0) +
            (!p1 && p2 ? 1 : 0) +
            (!p2 && p3 ? 1 : 0) +
            (!p3 && p4 ? 1 : 0) +
            (!p4 && p5 ? 1 : 0) +
            (!p5 && p6 ? 1 : 0) +
            (!p6 && p7 ? 1 : 0) +
            (!p7 && p0 ? 1 : 0);
          if (t !== 1) continue;
          const cond =
            sub === 0 ? (p0 && p2 && p4) || (p2 && p4 && p6) : (p0 && p2 && p6) || (p0 && p4 && p6);
          if (cond) continue;
          del.push(i);
        }
      }
      if (del.length > 0) {
        changed = true;
        for (const i of del) a[i] = 0;
      }
    }
  }

  const pts: Point[] = [];
  for (let y = 0; y < h; y++) {
    const row = (y + 1) * W;
    for (let x = 0; x < w; x++) {
      if (a[row + x + 1]) pts.push([x, y]);
    }
  }
  return pts;
}
