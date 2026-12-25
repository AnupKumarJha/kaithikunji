import { render } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import lettersIndex from '../../data/letters/index.json';
import xiiiLens from '../../data/plates/XIII.lens.json';
import practiceBundle from '../../data/practice/items.json';
import { type Mark, markAnswer, RULES } from '../core/index.ts';
import { Doubts, Draft } from './Evidence.tsx';
import './bahi.css';
import { T, useLang } from './i18n.ts';
import { Layout } from './Layout.tsx';

type Level = 'word' | 'letter' | 'line';

const RULE_BY_ID = new Map(RULES.map((r) => [r.id, r]));

// Curated word items from Plate XIII (starting with easy clear words)
const WORD_ITEMS = xiiiLens.lines
  .flatMap((ln) =>
    ln.words
      .filter((w) => [...w.written].length >= 2 && !/[०-९0-9]/.test(w.written))
      .map((w) => ({
        id: `${ln.id}-${w.w}`,
        lineId: ln.id,
        doubts: w.doubts,
        written: w.written,
        printed: w.normal.replace(/[.,-]$/g, ''),
        modern: w.modern,
        roman: w.roman,
        x: w.x,
        y: w.y,
        width: w.width,
        height: w.height,
      })),
  )
  // Put दीन (Line 6, easy 2-letter word) first, followed by खेत, घाश, नाम, लीखा, मनेर, पटना, बदमाश...
  .sort((a, b) => {
    const priority = ['दीन', 'खेत', 'घाश', 'नाम', 'लीखा', 'पटना', 'मनेर', 'जीला', 'बदमाश', 'वाशते'];
    const pa = priority.indexOf(a.written);
    const pb = priority.indexOf(b.written);
    if (pa >= 0 && pb >= 0) return pa - pb;
    if (pa >= 0) return -1;
    if (pb >= 0) return 1;
    return 0;
  });

const LETTER_ITEMS = lettersIndex.filter(
  (x) =>
    x.sprite &&
    x.style !== 'print' &&
    [...x.devanagari.normalize('NFC')].length === 1 &&
    x.devanagari >= 'अ' &&
    x.devanagari <= 'ह',
);

const QUICK_KEYS = [
  'क',
  'ख',
  'ग',
  'घ',
  'च',
  'छ',
  'ज',
  'झ',
  'ट',
  'ठ',
  'ड',
  'ढ',
  'त',
  'थ',
  'द',
  'ध',
  'न',
  'प',
  'फ',
  'ब',
  'भ',
  'म',
  'य',
  'र',
  'ल',
  'व',
  'श',
  'स',
  'ह',
  'ड़',
  'ढ़',
  'अ',
  'आ',
  'इ',
  'ई',
  'उ',
  'ऊ',
  'ए',
  'ऐ',
  'ओ',
  'औ',
  'ा',
  'ि',
  'ी',
  'ु',
  'ू',
  'े',
  'ै',
  'ो',
  'ौ',
  'ं',
  '्',
];

