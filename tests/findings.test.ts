// Each test here answers a fault that a reviewer found and that the earlier tests let through.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import published from '../data/results/testset.json';
import {
  BREAK_COSTS,
  buildLexicon,
  explain,
  landArea,
  makeShape,
  matchLetter,
  type Point,
  readLand,
  readWord,
  scorePredictions,
  strokePoints,
  type Template,
  type TestLine,
} from '../src/core/index.ts';
import { listNote, ruleReasons, T, valueHi } from '../src/web/i18n.ts';

const lexicon = buildLexicon(
  readFileSync('data/lexicon/words.tsv', 'utf8'),
  readFileSync('data/lexicon/terms.txt', 'utf8'),
);
const lines = readFileSync('data/testset/lines.jsonl', 'utf8')
  .trim()
  .split('\n')
  .map((l) => JSON.parse(l) as TestLine & { written: string });

describe('land strokes with no circle', () => {
  const plain = (marks: string) =>
    readLand(marks).readings.map((r) => `${r.value.bigha}-${r.value.kattha}-${r.value.dhur}`);

  it('are split into kattha and dhur in every way, with the split marked as our inference', () => {
    expect(plain('||')).toEqual(['0-10-0', '0-5-5']);
    expect(plain('10||')).toEqual(['10-10-0', '10-5-5']);
    expect(plain('|||1')).toEqual(['0-16-0', '0-10-6', '0-5-11']);
    expect(readLand('|||1').readings.map((r) => Boolean(r.inferred))).toEqual([false, true, true]);
    expect(readLand('||').readings[1]?.note?.en).toMatch(/inference/);
  });

  it('keep one reading when a circle, a digit or a single stroke leaves no doubt', () => {
    for (const marks of ['|', '|||o', '|1', '|1|', '10|||1|1']) expect(plain(marks)).toHaveLength(1);
  });
});

describe('scoring', () => {
  it('gives a perfect reading 0 whichever digits it uses', () => {
    const deva = (s: string) => s.replace(/\d/g, (d) => String.fromCharCode(0x966 + Number(d)));
    for (const form of [(s: string) => s, deva]) {
      const s = scorePredictions(
        lines,
        lines.map((l) => ({ id: l.id, text: form(l.normal) })),
      );
      expect(s.pooled).toBe(0);
    }
  });

  it('averages over hands, not over letters', () => {
    const truth: TestLine[] = [
      { id: 'A-1', hand: 'A', split: 'test', normal: 'कखगघचछजझ' },
      { id: 'B-1', hand: 'B', split: 'test', normal: 'कख' },
    ];
    const s = scorePredictions(truth, [
      { id: 'A-1', text: 'कखगघचछजझ' },
      { id: 'B-1', text: 'कग' },
    ]);
    expect(s.average).toBeCloseTo(0.25, 12);
    expect(s.pooled).toBeCloseTo(0.1, 12);
  });

  it('reproduces the published direct-conversion rates from the released lines', () => {
    const rows = lines.map((l) => ({ id: l.id, text: l.written }));
    for (const split of ['dev', 'test'] as const) {
      const s = scorePredictions(lines, rows, split);
      expect(s.average).toBeCloseTo(published.baselines['one-to-one'][split].average, 12);
      expect(s.pooled).toBeCloseTo(published.baselines['one-to-one'][split].pooled, 12);
    }
  });

  it('names prediction ids that match no line', () => {
    const s = scorePredictions(lines, [{ id: 'VIII-3', text: 'क' }], 'test');
    expect(s.unknown).toEqual(['VIII-3']);
    expect(s.matched).toBe(0);
    // A line of the other split is known, only not asked for.
    expect(scorePredictions(lines, [{ id: 'V-01', text: 'क' }], 'test').unknown).toEqual([]);
  });
});

it('converts a laggi given in metres, and areas to square metres and hectares', () => {
  const r = landArea({ bigha: 0, kattha: 1, dhur: 0 }, { length: 2.7432, unit: 'm' });
  if (!('area' in r)) throw new Error('refused');
  expect(r.area.sqFt).toBeCloseTo(1620, 6); // 20 squares of 9 ft
  expect(r.area.sqM).toBeCloseTo(150.502925, 5);
  expect(r.area.hectare).toBeCloseTo(0.0150502925, 9);
});

