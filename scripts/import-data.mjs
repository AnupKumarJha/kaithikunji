// Turns the prepared handwriting folder into committed files under data/ and public/media/.
// Run once by hand: node scripts/import-data.mjs --from <folder>
// `npm run verify` must never depend on this script.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { thin } from '../src/core/ink.ts';
import { makeShape, signGroup } from '../src/core/match.ts';
import { readLand, readMoney, readWeight } from '../src/core/numbers.ts';
import { romanToDevanagari } from '../src/core/script.ts';

const fromIdx = process.argv.indexOf('--from');
const srcDir = fromIdx >= 0 ? resolve(process.argv[fromIdx + 1] ?? '') : '';
if (!srcDir) {
  console.error('Usage: node scripts/import-data.mjs --from <data-folder>');
  process.exit(1);
}

const repoDir = resolve(import.meta.dirname, '..');
const dataDir = join(repoDir, 'data');

// 1. Run Python image extractor via uv (handles Pillow/NumPy crops, affine line warps, WebP alpha masks & sprites)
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
    join(repoDir, 'scripts/import-images.py'),
    srcDir,
    repoDir,
  ],
  { stdio: 'inherit' },
);

const meta = JSON.parse(readFileSync(join(dataDir, '.import-meta.json'), 'utf8'));
const templateInputs = JSON.parse(readFileSync(join(dataDir, '.template-inputs.json'), 'utf8'));
rmSync(join(dataDir, '.import-meta.json'), { force: true });
rmSync(join(dataDir, '.template-inputs.json'), { force: true });

// 2. Splits (by scribe, never by line; spec §5.4)
const DEV_HANDS = new Set(['V', 'VIa', 'VIb', 'VIIa', 'VIIb', 'X', 'XIII']);
const splits = {
  rule: 'Splits are by scribe, never by line. Multi-plate texts (V-VII, XI-XII, XXIX-XXX) stay together.',
  dev: ['V', 'VIa', 'VIb', 'VIIa', 'VIIb', 'X', 'XIII'],
  test: [
    'VIII',
    'IX',
    'XI',
    'XII',
    'XIV',
    'XV',
    'XVII',
    'XVIII',
    'XX',
    'XXII',
    'XXIII',
    'XXIVa',
    'XXIVb',
    'XXVIa',
    'XXVIb',
    'XXVIII',
    'XXIX',
    'XXX',
  ],
};

mkdirSync(join(dataDir, 'plates'), { recursive: true });
mkdirSync(join(dataDir, 'letters'), { recursive: true });
mkdirSync(join(dataDir, 'numbers'), { recursive: true });
mkdirSync(join(dataDir, 'practice'), { recursive: true });
mkdirSync(join(dataDir, 'gold'), { recursive: true });
mkdirSync(join(dataDir, 'testset'), { recursive: true });

mkdirSync(join(dataDir, 'results'), { recursive: true });
for (const file of ['audit.json', 'rules-observed.json']) {
  copyFileSync(join(srcDir, file), join(dataDir, 'results', file));
}

copyFileSync(join(srcDir, 'DONE.json'), join(dataDir, 'results', 'source-counts.json'));
copyFileSync(join(srcDir, 'words', 'XIII-letters.json'), join(dataDir, 'letters', 'XIII-letters.json'));
const sourceLines = new Map(
  JSON.parse(readFileSync(join(srcDir, 'lines.json'), 'utf8')).lines.map((l) => [l.id, l]),
);

// 3. Import all 25 hands from final/, regenerating `normal` via TypeScript romanToDevanagari
const finalDir = join(srcDir, 'final');
const handFiles = readdirSync(finalDir)
  .filter((f) => f.endsWith('.json'))
  .sort();
const testsetLines = [];
const normalDiffs = [];
const allHandsSummary = [];