function PracticeApp() {
  const [lang, toggleLang] = useLang();
  const [level, setLevel] = useState<Level>('word');
  const [queue, setQueue] = useState<number[]>(() => WORD_ITEMS.map((_, i) => i));
  const [pos, setPos] = useState(0);
  const [answer, setAnswer] = useState('');
  const [checked, setChecked] = useState<{ marks: Mark[]; right: number; of: number } | null>(null);
  const [letterPick, setLetterPick] = useState<string | null>(null);
  const [score, setScore] = useState<{ right: number; total: number }>(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('kk-practice-score') ?? 'null');
      if (saved && typeof saved.right === 'number' && typeof saved.total === 'number') return saved;
    } catch {
      // Ignore
    }
    return { right: 0, total: 0 };
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('kk-practice-score', JSON.stringify(score));
    } catch {
      // Ignore
    }
  }, [score]);

  const switchLevel = (next: Level) => {
    setLevel(next);
    setPos(0);
    setAnswer('');
    setChecked(null);
    setLetterPick(null);
    if (next === 'word') setQueue(WORD_ITEMS.map((_, i) => i));
    else if (next === 'letter') setQueue(LETTER_ITEMS.map((_, i) => i));
    else setQueue(practiceBundle.lines.map((_, i) => i));
  };

  const curIdx = queue[pos % queue.length] ?? 0;
  const wordItem = WORD_ITEMS[curIdx % WORD_ITEMS.length]!;
  const letterItem = LETTER_ITEMS[curIdx % LETTER_ITEMS.length]!;
  const lineItem = practiceBundle.lines[curIdx % practiceBundle.lines.length]!;

  // Deterministic 4 choices for letter multiple-choice
  const letterChoices = useMemo(() => {
    const target = letterItem.devanagari;
    const pool = [...new Set(LETTER_ITEMS.map((x) => x.devanagari))].filter((c) => c !== target);
    const picked = [target];
    let s = (curIdx + 17) * 31;
    while (picked.length < 4 && pool.length > 0) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const choice = pool.splice(s % pool.length, 1)[0]!;
      picked.push(choice);
    }
    return picked.sort((a, b) => (a < b ? -1 : 1));
  }, [curIdx, letterItem]);

  const submitText = () => {
    if (checked || !answer.trim()) return;
    const writtenTarget = level === 'word' ? wordItem.written : lineItem.written;
    const printedTarget = level === 'word' ? wordItem.printed : lineItem.normal;
    const doubts = level === 'word' ? wordItem.doubts : lineItem.doubts;
    // A recorded alternative cannot fairly be marked wrong.
    const accepted = doubts.some((d) =>
      d.could_be.some((alt) => {
        const parts = writtenTarget.split(' ');
        const idx = level === 'word' ? 0 : d.word - 1;
        if (!parts[idx]?.includes(d.written)) return false;
        parts[idx] = parts[idx]!.replace(d.written, alt);
        return parts.join(' ').normalize() === answer.trim().normalize();
      }),
    );
    const res = markAnswer(answer, accepted ? answer : writtenTarget, printedTarget);
    setChecked(res);
    const ok = res.of > 0 && res.right === res.of && res.marks.every((m) => m.verdict !== 'extra');
    setScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 }));
    if (!ok) {
      // Re-queue missed item a few slots later in the same session (spec §9.5)
      setQueue((q) => {
        const next = [...q];
        next.splice(Math.min(next.length, pos + 4), 0, curIdx);
        return next;
      });
    }
  };

  const pickLetter = (choice: string) => {
    if (letterPick) return;
    setLetterPick(choice);
    const ok = choice === letterItem.devanagari;
    setScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 }));
    if (!ok) {
      setQueue((q) => {
        const next = [...q];
        next.splice(Math.min(next.length, pos + 3), 0, curIdx);
        return next;
      });
    }
  };

  const nextItem = () => {
    setPos((p) => p + 1);
    setAnswer('');
    setChecked(null);
    setLetterPick(null);
  };

  return (
    <Layout page="practice" lang={lang} onToggleLang={toggleLang}>
      <div class="leaf leaf-narrow">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: '12px',
          }}
        >
          <h1 class="page-title">
            {lang === 'hi' ? 'अभ्यास — असली 1880 पन्नों पर' : 'Practice on real 1880 plates'}
          </h1>
          <div class="tabular note-text" style={{ fontSize: '18px' }}>
            {lang === 'hi' ? `${score.total} में ${score.right} सही` : `${score.right} of ${score.total} right`}
          </div>
        </div>
        <Draft lang={lang} />
        <p class="body-copy">
          {lang === 'hi'
            ? '1881 की किताब के असली अक्षर, शब्द और पंक्तियाँ पढ़िए। अगर आपने वही लिखा जो काग़ज़ पर लिखा है (जैसे “दीन”) और किताब आधुनिक रूप (“दिन”) छापती है, तो वह सही माना जाता है।'
            : 'Read real letters, words and lines from the 1881 handbook. Typing what the scribe wrote (such as “दीन” where 1881 prints “दिन”) is counted right.'}
        </p>

        <div class="tabs" role="tablist" aria-label={lang === 'hi' ? 'अभ्यास स्तर' : 'Practice level'}>
          {(
            [
              ['word', 'शब्द', 'Word'],
              ['letter', 'अक्षर', 'Letter'],
              ['line', 'पंक्ति', 'Line'],
            ] as const
          ).map(([k, hi, en]) => (
            <button
              key={k}
              type="button"
              role="tab"
              class="tab-btn"
              aria-selected={level === k}
              onClick={() => switchLevel(k)}
            >
              {lang === 'hi' ? hi : en}
            </button>
          ))}
        </div>

        {/* LETTER LEVEL */}
        {level === 'letter' && (
          <section>
            <p class="note-text" style={{ marginTop: 0 }}>
              {lang === 'hi'
                ? `यह कौन-सा अक्षर है? (${letterItem.style}, ${letterItem.source})`
                : `Which letter is this? (${letterItem.style}, ${letterItem.source})`}
            </p>
            <div
              style={{
                width: '108px',
                height: '108px',
                margin: '12px 0 20px',
                background: 'var(--ink)',
                WebkitMask: `url(./media/letters/${letterItem.sprite.sheet}) ${-(letterItem.sprite.x * 1.5)}px ${-(letterItem.sprite.y * 1.5)}px / auto no-repeat`,
                mask: `url(./media/letters/${letterItem.sprite.sheet}) ${-(letterItem.sprite.x * 1.5)}px ${-(letterItem.sprite.y * 1.5)}px / auto no-repeat`,
                WebkitMaskSize: `${16 * 72 * 1.5}px auto`,
                maskSize: `${16 * 72 * 1.5}px auto`,
              }}
              role="img"
              aria-label={lang === 'hi' ? 'कैथी अक्षर का नमूना' : 'Kaithi letter sample'}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
              {letterChoices.map((ch) => {
                const chosen = letterPick === ch;
                const isRight = ch === letterItem.devanagari;
                return (
                  <button
                    key={ch}
                    type="button"
                    class="btn-plain"
                    disabled={Boolean(letterPick)}
                    onClick={() => pickLetter(ch)}
                    style={{
                      minWidth: '72px',
                      minHeight: '64px',
                      fontFamily: 'var(--font-display)',
                      fontSize: '30px',
                      fontWeight: 400,
                      borderColor:
                        letterPick && isRight ? 'var(--stamp)' : chosen ? 'var(--rule-strong)' : undefined,
                      background: letterPick && isRight ? 'var(--stamp-tint)' : undefined,
                    }}
                  >
                    {ch}
                  </button>
                );
              })}
            </div>
            {letterPick && (
              <div class="rule-top" style={{ marginTop: '18px' }}>
                <p style={{ margin: '0 0 10px', fontWeight: 600 }}>
                  {letterPick === letterItem.devanagari
                    ? lang === 'hi'
                      ? `सही — यह “${letterItem.devanagari}” (${letterItem.roman}) है।`
                      : `Right — this is “${letterItem.devanagari}” (${letterItem.roman}).`
                    : lang === 'hi'
                      ? `ग़लत — यह “${letterItem.devanagari}” (${letterItem.roman}) है। यह अक्षर आगे फिर आएगा।`
                      : `Wrong — this is “${letterItem.devanagari}” (${letterItem.roman}). It will come back later in this session.`}
                </p>
                <button type="button" class="btn" onClick={nextItem}>
                  {lang === 'hi' ? 'अगला अक्षर →' : 'Next letter →'}
                </button>
              </div>
            )}
          </section>
        )}

        {/* WORD OR LINE LEVEL */}
        {(level === 'word' || level === 'line') && (
          <section>
            <p class="note-text" style={{ marginTop: 0 }}>
              {level === 'word'
                ? lang === 'hi'
                  ? `प्लेट XIII (${wordItem.lineId}) का शब्द — जो दिखता है वह हिंदी में लिखिए:`
                  : `Word from Plate XIII (${wordItem.lineId}) — type what you read in Devanagari:`
                : lang === 'hi'
                  ? `प्लेट ${lineItem.plate}, पंक्ति ${lineItem.n} (${lineItem.id}) — पूरी पंक्ति पढ़कर लिखिए:`
                  : `Plate ${lineItem.plate}, line ${lineItem.n} (${lineItem.id}) — type what you read:`}
            </p>

            {/* Ink display */}
            {level === 'word' ? (
              <div
                style={{
                  height: '92px',
                  width: `${Math.min(380, Math.max(120, Math.round((wordItem.width / wordItem.height) * 92)))}px`,
                  overflow: 'hidden',
                  position: 'relative',
                  margin: '12px 0 18px',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    left: `${-Math.round((wordItem.x * 92) / wordItem.height)}px`,
                    top: `${-Math.round((wordItem.y * 92) / wordItem.height)}px`,
                    width: `${Math.round((xiiiLens.width * 92) / wordItem.height)}px`,
                    height: `${Math.round((xiiiLens.height * 92) / wordItem.height)}px`,
                    background: 'var(--ink)',
                    WebkitMask: 'url(./media/ink/XIII-2336.webp) 0 0 / 100% 100% no-repeat',
                    mask: 'url(./media/ink/XIII-2336.webp) 0 0 / 100% 100% no-repeat',
                  }}
                />
              </div>
            ) : (
              <div style={{ overflowX: 'auto', maxWidth: '100%', margin: '12px 0 18px' }}>
                <div
                  style={{
                    width: `${lineItem.width}px`,
                    height: `${lineItem.height}px`,
                    background: 'var(--ink)',
                    WebkitMask: `url(./media/practice/${lineItem.id}.webp) 0 0 / 100% 100% no-repeat`,
                    mask: `url(./media/practice/${lineItem.id}.webp) 0 0 / 100% 100% no-repeat`,
                  }}
                  role="img"
                  aria-label={`Line ${lineItem.id}`}
                />
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitText();
              }}
              style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}
            >
              <label htmlFor="practice-ans" class="skip-link">
                {lang === 'hi' ? 'आपका उत्तर' : 'Your answer'}
              </label>
              <input
                id="practice-ans"
                maxLength={500}
                disabled={!!checked}
                class="field-input"
                style={{
                  flex: '1 1 240px',
                  maxWidth: '460px',
                  fontSize: '22px',
                  fontFamily: 'var(--font-display)',
                }}
                placeholder={lang === 'hi' ? 'देवनागरी में लिखिए…' : 'Type in Devanagari…'}
                value={answer}
                onInput={(e) => setAnswer((e.target as HTMLInputElement).value)}
              />
              <button disabled={!!checked} type="submit" class="btn">
                {lang === 'hi' ? 'जाँचिए' : 'Check'}
              </button>
              <button type="button" class="btn btn-secondary" onClick={nextItem}>
                {lang === 'hi' ? 'अगला →' : 'Skip / Next →'}
              </button>
            </form>

            {/* Quick Devanagari letter picker for phones without Hindi keyboard */}
            <details style={{ marginTop: '12px' }}>
              <summary
                style={{
                  cursor: 'pointer',
                  color: 'var(--stamp)',
                  fontWeight: 600,
                  minHeight: '44px',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                {lang === 'hi' ? 'हिंदी कीबोर्ड नहीं है? यहाँ से अक्षर चुनिए' : 'No Hindi keyboard? Tap letters here'}
              </summary>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', paddingTop: '8px' }}>
                {QUICK_KEYS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    disabled={!!checked}
                    class="btn-plain"
                    style={{
                      minWidth: '44px',
                      minHeight: '44px',
                      padding: '4px',
                      fontSize: '20px',
                      fontFamily: 'var(--font-display)',
                      fontWeight: 400,
                    }}
                    onClick={() => {
                      if (!checked) setAnswer((a) => a + k);
                    }}
                  >
                    {k}
                  </button>
                ))}
                {level === 'line' && (
                  <button
                    type="button"
                    disabled={!!checked}
                    class="btn-plain"
                    style={{ minHeight: '44px' }}
                    onClick={() => {
                      if (!checked) setAnswer((a) => `${a} `);
                    }}
                  >
                    {lang === 'hi' ? 'जगह' : 'Space'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={!!checked}
                  class="btn-plain"
                  style={{ minHeight: '44px' }}
                  onClick={() => {
                    if (!checked) setAnswer((a) => [...a].slice(0, -1).join(''));
                  }}
                >
                  ⌫
                </button>
              </div>
            </details>

            {/* Instant letter-by-letter feedback */}
            {checked && (
              <div class="rule-top" style={{ marginTop: '18px' }} aria-live="polite">
                <p style={{ margin: '0 0 8px', fontWeight: 600 }}>
                  {lang === 'hi'
                    ? `${checked.of} में ${checked.right} अक्षर सही।`
                    : `${checked.right} of ${checked.of} letters right.`}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                  {checked.marks.map((m, idx) => (
                    <span
                      key={idx}
                      style={{
                        padding: '6px 10px',
                        borderBottom:
                          m.verdict === 'right'
                            ? '3px solid var(--ink)'
                            : m.verdict === 'spelling'
                              ? '3px solid var(--doubt)'
                              : '3px solid var(--rule-strong)',
                        background: m.verdict === 'spelling' ? 'var(--doubt-tint)' : 'transparent',
                      }}
                    >
                      <span
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontSize: '24px',
                          textDecoration:
                            m.verdict === 'wrong' || m.verdict === 'extra' ? 'line-through' : 'none',
                        }}
                      >
                        {m.letter || '∅'}
                      </span>{' '}
                      <span class="note-text" style={{ fontSize: '14px' }}>
                        {m.verdict === 'right'
                          ? lang === 'hi'
                            ? '✓ सही'
                            : '✓ Right'
                          : m.verdict === 'spelling'
                            ? lang === 'hi'
                              ? `वर्तनी का फ़र्क (${m.expected})`
                              : `Spelling diff (${m.expected})`
                            : m.verdict === 'missing'
                              ? lang === 'hi'
                                ? `छूटा: ${m.expected}`
                                : `Missing: ${m.expected}`
                              : lang === 'hi'
                                ? `ग़लत (${m.expected || 'अतिरिक्त'})`
                                : `Wrong (${m.expected || 'extra'})`}
                      </span>
                    </span>
                  ))}
                </div>
                <p class="note-text" style={{ margin: '0 0 6px' }}>
                  <Doubts lang={lang} items={level === 'word' ? wordItem.doubts : lineItem.doubts} />{' '}
                  <strong>{T.asWritten[lang]}:</strong>{' '}
                  {level === 'word' ? wordItem.written : lineItem.written} ·{' '}
                  <strong>
                    {lang === 'hi' ? '1881 के रोमन पाठ से देवनागरी में' : 'Converted from 1881 Roman text'}:
                  </strong>{' '}
                  {level === 'word'
                    ? `${wordItem.printed} (${wordItem.roman})`
                    : `${lineItem.normal} (${lineItem.roman})`}
                </p>
                {checked.marks.some((m) => m.rule) && (
                  <p class="note-text" style={{ margin: '0 0 10px' }}>
                    {checked.marks
                      .filter((m) => m.rule)
                      .map((m) => {
                        const r = m.rule ? RULE_BY_ID.get(m.rule) : null;
                        return r ? `${r.id}: ${r.reason[lang]}` : '';
                      })
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
                <button type="button" class="btn" onClick={nextItem}>
                  {lang === 'hi' ? 'अगला सवाल →' : 'Next question →'}
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </Layout>
  );
}

render(<PracticeApp />, document.getElementById('app') as HTMLElement);
