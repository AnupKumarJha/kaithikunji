import { DOT, fold, isConsonant, joinVowels, VIRAMA } from './fold.ts';
import { handbook, n3389 } from './sources.ts';
import type { Citation, Text } from './types.ts';

// biome-ignore format: one line reads better
export type RuleId = 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6' | 'R7' | 'R8' | 'R9' | 'R10'
  | 'R11' | 'R12' | 'R13' | 'R14' | 'R15' | 'R16' | 'R17' | 'R18' | 'R19';

export interface Rule {
  id: RuleId;
  /** What the scribe wrote. */
  written: string;
  /** What it may stand for in modern spelling. */
  mayStandFor: string;
  reason: Text;
  /** `published`: a printed source states it. `observed`: our own comparison of the 1880 plates with modern Hindi. */
  basis: 'published' | 'observed';
  sources: Citation[];
  example: { written: string; word: string };
}

const rule = (
  id: RuleId,
  written: string,
  mayStandFor: string,
  hi: string,
  en: string,
  sources: Citation[],
  example: [written: string, word: string],
  basis: Rule['basis'] = 'published',
): Rule => ({
  id,
  written,
  mayStandFor,
  reason: { hi, en },
  basis,
  sources,
  example: { written: example[0], word: example[1] },
});

export const RULES: readonly Rule[] = [
  rule(
    'R1',
    'ी ई',
    'ि इ',
    'कैथी में छोटी इ भी बड़ी ई की तरह लिखी जाती थी',
    'Short i was usually written as long i',
    [handbook('p. 4 (PDF 18)'), n3389('section 5.2, p. 23')],
    ['दीन', 'दिन'],
  ),
  rule(
    'R2',
    'ू ऊ',
    'ु उ',
    'छोटा उ और बड़ा ऊ एक जैसे लिखे जाते थे',
    'Short and long u were written alike',
    [n3389('section 5.2, p. 23')],
    ['जुन', 'जून'],
  ),
  rule(
    'R3',
    'श',
    'स ष',
    'श, ष और स तीनों की जगह एक ही अक्षर चलता था',
    'One letter stood for all three s sounds',
    [handbook('p. 4 (PDF 18)'), n3389('section 5.3, p. 23')],
    ['घाश', 'घास'],
  ),
  rule(
    'R4',
    'ष',
    'ख',
    'ख की जगह ष, या ष की जगह ख',
    'ष and ख were exchanged',
    [handbook('p. 3 (PDF 17)'), n3389('section 5.3, p. 24')],
    ['देषना', 'देखना'],
  ),
  rule(
    'R5',
    'ब',
    'व',
    'ब और व में फ़र्क नहीं किया जाता था',
    'b and v were not told apart',
    [handbook('p. 3 (PDF 17)'), n3389('section 5.3, p. 24')],
    ['बर्ग', 'वर्ग'],
  ),
  rule(
    'R6',
    'ज',
    'य',
    'य की जगह ज',
    'j written for y',
    [handbook('p. 3 (PDF 17)'), n3389('section 5.3, p. 25')],
    ['जोग', 'योग'],
  ),
  rule(
    'R7',
    'त',
    'त्त',
    'दोहरा अक्षर एक ही बार लिखा जाता था',
    'A doubled letter was written once',
    [n3389('section 5.6, p. 27')],
    ['पता', 'पत्ता'],
  ),
  rule(
    'R8',
    'र म',
    'र्म',
    'जुड़े हुए अक्षर अलग-अलग लिखे गए',
    'Joined letters were written separately',
    [handbook('p. 2 (PDF 16)'), n3389('section 5.6, p. 27')],
    ['करम', 'कर्म'],
  ),
  rule(
    'R9',
    'ं न म',
    'ङ् ञ् ण् न् म् ं',
    'न, म या बिंदी, एक ही आवाज़',
    'n, m or a dot for the same sound',
    // The two sources disagree: N3389 says the dot marks only a nasal vowel. Plate XIII line 1 supports Grierson.
    [handbook('p. 2 (PDF 16)'), n3389('section 5.4, p. 25, which disagrees')],
    ['दंड', 'दण्ड'],
  ),
  rule(
    'R10',
    'जगह नहीं',
    'नया शब्द',
    'शब्दों के बीच जगह नहीं छोड़ी जाती थी',
    'No space was left between words',
    [handbook('p. 4 (PDF 18)'), n3389('section 5.7, p. 28')],
    ['रोजशे', 'रोज़ से'],
  ),
  rule(
    'R11',
    'लाइन का छोर',
    'वही शब्द आगे',
    'शब्द लाइन के छोर पर टूटकर अगली लाइन में चलता है',
    'A word runs on into the next line with no hyphen',
    [n3389('section 5.9, p. 32')],
    ['मोहन / पुर', 'मोहनपुर'],
  ),
  rule(
    'R12',
    'ता:',
    'तारीख़',
    'लिखने का छोटा रूप',
    'A written abbreviation',
    [n3389('section 5.10, pp. 32 to 33')],
    ['ता:', 'तारीख़'],
  ),
  rule(
    'R13',
    'बिना बिंदी',
    'ं',
    'बिंदी छूट गई',
    'The nasal dot was left out',
    [handbook('Plate XIII, line 3 (PDF 40, 41)')],
    ['मे', 'में'],
    'observed',
  ),
  rule(
    'R14',
    'न',
    'ण ञ',
    'ण और ञ की जगह न',
    'n written for ण or ञ',
    [handbook('Plate I, Kayathi column (PDF 19)'), n3389('section 5.3, p. 24')],
    ['गनेश', 'गणेश'],
  ),
  rule(
    'R15',
    'े ो',
    'ै ौ',
    'ए/ऐ या ओ/औ का फ़र्क छूट गया',
    'e/ai or o/au not told apart',
    [handbook('Plate XIII, line 2 (PDF 40, 41)')],
    ['मोजे', 'मौज़े'],
    'observed',
  ),
  rule(
    'R16',
    'ं',
    'कुछ नहीं',
    'फ़ालतू बिंदी',
    'A stray dot',
    [handbook('Plates V to XIII, our comparison')],
    ['कें', 'के'],
    'observed',
  ),
  rule('R17', 'री', 'ऋ ृ', 'ऋ की जगह री', 'री written for ऋ', [n3389('section 5.2, p. 23')], ['रीतु', 'ऋतु']),
  rule(
    'R18',
    'ीआ',
    'िया',
    'बीच का य छूट गया',
    'The y in the middle was left out',
    [handbook('Plate XIII, line 7 (PDF 40, 41)')],
    ['कीआ', 'किया'],
    'observed',
  ),
  rule(
    'R19',
    'र',
    'ड़',
    'ड़ की जगह र',
    'र written for ड़',
    [handbook('Plate V, line 7 (PDF 26, 29)')],
    ['पकर', 'पकड़'],
    'observed',
  ),
];