for (const file of handFiles) {
  const plate = JSON.parse(readFileSync(join(finalDir, file), 'utf8'));
  const report = JSON.parse(readFileSync(join(srcDir, 'agreement', file), 'utf8'));
  const summary = ({ agreement, distance, length, identical_lines }) => ({
    agreement,
    distance,
    length,
    identical_lines,
  });
  plate.agreement ??= { roman: summary(report.roman), written: summary(report.written) };
  const split = DEV_HANDS.has(plate.hand) ? 'dev' : 'test';
  for (const line of plate.lines) {
    const regenerated = romanToDevanagari(line.roman);
    if (regenerated !== line.normal) {
      normalDiffs.push({ id: line.id, roman: line.roman, prev: line.normal, next: regenerated });
    }
    line.settled_normal = line.normal;
    line.normal = regenerated;
    const original = sourceLines.get(line.id);
    if (
      !original ||
      original.split !== split ||
      original.normal !== line.settled_normal ||
      original.written !== line.written
    )
      throw new Error('Source line mismatch ' + line.id);
    testsetLines.push({
      id: line.id,
      scribe: original.scribe,
      n: line.n,
      page: line.page,
      rotate: line.rotate,
      polygon: line.polygon,
      hand: plate.hand,
      plate: plate.plate,
      split,
      image: `lines/${line.id}.webp`,
      roman: line.roman,
      roman_source: line.roman_source,
      settled_normal: line.settled_normal,
      notes: line.notes,
      agreement: line.agreement,
      normal: line.normal,
      written: line.written,
      written_status: 'machine-drafted twice, unchecked',
      doubts: line.doubts ?? [],
      block: line.block ?? 'body',
    });
  }
  plate.split = split;
  writeFileSync(join(dataDir, 'plates', `${plate.hand}.json`), `${JSON.stringify(plate, null, 2)}\n`);
  allHandsSummary.push({
    hand: plate.hand,
    plate: plate.plate,
    split,
    lines: plate.lines.length,
    agreement: plate.agreement ?? null,
  });
}
writeFileSync(join(dataDir, 'plates', 'normal-changes.json'), `${JSON.stringify(normalDiffs, null, 2)}\n`);

// 4. Build data/plates/XIII.lens.json (for the opening reading-glass sheet)
const xiiiFinal = JSON.parse(readFileSync(join(dataDir, 'plates', 'XIII.json'), 'utf8'));
const xiiiWordsRaw = JSON.parse(readFileSync(join(srcDir, 'words', 'XIII.json'), 'utf8'));
const { x0: cx0, y0: cy0, x1: cx1, y1: cy1 } = meta.xiiiCrop;
const sx13 = 2336 / (cx1 - cx0);
const sy13 = 1703 / (cy1 - cy0);

const MODERN_XIII = [
  'बहुज़ूर जनाब बंदगान आली मुतआली ख़ुदावंद नेम-',
  '-त दाम इक़बालहू के, अर्ज़ परदाज़ होता है के मौज़े मोहन-',
  '-पुर परगना मनेर ज़िला पटना में रंजीत सिंह एक बदमाश र-',
  '-हता है वो बहुत रोज़ से बदमाशी में नाम उसका थाने मनेर के र-',
  '-जिस्टर में लिखा हुआ है। वह आज के रोज़ वक़्त बाक़ी रहने चा-',
  '-र घड़ी दिन के ताबेदार से गाली गुफ़्ता बे क़सूर खेत में घास ग-',
  '-ढ़ने के वास्ते किया है। इस वास्ते उम्मीदवार है के सज़ाए मु-',
  '-द्दालेह का बज़रिये तहक़ीक़ात के फ़रमाया जाए। ता॰ 1 नवम्बर',
  'सन् 1880।',
];

