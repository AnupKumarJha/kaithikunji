import { render } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import xiiiLens from '../../data/plates/XIII.lens.json';
import {
  type Box,
  describePage,
  devanagariToKaithi,
  findAgain,
  type Lexicon,
  type PageShapes,
  RULES,
  type RuleId,
  readWord,
  type WordResult,
} from '../core/index.ts';
import { loadLexicon } from '../data/lexicon.ts';
import './bahi.css';
import { type Lang, T, useLang } from './i18n.ts';
import { Layout } from './Layout.tsx';
import { LedgerRules } from './LedgerRules.tsx';
import { WrongModal } from './WrongModal.tsx';

const RULE_BY_ID = new Map(RULES.map((r) => [r.id, r]));
const SHEET_W = xiiiLens.width; // 2336
const SHEET_H = xiiiLens.height; // 1703

interface SpotHit {
  box: Box;
  likeness: number;
}

/** Lazy-loads Noto Sans Kaithi only when Kaithi Unicode text is actually displayed. */
let kaithiFontLoaded = false;
function ensureKaithiFont() {
  if (kaithiFontLoaded) return;
  kaithiFontLoaded = true;
  import('@fontsource/noto-sans-kaithi/kaithi-400.css').catch(() => {});
}

function SheetApp() {
  const [lang, toggleLang] = useLang();
  const sheetRef = useRef<HTMLDivElement>(null);
  const [sheetPxW, setSheetPxW] = useState(960);

  // Start resting on line 4 (index 3), centered on "बदमाशी" (word index 6)
  const initialLine = xiiiLens.lines[3]!;
  const initialWord = initialLine.words[6]!;
  const [cursor, setCursor] = useState({
    lineIdx: 3,
    wordIdx: 6,
    sheetX: initialWord.x + initialWord.width * 0.56,
  });

  const [selectedWord, setSelectedWord] = useState<{ lineIdx: number; wordIdx: number } | null>(null);
  const [lexicon, setLexicon] = useState<Lexicon | null>(null);
  const [showAllReadings, setShowAllReadings] = useState(false);
  const [spotHits, setSpotHits] = useState<SpotHit[] | null>(null);
  const [spotting, setSpotting] = useState(false);
  const pageShapesRef = useRef<PageShapes | null>(null);
  const [wrongTarget, setWrongTarget] = useState<{ lineId: string; text: string } | null>(null);
  const draggingRef = useRef(false);
  const touchStartRef = useRef<{ x: number; y: number; active: boolean } | null>(null);

  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    const measure = () => setSheetPxW(el.clientWidth || 328);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load lexicon when a word is inspected
  useEffect(() => {
    if (!selectedWord) return;
    ensureKaithiFont();
    if (!lexicon) loadLexicon().then(setLexicon);
  }, [selectedWord, lexicon]);

  const activeLine = xiiiLens.lines[cursor.lineIdx] ?? xiiiLens.lines[3]!;
  const activeWord = activeLine.words[cursor.wordIdx] ?? activeLine.words[0]!;

  // Compute non-overlapping word label positions in sheet coordinates for the active line
  const placedWords = useMemo(() => {
    const out: { text: string; cx: number; cy: number; fontSize: number; idx: number }[] = [];
    let prevRight = -1e9;
    const cy = (activeLine.y0 + activeLine.y1) / 2;
    for (let i = 0; i < activeLine.words.length; i++) {
      const w = activeLine.words[i]!;
      const estCharW = 54;
      const baseW = Math.max(1, [...w.modern].length) * estCharW;
      const k = Math.max(0.8, Math.min(1, (w.width * 1.02) / baseW));
      const fontSize = Math.round(104 * k);
      const halfW = (baseW * k) / 2;
      const desiredCx = w.x + w.width / 2;
      const cx = Math.max(desiredCx, prevRight + halfW + 26);
      prevRight = cx + halfW;
      out.push({ text: w.modern, cx, cy, fontSize, idx: i });
    }
    const last = out.at(-1);
    if (last) {
      const over = Math.max(0, last.cx + 120 - SHEET_W);
      if (over > 0 && out.length > 1) {
        out.forEach((item, j) => {
          item.cx -= (over * j) / (out.length - 1);
        });
      }
    }
    return out;
  }, [activeLine]);

  const moveGlassToClient = (clientX: number, clientY: number, isTouch: boolean) => {
    const el = sheetRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = rect.width / SHEET_W;
    const px = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const py = Math.max(0, Math.min(rect.height, clientY - rect.top - (isTouch ? 100 : 0)));
    const sx = px / s;
    const sy = py / s;

    let bestLine = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    xiiiLens.lines.forEach((ln, idx) => {
      const d = Math.abs((ln.y0 + ln.y1) / 2 - sy);
      if (d < bestDist) {
        bestDist = d;
        bestLine = idx;
      }
    });
    const ln = xiiiLens.lines[bestLine]!;
    let bestWord = 0;
    let bestWDist = Number.POSITIVE_INFINITY;
    ln.words.forEach((w, idx) => {
      const d = Math.abs(w.x + w.width / 2 - sx);
      if (d < bestWDist) {
        bestWDist = d;
        bestWord = idx;
      }
    });
    setCursor({ lineIdx: bestLine, wordIdx: bestWord, sheetX: sx });
  };

  const onKeyGlass = (e: KeyboardEvent) => {
    const ln = xiiiLens.lines[cursor.lineIdx]!;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const nextW = Math.min(ln.words.length - 1, cursor.wordIdx + 1);
      const w = ln.words[nextW]!;
      setCursor({ lineIdx: cursor.lineIdx, wordIdx: nextW, sheetX: w.x + w.width / 2 });
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevW = Math.max(0, cursor.wordIdx - 1);
      const w = ln.words[prevW]!;
      setCursor({ lineIdx: cursor.lineIdx, wordIdx: prevW, sheetX: w.x + w.width / 2 });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextL = Math.min(xiiiLens.lines.length - 1, cursor.lineIdx + 1);
      const nln = xiiiLens.lines[nextL]!;
      const nwIdx = Math.min(nln.words.length - 1, cursor.wordIdx);
      const w = nln.words[nwIdx]!;
      setCursor({ lineIdx: nextL, wordIdx: nwIdx, sheetX: w.x + w.width / 2 });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevL = Math.max(0, cursor.lineIdx - 1);
      const pln = xiiiLens.lines[prevL]!;
      const pwIdx = Math.min(pln.words.length - 1, cursor.wordIdx);
      const w = pln.words[pwIdx]!;
      setCursor({ lineIdx: prevL, wordIdx: pwIdx, sheetX: w.x + w.width / 2 });
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSelectedWord({ lineIdx: cursor.lineIdx, wordIdx: cursor.wordIdx });
      setShowAllReadings(false);
      setSpotHits(null);
    }
  };

  const runWhereElse = async (wordBox: Box) => {
    setSpotting(true);
    try {
      let shapes = pageShapesRef.current;
      if (!shapes) {
        const img = new Image();
        img.src = './media/ink/XIII-1200.webp';
        await img.decode();
        const canvas = document.createElement('canvas');
        const cw = 900;
        const ch = Math.round((cw * SHEET_H) / SHEET_W);
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, cw, ch);
          const id = ctx.getImageData(0, 0, cw, ch);
          const maskData = new Uint8Array(cw * ch);
          for (let i = 0; i < cw * ch; i++) maskData[i] = (id.data[i * 4 + 3] ?? 0) > 64 ? 1 : 0;
          const lineH = (180 * cw) / SHEET_W;
          shapes = describePage({ width: cw, height: ch, data: maskData }, lineH);
          pageShapesRef.current = shapes;
        }
      }
      if (shapes) {
        const sc = shapes.width / SHEET_W;
        const scaledBox: Box = {
          x: wordBox.x * sc,
          y: wordBox.y * sc,
          width: wordBox.width * sc,
          height: wordBox.height * sc,
        };
        const bands = xiiiLens.lines.map((l) => ({ top: l.y0 * sc, bottom: l.y1 * sc }));
        const rawHits = findAgain(shapes, scaledBox, 6, bands)
          .filter((h) => h.likeness >= 0.45)
          .map((h) => ({
            likeness: h.likeness,
            box: {
              x: h.box.x / sc,
              y: h.box.y / sc,
              width: h.box.width / sc,
              height: h.box.height / sc,
            },
          }));
        setSpotHits(rawHits);
      }
    } finally {
      setSpotting(false);
    }
  };

  const small = sheetPxW < 520;
  const s = sheetPxW / SHEET_W;
  const R = small ? 84 : 136;
  const mag = small ? 0.39 : 0.62;
  const handleLen = small ? Math.round(R * 0.85) : 148;
  const ly = (activeLine.y0 + activeLine.y1) / 2;
  const cx = Math.max(0, Math.min(sheetPxW, cursor.sheetX * s));
  const cy = ly * s;
  const bandA = ((activeLine.y0 - 6) / SHEET_H) * 100;
  const bandB = ((activeLine.y1 + 10) / SHEET_H) * 100;
  const inkSrc = small ? './media/ink/XIII-1200.webp' : './media/ink/XIII-2336.webp';

  const inspectedLine = selectedWord ? xiiiLens.lines[selectedWord.lineIdx] : null;
  const inspectedWord = inspectedLine && selectedWord ? inspectedLine.words[selectedWord.wordIdx] : null;
  const wordAnalysis: WordResult | null = useMemo(() => {
    if (!inspectedWord || !lexicon) return null;
    return readWord(inspectedWord.written, lexicon, { limit: 6 });
  }, [inspectedWord, lexicon]);

  const activeEnChunk = xiiiLens.englishChunks.find((c) => c.lines.includes(activeLine.n));

  return (
    <Layout page="sheet" lang={lang} onToggleLang={toggleLang}>
      <div class="leaf">
        <LedgerRules columnWidth={270} />
        <p class="lead">{T.lead[lang]}</p>

        <div class="ledger-grid">
          <div style={{ minWidth: 0 }}>
            {/* The handwriting hero — no card, no frame, large black ink on clean white paper */}
            <div
              ref={sheetRef}
              class="sheet-stage"
              style={{
                position: 'relative',
                width: '100%',
                maxWidth: '1060px',
                touchAction: 'pan-y',
                userSelect: 'none',
                cursor: 'grab',
              }}
              onPointerDown={(e) => {
                if (e.pointerType === 'touch') {
                  touchStartRef.current = { x: e.clientX, y: e.clientY, active: false };
                } else {
                  draggingRef.current = true;
                  moveGlassToClient(e.clientX, e.clientY, false);
                }
              }}
              onPointerMove={(e) => {
                if (e.pointerType === 'touch' && touchStartRef.current) {
                  const dx = Math.abs(e.clientX - touchStartRef.current.x);
                  const dy = Math.abs(e.clientY - touchStartRef.current.y);
                  if (!touchStartRef.current.active && dx > 10 && dx > dy) {
                    touchStartRef.current.active = true;
                  }
                  if (touchStartRef.current.active) {
                    moveGlassToClient(e.clientX, e.clientY, true);
                  }
                } else if (draggingRef.current || e.buttons === 1) {
                  moveGlassToClient(e.clientX, e.clientY, false);
                }
              }}
              onPointerUp={() => {
                draggingRef.current = false;
                touchStartRef.current = null;
              }}
              onPointerCancel={() => {
                draggingRef.current = false;
                touchStartRef.current = null;
              }}
            >
              <div
                style={{
                  width: '100%',
                  aspectRatio: `${SHEET_W} / ${SHEET_H}`,
                  background: 'var(--ink)',
                  WebkitMask: `url(${inkSrc}) 0 0 / 100% 100% no-repeat`,
                  mask: `url(${inkSrc}) 0 0 / 100% 100% no-repeat`,
                }}
                role="img"
                aria-label={
                  lang === 'hi'
                    ? '1 नवंबर 1880 की पटना अर्ज़ी, कैथी लिखावट में, 9 पंक्तियाँ'
                    : 'Patna petition dated 1 November 1880 in Kaithi handwriting, 9 lines'
                }
              />

              {/* "और कहाँ?" look-alike boxes overlaid directly on the sheet */}
              {spotHits &&
                spotHits.map((hit, idx) => (
                  <button
                    key={`${hit.box.x}-${hit.box.y}`}
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      const hitY = hit.box.y + hit.box.height / 2;
                      let li = 0;
                      let bd = Number.POSITIVE_INFINITY;
                      xiiiLens.lines.forEach((ln, i) => {
                        const d = Math.abs((ln.y0 + ln.y1) / 2 - hitY);
                        if (d < bd) {
                          bd = d;
                          li = i;
                        }
                      });
                      setCursor({ lineIdx: li, wordIdx: 0, sheetX: hit.box.x + hit.box.width / 2 });
                    }}
                    style={{
                      position: 'absolute',
                      left: `${(hit.box.x / SHEET_W) * 100}%`,
                      top: `${(hit.box.y / SHEET_H) * 100}%`,
                      width: `${(hit.box.width / SHEET_W) * 100}%`,
                      height: `${(hit.box.height / SHEET_H) * 100}%`,
                      border: '2.5px solid var(--stamp)',
                      background: 'color-mix(in srgb, var(--stamp) 14%, transparent)',
                      borderRadius: '2px',
                      padding: 0,
                      cursor: 'pointer',
                    }}
                    aria-label={lang === 'hi' ? `मिलती-जुलती जगह ${idx + 1}` : `Look-alike place ${idx + 1}`}
                  >
                    <span
                      style={{
                        position: 'absolute',
                        top: '-18px',
                        left: '-2px',
                        background: 'var(--stamp)',
                        color: 'var(--on-stamp)',
                        fontSize: '12px',
                        fontWeight: 600,
                        padding: '0 5px',
                        lineHeight: '18px',
                      }}
                    >
                      {idx + 1}
                    </span>
                  </button>
                ))}

              {/* Reading glass handle */}
              <div
                style={{
                  position: 'absolute',
                  left: `${cx + R * 0.62 - 7}px`,
                  top: `${cy + R * 0.74}px`,
                  width: '14px',
                  height: `${handleLen}px`,
                  background:
                    'linear-gradient(90deg, color-mix(in srgb, var(--rim) 65%, #000), var(--rim) 45%, color-mix(in srgb, var(--rim) 72%, #000))',
                  borderRadius: '2px 2px 7px 7px',
                  transformOrigin: '50% 0',
                  transform: 'rotate(-38deg)',
                  boxShadow: '0 6px 12px rgba(0, 0, 0, 0.22)',
                  touchAction: 'none',
                  cursor: 'grab',
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                  draggingRef.current = true;
                }}
                onPointerMove={(e) => {
                  if (!draggingRef.current) return;
                  e.stopPropagation();
                  moveGlassToClient(e.clientX, e.clientY, e.pointerType === 'touch');
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  draggingRef.current = false;
                }}
              />

              {/* Reading glass lens */}
              <div
                role="slider"
                tabIndex={0}
                aria-label={lang === 'hi' ? 'पढ़ने का शीशा' : 'Reading glass'}
                aria-valuemin={1}
                aria-valuemax={9}
                aria-valuenow={activeLine.n}
                aria-valuetext={
                  lang === 'hi'
                    ? `पंक्ति ${activeLine.n}, शब्द ${activeWord.modern}`
                    : `Line ${activeLine.n}, word ${activeWord.modern}`
                }
                onKeyDown={onKeyGlass}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                  draggingRef.current = true;
                }}
                onPointerMove={(e) => {
                  if (!draggingRef.current) return;
                  e.stopPropagation();
                  moveGlassToClient(e.clientX, e.clientY, e.pointerType === 'touch');
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  draggingRef.current = false;
                }}
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: `${2 * R}px`,
                  height: `${2 * R}px`,
                  transform: `translate3d(${(cx - R).toFixed(1)}px, ${(cy - R).toFixed(1)}px, 0)`,
                  borderRadius: '50%',
                  overflow: 'hidden',
                  background: 'var(--glass)',
                  boxShadow:
                    '0 0 0 5px var(--rim), 0 0 0 6.5px color-mix(in srgb, var(--rim) 55%, #000), 0 10px 22px rgba(0, 0, 0, 0.28)',
                  touchAction: 'none',
                  cursor: 'grab',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    width: `${SHEET_W}px`,
                    height: `${SHEET_H}px`,
                    transformOrigin: '0 0',
                    transform: `translate3d(${(R - (cx / s) * mag).toFixed(1)}px, ${(R - ly * mag).toFixed(1)}px, 0) scale(${mag})`,
                    pointerEvents: 'none',
                  }}
                >
                  {/* Ghost ink on active line, crisp ink above & below */}
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background: `linear-gradient(var(--ink) ${bandA.toFixed(2)}%, var(--ghost) ${bandA.toFixed(2)}%, var(--ghost) ${bandB.toFixed(2)}%, var(--ink) ${bandB.toFixed(2)}%)`,
                      WebkitMask: `url(${inkSrc}) 0 0 / 100% 100% no-repeat`,
                      mask: `url(${inkSrc}) 0 0 / 100% 100% no-repeat`,
                    }}
                  />
                  {/* Modern Hindi words placed directly over the active line's word positions */}
                  {placedWords.map((pw) => (
                    <span
                      key={pw.idx}
                      style={{
                        position: 'absolute',
                        left: `${pw.cx}px`,
                        top: `${pw.cy - 76}px`,
                        transform: 'translateX(-50%)',
                        fontFamily: 'var(--font-display)',
                        fontSize: `${pw.fontSize}px`,
                        lineHeight: '150px',
                        whiteSpace: 'nowrap',
                        color: 'var(--ink)',
                      }}
                    >
                      {pw.text}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Reading strip directly under the sheet */}
            <div class="rule-top" style={{ maxWidth: '1060px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px', alignItems: 'baseline' }}>
                {activeLine.words.map((w, idx) => {
                  const isSel = selectedWord?.lineIdx === cursor.lineIdx && selectedWord?.wordIdx === idx;
                  return (
                    <button
                      key={`${activeLine.id}-${w.w}`}
                      type="button"
                      onClick={() => {
                        setCursor({ lineIdx: cursor.lineIdx, wordIdx: idx, sheetX: w.x + w.width / 2 });
                        setSelectedWord({ lineIdx: cursor.lineIdx, wordIdx: idx });
                        setShowAllReadings(false);
                        setSpotHits(null);
                      }}
                      style={{
                        background: isSel ? 'var(--stamp-tint)' : 'transparent',
                        border: 0,
                        borderBottom: isSel ? '2.5px solid var(--stamp)' : '1.5px dashed var(--rule)',
                        color: 'var(--ink)',
                        fontFamily: 'var(--font-display)',
                        fontSize: 'clamp(24px, 2.8vw, 34px)',
                        lineHeight: 1.35,
                        padding: '2px 4px',
                        minHeight: '44px',
                        cursor: 'pointer',
                      }}
                    >
                      {w.modern}
                    </button>
                  );
                })}
              </div>
              <p class="note-text" style={{ margin: '6px 0 0' }}>
                {lang === 'hi'
                  ? 'किसी भी शब्द पर टैप कीजिए — उसके लिखे अक्षर, सभी संभावित हिंदी शब्द और नियम दिखेंगे।'
                  : 'Tap any word above to inspect its written letters, every possible Hindi reading, and the rule behind it.'}
              </p>
              {activeEnChunk && (
                <p class="note-text" style={{ margin: '6px 0 0' }}>
                  <strong>1881:</strong> {activeEnChunk.text}
                </p>
              )}

              {/* Phone primary CTA visible above the fold */}
              {small && (
                <div style={{ marginTop: '14px' }}>
                  <a class="btn" href="./bench">
                    {T.openPaper[lang]}
                  </a>
                  <p class="note-text" style={{ margin: '6px 0 0' }}>
                    {T.privacy[lang]}
                  </p>
                </div>
              )}

              {/* Word detail panel */}
              {inspectedWord && inspectedLine && (
                <section
                  class="rule-red"
                  aria-label={lang === 'hi' ? 'चुने गए शब्द का ब्योरा' : 'Selected word details'}
                  style={{ maxWidth: '46em' }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <h2
                      style={{
                        margin: 0,
                        fontFamily: 'var(--font-display)',
                        fontWeight: 400,
                        fontSize: '26px',
                      }}
                    >
                      {inspectedWord.modern}{' '}
                      <span class="note-text" style={{ fontFamily: 'var(--font-body)', fontSize: '16px' }}>
                        ({T.line[lang]} {inspectedLine.n}, {T.asWritten[lang]}: {inspectedWord.written})
                      </span>
                    </h2>
                    <button type="button" class="btn-plain" onClick={() => setSelectedWord(null)}>
                      {lang === 'hi' ? 'बंद कीजिए' : 'Close'}
                    </button>
                  </div>

                  {/* Enlarged ink crop of the word */}
                  <div
                    style={{
                      marginTop: '12px',
                      height: '76px',
                      width: `${Math.min(340, Math.max(120, Math.round((inspectedWord.width / inspectedWord.height) * 76)))}px`,
                      overflow: 'hidden',
                      position: 'relative',
                      borderBottom: '1px solid var(--rule)',
                    }}
                  >
                    <div
                      style={{
                        position: 'absolute',
                        left: `${-Math.round((inspectedWord.x * 76) / inspectedWord.height)}px`,
                        top: `${-Math.round((inspectedWord.y * 76) / inspectedWord.height)}px`,
                        width: `${Math.round((SHEET_W * 76) / inspectedWord.height)}px`,
                        height: `${Math.round((SHEET_H * 76) / inspectedWord.height)}px`,
                        background: 'var(--ink)',
                        WebkitMask: 'url(./media/ink/XIII-2336.webp) 0 0 / 100% 100% no-repeat',
                        mask: 'url(./media/ink/XIII-2336.webp) 0 0 / 100% 100% no-repeat',
                      }}
                    />
                  </div>

                  <p style={{ margin: '10px 0 6px' }}>
                    <strong>{T.asWritten[lang]}:</strong>{' '}
                    <span style={{ fontFamily: 'var(--font-display)', fontSize: '22px' }}>
                      {inspectedWord.written}
                    </span>{' '}
                    <span class="kaithi" style={{ fontSize: '22px', marginLeft: '10px' }}>
                      {devanagariToKaithi(inspectedWord.written).text}
                    </span>{' '}
                    <span class="note-text">({inspectedWord.roman})</span>
                  </p>

                  {wordAnalysis && (
                    <div style={{ marginTop: '10px' }}>
                      <p class="note-text" style={{ margin: '0 0 6px' }}>
                        {lang === 'hi' ? 'संभावित हिंदी शब्द और नियम:' : 'Possible Hindi readings and rules:'}
                      </p>
                      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                        {(showAllReadings ? wordAnalysis.readings : wordAnalysis.readings.slice(0, 4)).map(
                          (r, idx) => (
                            <li
                              key={`${r.text}-${idx}`}
                              style={{
                                padding: '7px 0',
                                borderBottom: '1px solid var(--rule)',
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: '4px 14px',
                                alignItems: 'baseline',
                              }}
                            >
                              <span style={{ fontFamily: 'var(--font-display)', fontSize: '22px' }}>
                                {r.text}
                              </span>
                              {r.kind === 'as-written' ? (
                                <span class="note-text">{T.asWritten[lang]}</span>
                              ) : (
                                <span class="note-text">
                                  {r.rules.length > 0
                                    ? r.rules
                                        .map((id: RuleId) => {
                                          const info = RULE_BY_ID.get(id);
                                          if (!info) return id;
                                          const obs =
                                            info.basis === 'observed'
                                              ? lang === 'hi'
                                                ? ' (हमारा अवलोकन)'
                                                : ' (observed)'
                                              : '';
                                          return `${id}: ${info.reason[lang]}${obs}`;
                                        })
                                        .join(' · ')
                                    : lang === 'hi'
                                      ? 'नुक़्ता / चंद्रबिंदु का अंतर'
                                      : 'Nukta or nasal mark difference'}
                                </span>
                              )}
                            </li>
                          ),
                        )}
                      </ul>
                      {wordAnalysis.readings.length <= 1 && (
                        <p class="note-text" style={{ marginTop: '6px' }}>
                          {T.notInList[lang]}
                        </p>
                      )}
                      {!showAllReadings && wordAnalysis.readings.length > 4 && (
                        <button type="button" class="btn-link" onClick={() => setShowAllReadings(true)}>
                          {lang === 'hi' ? 'और दिखाइए' : 'Show more'}
                        </button>
                      )}
                    </div>
                  )}

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '14px' }}>
                    <button
                      type="button"
                      class="btn-plain"
                      disabled={spotting}
                      onClick={() =>
                        runWhereElse({
                          x: inspectedWord.x,
                          y: inspectedWord.y,
                          width: inspectedWord.width,
                          height: inspectedWord.height,
                        })
                      }
                    >
                      {spotting ? (lang === 'hi' ? 'खोज रहे हैं…' : 'Searching…') : T.whereElse[lang]}
                    </button>
                    {spotHits && (
                      <button type="button" class="btn-plain" onClick={() => setSpotHits(null)}>
                        {lang === 'hi' ? 'निशान हटाइए' : 'Clear highlights'}
                      </button>
                    )}
                    <button
                      type="button"
                      class="btn-link"
                      onClick={() =>
                        setWrongTarget({
                          lineId: inspectedLine.id,
                          text: `${inspectedWord.written} → ${inspectedWord.modern}`,
                        })
                      }
                    >
                      {T.wrong[lang]}
                    </button>
                  </div>

                  {spotHits && (
                    <p class="note-text" style={{ marginTop: '8px' }}>
                      {spotHits.length > 0
                        ? `${T.foundAlike[lang]} (${spotHits.length})`
                        : lang === 'hi'
                          ? 'ऐसी और जगह नहीं मिली। शब्द कहीं और अलग ढंग से लिखा हो सकता है।'
                          : 'No other look-alike place found on this sheet.'}
                    </p>
                  )}
                </section>
              )}

              {wrongTarget && (
                <WrongModal
                  lineId={wrongTarget.lineId}
                  currentText={wrongTarget.text}
                  lang={lang}
                  onClose={() => setWrongTarget(null)}
                />
              )}
            </div>
          </div>

          {/* Right ledger column on wide screens */}
          <aside class="ledger-aside" aria-label={lang === 'hi' ? 'पंक्ति का विवरण' : 'Line details'}>
            <dl>
              <dt>{T.line[lang]}</dt>
              <dd class="tabular">
                {activeLine.n} / {xiiiLens.lines.length}
              </dd>
              <dt>{T.asWritten[lang]}</dt>
              <dd>{activeLine.written}</dd>
              <dt>{T.printed1881[lang]}</dt>
              <dd style={{ fontSize: '18px', fontFamily: 'var(--font-body)' }}>{activeLine.roman}</dd>
              {!small && activeEnChunk && (
                <>
                  <dt>{lang === 'hi' ? '1881 अंग्रेज़ी' : '1881 English'}</dt>
                  <dd style={{ fontSize: '16px', fontFamily: 'var(--font-body)', lineHeight: 1.5 }}>
                    {activeEnChunk.text}
                  </dd>
                </>
              )}
            </dl>
            {activeLine.doubts.length > 0 && (
              <div class="doubt-box" style={{ fontSize: '16px', padding: '10px 12px' }}>
                <span class="doubt-label">{lang === 'hi' ? 'शक:' : 'Doubt:'}</span>{' '}
                {activeLine.doubts.map((d) => `${d.written} (${d.could_be.join(' / ')})`).join('; ')}
              </div>
            )}
            {!small && (
              <>
                <a class="btn" href="./bench" style={{ width: '100%' }}>
                  {T.openPaper[lang]}
                </a>
                <p class="note-text" style={{ margin: '8px 0 0' }}>
                  {T.privacy[lang]}
                </p>
              </>
            )}
            <button
              type="button"
              class="btn-link"
              onClick={() =>
                setWrongTarget({
                  lineId: activeLine.id,
                  text: `${activeLine.written} / ${activeLine.modern}`,
                })
              }
            >
              {T.wrong[lang]}
            </button>
          </aside>
        </div>

        {/* Three plain paragraphs below the sheet (spec §9.1 — no cards) */}
        <section class="rule-red" style={{ marginTop: '36px', maxWidth: '1060px' }}>
          <h2 class="section-heading" style={{ marginTop: 0 }}>
            {lang === 'hi' ? 'यह अर्ज़ी कहाँ से आई' : 'Where this petition comes from'}
          </h2>
          <p class="body-copy">
            {lang === 'hi'
              ? 'यह अर्ज़ी 1881 की एक किताब (जॉर्ज ग्रियर्सन, A Handbook to the Kayathi Character, प्लेट XIII) में छपी थी। साथ का रोमन पाठ और अंग्रेज़ी अनुवाद उसी किताब के हैं।'
              : 'This petition was published in 1881 in George Grierson’s A Handbook to the Kayathi Character (Plate XIII). The Roman transliteration and English translation come from that book.'}
          </p>
          <p class="body-copy">
            {lang === 'hi' ? (
              <>
                हिंदी पाठ और अक्षर-अक्षर लिखावट AI पाठकों ने तस्वीर देखकर तैयार की और 1881 के छपे उत्तर से मिलाई। कैथी पढ़ने
                वाले किसी व्यक्ति ने इसे अभी नहीं जाँचा।{' '}
                <button
                  type="button"
                  class="btn-link"
                  style={{ minHeight: 'auto', padding: 0 }}
                  onClick={() => setWrongTarget({ lineId: activeLine.id, text: activeLine.modern })}
                >
                  ग़लती बताइए
                </button>
                ।
              </>
            ) : (
              <>
                The letter-by-letter reading and modern Hindi were drafted by AI readers from the scan and
                settled against the 1881 printed answer. No human reader of Kaithi has checked them yet.{' '}
                <button
                  type="button"
                  class="btn-link"
                  style={{ minHeight: 'auto', padding: 0 }}
                  onClick={() => setWrongTarget({ lineId: activeLine.id, text: activeLine.modern })}
                >
                  Report a mistake
                </button>
                .
              </>
            )}
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: '24px 36px',
              marginTop: '18px',
            }}
          >
            <div>
              <h3
                style={{
                  fontFamily: 'var(--font-display)',
                  fontWeight: 400,
                  fontSize: '21px',
                  margin: '0 0 8px',
                }}
              >
                {lang === 'hi' ? 'आज की सरल हिंदी में पूरा मतलब' : 'Plain Hindi summary (machine draft)'}
              </h3>
              <p style={{ margin: 0 }}>{xiiiLens.plainHindi}</p>
            </div>
            <div>
              <h3
                style={{
                  fontFamily: 'var(--font-display)',
                  fontWeight: 400,
                  fontSize: '21px',
                  margin: '0 0 8px',
                }}
              >
                {lang === 'hi' ? '1881 का अंग्रेज़ी अनुवाद' : '1881 English translation (Grierson)'}
              </h3>
              <p style={{ margin: 0 }}>
                {xiiiLens.englishChunks.map((chunk, i) => (
                  <span
                    key={i}
                    style={{
                      color: chunk.lines.includes(activeLine.n) ? 'var(--ink)' : 'var(--note)',
                    }}
                  >
                    {chunk.text}{' '}
                  </span>
                ))}
              </p>
            </div>
          </div>
        </section>

        {/* Accessible 9-line complete list for keyboard, screen readers, and direct study */}
        <section class="rule-red" style={{ maxWidth: '1060px' }}>
          <h2 class="section-heading" style={{ marginTop: 0 }}>
            {lang === 'hi' ? 'पूरी अर्ज़ी, पंक्ति-दर-पंक्ति (तीनों परतें)' : 'All nine lines, three layers'}
          </h2>
          <div class="table-scroll">
            <table class="ledger-table">
              <thead>
                <tr>
                  <th>{T.line[lang]}</th>
                  <th>{lang === 'hi' ? 'हिंदी पाठ' : 'Hindi reading'}</th>
                  <th>{T.asWritten[lang]}</th>
                  <th>{T.printed1881[lang]}</th>
                </tr>
              </thead>
              <tbody>
                {xiiiLens.lines.map((ln, idx) => (
                  <tr
                    key={ln.id}
                    style={{ background: idx === cursor.lineIdx ? 'var(--stamp-tint)' : 'transparent' }}
                  >
                    <td class="num">
                      <button
                        type="button"
                        class="btn-link"
                        onClick={() => {
                          const w = ln.words[0]!;
                          setCursor({ lineIdx: idx, wordIdx: 0, sheetX: w.x + w.width / 2 });
                          sheetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }}
                      >
                        {ln.n}
                      </button>
                    </td>
                    <td style={{ fontFamily: 'var(--font-display)', fontSize: '20px' }}>{ln.modern}</td>
                    <td>{ln.written}</td>
                    <td class="note-text">{ln.roman}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </Layout>
  );
}

render(<SheetApp />, document.getElementById('app') as HTMLElement);