export interface Explanation {
  /** Sum of the rule costs. Lower means a smaller step from what was written. */
  cost: number;
  /** Rules used, in the order they first apply. */
  rules: RuleId[];
}

/** Letter exchanges: written letter, letters it may stand for, rule, cost. The costs are frozen: see VALIDATION.md. */
const EXCHANGES: readonly (readonly [string, string, RuleId, number])[] = [
  ['ी', 'ि', 'R1', 0.15],
  ['ई', 'इ', 'R1', 0.15],
  ['ि', 'ी', 'R1', 0.8],
  ['इ', 'ई', 'R1', 0.4],
  ['ू', 'ु', 'R2', 0.15],
  ['ऊ', 'उ', 'R2', 0.15],
  ['ु', 'ू', 'R2', 0.35],
  ['उ', 'ऊ', 'R2', 0.35],
  ['श', 'स', 'R3', 0.1],
  ['श', 'ष', 'R3', 0.4],
  ['स', 'श', 'R3', 0.4],
  ['स', 'ष', 'R3', 0.6],
  ['ष', 'श', 'R3', 0.6],
  ['ष', 'स', 'R3', 0.6],
  ['ष', 'ख', 'R4', 0.1],
  ['ख', 'ष', 'R4', 0.8],
  ['ब', 'व', 'R5', 0.35],
  ['व', 'ब', 'R5', 0.35],
  ['ज', 'य', 'R6', 0.5],
  ['य', 'ज', 'R6', 0.5],
  ['न', 'ण', 'R14', 0.4],
  ['न', 'ञ', 'R14', 0.6],
  ['े', 'ै', 'R15', 0.9],
  ['ै', 'े', 'R15', 0.9],
  ['ो', 'ौ', 'R15', 0.7],
  ['ौ', 'ो', 'R15', 0.9],
  ['ए', 'ऐ', 'R15', 0.9],
  ['ऐ', 'ए', 'R15', 0.9],
  ['ओ', 'औ', 'R15', 0.9],
  ['औ', 'ओ', 'R15', 0.9],
  // ड here is ड़ as well: the dot below is ignored before comparing.
  ['र', 'ड', 'R19', 0.6],
];
const EXCHANGE = new Map(EXCHANGES.map(([from, to, id, cost]) => [from + to, { rule: id, cost }] as const));

/** For each written letter, what the one-letter rules allow it to stand for, in alphabetical order. */
export function exchangesFor(sign: string): { letter: string; rule: RuleId }[] {
  return EXCHANGES.filter(([from]) => from === sign)
    .map(([, to, id]) => ({ letter: id === 'R19' ? 'ड़' : to, rule: id }))
    .sort((a, b) => (a.letter < b.letter ? -1 : 1));
}

