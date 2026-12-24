import { readFileSync } from 'node:fs';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  buildLexicon,
  correctionIssue,
  countDoubts,
  describePage,
  devanagariToKaithi,
  explain,
  findAgain,
  findInk,
  findLines,
  findTilt,
  flatten,
  kaithiToDevanagari,
  landArea,
  makeShape,
  markAnswer,
  marksFromUnicode,
  marksToUnicode,
  matchLetter,
  nameCue,
  parsePredictions,
  parseTranscript,
  readLand,
  readMoney,
  readWeight,
  readWord,
  scorePredictions,
  spellingKey,
  suggestBreaks,
  thin,
  transcriptToText,
  WARNING_BOTH,
  weekday,
  writeLand,
  writeMoney,
} from '../src/core/index.ts';
import { SAME_NAME } from '../src/core/kaithi-table.ts';

const lexicon = buildLexicon(
  readFileSync('data/lexicon/words.tsv', 'utf8'),
  readFileSync('data/lexicon/terms.txt', 'utf8'),
);

describe('exhaustive number round-trips (spec section 12)', () => {
  it('all 39,999 land values from 0 to 99 bigha survive plate-iv and quantity-mark round-trips', () => {
    let count = 0;
    for (let b = 0; b <= 99; b++) {
      for (let k = 0; k < 20; k++) {
        for (let d = 0; d < 20; d++) {
          if (!b && !k && !d) continue;
          count++;
          const w1 = writeLand({ bigha: b, kattha: k, dhur: d }, 'plate-iv');
          const r1 = readLand(w1);
          expect(
            r1.readings.some(
              (r) =>
                r.system === 'plate-iv' && r.value.bigha === b && r.value.kattha === k && r.value.dhur === d,
            ),
            `plate-iv miss ${b}-${k}-${d} (${w1})`,
          ).toBe(true);

          if (k || d) {
            const w2 = writeLand({ bigha: b, kattha: k, dhur: d }, 'quantity-mark');
            const r2 = readLand(w2);
            expect(
              r2.readings.some(
                (r) =>
                  r.system === 'quantity-mark' &&
                  r.value.bigha === b &&
                  r.value.kattha === k &&
                  r.value.dhur === d,
              ),
              `quantity-mark miss ${b}-${k}-${d} (${w2})`,
            ).toBe(true);
          }
        }
      }
    }
    expect(count).toBe(39999);
  });

  it('all 19,199 money values under 100 rupees round-trip uniquely', () => {
    let count = 0;
    for (let r = 0; r < 100; r++) {
      for (let a = 0; a < 16; a++) {
        for (let p = 0; p < 12; p++) {
          if (!r && !a && !p) continue;
          count++;
          const w = writeMoney({ rupee: r, anna: a, pie: p });
          const res = readMoney(w);
          expect(res.readings.length, `money ${r}-${a}-${p} (${w})`).toBe(1);
          expect(res.readings[0]?.value).toEqual({ rupee: r, anna: a, pie: p });
        }
      }
    }
    expect(count).toBe(19199);
  });

  it('marksToUnicode and marksFromUnicode round-trip', () => {
    for (const s of ['10|||1|1', 'S1', '7||--)|1', '17||o', 'S|||---']) {
      expect(marksFromUnicode(marksToUnicode(s))).toBe(s);
    }
  });
});

