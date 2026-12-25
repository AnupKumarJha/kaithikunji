import { render } from 'preact';
import { useState } from 'preact/hooks';
import numbersIndex from '../../data/numbers/index.json';
import {
  asciiDigits,
  type Laggi,
  type Land,
  type LengthUnit,
  landArea,
  type Money,
  marksToUnicode,
  readLand,
  readMoney,
  readWeight,
  type Weight,
  weekday,
  weightInKg,
} from '../core/index.ts';
import './bahi.css';
import { type Lang, T, useLang, valueHi } from './i18n.ts';
import { Layout } from './Layout.tsx';

type Tab = 'land' | 'money' | 'weight' | 'date';

const PAD_MARKS: readonly { key: string; hi: string; en: string; sym: string }[] = [
  { key: '|', sym: '꠰', hi: 'खड़ी लकीर', en: 'Stroke' },
  { key: '-', sym: '꠳', hi: 'आड़ी लकीर', en: 'Dash' },
  { key: 'S', sym: '꠹', hi: 'S जैसा निशान', en: 'S mark' },
  { key: 'o', sym: '꠶', hi: 'गोला', en: 'Circle' },
  { key: ')', sym: '꠸', hi: 'कटोरा', en: 'Bowl' },
];

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const DEV_DIGITS = ['१', '२', '३', '४', '५', '६', '७', '८', '९', '०'];

const WEEKDAYS_HI = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function fmtLand(v: Land, lang: Lang): string {
  const parts: string[] = [];
  if (v.bigha) parts.push(lang === 'hi' ? `${v.bigha} बीघा` : `${v.bigha} bigha`);
  if (v.kattha) parts.push(lang === 'hi' ? `${v.kattha} कट्ठा` : `${v.kattha} kattha`);
  if (v.dhur) parts.push(lang === 'hi' ? `${v.dhur} धुर` : `${v.dhur} dhur`);
  return parts.join(' ') || (lang === 'hi' ? '0 बीघा' : '0 bigha');
}

function fmtMoney(v: Money, lang: Lang): string {
  const parts: string[] = [];
  if (v.rupee) parts.push(lang === 'hi' ? `${v.rupee} रुपये` : `Rs ${v.rupee}`);
  if (v.anna) parts.push(lang === 'hi' ? `${v.anna} आना` : `${v.anna} anna`);
  if (v.pie) parts.push(lang === 'hi' ? `${v.pie} पाई` : `${v.pie} pie`);
  return parts.join(' ') || (lang === 'hi' ? '0 रुपये' : 'Rs 0');
}

function fmtWeight(v: Weight, lang: Lang): string {
  const parts: string[] = [];
  if (v.maund) parts.push(lang === 'hi' ? `${v.maund} मन` : `${v.maund} maund`);
  if (v.ser) parts.push(lang === 'hi' ? `${v.ser} सेर` : `${v.ser} ser`);
  if (v.chhatank) parts.push(lang === 'hi' ? `${v.chhatank} छटाँक` : `${v.chhatank} chhatank`);
  return parts.join(' ') || (lang === 'hi' ? '0 मन' : '0 maund');
}

const SYSTEM_LABEL: Record<string, { hi: string; en: string }> = {
  'plate-iv': { hi: 'किताब 1881 (प्लेट IV)', en: 'Handbook 1881 (Plate IV)' },
  'quantity-mark': { hi: 'दूसरी सूची (N3367)', en: 'Quantity mark (N3367)' },
  'no-bowl': { hi: '1880 का दस्तावेज़ (बिना कटोरा)', en: '1880 bond (no bowl)' },
};

