import { expect, it } from 'vitest';
import numbers from '../data/numbers/index.json';
import { landArea, readLand, readMoney, readWeight } from '../src/core/index.ts';
import { groups } from '../src/proof/checks.ts';
import { runCheck } from '../src/proof/harness.ts';

it('finds every printed Plate IV quantity and preserves both doubtful descriptions', () => {
  const quantities = numbers.filter((n) => n.kind !== 'digit');
  expect(quantities).toHaveLength(57);
  for (const n of quantities) {
    const res = (n.kind === 'weight' ? readWeight : n.kind === 'area' ? readLand : readMoney)(n.marks);
    expect(
      res.readings.map((r) => r.value),
      n.file,
    ).toContainEqual(n.value);
    if (!n.certain)
      expect(
        res.readings.some((r) => r.note),
        n.file,
      ).toBe(true);
  }
  expect(readWeight('S|o').readings.map((r) => r.value)).toEqual([
    { maund: 0, ser: 0, chhatank: 4 },
    { maund: 0, ser: 10, chhatank: 0 },
  ]);
});
it('rejects unsafe quantities, stray bowls, non-quantity placeholders and invented 1881 exceptions', () => {
  for (const read of [readLand, readWeight, readMoney]) expect(read('9'.repeat(340)).readings).toEqual([]);
  expect(readLand('\ua837१').readings).toEqual([]);
  expect(readMoney('7))|').readings).toEqual([]);
  for (const s of ['||||', '7So--', '||oo']) expect(readWeight(s).readings).toEqual([]);
  for (const k of [20, 1.1, Infinity])
    expect(landArea({ bigha: 1, kattha: k, dhur: 0 }, { length: 9, unit: 'ft' })).toHaveProperty('problem');
});
it('does not excuse a new regression as a known difference', async () => {
  for (const c of groups.flatMap((g) => g.checks).filter((c) => c.knownDifference)) {
    expect((await runCheck({ ...c, run: () => 'missing' })).verdict).toBe('fail');
  }
});

import { readFileSync } from 'node:fs';
import changes from '../data/plates/normal-changes.json';
import lens from '../data/plates/XIII.lens.json';
import metrics from '../data/results/metrics.json';
import { romanToDevanagari } from '../src/core/index.ts';

it('keeps the AI word under its own box, including the line-break fragment and doubtful b/p', () => {
  for (const l of lens.lines) {
    expect(l.words.map((w) => w.modern)).toEqual(l.modern.split(' ').map((w) => w.replace(/^-|-$/g, '')));
    expect(l.words.flatMap((w) => w.doubts)).toEqual(l.doubts);
  }
  expect(lens.lines[1]?.words[5]).toMatchObject({ modern: 'परदाज़', written: 'बरदाज' });
});
it('preserves every settled target and evidence flag alongside the scoring conversion', () => {
  const lines = readFileSync('data/testset/lines.jsonl', 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
  expect(lines).toHaveLength(377);
  expect(lines.filter((l) => l.roman_source === 'assembled')).toHaveLength(68);
  const doubts = lines.flatMap((l) => l.doubts.map((d: object) => ({ id: l.id, ...d })));
  expect(
    doubts.filter((d) => !audit.doubts_added.some((a) => a.id === d.id && a.why === d.why)),
  ).toHaveLength(229);
  expect(doubts).toEqual(expect.arrayContaining(audit.doubts_added));
  expect(doubts).toHaveLength(229 + audit.doubts_added.length);
  for (const row of audit.lines)
    expect(lines.find((l) => l.id === row.id)).toMatchObject(row.final_after_audit);

  expect(metrics.agreement.filter((r) => typeof r.written === 'number')).toHaveLength(25);
  for (const hand of metrics.agreement) {
    const source = JSON.parse(readFileSync(`data/plates/${hand.hand}.json`, 'utf8'));
    for (const l of source.lines) {
      const row = lines.find((r) => r.id === l.id);
      expect(row).toMatchObject({
        written: l.written,
        roman: l.roman,
        doubts: l.doubts,
        roman_source: l.roman_source,
        normal: romanToDevanagari(l.roman),
        settled_normal: l.settled_normal,
      });
    }
  }
  expect(
    lines
      .filter((l) => l.normal !== l.settled_normal)
      .map((l) => ({ id: l.id, roman: l.roman, prev: l.settled_normal, next: l.normal })),
  ).toEqual(changes);
});

import {
  countDoubts,
  editWritten,
  parseTranscript,
  type Transcript,
  transcriptToText,
  type WordChoice,
} from '../src/core/index.ts';

const number: WordChoice = {
  written: 'S1',
  mode: 'number',
  quantity: 'land',
  marks: 'S1',
  chosen: '1 kattha',
  unsure: false,
};
const paper: Transcript = {
  version: 1,
  block: { x: 0, y: 0, width: 400, height: 300 },
  tilt: 0,
  title: 'Test',
  lines: [{ top: 20, bottom: 50, done: false, words: [number] }],
};
it('preserves both readings even after an ambiguous quantity is selected, and clears stale choices on edit', () => {
  expect(countDoubts(paper)).toBe(1);
  expect(transcriptToText(paper, 'hi')).toContain('S1 → 1 कट्ठा / 1 धुर');
  expect(editWritten(number, 'SS1')).toMatchObject({ marks: 'SS1', chosen: null });
  expect(editWritten({ mode: 'name', written: 'नाम', chosen: 'नाम', unsure: false }, 'नम')).toMatchObject({
    chosen: null,
  });
});
it('rejects a damaged saved crop or impossible laggi', () => {
  for (const patch of [
    { lines: [{ ...paper.lines[0], bottom: 400 }] },
    { lines: [{ ...paper.lines[0], top: 80 }] },
    { laggi: { unit: 'ft', length: 100 } },
  ])
    expect(parseTranscript(JSON.stringify({ ...paper, ...patch }))).toHaveProperty('problem');
});
it('checks the arithmetic of the money explanation as well as the decoded total', () => {
  expect(readMoney('7||--)|1').readings[0]?.parts.map((p) => p.amount)).toEqual([7, 10, 4]);
});

it('never presents a small plot as zero acres and declares the assumed hath length', () => {
  const result = landArea({ bigha: 0, kattha: 0, dhur: 1 }, { length: 6, unit: 'hath' });
  expect(result).toMatchObject({
    area: {
      assumption: { en: expect.stringContaining('<0.01 acres'), hi: expect.stringContaining('18 इंच') },
    },
  });
});

import { claims } from '../src/web/proof-hi.ts';

it('keeps the Hindi ledger aligned with every check', () => {
  expect(Object.keys(claims).sort()).toEqual(groups.flatMap((g) => g.checks.map((c) => c.id)).sort());
});

import audit from '../data/results/audit.json';

it('reproduces the separate audit denominators from the blind readings', () => {
  const blind = audit.lines.filter((l) => l.blind);
  const summary = audit.figures.headline_40_blind_lines;
  expect(blind).toHaveLength(summary.lines);
  for (const field of ['written', 'roman'] as const) {
    expect(blind.reduce((total, l) => total + l[field].different, 0)).toBe(summary[field].different);
    expect(blind.reduce((total, l) => total + l[field].of, 0)).toBe(summary[field].of);
    expect(blind.filter((l) => l[field].different === 0)).toHaveLength(summary[field].identical_lines);
  }
});

import counts from '../data/results/source-counts.json';

it('accounts for every source hand, shared scribe, annotation and scoring flag', () => {
  const rows = readFileSync('data/testset/lines.jsonl', 'utf8')
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s));
  const c = counts.counts;
  expect(new Set(rows.map((l) => l.hand)).size).toBe(c.hands);
  expect(new Set(rows.map((l) => l.plate)).size).toBe(c.plates);
  expect(new Set(rows.map((l) => l.scribe)).size).toBe(c.scribes_at_most);
  for (const l of rows)
    expect(rows.some((other) => other.scribe === l.scribe && other.split !== l.split)).toBe(false);
  const text = rows
    .map((l) => l.written)
    .join(' ')
    .normalize('NFC');
  expect(text.split(/\s+/).filter((w) => /[\p{L}\p{M}\p{N}]/u.test(w))).toHaveLength(c.words);
  expect(text.match(/[\p{L}\p{M}\p{N}]/gu)).toHaveLength(c.letters);
  expect(rows.filter((l) => l.doubts.length)).toHaveLength(c.lines_with_a_doubt);
  expect(rows.flatMap((l) => l.doubts)).toHaveLength(c.doubts);
  const flag = /न्[कगचजटडतदबपसध]|[ञA-Za-zḥḳṇ(]/;
  const flagged = rows.filter((l) => flag.test(l.settled_normal));
  expect(flagged).toHaveLength(c.normal_lines_with_a_known_converter_fault);
  expect(flagged.filter((l) => l.settled_normal !== l.normal)).toHaveLength(33);
  expect(rows.filter((l) => flag.test(l.normal))).toHaveLength(52);
});

