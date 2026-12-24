/** Text shown to people, always in both languages. Hindi is machine-drafted and awaits a native reviewer. */
export interface Text {
  hi: string;
  en: string;
}

/** Where a rule or a value is printed, precisely enough to look it up. */
export interface Citation {
  title: string;
  where: string;
  url: string;
}

/** Something the library will not answer, with what the person can do about it. */
export interface Problem {
  code: string;
  message: Text;
}
