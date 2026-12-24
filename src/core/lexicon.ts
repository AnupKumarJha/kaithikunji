import { DOT, fold, isConsonant, joinVowels, VIRAMA } from './fold.ts';
import { UNASPIRATED } from './rules.ts';

export interface WordCount {
  word: string;
  count: number;
}

export interface Lexicon {
  /** Number of different words. */
  readonly size: number;
  /** Sum of all counts. */
  readonly total: number;
  /** Words that share a spelling key. */
  find(key: string): readonly WordCount[];
}

/** Our own land and court words were not counted in running text, so each gets the count of an uncommon word. */
const TERM_COUNT = 20;

const MERGED: Record<string, string> = {
  श: 'स',
  ष: 'स',
  व: 'ब',
  य: 'ज',
  ण: 'न',
  ञ: 'न',
  ङ: 'न',
  ड: 'र',
  'ि': 'ी',
  इ: 'ई',
  'ु': 'ू',
  उ: 'ऊ',
  'ै': 'े',
  ऐ: 'ए',
  'ौ': 'ो',
  औ: 'ओ',
  ऋ: 'री',
  'ृ': 'री',
};
const ALONE: Record<string, string> = {
  'ा': 'आ',
  'ि': 'ई',
  'ी': 'ई',
  'ु': 'ऊ',
  'ू': 'ऊ',
  'े': 'ए',
  'ै': 'ए',
  'ो': 'ओ',
  'ौ': 'ओ',
};

/**
 * Collapses every spelling rule at once, so that a written form and each word it could stand for share a key.
 * The order of the steps matters: य must be taken out before vowels are merged, nasals before joins are removed.
 */
export function spellingKey(text: string): string {
  return keyOf(text, 'स');
}

function keyOf(text: string, sha: 'स' | 'ख'): string {
  const s = joinVowels(fold(text))
    .replaceAll('ः', '')
    // R18: the y between i and a vowel is often left out. The vowel then stands alone.
    .replace(/([िी])य([ािीुूेैोौ])/g, (_, i: string, v: string) => i + ALONE[v])
    .replace(/[ङञणनम]\u094d(?=[क-म])/g, DOT)
    .replaceAll(DOT, '')
    .replaceAll(VIRAMA, '');
  let merged = '';
  for (const c of s) merged += c === 'ष' ? sha : (MERGED[c] ?? c);
  let out = '';
  for (const c of merged) {
    const last = out.at(-1);
    if (last && isConsonant(last) && (last === c || UNASPIRATED[c] === last)) out = out.slice(0, -1);
    out += c;
  }
  return out;
}

/** Keys under which a word of the list is filed. ष has a second life as ख (rule R4). */
export function keysOfWord(word: string): string[] {
  return word.includes('ष') ? [...new Set([keyOf(word, 'स'), keyOf(word, 'ख')])] : [keyOf(word, 'स')];
}

/** Keys to try for a written form: also with ख read as ष, and with a nasal before a consonant read as a dot. */
export function keysOfWritten(written: string): string[] {
  const plain = fold(written);
  const keys = new Set<string>();
  for (const form of new Set([plain, plain.replace(/[ङञणनम](?=[क-ह])/g, '')])) {
    keys.add(keyOf(form, 'स'));
    if (form.includes('ख')) keys.add(keyOf(form.replaceAll('ख', 'ष'), 'स'));
    if (form.includes('ष')) keys.add(keyOf(form, 'ख'));
  }
  return [...keys];
}

/** Two vowel signs in a row, the same sign twice, or a sign with nothing to sit on: a scanning slip, not a word. */
const MALFORMED = /^[\u0900-\u0903\u093a-\u094d]|[\u093e-\u094c]{2}|([\u0900-\u0903\u093c\u094d])\1/;

/**
 * Builds the word list.
 * @param wordsTsv one word and its count per line, separated by a tab
 * @param terms extra words, separated by spaces or line breaks; lines that start with # are notes
 */
export function buildLexicon(wordsTsv: string, terms = ''): Lexicon {
  const counts = new Map<string, number>();
  const add = (word: string, count: number) => {
    const w = word.normalize('NFC');
    if (w && !MALFORMED.test(w)) counts.set(w, (counts.get(w) ?? 0) + count);
  };
  for (const line of wordsTsv.replace(/^\ufeff/, '').split(/\r?\n/)) {
    const [word, count] = line.split('\t');
    if (word && Number(count) > 0) add(word.trim(), Number(count));
  }
  for (const line of terms.replace(/^\ufeff/, '').split(/\r?\n/)) {
    if (!line.startsWith('#')) for (const word of line.split(/\s+/)) add(word, TERM_COUNT);
  }
  const index = new Map<string, WordCount[]>();
  let total = 0;
  for (const [word, count] of counts) {
    total += count;
    for (const key of keysOfWord(word)) {
      const list = index.get(key);
      if (list) list.push({ word, count });
      else index.set(key, [{ word, count }]);
    }
  }
  return { size: counts.size, total, find: (key) => index.get(key) ?? [] };
}
