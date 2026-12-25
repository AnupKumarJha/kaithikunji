import { handbook, n3367 } from './sources.ts';
import type { Citation, Problem, Text } from './types.ts';

export type Quantity = 'land' | 'money' | 'weight';

export interface Land {
  bigha: number;
  kattha: number;
  dhur: number;
}

export interface Money {
  rupee: number;
  anna: number;
  pie: number;
}

export interface Weight {
  maund: number;
  ser: number;
  chhatank: number;
}

export type NumberSystem = 'plate-iv' | 'quantity-mark' | 'no-bowl';

export interface NumberPart<V> {
  marks: string;
  amount: number;
  unit: keyof V & string;
  says: Text;
}

export interface NumberReading<V> {
  value: V;
  system: NumberSystem;
  attested: boolean;
  regional?: true;
  /** Our own reading of strokes that may run together. No printed example shows it. */
  inferred?: true;
  parts: NumberPart<V>[];
  note?: Text;
  source: Citation;
}

export interface NumberResult<V> {
  marks: string;
  readings: NumberReading<V>[];
  problem?: Problem;
}

const UNKNOWN_MARKS: Problem = {
  code: 'unknown-marks',
  message: {
    hi: 'किताब की सारणी में ऐसे निशान नहीं हैं। एक-एक निशान फिर से देखिए।',
    en: 'These marks are not in the handbook table. Check each mark again.',
  },
};

const JOINED_STROKES: Text = {
  hi: 'यह हमारा अनुमान है, किताब का उदाहरण नहीं: बीच में गोला न हो तो कट्ठा और धुर की लकीरें जुड़ी हो सकती हैं।',
  en: 'Our inference, not a printed example: with no circle between them, kattha and dhur strokes may run together.',
};

const DEV_DIGITS = '०१२३४५६७८९';
const HI_COUNT = ['', 'एक', 'दो', 'तीन'];

