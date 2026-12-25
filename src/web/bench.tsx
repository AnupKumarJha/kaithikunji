import { render } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import lettersIndex from '../../data/letters/index.json';
import lookalikesData from '../../data/letters/lookalikes.json';
import practiceBundle from '../../data/practice/items.json';
import visionResults from '../../data/results/vision.json';
import {
  type Box,
  CERTIFIED_EN,
  CERTIFIED_HI,
  countUnread,
  describePage,
  doubtSummary,
  doubtText,
  editWritten,
  findAgain,
  findInk,
  flatten,
  type Lexicon,
  type MatchResult,
  makeShape,
  marksToUnicode,
  matchLetter,
  nameCue,
  numberChoices,
  numberNotes,
  type Point,
  parseTranscript,
  type Quantity,
  readWord,
  suggestBreaks,
  type Template,
  type Transcript,
  type TranscriptLine,
  transcriptToText,
  uncertain,
  WARNING_BOTH,
  type WordChoice,
} from '../core/index.ts';
import { loadLexicon } from '../data/lexicon.ts';
import { CropBox } from './CropBox.tsx';
import { Draft } from './Evidence.tsx';
import { autoEdges, autoTilt, bandsFor, checkedPhoto, straighten, whole } from './photo.ts';
import './bahi.css';
import { listNote, ruleReasons, T, useLang } from './i18n.ts';
import { Layout } from './Layout.tsx';
import { LedgerRules } from './LedgerRules.tsx';

type Step = 'photo' | 'straighten' | 'lines' | 'read';

const MAX_UPLOAD_BYTES = 40 * 1024 * 1024;
/** Look-alikes are offered five at a time. */
const MATCHES_SHOWN = 5;
const VOWEL_SIGNS = ['ा', 'ि', 'ी', 'ु', 'ू', 'े', 'ै', 'ो', 'ौ', 'ं', 'ँ', '्'];
const CHART_LETTERS = [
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
];

const SPRITE_BY_FILE = new Map(lettersIndex.map((x) => [x.file, x.sprite]));
const SPRITE_BY_CHAR = new Map<string, (typeof lettersIndex)[number]>();
for (const item of lettersIndex) {
  if (item.style === 'kayathi' && !SPRITE_BY_CHAR.has(item.devanagari))
    SPRITE_BY_CHAR.set(item.devanagari, item);
}
for (const item of lettersIndex) {
  if (!SPRITE_BY_CHAR.has(item.devanagari)) SPRITE_BY_CHAR.set(item.devanagari, item);
}

let cachedTemplates: Template[] | null = null;
async function loadTemplates(): Promise<Template[]> {
  if (cachedTemplates) return cachedTemplates;
  const mod = await import('../../data/letters/templates.json');
  cachedTemplates = mod.default.map((t) => ({
    sign: t.sign,
    alike: t.alike,
    style: t.style,
    file: t.file,
    shape: { points: Float32Array.from(t.points), count: t.points.length / 4, aspect: t.aspect },
  }));
  return cachedTemplates;
}

const LOOKALIKES_BY_CHAR = new Map<string, { looksLike: string; reason: string }[]>();
for (const entry of lookalikesData.kaithi_vs_devanagari) {
  const list = LOOKALIKES_BY_CHAR.get(entry.devanagari) ?? [];
  if (!list.some((x) => x.looksLike === entry.looks_like)) {
    list.push({ looksLike: entry.looks_like, reason: entry.reason });
  }
  LOOKALIKES_BY_CHAR.set(entry.devanagari, list);
}

// IndexedDB helper for private on-device persistence
const DB_NAME = 'kaithikunji-bench-v1';
const STORE = 'paper';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as T | undefined) ?? null);
    };
    req.onerror = () => reject(req.error);
  });
}

async function idbClear(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}

// Exact Plate VIII sample line bands (transformed into VIII-sample.webp coordinates)
const SAMPLE_BANDS: readonly [number, number][] = [
  [24, 82],
  [74, 153],
  [141, 212],
  [198, 262],
  [236, 311],
  [297, 366],
  [349, 431],
  [417, 495],
  [475, 553],
  [555, 620],
];

function makeSampleTranscript(): Transcript {
  const h = practiceBundle.viiiSample.height;
  const w = practiceBundle.viiiSample.width;
  const lines: TranscriptLine[] = SAMPLE_BANDS.map(([top, bottom], idx) => {
    if (idx === 2) {
      return {
        top,
        bottom,
        done: false,
        words: [
          { written: 'इशटेशन', mode: 'word', chosen: 'स्टेशन', unsure: false },
          { written: 'पर', mode: 'word', chosen: 'पर', unsure: false },
          { written: 'दो', mode: 'word', chosen: 'दो', unsure: false },
          { written: 'पहर', mode: 'word', chosen: 'पहर', unsure: false },
          {
            written: 'दीन',
            mode: 'word',
            chosen: 'दिन',
            unsure: true,
            note: 'एआई ने दीन पढ़ा। किताब में रोमन लिपि में din है।',
          },
          { written: 'को', mode: 'word', chosen: 'को', unsure: false },
          { written: 'ता:', mode: 'word', chosen: 'तारीख़', unsure: false },
        ],
      };
    }
    return { top, bottom, done: false, words: [] };
  });
  return {
    version: 1,
    title: '1880 की पुलिस रिपोर्ट (एआई का नमूना — प्लेट VIII)',
    aiDraft: true,
    tilt: 0,
    block: { x: 0, y: 0, width: w, height: h },
    lines,
  };
}

function LetterSprite({ file, size = 44 }: { file: string; size?: number }) {
  const sp = SPRITE_BY_FILE.get(file);
  if (!sp) return null;
  const scale = size / sp.w;
  return (
    <span
      style={{
        display: 'inline-block',
        width: `${size}px`,
        height: `${size}px`,
        background: 'var(--ink)',
        WebkitMask: `url(./media/letters/${sp.sheet}) ${-sp.x * scale}px ${-sp.y * scale}px / ${16 * sp.w * scale}px auto no-repeat`,
        mask: `url(./media/letters/${sp.sheet}) ${-sp.x * scale}px ${-sp.y * scale}px / ${16 * sp.w * scale}px auto no-repeat`,
        verticalAlign: 'middle',
      }}
      aria-hidden="true"
    />
  );
}

