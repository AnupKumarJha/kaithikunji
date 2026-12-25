import type { Point } from './ink.ts';

export interface Shape {
  /** Packed `[x, y, cos(2*theta)*anisotropy, sin(2*theta)*anisotropy]` tuples, length `count * 4`. */
  points: Float32Array;
  count: number;
  aspect: number;
}

export interface Template {
  sign: string;
  alike: string[];
  style: string;
  file: string;
  shape: Shape;
}

export interface MatchResult {
  sign: string;
  alike: string[];
  distance: number;
  examples: string[];
}

/** Signs written with the same Kaithi form are grouped into one answer (spec section 4.9). */
const GROUPS: readonly (readonly string[])[] = [
  ['इ', 'ई'],
  ['उ', 'ऊ'],
  ['ए', 'ऐ'],
  ['ओ', 'औ'],
  ['ख', 'ष'],
  ['न', 'ण'],
  ['ड', 'ड़'],
];

export function signGroup(sign: string): { sign: string; alike: string[] } {
  const nfc = sign.normalize('NFC');
  for (const g of GROUPS) {
    if (g.includes(nfc)) return { sign: g[0] as string, alike: [...g] };
  }
  return { sign: nfc, alike: [nfc] };
}

/** Joins the sparse points of drawn strokes into a dense list, so that a fast stroke weighs as much as a slow one. */
export function strokePoints(strokes: readonly (readonly Point[])[], step = 4): Point[] {
  const out: Point[] = [];
  for (const stroke of strokes) {
    stroke.forEach((cur, i) => {
      out.push(cur);
      const prev = stroke[i - 1];
      if (!prev) return;
      const steps = Math.floor(Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) / step);
      for (let s = 1; s < steps; s++) {
        out.push([prev[0] + ((cur[0] - prev[0]) * s) / steps, prev[1] + ((cur[1] - prev[1]) * s) / steps]);
      }
    });
  }
  return out;
}

/**
 * Turns a list of thinned ink or traced stroke points into a centred, unit-scaled descriptor of at most 72 points,
 * carrying local stroke orientation at each point. Returns null for empty or tiny strokes (< 3 points).
 */
export function makeShape(points: readonly Point[], maxPoints = 72): Shape | null {
  if (points.length < 3) return null;
  let x0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const [x, y] of points) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  const span = Math.max(x1 - x0, y1 - y0);
  if (span < 1e-6) return null;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const normPts: [number, number][] = points.map(([x, y]) => [(x - cx) / span, (y - cy) / span]);

  const keep: [number, number][] = [];
  let step = 0.02;
  for (;;) {
    keep.length = 0;
    const seen = new Set<string>();
    for (const p of normPts) {
      const key = `${Math.round(p[0] / step)},${Math.round(p[1] / step)}`;
      if (!seen.has(key)) {
        seen.add(key);
        keep.push(p);
      }
    }
    if (keep.length <= maxPoints) break;
    step *= 1.12;
  }

  const r2 = 0.09 * 0.09;
  const out = new Float32Array(keep.length * 4);
  for (let i = 0; i < keep.length; i++) {
    const p = keep[i] as [number, number];
    let sx = 0;
    let sy = 0;
    let c = 0;
    for (const q of normPts) {
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      if (dx * dx + dy * dy < r2) {
        sx += dx;
        sy += dy;
        c++;
      }
    }
    sx /= c || 1;
    sy /= c || 1;
    let xx = 0;
    let yy = 0;
    let xy = 0;
    for (const q of normPts) {
      const ex = q[0] - p[0];
      const ey = q[1] - p[1];
      if (ex * ex + ey * ey < r2) {
        const dx = ex - sx;
        const dy = ey - sy;
        xx += dx * dx;
        yy += dy * dy;
        xy += dx * dy;
      }
    }
    const theta = 0.5 * Math.atan2(2 * xy, xx - yy);
    const an = Math.hypot(xx - yy, 2 * xy) / (xx + yy + 1e-9);
    out[i * 4] = p[0];
    out[i * 4 + 1] = p[1];
    out[i * 4 + 2] = Math.cos(2 * theta) * an;
    out[i * 4 + 3] = Math.sin(2 * theta) * an;
  }
  return { points: out, count: keep.length, aspect: (x1 - x0) / span - (y1 - y0) / span };
}