const ENGLISH_CHUNKS = [
  { lines: [1, 2], text: 'My complaint to the Honourable Court is this,—' },
  {
    lines: [2, 3, 4],
    text: 'That a professional thief named Raṇjit Siñh lives in village Mohanpur, Parganah Maner, District Patna,',
  },
  { lines: [4, 5], text: 'whose name has long been entered in the badmáshí register of Tháná Maner.' },
  {
    lines: [5, 6, 7],
    text: 'To-day, about four ghaṛís before evening he used abusive language to me for no fault of mine, on account of his cutting (or “chilling”) grass in the field.',
  },
  {
    lines: [7, 8],
    text: 'I hence hope that after due investigation the Court will order the accused to be punished.',
  },
  { lines: [8, 9], text: 'Dated, 1st November 1880.' },
];

const PLAIN_HINDI_XIII = xiiiFinal.translation_hi;

const polyBounds = (poly, ox, oy, sx, sy) => {
  const xs = poly.map((p) => (p[0] - ox) * sx);
  const ys = poly.map((p) => (p[1] - oy) * sy);
  const xMin = Math.round(Math.min(...xs));
  const yMin = Math.round(Math.min(...ys));
  const xMax = Math.round(Math.max(...xs));
  const yMax = Math.round(Math.max(...ys));
  return { x: xMin, y: yMin, w: Math.max(1, xMax - xMin), h: Math.max(1, yMax - yMin) };
};

const wordsByLine = new Map();
for (const w of xiiiWordsRaw.words) {
  const list = wordsByLine.get(w.line) ?? [];
  list.push(w);
  wordsByLine.set(w.line, list);
}

const lensLines = xiiiFinal.lines.map((ln, idx) => {
  const box = polyBounds(ln.polygon, cx0, cy0, sx13, sy13);
  const modernTokens = MODERN_XIII[idx].split(/\s+/);
  const rawWords = wordsByLine.get(ln.id) ?? [];
  if (modernTokens.length !== rawWords.length) throw new Error('Misaligned Hindi words: ' + ln.id);
  const words = rawWords.map((rw, wi) => {
    const wb = polyBounds(rw.polygon, cx0, cy0, sx13, sy13);
    const mod = (modernTokens[wi] ?? rw.normal).replace(/^-|-$/g, '');
    return {
      w: rw.w,
      doubts: ln.doubts.filter((d) => d.word === rw.w),
      written: rw.written,
      normal: rw.normal,
      roman: rw.roman,
      modern: mod,
      x: wb.x,
      y: wb.y,
      width: wb.w,
      height: wb.h,
    };
  });
  return {
    id: ln.id,
    n: ln.n,
    y0: box.y,
    y1: box.y + box.h,
    x0: box.x,
    x1: box.x + box.w,
    written: ln.written,
    normal: ln.normal,
    roman: ln.roman,
    modern: MODERN_XIII[idx],
    doubts: ln.doubts ?? [],
    words,
  };
});

writeFileSync(
  join(dataDir, 'plates', 'XIII.lens.json'),
  `${JSON.stringify(
    {
      width: 2336,
      height: 1703,
      plainHindi: PLAIN_HINDI_XIII,
      englishChunks: ENGLISH_CHUNKS,
      lines: lensLines,
    },
    null,
    2,
  )}\n`,
);

// 5. Build data/plates/five-hands.json with upright cropped coordinates for all 5 hands
const fhRaw = JSON.parse(readFileSync(join(srcDir, 'words', 'five-hands.json'), 'utf8'));
const transformHandPoly = (hand, poly) => {
  const hm = meta.hands[hand];
  const pts = poly.map(([x, y]) => (hm.rotate === 90 ? [hm.origH - 1 - y, x] : [x, y]));
  const xs = pts.map((p) => (p[0] - hm.cropX) * hm.scale);
  const ys = pts.map((p) => (p[1] - hm.cropY) * hm.scale);
  const x0 = Math.round(Math.min(...xs));
  const y0 = Math.round(Math.min(...ys));
  const x1 = Math.round(Math.max(...xs));
  const y1 = Math.round(Math.max(...ys));
  return { x: x0, y: y0, w: Math.max(4, x1 - x0), h: Math.max(4, y1 - y0) };
};