function BenchApp() {
  const [lang, toggleLang] = useLang();
  const [step, setStep] = useState<Step>('read');
  const [isSample, setIsSample] = useState(true);
  const [imageUrl, setImageUrl] = useState<string>('./media/ink/VIII-sample.webp');
  const [imageDims, setImageDims] = useState({
    w: practiceBundle.viiiSample.width,
    h: practiceBundle.viiiSample.height,
  });
  const [edges, setEdges] = useState(whole);
  const [preview, setPreview] = useState('');
  const [drawOnPhoto, setDrawOnPhoto] = useState(false);
  const [lineWidth, setLineWidth] = useState(260);
  const [zoom, setZoom] = useState(110);
  const [quarterTurn, setQuarterTurn] = useState(0); // 0, 90, 180, 270
  const [fineTilt, setFineTilt] = useState(0);
  const [contrast, setContrast] = useState(1);
  const [bwMode, setBwMode] = useState(false);
  const [transcript, setTranscript] = useState<Transcript>(makeSampleTranscript);
  const [previous, setPrevious] = useState<{ paper: Transcript; url: string } | null>(null);
  const remember = () => setPrevious({ paper: transcript, url: imageUrl });
  const [activeLineIdx, setActiveLineIdx] = useState(2);
  const [activeWordIdx, setActiveWordIdx] = useState(4); // दीन → दिन
  const [readMode, setReadMode] = useState<'trace' | 'chart'>('trace');
  const [lexicon, setLexicon] = useState<Lexicon | null>(null);
  const [showMoreReadings, setShowMoreReadings] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error' | 'sample'>('sample');
  const [tieOpen, setTieOpen] = useState(false);
  const [confirmErase, setConfirmErase] = useState(false);

  // Tracing state
  const traceCanvasRef = useRef<HTMLCanvasElement>(null);
  const traceStrokesRef = useRef<Point[][]>([]);
  const drawingRef = useRef(false);
  const [traceMatches, setTraceMatches] = useState<MatchResult[]>([]);
  const [matchesShown, setMatchesShown] = useState(MATCHES_SHOWN);
  const [traceHint, setTraceHint] = useState<string | null>(null);
  const wordBarRef = useRef<HTMLDivElement>(null);

  const resetView = () => {
    setActiveLineIdx(0);
    setActiveWordIdx(0);
    setSpotHits(null);
    setQuarterTurn(0);
    setFineTilt(0);
    setContrast(1);
    setBwMode(false);
    setEdges(whole);
    setPreview('');
    setDrawOnPhoto(false);
    setZoom(110);
    setConfirmErase(false);
    setPhotoError(null);
    clearTrace();
  };

  // "और कहाँ?" spot hits on current page
  const [spotHits, setSpotHits] = useState<{ box: Box; likeness: number }[] | null>(null);
  const [region, setRegion] = useState({ start: 0, end: 25 });
  const [spotting, setSpotting] = useState(false);

  // Line image canvas cache
  const sourceImgRef = useRef<HTMLImageElement | null>(null);
  const lineCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    loadLexicon().then(setLexicon);
  }, []);

  const sourceChanged = useRef(false);
  const erasingRef = useRef(false);
  const wordEditRef = useRef<HTMLInputElement>(null);
  const saveQueue = useRef(Promise.resolve());
  // Load saved work from IndexedDB if user previously saved their own paper
  useEffect(() => {
    idbGet<{ transcript: Transcript; imageDataUrl?: string }>('current')
      .then(async (saved) => {
        if (saved?.transcript) {
          if (!saved.imageDataUrl || sourceChanged.current) return;
          await checkedPhoto(saved.imageDataUrl, saved.transcript);
          if (sourceChanged.current) return;
          resetView();
          setTranscript(saved.transcript);
          setStep(saved.transcript.lines.length ? 'read' : 'straighten');
          if (saved.imageDataUrl) {
            setImageUrl(saved.imageDataUrl);
            setIsSample(false);
          }
          setSaveStatus('saved');
        }
      })
      .catch(() => setSaveStatus('error'));
  }, []);

  // Auto-save to IndexedDB whenever transcript changes (for user papers)
  useEffect(() => {
    if (isSample || erasingRef.current) return;
    let current = true;
    setSaveStatus('saving');
    saveQueue.current = saveQueue.current
      .then(() => idbSet('current', { transcript, imageDataUrl: imageUrl }))
      .then(() => {
        if (current) setSaveStatus('saved');
      })
      .catch(() => {
        if (current) setSaveStatus('error');
      });
    return () => {
      current = false;
    };
  }, [transcript, imageUrl, isSample]);

  // Keep loaded HTMLImageElement in sync with imageUrl
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      sourceImgRef.current = img;
      setImageDims({ w: img.naturalWidth, h: img.naturalHeight });
    };
    sourceImgRef.current = null;
    img.src = imageUrl;
    return () => {
      img.onload = null;
    };
  }, [imageUrl]);

  useEffect(() => {
    const img = sourceImgRef.current;
    if (step !== 'straighten' || !img) return;
    const timer = setTimeout(
      () =>
        setPreview(
          straighten(img, quarterTurn + fineTilt, whole, contrast, bwMode, 800).toDataURL('image/jpeg', 0.91),
        ),
      70,
    );
    return () => clearTimeout(timer);
  }, [step, imageDims, quarterTurn, fineTilt, contrast, bwMode]);

  // The crop frame belongs to the picture, so it turns with it.
  const quarterRight = () => {
    setQuarterTurn((q) => (q + 90) % 360);
    setEdges((e) => ({ top: e.left, right: e.top, bottom: e.right, left: e.bottom }));
  };
  const quarterLeft = () => {
    setQuarterTurn((q) => (q + 270) % 360);
    setEdges((e) => ({ top: e.right, left: e.top, bottom: e.left, right: e.bottom }));
  };

  const activeLine = transcript.lines[activeLineIdx];
  const activeWord = activeLine?.words[activeWordIdx] ?? null;

  const goToLine = (idx: number) => {
    clearTrace();
    setSpotHits(null);
    setActiveLineIdx(idx);
    setActiveWordIdx(0);
  };

  // Keep the word being typed in view in the one-row word bar, without moving the page.
  useEffect(() => {
    const bar = wordBarRef.current;
    const chip = bar?.children[activeWordIdx] as HTMLElement | undefined;
    if (bar && chip)
      bar.scrollLeft = chip.offsetLeft - bar.offsetLeft - (bar.clientWidth - chip.offsetWidth) / 2;
  }, [activeWordIdx, activeWord?.written, activeLineIdx]);

  // Render active line crop on the line canvas
  useEffect(() => {
    const canvas = lineCanvasRef.current;
    const img = sourceImgRef.current;
    if (!canvas || !img || !activeLine) return;
    const cropH = activeLine.bottom - activeLine.top;
    const displayH = zoom;
    const scale = displayH / cropH;
    const displayW = Math.min(12000, Math.max(1, Math.round(img.naturalWidth * scale)));
    setLineWidth(displayW);
    canvas.width = displayW;
    canvas.height = displayH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, displayW, displayH);
    ctx.filter = bwMode
      ? `grayscale(1) contrast(${(contrast * 1.9).toFixed(2)})`
      : `grayscale(1) contrast(${contrast.toFixed(2)})`;
    ctx.drawImage(img, 0, activeLine.top, img.naturalWidth, cropH, 0, 0, displayW, displayH);
    ctx.filter = 'none';
    // A shaded photo gives a dark strip. Lift it until its own paper is nearly white.
    const strip = ctx.getImageData(0, 0, displayW, displayH);
    const counts = new Uint32Array(256);
    for (let i = 0; i < strip.data.length; i += 4) counts[strip.data[i]!]!++;
    let paper = 255;
    for (let above = displayW * displayH * 0.2; paper > 60; paper--) {
      above -= counts[paper]!;
      if (above <= 0) break;
    }
    if (paper < 235) {
      for (let i = 0; i < strip.data.length; i++)
        if (i % 4 !== 3) strip.data[i] = Math.min(255, (strip.data[i]! * 245) / paper);
      ctx.putImageData(strip, 0, 0);
    }
  }, [activeLine, imageDims, contrast, bwMode, step, zoom]);

  // Handle user's own photo upload (100% local, never uploaded!)
  const onPhotoUpload = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    (e.target as HTMLInputElement).value = '';
    setPhotoError(null);
    if (file.size > MAX_UPLOAD_BYTES) {
      setPhotoError(
        lang === 'hi'
          ? 'फ़ाइल 40 MB से बड़ी है। छोटी फ़ोटो चुनिए।'
          : 'File is larger than 40 MB. Choose a smaller photo.',
      );
      return;
    }
    try {
      const bmp = await createImageBitmap(file);
      const maxSide = 2400;
      const sc = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
      const nw = Math.round(bmp.width * sc);
      const nh = Math.round(bmp.height * sc);
      const c = document.createElement('canvas');
      c.width = nw;
      c.height = nh;
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('no canvas');
      if (nw < 24 || nh < 24) {
        bmp.close();
        throw new Error('Too small');
      }
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, nw, nh);
      ctx.drawImage(bmp, 0, 0, nw, nh);
      bmp.close();

      // Check if image is almost completely dark
      const sample = ctx.getImageData(0, 0, nw, nh);
      let lumSum = 0;
      const stride = Math.max(1, Math.floor((nw * nh) / 2000));
      let count = 0;
      for (let i = 0; i < nw * nh; i += stride) {
        lumSum +=
          ((sample.data[i * 4] ?? 0) + (sample.data[i * 4 + 1] ?? 0) + (sample.data[i * 4 + 2] ?? 0)) / 3;
        count++;
      }
      if (count > 0 && lumSum / count < 32) {
        setPhotoError(
          lang === 'hi'
            ? 'फ़ोटो बहुत अँधेरी है। दिन की रोशनी में फिर खींचिए।'
            : 'This photo is very dark. Take it again in daylight.',
        );
        return;
      }
      if (!canReplace()) return;
      sourceChanged.current = true;
      resetView();
      setPrevious(null);
      const dataUrl = c.toDataURL('image/jpeg', 0.88);
      setImageUrl(dataUrl);
      setIsSample(false);
      setImageDims({ w: nw, h: nh });
      const tilt = autoTilt(c);
      setFineTilt(tilt);
      setEdges(autoEdges(c, tilt));
      setTranscript({
        version: 1,
        title: file.name.replace(/\.[^.]+$/, ''),
        tilt: 0,
        block: { x: 0, y: 0, width: nw, height: nh },
        lines: [],
      });
      setStep('straighten');
    } catch {
      setPhotoError(
        lang === 'hi'
          ? 'यह फ़ोटो इस ब्राउज़र में नहीं खुलती। JPG में सहेजकर फिर चुनिए।'
          : 'This browser cannot open that photo format. Save it as JPG and try again.',
      );
    }
  };

  const canReplace = () =>
    isSample ||
    window.confirm(
      lang === 'hi'
        ? 'मौजूदा फ़ोटो और पढ़ाई की जगह नई फ़ाइल रखें?'
        : 'Replace the current photo and reading? Download a copy first if needed.',
    );
  const detectLinesNow = () => {
    const img = sourceImgRef.current;
    if (!img) return;
    if (
      !isSample &&
      transcript.lines.some((l) => l.words.length) &&
      !window.confirm(
        lang === 'hi'
          ? 'फिर से लाइनें खोजने पर लिखे शब्द हट जाएँगे। आगे बढ़ें?'
          : 'Finding lines again clears your words. Continue?',
      )
    )
      return;
    const raster = straighten(img, quarterTurn + fineTilt, edges, contrast, bwMode);
    if (raster.width < 24 || raster.height < 24) {
      setPhotoError(lang === 'hi' ? 'कटी तस्वीर बहुत छोटी है।' : 'The crop is too small.');
      return;
    }
    const lines = bandsFor(raster);
    remember();
    resetView();
    setImageUrl(raster.toDataURL('image/jpeg', 0.95));
    setImageDims({ w: raster.width, h: raster.height });
    setTranscript({
      ...transcript,
      tilt: transcript.tilt + quarterTurn + fineTilt,
      block: { x: 0, y: 0, width: raster.width, height: raster.height },
      lines,
    });
    setStep('lines');
  };

  // Tracing canvas handlers
  const clearTrace = () => {
    traceStrokesRef.current = [];
    setTraceMatches([]);
    setMatchesShown(MATCHES_SHOWN);
    setTraceHint(null);
    const c = traceCanvasRef.current;
    const ctx = c?.getContext('2d');
    if (c && ctx) ctx.clearRect(0, 0, c.width, c.height);
  };

  const redrawTrace = () => {
    const c = traceCanvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#174acc';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const stroke of traceStrokesRef.current) {
      if (stroke.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(stroke[0]![0], stroke[0]![1]);
      for (let i = 1; i < stroke.length; i++) ctx.lineTo(stroke[i]![0], stroke[i]![1]);
      ctx.stroke();
    }
  };

  const runTraceMatch = () => {
    const allPts: Point[] = [];
    for (const st of traceStrokesRef.current) {
      for (let i = 0; i < st.length; i++) {
        allPts.push(st[i]!);
        // Interpolate sparse pointer samples so fast strokes stay dense
        if (i > 0) {
          const prev = st[i - 1]!;
          const cur = st[i]!;
          const dist = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
          const steps = Math.floor(dist / 4);
          for (let s = 1; s < steps; s++) {
            allPts.push([
              prev[0] + ((cur[0] - prev[0]) * s) / steps,
              prev[1] + ((cur[1] - prev[1]) * s) / steps,
            ]);
          }
        }
      }
    }
    if (allPts.length < 3) {
      setTraceHint(lang === 'hi' ? 'अक्षर थोड़ा बड़ा बनाइए।' : 'Draw the letter a little larger.');
      return;
    }
    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const [x, y] of allPts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (Math.max(maxX - minX, maxY - minY) < 12) {
      setTraceHint(lang === 'hi' ? 'अक्षर थोड़ा बड़ा बनाइए।' : 'Draw the letter a little larger.');
      setTraceMatches([]);
      return;
    }
    setTraceHint(null);
    const shape = makeShape(allPts);
    if (!shape) return;
    loadTemplates().then((tpls) => {
      setMatchesShown(MATCHES_SHOWN);
      setTraceMatches(matchLetter(shape, tpls, 3 * MATCHES_SHOWN));
    });
  };

  // Mutate active word in transcript
  const updateWords = (fn: (words: WordChoice[]) => WordChoice[]) => {
    setTranscript((t) => ({
      ...t,
      lines: t.lines.map((ln, idx) => (idx === activeLineIdx ? { ...ln, words: fn(ln.words) } : ln)),
    }));
  };

  const appendCharToCurrentWord = (ch: string) => {
    updateWords((words) => {
      if (words.length === 0) {
        setActiveWordIdx(0);
        return [{ written: ch, mode: 'word', chosen: null, unsure: false }];
      }
      const idx = Math.min(activeWordIdx, words.length - 1);
      return words.map((w, i) =>
        i === idx && w.mode !== 'number' && w.written.length < 128 ? editWritten(w, w.written + ch) : w,
      );
    });
  };

  const startNewWord = () => {
    updateWords((words) => {
      const mode = nameCue(
        words.map((w) => w.written),
        words.length,
      )
        ? ('name' as const)
        : ('word' as const);
      const next = [...words, { written: '', mode, chosen: null, unsure: false }];
      setActiveWordIdx(next.length - 1);
      return next;
    });
    requestAnimationFrame(() => wordEditRef.current?.focus());
  };

  const updateMark = (patch: Partial<WordChoice>) =>
    updateWords((words) => words.map((w, i) => (i === activeWordIdx ? { ...w, ...patch, chosen: null } : w)));
  const numQty = activeWord?.quantity;
  const numMarks = activeWord?.marks ?? '';
  const setNumQty = (quantity: Quantity) => updateMark({ quantity });
  const setNumMarks = (marks: string) => {
    if (marks.length <= 128) updateMark({ marks, written: marks });
  };
  const wordResult = useMemo(() => {
    if (!activeWord || !activeWord.written || !lexicon || activeWord.mode === 'number') return null;
    return readWord(activeWord.written, lexicon, { mode: activeWord.mode, limit: 6 });
  }, [activeWord, lexicon]);

  const cue = useMemo(() => {
    if (!activeLine || !activeWord) return null;
    return nameCue(
      activeLine.words.map((w) => w.written),
      activeWordIdx,
    );
  }, [activeLine, activeWord, activeWordIdx]);

  const runSpotOnBench = () => {
    const img = sourceImgRef.current;
    if (!img || !activeLine) return;
    setSpotting(true);
    try {
      const scale = Math.min(1, 800 / img.naturalWidth);
      const w = Math.round(img.naturalWidth * scale);
      const h = Math.round(img.naturalHeight * scale);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const id = ctx.getImageData(0, 0, w, h);
      const grey = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        grey[i] = Math.round(
          0.299 * (id.data[i * 4] ?? 0) +
            0.587 * (id.data[i * 4 + 1] ?? 0) +
            0.114 * (id.data[i * 4 + 2] ?? 0),
        );
      }
      const mask = findInk(flatten({ width: w, height: h, data: grey }, 61), {
        window: 31,
        k: 0.2,
        minSpeck: 6,
      });
      const lh = Math.max(24, (activeLine.bottom - activeLine.top) * scale);
      const page = describePage(mask, lh);
      // A word's position cannot be inferred from its index in an unfinished line.
      const wx = Math.floor((w * region.start) / 100);
      const ww = Math.max(1, Math.round((w * (region.end - region.start)) / 100));
      const qBox: Box = { x: wx, y: activeLine.top * scale, width: ww, height: lh };
      const bands = transcript.lines.map((l) => ({ top: l.top * scale, bottom: l.bottom * scale }));
      const found = findAgain(page, qBox, 6, bands)
        .filter((f) => f.likeness >= 0.45)
        .map((f) => ({
          likeness: f.likeness,
          box: {
            x: f.box.x / scale,
            y: f.box.y / scale,
            width: f.box.width / scale,
            height: f.box.height / scale,
          },
        }));
      setSpotHits(found);
    } finally {
      setSpotting(false);
    }
  };

  const downloadBlob = (content: string, filename: string, mime: string) => {
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const onImportJson = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    (e.target as HTMLInputElement).value = '';
    if (file.size > MAX_UPLOAD_BYTES) {
      setPhotoError(lang === 'hi' ? 'फ़ाइल बहुत बड़ी है।' : 'File too large.');
      return;
    }
    const raw = (await file.text()).replace(/^\ufeff/, '');
    const parsed = parseTranscript(raw);
    if ('problem' in parsed) {
      setPhotoError(parsed.problem.message[lang]);
      return;
    }
    try {
      const url = await checkedPhoto(JSON.parse(raw).imageDataUrl, parsed.transcript);
      if (!canReplace()) return;
      sourceChanged.current = true;
      resetView();
      setPrevious(null);
      setImageUrl(url);
      setTranscript(parsed.transcript);
      setIsSample(false);
      setStep(parsed.transcript.lines.length ? 'read' : 'straighten');
    } catch {
      setPhotoError(
        lang === 'hi'
          ? 'फ़ाइल में सही फ़ोटो नहीं है। मौजूदा काम नहीं बदला।'
          : 'Missing or damaged photo. Current work was kept.',
      );
    }
  };

  const eraseAll = async () => {
    erasingRef.current = true;
    sourceChanged.current = true;
    try {
      await saveQueue.current;
      await idbClear();
    } catch {
      erasingRef.current = false;
      setPhotoError(
        lang === 'hi'
          ? 'मिटा नहीं सके। इस साइट का डेटा ब्राउज़र से हटाइए।'
          : 'Could not erase. Clear this site’s data in your browser.',
      );
      return;
    }
    resetView();
    setPrevious(null);
    setStep('read');
    setActiveLineIdx(2);
    setActiveWordIdx(4);
    setTranscript(makeSampleTranscript());
    setImageUrl('./media/ink/VIII-sample.webp');
    setIsSample(true);
    setSaveStatus('sample');
    setConfirmErase(false);
    setTieOpen(false);
    queueMicrotask(() => {
      erasingRef.current = false;
    });
  };

  const summary = doubtSummary(transcript, lang);

  return (
    <Layout page="bench" lang={lang} onToggleLang={toggleLang}>
      {/* PRINT-ONLY A4 DOCUMENT (spec §9.6: warning repeats top & bottom of every page, doubts never hidden) */}
      <article class="print-only" aria-hidden="true">
        <table>
          <thead>
            <tr>
              <th>{WARNING_BOTH}</th>
            </tr>
          </thead>
          <tfoot>
            <tr>
              <td>{WARNING_BOTH}</td>
            </tr>
          </tfoot>
          <tbody>
            <tr>
              <td>
                <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '20pt', margin: '0 0 6pt' }}>
                  {transcript.title || (lang === 'hi' ? 'कैथी काग़ज़ की पढ़ाई' : 'Kaithi paper reading')}
                </h1>

                <p style={{ margin: '0 0 12pt' }}>{summary}</p>
                <p>
                  {new Date().toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN')}{' '}
                  {transcript.aiDraft && <Draft lang={lang} />}
                </p>
              </td>
            </tr>
            {transcript.lines.map((ln, idx) => (
              <tr key={idx}>
                <td>
                  <div class="print-line-block">
                    <div style={{ fontWeight: 600 }}>
                      {T.line[lang]} {idx + 1}
                    </div>
                    <svg
                      class="print-crop"
                      role="img"
                      aria-label={T.line[lang] + ' ' + (idx + 1)}
                      viewBox={`0 ${ln.top} ${transcript.block.width} ${ln.bottom - ln.top}`}
                    >
                      <image
                        href={imageUrl}
                        width={transcript.block.width}
                        height={transcript.block.height}
                      />
                    </svg>
                    {!ln.words.length && <div>{lang === 'hi' ? 'अभी पढ़ना बाक़ी है' : 'Unread'}</div>}
                    <div>
                      <strong>{T.asWritten[lang]}:</strong> {ln.words.map((w) => w.written).join(' ')}
                    </div>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: '14pt' }}>
                      <strong>{lang === 'hi' ? 'पढ़ाई' : 'Reading'}:</strong>{' '}
                      {ln.words.map((w) => w.chosen ?? `[? ${w.written}]`).join(' ')}
                    </div>
                    {ln.words.some((w) => uncertain(w)) && (
                      <div style={{ marginTop: '3pt' }}>
                        <strong>{lang === 'hi' ? 'शक' : 'Doubts'}:</strong>{' '}
                        {ln.words
                          .map((w, wi) =>
                            uncertain(w)
                              ? `${lang === 'hi' ? 'शब्द' : 'Word'} ${wi + 1}: ${doubtText(w, lang)}`
                              : null,
                          )
                          .filter(Boolean)
                          .join('; ')}
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            <tr>
              <td>
                <p style={{ marginTop: '14pt', fontSize: '10pt' }}>
                  {lang === 'hi' ? CERTIFIED_HI : CERTIFIED_EN}
                </p>
              </td>
            </tr>
          </tbody>
        </table>
      </article>

      {/* SCREEN INTERFACE */}
      <div class="leaf no-print">
        <LedgerRules columnWidth={270} />
        <div class="ledger-grid">
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '10px 18px',
                alignItems: 'center',
                marginBottom: '12px',
              }}
            >
              <label class="btn" style={{ cursor: 'pointer' }}>
                {lang === 'hi' ? 'अपनी फ़ोटो खोलिए' : 'Open your own photo'}
                <input type="file" accept="image/*" class="file-control" onChange={onPhotoUpload} />
              </label>
              <span class="note-text">
                {isSample
                  ? lang === 'hi'
                    ? 'यह नमूना है: 1880 की पुलिस रिपोर्ट (प्लेट VIII)।'
                    : 'Sample loaded: 1880 police report (Plate VIII).'
                  : saveStatus === 'saving'
                    ? lang === 'hi'
                      ? 'इसी फ़ोन पर सहेज रहे हैं…'
                      : 'Saving on this device…'
                    : saveStatus === 'error'
                      ? lang === 'hi'
                        ? 'यहाँ सहेजा नहीं जा सका। नीचे से फ़ाइल उतार लीजिए।'
                        : 'Could not save in browser storage. Download the file below.'
                      : lang === 'hi'
                        ? 'इसी फ़ोन में सहेजा है। कहीं भेजी नहीं जाती।'
                        : 'Saved on this device only. Nothing is uploaded.'}
              </span>
            </div>

            {transcript.aiDraft && <Draft lang={lang} short />}
            <details class="note-text bench-notice">
              <summary>{T.warning[lang]}</summary>
              {T.honestLimit[lang]}{' '}
              {lang === 'hi'
                ? 'साझा फ़ोन पर काम के बाद फ़ोटो मिटा दीजिए।'
                : 'Erase your photo after use on a shared device.'}
            </details>
            {photoError && <div class="doubt-box">{photoError}</div>}

            {/* 4-step bar */}
            <div class="tabs" role="tablist" aria-label={lang === 'hi' ? 'पढ़ने के चरण' : 'Workbench steps'}>
              {(
                [
                  ['photo', '1. फ़ोटो', '1. Photo'],
                  ['straighten', '2. सीधा', '2. Straighten'],
                  ['lines', '3. लाइनें', '3. Lines'],
                  ['read', '4. पढ़िए', '4. Read'],
                ] as const
              ).map(([k, hi, en]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  class="tab-btn"
                  aria-selected={step === k}
                  onClick={() => {
                    if (k === 'lines' && step === 'straighten') detectLinesNow();
                    else setStep(k);
                  }}
                >
                  {lang === 'hi' ? hi : en}
                </button>
              ))}
            </div>

            {/* STEP 1: PHOTO */}
            {step === 'photo' && (
              <section>
                <p class="body-copy">
                  {lang === 'hi'
                    ? 'अपने काग़ज़ की साफ़ फ़ोटो दिन की रोशनी में खींचिए या चुनिए। फ़ोटो इसी फ़ोन में रहती है। कहीं भेजी नहीं जाती।'
                    : 'Choose or take a clear daylight photo of your document. Your photo stays on this device and is never uploaded.'}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                  <label class="btn" style={{ cursor: 'pointer' }}>
                    {lang === 'hi' ? 'फ़ोटो चुनिए या खींचिए' : 'Choose or take photo'}
                    <input type="file" accept="image/*" class="file-control" onChange={onPhotoUpload} />
                  </label>
                  <label class="btn btn-secondary" style={{ cursor: 'pointer' }}>
                    {lang === 'hi' ? 'सहेजी हुई फ़ाइल खोलिए (.json)' : 'Re-open saved file (.json)'}
                    <input type="file" accept=".json" class="file-control" onChange={onImportJson} />
                  </label>
                </div>
                <label
                  htmlFor="paper-title"
                  class="note-text"
                  style={{ display: 'block', marginBottom: '4px' }}
                >
                  {lang === 'hi' ? 'काग़ज़ का नाम (छपाई के लिए):' : 'Document title (for print):'}
                </label>
                <input
                  id="paper-title"
                  maxLength={512}
                  class="field-input"
                  style={{ width: '100%', maxWidth: '460px' }}
                  value={transcript.title}
                  onInput={(e) =>
                    setTranscript((t) => ({ ...t, title: (e.target as HTMLInputElement).value }))
                  }
                />
                <p class="note-text" style={{ marginTop: '10px' }}>
                  {lang === 'hi'
                    ? 'दूसरे का फ़ोन है? काम के बाद नीचे “काग़ज़ बाँधिए” से मिटा दीजिए।'
                    : 'Using someone else’s phone? Erase your photo with “Tie up the paper” below when finished.'}
                </p>
              </section>
            )}

            {/* STEP 2: STRAIGHTEN & CONTRAST */}
            {step === 'straighten' && (
              <section>
                <p class="body-copy">
                  {lang === 'hi'
                    ? 'नीले चौखटे के कोने खींचकर लिखावट के किनारों पर रखिए। चौखटे के बाहर की मेज़, उँगली या छपी लाइन नहीं पढ़ी जाएगी।'
                    : 'Drag the corners of the blue frame to the edges of the writing. Table, fingers or print outside the frame are left out.'}
                </p>
                <CropBox src={preview || imageUrl} edges={edges} onChange={setEdges} lang={lang} />
                <div class="bench-tools">
                  <button type="button" class="btn" onClick={detectLinesNow}>
                    {lang === 'hi' ? 'लाइनें खोजिए →' : 'Find lines →'}
                  </button>
                  <button type="button" class="btn-plain" onClick={quarterLeft}>
                    {lang === 'hi' ? '↺ 90° बाएँ' : '↺ 90° left'}
                  </button>
                  <button type="button" class="btn-plain" onClick={quarterRight}>
                    {lang === 'hi' ? '↻ 90° दाएँ' : '↻ 90° right'}
                  </button>
                  <button
                    type="button"
                    class={`btn-plain${bwMode ? ' active' : ''}`}
                    aria-pressed={bwMode}
                    onClick={() => setBwMode((v) => !v)}
                  >
                    {lang === 'hi' ? 'काला-सफ़ेद' : 'Black & white'}
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px 24px', marginBottom: '14px' }}>
                  <label class="note-text">
                    {lang === 'hi' ? `झुकाव (${fineTilt.toFixed(1)}°)` : `Tilt (${fineTilt.toFixed(1)}°)`}
                    <input
                      type="range"
                      min="-15"
                      max="15"
                      step="0.5"
                      value={fineTilt}
                      onInput={(e) => setFineTilt(Number((e.target as HTMLInputElement).value))}
                      style={{ display: 'block', width: '200px' }}
                    />
                  </label>
                  <label class="note-text">
                    {lang === 'hi'
                      ? `गहराई (${Math.round(contrast * 100)}%)`
                      : `Contrast (${Math.round(contrast * 100)}%)`}
                    <input
                      type="range"
                      min="0.6"
                      max="2.2"
                      step="0.1"
                      value={contrast}
                      onInput={(e) => setContrast(Number((e.target as HTMLInputElement).value))}
                      style={{ display: 'block', width: '200px' }}
                    />
                  </label>
                </div>
              </section>
            )}

            {/* STEP 3: LINES */}
            {step === 'lines' && (
              <section>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '10px',
                    alignItems: 'center',
                    marginBottom: '12px',
                  }}
                >
                  <button type="button" class="btn-plain" onClick={detectLinesNow}>
                    {lang === 'hi' ? 'फिर से लाइनें खोजिए' : 'Re-detect lines'}
                  </button>
                  <button
                    type="button"
                    class="btn-plain"
                    onClick={() => {
                      remember();
                      const lastBottom = transcript.lines.at(-1)?.bottom ?? 0;
                      setActiveLineIdx(transcript.lines.length);
                      setActiveWordIdx(0);
                      const h = Math.min(imageDims.h, Math.max(40, Math.round(imageDims.h / 12)));
                      setTranscript((t) => ({
                        ...t,
                        lines: [
                          ...t.lines,
                          {
                            top: Math.min(imageDims.h - h, lastBottom + 4),
                            bottom: Math.min(imageDims.h, lastBottom + h),
                            done: false,
                            words: [],
                          },
                        ],
                      }));
                    }}
                  >
                    {lang === 'hi' ? '+ लाइन जोड़िए' : '+ Add line'}
                  </button>
                  {previous && (
                    <button
                      type="button"
                      class="btn-plain"
                      onClick={() => {
                        resetView();
                        setImageUrl(previous.url);
                        setTranscript(previous.paper);
                        setPrevious(null);
                      }}
                    >
                      {lang === 'hi' ? 'वापस कीजिए' : 'Undo'}
                    </button>
                  )}
                  <button type="button" class="btn" onClick={() => setStep('read')}>
                    {lang === 'hi' ? 'पढ़ना शुरू कीजिए →' : 'Read lines →'}
                  </button>
                </div>

                {transcript.lines.length === 0 ? (
                  <div class="doubt-box">
                    {lang === 'hi'
                      ? 'लाइनें नहीं मिलीं। “+ लाइन जोड़िए” से लाइन ख़ुद बनाइए या तस्वीर का कंट्रास्ट बढ़ाइए।'
                      : 'No lines found automatically. Add lines manually with “+ Add line” or raise contrast.'}
                  </div>
                ) : (
                  <p class="note-text" style={{ marginTop: 0 }}>
                    {lang === 'hi'
                      ? `${transcript.lines.length} लाइनें मिलीं। किसी लाइन को चुनकर ऊपर-नीचे खिसकाइए या हटाइए।`
                      : `${transcript.lines.length} lines found. Tap a band to adjust or delete it.`}
                  </p>
                )}

                <div style={{ position: 'relative', display: 'inline-block', maxWidth: '100%' }}>
                  <img
                    src={imageUrl}
                    alt={lang === 'hi' ? 'लाइनों के साथ काग़ज़' : 'Document with line bands'}
                    style={{ maxWidth: '100%', display: 'block', filter: 'grayscale(1)' }}
                  />
                  {transcript.lines.map((ln, idx) => {
                    const topPct = (ln.top / Math.max(1, imageDims.h)) * 100;
                    const hPct = ((ln.bottom - ln.top) / Math.max(1, imageDims.h)) * 100;
                    const isAct = idx === activeLineIdx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setActiveLineIdx(idx);
                          setActiveWordIdx(0);
                        }}
                        style={{
                          position: 'absolute',
                          left: 0,
                          right: 0,
                          top: `${topPct}%`,
                          height: `${hPct}%`,
                          background: isAct
                            ? 'color-mix(in srgb, var(--stamp) 18%, transparent)'
                            : 'transparent',
                          border: 0,
                          borderTop: `1.5px solid ${isAct ? 'var(--stamp)' : 'var(--rule-strong)'}`,
                          borderBottom: `1.5px solid ${isAct ? 'var(--stamp)' : 'var(--rule-strong)'}`,
                          cursor: 'pointer',
                          textAlign: 'left',
                          padding: '2px 6px',
                        }}
                        aria-label={`${T.line[lang]} ${idx + 1}`}
                      >
                        <span
                          style={{
                            background: isAct ? 'var(--stamp)' : 'var(--cloth)',
                            color: 'var(--thread)',
                            fontSize: '12px',
                            padding: '1px 5px',
                          }}
                        >
                          {idx + 1}
                        </span>
                      </button>
                    );
                  })}
                  {spotHits?.map((hit, i) => (
                    <div
                      key={i}
                      style={{
                        position: 'absolute',
                        left: `${(hit.box.x / Math.max(1, imageDims.w)) * 100}%`,
                        top: `${(hit.box.y / Math.max(1, imageDims.h)) * 100}%`,
                        width: `${(hit.box.width / Math.max(1, imageDims.w)) * 100}%`,
                        height: `${(hit.box.height / Math.max(1, imageDims.h)) * 100}%`,
                        border: '2.5px solid var(--stamp)',
                        pointerEvents: 'none',
                      }}
                    />
                  ))}
                </div>

                {activeLine && (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '12px',
                      alignItems: 'center',
                      marginTop: '12px',
                    }}
                  >
                    {(['top', 'bottom'] as const).map((edge) => (
                      <label key={edge}>
                        {lang === 'hi' ? (edge === 'top' ? 'ऊपरी किनारा' : 'निचला किनारा') : edge}
                        <input
                          type="range"
                          min={edge === 'top' ? 0 : activeLine.top + 1}
                          max={edge === 'top' ? activeLine.bottom - 1 : imageDims.h}
                          value={activeLine[edge]}
                          onInput={(e) => {
                            const y = Number(e.currentTarget.value);
                            setTranscript((t) => ({
                              ...t,
                              lines: t.lines.map((l, i) => (i === activeLineIdx ? { ...l, [edge]: y } : l)),
                            }));
                          }}
                        />
                      </label>
                    ))}
                    <strong>
                      {T.line[lang]} {activeLineIdx + 1}
                    </strong>
                    <button
                      type="button"
                      class="btn-plain"
                      onClick={() =>
                        setTranscript((t) => ({
                          ...t,
                          lines: t.lines.map((l, i) =>
                            i === activeLineIdx ? { ...l, top: Math.max(0, l.top - 10) } : l,
                          ),
                        }))
                      }
                    >
                      {lang === 'hi' ? 'ऊपर बढ़ाएँ' : 'Expand top'}
                    </button>
                    <button
                      type="button"
                      class="btn-plain"
                      onClick={() =>
                        setTranscript((t) => ({
                          ...t,
                          lines: t.lines.map((l, i) =>
                            i === activeLineIdx ? { ...l, bottom: Math.min(imageDims.h, l.bottom + 10) } : l,
                          ),
                        }))
                      }
                    >
                      {lang === 'hi' ? 'नीचे बढ़ाएँ' : 'Expand bottom'}
                    </button>
                    <button
                      type="button"
                      class="btn-plain"
                      onClick={() => {
                        remember();
                        setTranscript((t) => ({
                          ...t,
                          lines: t.lines.filter((_, i) => i !== activeLineIdx),
                        }));
                        setActiveLineIdx((i) => Math.max(0, i - 1));
                        setActiveWordIdx(0);
                      }}
                    >
                      {lang === 'hi' ? 'यह लाइन हटाइए' : 'Delete line'}
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* STEP 4: READ LINE BY LINE */}
            {step === 'read' && !activeLine && (
              <button type="button" class="btn" onClick={() => setStep('straighten')}>
                {lang === 'hi' ? 'पहले लाइनें खोजिए' : 'Find lines first'}
              </button>
            )}
            {step === 'read' && activeLine && (
              <section>
                {/* Ink and the word being typed stay on screen together while the letters below scroll. */}
                <div class="bench-strip">
                  <div class="line-switch">
                    <button
                      type="button"
                      class="btn-plain"
                      disabled={activeLineIdx === 0}
                      aria-label={lang === 'hi' ? 'पिछली पंक्ति' : 'Previous line'}
                      onClick={() => goToLine(activeLineIdx - 1)}
                    >
                      ←
                    </button>
                    <label>
                      {T.line[lang]}{' '}
                      <select
                        class="field-input tabular"
                        value={activeLineIdx}
                        onChange={(e) => goToLine(Number(e.currentTarget.value))}
                      >
                        {transcript.lines.map((_, idx) => (
                          <option key={idx} value={idx}>
                            {idx + 1} / {transcript.lines.length}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      class="btn-plain"
                      disabled={activeLineIdx === transcript.lines.length - 1}
                      aria-label={lang === 'hi' ? 'अगली पंक्ति' : 'Next line'}
                      onClick={() => goToLine(activeLineIdx + 1)}
                    >
                      →
                    </button>
                  </div>

                  {/* Zoomed active line image */}
                  <section
                    // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard-scrollable overflow strip for WCAG 2.2 AA
                    tabIndex={0}
                    aria-label={lang === 'hi' ? 'चुनी हुई पंक्ति की तस्वीर' : 'Selected line image'}
                    style={{
                      overflowX: 'auto',
                      maxWidth: '100%',
                      borderTop: '2px solid var(--ink)',
                      borderBottom: '1.5px solid var(--rule)',
                      padding: '6px 0',
                    }}
                  >
                    <div style={{ position: 'relative', width: lineWidth + 'px', height: zoom + 'px' }}>
                      <canvas ref={lineCanvasRef} style={{ display: 'block' }} />
                      <canvas
                        ref={traceCanvasRef}
                        width={lineWidth}
                        height={zoom}
                        style={{
                          position: 'absolute',
                          left: 0,
                          top: 0,
                          pointerEvents: drawOnPhoto ? 'auto' : 'none',
                          background: 'transparent',
                          touchAction: 'none',
                          cursor: 'crosshair',
                          display: 'block',
                        }}
                        onPointerDown={(e) => {
                          const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
                          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                          drawingRef.current = true;
                          traceStrokesRef.current.push([[e.clientX - rect.left, e.clientY - rect.top]]);
                          redrawTrace();
                        }}
                        onPointerMove={(e) => {
                          if (!drawingRef.current) return;
                          const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
                          traceStrokesRef.current.at(-1)?.push([e.clientX - rect.left, e.clientY - rect.top]);
                          redrawTrace();
                        }}
                        onPointerCancel={() => {
                          drawingRef.current = false;
                        }}
                        onPointerUp={() => {
                          if (!drawingRef.current) return;
                          drawingRef.current = false;
                          runTraceMatch();
                        }}
                      />
                    </div>
                  </section>

                  <div class="bench-tools">
                    <button
                      type="button"
                      class="btn-plain"
                      aria-pressed={!drawOnPhoto}
                      onClick={() => setDrawOnPhoto(false)}
                    >
                      {lang === 'hi' ? 'खिसकाइए' : 'Move'}
                    </button>
                    <button
                      type="button"
                      class="btn-plain"
                      aria-pressed={drawOnPhoto}
                      onClick={() => {
                        setDrawOnPhoto(true);
                        setReadMode('trace');
                      }}
                    >
                      {lang === 'hi' ? 'उँगली फेरिए' : 'Trace on photo'}
                    </button>
                    <button
                      type="button"
                      class="btn-plain"
                      onClick={() => {
                        clearTrace();
                        setZoom(zoom === 110 ? 190 : 110);
                      }}
                    >
                      {zoom === 110 ? '＋' : '−'} {lang === 'hi' ? 'आकार' : 'Zoom'}
                    </button>
                  </div>
                  {/* Current line words bar right under the line strip so worked words are visible immediately */}
                  <div class="word-bar" ref={wordBarRef}>
                    {activeLine?.words.map((w, wi) => {
                      const isSel = wi === activeWordIdx;
                      const isDoubt = uncertain(w);
                      return (
                        <button
                          key={wi}
                          type="button"
                          aria-pressed={isSel}
                          onClick={() => {
                            setSpotHits(null);
                            setActiveWordIdx(wi);
                            setShowMoreReadings(false);
                          }}
                          style={{
                            flexShrink: 0,
                            background: isSel
                              ? 'var(--stamp-tint)'
                              : isDoubt
                                ? 'var(--doubt-tint)'
                                : 'transparent',
                            border: `1.5px solid ${isSel ? 'var(--stamp)' : isDoubt ? 'var(--doubt)' : 'var(--rule)'}`,
                            borderRadius: '3px',
                            padding: '6px 12px',
                            minHeight: '44px',
                            fontFamily: 'var(--font-display)',
                            fontSize: '22px',
                            color: 'var(--ink)',
                            cursor: 'pointer',
                          }}
                        >
                          {w.chosen ?? (w.written || '…')}
                          {isDoubt && (
                            <span
                              class="doubt-label"
                              style={{ fontSize: '14px', fontFamily: 'var(--font-body)', marginLeft: '5px' }}
                            >
                              ?
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {activeWord?.mode === 'word' &&
                  lexicon &&
                  activeWord.written.length >= 6 &&
                  activeWord.written.length <= 128 &&
                  !/\p{N}/u.test(activeWord.written) && (
                    <button
                      type="button"
                      class="btn-link"
                      onClick={() => {
                        const parts = suggestBreaks(activeWord.written, lexicon);
                        if (
                          parts.length > 1 &&
                          window.confirm(
                            parts.join(' · ') + (lang === 'hi' ? ' — ऐसे बाँटें?' : ' — Split here?'),
                          )
                        ) {
                          updateWords((words) => [
                            ...words.slice(0, activeWordIdx),
                            ...parts.map((p) => ({
                              written: p,
                              mode: 'word' as const,
                              chosen: null,
                              unsure: false,
                            })),
                            ...words.slice(activeWordIdx + 1),
                          ]);
                        }
                      }}
                    >
                      {lang === 'hi' ? 'शब्द तोड़ने का सुझाव' : 'Suggest word breaks'}
                    </button>
                  )}

                {/* Two modes: Trace letter vs Full chart */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '8px',
                    alignItems: 'center',
                    marginTop: '14px',
                  }}
                >
                  <button
                    type="button"
                    class={`btn-plain${readMode === 'trace' ? ' active' : ''}`}
                    aria-pressed={readMode === 'trace'}
                    onClick={() => {
                      setReadMode('trace');
                      setDrawOnPhoto(true);
                    }}
                  >
                    {lang === 'hi' ? 'अक्षर मिलाइए' : 'Trace letter'}
                  </button>
                  <button
                    type="button"
                    class={`btn-plain${readMode === 'chart' ? ' active' : ''}`}
                    aria-pressed={readMode === 'chart'}
                    onClick={() => {
                      setReadMode('chart');
                      setDrawOnPhoto(false);
                    }}
                  >
                    {T.chart[lang]}
                  </button>
                </div>

                {readMode === 'trace' ? (
                  <div style={{ marginTop: '12px' }}>
                    <p class="note-text" style={{ margin: '0 0 6px' }}>
                      {T.trace[lang]}
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'flex-start' }}>
                      <div>
                        <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                          <button type="button" class="btn-plain" onClick={clearTrace}>
                            {lang === 'hi' ? 'साफ़ कीजिए' : 'Clear'}
                          </button>
                          <button type="button" class="btn-plain" onClick={runTraceMatch}>
                            {lang === 'hi' ? 'मिलाइए' : 'Match'}
                          </button>
                        </div>
                      </div>

                      <div style={{ flex: '1 1 240px' }}>
                        <div class="note-text" style={{ marginBottom: '6px' }}>
                          {T.choices[lang]}{' '}
                          {lang === 'hi' ? '(1880 के असली उदाहरणों के साथ)' : '(with real 1880 examples)'}
                        </div>
                        {traceHint && <div class="doubt-box">{traceHint}</div>}
                        {traceMatches.length > 0 ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                            {traceMatches.slice(matchesShown - MATCHES_SHOWN, matchesShown).map((m) => (
                              <button
                                key={m.sign}
                                type="button"
                                class="btn-plain"
                                onClick={() => {
                                  appendCharToCurrentWord(m.sign);
                                  clearTrace();
                                }}
                                style={{
                                  minWidth: '72px',
                                  padding: '8px',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                              >
                                <span
                                  style={{
                                    fontFamily: 'var(--font-display)',
                                    fontSize: '28px',
                                    fontWeight: 400,
                                    lineHeight: 1.1,
                                  }}
                                >
                                  {m.alike.join('/')}
                                </span>
                                <span style={{ display: 'flex', gap: '2px' }}>
                                  {m.examples.slice(0, 2).map((f) => (
                                    <LetterSprite key={f} file={f} size={32} />
                                  ))}
                                </span>
                              </button>
                            ))}
                            <button
                              type="button"
                              class="btn-plain"
                              onClick={() =>
                                setMatchesShown((n) =>
                                  n >= traceMatches.length ? MATCHES_SHOWN : n + MATCHES_SHOWN,
                                )
                              }
                            >
                              {matchesShown >= traceMatches.length
                                ? lang === 'hi'
                                  ? 'पहले पाँच फिर दिखाइए'
                                  : 'Back to the first five'
                                : lang === 'hi'
                                  ? 'अगले पाँच अक्षर'
                                  : 'Next five letters'}
                            </button>
                            <p class="note-text" style={{ margin: 0 }}>
                              {lang === 'hi'
                                ? `हो सकता है सही अक्षर यहाँ न हो। प्लेट XIII के छाँटे हुए अक्षरों में वह पहले पाँच में 100 में ${Math.round(visionResults.xiiiTracing.top5Pct)} बार था, पर एक नई लिखावट पर हाथ से जाँचने में 10 में 5 बार ही। न मिले तो अगले पाँच या “पूरी सूची” देखिए।`
                                : `The right letter may be missing here. On selected Plate XIII letters it was in the first five ${Math.round(visionResults.xiiiTracing.top5Pct)} times in 100, but in a trial by hand on a new hand only 5 times in 10. If you do not see it, try the next five or the full chart.`}
                            </p>
                          </div>
                        ) : (
                          <p class="note-text">
                            {drawOnPhoto
                              ? lang === 'hi'
                                ? 'ऊपर फ़ोटो पर एक अक्षर बनाइए। उससे मिलते पाँच अक्षर यहाँ दिखेंगे।'
                                : 'Trace a letter directly on the line above to see five look-alikes.'
                              : lang === 'hi'
                                ? 'अभी “खिसकाइए” चालू है। अक्षर बनाने के लिए ऊपर “उँगली फेरिए” दबाइए, या “पूरी सूची” चुनिए।'
                                : 'Move mode is active. Tap “Trace on photo” above to draw on the line, or switch to “Full chart”.'}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Full chart with real 1880 Plate I/II sprites */
                  <div class="letter-chart">
                    {CHART_LETTERS.map((ch) => {
                      const sample = SPRITE_BY_CHAR.get(ch);
                      return (
                        <button
                          key={ch}
                          type="button"
                          class="btn-plain"
                          onClick={() => appendCharToCurrentWord(ch)}
                          style={{
                            minWidth: '58px',
                            minHeight: '64px',
                            padding: '4px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '2px',
                          }}
                        >
                          <span
                            style={{
                              fontFamily: 'var(--font-display)',
                              fontSize: '22px',
                              fontWeight: 400,
                              lineHeight: 1.1,
                            }}
                          >
                            {ch}
                          </span>
                          {sample && <LetterSprite file={sample.file} size={28} />}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Vowel sign row (never traced, always 1 tap away) */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '5px',
                    marginTop: '12px',
                    alignItems: 'center',
                  }}
                >
                  <span class="note-text" style={{ marginRight: '4px' }}>
                    {lang === 'hi' ? 'मात्रा:' : 'Vowels:'}
                  </span>
                  {VOWEL_SIGNS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      class="btn-plain"
                      style={{
                        minWidth: '44px',
                        minHeight: '44px',
                        padding: '4px',
                        fontFamily: 'var(--font-display)',
                        fontSize: '22px',
                        fontWeight: 400,
                      }}
                      onClick={() => appendCharToCurrentWord(v)}
                    >
                      क{v}
                    </button>
                  ))}
                  <button type="button" class="btn-plain" onClick={startNewWord}>
                    {lang === 'hi' ? '+ नया शब्द' : '+ New word'}
                  </button>
                  <button
                    type="button"
                    class="btn-plain"
                    onClick={() =>
                      updateWords((words) =>
                        words.map((w, i) =>
                          i === activeWordIdx ? editWritten(w, [...w.written].slice(0, -1).join('')) : w,
                        ),
                      )
                    }
                  >
                    ⌫
                  </button>
                </div>

                {/* Look-alike warning for last typed letter */}
                {activeWord &&
                  activeWord.written &&
                  (() => {
                    const lastChar = [...activeWord.written].at(-1) ?? '';
                    const alike = LOOKALIKES_BY_CHAR.get(lastChar);
                    if (!alike || alike.length === 0) return null;
                    return (
                      <p class="note-text" style={{ margin: '8px 0 0' }}>
                        <strong>{lang === 'hi' ? 'ये अक्षर मिलते-जुलते हैं:' : 'Look-alike letters:'}</strong>{' '}
                        {lastChar} ↔ {alike.map((a) => a.looksLike).join(', ')}{' '}
                        {lang === 'en' && `(${alike[0]!.reason})`}
                      </p>
                    );
                  })()}

                {/* Active Word Panel */}
                {activeWord && (
                  <section class="rule-top" aria-label={lang === 'hi' ? 'चुना गया शब्द' : 'Active word panel'}>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '10px',
                        alignItems: 'center',
                        marginBottom: '10px',
                      }}
                    >
                      {activeWord.mode !== 'number' && (
                        <>
                          <label htmlFor="word-written-edit" class="note-text">
                            {T.asWritten[lang]}:
                          </label>
                          <input
                            ref={wordEditRef}
                            id="word-written-edit"
                            maxLength={128}
                            class="field-input"
                            style={{ fontFamily: 'var(--font-display)', fontSize: '22px', width: '210px' }}
                            value={activeWord.written}
                            onInput={(e) => {
                              const val = (e.target as HTMLInputElement).value;
                              updateWords((words) =>
                                words.map((w, i) => (i === activeWordIdx ? editWritten(w, val) : w)),
                              );
                            }}
                          />
                        </>
                      )}
                      <button
                        type="button"
                        class={`btn-plain${activeWord.mode === 'name' ? ' active' : ''}`}
                        aria-pressed={activeWord.mode === 'name'}
                        onClick={() =>
                          updateWords((words) =>
                            words.map((w, i) =>
                              i === activeWordIdx
                                ? {
                                    ...w,
                                    mode: w.mode === 'name' ? 'word' : 'name',
                                    chosen: null,
                                    marks: undefined,
                                    quantity: undefined,
                                  }
                                : w,
                            ),
                          )
                        }
                      >
                        {T.nameSwitch[lang]}{' '}
                        {cue && activeWord.mode !== 'name' ? (lang === 'hi' ? '(नाम?)' : '(name?)') : ''}
                      </button>
                      <button
                        type="button"
                        class={`btn-plain${activeWord.mode === 'number' ? ' active' : ''}`}
                        aria-pressed={activeWord.mode === 'number'}
                        onClick={() =>
                          updateWords((words) =>
                            words.map((w, i) =>
                              i === activeWordIdx
                                ? {
                                    ...w,
                                    mode: w.mode === 'number' ? 'word' : 'number',
                                    chosen: null,
                                    marks: w.mode === 'number' ? undefined : w.written,
                                    quantity: undefined,
                                  }
                                : w,
                            ),
                          )
                        }
                      >
                        {T.numberSwitch[lang]}
                      </button>
                      <button
                        type="button"
                        class={`btn-plain${activeWord.unsure ? ' active' : ''}`}
                        aria-pressed={activeWord.unsure}
                        onClick={() =>
                          updateWords((words) =>
                            words.map((w, i) => (i === activeWordIdx ? { ...w, unsure: !w.unsure } : w)),
                          )
                        }
                      >
                        {T.notSure[lang]}
                      </button>
                      <details style={{ width: '100%' }}>
                        <summary>{T.whereElse[lang]}</summary>
                        <p>
                          {lang === 'hi'
                            ? 'नीली पट्टी को उस शब्द पर रखिए जिसे फिर से खोजना है।'
                            : 'Place the blue band over the word to find.'}
                        </p>
                        <div style={{ position: 'relative', background: 'white' }}>
                          <svg
                            class="print-crop"
                            viewBox={`0 ${activeLine.top} ${imageDims.w} ${activeLine.bottom - activeLine.top}`}
                            role="img"
                            aria-label={T.line[lang]}
                          >
                            <image href={imageUrl} width={imageDims.w} height={imageDims.h} />
                          </svg>
                          <div
                            style={{
                              position: 'absolute',
                              inset: `0 ${100 - region.end}% 0 ${region.start}%`,
                              background: '#184adc33',
                              border: '2px solid #184adc',
                            }}
                          />
                        </div>
                        <label>
                          {lang === 'hi' ? 'शुरू' : 'Start'}{' '}
                          <input
                            type="range"
                            min="0"
                            max={region.end - 1}
                            value={region.start}
                            onInput={(e) => {
                              setSpotHits(null);
                              setRegion({ ...region, start: Number(e.currentTarget.value) });
                            }}
                          />
                        </label>
                        <label>
                          {lang === 'hi' ? 'अंत' : 'End'}{' '}
                          <input
                            type="range"
                            min={region.start + 1}
                            max="100"
                            value={region.end}
                            onInput={(e) => {
                              setSpotHits(null);
                              setRegion({ ...region, end: Number(e.currentTarget.value) });
                            }}
                          />
                        </label>
                        <button type="button" class="btn-plain" disabled={spotting} onClick={runSpotOnBench}>
                          {spotting ? (lang === 'hi' ? 'खोज रहे हैं…' : 'Searching…') : T.whereElse[lang]}
                        </button>
                      </details>
                    </div>

                    {spotHits && (
                      <div class="doubt-box" style={{ marginTop: '6px' }}>
                        {spotHits.length > 0
                          ? `${T.foundAlike[lang]} (${spotHits.length} — ${lang === 'hi' ? '“3. लाइनें” में नीले डिब्बे देखें' : 'see blue boxes in step 3'})`
                          : lang === 'hi'
                            ? 'ऐसी और जगह नहीं मिली।'
                            : 'No other look-alike place found on this page.'}
                      </div>
                    )}

                    {/* NAME MODE */}
                    {activeWord.mode === 'name' && (
                      <div class="doubt-box">
                        <p style={{ margin: '0 0 6px', fontWeight: 600 }}>{T.nameNote[lang]}</p>
                        <button
                          class="btn-plain"
                          type="button"
                          disabled={!activeWord.written}
                          onClick={() =>
                            updateWords((ws) =>
                              ws.map((w, i) => (i === activeWordIdx ? { ...w, chosen: w.written } : w)),
                            )
                          }
                        >
                          {lang === 'hi' ? 'जैसा लिखा है वैसा रखिए' : 'Keep as written'}
                        </button>
                        {wordResult?.letters.map((lc, idx) =>
                          lc.also.length > 0 ? (
                            <div key={idx} class="note-text">
                              {lc.written} → {lc.also.map((a) => a.letter).join(', ')}
                            </div>
                          ) : null,
                        )}
                      </div>
                    )}

                    {/* NUMBER MODE */}
                    {activeWord.mode === 'number' && (
                      <div style={{ padding: '10px 0' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                          {(['land', 'money', 'weight'] as const).map((q) => (
                            <button
                              key={q}
                              type="button"
                              class={`btn-plain${numQty === q ? ' active' : ''}`}
                              onClick={() => setNumQty(q)}
                            >
                              {q === 'land'
                                ? lang === 'hi'
                                  ? 'ज़मीन'
                                  : 'Land'
                                : q === 'money'
                                  ? lang === 'hi'
                                    ? 'पैसा'
                                    : 'Money'
                                  : lang === 'hi'
                                    ? 'तौल'
                                    : 'Weight'}
                            </button>
                          ))}
                          <input
                            maxLength={128}
                            aria-label={lang === 'hi' ? 'अंक के निशान' : 'Number marks'}
                            class="field-input tabular"
                            value={numMarks}
                            onInput={(e) => setNumMarks((e.target as HTMLInputElement).value)}
                          />
                        </div>
                        <div class="bench-tools">
                          {['|', '-', 'S', 'o', ')', '१', '२', '३', '४', '५', '६', '७', '८', '९', '०'].map(
                            (k) => (
                              <button
                                type="button"
                                key={k}
                                class="btn-plain"
                                onClick={() => setNumMarks(numMarks + k)}
                              >
                                {k}
                              </button>
                            ),
                          )}
                        </div>
                        {!numQty ? (
                          <p>{lang === 'hi' ? 'पहले इकाई चुनिए।' : 'Choose the quantity first.'}</p>
                        ) : (
                          <>
                            {marksToUnicode(numMarks)}{' '}
                            {numberChoices(activeWord, lang).length === 0 &&
                              (lang === 'hi' ? 'निशान फिर से देखिए।' : 'Check the marks.')}
                            {numberChoices(activeWord, lang).map((txt, i) => (
                              <button
                                type="button"
                                key={i}
                                class="btn-plain"
                                onClick={() =>
                                  updateWords((ws) =>
                                    ws.map((w, j) => (j === activeWordIdx ? { ...w, chosen: txt } : w)),
                                  )
                                }
                              >
                                {txt}
                              </button>
                            ))}
                            {numberNotes(activeWord, lang) && (
                              <p class="doubt-label">{numberNotes(activeWord, lang)}</p>
                            )}
                            {numberChoices(activeWord, lang).length > 1 && (
                              <p class="doubt-label">
                                {lang === 'hi'
                                  ? 'एक से ज़्यादा मतलब हैं। सभी छपेंगे।'
                                  : 'Ambiguous. All readings will print.'}
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {/* WORD MODE CANDIDATES */}
                    {activeWord.mode === 'word' && wordResult && (
                      <div>
                        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                          {(showMoreReadings ? wordResult.readings : wordResult.readings.slice(0, 4)).map(
                            (r, idx) => {
                              const picked = activeWord.chosen === r.text;
                              return (
                                <li
                                  key={`${r.text}-${idx}`}
                                  style={{
                                    padding: '6px 0',
                                    borderBottom: '1px solid var(--rule)',
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: '6px 14px',
                                    alignItems: 'center',
                                  }}
                                >
                                  <button
                                    type="button"
                                    class={`btn-plain${picked ? ' active' : ''}`}
                                    style={{
                                      fontFamily: 'var(--font-display)',
                                      fontSize: '22px',
                                      fontWeight: 400,
                                    }}
                                    onClick={() =>
                                      updateWords((words) =>
                                        words.map((w, i) =>
                                          i === activeWordIdx ? { ...w, chosen: r.text } : w,
                                        ),
                                      )
                                    }
                                  >
                                    {r.text}
                                  </button>
                                  <span class="note-text">
                                    {r.kind === 'as-written'
                                      ? T.asWritten[lang]
                                      : r.rules.length > 0
                                        ? ruleReasons(r.rules, lang)
                                        : lang === 'hi'
                                          ? 'नुक़्ता / चंद्रबिंदु अंतर'
                                          : 'Nukta/nasal variant'}
                                    {r.maybeMisprint && <em> ({T.maybeMisprint[lang]})</em>}
                                  </span>
                                </li>
                              );
                            },
                          )}
                        </ul>
                        <p class="note-text">{listNote(wordResult, lang)}</p>
                        {!showMoreReadings && wordResult.readings.length > 4 && (
                          <button type="button" class="btn-link" onClick={() => setShowMoreReadings(true)}>
                            {lang === 'hi' ? 'और दिखाइए' : 'Show more'}
                          </button>
                        )}
                      </div>
                    )}
                  </section>
                )}
              </section>
            )}

            {/* "काग़ज़ बाँधिए" — red bahi cord tie-up control (spec §9.3 & §10.5) */}
            <section class="rule-top" style={{ marginTop: '36px' }}>
              <button
                type="button"
                class="btn-plain"
                aria-expanded={tieOpen}
                onClick={() => setTieOpen((v) => !v)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 16px',
                  borderColor: 'var(--cloth)',
                }}
              >
                <span style={{ fontFamily: 'var(--font-display)', fontSize: '22px', fontWeight: 400 }}>
                  {T.tieUp[lang]}
                </span>
                {/* Red bahi cord bow SVG — tightens smoothly over 300ms */}
                <svg width="110" height="28" viewBox="0 0 110 28" aria-hidden="true">
                  <path d="M2 14 H108" stroke="var(--cloth)" stroke-width="2.5" />
                  <path
                    d={
                      tieOpen
                        ? 'M55 14 C47 7, 42 10, 45 14 C48 18, 52 15, 55 14 C58 15, 62 18, 65 14 C68 10, 63 7, 55 14'
                        : 'M55 14 C42 4, 34 9, 39 14 C44 19, 50 16, 55 14 C60 16, 66 19, 71 14 C76 9, 68 4, 55 14'
                    }
                    fill="none"
                    stroke="var(--cloth)"
                    stroke-width="2.2"
                    style={{ transition: 'd 300ms ease-out' }}
                  />
                </svg>
              </button>

              {tieOpen && (
                <div style={{ padding: '14px 0', display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                  <button type="button" class="btn" onClick={() => window.print()}>
                    {T.print[lang]} (A4)
                  </button>
                  <button
                    type="button"
                    class="btn btn-secondary"
                    onClick={() =>
                      downloadBlob(
                        transcriptToText(transcript, lang),
                        'kaithikunji-reading.txt',
                        'text/plain;charset=utf-8',
                      )
                    }
                  >
                    {lang === 'hi' ? 'टेक्स्ट उतारिए (.txt)' : 'Download text (.txt)'}
                  </button>
                  <button
                    type="button"
                    class="btn btn-secondary"
                    onClick={() => {
                      let photo = imageUrl;
                      if (!photo.startsWith('data:') && sourceImgRef.current)
                        photo = straighten(sourceImgRef.current, 0, whole, 1, false).toDataURL(
                          'image/jpeg',
                          0.95,
                        );
                      downloadBlob(
                        JSON.stringify(
                          {
                            warning: WARNING_BOTH,
                            ...transcript,
                            imageDataUrl: photo,
                            summary,
                            unreadLines: countUnread(transcript),
                            help: lang === 'hi' ? CERTIFIED_HI : CERTIFIED_EN,
                            text: transcriptToText(transcript, lang),
                            endWarning: WARNING_BOTH,
                          },
                          null,
                          2,
                        ),
                        'kaithikunji-paper.json',
                        'application/json',
                      );
                    }}
                  >
                    {lang === 'hi' ? 'फ़ाइल उतारिए (.json)' : 'Save file (.json)'}
                  </button>
                  {!confirmErase ? (
                    <button type="button" class="btn-plain" onClick={() => setConfirmErase(true)}>
                      {lang === 'hi' ? 'मिटा दीजिए' : 'Erase from this device'}
                    </button>
                  ) : (
                    <div class="doubt-box" style={{ width: '100%' }}>
                      <p style={{ margin: '0 0 8px' }}>
                        {lang === 'hi'
                          ? 'फ़ोटो और सारा काम इस फ़ोन से मिट जाएगा। मिटाएँ?'
                          : 'Your photo and all work will be erased from this device. Erase?'}
                      </p>
                      <div style={{ display: 'flex', gap: '10px' }}>
                        <button type="button" class="btn" onClick={eraseAll}>
                          {lang === 'hi' ? 'हाँ, मिटा दीजिए' : 'Yes, erase'}
                        </button>
                        <button type="button" class="btn-plain" onClick={() => setConfirmErase(false)}>
                          {lang === 'hi' ? 'नहीं' : 'Cancel'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Right ledger column */}
          <aside class="ledger-aside">
            <dl>
              <dt>{lang === 'hi' ? 'पंक्तियाँ' : 'Lines'}</dt>
              <dd class="tabular">{transcript.lines.length}</dd>
              <dt>{lang === 'hi' ? 'अब तक की पढ़ाई' : 'Reading so far'}</dt>
              <dd class="doubt-label" style={{ fontSize: '17px', fontFamily: 'var(--font-body)' }}>
                {summary}
              </dd>
              <dt>{lang === 'hi' ? 'गोपनीयता' : 'Privacy'}</dt>
              <dd style={{ fontSize: '17px', fontFamily: 'var(--font-body)' }}>{T.privacy[lang]}</dd>
            </dl>
            <button type="button" class="btn" style={{ width: '100%' }} onClick={() => window.print()}>
              {T.print[lang]}
            </button>
            <p class="note-text" style={{ marginTop: '8px' }}>
              {lang === 'hi'
                ? 'छपे हुए हर पन्ने पर चेतावनी और हर शब्द का शक छपता है।'
                : 'Every printed page carries the warning and prints every doubt inline.'}
            </p>
          </aside>
        </div>
      </div>
    </Layout>
  );
}

render(<BenchApp />, document.getElementById('app') as HTMLElement);
