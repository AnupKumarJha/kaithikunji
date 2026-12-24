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
  expect(lines.flatMap((l) => l.doubts)).toHaveLength(229);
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
