// Runs the image-dependent measurements from spec §3.2 (XIII-letters tracing) and §11 (real-word-box spotting)
// against the prepared data folder, writing data/results/vision.json.
// Usage: node scripts/measure-vision.mjs --from <prepared-data-dir>
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  describePage,
  findAgain,
  findInk,
  findLines,
  flatten,
  makeShape,
  matchLetter,
  signGroup,
  thin,
} from '../src/core/index.ts';

const fromIdx = process.argv.indexOf('--from');
const srcDir = fromIdx >= 0 ? resolve(process.argv[fromIdx + 1] ?? '') : '';
if (!srcDir) {
  console.error('Usage: node scripts/measure-vision.mjs --from <data-folder>');
  process.exit(1);
}

const repoDir = resolve(import.meta.dirname, '..');
const dataDir = join(repoDir, 'data');

// Extract raw greyscale crops for Plate XIII letters and 6 hands (XIII, V, VIa, VIb, VIIa, VIIb) via Python/Pillow
const pyScript = `
import json, sys, math
from pathlib import Path
import numpy as np
from PIL import Image

src = Path(sys.argv[1])
out_dir = Path(sys.argv[2])

# 1. Extract Plate XIII letter binary bitmaps from i40.jpg + words/XIII-letters.json
i40 = Image.open(src / "pages" / "i40.jpg").convert("L")
xl = json.loads((src / "words" / "XIII-letters.json").read_text("utf8"))
letters_out = []
for item in xl["letters"]:
    ch = item["char"]
    if len(ch) != 1 or not ("\\u0905" <= ch <= "\\u0939"):
        continue
    pts = item["polygon"]
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    x0, y0, x1, y1 = max(0, int(min(xs)) - 2), max(0, int(min(ys)) - 2), min(i40.width, int(max(xs)) + 2), min(i40.height, int(max(ys)) + 2)
    crop = np.asarray(i40.crop((x0, y0, x1, y1)))
    thr = min(175, float(np.percentile(crop, 35)) + 30)
    bw = (crop < thr).astype(np.uint8)
    letters_out.append({"char": ch, "line": item["line"], "w": int(bw.shape[1]), "h": int(bw.shape[0]), "bits": bw.ravel().tolist()})

# 2. Extract downscaled ink masks + word boxes for XIII, V, VIa, VIb, VIIa, VIIb (for "और कहाँ?" real-word-box spotting)
hands_out = {}
for hand in ["XIII", "V", "VIa", "VIb", "VIIa", "VIIb"]:
    hj = json.loads((src / "final" / f"{hand}.json").read_text("utf8"))
    wj = json.loads((src / "words" / f"{hand}.json").read_text("utf8"))
    im = Image.open(src / "pages" / (hj["page"] + ".jpg")).convert("L")
    rot = 90 if hand in ("VIa", "VIb", "VIIa", "VIIb") else 0
    if rot == 90:
        upright = im.transpose(Image.Transpose.ROTATE_270)
        oh = im.height
        xf = lambda p: (oh - 1 - p[1], p[0])
    else:
        upright = im
        xf = lambda p: (p[0], p[1])
    wpts = [xf(p) for w in wj["words"] for p in w["polygon"]]
    x0 = max(0, int(min(p[0] for p in wpts)) - 20)
    y0 = max(0, int(min(p[1] for p in wpts)) - 20)
    x1 = min(upright.width, int(max(p[0] for p in wpts)) + 20)
    y1 = min(upright.height, int(max(p[1] for p in wpts)) + 20)
    crop = upright.crop((x0, y0, x1, y1))
    sc = 900.0 / crop.width
    nw, nh = 900, int(round(crop.height * sc))
    small = np.asarray(crop.resize((nw, nh), Image.Resampling.LANCZOS))
    words = []
    for w in wj["words"]:
        pts = [xf(p) for p in w["polygon"]]
        wx0 = (min(p[0] for p in pts) - x0) * sc
        wy0 = (min(p[1] for p in pts) - y0) * sc
        wx1 = (max(p[0] for p in pts) - x0) * sc
        wy1 = (max(p[1] for p in pts) - y0) * sc
        words.append({"written": w["written"], "line": w["line"], "box": {"x": wx0, "y": wy0, "width": max(4, wx1 - wx0), "height": max(4, wy1 - wy0)}})
    hands_out[hand] = {"w": nw, "h": nh, "grey": small.ravel().tolist(), "words": words, "lineCount": len(hj["lines"])}

(out_dir / ".vision-tmp.json").write_text(json.dumps({"letters": letters_out, "hands": hands_out}), "utf8")
`;

execFileSync(
  'uv',
  [
    'run',
    '--python',
    '3.13',
    '--with',
    'pillow',
    '--with',
    'numpy',
    'python',
    '-I',
    '-c',
    pyScript,
    srcDir,
    dataDir,
  ],
  { stdio: 'inherit' },
);

const tmp = JSON.parse(readFileSync(join(dataDir, '.vision-tmp.json'), 'utf8'));
rmSync(join(dataDir, '.vision-tmp.json'), { force: true });