const fiveHandLines = {};
for (const hand of ['V', 'VIa', 'VIb', 'VIIa', 'VIIb']) {
  const hj = JSON.parse(readFileSync(join(dataDir, 'plates', `${hand}.json`), 'utf8'));
  const hm = meta.hands[hand];
  fiveHandLines[hand] = {
    width: hm.width,
    height: hm.height,
    plate: hj.plate,
    lines: hj.lines.map((ln) => ({
      id: ln.id,
      n: ln.n,
      written: ln.written,
      normal: ln.normal,
      roman: ln.roman,
      doubts: ln.doubts,
      roman_source: ln.roman_source,
      box: transformHandPoly(hand, ln.polygon),
    })),
  };
}

const fiveHandWords = fhRaw.words.map((entry) => ({
  n: entry.n,
  normal: entry.normal,
  roman: entry.roman,
  differs: entry.differs,
  missingIn: entry.missing_in ?? [],
  occurrences: entry.occurrences.map((occ) => ({
    hand: occ.hand,
    line: occ.line,
    w: occ.w,
    doubts: fiveHandLines[occ.hand].lines
      .find((l) => l.id === occ.line)
      .doubts.filter((d) => d.word === occ.w),
    written: occ.written,
    box: transformHandPoly(occ.hand, occ.polygon),
  })),
}));

writeFileSync(
  join(dataDir, 'plates', 'five-hands.json'),
  `${JSON.stringify(
    {
      text: fhRaw.text,
      counts: fhRaw.counts,
      defaultWord: 6, // बिशेशर: 4 letters, written 3 ways (बीशेशर, बेशेशर, बीमेसर) across 5 hands in the opening sentence
      hands: fiveHandLines,
      words: fiveHandWords,
    },
    null,
    2,
  )}\n`,
);

// 6. Build data/letters/index.json, lookalikes.json, and templates.json (using TypeScript thin + makeShape)
const lettersRaw = JSON.parse(readFileSync(join(srcDir, 'letters', 'index.json'), 'utf8'));
const lettersSlim = lettersRaw
  .filter((x) => x.style !== 'mahajani')
  .map((x) => ({
    file: x.file,
    style: x.style,
    devanagari: x.devanagari,
    kaithi: x.kaithi,
    roman: x.roman,
    source: x.source,
    note: x.note,
    sprite: meta.sprites[x.file],
  }));
writeFileSync(join(dataDir, 'letters', 'index.json'), `${JSON.stringify(lettersSlim)}\n`);

const lookalikes = JSON.parse(readFileSync(join(srcDir, 'letters', 'lookalikes.json'), 'utf8'));
writeFileSync(join(dataDir, 'letters', 'lookalikes.json'), `${JSON.stringify(lookalikes, null, 2)}\n`);

const templates = [];
for (const item of templateInputs) {
  const mask = { width: item.w, height: item.h, data: Uint8Array.from(item.bits) };
  const pts = thin(mask);
  const shape = makeShape(pts);
  if (!shape) continue;
  const grp = signGroup(item.sign);
  templates.push({
    sign: grp.sign,
    rawSign: item.sign,
    alike: grp.alike,
    style: item.style,
    file: item.file,
    aspect: Math.round(shape.aspect * 10000) / 10000,
    points: Array.from(shape.points, (v) => Math.round(v * 1000) / 1000),
  });
}
writeFileSync(join(dataDir, 'letters', 'templates.json'), `${JSON.stringify(templates)}\n`);

