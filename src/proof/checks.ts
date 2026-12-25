import termsTxt from '../../data/lexicon/terms.txt?raw';
import wordsTsv from '../../data/lexicon/words.tsv?raw';
import numbersIndex from '../../data/numbers/index.json';
import fiveHands from '../../data/plates/five-hands.json';
import xiiiLens from '../../data/plates/XIII.lens.json';
import splits from '../../data/testset/splits.json';
import ucdExcerpt from '../../data/unicode/excerpt.txt?raw';
import {
  buildLexicon,
  devanagariToKaithi,
  explain,
  kaithiToDevanagari,
  type Land,
  laggiToFeet,
  landArea,
  type Money,
  marksToUnicode,
  readLand,
  readMoney,
  readWeight,
  readWord,
  toDhur,
  toPie,
  type Weight,
  weekday,
  weightInKg,
} from '../core/index.ts';
import { SAME_NAME } from '../core/kaithi-table.ts';
import { glossary, handbook, n3367, n3389, peasantLife, unicodeData } from '../core/sources.ts';
import type { Group } from './harness.ts';

let cachedLexicon: ReturnType<typeof buildLexicon> | undefined;
const getLexicon = () => {
  cachedLexicon ??= buildLexicon(wordsTsv, termsTxt);
  return cachedLexicon;
};

function fmtLand(v: Land): string {
  const p: string[] = [];
  if (v.bigha) p.push(`${v.bigha} bigha`);
  if (v.kattha) p.push(`${v.kattha} kattha`);
  if (v.dhur) p.push(`${v.dhur} dhur`);
  return p.join(' ') || '0 bigha';
}

function fmtMoney(v: Money): string {
  const p: string[] = [];
  if (v.rupee) p.push(`${v.rupee} rupee`);
  if (v.anna) p.push(`${v.anna} anna`);
  if (v.pie) p.push(`${v.pie} pie`);
  return p.join(' ') || '0 rupee';
}

function fmtWeight(v: Weight): string {
  const p: string[] = [];
  if (v.maund) p.push(`${v.maund} maund`);
  if (v.ser) p.push(`${v.ser} ser`);
  if (v.chhatank) p.push(`${v.chhatank} chhatank`);
  return p.join(' ') || '0 maund';
}

const ucdRows = ucdExcerpt
  .trim()
  .split('\n')
  .map((row) => row.split(';'));
const ucdByCode = new Map(ucdRows.map((cols) => [cols[0] as string, cols]));

const explainRules = (written: string, word: string): string =>
  explain(written, word)?.rules.join('+') ?? 'no rule';

const F = (n: number, step: number) => '|'.repeat(Math.floor(n / step));

const hasExact = <T extends object>(readings: readonly { value: T }[], want: Partial<T>): boolean =>
  readings.some((r) =>
    Object.entries(r.value).every(([k, v]) => v === ((want as Record<string, number>)[k] ?? 0)),
  );

