// Does the key index lose any word? For forms made from the word list by random scribal changes, compare the words the
// index finds with a scan of the whole list by the rules alone. Usage: node scripts/check-index.mjs [forms]
import { readFileSync } from 'node:fs';
import { buildLexicon, explain, fold, keysOfWord, keysOfWritten } from '../src/core/index.ts';

const count = Number(process.argv[2] ?? 300);
const tsv = readFileSync('data/lexicon/words.tsv', 'utf8');
const lexicon = buildLexicon(tsv, readFileSync('data/lexicon/terms.txt', 'utf8'));
const words = tsv
  .trim()
  .split('\n')
  .map((l) => l.split('\t')[0])
  // The library drops the few malformed entries, so leave them out here too.
  .filter((w) => keysOfWord(w).some((k) => lexicon.find(k).some((x) => x.word === w)));
let seed = 20261224;
const random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const pick = (list) => list[Math.floor(random() * list.length)];

// How a scribe of 1880 might have changed a word, one change at a time.
const CHANGES = [
  (w) => w.replaceAll('ि', 'ी').replaceAll('इ', 'ई'),
  (w) => w.replaceAll('ु', 'ू').replaceAll('उ', 'ऊ'),
  (w) => w.replace(/[सष]/g, 'श'),
  (w) => w.replaceAll('ख', 'ष'),
  (w) => w.replaceAll('व', 'ब'),
  (w) => w.replaceAll('य', 'ज'),
  (w) => w.replace(/([क-ह])्\1/g, '$1'),
  (w) => w.replaceAll('्', ''),
  (w) => w.replace(/ं(?=[क-म])/g, 'न'),
  (w) => w.replaceAll('ं', ''),
  (w) => w.replaceAll('ण', 'न'),
  (w) => w.replaceAll('ै', 'े').replaceAll('ौ', 'ो'),
  (w) => w.replaceAll('ृ', 'री'),
  (w) => w.replace(/ड़/g, 'र'),
  (w) => w.replace(/िया/g, 'ीआ'),
];
let missed = 0;
let found = 0;
const examples = [];
for (let n = 0; n < count; n++) {
  let form = pick(words);
  for (let i = 0; i < 3; i++) form = pick(CHANGES)(form);
  const byIndex = new Set(keysOfWritten(form).flatMap((k) => lexicon.find(k).map((w) => w.word)));
  for (const word of words) {
    if (Math.abs(word.length - form.length) > 6 || !explain(form, word)) continue;
    found++;
    if (!byIndex.has(word)) {
      missed++;
      if (examples.length < 12)
        examples.push(`${fold(form)} → ${word} [${keysOfWritten(form)}] [${keysOfWord(word)}]`);
    }
  }
}
console.log(`${count} written forms, ${words.length} words each`);
console.log(`words the rules allow: ${found}; missing from the index: ${missed}`);
if (examples.length) console.log(examples.join('\n'));
