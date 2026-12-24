import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const FROZEN_TERMS_SHA256 = 'fba849f68245f6c84f771bd3223e66f5a9c4e3cff7c17f15c51bef67149c8e8b';

describe('data integrity (spec section 12)', () => {
  it('frozen terms.txt matches its recorded SHA-256', () => {
    const sha = createHash('sha256').update(readFileSync('data/lexicon/terms.txt')).digest('hex');
    expect(sha).toBe(FROZEN_TERMS_SHA256);
  });

  it('every testset line id is unique, every image exists, and scribe splits stay disjoint and grouped', () => {
    const splits = JSON.parse(readFileSync('data/testset/splits.json', 'utf8')) as {
      dev: string[];
      test: string[];
    };
    const dev = new Set(splits.dev);
    const test = new Set(splits.test);
    for (const h of dev) expect(test.has(h)).toBe(false);

    // Multi-plate texts must stay in the same split
    expect(['V', 'VIa', 'VIb', 'VIIa', 'VIIb'].every((h) => dev.has(h))).toBe(true);
    expect(['XI', 'XII'].every((h) => test.has(h))).toBe(true);
    expect(['XXIX', 'XXX'].every((h) => test.has(h))).toBe(true);

    const rows = readFileSync('data/testset/lines.jsonl', 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l) as { id: string; hand: string; split: string; image: string });

    expect(rows.length).toBeGreaterThan(300);
    const ids = new Set<string>();
    for (const row of rows) {
      expect(ids.has(row.id), `duplicate id ${row.id}`).toBe(false);
      ids.add(row.id);
      expect(row.split === 'dev' ? dev.has(row.hand) : test.has(row.hand)).toBe(true);
      expect(existsSync(`data/testset/${row.image}`), `missing ${row.image}`).toBe(true);
    }
  });

  it('all Plate IV number images named in data/numbers/index.json exist', () => {
    const nums = JSON.parse(readFileSync('data/numbers/index.json', 'utf8')) as { file: string }[];
    expect(nums.length).toBe(71);
    for (const item of nums) {
      expect(existsSync(`data/numbers/${item.file}`), `missing data/numbers/${item.file}`).toBe(true);
      expect(
        existsSync(`public/media/numbers/${item.file}`),
        `missing public/media/numbers/${item.file}`,
      ).toBe(true);
    }
  });
  it('README proof totals and measured figures match data/results', () => {
    const readme = readFileSync('README.md', 'utf8');
    const ra = JSON.parse(readFileSync('data/results/reading-aid.json', 'utf8'));
    const ts = JSON.parse(readFileSync('data/results/testset.json', 'utf8'));
    const tr = JSON.parse(readFileSync('data/results/tracing.json', 'utf8'));
    const vis = JSON.parse(readFileSync('data/results/vision.json', 'utf8'));
    expect(readme).toContain(`${ra.dev.firstDictPct.toFixed(1)}%`);
    expect(readme).toContain(`${ra.testAll18.inShortListPct.toFixed(1)}%`);
    expect(readme).toContain(`${ra.all25.griersonFirstPct.toFixed(1)}%`);
    expect(readme).toContain(`${(ts.baselines['one-to-one'].test.average * 100).toFixed(2)}%`);
    expect(readme).toContain(`${tr.clean.top5Pct.toFixed(1)}%`);
    expect(readme).toContain(`${vis.xiiiTracing.top5Pct.toFixed(1)}%`);
    expect(readme).toContain(`${vis.spotting.top3Pct.toFixed(1)}%`);
    expect(existsSync('docs/screenshot.png')).toBe(true);
  });
});

describe('command-line interface', () => {
  beforeAll(() => {
    execFileSync(process.execPath, ['scripts/build-lib.mjs', '--quiet']);
  }, 30000);
  const runCli = (args: string[], input?: string) => {
    return execFileSync(process.execPath, ['bin/cli.js', ...args], { encoding: 'utf8', input });
  };

  it('reads words, respects --name, decodes numbers, refuses area without laggi, converts script', () => {
    const readOut = runCli(['read', 'लीखा', 'पकर', 'मे']);
    expect(readOut).toContain('लिखा');
    expect(readOut).toContain('पकड़');
    expect(readOut).toContain('में');
    expect(readOut).toContain('A reading aid, not a certified translation.');

    const nameOut = runCli(['read', '--name', 'रंजीत', '--json']);
    const nameJson = JSON.parse(nameOut);
    expect(nameJson.results[0].ranked).toBe(false);
    expect(nameJson.results[0].readings.length).toBe(1);

    const numOut = runCli(['number', 'land', 'S 1']);
    expect(numOut).toContain('1 kattha');
    expect(numOut).toContain('1 dhur');

    const areaOut = runCli(['area', '10-16-6', '--laggi', '8.25ft']);
    expect(areaOut).toContain('6.76 acres');
    expect(runCli(['area', '०-०-१', '--laggi', '6hath'])).toContain('<0.01 acres');
    expect(numOut).toContain('A reading aid, not a certified translation.');

    const wdOut = runCli(['weekday', '1880-06-22']);
    expect(wdOut).toContain('Tuesday');

    const convOut = runCli(['convert', '--to', 'devanagari', '--json'], '𑂧𑂸𑂔𑂰');
    expect(JSON.parse(convOut).text).toBe('मौजा');
  });
});
