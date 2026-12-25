// Computes every empirical measurement listed in spec §7.6 and writes data/results/*.json.
// Usage: node scripts/measure.mjs [--with-images <prepared-data-dir>]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  buildLexicon,
  firstWord,
  fold,
  makeShape,
  matchLetter,
  nameCue,
  readLand,
  readMoney,
  readWord,
  scorePredictions,
  splitLetters,
  strokePoints,
  suggestBreaks,
  writeLand,
  writeMoney,
} from '../src/core/index.ts';

const repoDir = resolve(import.meta.dirname, '..');
const dataDir = join(repoDir, 'data');
const resultsDir = join(dataDir, 'results');
mkdirSync(resultsDir, { recursive: true });

const wordsTsv = readFileSync(join(dataDir, 'lexicon', 'words.tsv'), 'utf8');
const termsTxt = readFileSync(join(dataDir, 'lexicon', 'terms.txt'), 'utf8');
const lexicon = buildLexicon(wordsTsv, termsTxt);

// Load gold modern mapping
const goldMap = new Map();
for (const line of readFileSync(join(dataDir, 'gold', 'modern.tsv'), 'utf8').split(/\r?\n/)) {
  if (!line || line.startsWith('#')) continue;
  const [form, target] = line.split('\t');
  if (form && target) goldMap.set(fold(form), target === '-' ? null : target.split('|').map(fold));
}

// Load all 25 plates
const plateDir = join(dataDir, 'plates');
const splits = JSON.parse(readFileSync(join(dataDir, 'testset', 'splits.json'), 'utf8'));
const devSet = new Set(splits.dev);
const originalUnseen4 = new Set(['VIII', 'IX', 'XI', 'XII']);
const plates = readdirSync(plateDir)
  .filter(
    (f) => f.endsWith('.json') && !['XIII.lens.json', 'five-hands.json', 'normal-changes.json'].includes(f),
  )
  .sort()
  .map((f) => JSON.parse(readFileSync(join(plateDir, f), 'utf8')));

const cleanTok = (t) => t.replace(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '');
const hasDigit = (t) => /\p{N}/u.test(t);

// 1. Reading aid evaluation (spec §3.1)
function evalReadingAid(handList) {
  let words = 0;
  let skippedNoModern = 0;
  let oneToOneModern = 0;
  let firstModern = 0;
  let listModern = 0;
  let noDict = 0;
  let griersonTotal = 0;
  let griersonOneToOne = 0;
  let griersonFirst = 0;
  const listLens = [];

  for (const p of handList) {
    for (const ln of p.lines) {
      const wrs = ln.written.trim().split(/\s+/);
      const nms = ln.normal.trim().split(/\s+/);
      const rms = ln.roman.trim().split(/\s+/);
      if (wrs.length !== nms.length || wrs.length !== rms.length) continue;
      for (let i = 0; i < wrs.length; i++) {
        const wRaw = wrs[i];
        const nRaw = nms[i];
        const rRaw = rms[i];
        if (nRaw.endsWith('-') || rRaw.endsWith('-') || rRaw.startsWith("'")) continue;
        if (i === 0 && ln.n > 1 && p.lines[ln.n - 2]?.roman.endsWith('-')) continue;
        const w = cleanTok(wRaw);
        const n = cleanTok(nRaw);
        if (!w || !n || hasDigit(w) || hasDigit(n)) continue;
        // Skip capitalised names (except sentence-initial)
        const prevRoman = i > 0 ? rms[i - 1] : '';
        const isSentStart = i === 0 || /[.?!—]$/.test(prevRoman);
        if (!isSentStart && /^[A-ZÁÍÚ]/.test(rRaw)) continue;

        const res = readWord(w, lexicon);
        const fw = firstWord(res);
        const fWritten = fold(res.written);
        const fNormal = fold(n);

        // Metric B: vs Grierson's own 1881 spelling
        griersonTotal++;
        if (fWritten === fNormal) griersonOneToOne++;
        if (fold(fw ?? res.written) === fNormal) griersonFirst++;

        // Metric A: vs modern Hindi gold list
        const gold = goldMap.has(fNormal) ? goldMap.get(fNormal) : [fNormal];
        if (gold === null) {
          skippedNoModern++;
          continue;
        }
        words++;
        listLens.push(res.readings.length);
        if (!fw) noDict++;
        if (gold.includes(fWritten)) oneToOneModern++;
        if (gold.includes(fold(fw ?? res.written))) firstModern++;
        if (res.readings.some((r) => gold.includes(fold(r.text)))) listModern++;
      }
    }
  }
  listLens.sort((a, b) => a - b);
  const medianList = listLens.length ? listLens[Math.floor(listLens.length / 2)] : 0;
  const p90List = listLens.length ? listLens[Math.floor(listLens.length * 0.9)] : 0;
  return {
    words,
    skippedNoModern,
    oneToOnePct: words ? Math.round((oneToOneModern / words) * 1000) / 10 : 0,
    firstDictPct: words ? Math.round((firstModern / words) * 1000) / 10 : 0,
    inShortListPct: words ? Math.round((listModern / words) * 1000) / 10 : 0,
    noDictPct: words ? Math.round((noDict / words) * 1000) / 10 : 0,
    medianList,
    p90List,
    griersonTotal,
    griersonOneToOnePct: griersonTotal ? Math.round((griersonOneToOne / griersonTotal) * 1000) / 10 : 0,
    griersonFirstPct: griersonTotal ? Math.round((griersonFirst / griersonTotal) * 1000) / 10 : 0,
  };
}