describe('property tests (fast-check)', () => {
  const markChars = fc.string({
    unit: fc.constantFrom(
      '0',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      '|',
      '-',
      'S',
      'Z',
      ')',
      'o',
      ' ',
      '।',
      '–',
      '?',
      'x',
    ),
    maxLength: 18,
  });

  it('any mark string never throws and never returns out-of-range units', () => {
    fc.assert(
      fc.property(markChars, (s) => {
        for (const r of readLand(s).readings) {
          expect(r.value.kattha).toBeLessThan(20);
          expect(r.value.dhur).toBeLessThan(20);
          expect(r.value.bigha).toBeGreaterThanOrEqual(0);
        }
        for (const r of readMoney(s).readings) {
          expect(r.value.anna).toBeLessThan(16);
          expect(r.value.pie).toBeLessThan(12);
          expect(r.value.rupee).toBeGreaterThanOrEqual(0);
        }
        for (const r of readWeight(s).readings) {
          expect(r.value.ser).toBeLessThan(40);
          expect(r.value.chhatank).toBeLessThan(16);
          expect(r.value.maund).toBeGreaterThanOrEqual(0);
        }
      }),
      { numRuns: 300 },
    );
  });

  const devWord = fc.string({
    unit: fc.constantFrom(
      'क',
      'ख',
      'ग',
      'त',
      'द',
      'न',
      'प',
      'ब',
      'म',
      'र',
      'ल',
      'व',
      'श',
      'स',
      'ह',
      'ा',
      'ि',
      'ी',
      'ु',
      'ू',
      'े',
      'ो',
    ),
    minLength: 1,
    maxLength: 8,
  });

  it('explain(w, w) costs 0, as-written is always readings[0], name mode has 1 unranked reading', () => {
    fc.assert(
      fc.property(devWord, (w) => {
        const self = explain(w, w);
        expect(self?.cost).toBe(0);
        const rw = readWord(w, lexicon);
        if (rw.readings.length > 0) {
          expect(rw.readings[0]?.kind).toBe('as-written');
          expect(rw.readings[0]?.text).toBe(rw.written);
        }
        const rn = readWord(w, lexicon, { mode: 'name' });
        if (rn.written) {
          expect(rn.readings.length).toBe(1);
          expect(rn.ranked).toBe(false);
        }
      }),
      { numRuns: 150 },
    );
  });

  it('every mapped Kaithi character round-trips through Devanagari', () => {
    for (const [k, d] of SAME_NAME) {
      const ks = String.fromCodePoint(k);
      const ds = String.fromCodePoint(d).normalize('NFC');
      expect(kaithiToDevanagari(ks).text).toBe(ds);
      expect(devanagariToKaithi(ds).text).toBe(ks);
    }
  });

  it('landArea grows monotonically with laggi and refuses without one', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 50 }),
        fc.integer({ min: 0, max: 19 }),
        fc.integer({ min: 1, max: 19 }),
        fc.double({ min: 4, max: 10, noNaN: true }),
        fc.double({ min: 0.1, max: 4.5, noNaN: true }),
        (bigha, kattha, dhur, l1, delta) => {
          const land = { bigha, kattha, dhur };
          const none = landArea(land, { length: 0, unit: 'ft' });
          expect('problem' in none).toBe(true);
          const a1 = landArea(land, { length: l1, unit: 'ft' });
          const a2 = landArea(land, { length: l1 + delta, unit: 'ft' });
          expect('area' in a1 && 'area' in a2).toBe(true);
          if ('area' in a1 && 'area' in a2) expect(a2.area.sqFt).toBeGreaterThan(a1.area.sqFt);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('CER is 0 for equal text, 1 for empty predictions, and never negative', () => {
    const truth = [
      { id: 'T-1', hand: 'H1', split: 'test' as const, normal: 'जिला पटना मे बदमाश' },
      { id: 'T-2', hand: 'H1', split: 'test' as const, normal: 'खेत मे घास' },
    ];
    expect(
      scorePredictions(
        truth,
        truth.map((t) => ({ id: t.id, text: t.normal })),
      ).pooled,
    ).toBe(0);
    expect(scorePredictions(truth, []).pooled).toBe(1);
    fc.assert(
      fc.property(devWord, (pred) => {
        const s = scorePredictions(truth, [
          { id: 'T-1', text: pred },
          { id: 'T-2', text: pred },
        ]);
        expect(s.pooled).toBeGreaterThanOrEqual(0);
        expect(s.average).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 50 },
    );
  });

  it('parseTranscript round-trips JSON.stringify(t)', () => {
    const sample = {
      version: 1 as const,
      title: '1912 Khatiyan <script>alert(1)</script>',
      tilt: 1.5,
      block: { x: 10, y: 20, width: 800, height: 600 },
      laggi: { length: 5.5, unit: 'hath' as const },
      lines: [
        {
          top: 40,
          bottom: 110,
          done: false,
          words: [
            { written: 'दीन', mode: 'word' as const, chosen: 'दिन', unsure: true, note: 'check vowel' },
            { written: 'रंजीत', mode: 'name' as const, chosen: null, unsure: false },
          ],
        },
      ],
    };
    const parsed = parseTranscript(JSON.stringify(sample));
    expect('transcript' in parsed).toBe(true);
    if ('transcript' in parsed) {
      expect(parsed.transcript).toEqual(sample);
      expect(countDoubts(parsed.transcript)).toBe(2);
      const txt = transcriptToText(parsed.transcript, 'hi');
      expect(txt.startsWith(WARNING_BOTH)).toBe(true);
      expect(txt.endsWith(WARNING_BOTH)).toBe(true);
    }
  });
});

describe('ugly inputs and boundary checks', () => {
  it('handles empty, whitespace, huge strings, mixed scripts, decomposed nukta, ZWJ, Latin, Bengali digits', () => {
    expect(readWord('', lexicon).readings).toEqual([]);
    expect(readWord('   \t\n ', lexicon).readings).toEqual([]);
    expect(readWord('क'.repeat(10000), lexicon).problem?.code).toBe('too-long');
    expect(readWord('abc123', lexicon).problem?.code).toBe('is-number');
    expect(readWord('hello', lexicon).problem?.code).toBe('other-script');
    expect(readWord('১২৩', lexicon).problem?.code).toBe('is-number');
    // Mixed Kaithi + Devanagari with ZWJ and decomposed nukta
    const mixed = readWord('\u{11099}\u{110ba}ी\u200dन', lexicon);
    expect(mixed.written).toBe('ड़ीन'.normalize('NFC'));
    expect(spellingKey('ज़िला')).toBe(spellingKey('जीला'));
  });

  it('parses JSONL with BOM, CRLF, broken line, duplicate id without crashing', () => {
    const raw =
      '\ufeff{"id":"A-1","text":"दिन"}\r\n{bad json\r\n{"id":"A-1","text":"दुबारा"}\r\n{"id":"A-2","text":"रात"}\r\n';
    const { rows, problems } = parsePredictions(raw);
    expect(rows.length).toBe(2);
    expect(problems.length).toBe(2);
    expect(problems.map((p) => p.code)).toEqual(['bad-json', 'duplicate-id']);
  });

  it('rejects wrong transcript versions and invalid laggi/weekday ranges', () => {
    const wrongVer = parseTranscript(
      '{"version":2,"title":"x","tilt":0,"block":{"x":0,"y":0,"width":1,"height":1},"lines":[]}',
    );
    expect('problem' in wrongVer && wrongVer.problem.code).toBe('wrong-version');
    const badLaggi = landArea({ bigha: 1, kattha: 0, dhur: 0 }, { length: 30, unit: 'ft' });
    expect('problem' in badLaggi && badLaggi.problem.code).toBe('laggi-range');
    expect(weekday(1799, 12, 31)).toBeNull();
    expect(weekday(1961, 1, 1)).toBeNull();
    expect(weekday(1900, 2, 29)).toBeNull(); // 1900 is not a leap year
    expect(weekday(1880, 2, 29)).toBe(0); // 1880 is a leap year (Sunday)
  });

  it('practice marking, name cues, word breaks, and correction issue work cleanly', () => {
    const mk = markAnswer('दीन', 'दीन', 'दिन');
    expect(mk.right).toBe(mk.of);
    const mkSpell = markAnswer('दिन', 'दीन', 'दिन');
    expect(mkSpell.right).toBe(mkSpell.of);

    expect(nameCue(['मौजे', 'मोहनपुर', 'मे'], 1)?.side).toBe('before');
    expect(nameCue(['रंजीत', 'सिंह'], 0)?.side).toBe('after');
    expect(suggestBreaks('खेतमेघाश', lexicon).length).toBeGreaterThanOrEqual(2);

    const issue = correctionIssue({
      lineId: 'XIII-04',
      field: 'written',
      now: 'उशका',
      shouldBe: 'उसका',
      why: '<b>test</b>',
    });
    expect(issue.url).toContain('github.com/AnupKumarJha/kaithikunji/issues/new');
    expect(issue.body).toContain('XIII-04');
  });

  it('ink, thin, makeShape, matchLetter, describePage and findAgain run cleanly on synthetic images', () => {
    const w = 120;
    const h = 100;
    const grey = new Uint8Array(w * h).fill(235);
    // Draw two horizontal text-like bands with repeated L-shaped glyphs
    for (const bandY of [20, 62]) {
      for (const gx of [15, 65]) {
        for (let y = bandY; y < bandY + 20; y++) {
          for (let x = gx; x < gx + 4; x++) grey[y * w + x] = 30;
        }
        for (let y = bandY + 16; y < bandY + 20; y++) {
          for (let x = gx; x < gx + 18; x++) grey[y * w + x] = 30;
        }
      }
    }
    const flat = flatten({ width: w, height: h, data: grey }, 31);
    const mask = findInk(flat, { window: 21, k: 0.2, minSpeck: 5 });
    expect(Math.abs(findTilt(mask))).toBeLessThanOrEqual(4);
    const lines = findLines(mask);
    expect(lines.length).toBeGreaterThanOrEqual(1);

    const pts = thin({ width: w, height: h, data: mask.data });
    expect(pts.length).toBeGreaterThan(10);
    const sh = makeShape(pts);
    expect(sh).not.toBeNull();
    if (sh) {
      const m = matchLetter(sh, [{ sign: 'क', alike: ['क'], style: 'kayathi', file: 'k.png', shape: sh }], 3);
      expect(m[0]?.sign).toBe('क');
    }

    const page = describePage(mask, 24);
    const again = findAgain(page, { x: 14, y: 18, width: 22, height: 24 }, 4);
    expect(again.length).toBeGreaterThanOrEqual(1);
  });
});