// 7. Build data/numbers/index.json with verified ASCII marks derived from Plate IV stroke descriptions
const numbersRaw = JSON.parse(readFileSync(join(srcDir, 'numbers', 'index.json'), 'utf8'));
function strokesToMarks(item) {
  const s = item.strokes.toLowerCase();
  if (item.kind === 'digit') return String(item.value.number);
  const tokens = s.split(/,\s*then\s*/);
  let out = '';
  for (const t of tokens) {
    if (t.includes('two s-shaped')) out += 'SS';
    else if (t.includes('s-shaped') && t.includes('long arc')) out += 'Z';
    else if (t.includes('s-shaped')) out += 'S';
    else if (t.includes('three upright')) out += '|||';
    else if (t.includes('two upright')) out += '||';
    else if (t.includes('one upright')) out += '|';
    else if (t.includes('three short dash')) out += '---';
    else if (t.includes('two short dash')) out += '--';
    else if (t.includes('one short dash')) out += '-';
    else if (t.includes('small circle')) out += 'o';
    else if (t.includes('bowl-shaped')) out += ')';
    else {
      const dm = /digit\s+(\d+)/.exec(t);
      if (dm) out += dm[1];
    }
  }
  // Special case: "bowl-shaped ..., then one upright stroke" -> `)|`
  if (tokens[0]?.includes('bowl-shaped') && !out.startsWith(')')) out = `)${out}`;
  return out;
}

const numbersOut = numbersRaw.map((item) => {
  const stem = basename(item.file, '.png');
  const marks = strokesToMarks(item);
  // Sanity-check every area, money, weight entry against our core decoder
  if (item.kind === 'area') {
    const res = readLand(marks);
    const ok = res.readings.some(
      (r) =>
        r.value.bigha === item.value.bigha &&
        r.value.kattha === item.value.kattha &&
        r.value.dhur === item.value.dhur,
    );
    if (!ok) throw new Error(`Plate IV land mismatch on ${item.file}: marks=${marks}`);
  } else if (item.kind === 'money') {
    const res = readMoney(marks);
    const ok = res.readings.some(
      (r) =>
        r.value.rupee === item.value.rupee &&
        r.value.anna === item.value.anna &&
        r.value.pie === item.value.pie,
    );
    if (!ok) throw new Error(`Plate IV money mismatch on ${item.file}: marks=${marks}`);
  } else if (item.kind === 'weight') {
    const res = readWeight(marks);
    const ok = res.readings.some(
      (r) =>
        r.value.maund === item.value.maund &&
        r.value.ser === item.value.ser &&
        r.value.chhatank === item.value.chhatank,
    );
    if (!ok) throw new Error(`Plate IV weight mismatch on ${item.file}: marks=${marks}`);
  }
  const [w, h] = meta.numbers[stem] ?? [0, 0];
  return {
    file: `${stem}.webp`,
    kind: item.kind,
    label: item.label,
    value: item.value,
    marks,
    strokes: item.strokes,
    certain: item.certain,
    note: item.note,
    width: w,
    height: h,
  };
});
writeFileSync(join(dataDir, 'numbers', 'index.json'), `${JSON.stringify(numbersOut, null, 2)}\n`);

// 8. Practice bundle (lines from XIII, V, VIII, X + easy words from XIII)
const practiceLines = [];
for (const hand of ['XIII', 'V', 'VIII', 'X']) {
  const hj = JSON.parse(readFileSync(join(dataDir, 'plates', `${hand}.json`), 'utf8'));
  for (const ln of hj.lines) {
    const dims = meta.practice[ln.id];
    if (!dims) continue;
    practiceLines.push({
      id: ln.id,
      hand,
      plate: hj.plate,
      n: ln.n,
      written: ln.written,
      normal: ln.normal,
      roman: ln.roman,
      doubts: ln.doubts,
      width: dims.width,
      height: dims.height,
    });
  }
}
writeFileSync(
  join(dataDir, 'practice', 'items.json'),
  `${JSON.stringify({ lines: practiceLines, viiiSample: meta.viiiSample }, null, 2)}\n`,
);

