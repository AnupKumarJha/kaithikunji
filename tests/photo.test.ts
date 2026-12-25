import { describe, expect, it } from 'vitest';
import {
  countUnread,
  doubtSummary,
  findPage,
  type Grey,
  type Mask,
  ownInk,
  parseTranscript,
  type Transcript,
  transcriptToText,
  type WordChoice,
  writingBands,
} from '../src/core/index.ts';

const picture = (width: number, height: number, at: (x: number, y: number) => number): Grey => {
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data[y * width + x] = at(x, y);
  return { width, height, data };
};
const none = { left: 0, top: 0, right: 0, bottom: 0 };

describe('finding the page in a photo', () => {
  // The lit side of the table (75) is as bright as the shaded side of the page, as in a real evening photograph.
  const onTable = picture(400, 300, (x, y) => {
    const light = 0.35 + (0.65 * x) / 400;
    const page = x >= 60 && x < 330 && y >= 45 && y < 270;
    const ink = page && y % 24 < 5 && x > 90 && x < 300 && x % 9 < 4;
    return Math.round((ink ? 60 : page ? 215 : 75) * light);
  });

  it('puts the frame just inside the page when the lamp stands on one side', () => {
    const e = findPage(onTable);
    expect(e.left).toBeGreaterThanOrEqual(15);
    expect(e.left).toBeLessThan(18.5);
    expect(e.right).toBeGreaterThanOrEqual(17.5);
    expect(e.right).toBeLessThan(21);
    expect(e.top).toBeGreaterThanOrEqual(15);
    expect(e.top).toBeLessThan(18.5);
    expect(e.bottom).toBeGreaterThanOrEqual(10);
    expect(e.bottom).toBeLessThan(13.5);
  });

  it('cuts nothing from a picture that is all paper, evenly lit or not', () => {
    expect(findPage(picture(300, 300, () => 220))).toEqual(none);
    expect(findPage(picture(300, 300, (x) => 60 + Math.round(x / 2)))).toEqual(none);
    expect(findPage(picture(300, 300, (x, y) => (y % 30 < 6 && x % 8 < 4 ? 30 : 225)))).toEqual(none);
    expect(findPage(picture(10, 10, () => 0))).toEqual(none);
  });

  it('drops bands of table and bare paper and keeps the written ones', () => {
    const grey = picture(200, 120, (_, y) => (y < 30 ? 25 : 210));
    const data = new Uint8Array(200 * 120);
    for (let y = 0; y < 30; y++) for (let x = 0; x < 200; x += 7) data[y * 200 + x] = 1;
    for (let y = 70; y < 80; y++) for (let x = 20; x < 180; x += 3) data[y * 200 + x] = 1;
    const bands = [
      { top: 0, bottom: 30 },
      { top: 35, bottom: 60 },
      { top: 65, bottom: 90 },
    ];
    expect(writingBands(bands, grey, { width: 200, height: 120, data })).toEqual([bands[2]]);
  });
});

describe('whose ink is whose', () => {
  const mask = (rows: string[]): Mask => ({
    width: rows[0]!.length,
    height: rows.length,
    data: Uint8Array.from(rows.join(''), (c) => (c === '#' ? 1 : 0)),
  });
  const paint = (m: Mask, out: Uint8Array) =>
    Array.from({ length: m.height }, (_, y) => [...out.slice(y * m.width, (y + 1) * m.width)].join(''));

  it('gives a letter that lies in two boxes to the word it stands closer to', () => {
    const m = mask(['##..##..##', '##..##..##']);
    const mine = { x: 0, y: 0, width: 7, height: 2 };
    const next = { x: 3, y: 0, width: 4, height: 2 };
    expect(paint(m, ownInk(m, mine))).toEqual(['1100110022', '1100110022']);
    expect(paint(m, ownInk(m, mine, [next]))).toEqual(['1100220022', '1100220022']);
  });

  it('divides words that share one head bar at the edge of the box', () => {
    const m = mask(['##########', '.#..#..#..']);
    const boxes = [
      { x: 0, y: 0, width: 5, height: 2 },
      { x: 5, y: 0, width: 5, height: 2 },
    ];
    expect(paint(m, ownInk(m, boxes[0]!, [boxes[1]!]))[0]).toBe('1111122222');
    expect(paint(m, ownInk(m, boxes[1]!, [boxes[0]!]))[0]).toBe('2222211111');
  });
});

describe('the headline over a reading', () => {
  const word: WordChoice = { written: 'दीन', mode: 'word', chosen: 'दिन', unsure: false };
  const paper = (...lines: WordChoice[][]): Transcript => ({
    version: 1,
    title: '',
    tilt: 0,
    block: { x: 0, y: 0, width: 100, height: 100 },
    lines: lines.map((words, i) => ({ top: i * 10, bottom: i * 10 + 9, words, done: false })),
  });

  it('never says 0 doubts while a line is unread', () => {
    const empty: WordChoice = { ...word, written: '', chosen: null };
    for (const t of [paper([], []), paper([word], []), paper([word], [empty])]) {
      expect(countUnread(t)).toBeGreaterThan(0);
      for (const lang of ['hi', 'en'] as const) {
        expect(doubtSummary(t, lang)).toMatch(/पढ़ी नहीं|not been read|None of/);
        expect(transcriptToText(t, lang)).toContain(doubtSummary(t, lang));
      }
    }
    expect(doubtSummary(paper([], []), 'hi')).not.toContain('शक');
    expect(transcriptToText(paper([word], []), 'hi')).toContain('अभी पढ़ना बाक़ी है');
  });

  it('counts doubts alone only when every line has been started', () => {
    expect(doubtSummary(paper([word]), 'en')).toBe('This reading has 0 doubts.');
    expect(doubtSummary(paper([{ ...word, chosen: null }]), 'hi')).toBe('इस पढ़ाई में 1 शक हैं।');
  });

  it('survives saving and opening', () => {
    const t = paper([word], []);
    const back = parseTranscript(JSON.stringify({ ...t, summary: doubtSummary(t, 'hi') }));
    expect('transcript' in back && countUnread(back.transcript)).toBe(1);
  });
});