const WIDTH_SCALES = [0.86, 1, 1.16] as const;
const SHIFTS: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.07, 0],
  [-0.07, 0],
  [0, 0.07],
  [0, -0.07],
];

/** Bidirectional chamfer-plus-direction distance between two shapes. */
export function shapeDistance(a: Shape, b: Shape, angleWeight = 0.24, fullPoses = true): number {
  const A = a.points;
  const B = b.points;
  const an = a.count;
  const bn = b.count;
  const minB = new Float32Array(bn);
  const scales = fullPoses ? WIDTH_SCALES : ([1] as const);
  const shifts = fullPoses ? SHIFTS : ([[0, 0]] as const);

  let best = Number.POSITIVE_INFINITY;
  for (const sx of scales) {
    for (const [dx, dy] of shifts) {
      minB.fill(Number.POSITIVE_INFINITY);
      let sumA = 0;
      for (let i = 0; i < an; i++) {
        const x = (A[i * 4] as number) * sx + dx;
        const y = (A[i * 4 + 1] as number) + dy;
        const u = A[i * 4 + 2] as number;
        const v = A[i * 4 + 3] as number;
        let q = Number.POSITIVE_INFINITY;
        for (let j = 0; j < bn; j++) {
          const ex = x - (B[j * 4] as number);
          const ey = y - (B[j * 4 + 1] as number);
          const d =
            Math.hypot(ex, ey) +
            angleWeight * (1 - (u * (B[j * 4 + 2] as number) + v * (B[j * 4 + 3] as number)));
          if (d < q) q = d;
          if (d < (minB[j] as number)) minB[j] = d;
        }
        sumA += q;
      }
      let sumB = 0;
      for (let j = 0; j < bn; j++) sumB += minB[j] as number;
      const d = sumA / an + sumB / bn;
      if (d < best) best = d;
    }
  }
  return best + 0.12 * Math.abs(a.aspect - b.aspect);
}

/**
 * Compares a traced shape against templates in two stages: fast 1-pose screen over all templates,
 * then 15-pose alignment on the best 40. Groups identical-shape letters and returns top `limit` with 1880 examples.
 */
export function matchLetter(shape: Shape, templates: readonly Template[], limit = 5): MatchResult[] {
  if (templates.length === 0) return [];
  const coarse = templates.map((t, idx) => ({
    idx,
    d: shapeDistance(shape, t.shape, 0.24, false),
  }));
  coarse.sort((a, b) => a.d - b.d);
  const shortlist = coarse.slice(0, Math.min(40, coarse.length));

  const refined = shortlist.map(({ idx }) => {
    const t = templates[idx] as Template;
    return { t, d: shapeDistance(shape, t.shape, 0.24, true) };
  });
  refined.sort((a, b) => a.d - b.d);

  const byGroup = new Map<string, { sign: string; alike: string[]; distance: number; examples: string[] }>();
  for (const { t, d } of refined) {
    const grp = signGroup(t.sign);
    const hit = byGroup.get(grp.sign);
    if (!hit) {
      byGroup.set(grp.sign, {
        sign: grp.sign,
        alike: t.alike.length > 0 ? [...t.alike] : grp.alike,
        distance: d,
        examples: t.file ? [t.file] : [],
      });
    } else if (t.file && hit.examples.length < 2 && !hit.examples.includes(t.file)) {
      hit.examples.push(t.file);
    }
  }

  return [...byGroup.values()].sort((a, b) => a.distance - b.distance).slice(0, limit);
}