const devPlates = plates.filter((p) => devSet.has(p.hand));
const testPlates = plates.filter((p) => !devSet.has(p.hand));
const unseen4Plates = plates.filter((p) => originalUnseen4.has(p.hand));

const readingAid = {
  dev: evalReadingAid(devPlates),
  unseen4: evalReadingAid(unseen4Plates),
  testAll18: evalReadingAid(testPlates),
  all25: evalReadingAid(plates),
  byHand: Object.fromEntries(plates.map((p) => [p.hand, evalReadingAid([p])])),
};
writeFileSync(join(resultsDir, 'reading-aid.json'), `${JSON.stringify(readingAid, null, 2)}\n`);

// 2. Test-set baselines (spec §5.4)
const testLines = readFileSync(join(dataDir, 'testset', 'lines.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map((l) => JSON.parse(l));

const predOneToOne = testLines.map((l) => ({ id: l.id, text: l.written }));
const predKunjiFirst = testLines.map((l) => {
  const tokens = l.written.trim().split(/\s+/);
  const out = tokens.map((tok, idx) => {
    if (nameCue(tokens, idx)) return tok;
    const res = readWord(tok, lexicon);
    if (res.problem) return tok;
    return firstWord(res) ?? tok;
  });
  return { id: l.id, text: out.join(' ') };
});
const predEmpty = testLines.map((l) => ({ id: l.id, text: '' }));

const testsetResults = {
  note: 'These rows start from letters a model read off the page. No row here is a photo-to-text tool yet.',
  totalLines: testLines.length,
  devLines: testLines.filter((l) => l.split === 'dev').length,
  testLines: testLines.filter((l) => l.split === 'test').length,
  baselines: {
    'one-to-one': {
      dev: scorePredictions(testLines, predOneToOne, 'dev'),
      test: scorePredictions(testLines, predOneToOne, 'test'),
    },
    'kunji-first': {
      dev: scorePredictions(testLines, predKunjiFirst, 'dev'),
      test: scorePredictions(testLines, predKunjiFirst, 'test'),
    },
    empty: {
      dev: scorePredictions(testLines, predEmpty, 'dev'),
      test: scorePredictions(testLines, predEmpty, 'test'),
    },
  },
};
writeFileSync(join(resultsDir, 'testset.json'), `${JSON.stringify(testsetResults, null, 2)}\n`);

// 3. Tracing evaluation (leave-one-style-out on Plates I & II templates, clean + simulated hand wobble)
const rawTemplates = JSON.parse(readFileSync(join(dataDir, 'letters', 'templates.json'), 'utf8'));
const templates = rawTemplates.map((t) => ({
  sign: t.sign,
  alike: t.alike,
  style: t.style,
  file: t.file,
  shape: { points: Float32Array.from(t.points), count: t.points.length / 4, aspect: t.aspect },
}));

let seed = 20261224;
const rnd = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

function wobbleShape(shape) {
  const pts = [];
  const ang = (rnd() - 0.5) * 2 * ((6 * Math.PI) / 180);
  const sx = 1 + (rnd() - 0.5) * 0.22;
  const f = 1.5 + rnd() * 2;
  const g = 1.5 + rnd() * 2;
  const p = rnd() * 7;
  const q = rnd() * 7;
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  for (let i = 0; i < shape.count; i++) {
    const x = shape.points[i * 4];
    const y = shape.points[i * 4 + 1];
    const u = x + 0.035 * Math.sin(f * 2 * Math.PI * y + p);
    const v = y + 0.035 * Math.sin(g * 2 * Math.PI * x + q);
    pts.push([(u * c - v * s) * sx, u * s + v * c]);
  }
  return makeShape(pts) ?? shape;
}

function evalTemplates(wobble) {
  const handStyles = new Set(['kayathi', 'tirhuti', 'bhojpuri', 'magahi']);
  let n = 0;
  let top1 = 0;
  let top3 = 0;
  let top5 = 0;
  let top10 = 0;
  const byHand = {};
  for (const x of templates) {
    if (!handStyles.has(x.style)) continue;
    const train = templates.filter((y) => y.style !== x.style);
    if (!train.some((y) => y.sign === x.sign)) continue;
    n++;
    const q = wobble ? wobbleShape(x.shape) : x.shape;
    const res = matchLetter(q, train, 10);
    const idx = res.findIndex((r) => r.sign === x.sign);
    if (idx === 0) top1++;
    if (idx >= 0 && idx < 3) top3++;
    if (idx >= 0 && idx < 5) top5++;
    if (idx >= 0) top10++;
    byHand[x.style] ??= { n: 0, top5: 0, top10: 0 };
    const row = byHand[x.style];
    row.n++;
    if (idx >= 0 && idx < 5) row.top5++;
    if (idx >= 0) row.top10++;
  }
  return {
    n,
    top1Pct: n ? Math.round((top1 / n) * 1000) / 10 : 0,
    top3Pct: n ? Math.round((top3 / n) * 1000) / 10 : 0,
    top5Pct: n ? Math.round((top5 / n) * 1000) / 10 : 0,
    top10Pct: n ? Math.round((top10 / n) * 1000) / 10 : 0,
    byHand,
  };
}

// Strokes an AI reviewer placed by script over ten letters of Plate XX. No person traced them.
const scripted = JSON.parse(readFileSync(join(dataDir, 'letters', 'XX-scripted-strokes.json'), 'utf8'));
// The trial put points two pixels apart. The bench puts them four apart, and that alone moves some ranks.
const scriptedAt = (spacing) => {
  const ranks = scripted.letters.map(({ sign, strokes }) => {
    const found = matchLetter(makeShape(strokePoints(strokes, spacing)), templates, 40);
    const at = found.findIndex((m) => m.sign === sign);
    return { sign, rank: at < 0 ? null : at + 1 };
  });
  const within = (k) => ranks.filter((r) => r.rank !== null && r.rank <= k).length;
  return { top5: within(5), top10: within(10), ranks };
};

const tracing = {
  note: 'Leave-one-style-out over thinned ink templates from Plates I and II (grouped equivalent signs). Simulated wobble is synthetic, not finger tracings.',
  templateCount: templates.length,
  clean: evalTemplates(false),
  simulatedWobble: evalTemplates(true),
  scriptedPlateXX: {
    note: 'Strokes placed by an AI reviewer and replayed by script. Not a finger-tracing trial.',
    n: scripted.letters.length,
    asTried: scriptedAt(2),
    asBench: scriptedAt(4),
  },
};
writeFileSync(join(resultsDir, 'tracing.json'), `${JSON.stringify(tracing, null, 2)}\n`);

// 4. Word breaks (R10), name cues (§4.4), reader agreement (§5.2), number round-trips (§7.6)
function evalBreaks(handList) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  for (const p of handList) {
    for (const ln of p.lines) {
      const words = ln.written.trim().split(/\s+/).filter(Boolean);
      if (words.length < 2) continue;
      const goldBreaks = new Set();
      let pos = 0;
      for (let i = 0; i < words.length - 1; i++) {
        pos += splitLetters(words[i]).length;
        goldBreaks.add(pos);
      }
      const joined = words.join('');
      const predWords = suggestBreaks(joined, lexicon);
      const predBreaks = new Set();
      pos = 0;
      for (let i = 0; i < predWords.length - 1; i++) {
        pos += splitLetters(predWords[i]).length;
        predBreaks.add(pos);
      }
      for (const b of predBreaks) {
        if (goldBreaks.has(b)) tp++;
        else fp++;
      }
      for (const b of goldBreaks) {
        if (!predBreaks.has(b)) fn++;
      }
    }
  }
  const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
  const rec = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
  return {
    tp,
    fp,
    fn,
    precision: Math.round(prec * 1000) / 1000,
    recall: Math.round(rec * 1000) / 1000,
    f1: Math.round(f1 * 1000) / 1000,
  };
}

function evalNameCues(handList) {
  let trueNames = 0;
  let caughtNames = 0;
  let nonNames = 0;
  let falseCaught = 0;
  for (const p of handList) {
    for (const ln of p.lines) {
      const wrs = ln.written.trim().split(/\s+/);
      const rms = ln.roman.trim().split(/\s+/);
      if (wrs.length !== rms.length) continue;
      for (let i = 0; i < wrs.length; i++) {
        const prev = i > 0 ? rms[i - 1] : '';
        const sentStart = i === 0 || /[.?!—]$/.test(prev);
        if (sentStart) continue;
        const isCap = /^[A-ZÁÍÚ]/.test(rms[i]);
        const cued = nameCue(wrs, i) !== null;
        if (isCap) {
          trueNames++;
          if (cued) caughtNames++;
        } else {
          nonNames++;
          if (cued) falseCaught++;
        }
      }
    }
  }
  return {
    trueNames,
    caughtNames,
    recallPct: trueNames ? Math.round((caughtNames / trueNames) * 1000) / 10 : 0,
    nonNames,
    falseCaught,
    falsePositivePct: nonNames ? Math.round((falseCaught / nonNames) * 1000) / 10 : 0,
  };
}

let landOk = 0;
let landTotal = 0;
for (let b = 0; b <= 2; b++) {
  for (let k = 0; k < 20; k++) {
    for (let d = 0; d < 20; d++) {
      if (!b && !k && !d) continue;
      landTotal++;
      const w1 = writeLand({ bigha: b, kattha: k, dhur: d }, 'plate-iv');
      const ok1 = readLand(w1).readings.some(
        (r) => r.value.bigha === b && r.value.kattha === k && r.value.dhur === d,
      );
      const w2 = writeLand({ bigha: b, kattha: k, dhur: d }, 'quantity-mark');
      const ok2 =
        (!k && !d) ||
        readLand(w2).readings.some((r) => r.value.bigha === b && r.value.kattha === k && r.value.dhur === d);
      if (ok1 && ok2) landOk++;
    }
  }
}
let moneyOk = 0;
let moneyTotal = 0;
for (let r = 0; r < 3; r++) {
  for (let a = 0; a < 16; a++) {
    for (let p = 0; p < 12; p++) {
      if (!r && !a && !p) continue;
      moneyTotal++;
      const w = writeMoney({ rupee: r, anna: a, pie: p });
      const rs = readMoney(w).readings;
      if (rs.length === 1 && rs[0].value.rupee === r && rs[0].value.anna === a && rs[0].value.pie === p)
        moneyOk++;
    }
  }
}

const agreement = plates.map((p) => ({
  hand: p.hand,
  split: devSet.has(p.hand) ? 'dev' : 'test',
  lines: p.lines.length,
  roman: p.agreement?.roman?.agreement ?? null,
  written: p.agreement?.written?.agreement ?? null,
}));

const misc = {
  breaks: { dev: evalBreaks(devPlates), test: evalBreaks(testPlates) },
  nameCues: { dev: evalNameCues(devPlates), test: evalNameCues(testPlates), all: evalNameCues(plates) },
  numberRoundTrips: { landTotal, landOk, moneyTotal, moneyOk },
  agreementNote:
    'The same AI model read each line twice with the print in view. Shared mistakes are invisible to this comparison.',
  agreement,
};
writeFileSync(join(resultsDir, 'metrics.json'), `${JSON.stringify(misc, null, 2)}\n`);

// Optional: if --with-images <DATA> is given, also measure XIII-letters tracing and real-word-box spotting!
const imgIdx = process.argv.indexOf('--with-images');
if (imgIdx >= 0 && existsSync(process.argv[imgIdx + 1] ?? '')) {
  console.log(
    'Core measurements complete. (Image-level XIII-letters and spotting benchmark run separately via scripts/measure-vision.mjs)',
  );
}

console.log('Reading aid (dev):', readingAid.dev);
console.log('Reading aid (unseen4):', readingAid.unseen4);
console.log('Reading aid (test18):', readingAid.testAll18);
console.log('Testset CER (test split):', {
  oneToOne: `${(testsetResults.baselines['one-to-one'].test.average * 100).toFixed(2)}%`,
  kunjiFirst: `${(testsetResults.baselines['kunji-first'].test.average * 100).toFixed(2)}%`,
  empty: `${(testsetResults.baselines.empty.test.average * 100).toFixed(2)}%`,
});
console.log('Tracing (Plates I & II LOSO):', tracing);
console.log('Breaks F1:', misc.breaks);
console.log('Name cues:', misc.nameCues.all);
console.log('Number round trips:', misc.numberRoundTrips);
