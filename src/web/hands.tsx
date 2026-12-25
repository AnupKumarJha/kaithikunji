import { render } from 'preact';
import { useState } from 'preact/hooks';
import fiveHands from '../../data/plates/five-hands.json';
import { Doubts, Draft } from './Evidence.tsx';
import './bahi.css';
import { T, useLang } from './i18n.ts';
import { Layout } from './Layout.tsx';
import { WrongModal } from './WrongModal.tsx';

const HAND_ORDER = ['V', 'VIa', 'VIb', 'VIIa', 'VIIb'] as const;
type HandKey = (typeof HAND_ORDER)[number];

const HAND_LABELS: Record<HandKey, { hi: string; en: string }> = {
  V: { hi: 'पहला हाथ', en: 'First hand' },
  VIa: { hi: 'दूसरा हाथ', en: 'Second hand' },
  VIb: { hi: 'तीसरा हाथ', en: 'Third hand' },
  VIIa: { hi: 'चौथा हाथ', en: 'Fourth hand' },
  VIIb: { hi: 'पाँचवाँ हाथ', en: 'Fifth hand' },
};

function FiveHandsApp() {
  const [lang, toggleLang] = useLang();
  const defaultIdx = Math.max(
    0,
    fiveHands.words.findIndex((w) => w.n === fiveHands.defaultWord),
  );
  const [wordIdx, setWordIdx] = useState(defaultIdx);
  const [showAllWords, setShowAllWords] = useState(false);
  const [expandedHand, setExpandedHand] = useState<HandKey | null>(null);
  const [wrongTarget, setWrongTarget] = useState<{ lineId: string; text: string } | null>(null);

  const word = fiveHands.words[wordIdx] ?? fiveHands.words[0]!;
  const visibleWords = showAllWords ? fiveHands.words : fiveHands.words.slice(0, 7);

  return (
    <Layout page="hands" lang={lang} onToggleLang={toggleLang}>
      <div class="leaf leaf-narrow">
        <h1 class="page-title">
          {lang === 'hi' ? 'पाँच लिखावटें — एक ही अर्ज़ी, पाँच लेखक' : 'Five hands — one petition by five scribes'}
        </h1>
        <p class="body-copy">
          {lang === 'hi'
            ? '1880 की एक ही अर्ज़ी को मगही क्षेत्र के पाँच अलग-अलग लेखकों ने लिखा (ग्रियर्सन 1881, प्लेट V, VI और VII)। कोई शब्द चुनिए और पाँचों हाथों में उसकी शक्ल देखिए।'
            : 'Five different Magahi scribes wrote the same 1880 Patna petition (Grierson 1881, Plates V, VI and VII). Choose any word to compare all five hands side by side.'}
        </p>

        <Draft lang={lang} />
        {/* Word selector: opening sentence visible immediately, expandable to all 116 words */}
        <fieldset
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '6px 8px',
            margin: '0 0 10px',
            padding: 0,
            border: 0,
          }}
          aria-label={lang === 'hi' ? 'शब्द चुनिए' : 'Choose a word'}
        >
          {visibleWords.map((w, idx) => {
            const active = idx === wordIdx;
            return (
              <button
                key={w.n}
                type="button"
                class={`btn-plain${active ? ' active' : ''}`}
                aria-pressed={active}
                onClick={() => {
                  setWordIdx(idx);
                  setExpandedHand(null);
                }}
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '20px',
                  fontWeight: 400,
                  padding: '6px 12px',
                  borderColor: active ? 'var(--stamp)' : w.differs ? 'var(--rule-strong)' : 'var(--rule)',
                }}
              >
                {w.normal.replace(/[,.;।]$/, '')}
              </button>
            );
          })}
        </fieldset>
        <button type="button" class="btn-link" onClick={() => setShowAllWords((v) => !v)}>
          {showAllWords
            ? lang === 'hi'
              ? 'केवल पहला वाक्य दिखाइए'
              : 'Show opening sentence only'
            : lang === 'hi'
              ? `पूरी अर्ज़ी के सभी ${fiveHands.words.length} शब्द दिखाइए`
              : `Show all ${fiveHands.words.length} words of the petition`}
        </button>

        <div class="rule-top" style={{ marginTop: '14px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '8px 18px' }}>
            <h2 class="reading-large" style={{ margin: 0 }}>
              {word.normal}
            </h2>
            <span class="note-text">
              1881: <strong>{word.roman}</strong> (
              {lang === 'hi'
                ? `शब्द ${word.n} / ${fiveHands.words.length}`
                : `Word ${word.n} of ${fiveHands.words.length}`}
              )
            </span>
          </div>
          <p class="note-text" style={{ margin: '4px 0 0' }}>
            {lang === 'hi'
              ? 'किसी भी पट्टी पर टैप कीजिए — वह शब्द अपनी पूरी पंक्ति में दिखेगा। (एआई ने लिखावट पढ़कर 1881 के पाठ से मिलाया है।)'
              : 'Tap any strip to see that word in its full line. (Written-letter layer was drafted by AI readers against the 1881 text.)'}
          </p>
        </div>

        {/* Five full-width ink strips */}
        <div style={{ marginTop: '10px' }}>
          {HAND_ORDER.flatMap((hand) => {
            const handData = fiveHands.hands[hand];
            const occs = word.occurrences.filter((o) => o.hand === hand);
            // A word can cross a line break. Keep both images and both correction targets.
            return (occs.length ? occs : [undefined]).map((first, part) => {
              const isExpanded = expandedHand === hand;
              const lineInfo = first ? handData.lines.find((l) => l.id === first.line) : null;

              // Compute cropped ink view tightly bounded to the word box so neighbouring lines stay clean
              const stripH = 100;
              const boxH = Math.max(24, first ? first.box.h : 40);
              const cropScale = first
                ? Math.min(1.65, (stripH - 12) / boxH, 234 / Math.max(1, first.box.w))
                : 1;
              const clipH = Math.min(stripH, Math.round(boxH * cropScale + 6));
              const viewW = first ? Math.min(340, Math.max(84, Math.round(first.box.w * cropScale + 12))) : 0;

              return (
                <div
                  key={hand + (first?.line ?? 'missing')}
                  style={{
                    borderBottom: '1.5px solid var(--rule)',
                    padding: '14px 0',
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 24px', alignItems: 'center' }}>
                    <div style={{ minWidth: '170px', flex: '0 0 185px' }}>
                      <div style={{ fontWeight: 600, fontSize: '18px' }}>
                        {HAND_LABELS[hand][lang]}{' '}
                        <span class="note-text" style={{ fontWeight: 400 }}>
                          ({lang === 'hi' ? `प्लेट ${hand}` : `Plate ${hand}`})
                        </span>
                      </div>
                      {first ? (
                        <div class="note-text" style={{ marginTop: '2px' }}>
                          {T.asWritten[lang]}:{' '}
                          <strong
                            style={{
                              color: 'var(--ink)',
                              fontFamily: 'var(--font-display)',
                              fontSize: '20px',
                              fontWeight: 400,
                            }}
                          >
                            {first.written} {occs.length > 1 && `(${part + 1}/${occs.length})`}
                          </strong>
                          {first.doubts.length > 0 && (
                            <div style={{ marginTop: '2px' }}>
                              <Doubts items={first.doubts} lang={lang} />
                            </div>
                          )}
                        </div>
                      ) : (
                        <div class="doubt-label" style={{ fontSize: '16px', marginTop: '2px' }}>
                          {lang === 'hi' ? 'इस हाथ ने यह शब्द नहीं लिखा।' : 'This scribe omitted this word.'}
                        </div>
                      )}
                    </div>

                    {first && (
                      <button
                        type="button"
                        onClick={() => setExpandedHand(isExpanded ? null : hand)}
                        aria-expanded={isExpanded}
                        style={{
                          background: 'transparent',
                          border: '1px solid transparent',
                          padding: '4px',
                          cursor: 'pointer',
                          textAlign: 'left',
                          flex: '1 1 220px',
                          minHeight: `${stripH}px`,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <div
                          style={{
                            position: 'relative',
                            width: `${viewW}px`,
                            maxWidth: '100%',
                            height: `${clipH}px`,
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              position: 'absolute',
                              left: `${Math.round(-first.box.x * cropScale + 6)}px`,
                              top: `${Math.round(-first.box.y * cropScale + 3)}px`,
                              width: `${Math.round(handData.width * cropScale)}px`,
                              height: `${Math.round(handData.height * cropScale)}px`,
                              background: 'var(--ink)',
                              WebkitMask: `url(./media/hands/${hand}.webp) 0 0 / 100% 100% no-repeat`,
                              mask: `url(./media/hands/${hand}.webp) 0 0 / 100% 100% no-repeat`,
                            }}
                          />
                        </div>
                        <span class="note-text" style={{ fontSize: '16px' }}>
                          {isExpanded
                            ? lang === 'hi'
                              ? 'पंक्ति छुपाइए'
                              : 'Hide line'
                            : lang === 'hi'
                              ? 'पंक्ति में देखिए'
                              : 'See in line'}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Expanded full line context */}
                  {isExpanded && first && lineInfo && (
                    <div
                      style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px dashed var(--rule)' }}
                    >
                      <div style={{ overflowX: 'auto', maxWidth: '100%', paddingBottom: '6px' }}>
                        {(() => {
                          const lh = 92;
                          const ls = lh / Math.max(36, lineInfo.box.h);
                          const lw = Math.round(lineInfo.box.w * ls + 24);
                          return (
                            <div
                              style={{
                                position: 'relative',
                                width: `${lw}px`,
                                height: `${lh + 12}px`,
                                overflow: 'hidden',
                              }}
                            >
                              <div
                                style={{
                                  position: 'absolute',
                                  left: `${Math.round(-lineInfo.box.x * ls + 12)}px`,
                                  top: `${Math.round(-lineInfo.box.y * ls + 6)}px`,
                                  width: `${Math.round(handData.width * ls)}px`,
                                  height: `${Math.round(handData.height * ls)}px`,
                                  background: 'var(--ink)',
                                  WebkitMask: `url(./media/hands/${hand}.webp) 0 0 / 100% 100% no-repeat`,
                                  mask: `url(./media/hands/${hand}.webp) 0 0 / 100% 100% no-repeat`,
                                }}
                              />
                              <div
                                style={{
                                  position: 'absolute',
                                  left: `${Math.round((first.box.x - lineInfo.box.x) * ls + 12)}px`,
                                  top: `${Math.round((first.box.y - lineInfo.box.y) * ls + 6)}px`,
                                  width: `${Math.round(first.box.w * ls)}px`,
                                  height: `${Math.round(first.box.h * ls)}px`,
                                  border: '2px solid var(--stamp)',
                                  pointerEvents: 'none',
                                }}
                              />
                            </div>
                          );
                        })()}
                      </div>
                      <p style={{ margin: '6px 0 2px', fontFamily: 'var(--font-display)', fontSize: '20px' }}>
                        {lineInfo.written} <Doubts items={lineInfo.doubts} lang={lang} />
                      </p>
                      <p class="note-text" style={{ margin: 0 }}>
                        {lineInfo.id}{' '}
                        {lineInfo.roman_source === 'assembled'
                          ? lang === 'hi'
                            ? '(छपे शब्दों से जोड़ा गया)'
                            : '(assembled from print)'
                          : ''}
                        : {lineInfo.roman}{' '}
                        <button
                          type="button"
                          class="btn-link"
                          style={{ minHeight: '44px', padding: '0 6px' }}
                          onClick={() =>
                            setWrongTarget({ lineId: lineInfo.id, text: `${first.written} (${word.normal})` })
                          }
                        >
                          {T.wrong[lang]}
                        </button>
                      </p>
                    </div>
                  )}
                </div>
              );
            });
          })}
        </div>

        {/* Previous / Next word controls in thumb reach */}
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginTop: '22px' }}>
          <button
            type="button"
            class="btn btn-secondary"
            disabled={wordIdx <= 0}
            onClick={() => {
              setWordIdx((i) => Math.max(0, i - 1));
              setExpandedHand(null);
            }}
          >
            {lang === 'hi' ? '← पिछला शब्द' : '← Previous word'}
          </button>
          <button
            type="button"
            class="btn"
            disabled={wordIdx >= fiveHands.words.length - 1}
            onClick={() => {
              setWordIdx((i) => Math.min(fiveHands.words.length - 1, i + 1));
              setExpandedHand(null);
            }}
          >
            {lang === 'hi' ? 'अगला शब्द →' : 'Next word →'}
          </button>
        </div>

        {wrongTarget && (
          <WrongModal
            lineId={wrongTarget.lineId}
            currentText={wrongTarget.text}
            lang={lang}
            onClose={() => setWrongTarget(null)}
          />
        )}
      </div>
    </Layout>
  );
}

render(<FiveHandsApp />, document.getElementById('app') as HTMLElement);
