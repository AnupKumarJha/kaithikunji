import { SAME_NAME } from './kaithi-table.ts';

const NUKTA = '\u093c';
const VIRAMA = '\u094d';
const INVISIBLE = /[\u00ad\u200b-\u200f\u2060\ufeff]/g;
const DEVANAGARI_SIGNS = '\u0900-\u0903\u093a-\u093c\u093e-\u094f\u0951-\u0957\u0962\u0963';
const KAITHI_SIGNS = '\u{11080}-\u{11082}\u{110b0}-\u{110ba}\u{110c2}';
const LETTER = new RegExp(
  `[^${DEVANAGARI_SIGNS}${KAITHI_SIGNS}][${DEVANAGARI_SIGNS}${KAITHI_SIGNS}]*|[${DEVANAGARI_SIGNS}${KAITHI_SIGNS}]+`,
  'gu',
);

/** Kaithi signs with no Devanagari namesake, and what we write for them. Reported as changed whenever used. */
const NO_NAMESAKE: Record<string, string> = {
  '\u{110bc}': 'नं॰',
  '\u{110bd}': 'नं॰',
  '\u{110be}': '।',
  '\u{110bf}': '॥',
  '\u{110cd}': 'नं॰',
};

const toDevanagari = new Map<string, string>();
const toKaithi = new Map<string, string>();
for (const [k, d] of SAME_NAME) {
  const kaithi = String.fromCodePoint(k);
  const devanagari = String.fromCodePoint(d).normalize('NFC');
  toDevanagari.set(kaithi, devanagari);
  toKaithi.set(devanagari, kaithi);
}

/** Tidies text without changing what it says: one Unicode form, no invisible characters, single spaces. */
export function normalise(text: string): string {
  return text.normalize('NFC').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
}

/** Cuts a word into letters, each with the signs attached to it. The halves of a conjunct are separate letters. */
export function splitLetters(text: string): string[] {
  return normalise(text).replace(/\s/g, '').match(LETTER) ?? [];
}

/** Writes Kaithi in Devanagari, sign by sign. `changed` lists signs that have no counterpart of the same name. */
export function kaithiToDevanagari(text: string): { text: string; changed: string[] } {
  const changed = new Set<string>();
  let out = '';
  for (const sign of text.normalize('NFC')) {
    const replacement = NO_NAMESAKE[sign];
    if (replacement) changed.add(`${sign} → ${replacement}`);
    out += replacement ?? toDevanagari.get(sign) ?? sign;
  }
  return { text: out.normalize('NFC'), changed: [...changed] };
}

/**
 * Writes Devanagari in Kaithi, sign by sign. Digits, punctuation and other scripts stay as they are, because Kaithi
 * shares them. A Devanagari sign that Kaithi does not have is kept in the text and listed in `unmapped`.
 */
export function devanagariToKaithi(text: string): { text: string; changed: string[]; unmapped: string[] } {
  const changed = new Set<string>();
  const unmapped = new Set<string>();
  let source = text.normalize('NFC');
  // Kaithi has no independent letter ṛi. Scribes wrote ri with the long sign: N3389 section 5.2, page 23.
  if (source.includes('ऋ')) changed.add('ऋ → री');
  source = source.replaceAll('ऋ', 'री');
  const signs = [...source];
  let out = '';
  for (let i = 0; i < signs.length; i++) {
    const sign = signs[i] as string;
    const dotted = signs[i + 1] === NUKTA ? toKaithi.get(sign + NUKTA) : undefined;
    if (dotted) i++;
    const kaithi = dotted ?? toKaithi.get(sign);
    if (!kaithi && /[\u0900-\u0963\u0970-\u097f]/.test(sign)) unmapped.add(sign);
    out += kaithi ?? sign;
  }
  return { text: out.normalize('NFC'), changed: [...changed], unmapped: [...unmapped] };
}

const VOWELS: Record<string, readonly [alone: string, sign: string]> = {
  a: ['अ', ''],
  á: ['आ', 'ा'],
  i: ['इ', 'ि'],
  í: ['ई', 'ी'],
  u: ['उ', 'ु'],
  ú: ['ऊ', 'ू'],
  e: ['ए', 'े'],
  é: ['ए', 'े'],
  ai: ['ऐ', 'ै'],
  o: ['ओ', 'ो'],
  ó: ['ओ', 'ो'],
  au: ['औ', 'ौ'],
  ṛi: ['ऋ', 'ृ'],
};
// biome-ignore format: a table in the order of the alphabet is easier to check than one entry a line
const CONSONANTS: Record<string, string> = {
  k: 'क', ḳ: 'क', c: 'क', q: 'क', kh: 'ख', g: 'ग', gh: 'घ', ṅ: 'ङ',
  ch: 'च', chh: 'छ', j: 'ज', z: 'ज', jh: 'झ',
  ṭ: 'ट', ṭh: 'ठ', ḍ: 'ड', ḍh: 'ढ', ṇ: 'ण', ṛ: 'ड़', ṛh: 'ढ़',
  t: 'त', th: 'थ', d: 'द', dh: 'ध', n: 'न',
  p: 'प', ph: 'फ', f: 'फ', b: 'ब', bh: 'भ', m: 'म',
  y: 'य', r: 'र', l: 'ल', v: 'व', w: 'व', ś: 'श', sh: 'श', ṣ: 'ष', s: 'स', h: 'ह', x: 'क्ष',
};

/**
 * Writes Grierson's Roman spelling of 1881 in Devanagari, sound for sound. Nothing is corrected or modernised.
 *
 * That spelling marks an unwritten vowel with an apostrophe, a long vowel with an accent and a retroflex letter with a
 * dot below. Two consonants printed together are a real conjunct. ñ is its sign for a nasal, so it becomes a dot.
 */
export function romanToDevanagari(roman: string): string {
  const source = roman
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’‘ʼ]/g, "'")
    // ś is sometimes typed as s with a separate prime.
    .replace(/s[\u2032\u00b4]/g, 'ś')
    .replace(/\brs\./g, 'रु॰')
    // A hyphen or apostrophe between two vowels only keeps them apart in print: muda-i, ma'i.
    .replace(/(?<=[aáiíuúeéoó])['-](?=[aáiíuúeéoó])/g, '\u0000');
  let out = '';
  let afterConsonant = false;
  for (let i = 0; i < source.length; ) {
    let taken = 0;
    for (const size of [3, 2, 1]) {
      const part = source.slice(i, i + size);
      const vowel = VOWELS[part];
      const consonant = CONSONANTS[part];
      if (vowel && !(part === 'ṛi' && !afterConsonant && /\p{L}/u.test(source[i - 1] ?? ''))) {
        out += vowel[afterConsonant ? 1 : 0];
        afterConsonant = false;
      } else if (consonant) {
        if (afterConsonant) out += VIRAMA;
        out += consonant;
        afterConsonant = true;
      } else continue;
      taken = size;
      break;
    }
    if (taken) {
      i += taken;
      continue;
    }
    const sign = source[i] as string;
    if (sign === 'ñ') out += /[aáiíuúeéoó]/.test(source[i + 1] ?? '') ? 'ञ' : 'ं';
    else if (sign === 'ḥ') out += 'ः';
    else if (sign !== "'" && sign !== '\u0000') out += sign;
    afterConsonant = sign === 'ñ' && /[aáiíuúeéoó]/.test(source[i + 1] ?? '');
    i++;
  }
  return out.normalize('NFC');
}
