/** Spelling differences the engine ignores before it compares anything: dots below, ँ for ं, and अे for ए. */
export const VIRAMA = '\u094d';
export const DOT = '\u0902';
const NUKTA = '\u093c';
const CANDRABINDU = '\u0901';

/** Drops the dot below, joins ँ with ं and removes joiners. Two words with the same fold look alike in Kaithi. */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(NUKTA, '')
    .normalize('NFC')
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, '')
    .replaceAll(CANDRABINDU, DOT);
}

/** अ with a vowel sign is how several hands write ए and ऐ: Grierson 1881, page 2. */
export function joinVowels(text: string): string {
  return text.replaceAll('अे', 'ए').replaceAll('अै', 'ऐ');
}

export const isConsonant = (letter: string | undefined): boolean =>
  letter !== undefined && letter >= 'क' && letter <= 'ह';