// 9. Gold modern-word mapping from modern-draft.txt
const goldRaw = readFileSync(join(srcDir, 'gold', 'modern-draft.txt'), 'utf8').trim();
const goldRows = ['# 1881 spelling\tmodern forms (pipe-separated, or - for none)'];
for (const pair of goldRaw.split('|')) {
  const parts = pair.trim().split(/\s+/);
  if (parts.length < 2) continue;
  const form = parts[0];
  const rest = parts.slice(1).join('|');
  goldRows.push(`${form}\t${rest}`);
}
writeFileSync(join(dataDir, 'gold', 'modern.tsv'), `${goldRows.join('\n')}\n`);

// 10. Testset files: lines.jsonl, splits.json, LICENSE
writeFileSync(
  join(dataDir, 'testset', 'lines.jsonl'),
  `${testsetLines.map((l) => JSON.stringify(l)).join('\n')}\n`,
);
writeFileSync(join(dataDir, 'testset', 'splits.json'), `${JSON.stringify(splits, null, 2)}\n`);
writeFileSync(
  join(dataDir, 'testset', 'LICENSE'),
  `Creative Commons Attribution 4.0 International (CC BY 4.0)

Grierson's 1881 printed transliterations, English translations, and page facsimiles are in the public domain
(Grierson died in 1941; Library of Congress copy states "unaware of any copyright restrictions").

All added annotations in this test set — line polygons, letter-by-letter written readings, normalised Devanagari,
doubt notes, splits, and documentation — are licensed under CC BY 4.0 by Anup Kumar Jha (December 2026).
Full licence text: https://creativecommons.org/licenses/by/4.0/legalcode
`,
);

// 11. Compute SHA-256 of frozen terms.txt and write data/SOURCES.md
const termsSha = createHash('sha256')
  .update(readFileSync(join(dataDir, 'lexicon', 'terms.txt')))
  .digest('hex');
const wordsSha = createHash('sha256')
  .update(readFileSync(join(dataDir, 'lexicon', 'words.tsv')))
  .digest('hex');
const ucdSha = createHash('sha256')
  .update(readFileSync(join(dataDir, 'unicode', 'excerpt.txt')))
  .digest('hex');