describe('frozen weights', () => {
  // Written form, word, total cost. One row for each exchange and each other step in rules.ts.
  const COSTS: [string, string, number][] = [
    ['की', 'कि', 0.15],
    ['ई', 'इ', 0.15],
    ['कि', 'की', 0.8],
    ['इ', 'ई', 0.4],
    ['कू', 'कु', 0.15],
    ['ऊ', 'उ', 0.15],
    ['कु', 'कू', 0.35],
    ['उ', 'ऊ', 0.35],
    ['श', 'स', 0.1],
    ['श', 'ष', 0.4],
    ['स', 'श', 0.4],
    ['स', 'ष', 0.6],
    ['ष', 'श', 0.6],
    ['ष', 'स', 0.6],
    ['ष', 'ख', 0.1],
    ['ख', 'ष', 0.8],
    ['ब', 'व', 0.35],
    ['व', 'ब', 0.35],
    ['ज', 'य', 0.5],
    ['य', 'ज', 0.5],
    ['न', 'ण', 0.4],
    ['न', 'ञ', 0.6],
    ['के', 'कै', 0.9],
    ['कै', 'के', 0.9],
    ['को', 'कौ', 0.7],
    ['कौ', 'को', 0.9],
    ['ए', 'ऐ', 0.9],
    ['ऐ', 'ए', 0.9],
    ['ओ', 'औ', 0.9],
    ['औ', 'ओ', 0.9],
    ['र', 'ड़', 0.6],
    ['करम', 'कर्म', 0.25],
    ['पकका', 'पक्का', 0.1],
    ['पता', 'पत्ता', 0.35],
    ['मे', 'में', 0.05],
    ['पसद', 'पसंद', 0.3],
    ['पनडा', 'पंडा', 0.2],
    ['पंडा', 'पण्डा', 0.1],
    ['पडा', 'पण्डा', 0.9],
    ['हीं', 'ही', 0.9],
    ['कर्म', 'करम', 0.3],
    ['कीआ', 'किया', 0.3],
    ['रि', 'ऋ', 0.3],
  ];
  it.each(COSTS)('%s for %s costs %f', (written, word, cost) => {
    expect(explain(written, word)?.cost).toBe(cost);
  });

  it('ranks by cost plus 0.45 for each tenfold drop in frequency, and breaks words at the frozen costs', () => {
    const small = buildLexicon('सन\t10\nनाम\t990');
    expect(readWord('शन', small).readings[1]?.score).toBeCloseTo(0.1 + 0.45 * 2, 12);
    expect(BREAK_COSTS).toEqual({ word: 0.9, unknown: 4.2, unknownPerLetter: 1.6 });
  });
});

describe('what a word result says about the list', () => {
  it('tells a listed word from an unlisted one when there is no other reading', () => {
    for (const w of ['नाम', 'होगा', 'पेश', 'थाने']) {
      const r = readWord(w, lexicon).readings;
      expect(r).toHaveLength(1);
      expect(r[0]?.score, w).not.toBeNull();
    }
    expect(readWord('खटोलना', lexicon).readings[0]?.score).toBeNull();
  });

  it('marks rare one-sign neighbours of common words as possible misprints', () => {
    const marked = (w: string) =>
      readWord(w, lexicon)
        .readings.filter((r) => r.maybeMisprint)
        .map((r) => r.text);
    expect(marked('बाप')).toEqual(['वाप']);
    expect(marked('बेटा')).toEqual(['वेटा', 'बैटा']);
    expect(marked('शन')).toEqual(['सञ']);
    expect(marked('लीखा')).toEqual([]);
  });

  it('asks for one word at a time when there is a space inside', () => {
    expect(readWord('मे में मे', lexicon).problem?.code).toBe('many-words');
  });
});

