import { readFileSync } from 'node:fs';
import termsTxt from '../../data/lexicon/terms.txt?raw';
import wordsTsv from '../../data/lexicon/words.tsv?raw';
import testsetJsonl from '../../data/testset/lines.jsonl?raw';
import {
  asciiDigits,
  buildLexicon,
  devanagariToKaithi,
  kaithiToDevanagari,
  type Laggi,
  type Land,
  landArea,
  type Money,
  parsePredictions,
  RULES,
  type RuleId,
  readLand,
  readMoney,
  readWeight,
  readWord,
  scorePredictions,
  type TestLine,
  WARNING_EN,
  type Weight,
  weekday,
} from '../core/index.ts';

const RULE_MAP = new Map(RULES.map((r) => [r.id, r]));

const HELP = `kaithikunji — read old Kaithi handwriting, letter by letter, with every doubt shown.

Usage:
  kaithikunji read [--name] [--json] <word...>
  kaithikunji number <land|money|weight> <marks> [--json]
  kaithikunji area <bigha-kattha-dhur> --laggi <N(ft|hath|m)> [--json]
  kaithikunji weekday <YYYY-MM-DD> [--json]
  kaithikunji score <predictions.jsonl> [--split dev|test] [--json]
  kaithikunji convert --to <devanagari|kaithi> [file] [--json]

Exit codes: 0 answer, 1 bad arguments, unreadable input or nothing to score, 2 nothing could be read.
${WARNING_EN}`;

function formatLand(v: Land): string {
  const p: string[] = [];
  if (v.bigha) p.push(`${v.bigha} bigha`);
  if (v.kattha) p.push(`${v.kattha} kattha`);
  if (v.dhur) p.push(`${v.dhur} dhur`);
  return p.join(' ') || '0 bigha';
}

function formatMoney(v: Money): string {
  const p: string[] = [];
  if (v.rupee) p.push(`${v.rupee} rupee`);
  if (v.anna) p.push(`${v.anna} anna`);
  if (v.pie) p.push(`${v.pie} pie`);
  return p.join(' ') || '0 rupee';
}

function formatWeight(v: Weight): string {
  const p: string[] = [];
  if (v.maund) p.push(`${v.maund} maund`);
  if (v.ser) p.push(`${v.ser} ser`);
  if (v.chhatank) p.push(`${v.chhatank} chhatank`);
  return p.join(' ') || '0 maund';
}

function describeRules(ids: readonly RuleId[]): string {
  if (ids.length === 0) return '';
  if (ids.length === 1) {
    const r = RULE_MAP.get(ids[0] as RuleId);
    if (!r) return ids[0] as string;
    const obs = r.basis === 'observed' ? ' (our observation, not a published rule)' : '';
    return `${r.id}  ${r.reason.en}${obs}`;
  }
  return ids.join(', ');
}

function parseLaggiArg(raw: string): Laggi | null {
  const m = /^(\d+(?:\.\d+)?)\s*(ft|feet|hath|m|meter|metre)$/i.exec(asciiDigits(raw.trim()));
  if (!m) return null;
  const length = Number(m[1]);
  const u = (m[2] as string).toLowerCase();
  const unit = u.startsWith('h') ? 'hath' : u.startsWith('f') ? 'ft' : 'm';
  return { length, unit };
}