writeFileSync(
  join(dataDir, 'SOURCES.md'),
  `# Data Sources

Every third-party source used to build the derived files in \`data/\`, with origin URL, licence, date fetched, checksum, and changes made.

| File / Dataset | Origin URL | Licence | Date fetched | SHA-256 | What was changed |
|---|---|---|---|---|---|
| Grierson, *A Handbook to the Kayathi Character* (Calcutta, 1881), PDF (6.2 MB) | https://archive.org/details/handbooktokayath00grie | Public domain (author died 1941; Library of Congress copy: "unaware of any copyright restrictions") | 2026-12-24 | \`495e56cb65fa2edbc1314cc04a4b756b276347ff04371b0fb999ce42e46e13cb\` | Reference PDF for plate layout, rules, and transliterations. Not committed in the repository. |
| Grierson, *A Handbook to the Kayathi Character* (1881), JP2 scans (44 MB) | https://archive.org/download/handbooktokayath00grie/handbooktokayath00grie_jp2.zip | Public domain (as above) | 2026-12-24 | \`dbe7cced93fbee6f56a27bc43d3cd34d25f922b79795b58e14ef2123ed5c690d\` | Flattened, cropped into line images (\`testset/lines/*.webp\`), Plate XIII & five-hand ink masks, Plate I/II letter sprites, and Plate IV number cut-outs. Originals not committed. |
| *Kaithi Varna Mala*, Part 1 (Naval Kishore Press, 1881), PDF (9.3 MB) | https://archive.org/details/Bczy_kaithi-varna-mala-part-1-1881-naval-kishore-press | CC0 1.0 | 2026-12-24 | \`0fcc9f63e2b2260fadc943bb129e6bb86c3ef74f6bdd22846c330809882b90e2\` | Extracted printed letter cut-outs into \`letters/sheet-print.webp\` and \`letters/templates.json\`. Original PDF not committed. |
| Unicode Character Database, \`UnicodeData.txt\` | https://www.unicode.org/Public/UCD/latest/ucd/UnicodeData.txt | Unicode License v3 | 2026-12-24 | \`0736451de439ae7baf1425136617da495e09ee5afbe6e394374db7009ea08950\` | Filtered to Kaithi, Devanagari and North Indic Number Forms in \`data/unicode/excerpt.txt\` (\`${ucdSha}\`) and compiled into \`src/core/kaithi-table.ts\`. |
| Hindi Wikisource public-domain novels (Premchand, d. 1936; Devaki Nandan Khatri, d. 1913; 619 pages, 10.6M chars) | https://hi.wikisource.org/ | Public domain | 2026-12-24 | Derived word counts \`words.tsv\`: \`${wordsSha}\` | Tokenised and counted; kept 29,776 words occurring on 3+ pages or confirmed in CC0/CC-BY Aksharantar parts. No novel text is stored. |
| AI4Bharat Aksharantar (Hindi subset, 33 MB zip) | https://huggingface.co/datasets/ai4bharat/Aksharantar | Mined parts CC0; AK-Freq CC BY 4.0 (Dakshina, Existing, Wikidata, and name subsets excluded) | 2026-12-24 | \`208c2d1b128234e6dc777b50779b4f5e6214ab43244039349b530bf9868bdaf\` | Used only to confirm existence of rare Wikisource words; no rows copied. |
| Land, court and petition vocabulary (\`data/lexicon/terms.txt\`, 591 terms) | Original to this project: compiled by an AI model under the maintainer's direction, not checked by a Hindi or revenue expert (frozen 2026-12-24 before scoring the test split) | CC BY 4.0 | 2026-12-24 | \`${termsSha}\` | Added to the lexicon at count 20. |
| Grierson, *Bihar Peasant Life* (1885) | https://archive.org/details/cu31924072688025 | Public domain | 2026-12-24 | Cited only | Unit conversion facts (§§1490–1498). Not stored. |
| Bihar Revenue Glossary (approved 13 Oct 2025) | https://biharbhumi.bihar.gov.in/BiharBhumi/CitizenInfoDoc/Revenue%20Glossary%20Terms%20Final%20Approved%20131025.pdf | Licence not stated | 2026-12-24 | \`f2dc7acde5565e77cdc73b794ef9e5b01c56f142a547601acc24da9916384f55\` | Cited for 4 unit values (kattha in Patna ~1,361 sq ft, dhurki, decimal, acre). Document not stored. |
| Pandey, Unicode proposals N3389 & N3367 (2007) | https://www.unicode.org/wg2/docs/n3389.pdf , https://www.unicode.org/wg2/docs/n3367.pdf | Licence not stated | 2026-12-24 | N3389: \`8c2949eb6c9a950fead21e75e023d896072e065b64bb078500b55da1e2cd674f\` | Cited for spelling rules and North Indic number forms. No figures or files copied. |
| Plate transcriptions, polygons, doubts, gold list | Original (AI readers settled against Grierson 1881, Dec 2026; unchecked by a human Kaithi reader) | CC BY 4.0 (Grierson's 1881 text is public domain) | 2026-12-24 | — | Imported into \`data/plates/\`, \`data/testset/\`, \`data/gold/modern.tsv\`. |

## Explicitly excluded

- \`cs-khatiyan-cc-12-58-65-129-150-33-4-99\` on archive.org: excluded because it names real landholders on identifiable plots.
- \`KhatianDoc\` (CC BY-NC 4.0): cited in research only, never shipped.
- \`Aksharamukha\` (AGPL 3.0): never copied or translated.
`,
);

console.log(
  `Imported ${handFiles.length} hands (${testsetLines.length} lines), ${normalDiffs.length} regenerated normal lines, ${templates.length} letter templates, ${numbersOut.length} Plate IV numbers.`,
);
console.log(`terms.txt SHA-256: ${termsSha}`);
