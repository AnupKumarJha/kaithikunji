import { fold } from './fold.ts';
import { keysOfWritten, type Lexicon, spellingKey } from './lexicon.ts';
import { exchangesFor, explain, type RuleId } from './rules.ts';
import { kaithiToDevanagari, normalise, splitLetters } from './script.ts';
import type { Problem } from './types.ts';

export type Mode = 'word' | 'name';

export interface Reading {
  text: string;
  /** `as-written` is what is on the paper. `dictionary` is a word from the list that the rules can reach. */
  kind: 'as-written' | 'dictionary';
  /** Rules used. Empty for a word that differs only by the dot below or by ँ for ं. */
  rules: RuleId[];
  cost: number;
  /** Lower ranks higher. null when the letters as written are not a word in the list. */
  score: number | null;
  /** Rare here, and one easily confused sign away from a far commoner word: perhaps a misprint in our source pages. */
  maybeMisprint?: true;
}

export interface LetterChoice {
  written: string;
  /** Other letters this one may stand for, in alphabetical order. The order says nothing about likelihood. */
  also: { letter: string; rule: RuleId }[];
}

export interface WordResult {
  /** The word in Devanagari, tidied, with punctuation at its ends removed. */
  written: string;
  mode: Mode;
  /** False for names and numbers: nothing is ordered, completed or preferred. */
  ranked: boolean;
  /** The letters as written come first, always. Empty only for empty input. */
  readings: Reading[];
  letters: LetterChoice[];
  problem?: Problem;
}

const MAX_LETTERS = 32;
/** How much a common word is preferred over a rare one. Frozen: see VALIDATION.md. */
const RARITY_WEIGHT = 0.45;
/** A word this many times rarer than its one-sign neighbour is marked as a possible misprint. */
const MISPRINT_RATIO = 20;

const ABBREVIATION = /^(ली|से|ता)[:ः॰.]$/;
const FULL_FORM: Record<string, string> = { ली: 'लिखितम्', से: 'शेख़', ता: 'तारीख़' };

const PROBLEMS = {
  long: {
    code: 'too-long',
    message: {
      hi: 'यह एक शब्द से लंबा है। पहले शब्दों के बीच जगह दीजिए।',
      en: 'This is longer than one word. Put spaces between the words first.',
    },
  },
  spaces: {
    code: 'many-words',
    message: { hi: 'एक बार में एक ही शब्द पढ़िए।', en: 'Read one word at a time.' },
  },
  script: {
    code: 'other-script',
    message: {
      hi: 'इसमें ऐसे निशान हैं जो देवनागरी या कैथी के नहीं हैं। अक्षर फिर से चुनिए।',
      en: 'This contains signs that are neither Devanagari nor Kaithi. Choose the letters again.',
    },
  },
  number: {
    code: 'is-number',
    message: {
      hi: 'यह अंक है। अंक का अंदाज़ा नहीं लगाया जाता। "अंक और नाप" में पढ़िए।',
      en: 'This is a number. Numbers are never guessed. Read it with the number decoder.',
    },
  },
} as const satisfies Record<string, Problem>;

const dotsIn = (word: string) => (word.normalize('NFD').match(/[\u093c\u0901]/g) ?? []).length;

/**
 * Every Hindi word that these letters could be, with the rules that lead there.
 *
 * The letters as written are always the first reading. Dictionary words follow, best first, at most `limit`. A name is
 * never completed or ranked: in name mode there is one reading, and `letters` says what each letter could also be.
 */
export function readWord(
  written: string,
  lexicon: Lexicon,
  options: { mode?: Mode; limit?: number } = {},
): WordResult {
  const mode = options.mode ?? 'word';
  const limit = options.limit ?? 5;
  const tidy = kaithiToDevanagari(normalise(written)).text;
  const short = ABBREVIATION.exec(tidy);
  const text = short ? tidy : tidy.replace(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}ऽ]+$/gu, '');
  if (!text) return { written: '', mode, ranked: false, readings: [], letters: [] };

  const asWritten: Reading = { text, kind: 'as-written', rules: [], cost: 0, score: null };
  const only = (problem?: Problem, ranked = false): WordResult => ({
    written: text,
    mode,
    ranked,
    readings: [asWritten],
    letters: problem ? [] : letterChoices(text),
    ...(problem ? { problem } : {}),
  });
  if (/\p{N}/u.test(text)) return only(PROBLEMS.number);
  if (/\s/.test(text)) return only(PROBLEMS.spaces);
  if (splitLetters(text).length > MAX_LETTERS) return only(PROBLEMS.long);
  if (!short && /[^\u0900-\u0963\u0971-\u097f]/.test(text)) return only(PROBLEMS.script);
  if (mode === 'name') return only();
  if (short) {
    const full: Reading = {
      text: FULL_FORM[short[1] as string] as string,
      kind: 'dictionary',
      rules: ['R12'],
      cost: 0,
      score: 0,
    };
    return { ...only(undefined, true), readings: [asWritten, full] };
  }

  const byLetters = new Map<string, { reading: Reading; dots: number; count: number }>();
  const seen = new Set<string>();
  for (const key of keysOfWritten(text)) {
    const family = lexicon.find(key);
    for (const { word, count } of family) {
      if (seen.has(word)) continue;
      seen.add(word);
      const how = explain(text, word);
      if (!how) continue;
      const score = how.cost + RARITY_WEIGHT * Math.log10(lexicon.total / count);
      if (word === text) asWritten.score = score;
      // Words that differ only by the dot below or by ँ are one word here. Show the fuller spelling of it.
      const letters = fold(word);
      const dots = dotsIn(word);
      const other = byLetters.get(letters);
      const best = Math.min(score, other?.reading.score ?? Number.POSITIVE_INFINITY);
      if (!other || dots > other.dots || (dots === other.dots && count > other.count)) {
        const reading: Reading = {
          text: word,
          kind: 'dictionary',
          rules: how.rules,
          cost: how.cost,
          score: best,
          ...(family.some((o) => o.count >= count * MISPRINT_RATIO && oneSlip(word, o.word))
            ? { maybeMisprint: true as const }
            : {}),
        };
        byLetters.set(letters, { reading, dots, count });
      } else other.reading.score = best;
    }
  }
  const same = byLetters.get(fold(text))?.reading;
  if (same?.text === text) asWritten.score = same.score;
  const words = [...byLetters.values()]
    .map((v) => v.reading)
    .filter((r) => r.text !== text)
    // Code point order breaks ties. It is the order of the Devanagari alphabet and the same on every device.
    .sort((a, b) => (a.score as number) - (b.score as number) || (a.text < b.text ? -1 : 1));
  return { ...only(undefined, true), readings: [asWritten, ...words.slice(0, limit)] };
}