it('retains the six-pie caveat on the bench even after accepting the label', () => {
  const six: WordChoice = {
    mode: 'number',
    quantity: 'money',
    written: ')||',
    marks: ')||',
    chosen: '6 pie',
    unsure: false,
  };
  const t = { ...paper, lines: [{ top: 10, bottom: 40, done: true, words: [six] }] };
  expect(countDoubts(t)).toBe(1);
  expect(transcriptToText(t, 'en')).toContain('1 anna 6 pie');
});

import testsetResults from '../data/results/testset.json';

it('keeps README, VALIDATION.md and CITATION.cff aligned with live release metadata and measured CERs', () => {
  const readme = readFileSync('README.md', 'utf8');
  const validation = readFileSync('docs/VALIDATION.md', 'utf8');
  const citation = readFileSync('CITATION.cff', 'utf8');
  const changelog = readFileSync('CHANGELOG.md', 'utf8');

  expect(citation).toContain('date-released: 2026-12-25');
  expect(citation).toContain('url: https://kaithikunji.vercel.app');
  expect(changelog).toContain('## [0.1.0] — 2026-12-25');
  expect(readme).not.toMatch(/Site address for release|using the release Git repository/i);
  expect(readme).toContain('npx github:AnupKumarJha/kaithikunji');

  const fmtPct = (v: number) => `${(v * 100).toFixed(2)}%`;
  const oneToOne = testsetResults.baselines['one-to-one'];
  const kunjiFirst = testsetResults.baselines['kunji-first'];
  expect(validation).toContain(fmtPct(oneToOne.dev.average));
  expect(validation).toContain(fmtPct(oneToOne.test.average));
  expect(validation).toContain(fmtPct(oneToOne.test.pooled));
  expect(validation).toContain(fmtPct(kunjiFirst.dev.average));
  expect(validation).toContain(fmtPct(kunjiFirst.test.average));
  expect(validation).toContain(fmtPct(kunjiFirst.test.pooled));
});

it('returns all four ambiguous weight readings for S|||--- so the UI never hides regional splits', () => {
  const res = readWeight('S|||---');
  expect(res.readings).toHaveLength(4);
  expect(res.readings.map((r) => r.value)).toEqual([
    { maund: 0, ser: 0, chhatank: 15 },
    { maund: 0, ser: 10, chhatank: 11 },
    { maund: 0, ser: 20, chhatank: 7 },
    { maund: 0, ser: 30, chhatank: 3 },
  ]);
});