function main(argv: string[]): number {
  const jsonMode = argv.includes('--json');
  const args = argv.filter((a) => a !== '--json');
  const cmd = args[0];

  if (!cmd || cmd === '--help' || cmd === '-h') {
    console.log(HELP);
    return 0;
  }

  if (cmd === 'read') {
    const isName = args.includes('--name');
    const words = args.slice(1).filter((a) => a !== '--name');
    if (words.length === 0) {
      console.error('Give at least one word to read. Example: kaithikunji read लीखा पकर मे');
      return 1;
    }
    const lexicon = buildLexicon(wordsTsv, termsTxt);
    const results = words.map((w) => readWord(w, lexicon, { mode: isName ? 'name' : 'word' }));
    if (jsonMode) {
      console.log(JSON.stringify({ warning: WARNING_EN, results }, null, 2));
      return results.every((r) => r.readings.length === 0 || r.problem) ? 2 : 0;
    }
    for (const res of results) {
      if (isName) {
        console.log(`${res.written}  (name: nothing is completed or ranked)`);
        console.log(`  as written   ${res.written}`);
        for (const lc of res.letters) {
          if (lc.also.length > 0) {
            console.log(
              `  ${lc.written} could also be: ${lc.also.map((a) => `${a.letter} (${a.rule})`).join(', ')}`,
            );
          }
        }
      } else {
        console.log(res.written || '(empty)');
        if (res.problem) {
          console.log(`  problem: ${res.problem.message.en}`);
          continue;
        }
        console.log(`  as written   ${res.written}`);
        const dict = res.readings.filter((r) => r.kind === 'dictionary');
        if (dict.length === 0) {
          console.log('  (not in word list — keep the letters as written)');
        } else {
          dict.forEach((r, idx) => {
            console.log(
              `  ${String(idx + 1).padEnd(12)} ${r.text.padEnd(12)} ${describeRules(r.rules)}${r.maybeMisprint ? ' [rare in our list, perhaps a misprint]' : ''}`,
            );
          });
        }
      }
    }
    console.log(WARNING_EN);
    return results.every((r) => r.problem) ? 2 : 0;
  }

  if (cmd === 'number') {
    const kind = args[1];
    const marks = args.slice(2).join(' ').trim();
    if (!kind || !marks || !['land', 'money', 'weight'].includes(kind)) {
      console.error('Usage: kaithikunji number <land|money|weight> "<marks>"');
      return 1;
    }
    const res = kind === 'land' ? readLand(marks) : kind === 'money' ? readMoney(marks) : readWeight(marks);
    if (jsonMode) {
      console.log(JSON.stringify({ warning: WARNING_EN, quantity: kind, ...res }, null, 2));
      return res.readings.length === 0 ? 2 : 0;
    }
    if (res.readings.length === 0) {
      console.error(res.problem?.message.en ?? 'Could not decode marks.');
      return 2;
    }
    const fmt =
      kind === 'land'
        ? (v: unknown) => formatLand(v as Land)
        : kind === 'money'
          ? (v: unknown) => formatMoney(v as Money)
          : (v: unknown) => formatWeight(v as Weight);

    if (res.readings.length > 1) {
      console.log('These marks can be read more than one way. Nothing here can tell you which.');
    }
    for (const r of res.readings) {
      const tag =
        r.system === 'plate-iv'
          ? 'Plate IV, 1881'
          : r.system === 'no-bowl'
            ? 'Plate X, 1880'
            : 'quantity mark, N3367';
      const extra = r.inferred
        ? ' [our inference]'
        : r.regional
          ? ' [regional]'
          : !r.attested
            ? ' [unattested]'
            : '';
      console.log(`${fmt(r.value).padEnd(32)} ${tag}${extra}`);
      if (res.readings.length === 1) {
        for (const p of r.parts) {
          console.log(`  ${p.marks.padEnd(8)} ${p.says.en}`);
        }
      }
      if (r.note) console.log(`  note: ${r.note.en}`);
    }
    console.log(WARNING_EN);
    if (kind === 'money')
      console.log('Plate IV warns: "The modes of writing pies differ in different districts."');
    return 0;
  }

  if (cmd === 'area') {
    const spec = args[1] ?? '';
    const laggiIdx = args.indexOf('--laggi');
    const laggiRaw = laggiIdx >= 0 ? (args[laggiIdx + 1] ?? '') : '';
    const m = /^(\d+)-(\d+)-(\d+)$/.exec(asciiDigits(spec));
    if (!m) {
      console.error('Usage: kaithikunji area <bigha-kattha-dhur> --laggi <length(ft|hath|m)>');
      return 1;
    }
    if (!laggiRaw) {
      const msg =
        'Give the length of the local laggi, for example --laggi 8.25ft. It differs from place to place.';
      if (jsonMode)
        console.log(JSON.stringify({ problem: { code: 'missing-laggi', message: msg } }, null, 2));
      else console.error(msg);
      return 1;
    }
    const laggi = parseLaggiArg(laggiRaw);
    if (!laggi) {
      console.error(
        'Laggi must be a number followed by ft, hath or m, e.g. --laggi 8.25ft or --laggi 5.5hath',
      );
      return 1;
    }
    const land: Land = { bigha: Number(m[1]), kattha: Number(m[2]), dhur: Number(m[3]) };
    const out = landArea(land, laggi);
    if ('problem' in out) {
      if (jsonMode) console.log(JSON.stringify(out, null, 2));
      else console.error(out.problem.message.en);
      return 1;
    }
    if (jsonMode) {
      console.log(JSON.stringify({ warning: WARNING_EN, land, laggi, ...out.area }, null, 2));
      return 0;
    }
    const sqFtFmt = Math.round(out.area.sqFt).toLocaleString('en-US');
    console.log(`${out.area.assumption.en} (${sqFtFmt} sq ft)`);
    console.log(WARNING_EN);
    return 0;
  }

  if (cmd === 'weekday') {
    const raw = args[1] ?? '';
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(asciiDigits(raw));
    if (!m) {
      console.error('Usage: kaithikunji weekday <YYYY-MM-DD> (Gregorian dates 1800 to 1960 only)');
      return 1;
    }
    const day = weekday(Number(m[1]), Number(m[2]), Number(m[3]));
    if (day === null) {
      console.error(
        'Date out of range or invalid. Only Gregorian dates from 1800 to 1960 are supported (no Fasli or Samvat conversion).',
      );
      return 1;
    }
    const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const namesHi = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
    if (jsonMode) console.log(JSON.stringify({ date: raw, weekday: day, en: names[day], hi: namesHi[day] }));
    else console.log(`${raw}: ${names[day]} (${namesHi[day]})`);
    return 0;
  }

  if (cmd === 'score') {
    const file = args[1];
    if (!file) {
      console.error('Usage: kaithikunji score <predictions.jsonl> [--split dev|test]');
      return 1;
    }
    const splitIdx = args.indexOf('--split');
    const splitArg = splitIdx >= 0 ? args[splitIdx + 1] : undefined;
    if (splitArg && splitArg !== 'dev' && splitArg !== 'test') {
      console.error('--split must be dev or test');
      return 1;
    }
    let content: string;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      console.error(`Could not read file: ${file}`);
      return 1;
    }
    const truth: TestLine[] = testsetJsonl
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l) as TestLine);
    const { rows, problems } = parsePredictions(content);
    const scored = scorePredictions(truth, rows, splitArg as 'dev' | 'test' | undefined);
    const exitCode = problems.length > 0 || scored.matched === 0 ? 1 : 0;
    if (jsonMode) {
      console.log(JSON.stringify({ split: splitArg ?? 'all', problems, ...scored }, null, 2));
      return exitCode;
    }
    if (problems.length > 0) {
      for (const p of problems) console.error(`Warning: ${p.message.en}`);
    }
    if (scored.unknown.length > 0) {
      const some = scored.unknown.slice(0, 5).join(', ');
      const more = scored.unknown.length > 5 ? ', ...' : '';
      console.error(
        `Warning: ${scored.unknown.length} id(s) match no line of the test set and were ignored: ${some}${more}. Ids look like VIII-03.`,
      );
    }
    if (scored.matched === 0) {
      console.error(
        `Nothing was scored: no prediction matches a ${splitArg ? `"${splitArg}" ` : ''}line, so every line below counts as missing.`,
      );
    }
    console.log(
      `${'Hand'.padEnd(10)} ${'Lines'.padStart(6)} ${'Letters'.padStart(8)} ${'Edits'.padStart(7)} ${'CER'.padStart(8)} ${'Missing'.padStart(8)}`,
    );
    for (const h of scored.hands) {
      console.log(
        `${h.hand.padEnd(10)} ${String(h.lines).padStart(6)} ${String(h.letters).padStart(8)} ${String(h.edits).padStart(7)} ${(h.rate * 100).toFixed(1).padStart(7)}% ${String(h.missing).padStart(8)}`,
      );
    }
    console.log(
      `Macro average: ${(scored.average * 100).toFixed(2)}%   Pooled: ${(scored.pooled * 100).toFixed(2)}%`,
    );
    return exitCode;
  }

  if (cmd === 'convert') {
    const toIdx = args.indexOf('--to');
    const target = toIdx >= 0 ? args[toIdx + 1] : '';
    if (target !== 'devanagari' && target !== 'kaithi') {
      console.error('Usage: kaithikunji convert --to <devanagari|kaithi> [file]');
      return 1;
    }
    const file = args.find((_, i) => i > 0 && i !== toIdx && i !== toIdx + 1);
    let input: string;
    try {
      input = file ? readFileSync(file, 'utf8') : readFileSync(0, 'utf8');
    } catch {
      console.error(`Could not read input${file ? `: ${file}` : ''}`);
      return 1;
    }
    const out = target === 'devanagari' ? kaithiToDevanagari(input) : devanagariToKaithi(input);
    if (jsonMode) console.log(JSON.stringify(out, null, 2));
    else console.log(out.text);
    return 0;
  }

  console.error(`Unknown command: ${cmd}\nRun kaithikunji --help for usage.`);
  return 1;
}

// Not process.exit(): that would cut off output still waiting in a pipe.
process.exitCode = main(process.argv.slice(2));