function rounded(value: number, places = 2) {
  const unit = 10 ** -places;
  return value > 0 && value < unit / 2 ? '<' + unit.toFixed(places) : value.toFixed(places);
}
function NumbersApp() {
  const [lang, toggleLang] = useLang();
  const [tab, setTab] = useState<Tab>('land');
  const [marks, setMarks] = useState('10|||1|1');
  const [activeExampleFile, setActiveExampleFile] = useState<string | null>(
    'area-10-bigha-16-kattha-6-dhur.webp',
  );

  // Laggi selection: NOTHING preselected (spec §4.6)
  const [laggiMode, setLaggiMode] = useState<'none' | 'patna' | 'common' | 'custom' | 'unknown'>('none');
  const [customLen, setCustomLen] = useState('');
  const [customUnit, setCustomUnit] = useState<LengthUnit>('hath');

  // Date tab state: pre-loaded with Plate V date (22 June 1880 = Tuesday)
  const [yearStr, setYearStr] = useState('1880');
  const [monthStr, setMonthStr] = useState('6');
  const [dayStr, setDayStr] = useState('22');

  const switchTab = (next: Tab) => {
    setTab(next);
    if (next === 'land') {
      setMarks('10|||1|1');
      setActiveExampleFile('area-10-bigha-16-kattha-6-dhur.webp');
    } else if (next === 'money') {
      setMarks('7||--)|1');
      setActiveExampleFile('money-7-rupee-10-anna-4-pie.webp');
    } else if (next === 'weight') {
      setMarks('S||-');
      setActiveExampleFile('weight-9-chhatank.webp');
    }
  };

  const landRes = tab === 'land' ? readLand(marks) : null;
  const moneyRes = tab === 'money' ? readMoney(marks) : null;
  const weightRes = tab === 'weight' ? readWeight(marks) : null;

  const chosenLaggi: Laggi | null =
    laggiMode === 'patna'
      ? { length: 5.5, unit: 'hath' }
      : laggiMode === 'common'
        ? { length: 6, unit: 'hath' }
        : laggiMode === 'custom'
          ? {
              length: /^\d+(?:\.\d+)?$/.test(asciiDigits(customLen)) ? Number(asciiDigits(customLen)) : NaN,
              unit: customUnit,
            }
          : null;

  // A laggi resolves scale, never a disagreement between the two notations.
  const primaryLand = landRes?.readings.length === 1 ? landRes.readings[0]?.value : null;
  const areaResult = primaryLand && chosenLaggi ? landArea(primaryLand, chosenLaggi) : null;
  const patnaCompare =
    primaryLand && chosenLaggi ? landArea(primaryLand, { length: 5.5, unit: 'hath' }) : null;
  const commonCompare =
    primaryLand && chosenLaggi ? landArea(primaryLand, { length: 6, unit: 'hath' }) : null;

  const tapKey = (k: string) => {
    setActiveExampleFile(null);
    setMarks((prev) => prev + k);
  };

  const quickExamples =
    tab === 'land'
      ? [
          {
            en: '10 bigha 16 kattha 6 dhur',
            label: '10 बीघा 16 कट्ठा 6 धुर',
            marks: '10|||1|1',
            file: 'area-10-bigha-16-kattha-6-dhur.webp',
          },
          {
            en: 'S 1 (two readings)',
            label: 'S 1 (दो तरह से पढ़ा जाता है)',
            marks: 'S1',
            file: 'area-1-kattha.webp',
          },
          { en: '11 dhur', label: '11 धुर (SS || 1)', marks: 'SS||1', file: 'area-11-dhur.webp' },
          { en: '15 kattha', label: '15 कट्ठा (||| o)', marks: '|||o', file: 'area-15-kattha.webp' },
        ]
      : tab === 'money'
        ? [
            {
              en: 'Rs 7, 10 anna, 4 pie',
              label: '7 रुपये 10 आना 4 पाई',
              marks: '7||--)|1',
              file: 'money-7-rupee-10-anna-4-pie.webp',
            },
            { en: 'Rs 17, 8 anna (Plate X)', label: '17 रुपये 8 आना (प्लेट X)', marks: '17||o', file: null },
            { en: '5 anna', label: '5 आना (| - ))', marks: '|-)', file: 'money-5-anna.webp' },
            { en: '6 pie (uncertain)', label: '6 पाई (शक)', marks: ')||', file: 'money-6-pie.webp' },
            { en: '9 pie', label: '9 पाई () |||)', marks: ')|||', file: 'money-9-pie.webp' },
          ]
        : [
            { en: '9 chhatank', label: '9 छटाँक (S || -)', marks: 'S||-', file: 'weight-9-chhatank.webp' },
            {
              en: '1 maund 10 ser 10 chhatank (irregular)',
              label: '1 मन 10 सेर 10 छटाँक (अनियमित)',
              marks: '1So||--',
              file: 'weight-1-maund-10-ser-10-chhatank.webp',
            },
            { en: 'S ||| --- (joined)', label: 'S ||| --- (एक साथ लिखे)', marks: 'S|||---', file: null },
            { en: '30 ser', label: '30 सेर (|||)', marks: '|||', file: 'weight-30-ser.webp' },
          ];

  const plateItem = activeExampleFile ? numbersIndex.find((x) => x.file === activeExampleFile) : null;

  return (
    <Layout page="numbers" lang={lang} onToggleLang={toggleLang}>
      <div class="leaf leaf-narrow">
        <h1 class="page-title">
          {lang === 'hi' ? 'अंक और नाप — बीघा, रुपये, तौल और तारीख़' : 'Numbers and land — old marks decoded'}
        </h1>
        <p class="body-copy">
          {lang === 'hi'
            ? 'प्लेट IV के ज़्यादातर उदाहरणों में एक खड़ी लकीर अगली बड़ी इकाई का चौथाई हिस्सा है (5 कट्ठा, 5 धुर, 4 आना, 3 पाई, 10 सेर या 4 छटाँक)। पहले चुनिए काग़ज़ पर क्या गिना जा रहा है।'
            : 'In most Plate IV examples, each upright stroke is one quarter of the next unit up (5 kattha, 5 dhur, 4 anna, 3 pie, 10 ser, or 4 chhatank). First choose what is being counted.'}
        </p>

        {/* Quantity tabs — user must always choose what is being counted */}
        <div class="tabs" role="tablist" aria-label={lang === 'hi' ? 'क्या गिना जा रहा है' : 'Quantity type'}>
          {(
            [
              ['land', 'ज़मीन', 'Land'],
              ['money', 'पैसा', 'Money'],
              ['weight', 'तौल', 'Weight'],
              ['date', 'तारीख़', 'Date check'],
            ] as const
          ).map(([key, hi, en]) => (
            <button
              key={key}
              type="button"
              role="tab"
              class="tab-btn"
              aria-selected={tab === key}
              onClick={() => switchTab(key)}
            >
              {lang === 'hi' ? hi : en}
            </button>
          ))}
        </div>

        {tab !== 'date' ? (
          <>
            {/* Quick worked examples from Plate IV */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
              {quickExamples.map((ex) => (
                <button
                  key={ex.marks}
                  type="button"
                  class={`btn-plain${marks === ex.marks ? ' active' : ''}`}
                  onClick={() => {
                    setMarks(ex.marks);
                    setActiveExampleFile(ex.file);
                  }}
                >
                  {lang === 'hi' ? ex.label : ex.en}
                </button>
              ))}
            </div>

            <p class="doubt-label">
              {T.warning[lang]}{' '}
              {lang === 'hi'
                ? 'निशान एआई ने पहचाने हैं। मूल काग़ज़ से मिलाइए।'
                : 'AI-drafted mark descriptions. Check the original.'}
            </p>
            {/* Real 1881 Plate IV cut-out + immediate live decoded headline above the pad */}
            <div
              style={{ marginBottom: '14px', paddingBottom: '12px', borderBottom: '2px solid var(--ink)' }}
            >
              {plateItem && (
                <div style={{ marginBottom: '8px' }}>
                  <div
                    style={{
                      height: '62px',
                      width: `${Math.min(320, Math.round((plateItem.width / Math.max(1, plateItem.height)) * 62))}px`,
                      background: 'var(--ink)',
                      WebkitMask: `url(./media/numbers/${plateItem.file}) 0 0 / 100% 100% no-repeat`,
                      mask: `url(./media/numbers/${plateItem.file}) 0 0 / 100% 100% no-repeat`,
                    }}
                    role="img"
                    aria-label={`Plate IV 1881: ${plateItem.label}`}
                  />
                  <p class="note-text" style={{ margin: '4px 0 0', fontSize: '15px' }}>
                    {lang === 'hi'
                      ? `1881 प्लेट IV का नमूना: ${valueHi(plateItem.label)}`
                      : `1881 Plate IV example: ${plateItem.label}`}
                  </p>
                </div>
              )}
              <div class="answer-large tabular" aria-live="polite">
                {tab === 'land' && landRes?.readings.length
                  ? landRes.readings.map((r) => fmtLand(r.value, lang)).join('  /  ')
                  : tab === 'money' && moneyRes?.readings.length
                    ? moneyRes.readings.map((r) => fmtMoney(r.value, lang)).join('  /  ')
                    : tab === 'weight' && weightRes?.readings.length
                      ? weightRes.readings.map((r) => fmtWeight(r.value, lang)).join('  /  ')
                      : '—'}
              </div>
              {((tab === 'land' && (landRes?.readings.length ?? 0) > 1) ||
                (tab === 'money' && (moneyRes?.readings.length ?? 0) > 1) ||
                (tab === 'weight' && (weightRes?.readings.length ?? 0) > 1)) && (
                <p class="doubt-label" style={{ margin: '4px 0 0' }}>
                  {T.twoReadings[lang]}
                </p>
              )}
            </div>

            {/* Current marks display (Unicode + editable shorthand) */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '12px 20px',
                marginBottom: '14px',
              }}
            >
              <div>
                <div class="note-text">{lang === 'hi' ? 'निशान (यूनिकोड)' : 'Marks (Unicode)'}</div>
                <div
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '36px',
                    lineHeight: 1.2,
                    minHeight: '44px',
                  }}
                >
                  {marks ? marksToUnicode(marks) : '—'}
                </div>
              </div>
              <div style={{ flex: '1 1 200px' }}>
                <label htmlFor="marks-input" class="note-text" style={{ display: 'block' }}>
                  {lang === 'hi'
                    ? 'या सीधे लिखिए (|, -, S, o, ), 0-9)'
                    : 'Or type shorthand (|, -, S, o, ), 0-9)'}
                </label>
                <input
                  id="marks-input"
                  class="field-input tabular"
                  style={{ width: '100%', maxWidth: '280px' }}
                  value={marks}
                  onInput={(e) => {
                    setActiveExampleFile(null);
                    setMarks((e.target as HTMLInputElement).value);
                  }}
                />
              </div>
            </div>

            {/* Visual mark pad (56px+ keys) */}
            <fieldset
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '8px',
                margin: '0 0 10px',
                padding: 0,
                border: 0,
              }}
              aria-label={lang === 'hi' ? 'निशान कुंजीपटल' : 'Mark pad'}
            >
              {PAD_MARKS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  class="btn-plain"
                  onClick={() => tapKey(m.key)}
                  style={{
                    minWidth: '88px',
                    minHeight: '56px',
                    flexDirection: 'column',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '2px',
                  }}
                >
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: '24px', lineHeight: 1 }}>
                    {m.sym}
                  </span>
                  <span style={{ fontSize: '13px', fontWeight: 400 }}>{lang === 'hi' ? m.hi : m.en}</span>
                </button>
              ))}
              <button
                type="button"
                class="btn-plain"
                onClick={() => {
                  setActiveExampleFile(null);
                  setMarks((p) => p.slice(0, -1));
                }}
                style={{ minWidth: '72px', minHeight: '56px' }}
              >
                {lang === 'hi' ? '⌫ मिटाइए' : '⌫ Back'}
              </button>
              <button
                type="button"
                class="btn-plain"
                onClick={() => {
                  setActiveExampleFile(null);
                  setMarks('');
                }}
                style={{ minWidth: '72px', minHeight: '56px' }}
              >
                {lang === 'hi' ? 'साफ़' : 'Clear'}
              </button>
            </fieldset>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '20px' }}>
              {DIGITS.map((d, idx) => (
                <button
                  key={d}
                  type="button"
                  class="btn-plain tabular"
                  onClick={() => tapKey(d)}
                  style={{ minWidth: '52px', minHeight: '48px', fontSize: '18px' }}
                >
                  {DEV_DIGITS[idx]}{' '}
                  <span class="note-text" style={{ fontSize: '14px' }}>
                    {d}
                  </span>
                </button>
              ))}
            </div>

            {/* Decoded results */}
            <section class="rule-top" aria-live="polite">
              {tab === 'land' && landRes && (
                <>
                  {landRes.problem && <div class="doubt-box">{landRes.problem.message[lang]}</div>}
                  {landRes.readings.length > 1 && (
                    <div class="doubt-box">
                      <span class="doubt-label">{T.twoReadings[lang]}</span>
                    </div>
                  )}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns:
                        landRes.readings.length > 1 ? 'repeat(auto-fit, minmax(260px, 1fr))' : '1fr',
                      gap: '20px 28px',
                    }}
                  >
                    {landRes.readings.map((r, idx) => (
                      <div key={idx} style={{ borderBottom: '1px solid var(--rule)', paddingBottom: '14px' }}>
                        <div class="answer-large tabular">{fmtLand(r.value, lang)}</div>
                        <div class="note-text" style={{ marginTop: '4px' }}>
                          {!r.inferred && (SYSTEM_LABEL[r.system]?.[lang] ?? r.system)}
                          {r.inferred && (lang === 'hi' ? 'हमारा अनुमान' : 'Our inference')}
                          {!r.attested &&
                            !r.inferred &&
                            (lang === 'hi' ? ' · नियम से निकाला गया अनुमान' : ' · inferred from the rule')}
                        </div>
                        <ul style={{ listStyle: 'none', padding: 0, margin: '10px 0 0' }}>
                          {r.parts.map((p, pi) => (
                            <li key={pi} style={{ padding: '4px 0' }}>
                              <strong class="tabular" style={{ display: 'inline-block', minWidth: '64px' }}>
                                {marksToUnicode(p.marks)}
                              </strong>{' '}
                              {p.says[lang]}
                            </li>
                          ))}
                        </ul>
                        {r.note && <p class="note-text">{r.note[lang]}</p>}
                      </div>
                    ))}
                  </div>

                  {landRes.readings.length > 1 && (
                    <p class="doubt-box">
                      {lang === 'hi'
                        ? 'निशान के एक से ज़्यादा अर्थ हैं। पक्का किए बिना एकड़ नहीं बता सकते।'
                        : 'Ambiguous marks. Verify the units before converting to acres.'}
                    </p>
                  )}
                  {/* Laggi-gated area conversion (spec §4.6 — NEVER preselected!) */}
                  {primaryLand && landRes.readings.length > 0 && (
                    <section class="rule-red" style={{ marginTop: '24px' }}>
                      <h2 class="section-heading" style={{ marginTop: 0 }}>
                        {lang === 'hi' ? 'एकड़ में देखिए' : 'Convert to acres'}
                      </h2>
                      <p class="body-copy">
                        <strong>{T.laggiAsk[lang]}</strong>{' '}
                        {lang === 'hi'
                          ? 'बिना लग्गी के एकड़ नहीं बताया जा सकता, क्योंकि अलग-अलग इलाक़ों में लग्गी की लंबाई अलग होती है।'
                          : 'Acres cannot be computed without your local laggi, because laggi length varies by district and village.'}
                      </p>

                      {areaResult &&
                        'area' in areaResult &&
                        patnaCompare &&
                        'area' in patnaCompare &&
                        commonCompare &&
                        'area' in commonCompare && (
                          <p class="note-text">
                            {lang === 'hi'
                              ? `तुलना के लिए: यही ज़मीन 5.5 हाथ (8 फुट 3 इंच) की लग्गी पर ${rounded(patnaCompare.area.acre)} एकड़ और 6 हाथ (9 फुट) की लग्गी पर ${rounded(commonCompare.area.acre)} एकड़ बनती है — एक सवाल न पूछने से ${rounded(Math.abs(commonCompare.area.acre - patnaCompare.area.acre))} एकड़ का फ़र्क।`
                              : `For comparison: this same land is ${rounded(patnaCompare.area.acre)} acres with a 5.5 hath (8 ft 3 in) laggi and ${rounded(commonCompare.area.acre)} acres with a 6 hath (9 ft) laggi — a difference of ${rounded(Math.abs(commonCompare.area.acre - patnaCompare.area.acre))} acres.`}
                          </p>
                        )}

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', margin: '12px 0' }}>
                        <button
                          type="button"
                          class={`btn-plain${laggiMode === 'patna' ? ' active' : ''}`}
                          aria-pressed={laggiMode === 'patna'}
                          onClick={() => setLaggiMode('patna')}
                        >
                          {lang === 'hi'
                            ? '8 फुट 3 इंच (पटना के सरकारी आँकड़े से निकाली हुई, अपने यहाँ जाँचिए)'
                            : '8 ft 3 in (worked back from the state figure for Patna, check locally)'}
                        </button>
                        <button
                          type="button"
                          class={`btn-plain${laggiMode === 'common' ? ' active' : ''}`}
                          aria-pressed={laggiMode === 'common'}
                          onClick={() => setLaggiMode('common')}
                        >
                          {lang === 'hi'
                            ? 'छह हाथ, 9 फुट (1885 की किताब में छपी)'
                            : '6 hath, 9 ft (as printed in 1885)'}
                        </button>
                        <button
                          type="button"
                          class={`btn-plain${laggiMode === 'custom' ? ' active' : ''}`}
                          aria-pressed={laggiMode === 'custom'}
                          onClick={() => setLaggiMode('custom')}
                        >
                          {lang === 'hi' ? 'अपनी नाप' : 'Custom length'}
                        </button>
                        <button
                          type="button"
                          class={`btn-plain${laggiMode === 'unknown' ? ' active' : ''}`}
                          aria-pressed={laggiMode === 'unknown'}
                          onClick={() => setLaggiMode('unknown')}
                        >
                          {lang === 'hi' ? 'नहीं मालूम' : 'Do not know'}
                        </button>
                      </div>

                      {laggiMode === 'patna' && (
                        <p class="note-text">
                          {lang === 'hi'
                            ? 'राजस्व शब्दावली पटना का कट्ठा लगभग 1,361 वर्ग फुट बताती है। 8 फुट 3 इंच (साढ़े पाँच हाथ) उसी से उल्टा हिसाब लगाकर निकला है। लग्गी की यह लंबाई हमें कहीं छपी नहीं मिली।'
                            : 'The state glossary gives about 1,361 sq ft for a Patna kattha. We worked 8 ft 3 in (5.5 hath) back from that. We have not found this laggi length printed anywhere.'}
                        </p>
                      )}

                      {laggiMode === 'custom' && (
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '8px',
                            alignItems: 'center',
                            margin: '10px 0',
                          }}
                        >
                          <label htmlFor="custom-laggi-len" class="note-text">
                            {lang === 'hi' ? 'लंबाई:' : 'Length:'}
                          </label>
                          <input
                            id="custom-laggi-len"
                            inputMode="decimal"
                            class="field-input tabular"
                            style={{ width: '110px' }}
                            value={customLen}
                            onInput={(e) => setCustomLen((e.target as HTMLInputElement).value)}
                          />
                          <select
                            aria-label={lang === 'hi' ? 'इकाई' : 'Unit'}
                            class="field-input"
                            value={customUnit}
                            onChange={(e) =>
                              setCustomUnit((e.target as HTMLSelectElement).value as LengthUnit)
                            }
                          >
                            <option value="hath">{lang === 'hi' ? 'हाथ' : 'hath'}</option>
                            <option value="ft">{lang === 'hi' ? 'फुट' : 'feet'}</option>
                            <option value="m">{lang === 'hi' ? 'मीटर' : 'metres'}</option>
                          </select>
                        </div>
                      )}

                      {laggiMode === 'unknown' && (
                        <div class="doubt-box">
                          {lang === 'hi'
                            ? 'तब एकड़ नहीं बता सकते। गाँव के अमीन या बुज़ुर्ग से पूछिए।'
                            : 'Then acres cannot be calculated. Ask your village amin or elders for the local laggi.'}
                        </div>
                      )}

                      {areaResult && 'problem' in areaResult && (
                        <div class="doubt-box">{areaResult.problem.message[lang]}</div>
                      )}
                      {areaResult && 'area' in areaResult && (
                        <div style={{ marginTop: '12px' }}>
                          <div class="reading-large tabular">{areaResult.area.assumption[lang]}</div>
                          <p class="note-text tabular" style={{ marginTop: '6px' }}>
                            {Math.round(areaResult.area.sqFt).toLocaleString('en-US')} sq ft ·{' '}
                            {Math.round(areaResult.area.sqM).toLocaleString('en-US')} m² ·{' '}
                            {rounded(areaResult.area.decimal, 1)} {lang === 'hi' ? 'डिसमिल' : 'decimal'} ·{' '}
                            {rounded(areaResult.area.hectare, 3)} {lang === 'hi' ? 'हेक्टेयर' : 'ha'}
                          </p>
                        </div>
                      )}
                    </section>
                  )}
                </>
              )}

              {tab === 'money' && moneyRes && (
                <>
                  {moneyRes.problem && <div class="doubt-box">{moneyRes.problem.message[lang]}</div>}
                  {moneyRes.readings[0]?.note && <p class="doubt-box">{moneyRes.readings[0].note[lang]}</p>}
                  {moneyRes.readings.map((r, idx) => (
                    <div key={idx} style={{ borderBottom: '1px solid var(--rule)', paddingBottom: '14px' }}>
                      <div class="answer-large tabular">{fmtMoney(r.value, lang)}</div>
                      <div class="note-text">{SYSTEM_LABEL[r.system]?.[lang] ?? r.system}</div>
                      <ul style={{ listStyle: 'none', padding: 0, margin: '10px 0 0' }}>
                        {r.parts.map((p, pi) => (
                          <li key={pi} style={{ padding: '4px 0' }}>
                            <strong class="tabular" style={{ display: 'inline-block', minWidth: '64px' }}>
                              {marksToUnicode(p.marks)}
                            </strong>{' '}
                            {p.says[lang]}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                  <p class="note-text" style={{ marginTop: '12px' }}>
                    {lang === 'hi'
                      ? '1881 की प्लेट IV ख़ुद चेतावनी देती है: “पाई लिखने के तरीक़े अलग-अलग ज़िलों में अलग होते हैं।”'
                      : 'Plate IV (1881) itself warns: “The modes of writing pies differ in different districts.”'}
                  </p>
                </>
              )}

              {tab === 'weight' && weightRes && (
                <>
                  {weightRes.problem && <div class="doubt-box">{weightRes.problem.message[lang]}</div>}
                  {(() => {
                    const mainReadings = weightRes.readings.filter((r) => !r.regional);
                    const regionalReadings = weightRes.readings.filter((r) => r.regional);
                    return (
                      <>
                        {(mainReadings.length > 1 || regionalReadings.length > 0) && (
                          <div class="doubt-box">
                            <span class="doubt-label">{T.twoReadings[lang]}</span>
                          </div>
                        )}
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns:
                              mainReadings.length > 1 ? 'repeat(auto-fit, minmax(260px, 1fr))' : '1fr',
                            gap: '20px 28px',
                          }}
                        >
                          {mainReadings.map((r, idx) => {
                            const kg = weightInKg(r.value);
                            return (
                              <div
                                key={idx}
                                style={{ borderBottom: '1px solid var(--rule)', paddingBottom: '14px' }}
                              >
                                <div class="answer-large tabular">{fmtWeight(r.value, lang)}</div>
                                <div class="note-text">
                                  {SYSTEM_LABEL[r.system]?.[lang] ?? r.system} ·{' '}
                                  {lang === 'hi'
                                    ? `लगभग ${kg.kg.toFixed(2)} किग्रा`
                                    : `about ${kg.kg.toFixed(2)} kg`}
                                </div>
                                {r.note && (
                                  <div class="doubt-label" style={{ marginTop: '6px' }}>
                                    {r.note[lang]}
                                  </div>
                                )}
                                <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0 0' }}>
                                  {r.parts.map((p, pi) => (
                                    <li key={pi} style={{ padding: '4px 0' }}>
                                      <strong
                                        class="tabular"
                                        style={{ display: 'inline-block', minWidth: '64px' }}
                                      >
                                        {marksToUnicode(p.marks)}
                                      </strong>{' '}
                                      {p.says[lang]}
                                    </li>
                                  ))}
                                </ul>
                                <p class="note-text" style={{ marginTop: '6px', fontSize: '15px' }}>
                                  {kg.assumption[lang]}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                        {regionalReadings.length > 0 && (
                          <details open style={{ marginTop: '14px' }}>
                            <summary
                              style={{
                                cursor: 'pointer',
                                fontWeight: 600,
                                minHeight: '44px',
                                display: 'flex',
                                alignItems: 'center',
                              }}
                            >
                              {lang === 'hi'
                                ? `कुछ इलाक़ों में ऐसे भी पढ़ा जाता था (${regionalReadings.length} अतिरिक्त पाठ)`
                                : `In some districts this was also read as (${regionalReadings.length} regional readings)`}
                            </summary>
                            <div style={{ paddingTop: '8px' }}>
                              {regionalReadings.map((r, idx) => (
                                <div
                                  key={idx}
                                  style={{ padding: '8px 0', borderBottom: '1px solid var(--rule)' }}
                                >
                                  <strong
                                    style={{
                                      fontFamily: 'var(--font-display)',
                                      fontSize: '24px',
                                      fontWeight: 400,
                                    }}
                                  >
                                    {fmtWeight(r.value, lang)}
                                  </strong>{' '}
                                  <span class="note-text">({SYSTEM_LABEL[r.system]?.[lang]})</span>
                                </div>
                              ))}
                            </div>
                          </details>
                        )}
                      </>
                    );
                  })()}
                </>
              )}
            </section>
          </>
        ) : (
          /* Weekday checker (spec §4.7) */
          <section>
            <p class="body-copy">
              {lang === 'hi'
                ? 'अगर काग़ज़ पर तारीख़ और वार दोनों लिखे हैं, तो यहाँ मिलाइए। ग़लत वार का मतलब है कि तारीख़ या वार में से कोई एक ग़लत पढ़ा गया। केवल ग्रेगोरियन तारीख़ (1800 से 1960); फ़सली या संवत् वर्ष यहाँ नहीं बदले जाते।'
                : 'If a document states both a date and a day of the week, cross-check them here. A mismatch signals a misread digit or day. Gregorian dates 1800–1960 only; Fasli and Samvat years are not converted.'}
            </p>
            <div
              style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'end', margin: '16px 0' }}
            >
              <div>
                <label htmlFor="wd-year" class="note-text" style={{ display: 'block' }}>
                  {lang === 'hi' ? 'वर्ष (1800–1960)' : 'Year (1800–1960)'}
                </label>
                <input
                  id="wd-year"
                  inputMode="numeric"
                  class="field-input tabular"
                  style={{ width: '120px' }}
                  value={yearStr}
                  onInput={(e) => setYearStr((e.target as HTMLInputElement).value)}
                />
              </div>
              <div>
                <label htmlFor="wd-month" class="note-text" style={{ display: 'block' }}>
                  {lang === 'hi' ? 'महीना (1–12)' : 'Month (1–12)'}
                </label>
                <input
                  id="wd-month"
                  inputMode="numeric"
                  class="field-input tabular"
                  style={{ width: '100px' }}
                  value={monthStr}
                  onInput={(e) => setMonthStr((e.target as HTMLInputElement).value)}
                />
              </div>
              <div>
                <label htmlFor="wd-day" class="note-text" style={{ display: 'block' }}>
                  {lang === 'hi' ? 'दिन (1–31)' : 'Day (1–31)'}
                </label>
                <input
                  id="wd-day"
                  inputMode="numeric"
                  class="field-input tabular"
                  style={{ width: '100px' }}
                  value={dayStr}
                  onInput={(e) => setDayStr((e.target as HTMLInputElement).value)}
                />
              </div>
            </div>
            {(() => {
              const y = Number(asciiDigits(yearStr));
              const m = Number(asciiDigits(monthStr));
              const d = Number(asciiDigits(dayStr));
              const wd = [yearStr, monthStr, dayStr].every((n) => /^\d+$/.test(asciiDigits(n)))
                ? weekday(y, m, d)
                : null;
              if (wd === null) {
                return (
                  <div class="doubt-box">
                    {lang === 'hi'
                      ? 'यह तारीख़ मान्य नहीं है या 1800–1960 से बाहर है। अगर काग़ज़ पर फ़सली या संवत् लिखा है तो हम उसका अनुमान नहीं लगाते।'
                      : 'Invalid date or outside 1800–1960. Fasli and Samvat years are intentionally refused rather than guessed.'}
                  </div>
                );
              }
              return (
                <div class="rule-top">
                  <div class="answer-large">{lang === 'hi' ? WEEKDAYS_HI[wd] : WEEKDAYS_EN[wd]}</div>
                  <p class="note-text">
                    {lang === 'hi'
                      ? `${d}/${m}/${y} को ${WEEKDAYS_HI[wd]} (${WEEKDAYS_EN[wd]}) था। उदाहरण: प्लेट V की 22 जून 1880 की अर्ज़ी “रोज़ मंगल” लिखती है — और उस दिन मंगलवार ही था।`
                      : `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')} was a ${WEEKDAYS_EN[wd]} (${WEEKDAYS_HI[wd]}). Example: Plate V (22 June 1880) writes “roj mangal” — Tuesday.`}
                  </p>
                </div>
              );
            })()}
          </section>
        )}
      </div>
    </Layout>
  );
}

render(<NumbersApp />, document.getElementById('app') as HTMLElement);