/** Ground-truth checks against published sources (spec section 7). Same list runs in tests, CLI and browser. */
export const groups: Group[] = [
  {
    id: 'numbers',
    title: 'Numbers: land, money and weight',
    about:
      'Checks the decoder against Grierson Plate IV (1881), Pandey N3367 (2007), Plate X (1880), and UnicodeData.txt.',
    checks: [
      {
        id: 'num-land-10-16-6',
        claim: "The plate's own worked example reads correctly",
        source: handbook('Plate IV (PDF 25)'),
        expected: '10 bigha 16 kattha 6 dhur',
        run: () =>
          readLand('10|||1|1')
            .readings.map((r) => fmtLand(r.value))
            .join(' / '),
      },
      {
        id: 'num-land-6k',
        claim: 'One stroke and a 1 is six kattha',
        source: handbook('Plate IV (PDF 25)'),
        expected: '6 kattha',
        run: () =>
          readLand('|1')
            .readings.map((r) => fmtLand(r.value))
            .join(' / '),
      },
      {
        id: 'num-land-15k',
        claim: 'Three strokes and a circle is fifteen kattha',
        source: handbook('Plate IV (PDF 25)'),
        expected: '15 kattha',
        run: () =>
          readLand('|||o')
            .readings.map((r) => fmtLand(r.value))
            .join(' / '),
      },
      {
        id: 'num-land-11d',
        claim: 'Two S marks, two strokes and a 1 is eleven dhur',
        source: handbook('Plate IV (PDF 25)'),
        expected: '11 dhur',
        run: () =>
          readLand('SS||1')
            .readings.map((r) => fmtLand(r.value))
            .join(' / '),
      },
      {
        id: 'num-land-5d',
        claim: 'Two S marks, a stroke and a circle is five dhur',
        source: handbook('Plate IV (PDF 25)'),
        expected: '5 dhur',
        run: () =>
          readLand('SS|o')
            .readings.map((r) => fmtLand(r.value))
            .join(' / '),
      },
      {
        id: 'num-land-two-ways',
        claim: 'S 1 is reported both ways, never one (guards the 20-fold kattha vs dhur hazard)',
        source: n3367('p. 9; also Grierson Plate IV (PDF 25)'),
        expected: '1 kattha / 1 dhur',
        run: () =>
          readLand('S1')
            .readings.map((r) => fmtLand(r.value))
            .join(' / '),
      },
      {
        id: 'num-land-all19',
        claim: 'All 19 land examples on Plate IV read as labelled',
        source: handbook('Plate IV (PDF 25)'),
        expected: 19,
        run: () => {
          const areaItems = numbersIndex.filter((x) => x.kind === 'area');
          let ok = 0;
          for (const item of areaItems) {
            const v = item.value as Land;
            const hit = readLand(item.marks).readings.some(
              (r) => r.value.bigha === v.bigha && r.value.kattha === v.kattha && r.value.dhur === v.dhur,
            );
            if (hit) ok++;
          }
          return ok;
        },
      },
      {
        id: 'num-money-5a',
        claim: 'A stroke and a dash in the bowl is five annas',
        source: handbook('Plate IV (PDF 25)'),
        expected: '5 anna',
        run: () =>
          readMoney('|-)')
            .readings.map((r) => fmtMoney(r.value))
            .join(' / '),
      },
      {
        id: 'num-money-12a',
        claim: 'Three strokes in the bowl is twelve annas',
        source: handbook('Plate IV (PDF 25)'),
        expected: '12 anna',
        run: () =>
          readMoney('|||)')
            .readings.map((r) => fmtMoney(r.value))
            .join(' / '),
      },
      {
        id: 'num-money-9p',
        claim: 'Three strokes after the bowl is nine pies',
        source: handbook('Plate IV (PDF 25)'),
        expected: '9 pie',
        run: () =>
          readMoney(')|||')
            .readings.map((r) => fmtMoney(r.value))
            .join(' / '),
      },
      {
        id: 'num-money-7-10-4',
        claim: 'Rs 7-10-4 reads correctly',
        source: handbook('Plate IV (PDF 25)'),
        expected: '7 rupee 10 anna 4 pie',
        run: () =>
          readMoney('7||--)|1')
            .readings.map((r) => fmtMoney(r.value))
            .join(' / '),
      },
      {
        id: 'num-money-17-8',
        claim: 'The amount in a real bond of 12 May 1880 reads correctly',
        source: handbook('Plate X (PDF 34, 35); also N3367 p. 6'),
        expected: '17 rupee 8 anna',
        run: () =>
          readMoney('17||o')
            .readings.map((r) => fmtMoney(r.value))
            .join(' / '),
      },
      {
        id: 'num-money-half35',
        claim: 'Twice Rs 17-8 equals Rs 35 in pies, matching the bond text',
        source: handbook('Plate X text (PDF 35)'),
        expected: 6720,
        unit: 'pies',
        run: () => {
          const first = readMoney('17||o').readings[0];
          return first ? toPie(first.value) * 2 : -1;
        },
      },
      {
        id: 'num-weight-9c',
        claim: 'S, two strokes and a dash is nine chhatank',
        source: handbook('Plate IV (PDF 25)'),
        expected: '9 chhatank',
        run: () =>
          readWeight('S||-')
            .readings.filter((r) => !r.regional)
            .map((r) => fmtWeight(r.value))
            .join(' / '),
      },
      {
        id: 'num-weight-11s',
        claim: 'One stroke and a 1 is eleven ser',
        source: handbook('Plate IV (PDF 25)'),
        expected: '11 ser',
        run: () =>
          readWeight('|1')
            .readings.map((r) => fmtWeight(r.value))
            .join(' / '),
      },
      {
        id: 'num-weight-30s',
        claim: 'Three strokes is thirty ser',
        source: handbook('Plate IV (PDF 25)'),
        expected: '30 ser',
        run: () =>
          readWeight('|||')
            .readings.map((r) => fmtWeight(r.value))
            .join(' / '),
      },
      {
        id: 'num-weight-odd',
        claim: 'The one irregular Plate IV weight example includes 1 maund 10 ser 10 chhatank',
        source: handbook('Plate IV (PDF 25)'),
        expected: true,
        run: () =>
          readWeight('1So||--').readings.some(
            (r) => r.value.maund === 1 && r.value.ser === 10 && r.value.chhatank === 10,
          ),
      },
      {
        id: 'num-weight-odd-drawn',
        knownActual: '1 maund 10 chhatank',
        claim: 'Read strictly as drawn, the irregular weight example disagrees with its 1881 label',
        source: handbook('Plate IV (PDF 25)'),
        expected: '1 maund 10 ser 10 chhatank',
        knownDifference:
          'Plate IV draws an S mark instead of a vertical quarter stroke between 1 and the circle; read strictly as drawn there is no ser stroke, giving 1 maund 10 chhatank (0 ser). Both readings are shown.',
        run: () => {
          const asDrawn = readWeight('1So||--').readings.find((r) => !r.attested);
          return asDrawn ? fmtWeight(asDrawn.value) : 'none';
        },
      },
      {
        id: 'num-n7-anna',
        claim: 'All fifteen anna signs in Pandey N3367 read correctly',
        source: n3367('p. 7'),
        expected: 15,
        run: () => {
          let ok = 0;
          for (let a = 1; a <= 15; a++) {
            const w = `${F(a, 4)}${'-'.repeat(a % 4)})`;
            if (hasExact(readMoney(w).readings, { anna: a })) ok++;
          }
          return ok;
        },
      },
      {
        id: 'num-n7-pie',
        claim: 'Pies 1 to 11 in both ways of writing them (22 forms) read correctly',
        source: n3367('p. 7'),
        expected: 22,
        run: () => {
          let ok = 0;
          for (let p = 1; p <= 11; p++) {
            for (const w of [`)` + F(p, 3) + '-'.repeat(p % 3), `)` + F(p, 3) + (p % 3 || '')]) {
              if (hasExact(readMoney(w).readings, { pie: p })) ok++;
            }
          }
          return ok;
        },
      },
      {
        id: 'num-n7-ser',
        claim:
          'Ser 1 to 39 read correctly (N3367 p. 8 misprints "32 ser" on rows 33 to 38; we follow the signs)',
        source: n3367('p. 8'),
        expected: 39,
        run: () => {
          let ok = 0;
          for (let s = 1; s <= 39; s++) {
            const w = `${F(s, 10)}S${s % 10 || ''}`;
            if (hasExact(readWeight(w).readings, { ser: s })) ok++;
          }
          return ok;
        },
      },
      {
        id: 'num-n7-ser-after',
        claim: 'Ser written after the S mark (1, 10, 15, 20, 25, 30, 35) all read correctly',
        source: n3367('p. 9'),
        expected: 7,
        run: () => {
          const cases: readonly (readonly [number, string])[] = [
            [1, 'S1'],
            [10, 'S|'],
            [15, 'S|5'],
            [20, 'S||'],
            [25, 'S||5'],
            [30, 'S|||'],
            [35, 'S|||5'],
          ];
          return cases.filter(([s, w]) => hasExact(readWeight(w).readings, { ser: s })).length;
        },
      },
      {
        id: 'num-n7-chhatank',
        claim: 'Chhatank 1 to 15 all read correctly',
        source: n3367('p. 9'),
        expected: 15,
        run: () => {
          let ok = 0;
          for (let c = 1; c <= 15; c++) {
            const w = `S${F(c, 4)}${'-'.repeat(c % 4)}`;
            if (hasExact(readWeight(w).readings, { chhatank: c })) ok++;
          }
          return ok;
        },
      },
      {
        id: 'num-n7-land',
        claim: 'Kattha 1 to 19 and dhur 1 to 19 (38 forms) all read correctly',
        source: n3367('p. 9'),
        expected: 38,
        run: () => {
          let ok = 0;
          for (let k = 1; k <= 19; k++) {
            if (hasExact(readLand(`${F(k, 5)}${k % 5 || ''}S`).readings, { kattha: k })) ok++;
            if (hasExact(readLand(`S${F(k, 5)}${k % 5 || ''}`).readings, { dhur: k })) ok++;
          }
          return ok;
        },
      },
      {
        id: 'num-n7-run-together',
        claim: 'Sers and chhatanks written together are reported in all four ways',
        source: n3367('section 5.2, pp. 5 to 6'),
        expected: '15 chhatank / 10 ser 11 chhatank / 20 ser 7 chhatank / 30 ser 3 chhatank',
        run: () =>
          readWeight('S|||---')
            .readings.map((r) => fmtWeight(r.value))
            .join(' / '),
      },
      {
        id: 'num-n7-circle',
        claim: 'With the circle closing the sers, each of those three forms has one reading only',
        source: n3367('section 5.2, p. 6'),
        expected: '10 ser 11 chhatank / 20 ser 7 chhatank / 30 ser 3 chhatank',
        run: () =>
          ['S|o||---', 'S||o|---', 'S|||o---']
            .map((m) => {
              const rs = readWeight(m).readings;
              return rs.length === 1 && rs[0] ? fmtWeight(rs[0].value) : `(${rs.length})`;
            })
            .join(' / '),
      },
      {
        id: 'num-n7-no-circle',
        claim: 'Two strokes without the circle still read as ten kattha, marked unattested',
        source: n3367('section 5.2, p. 6 ("not mandatory")'),
        expected: '10 kattha, not attested',
        run: () => {
          const r = readLand('||').readings[0];
          return r ? `${fmtLand(r.value)}, ${r.attested ? 'attested' : 'not attested'}` : 'none';
        },
      },
      {
        id: 'num-ucd-anna',
        claim: "Unicode's own numeric fraction fields for U+A830..A835 agree with all 15 anna readings",
        source: unicodeData('U+A830 to U+A835 numeric field'),
        expected: 15,
        run: () => {
          const frac = (code: string) => {
            const raw = ucdByCode.get(code)?.[8] ?? '0';
            const [num, den] = raw.split('/').map(Number);
            return den ? (num ?? 0) / den : Number(raw);
          };
          const qVal = [0, frac('A830'), frac('A831'), frac('A832')];
          const dVal = [0, frac('A833'), frac('A834'), frac('A835')];
          let ok = 0;
          for (let a = 1; a <= 15; a++) {
            const q = Math.floor(a / 4);
            const d = a % 4;
            const ucdAnnas = Math.round(((qVal[q] ?? 0) + (dVal[d] ?? 0)) * 16);
            const decoded = readMoney(`${'|'.repeat(q)}${'-'.repeat(d)})`).readings[0]?.value.anna;
            if (ucdAnnas === a && decoded === a) ok++;
          }
          return ok;
        },
      },
      {
        id: 'num-ucd-quantity',
        claim: 'The S mark maps to U+A839 NORTH INDIC QUANTITY MARK',
        source: unicodeData('U+A839; also N3367 p. 8'),
        expected: 'U+A839 NORTH INDIC QUANTITY MARK',
        run: () => {
          const cp = marksToUnicode('S').codePointAt(0)?.toString(16).toUpperCase() ?? '';
          const name = ucdByCode.get(cp)?.[1] ?? '';
          return `U+${cp} ${name}`;
        },
      },
      {
        id: 'num-refuse',
        claim: 'Four strokes are refused, never silently repaired',
        source: handbook('Plate IV (PDF 25): no form has more than three strokes'),
        expected: 'no reading',
        run: () => (readLand('||||1').readings.length === 0 ? 'no reading' : 'accepted'),
      },
    ],
  },
  {
    id: 'units',
    title: 'Units: land area and weight',
    about:
      'Checks every unit relation against Grierson, Bihar Peasant Life (1885) and the Bihar Revenue Glossary (2025).',
    checks: [
      {
        id: 'unit-kattha-patna',
        claim:
          'The state figure of 1,361 sq ft for a Patna kattha works back to a laggi of 8 ft 3 in, which converts to the same area',
        source: glossary(
          'kattha, "about 1,361 sq ft" for Patna. No laggi length is printed there: 8 ft 3 in is our own back-calculation',
        ),
        expected: 1361,
        tolerance: 0.5,
        toleranceReason: 'The state glossary rounds to whole square feet ("about 1,361 sq ft").',
        unit: 'sq ft',
        run: () => {
          // Tests the arithmetic, not the custom: nearest whole inch whose square makes 1/20 of the printed area.
          const length = Math.round(Math.sqrt(1361 / 20) * 12) / 12;
          const r = landArea({ bigha: 0, kattha: 1, dhur: 0 }, { length, unit: 'ft' });
          return 'area' in r && length === 8.25 ? r.area.sqFt : -1;
        },
      },
      {
        id: 'unit-dhur-kattha',
        claim: '20 dhur make 1 kattha',
        source: peasantLife('§1495, p. 428'),
        expected: 20,
        run: () => toDhur({ bigha: 0, kattha: 1, dhur: 0 }),
      },
      {
        id: 'unit-kattha-bigha',
        claim: '20 kattha (400 dhur) make 1 bigha',
        source: peasantLife('§1495, p. 428'),
        expected: 400,
        run: () => toDhur({ bigha: 1, kattha: 0, dhur: 0 }),
      },
      {
        id: 'unit-pakka-bigha',
        claim: 'The pakka bigha (14,400 sq ft) is 1,600 square yards',
        source: peasantLife('§1495, p. 428'),
        expected: 1600,
        unit: 'sq yd',
        run: () => {
          const r = landArea({ bigha: 1, kattha: 0, dhur: 0 }, { length: 6, unit: 'ft' });
          return 'area' in r ? r.area.sqFt / 9 : -1;
        },
      },
      {
        id: 'unit-third-acre',
        claim: 'The pakka bigha is a little less than one third of an acre',
        source: peasantLife('§1495, p. 428'),
        expected: true,
        run: () => {
          const r = landArea({ bigha: 1, kattha: 0, dhur: 0 }, { length: 6, unit: 'ft' });
          return 'area' in r && r.area.acre > 0.32 && r.area.acre < 0.3333;
        },
      },
      {
        id: 'unit-acre',
        claim: 'Both sources agree an acre is 43,560 square feet (4,840 sq yd)',
        source: glossary('acre; also Bihar Peasant Life §1495'),
        expected: 43560,
        unit: 'sq ft',
        run: () => {
          const r = landArea({ bigha: 1, kattha: 0, dhur: 0 }, { length: 9, unit: 'ft' });
          return 'area' in r ? Math.round(r.area.sqFt / r.area.acre) : -1;
        },
      },
      {
        id: 'unit-decimal',
        claim: '100 decimal make 1 acre (43,560 sq ft)',
        source: glossary('decimal and acre'),
        expected: 43560,
        unit: 'sq ft',
        run: () => {
          const r = landArea({ bigha: 1, kattha: 0, dhur: 0 }, { length: 9, unit: 'ft' });
          return 'area' in r ? Math.round((r.area.sqFt / r.area.decimal) * 100) : -1;
        },
      },
      {
        id: 'unit-laggi-gaj',
        claim: 'The common laggi of 6 hath is 3 gaj (yards)',
        source: peasantLife('§§1490, 1491, p. 425'),
        expected: 3,
        unit: 'yd',
        run: () => laggiToFeet({ length: 6, unit: 'hath' }) / 3,
      },
      {
        id: 'unit-kos',
        claim: 'A kos of 1,200 common laggi is 80 yards more than two miles',
        source: peasantLife('§1492, p. 426'),
        expected: 80,
        unit: 'yd',
        run: () => 1200 * (laggiToFeet({ length: 6, unit: 'hath' }) / 3) - 3520,
      },
      {
        id: 'unit-maund-lb',
        claim: 'A maund of 100 lb troy equals 82.286 lb avoirdupois',
        source: peasantLife('§1498, p. 430'),
        expected: 82.286,
        tolerance: 0.0005,
        toleranceReason: 'Grierson prints the pound equivalent to three decimal places.',
        unit: 'lb',
        run: () => weightInKg({ maund: 1, ser: 0, chhatank: 0 }).kg / 0.45359237,
      },
      {
        id: 'unit-maund-ton',
        claim: 'An English ton (2,240 lb) holds 27.222 standard maunds',
        source: peasantLife('§1498, p. 430'),
        expected: 27.222,
        tolerance: 0.0005,
        toleranceReason: 'Grierson prints the figure to three decimal places.',
        unit: 'maunds',
        run: () => 2240 / (weightInKg({ maund: 1, ser: 0, chhatank: 0 }).kg / 0.45359237),
      },
      {
        id: 'unit-tola',
        claim: '40 ser × 16 chhatank × 5 tola × 180 grains adds up to 100 troy pounds',
        source: peasantLife('§1498, p. 430'),
        expected: 100,
        unit: 'lb troy',
        run: () => {
          const chhatanksPerMaund =
            weightInKg({ maund: 1, ser: 0, chhatank: 0 }).kg /
            weightInKg({ maund: 0, ser: 0, chhatank: 1 }).kg;
          return Math.round((chhatanksPerMaund * 5 * 180) / 5760);
        },
      },
      {
        id: 'unit-no-laggi',
        claim: 'Without a laggi there is no acre figure',
        source: peasantLife('§1491: the laggi "varies greatly"'),
        expected: 'missing-laggi',
        run: () => {
          const r = landArea({ bigha: 1, kattha: 0, dhur: 0 }, { length: 0, unit: 'ft' });
          return 'problem' in r ? r.problem.code : 'converted';
        },
      },
    ],
  },
  {
    id: 'spelling',
    title: 'Spelling rules: Kaithi to Hindi',
    about:
      'Selected examples from Grierson and Pandey, observations from the AI readings and checks on our own safeguards.',
    checks: [
      {
        id: 'sp-r1',
        claim: 'Long i written for short i: जीला → ज़िला',
        source: handbook('Plate XIII line 3 (PDF 40, 41)'),
        expected: 'R1',
        run: () => explainRules('जीला', 'ज़िला'),
      },
      {
        id: 'sp-r1b',
        claim: 'Long i written for short i: दीन → दिन',
        source: handbook('Plate XIII line 6 (PDF 40, 41)'),
        expected: 'R1',
        run: () => explainRules('दीन', 'दिन'),
      },
      {
        id: 'sp-r2',
        claim: 'Short u for long u with श for स: कशुर → क़सूर',
        source: handbook('Plate XIII line 6 (PDF 40, 41)'),
        expected: 'R3+R2',
        run: () => explainRules('कशुर', 'क़सूर'),
      },
      {
        id: 'sp-r3',
        claim: 'श stands for स and separate letters for a conjunct: वशतु → वस्तु',
        source: handbook('p. 4 (PDF 18)'),
        expected: 'R3+R8',
        run: () => explainRules('वशतु', 'वस्तु'),
      },
      {
        id: 'sp-r3b',
        claim: 'स written for श: खुसी → खुशी',
        source: n3389('section 5.3, p. 23'),
        expected: 'R3',
        run: () => explainRules('खुसी', 'खुशी'),
      },
      {
        id: 'sp-r3c',
        claim: 'श written for स: घाश → घास',
        source: handbook('Plate XIII line 6 (PDF 40, 41)'),
        expected: 'R3',
        run: () => explainRules('घाश', 'घास'),
      },
      {
        id: 'sp-r4',
        claim: 'ष written for ख: देषना → देखना',
        source: handbook('p. 3 (PDF 17)'),
        expected: 'R4',
        run: () => explainRules('देषना', 'देखना'),
      },
      {
        id: 'sp-r4b',
        claim: 'ख written for ष: खष्ठ → षष्ठ',
        source: handbook('p. 3 (PDF 17)'),
        expected: 'R4',
        run: () => explainRules('खष्ठ', 'षष्ठ'),
      },
      {
        id: 'sp-r5',
        claim: 'ब written for व: बर्ग → वर्ग',
        source: handbook('p. 3 (PDF 17)'),
        expected: 'R5',
        run: () => explainRules('बर्ग', 'वर्ग'),
      },
      {
        id: 'sp-r6',
        claim: 'ज written for य: जोग → योग',
        source: handbook('p. 3 (PDF 17)'),
        expected: 'R6',
        run: () => explainRules('जोग', 'योग'),
      },
      {
        id: 'sp-r6b',
        knownActual: 'no rule',
        claim: 'The proposal example जोग → योग्य drops the final य too',
        source: n3389('p. 25'),
        expected: 'R6',
        knownDifference:
          'In जोग → योग्य the final य is lost as well as ज for य. No rule in our engine restores a dropped final consonant, so we offer योग and not योग्य.',
        run: () => explainRules('जोग', 'योग्य'),
      },
      {
        id: 'sp-r7',
        claim: 'Doubled consonant written once: पता → पत्ता',
        source: n3389('section 5.6, p. 27'),
        expected: 'R7',
        run: () => explainRules('पता', 'पत्ता'),
      },
      {
        id: 'sp-r7b',
        claim: 'Reading पता offers both पता and पत्ता',
        source: n3389('section 5.6, p. 27'),
        expected: 'पता + पत्ता',
        run: () => {
          const texts = readWord('पता', getLexicon()).readings.map((r) => r.text);
          return texts.includes('पता') && texts.includes('पत्ता') ? 'पता + पत्ता' : texts.join(', ');
        },
      },
      {
        id: 'sp-r8',
        claim: 'Joined letters written separately: करम → कर्म',
        source: n3389('section 5.6, p. 27'),
        expected: 'R8',
        run: () => explainRules('करम', 'कर्म'),
      },
      {
        id: 'sp-r8b',
        claim: 'Joined letters and sibilant: परदेस → प्रदेश',
        source: n3389('section 5.6, p. 27'),
        expected: 'R8+R3',
        run: () => explainRules('परदेस', 'प्रदेश'),
      },
      {
        id: 'sp-r8c',
        claim: 'Joined letters written separately: सरब → सर्ब',
        source: handbook('p. 2 (PDF 16)'),
        expected: 'R8',
        run: () => explainRules('सरब', 'सर्ब'),
      },
      {
        id: 'sp-r8d',
        claim: 'Joined letters written separately: पुसतक → पुस्तक',
        source: handbook('p. 2 (PDF 16)'),
        expected: 'R8',
        run: () => explainRules('पुसतक', 'पुस्तक'),
      },
      {
        id: 'sp-r8e',
        claim: 'Joined letters written separately: गरह → ग्रह',
        source: handbook('p. 2 (PDF 16)'),
        expected: 'R8',
        run: () => explainRules('गरह', 'ग्रह'),
      },
      {
        id: 'sp-r9',
        claim: 'Anusvara stands for all five class nasals (five printed pairs)',
        source: handbook('p. 2 (PDF 16)'),
        expected: 5,
        run: () => {
          const pairs: readonly (readonly [string, string])[] = [
            ['अंक', 'अङ्क'],
            ['पंच', 'पञ्च'],
            ['दंड', 'दण्ड'],
            ['कुंद', 'कुन्द'],
            ['स्तंभ', 'स्तम्भ'],
          ];
          return pairs.filter(([a, b]) => explainRules(a, b) === 'R9').length;
        },
      },
      {
        id: 'sp-r12',
        claim: 'Abbreviation ता: expands to तारीख़',
        source: n3389('section 5.10, p. 32; also Handbook Plate VIII line 26'),
        expected: 'तारीख़',
        run: () =>
          readWord('ता:', getLexicon()).readings.find((r) => r.kind === 'dictionary')?.text ?? 'none',
      },
      {
        id: 'sp-r13',
        claim: 'Observed rule: missing nasal dot (मे → में)',
        source: handbook('Plate XIII line 3 (PDF 40, 41)'),
        expected: 'R13',
        run: () => explainRules('मे', 'में'),
      },
      {
        id: 'sp-r15',
        claim: 'Observed rule: o for au (मोजे → मौज़े)',
        source: handbook('Plate XIII line 2 (PDF 40, 41)'),
        expected: 'R15',
        run: () => explainRules('मोजे', 'मौज़े'),
      },
      {
        id: 'sp-r17',
        claim: 'री written for vocalic ऋ (रीतु → ऋतु)',
        source: n3389('section 5.2, p. 23'),
        expected: 'R17',
        run: () => explainRules('रीतु', 'ऋतु'),
      },
      {
        id: 'sp-r18',
        claim: 'Observed rule: long i and omitted medial य (कीआ → किया)',
        source: handbook('Plate XIII line 7 (PDF 40, 41)'),
        expected: 'R1+R18',
        run: () => explainRules('कीआ', 'किया'),
      },
      {
        id: 'sp-r19',
        claim: 'Observed rule: र written for ड़ (पकर → पकड़)',
        source: handbook('Plate V line 7 (PDF 26, 29)'),
        expected: 'R19',
        run: () => explainRules('पकर', 'पकड़'),
      },
      {
        id: 'sp-none',
        claim: 'Unrelated words (घर → खेत) are never joined by any rule',
        source: handbook('p. 4 (PDF 18), control check'),
        expected: 'no rule',
        run: () => explainRules('घर', 'खेत'),
      },
      {
        id: 'sp-name',
        claim: 'In name mode, रंजीत returns one reading and is never ranked',
        source: handbook('Plate XIII line 3 (PDF 40, 41)'),
        expected: '1 reading, ranked=false',
        run: () => {
          const r = readWord('रंजीत', getLexicon(), { mode: 'name' });
          return `${r.readings.length} reading, ranked=${String(r.ranked)}`;
        },
      },
    ],
  },
  {
    id: 'script-dates-pages',
    title: 'Script mapping, dates and pages',
    about:
      'Checks Unicode Kaithi-Devanagari mapping, historical dates, and plate counts against UnicodeData.txt and Grierson (1881).',
    checks: [
      {
        id: 'scr-names',
        claim: '63 Kaithi characters map to the Devanagari character of the same Unicode name',
        source: unicodeData('KAITHI and DEVANAGARI character names'),
        expected: 63,
        run: () =>
          SAME_NAME.filter(([k, d]) => {
            const ks = String.fromCodePoint(k);
            const ds = String.fromCodePoint(d).normalize('NFC');
            return kaithiToDevanagari(ks).text === ds && devanagariToKaithi(ds).text === ks;
          }).length,
      },
      {
        id: 'scr-none',
        claim:
          'Five Kaithi signs without a Devanagari namesake are handled explicitly and reported in changed',
        source: unicodeData('U+110BC, 110BD, 110BE, 110BF, 110CD'),
        expected: 5,
        run: () => {
          const signs = ['\u{110bc}', '\u{110bd}', '\u{110be}', '\u{110bf}', '\u{110cd}'];
          return signs.filter((s) => kaithiToDevanagari(s).changed.length === 1).length;
        },
      },
      {
        id: 'scr-va',
        claim: 'Kaithi VA decomposes to BA plus NUKTA and maps to Devanagari व',
        source: unicodeData('decomposition of U+110AB; Handbook p. 3'),
        expected: 'U+110A5 U+110BA',
        run: () => {
          const decomp = ucdByCode.get('110AB')?.[5] ?? '';
          const mapped = kaithiToDevanagari('\u{110a5}\u{110ba}').text;
          return mapped === 'व'
            ? decomp
                .split(' ')
                .map((c) => `U+${c}`)
                .join(' ')
            : `mapped=${mapped}`;
        },
      },
      {
        id: 'scr-rra',
        claim: 'Kaithi DDDHA (ड़) decomposes to DDA plus NUKTA in both scripts',
        source: unicodeData('decomposition of U+1109A'),
        expected: 'U+11099 U+110BA',
        run: () => {
          const decomp = ucdByCode.get('1109A')?.[5] ?? '';
          const mapped = kaithiToDevanagari('\u{11099}\u{110ba}').text;
          return mapped === 'ड़'.normalize('NFC')
            ? decomp
                .split(' ')
                .map((c) => `U+${c}`)
                .join(' ')
            : `mapped=${mapped}`;
        },
      },
      {
        id: 'scr-ri',
        claim: 'Devanagari ऋ is converted to Kaithi री and reported as changed',
        source: n3389('section 5.2, p. 23'),
        expected: '𑂩𑂲𑂞𑂳 (ऋ → री)',
        run: () => {
          const out = devanagariToKaithi('ऋतु');
          return `${out.text} (${out.changed.join(', ')})`;
        },
      },
      {
        id: 'date-tuesday',
        claim: 'The petition of 22 June 1880 says Tuesday (roj mangal), and it was Tuesday (2)',
        source: handbook('Plate V line 11 (PDF 26, 29)'),
        expected: 2,
        run: () => weekday(1880, 6, 22) ?? -1,
      },
      {
        id: 'date-xiii',
        claim: 'Plate XIII lines 8–9 read 1 November 1880 (and that date was a valid Monday)',
        source: handbook('Plate XIII translation (PDF 41)'),
        expected: '1880-11-01',
        run: () => {
          const l8 = xiiiLens.lines[7]?.written ?? '';
          const l9 = xiiiLens.lines[8]?.written ?? '';
          const hasDate =
            l8.includes('ता:') && l8.includes('१') && l8.includes('नवम्र') && l9.includes('१८८०');
          return hasDate && weekday(1880, 11, 1) === 1 ? '1880-11-01' : 'mismatch';
        },
      },
      {
        id: 'page-xiii',
        claim: 'Plate XIII has nine lines',
        source: handbook('Plate XIII (PDF 41)'),
        expected: 9,
        run: () => xiiiLens.lines.length,
      },
      {
        id: 'page-five',
        claim: 'One petition is written in five scribes’ hands across Plates V, VI and VII',
        source: handbook('Plates V, VI and VII (PDF 26 to 29)'),
        expected: 5,
        run: () => Object.keys(fiveHands.hands).length,
      },
      {
        id: 'page-all-25',
        claim: 'All 25 transcribed hands from Grierson (1881) are present in the dev/test splits',
        source: handbook('Plates V to XXX (PDF 26 to 65)'),
        expected: 25,
        run: () => splits.dev.length + splits.test.length,
      },
    ],
  },
];