// 1. Measure XIII-letters tracing against Plates I & II templates
const rawTemplates = JSON.parse(readFileSync(join(dataDir, 'letters', 'templates.json'), 'utf8'));
const templates = rawTemplates.map((t) => ({
  sign: t.sign,
  alike: t.alike,
  style: t.style,
  file: t.file,
  shape: { points: Float32Array.from(t.points), count: t.points.length / 4, aspect: t.aspect },
}));

let lN = 0;
let l1 = 0;
let l3 = 0;
let l5 = 0;
let l10 = 0;
for (const item of tmp.letters) {
  const target = signGroup(item.char).sign;
  if (!templates.some((t) => t.sign === target)) continue;
  const pts = thin({ width: item.w, height: item.h, data: Uint8Array.from(item.bits) });
  const shape = makeShape(pts);
  if (!shape) continue;
  lN++;
  const hits = matchLetter(shape, templates, 10);
  const idx = hits.findIndex((h) => h.sign === target);
  if (idx === 0) l1++;
  if (idx >= 0 && idx < 3) l3++;
  if (idx >= 0 && idx < 5) l5++;
  if (idx >= 0) l10++;
}

const xiiiTracing = {
  n: lN,
  top1Pct: lN ? Math.round((l1 / lN) * 1000) / 10 : 0,
  top3Pct: lN ? Math.round((l3 / lN) * 1000) / 10 : 0,
  top5Pct: lN ? Math.round((l5 / lN) * 1000) / 10 : 0,
  top10Pct: lN ? Math.round((l10 / lN) * 1000) / 10 : 0,
  chartDefault: lN > 0 && l5 / lN < 0.75,
};

// 2. Measure real-word-box spotting ("और कहाँ?") on XIII, V, VIa, VIb, VIIa, VIIb
const overlap = (a, b) => {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.width, b.x + b.width);
  const y1 = Math.min(a.y + a.height, b.y + b.height);
  if (x1 <= x0 || y1 <= y0) return 0;
  const inter = (x1 - x0) * (y1 - y0);
  return inter / Math.min(a.width * a.height, b.width * b.height);
};

let trials = 0;
let s1 = 0;
let s3 = 0;
let s5 = 0;
let apSum = 0;
const byHand = {};

for (const [hand, info] of Object.entries(tmp.hands)) {
  const flat = flatten({ width: info.w, height: info.h, data: Uint8Array.from(info.grey) }, 61);
  const mask = findInk(flat, { window: 31, k: 0.2, minSpeck: 6 });
  const lines = findLines(mask);
  const avgH =
    lines.length > 0
      ? lines.reduce((a, l) => a + (l.bottom - l.top), 0) / lines.length
      : info.h / Math.max(1, info.lineCount);
  const page = describePage(mask, avgH);

  // Group words of 3+ letters occurring at least twice in this hand
  const byWritten = new Map();
  for (const w of info.words) {
    if ([...w.written].length < 3) continue;
    const list = byWritten.get(w.written) ?? [];
    list.push(w);
    byWritten.set(w.written, list);
  }

  let ht = 0;
  let h1 = 0;
  let h3 = 0;
  let h5 = 0;
  for (const [, occs] of byWritten) {
    if (occs.length < 2) continue;
    for (let i = 0; i < occs.length; i++) {
      const q = occs[i];
      const others = occs.filter((_, j) => j !== i);
      const found = findAgain(page, q.box, 6, lines);
      trials++;
      ht++;
      let firstHit = -1;
      let relHits = 0;
      let precSum = 0;
      found.forEach((f, rank) => {
        const match = others.some((o) => overlap(f.box, o.box) >= 0.25);
        if (match) {
          if (firstHit < 0) firstHit = rank;
          relHits++;
          precSum += relHits / (rank + 1);
        }
      });
      if (firstHit === 0) {
        s1++;
        h1++;
      }
      if (firstHit >= 0 && firstHit < 3) {
        s3++;
        h3++;
      }
      if (firstHit >= 0 && firstHit < 5) {
        s5++;
        h5++;
      }
      apSum += relHits > 0 ? precSum / Math.min(others.length, 6) : 0;
    }
  }
  byHand[hand] = {
    trials: ht,
    linesDetected: lines.length,
    linesTruth: info.lineCount,
    top1Pct: ht ? Math.round((h1 / ht) * 1000) / 10 : 0,
    top3Pct: ht ? Math.round((h3 / ht) * 1000) / 10 : 0,
    top5Pct: ht ? Math.round((h5 / ht) * 1000) / 10 : 0,
  };
}

const spotting = {
  trials,
  top1Pct: trials ? Math.round((s1 / trials) * 1000) / 10 : 0,
  top3Pct: trials ? Math.round((s3 / trials) * 1000) / 10 : 0,
  top5Pct: trials ? Math.round((s5 / trials) * 1000) / 10 : 0,
  mAP: trials ? Math.round((apSum / trials) * 1000) / 1000 : 0,
  labelExperiment: trials > 0 && s3 / trials < 0.5,
  byHand,
};

const visionOut = { xiiiTracing, spotting };
writeFileSync(join(dataDir, 'results', 'vision.json'), `${JSON.stringify(visionOut, null, 2)}\n`);
console.log('XIII-letters tracing:', xiiiTracing);
console.log('Real-word-box spotting:', spotting);
