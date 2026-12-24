import type { Citation } from './types.ts';

const HANDBOOK = {
  title: 'Grierson, A Handbook to the Kayathi Character, 1881',
  url: 'https://archive.org/details/handbooktokayath00grie',
};
const N3389 = {
  title: 'Pandey, Proposal to Encode the Kaithi Script, N3389, 2007',
  url: 'https://www.unicode.org/wg2/docs/n3389.pdf',
};
const N3367 = {
  title: 'Pandey, Proposal to Encode North Indic Number Forms, N3367, 2007',
  url: 'https://www.unicode.org/wg2/docs/n3367.pdf',
};
const PEASANT_LIFE = {
  title: 'Grierson, Bihar Peasant Life, 1885',
  url: 'https://archive.org/details/cu31924072688025',
};

export const handbook = (where: string): Citation => ({ ...HANDBOOK, where });
export const n3389 = (where: string): Citation => ({ ...N3389, where });
export const n3367 = (where: string): Citation => ({ ...N3367, where });
export const peasantLife = (where: string): Citation => ({ ...PEASANT_LIFE, where });
export const glossary = (where: string): Citation => ({
  title: 'Bihar Revenue Glossary, approved 13 October 2025',
  where,
  url: 'https://biharbhumi.bihar.gov.in/BiharBhumi/CitizenInfoDoc/Revenue%20Glossary%20Terms%20Final%20Approved%20131025.pdf',
});
export const unicodeData = (where: string): Citation => ({
  title: 'Unicode Character Database, UnicodeData.txt',
  where,
  url: 'https://www.unicode.org/Public/UCD/latest/ucd/UnicodeData.txt',
});
