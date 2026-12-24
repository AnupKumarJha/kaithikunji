import { fold } from './fold.ts';
import { explain, type RuleId } from './rules.ts';
import { kaithiToDevanagari, normalise, splitLetters } from './script.ts';

export interface Mark {
  letter: string;
  expected: string;
  verdict: 'right' | 'spelling' | 'wrong' | 'missing' | 'extra';
  rule?: RuleId;
}

function cleanLetters(text: string): string[] {
  const dev = kaithiToDevanagari(normalise(text)).text.replace(/[\s\p{P}\p{S}]/gu, '');
  return splitLetters(dev);
}

/**
 * Marks a learner's answer letter by letter against both the written Kaithi letters and the 1881 printed reading.
 * If the learner typed what is written on the plate and 1881 prints a different spelling, that is marked `right`
 * (or `spelling` if it differs from the chosen target only by a known Kaithi spelling rule).
 */
export function markAnswer(
  answer: string,
  written: string,
  printed1881: string,
): { marks: Mark[]; right: number; of: number } {
  const ans = cleanLetters(answer);
  const wr = cleanLetters(written);
  const pr = cleanLetters(printed1881);

  // Choose whichever reference aligns closer to the learner's answer, preferring `written` on ties.
  const scoreWritten = alignLetters(ans, wr);
  const scorePrinted = alignLetters(ans, pr);
  const best = scoreWritten.right >= scorePrinted.right ? scoreWritten : scorePrinted;

  return { marks: best.marks, right: best.right, of: best.of };
}

function alignLetters(
  ans: readonly string[],
  exp: readonly string[],
): { marks: Mark[]; right: number; of: number } {
  const m = ans.length;
  const n = exp.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  const op: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    (dp[i] as number[])[0] = i * 2;
    (op[i] as number[])[0] = 1; // extra
  }
  for (let j = 1; j <= n; j++) {
    (dp[0] as number[])[j] = j * 2;
    (op[0] as number[])[j] = 2; // missing
  }

  for (let i = 1; i <= m; i++) {
    const a = ans[i - 1] as string;
    const row = dp[i] as number[];
    const prev = dp[i - 1] as number[];
    const opRow = op[i] as number[];
    for (let j = 1; j <= n; j++) {
      const e = exp[j - 1] as string;
      let subCost = 2;
      if (fold(a) === fold(e)) subCost = 0;
      else if (explain(a, e) || explain(e, a)) subCost = 0.5;

      const cSub = (prev[j - 1] as number) + subCost;
      const cExtra = (prev[j] as number) + 2;
      const cMiss = (row[j - 1] as number) + 2;
      if (cSub <= cExtra && cSub <= cMiss) {
        row[j] = cSub;
        opRow[j] = 0;
      } else if (cExtra <= cMiss) {
        row[j] = cExtra;
        opRow[j] = 1;
      } else {
        row[j] = cMiss;
        opRow[j] = 2;
      }
    }
  }

  const marks: Mark[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    const code = (op[i] as number[])[j];
    if (code === 0 && i > 0 && j > 0) {
      const a = ans[i - 1] as string;
      const e = exp[j - 1] as string;
      if (fold(a) === fold(e)) {
        marks.push({ letter: a, expected: e, verdict: 'right' });
      } else {
        const how = explain(a, e) ?? explain(e, a);
        if (how) {
          marks.push({
            letter: a,
            expected: e,
            verdict: 'spelling',
            ...(how.rules[0] ? { rule: how.rules[0] } : {}),
          });
        } else {
          marks.push({ letter: a, expected: e, verdict: 'wrong' });
        }
      }
      i--;
      j--;
    } else if (code === 1 && i > 0) {
      marks.push({ letter: ans[i - 1] as string, expected: '', verdict: 'extra' });
      i--;
    } else {
      marks.push({ letter: '', expected: exp[j - 1] as string, verdict: 'missing' });
      j--;
    }
  }
  marks.reverse();

  let right = 0;
  for (const mk of marks) if (mk.verdict === 'right' || mk.verdict === 'spelling') right++;
  return { marks, right, of: n };
}