describe('command line', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kk-'));
  const run = (...args: string[]) =>
    spawnSync(process.execPath, ['bin/cli.js', ...args], { encoding: 'utf8' });
  beforeAll(() => {
    spawnSync(process.execPath, ['scripts/build-lib.mjs', '--quiet']);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('sends all of a long answer through a pipe', () => {
    const file = join(dir, 'big.txt');
    writeFileSync(file, 'नाम गाँव थाना\n'.repeat(20000));
    // A slow reader is what exposes an early exit.
    const out = spawnSync(
      '/bin/sh',
      ['-c', `"${process.execPath}" bin/cli.js convert --to kaithi "${file}" | (sleep 1; wc -c)`],
      { encoding: 'utf8' },
    );
    const expected = run('convert', '--to', 'kaithi', '--json', file);
    const text = (JSON.parse(expected.stdout) as { text: string }).text;
    expect(Number(out.stdout.trim())).toBe(Buffer.byteLength(text) + 1);
    expect(Buffer.byteLength(text)).toBeGreaterThan(200_000);
  });

  it('warns about unknown ids and gives the same exit code with and without --json', () => {
    const cases: [string, string, number][] = [
      ['typo.jsonl', '{"id":"VIII-3","text":"क"}', 1],
      ['empty.jsonl', '', 1],
      ['broken.jsonl', 'not json', 1],
      ['good.jsonl', '{"id":"VIII-03","text":"क"}', 0],
    ];
    for (const [name, body, code] of cases) {
      writeFileSync(join(dir, name), body);
      expect(run('score', join(dir, name)).status, name).toBe(code);
      expect(run('score', join(dir, name), '--json').status, `${name} --json`).toBe(code);
    }
    expect(run('score', join(dir, 'typo.jsonl')).stderr).toMatch(/VIII-3/);
  });
});

describe('the note under the readings', () => {
  it('says whether the word is listed, without rule codes in any reason', () => {
    const note = (w: string) => listNote(readWord(w, lexicon), 'hi');
    for (const w of ['नाम', 'होगा', 'पेश', 'थाने']) expect(note(w), w).toBe(T.inList.hi);
    expect(note('खटोलना')).toBe(T.notInList.hi);
    expect(note('मे में')).toBe('एक बार में एक ही शब्द पढ़िए।');
    for (const lang of ['hi', 'en'] as const) {
      expect(ruleReasons(['R1', 'R13'], lang)).not.toMatch(/R\d/);
    }
  });

  it('writes units in Hindi on Hindi pages and leaves codes alone', () => {
    expect(valueHi('10 bigha 16 kattha 6 dhur')).toBe('10 बीघा 16 कट्ठा 6 धुर');
    expect(valueHi('U+A839 NORTH INDIC QUANTITY MARK')).toBe('U+A839 NORTH INDIC QUANTITY MARK');
  });
});

describe('what the published text says about who did the trials', () => {
  const texts = [
    'README.md',
    'CHANGELOG.md',
    'ROADMAP.md',
    'data/SOURCES.md',
    ...['VALIDATION', 'LIMITS', 'PROVENANCE', 'DPG', 'ARCHITECTURE'].map((f) => `docs/${f}.md`),
    ...['bench', 'main', 'proof', 'practice'].map((f) => `src/web/${f}.tsx`),
    'src/web/i18n.ts',
  ].map((file) => [file, readFileSync(file, 'utf8')] as const);

  it.each(texts)('%s does not pass a scripted AI trial off as a human one', (_, text) => {
    expect(text).not.toMatch(/traced by hand|trial by hand|real tracing|letters by one person|हाथ से जाँच/i);
    // A bare "reviewer" reads as a person. Say "AI reviewer", or name the human who is still awaited.
    expect(text).not.toMatch(/\b(a|the) reviewer (could|identified|traced|found|placed)/i);
  });

  it('credits the court word list to an AI model, in the file and in the script that writes it', () => {
    for (const file of ['data/SOURCES.md', 'scripts/import-data.mjs']) {
      const row = readFileSync(file, 'utf8')
        .split('\n')
        .find((l) => l.includes('591 terms'));
      expect(row, file).toMatch(/compiled by an AI model/);
      expect(row, file).not.toMatch(/Anup/);
    }
    expect(readFileSync('docs/PROVENANCE.md', 'utf8')).toMatch(/terms\.txt`\) was compiled by an AI model/);
  });

  it('gives the counts that the stored Plate XX strokes really produce', () => {
    const { letters } = JSON.parse(readFileSync('data/letters/XX-scripted-strokes.json', 'utf8')) as {
      letters: { sign: string; strokes: Point[][] }[];
    };
    const raw = JSON.parse(readFileSync('data/letters/templates.json', 'utf8')) as (Omit<
      Template,
      'shape'
    > & {
      points: number[];
      aspect: number;
    })[];
    const templates = raw.map(({ points, aspect, ...t }) => ({
      ...t,
      shape: { points: Float32Array.from(points), count: points.length / 4, aspect },
    }));
    const within = (k: number, spacing: number) =>
      letters.filter(({ sign, strokes }) =>
        matchLetter(makeShape(strokePoints(strokes, spacing))!, templates, k).some((m) => m.sign === sign),
      ).length;
    expect([letters.length, within(5, 2), within(10, 2), within(5, 4), within(10, 4)]).toEqual([
      10, 5, 8, 4, 8,
    ]);
    const { asTried, asBench } = JSON.parse(
      readFileSync('data/results/tracing.json', 'utf8'),
    ).scriptedPlateXX;
    expect([asTried.top5, asTried.top10, asBench.top5, asBench.top10]).toEqual([5, 8, 4, 8]);
  });
});
