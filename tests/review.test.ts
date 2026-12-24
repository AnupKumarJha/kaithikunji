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
