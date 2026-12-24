import { buildLexicon, type Lexicon } from '../core/lexicon.ts';

let ready: Promise<Lexicon> | undefined;

/** The shipped word list: 1880s to 1930s Hindi prose plus land and court terms. Loaded once, when first needed. */
export function loadLexicon(): Promise<Lexicon> {
  ready ??= Promise.all([
    import('../../data/lexicon/words.tsv?raw'),
    import('../../data/lexicon/terms.txt?raw'),
  ]).then(([words, terms]) => buildLexicon(words.default, terms.default));
  return ready;
}