/** The plain consonant under each aspirate, for त written where the word has त्थ. */
export const UNASPIRATED: Record<string, string> = {
  ख: 'क',
  घ: 'ग',
  छ: 'च',
  झ: 'ज',
  ठ: 'ट',
  ढ: 'ड',
  थ: 'त',
  ध: 'द',
  फ: 'प',
  भ: 'ब',
};
const CLASS_NASALS = 'ङञणनम';
/** Independent vowel to the sign of the same sound, for the dropped य: कीआ, किया. */
const SIGN_OF: Record<string, string> = { आ: 'ा', ई: 'ी', इ: 'ि', ए: 'े', ओ: 'ो', उ: 'ु', ऊ: 'ू' };

const isStop = (letter: string | undefined) => letter !== undefined && letter >= 'क' && letter <= 'म';
const isGlide = (letters: readonly string[], i: number) =>
  /[िी]/.test(letters[i - 1] ?? '') && /[ािीुूेैोौ]/.test(letters[i + 1] ?? '');

interface Step {
  cost: number;
  rule?: RuleId;
  next?: Step;
}

/**
 * Says how `written` can stand for `word` under the spelling rules, by the cheapest route, or null when the rules
 * cannot account for every letter. Dots below and the difference between ँ and ं are ignored.
 */
export function explain(written: string, word: string): Explanation | null {
  const a = [...joinVowels(fold(written))];
  const b = [...fold(word)];
  const width = b.length + 1;
  const memo = new Map<number, Step | null>();

  const from = (i: number, j: number): Step | null => {
    if (i === a.length && j === b.length) return { cost: 0 };
    const at = i * width + j;
    const known = memo.get(at);
    if (known !== undefined) return known;
    let best: Step | null = null;
    const step = (di: number, dj: number, cost: number, id?: RuleId) => {
      const next = from(i + di, j + dj);
      if (next && (!best || next.cost + cost < best.cost)) best = { cost: next.cost + cost, rule: id, next };
    };
    const x = a[i];
    const y = b[j];
    const nasalInWord =
      y !== undefined && CLASS_NASALS.includes(y) && b[j + 1] === VIRAMA && isStop(b[j + 2]);

    if (x && y) {
      if (x === y) step(1, 1, 0);
      const exchange = EXCHANGE.get(x + y);
      // The y that glides between i and a vowel (किया) was dropped or kept, never written j.
      const glide = exchange?.rule === 'R6' && (y === 'य' ? isGlide(b, j) : isGlide(a, i));
      if (exchange && !glide) step(1, 1, exchange.cost, exchange.rule);
    }
    // The word joins two letters that were written apart; cheaper when the letter is simply doubled.
    if (y === VIRAMA && isConsonant(a[i - 1])) step(0, 1, x === a[i - 1] ? 0.1 : 0.25, 'R8');
    if (y === DOT) step(0, 1, i === a.length ? 0.05 : 0.3, 'R13');
    if (isConsonant(x) && isConsonant(y) && b[j + 1] === VIRAMA) {
      const second = b[j + 2] as string;
      const same = second === x || EXCHANGE.has(`${x}${second}`);
      if (same && (y === second || UNASPIRATED[second] === y)) step(0, 2, 0.35, 'R7');
    }
    if (x === 'न' || x === 'म') {
      const joined = a[i + 1] === VIRAMA && isStop(a[i + 2]);
      if (y === DOT && (isConsonant(a[i + 1]) || joined)) step(1, 1, 0.2, 'R9');
      if (nasalInWord) step(1, 2, 0.2, 'R9');
    }
    if (x === DOT) {
      if (nasalInWord) step(1, 2, 0.1, 'R9');
      step(1, 0, 0.9, 'R16');
    } else if (nasalInWord && i > 0) step(0, 2, 0.9, 'R13');
    if (x === VIRAMA) step(1, 0, 0.3, 'R8');
    if (y === 'य' && x && SIGN_OF[x] && b[j + 1] === SIGN_OF[x] && (a[i - 1] === 'ी' || a[i - 1] === 'ि'))
      step(1, 2, 0.15, 'R18');
    if (x === 'र' && (a[i + 1] === 'ि' || a[i + 1] === 'ी') && (y === 'ृ' || y === 'ऋ'))
      step(2, 1, 0.3, 'R17');

    memo.set(at, best);
    return best;
  };

  const start = from(0, 0);
  if (!start) return null;
  const rules: RuleId[] = [];
  for (let s: Step | undefined = start; s; s = s.next)
    if (s.rule && !rules.includes(s.rule)) rules.push(s.rule);
  return { cost: Math.round(start.cost * 1000) / 1000, rules };
}