/** Converts ASCII mark shorthand (`|`, `-`, `S`, `Z`, `)`, `o`, digits) to Unicode North Indic number forms. */
export function marksToUnicode(marks: string): string {
  let out = '';
  for (let i = 0; i < marks.length; ) {
    const c = marks[i] as string;
    if (c === '|') {
      let n = 0;
      while (marks[i + n] === '|' && n < 3) n++;
      out += String.fromCodePoint(0xa82f + n);
      i += n;
    } else if (c === '-') {
      let n = 0;
      while (marks[i + n] === '-' && n < 3) n++;
      out += String.fromCodePoint(0xa832 + n);
      i += n;
    } else if (c === 'o') {
      out += '\ua836';
      i++;
    } else if (c === ')') {
      out += '\ua838';
      i++;
    } else if (c === 'S' || c === 'Z') {
      out += '\ua839';
      i++;
    } else if (c >= '0' && c <= '9') {
      out += DEV_DIGITS[Number(c)] ?? c;
      i++;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

const FROM_UNICODE: Record<string, string> = {
  '\ua830': '|',
  '\ua831': '||',
  '\ua832': '|||',
  '\ua833': '-',
  '\ua834': '--',
  '\ua835': '---',
  '\ua836': 'o',
  '\ua838': ')',
  '\ua839': 'S',
  '।': '|',
  '॥': '||',
  '–': '-',
  '—': '-',
  '−': '-',
};

/** Converts Unicode North Indic number forms, Devanagari digits, dandas, and dashes back into ASCII shorthand. */
export function marksFromUnicode(text: string): string {
  let out = '';
  for (const c of text.normalize('NFC')) {
    const devIdx = DEV_DIGITS.indexOf(c);
    if (devIdx >= 0) out += String(devIdx);
    else out += FROM_UNICODE[c] ?? c;
  }
  return out;
}

/** Normalises raw marks: maps Unicode forms, strips spaces, and disambiguates 0 vs circle by neighbour. */
export function asciiDigits(text: string): string {
  return text.replace(/[०-९]/g, (digit) => String(DEV_DIGITS.indexOf(digit)));
}

function normaliseMarks(raw: string): string {
  // Keep the total in the smallest unit exactly representable, even for a maund.
  if (raw.length > 128) return '?';
  const ascii = marksFromUnicode(raw).replace(/\s+/g, '');
  let out = '';
  for (const c of ascii) {
    const prev = out.at(-1);
    if (c === '0' && prev === '|') out += 'o';
    else if (c === 'o' && prev && prev >= '0' && prev <= '9') out += '0';
    else out += c;
  }
  return /[0-9]{14}/.test(out) ? '?' : out;
}

function rx(s: string, re: RegExp): (string | undefined)[] | null {
  const m = re.exec(s);
  return m ? m.slice(1) : null;
}

function addUnique<V>(out: NumberReading<V>[], item: NumberReading<V>): void {
  const key = JSON.stringify([item.value, item.system]);
  if (!out.some((x) => JSON.stringify([x.value, x.system]) === key)) out.push(item);
}

const strokesWordHi = (n: number) => (n === 1 ? 'एक लकीर' : `${HI_COUNT[n] ?? n} लकीरें`);
const strokesWordEn = (n: number) => (n === 1 ? '1 stroke' : `${n} strokes`);
const dashesWordHi = (n: number) => (n === 1 ? 'एक आड़ी लकीर' : `${HI_COUNT[n] ?? n} आड़ी लकीरें`);
const dashesWordEn = (n: number) => (n === 1 ? '1 dash' : `${n} dashes`);

function explainQuarterRest(
  strokes: number,
  rest: number,
  step: number,
  restKind: 'digit' | 'dash',
  unitHi: string,
  unitEn: string,
): Text {
  const total = strokes * step + rest;
  if (strokes > 0 && rest > 0) {
    const hiStrokes =
      strokes === 1
        ? `एक लकीर, ${step} ${unitHi}`
        : `${strokesWordHi(strokes)}, हर लकीर ${step} ${unitHi}: ${strokes * step}`;
    const hiRest = restKind === 'dash' ? `${dashesWordHi(rest)} (${rest})` : `${rest}`;
    const enRest = restKind === 'dash' ? dashesWordEn(rest) : String(rest);
    return {
      hi: `${hiStrokes}; और ${hiRest}: कुल ${total} ${unitHi}`,
      en: `${strokesWordEn(strokes)} of ${step} ${unitEn}, and ${enRest} = ${total} ${unitEn}`,
    };
  }
  if (strokes > 0) {
    return {
      hi:
        strokes === 1
          ? `एक लकीर, ${step} ${unitHi}`
          : `${strokesWordHi(strokes)}, हर लकीर ${step} ${unitHi}: कुल ${total} ${unitHi}`,
      en: `${strokesWordEn(strokes)} of ${step} ${unitEn} = ${total} ${unitEn}`,
    };
  }
  return {
    hi: restKind === 'dash' ? `${dashesWordHi(rest)}: ${total} ${unitHi}` : `${total} ${unitHi}`,
    en: restKind === 'dash' ? `${dashesWordEn(rest)} = ${total} ${unitEn}` : `${total} ${unitEn}`,
  };
}

function landParts(
  b: string | undefined,
  kMarks: string,
  kStrokes: number,
  kRest: number,
  dMarks: string,
  dStrokes: number,
  dRest: number,
): NumberPart<Land>[] {
  const parts: NumberPart<Land>[] = [];
  if (b && Number(b) > 0) {
    const n = Number(b);
    parts.push({ marks: b, amount: n, unit: 'bigha', says: { hi: `${n} बीघा`, en: `${n} bigha` } });
  }
  const k = kStrokes * 5 + kRest;
  if (k > 0) {
    parts.push({
      marks: kMarks,
      amount: k,
      unit: 'kattha',
      says: explainQuarterRest(kStrokes, kRest, 5, 'digit', 'कट्ठा', 'kattha'),
    });
  }
  const d = dStrokes * 5 + dRest;
  if (d > 0) {
    parts.push({
      marks: dMarks,
      amount: d,
      unit: 'dhur',
      says: explainQuarterRest(dStrokes, dRest, 5, 'digit', 'धुर', 'dhur'),
    });
  }
  return parts;
}

/**
 * Decodes old Kaithi land-area marks (bigha, kattha, dhur).
 * Returns every valid reading across Plate IV (Grierson 1881) and the quantity-mark system (Pandey N3367).
 * Never picks one when marks are ambiguous (e.g. `S 1`). A run of strokes with no circle, such as `||`, is also split
 * into kattha and dhur in each way the notation allows; those readings carry `inferred`.
 */
export function readLand(raw: string): NumberResult<Land> {
  const s = normaliseMarks(raw);
  if (!s) return { marks: '', readings: [] };
  const out: NumberReading<Land>[] = [];
  const P: NumberSystem = 'plate-iv';
  const Q: NumberSystem = 'quantity-mark';
  const plateSource = handbook('Plate IV (PDF 25)');
  const n7Land = n3367('p. 9');
  const n7NoCircle = n3367('section 5.2, p. 6');
  const V = (bigha: number, kattha: number, dhur: number): Land => ({ bigha, kattha, dhur });

  let m: (string | undefined)[] | null;

  m = rx(s, /^(\d+)$/);
  if (m) {
    const b = Number(m[0]);
    addUnique(out, {
      system: P,
      attested: false,
      value: V(b, 0, 0),
      parts: [
        { marks: m[0] as string, amount: b, unit: 'bigha', says: { hi: `${b} बीघा`, en: `${b} bigha` } },
      ],
      source: plateSource,
    });
  }

  m = rx(s, /^S([1-4])$/);
  if (m) {
    const k = Number(m[0]);
    addUnique(out, {
      system: P,
      attested: true,
      value: V(0, k, 0),
      parts: landParts(undefined, s, 0, k, '', 0, 0),
      source: plateSource,
    });
  }

  m = rx(s, /^SS([1-4])$/);
  if (m) {
    const d = Number(m[0]);
    addUnique(out, {
      system: P,
      attested: true,
      value: V(0, 0, d),
      parts: landParts(undefined, '', 0, 0, s, 0, d),
      source: plateSource,
    });
  }

  m = rx(s, /^SS(\|{1,3})(o|[1-4]|$)$/);
  if (m) {
    const ds = (m[0] ?? '').length;
    const dr = m[1] && m[1] !== 'o' ? Number(m[1]) : 0;
    const attested = ['SS|o', 'SS|1', 'SS|2', 'SS||o', 'SS||1', 'SS|||o'].includes(s);
    addUnique(out, {
      system: P,
      attested,
      value: V(0, 0, ds * 5 + dr),
      parts: landParts(undefined, '', 0, 0, s, ds, dr),
      source: m[1] ? plateSource : n7NoCircle,
    });
  }

  // [bigha] kattha [dhur] in Plate IV notation
  m = rx(s, /^(\d*)(?:(\|{1,3})(o|[1-4]|$)|S([1-4])|(S))(?:(\|{1,3})(o|[1-4]|$)|S([1-4]))?$/);
  if (m) {
    const [b, ks, kr, k0, kz, ds, dr, d0] = m;
    const hasD = Boolean(ds || d0);
    const kStrokes = ks ? ks.length : 0;
    const kRest = ks ? (kr && kr !== 'o' ? Number(kr) : 0) : Number(k0 || 0);
    const dStrokes = ds ? ds.length : 0;
    const dRest = ds ? (dr && dr !== 'o' ? Number(dr) : 0) : Number(d0 || 0);
    if (!(kz && !hasD) && !(kz && !b)) {
      const bare = Boolean((ks && !kr) || (ds && !dr));
      const attested = ['|o', '|1', '||o', '|||o', '10|||1|1'].includes(s);
      const kMarks = ks ? `${ks}${kr ?? ''}` : k0 ? `S${k0}` : (kz ?? '');
      const dMarks = ds ? `${ds}${dr ?? ''}` : d0 ? `S${d0}` : '';
      addUnique(out, {
        system: P,
        attested,
        value: V(Number(b || 0), kStrokes * 5 + kRest, dStrokes * 5 + dRest),
        parts: landParts(b, kMarks, kStrokes, kRest, dMarks, dStrokes, dRest),
        source: bare ? n7NoCircle : plateSource,
      });
    }
  }

  // With no circle to close the kattha, the last strokes of a run may already be the dhur.
  m = rx(s, /^(\d*)(\|{2,3})([1-4]?)$/);
  if (m) {
    const [b, run, rest] = m;
    const strokes = (run as string).length;
    for (let k = strokes - 1; k >= 1; k--) {
      const d = strokes - k;
      const kMarks = '|'.repeat(k);
      const dMarks = `${'|'.repeat(d)}${rest ?? ''}`;
      addUnique(out, {
        system: P,
        attested: false,
        inferred: true,
        value: V(Number(b || 0), k * 5, d * 5 + Number(rest || 0)),
        parts: landParts(b, kMarks, k, 0, dMarks, d, Number(rest || 0)),
        note: JOINED_STROKES,
        source: n7NoCircle,
      });
    }
  }

  // Quantity-mark notation (Pandey N3367 p. 9): [bigha] kattha S dhur
  m = rx(s, /^(\d*?)(\|{0,3})([1-4]?)S(\|{0,3})([1-4]?)o?$/);
  if (m) {
    const [b, ks, kr, ds, dr] = m;
    const kStrokes = (ks ?? '').length;
    const kRest = Number(kr || 0);
    const dStrokes = (ds ?? '').length;
    const dRest = Number(dr || 0);
    const k = kStrokes * 5 + kRest;
    const d = dStrokes * 5 + dRest;
    if (k || d) {
      addUnique(out, {
        system: Q,
        attested: !b && (!k || !d),
        value: V(Number(b || 0), k, d),
        parts: landParts(
          b,
          `${ks ?? ''}${kr ?? ''}`,
          kStrokes,
          kRest,
          `S${ds ?? ''}${dr ?? ''}`,
          dStrokes,
          dRest,
        ),
        source: n7Land,
      });
    }
    if (!ks && kr && d) {
      const bStr = `${b ?? ''}${kr}`;
      addUnique(out, {
        system: Q,
        attested: false,
        value: V(Number(bStr), 0, d),
        parts: landParts(bStr, '', 0, 0, `S${ds ?? ''}${dr ?? ''}`, dStrokes, dRest),
        source: n7Land,
      });
    }
  }

  m = rx(s, /^(\d+)S(\|{0,3})([1-4]?)o?$/);
  if (m) {
    const dStrokes = (m[1] ?? '').length;
    const dRest = Number(m[2] || 0);
    const d = dStrokes * 5 + dRest;
    if (d) {
      addUnique(out, {
        system: Q,
        attested: false,
        value: V(Number(m[0]), 0, d),
        parts: landParts(m[0], '', 0, 0, `S${m[1] ?? ''}${m[2] ?? ''}`, dStrokes, dRest),
        source: n7Land,
      });
    }
  }

  if (out.length === 0) return { marks: s, readings: [], problem: UNKNOWN_MARKS };
  return { marks: s, readings: out };
}

/** Formats a land value back into Plate IV or quantity-mark shorthand. */
export function writeLand(value: Land, system: 'plate-iv' | 'quantity-mark' = 'plate-iv'): string {
  const { bigha: b, kattha: k, dhur: d } = value;
  const group = (v: number) => {
    const n = Math.floor(v / 5);
    const r = v % 5;
    return n ? '|'.repeat(n) + (r || 'o') : r ? `S${r}` : '';
  };
  if (system === 'quantity-mark') {
    const half = (v: number) => '|'.repeat(Math.floor(v / 5)) + (v % 5 || '');
    return (b ? String(b) : '') + (k || d ? `${half(k)}S${half(d)}` : b ? '' : '0');
  }
  if (!b && !k) return d ? `SS${d < 5 ? d : group(d)}` : '0';
  if (d && !k) return `${b}S${group(d)}`;
  return (b ? String(b) : '') + (k ? group(k) : '') + (d ? group(d) : '');
}

/** Decodes old Kaithi money marks (rupee, anna, pie). */
export function readMoney(raw: string): NumberResult<Money> {
  const s = normaliseMarks(raw);
  if (!s) return { marks: '', readings: [] };
  const out: NumberReading<Money>[] = [];
  const plateSource = handbook('Plate IV (PDF 25)');
  const bondSource = handbook('Plate X (PDF 34, 35)');

  const makeParts = (
    rStr: string | undefined,
    aStrokes: string | undefined,
    aDashes: string | undefined,
    pStrokes: string | undefined,
    pRest: string | undefined,
  ): NumberPart<Money>[] => {
    const parts: NumberPart<Money>[] = [];
    const r = Number(rStr || 0);
    if (r > 0) {
      parts.push({
        marks: rStr as string,
        amount: r,
        unit: 'rupee',
        says: { hi: `${r} रुपये`, en: `${r} ${r === 1 ? 'rupee' : 'rupees'}` },
      });
    }
    const as = (aStrokes ?? '').length;
    const ad = (aDashes ?? '').length;
    if (as * 4 + ad > 0) {
      parts.push({
        marks: `${aStrokes ?? ''}${aDashes ?? ''}`,
        amount: as * 4 + ad,
        unit: 'anna',
        says: explainQuarterRest(as, ad, 4, 'dash', 'आना', 'anna'),
      });
    }
    const ps = (pStrokes ?? '').length;
    const isDash = /^-/.test(pRest ?? '');
    const pr = isDash ? (pRest ?? '').length : Number(pRest || 0);
    if (ps * 3 + pr > 0) {
      parts.push({
        marks: `${pStrokes ?? ''}${pRest ?? ''}`,
        amount: ps * 3 + pr,
        unit: 'pie',
        says: explainQuarterRest(ps, pr, 3, isDash ? 'dash' : 'digit', 'पाई', 'pie'),
      });
    }
    return parts;
  };

  let m = rx(s, /^(\d+)?(\|{0,3})(-{0,3})\)(\|{0,3})(-{0,2}|[12])$/);
  if (m) {
    const [rStr, aSt, aDa, pSt, pRe] = m;
    const anna = (aSt ?? '').length * 4 + (aDa ?? '').length;
    const pie = (pSt ?? '').length * 3 + (/^-/.test(pRe ?? '') ? (pRe ?? '').length : Number(pRe || 0));
    const rupee = Number(rStr || 0);
    if (rupee || anna || pie) {
      addUnique(out, {
        system: 'plate-iv',
        attested: [
          ')|',
          ')||',
          ')|||',
          '-)',
          '--)',
          '---)',
          '|)',
          '|-)',
          '|--)',
          '|---)',
          '||)',
          '||-)',
          '|||)',
          '1)',
          '7||--)|1',
        ].includes(s),
        ...(s === ')||'
          ? {
              note: {
                hi: 'छह पाई के चित्र में कटोरे का मुड़ा सिरा एक आना भी लग सकता है। तब निशान -)|| होंगे।',
                en: 'In the six-pie scan the curl could be an anna dash. That would be -)|| (1 anna 6 pie).',
              },
            }
          : {}),
        value: { rupee, anna, pie },
        parts: makeParts(rStr, aSt, aDa, pSt, pRe),
        source: plateSource,
      });
    }
  } else {
    m = rx(s, /^(\d+)(\|{0,3})(-{0,3})o?$/);
    if (m) {
      const [rStr, aSt, aDa] = m;
      const rupee = Number(rStr || 0);
      const anna = (aSt ?? '').length * 4 + (aDa ?? '').length;
      if (rupee || anna) {
        addUnique(out, {
          system: 'no-bowl',
          attested: s === '17||o',
          value: { rupee, anna, pie: 0 },
          parts: makeParts(rStr, aSt, aDa, '', ''),
          source: bondSource,
        });
      }
    }
  }

  if (out.length === 0) return { marks: s, readings: [], problem: UNKNOWN_MARKS };
  return { marks: s, readings: out };
}

/** Formats a money value into Plate IV shorthand with the closing bowl `)`. */
export function writeMoney({ rupee: r, anna: a, pie: p }: Money): string {
  const annas = '|'.repeat(a >> 2) + '-'.repeat(a & 3);
  const pies = '|'.repeat(Math.floor(p / 3)) + (p % 3 || '');
  return `${r || ''}${annas})${pies}`;
}

function weightParts(
  mStr: string | undefined,
  sMarks: string,
  sStrokes: number,
  sRest: number,
  cMarks: string,
  cStrokes: number,
  cDashes: number,
): NumberPart<Weight>[] {
  const parts: NumberPart<Weight>[] = [];
  const maund = Number(mStr || 0);
  if (maund > 0) {
    parts.push({
      marks: mStr as string,
      amount: maund,
      unit: 'maund',
      says: { hi: `${maund} मन`, en: `${maund} maund` },
    });
  }
  const ser = sStrokes * 10 + sRest;
  if (ser > 0) {
    parts.push({
      marks: sMarks,
      amount: ser,
      unit: 'ser',
      says: explainQuarterRest(sStrokes, sRest, 10, 'digit', 'सेर', 'ser'),
    });
  }
  const chhatank = cStrokes * 4 + cDashes;
  if (chhatank > 0) {
    parts.push({
      marks: cMarks,
      amount: chhatank,
      unit: 'chhatank',
      says: explainQuarterRest(cStrokes, cDashes, 4, 'dash', 'छटाँक', 'chhatank'),
    });
  }
  return parts;
}

/** Decodes old Kaithi weight marks (maund, ser, chhatank) across Plate IV and N3367. */
export function readWeight(raw: string): NumberResult<Weight> {
  const arc = /Z/.test(raw);
  const s = normaliseMarks(raw).replaceAll('Z', 'S');
  if (!s) return { marks: '', readings: [] };
  const out: NumberReading<Weight>[] = [];
  const P: NumberSystem = 'plate-iv';
  const Q: NumberSystem = 'quantity-mark';
  const plateSource = handbook('Plate IV (PDF 25)');
  const n7Weight = n3367('pp. 8 to 9');
  const n7Run = n3367('section 5.2, pp. 5 to 6');
  const V = (maund: number, ser: number, chhatank: number): Weight => ({ maund, ser, chhatank });

  let m: (string | undefined)[] | null;

  m = rx(s, /^(\d+)$/);
  if (m) {
    const maund = Number(m[0]);
    addUnique(out, {
      system: P,
      attested: false,
      value: V(maund, 0, 0),
      parts: weightParts(m[0], '', 0, 0, '', 0, 0),
      source: plateSource,
    });
  }

  m = rx(s, /^(\d+)S$/);
  if (m) {
    const maund = Number(m[0]);
    addUnique(out, {
      system: Q,
      attested: true,
      value: V(maund, 0, 0),
      parts: weightParts(m[0], '', 0, 0, '', 0, 0),
      source: n7Weight,
    });
  }

  m = rx(s, /^S(\d)$/);
  if (m) {
    const ser = Number(m[0]);
    if (ser > 0) {
      addUnique(out, {
        system: P,
        attested: arc,
        value: V(0, ser, 0),
        parts: weightParts(undefined, s, 0, ser, '', 0, 0),
        source: plateSource,
      });
    }
  }

  m = rx(s, /^S(\|{0,3})(-{0,3})(o?)$/);
  if (!arc && m && (m[0] || m[1])) {
    const cs = (m[0] ?? '').length;
    const cd = (m[1] ?? '').length;
    addUnique(out, {
      system: P,
      attested: ['S-', 'S--', 'S---', 'S|o', 'S|--', 'S|---', 'S||o', 'S||-', 'S|||o'].includes(s),
      value: V(0, 0, cs * 4 + cd),
      parts: weightParts(undefined, '', 0, 0, s, cs, cd),
      source: plateSource,
    });
  }

  m = rx(s, /^(\d*)(\|{1,3})(o|\d)?(?:(\|{0,3})(-{0,3})o?)$/);
  if (m) {
    const [mStr, sSt, sRe, cSt, cDa] = m;
    const cs = (cSt ?? '').length;
    const cd = (cDa ?? '').length;
    const chhatank = cs * 4 + cd;
    const ss = (sSt ?? '').length;
    const sr = sRe && sRe !== 'o' ? Number(sRe) : 0;
    const ser = ss * 10 + sr;
    if ((sRe || !chhatank) && !s.endsWith('oo')) {
      addUnique(out, {
        system: P,
        attested: ['|o', '|1', '||', '|||'].includes(s),
        value: V(Number(mStr || 0), ser, chhatank),
        parts: weightParts(mStr, `${sSt ?? ''}${sRe ?? ''}`, ss, sr, `${cSt ?? ''}${cDa ?? ''}`, cs, cd),
        source: plateSource,
      });
    }
  }

  // The one printed example on Plate IV that draws S where a stroke is expected: 1 Md. 10 Srs. 10 Chhtks.
  m = rx(s, /^(\d+)So(\|{0,3})(-{0,3})$/);
  if (m && s === '1So||--') {
    const [mStr, cSt, cDa] = m;
    const cs = (cSt ?? '').length;
    const cd = (cDa ?? '').length;
    const chhatank = cs * 4 + cd;
    addUnique(out, {
      system: P,
      attested: true,
      value: V(Number(mStr), 10, chhatank),
      parts: weightParts(mStr, 'So', 1, 0, `${cSt ?? ''}${cDa ?? ''}`, cs, cd),
      note: {
        hi: '1881 के लेबल के अनुसार S को एक लकीर (10 सेर) पढ़ा गया।',
        en: 'S read as a stroke (10 ser), as the 1881 label requires.',
      },
      source: plateSource,
    });
    addUnique(out, {
      system: P,
      attested: false,
      value: V(Number(mStr), 0, chhatank),
      parts: weightParts(mStr, '', 0, 0, `${cSt ?? ''}${cDa ?? ''}`, cs, cd),
      note: {
        hi: 'जैसा बना है वैसा पढ़ा जाए तो सेर की लकीर नहीं है।',
        en: 'Read strictly as drawn: there is no ser stroke.',
      },
      source: plateSource,
    });
  }

  // N3367 §5.2 pp. 5-6: circle closes sers, so S | o | | - - - is unambiguous.
  m = rx(s, /^S(\|{1,3})o(\|{0,3})(-{0,3})$/);
  if (m) {
    const ss = (m[0] ?? '').length;
    const cs = (m[1] ?? '').length;
    const cd = (m[2] ?? '').length;
    const chhatank = cs * 4 + cd;
    if (chhatank) {
      addUnique(out, {
        system: Q,
        attested: ss + cs === 3 && cd === 3,
        value: V(0, ss * 10, chhatank),
        parts: weightParts(undefined, `S${m[0]}o`, ss, 0, `${m[1] ?? ''}${m[2] ?? ''}`, cs, cd),
        source: n7Run,
      });
    }
  }

  // Without the circle, some districts run sers and chhatanks together: return extra splits last, marked regional.
  m = rx(s, /^S(\|{1,3})(-{0,3})$/);
  if (m) {
    const totalStrokes = (m[0] ?? '').length;
    const dashes = (m[1] ?? '').length;
    for (let i = 1; i <= totalStrokes; i++) {
      const remStrokes = totalStrokes - i;
      const chhatank = remStrokes * 4 + dashes;
      if (chhatank) {
        addUnique(out, {
          system: Q,
          regional: true,
          attested: totalStrokes === 3 && dashes === 3,
          value: V(0, i * 10, chhatank),
          parts: weightParts(
            undefined,
            `S${'|'.repeat(i)}`,
            i,
            0,
            `${'|'.repeat(remStrokes)}${m[1] ?? ''}`,
            remStrokes,
            dashes,
          ),
          source: n7Run,
        });
      }
    }
  }

  m = rx(s, /^(\d*?)(\|{0,3})S(\d)$/);
  if (m && (m[1] || m[0])) {
    const ss = (m[1] ?? '').length;
    const sr = Number(m[2]);
    addUnique(out, {
      system: Q,
      attested: !m[0],
      value: V(Number(m[0] || 0), ss * 10 + sr, 0),
      parts: weightParts(m[0], `${m[1] ?? ''}S${m[2]}`, ss, sr, '', 0, 0),
      source: n7Weight,
    });
  }

  m = rx(s, /^(\|{1,3})S$/);
  if (m) {
    const ss = (m[0] ?? '').length;
    addUnique(out, {
      system: Q,
      attested: true,
      value: V(0, ss * 10, 0),
      parts: weightParts(undefined, s, ss, 0, '', 0, 0),
      source: n7Weight,
    });
  }

  m = rx(s, /^S(\|{1,3})(\d?|o)$/);
  if (m) {
    const ss = (m[0] ?? '').length;
    const sr = m[1] === 'o' ? 0 : Number(m[1] || 0);
    addUnique(out, {
      system: Q,
      attested: !s.endsWith('o') && (sr === 0 || sr === 5),
      value: V(0, ss * 10 + sr, 0),
      parts: weightParts(undefined, s, ss, sr, '', 0, 0),
      source: n7Weight,
    });
  }

  if (out.length === 0) return { marks: s, readings: [], problem: UNKNOWN_MARKS };
  return { marks: s, readings: out };
}