/** Signs that one stroke or dot separates, so that a page of our word list may carry one for the other. */
const SLIPS = new Set(['वब', 'बव', 'ेै', 'ैे', 'ोौ', 'ौो', 'एऐ', 'ऐए', 'ओऔ', 'औओ', 'ञन']);

function oneSlip(rare: string, common: string): boolean {
  const a = [...rare];
  const b = [...common];
  if (common === `${rare}\u0902`) return true;
  if (a.length !== b.length) return false;
  const differ = a.flatMap((c, i) => (c === b[i] ? [] : [`${c}${b[i]}`]));
  return differ.length === 1 && SLIPS.has(differ[0] as string);
}

/** The best dictionary word, which may be the letters as written, or null when the list has none. Never for a name. */
export function firstWord(result: WordResult): string | null {
  let best: Reading | null = null;
  for (const r of result.readings) {
    if (r.score === null) continue;
    // On a tie the fuller spelling wins, and it comes later in the list.
    if (!best || r.score <= (best.score as number)) best = r;
    if (r.kind === 'dictionary') break;
  }
  return best?.text ?? null;
}

/** What each letter could also be under the one-letter rules, one change at a time. */
function letterChoices(text: string): LetterChoice[] {
  return splitLetters(text).map((written, position) => {
    const also: LetterChoice['also'] = [];
    const signs = [...written];
    signs.forEach((sign, i) => {
      for (const { letter, rule } of exchangesFor(sign)) {
        // No Hindi word begins with ड़.
        if (rule === 'R19' && position === 0) continue;
        also.push({ letter: [...signs.slice(0, i), letter, ...signs.slice(i + 1)].join(''), rule });
      }
    });
    if (written === 'री' || written === 'रि') also.push({ letter: 'ऋ', rule: 'R17' });
    return { written, also: also.sort((a, b) => (a.letter < b.letter ? -1 : 1)) };
  });
}

const keys = (words: string) => new Set(words.split(' ').map(spellingKey));
const BEFORE_A_NAME = keys(
  'मौजे मौजा मोजे परगना प्रगना जिला जीला थाना थाने साकिन शाकीन वल्द बलद नाम शेख सेख मुसम्मी मुसम्मात मुंशी बाबू बनाम',
);
const AFTER_A_NAME = keys('सिंह शीघ सीघ महतो राय लाल राम अली झा दास मिश्र ठाकुर चौधरी');

/**
 * Says whether a neighbouring word suggests that this word is a name: a village after मौजे, a person before सिंह.
 * Only a suggestion to show with a switch the reader can turn off. See VALIDATION.md for how often it is wrong.
 */
export function nameCue(
  words: readonly string[],
  index: number,
): { cue: string; side: 'before' | 'after' } | null {
  const before = words[index - 1];
  if (before && BEFORE_A_NAME.has(spellingKey(clean(before)))) return { cue: before, side: 'before' };
  const after = words[index + 1];
  if (after && AFTER_A_NAME.has(spellingKey(clean(after)))) return { cue: after, side: 'after' };
  return null;
}
const clean = (word: string) => kaithiToDevanagari(normalise(word)).text.replace(/[^\p{L}\p{M}]/gu, '');

/** Costs of a word break and of a stretch the list does not know. Settled on the design hands, then frozen. */
export const BREAK_COSTS = { word: 0.9, unknown: 4.2, unknownPerLetter: 1.6 } as const;
const LONGEST_WORD = 9;

/**
 * Suggests where words begin and end in letters written without spaces (rule R10).
 * A suggestion only: about one break in five is wrong, so let the reader move them.
 */
export function suggestBreaks(letters: string, lexicon: Lexicon): string[] {
  const parts = splitLetters(kaithiToDevanagari(letters).text);
  const best: number[] = [0];
  const start: number[] = [0];
  for (let end = 1; end <= parts.length; end++) {
    best[end] = Number.POSITIVE_INFINITY;
    for (let i = Math.max(0, end - LONGEST_WORD); i < end; i++) {
      const word = parts.slice(i, end).join('');
      const scores = readWord(word, lexicon, { limit: 1 }).readings.map(
        (r) => r.score ?? Number.POSITIVE_INFINITY,
      );
      const cost =
        (best[i] as number) +
        BREAK_COSTS.word +
        Math.min(...scores, BREAK_COSTS.unknown + BREAK_COSTS.unknownPerLetter * (end - i));
      if (cost < (best[end] as number)) {
        best[end] = cost;
        start[end] = i;
      }
    }
  }
  const words: string[] = [];
  for (let end = parts.length; end > 0; end = start[end] as number)
    words.unshift(parts.slice(start[end], end).join(''));
  return words;
}
