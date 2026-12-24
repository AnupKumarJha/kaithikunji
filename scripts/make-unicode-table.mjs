// Writes the two small tables taken from the Unicode Character Database.
// Usage: node scripts/make-unicode-table.mjs path/to/UnicodeData.txt
// Get the file from https://www.unicode.org/Public/UCD/latest/ucd/UnicodeData.txt
import { readFileSync, writeFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) throw new Error('Give the path of UnicodeData.txt');
const rows = readFileSync(file, 'utf8').trim().split('\n');
const name = (row) => row.split(';')[1];
const code = (row) => row.split(';')[0];
const devanagari = new Map(rows.filter((r) => /^DEVANAGARI /.test(name(r))).map((r) => [name(r), code(r)]));
const kaithi = rows.filter((r) => /^KAITHI /.test(name(r)));

const pairs = kaithi
  .map((r) => [code(r), devanagari.get(name(r).replace('KAITHI', 'DEVANAGARI'))])
  .filter(([, d]) => d);
const note = '// Written by scripts/make-unicode-table.mjs from UnicodeData.txt. Do not edit by hand.\n';
writeFileSync(
  'src/core/kaithi-table.ts',
  `${note}/** Kaithi code point and the Devanagari code point whose Unicode name differs only in the script. */
export const SAME_NAME: readonly (readonly [kaithi: number, devanagari: number])[] = [
${pairs.map(([k, d]) => `  [0x${k.toLowerCase()}, 0x${d.toLowerCase()}],`).join('\n')}
];
`,
);

const kept = rows.filter((r) => /^(KAITHI|DEVANAGARI|NORTH INDIC) /.test(name(r)));
writeFileSync('data/unicode/excerpt.txt', `${kept.join('\n')}\n`);
console.log(`${pairs.length} pairs, ${kept.length} rows kept`);
