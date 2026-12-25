import { kaithiToDevanagari } from './script.ts';
import type { Problem } from './types.ts';

export interface TestLine {
  id: string;
  hand: string;
  split: 'dev' | 'test';
  normal: string;
}

export interface ScoreRow {
  hand: string;
  lines: number;
  letters: number;
  edits: number;
  rate: number;
  missing: number;
}

const NUKTA = '\u093c';
const DROP_FOR_SCORE = /[\s\p{P}\p{S}\u200b-\u200f\u2060\ufeff]/gu;

/**
 * Normalises a line for CER scoring: Kaithi to Devanagari, NFC, drop spaces, punctuation and nukta. Digits become
 * ASCII, because a reader who writes १८८० has read the page as well as one who writes 1880.
 */
export function normaliseForScore(text: string): string {
  return kaithiToDevanagari(text)
    .text.normalize('NFD')
    .replaceAll(NUKTA, '')
    .normalize('NFC')
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966))
    .replace(DROP_FOR_SCORE, '');
}

/** Levenshtein edit distance over Unicode code points. */
export function editDistance(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  if (x.length === 0) return y.length;
  if (y.length === 0) return x.length;
  let prev = new Int32Array(y.length + 1);
  let curr = new Int32Array(y.length + 1);
  for (let j = 0; j <= y.length; j++) prev[j] = j;
  for (let i = 1; i <= x.length; i++) {
    curr[0] = i;
    const xi = x[i - 1];
    for (let j = 1; j <= y.length; j++) {
      const sub = (prev[j - 1] as number) + (xi === y[j - 1] ? 0 : 1);
      const del = (prev[j] as number) + 1;
      const ins = (curr[j - 1] as number) + 1;
      curr[j] = Math.min(sub, del, ins);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[y.length] as number;
}

/**
 * Parses prediction JSON lines (`{"id":"XIII-05","text":"..."}`).
 * Handles UTF-8 BOM and CRLF; reports malformed lines, missing fields, and duplicate ids without throwing.
 */
export function parsePredictions(jsonl: string): {
  rows: { id: string; text: string }[];
  problems: Problem[];
} {
  const rows: { id: string; text: string }[] = [];
  const problems: Problem[] = [];
  const seen = new Set<string>();
  const lines = jsonl.replace(/^\ufeff/, '').split(/\r?\n/);
  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) return;
    const lineNo = idx + 1;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      problems.push({
        code: 'bad-json',
        message: {
          hi: `पंक्ति ${lineNo} सही JSON नहीं है।`,
          en: `Line ${lineNo} is not valid JSON.`,
        },
      });
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      problems.push({
        code: 'bad-row',
        message: {
          hi: `पंक्ति ${lineNo} में {"id", "text"} वस्तु होनी चाहिए।`,
          en: `Line ${lineNo} must be a JSON object with "id" and "text".`,
        },
      });
      return;
    }
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.id !== 'string' || !obj.id.trim() || typeof obj.text !== 'string') {
      problems.push({
        code: 'missing-field',
        message: {
          hi: `पंक्ति ${lineNo} में "id" या "text" गायब है।`,
          en: `Line ${lineNo} is missing a string "id" or "text".`,
        },
      });
      return;
    }
    if (seen.has(obj.id)) {
      problems.push({
        code: 'duplicate-id',
        message: {
          hi: `पंक्ति ${lineNo} में "${obj.id}" दोहराया गया है।`,
          en: `Line ${lineNo} repeats id "${obj.id}".`,
        },
      });
      return;
    }
    seen.add(obj.id);
    rows.push({ id: obj.id, text: obj.text });
  });
  return { rows, problems };
}

/**
 * Computes character error rate (edit distance / truth length) per hand, plain macro-average over hands,
 * and pooled rate across all lines. A missing line counts as completely wrong (edits = truth length).
 * `matched` counts the lines that were predicted, `unknown` lists prediction ids that no line of the test set has.
 */
export function scorePredictions(
  truth: readonly TestLine[],
  predictions: readonly { id: string; text: string }[],
  split?: 'dev' | 'test',
): { hands: ScoreRow[]; average: number; pooled: number; matched: number; unknown: string[] } {
  const byId = new Map<string, string>();
  for (const p of predictions) byId.set(p.id, p.text);

  const filtered = split ? truth.filter((t) => t.split === split) : truth;
  const groups = new Map<string, { lines: number; letters: number; edits: number; missing: number }>();

  for (const item of filtered) {
    let g = groups.get(item.hand);
    if (!g) {
      g = { lines: 0, letters: 0, edits: 0, missing: 0 };
      groups.set(item.hand, g);
    }
    const ref = normaliseForScore(item.normal);
    const refLen = [...ref].length;
    g.lines++;
    g.letters += refLen;
    const predRaw = byId.get(item.id);
    if (predRaw === undefined) {
      g.missing++;
      g.edits += refLen;
    } else {
      const hyp = normaliseForScore(predRaw);
      g.edits += editDistance(ref, hyp);
    }
  }

  const hands: ScoreRow[] = [];
  let sumRate = 0;
  let totalLetters = 0;
  let totalEdits = 0;
  for (const [hand, g] of groups) {
    const rate = g.letters > 0 ? g.edits / g.letters : 0;
    hands.push({ hand, lines: g.lines, letters: g.letters, edits: g.edits, rate, missing: g.missing });
    sumRate += rate;
    totalLetters += g.letters;
    totalEdits += g.edits;
  }

  const average = hands.length > 0 ? sumRate / hands.length : 0;
  const pooled = totalLetters > 0 ? totalEdits / totalLetters : 0;
  const known = new Set(truth.map((t) => t.id));
  const matched = filtered.filter((t) => byId.has(t.id)).length;
  const unknown = [...byId.keys()].filter((id) => !known.has(id));
  return { hands, average, pooled, matched, unknown };
}
