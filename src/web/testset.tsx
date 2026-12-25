import { render } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import testsetResults from '../../data/results/testset.json';
import testsetJsonl from '../../data/testset/lines.jsonl?raw';
import splits from '../../data/testset/splits.json';
import { parsePredictions, scorePredictions, type TestLine } from '../core/index.ts';
import './bahi.css';
import { useLang } from './i18n.ts';
import { Layout } from './Layout.tsx';
import { LedgerRules } from './LedgerRules.tsx';

function TestsetApp() {
  const [lang, toggleLang] = useLang();
  const [fileError, setFileError] = useState(false);
  const [jsonlInput, setJsonlInput] = useState('');
  const [splitFilter, setSplitFilter] = useState<'test' | 'dev' | 'all'>('test');

  type FullTestLine = TestLine & { roman: string; written: string };
  const truth: FullTestLine[] = useMemo(
    () =>
      testsetJsonl
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l) as FullTestLine),
    [],
  );

  const scored = useMemo(() => {
    if (!jsonlInput.trim()) return null;
    const { rows, problems } = parsePredictions(jsonlInput);
    const res = scorePredictions(truth, rows, splitFilter === 'all' ? undefined : splitFilter);
    return { rowsCount: rows.length, problems, ...res };
  }, [jsonlInput, splitFilter, truth]);

  const sampleLine = truth.find((l) => l.id === 'XIII-04') ?? truth[0]!;

  const onFile = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      if (file.size > 4 * 1024 * 1024) throw new Error('size');
      setJsonlInput(await file.text());
      setFileError(false);
    } catch {
      setJsonlInput('');
      setFileError(true);
    }
  };

  return (
    <Layout page="testset" lang={lang} onToggleLang={toggleLang}>
      <div class="leaf">
        <LedgerRules columnWidth={270} />
        <div class="ledger-grid">
          <div style={{ minWidth: 0 }}>
            <h1 class="page-title">
              {lang === 'hi'
                ? 'परीक्षण सेट — 377 पंक्तियाँ, 25 लिखावटें'
                : 'Open Kaithi Handwriting Test Set (377 lines, 25 hands)'}
            </h1>
            <p class="body-copy">
              {lang === 'hi'
                ? 'खुला, पंक्ति-दर-पंक्ति कैथी हस्तलेखन परीक्षण सेट, एआई ने अक्षर पढ़े हैं। 309 पंक्तियों का रोमन पाठ सीधे किताब से है और 68 का छपे शब्दों से जोड़ा गया है। किसी भी कैथी OCR या पढ़ने वाले औज़ार को इसी स्कोरर पर परखिए।'
                : 'Open handwritten Kaithi text, line by line, with a published 1881 reading. 309 Roman lines follow print and 68 are assembled from printed words. We group plate hands by text across splits.'}
            </p>

            {/* Real line example with its 3 layers */}
            <section class="rule-red">
              <h2 class="section-heading" style={{ marginTop: 0 }}>
                {lang === 'hi'
                  ? 'एक पंक्ति में तीनों परतें (उदाहरण: XIII-04)'
                  : 'What one line looks like (XIII-04)'}
              </h2>
              <section
                // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard-scrollable overflow image for WCAG 2.2 AA
                tabIndex={0}
                aria-label={lang === 'hi' ? 'प्लेट XIII पंक्ति 4 की तस्वीर' : 'Plate XIII line 4 image'}
                style={{ overflowX: 'auto', maxWidth: '100%', margin: '10px 0 12px' }}
              >
                <div
                  style={{
                    width: '860px',
                    height: '92px',
                    background: 'var(--ink)',
                    WebkitMask: 'url(./media/practice/XIII-04.webp) 0 0 / 100% 100% no-repeat',
                    mask: 'url(./media/practice/XIII-04.webp) 0 0 / 100% 100% no-repeat',
                  }}
                  role="img"
                  aria-label="Plate XIII line 4 scan"
                />
              </section>
              <dl style={{ margin: 0 }}>
                <dt class="note-text">
                  {lang === 'hi' ? (
                    '1881 में छपा रोमन पाठ (ग्रियर्सन)'
                  ) : (
                    <>1881 Roman (Grierson, public domain)</>
                  )}
                </dt>
                <dd style={{ margin: '2px 0 10px' }}>{sampleLine.roman}</dd>
                <dt class="note-text">
                  {lang === 'hi' ? (
                    'अंक देने के लिए देवनागरी पाठ (normal)'
                  ) : (
                    <>
                      Normalised Devanagari (<code>normal</code>, scoring reference)
                    </>
                  )}
                </dt>
                <dd style={{ margin: '2px 0 10px', fontFamily: 'var(--font-display)', fontSize: '21px' }}>
                  {sampleLine.normal}
                </dd>
                <dt class="note-text">
                  {lang === 'hi' ? (
                    'लिखे हुए अक्षर (written)। एआई ने दो बार पढ़े हैं। किसी कैथी जानकार ने अभी जाँचे नहीं हैं।'
                  ) : (
                    <>
                      Letters as written (<code>written</code>, AI-drafted twice, unchecked by a human Kaithi
                      reader)
                    </>
                  )}
                </dt>
                <dd style={{ margin: '2px 0 0', fontFamily: 'var(--font-display)', fontSize: '21px' }}>
                  {sampleLine.written}
                </dd>
              </dl>
            </section>

            {/* Baselines table */}
            <section class="rule-red">
              <h2 class="section-heading" style={{ marginTop: 0 }}>
                {lang === 'hi'
                  ? 'आधारभूत परिणाम (CER, कम बेहतर)'
                  : 'Baseline results (Character Error Rate, lower is better)'}
              </h2>
              <p class="doubt-label" style={{ marginTop: 0 }}>
                {lang === 'hi' ? (
                  'ये नतीजे एआई के पढ़े हुए अक्षरों से निकले हैं। यहाँ किसी औज़ार ने सीधे फ़ोटो नहीं पढ़ी।'
                ) : (
                  <>
                    These rows start from letters a model read off the page. No row here is a photo-to-text
                    tool yet.
                  </>
                )}
              </p>
              <section
                class="table-scroll"
                // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard-scrollable table for WCAG 2.2 AA
                tabIndex={0}
                aria-label={lang === 'hi' ? 'आधारभूत परिणाम तालिका' : 'Baseline results table'}
              >
                <table class="ledger-table">
                  <thead>
                    <tr>
                      <th>{lang === 'hi' ? 'तरीका' : <>Method</>}</th>
                      <th>{lang === 'hi' ? 'इनपुट' : <>Input</>}</th>
                      <th class="num">
                        {lang === 'hi' ? 'अभ्यास की 7 लिखावटों का औसत CER' : <>Dev macro CER (7 hands)</>}
                      </th>
                      <th class="num">
                        {lang === 'hi' ? 'जाँच की 18 लिखावटों का औसत CER' : <>Test macro CER (18 hands)</>}
                      </th>
                      <th class="num">
                        {lang === 'hi' ? 'सभी जाँच पंक्तियों का मिला हुआ CER' : <>Test pooled CER</>}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <code>one-to-one</code>
                      </td>
                      <td>
                        {lang === 'hi' ? (
                          'एआई के पढ़े अक्षरों का सीधा रूपांतरण'
                        ) : (
                          <>AI-read written letters, converted 1-to-1</>
                        )}
                      </td>
                      <td class="num">
                        {(testsetResults.baselines['one-to-one'].dev.average * 100).toFixed(2)}%
                      </td>
                      <td class="num">
                        {(testsetResults.baselines['one-to-one'].test.average * 100).toFixed(2)}%
                      </td>
                      <td class="num">
                        {(testsetResults.baselines['one-to-one'].test.pooled * 100).toFixed(2)}%
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>kunji-first</code>
                      </td>
                      <td>
                        {lang === 'hi' ? (
                          'एआई के पढ़े अक्षर → शब्दकोश का पहला सुझाव'
                        ) : (
                          <>AI-read written letters → first dictionary word</>
                        )}
                      </td>
                      <td class="num">
                        {(testsetResults.baselines['kunji-first'].dev.average * 100).toFixed(2)}%
                      </td>
                      <td class="num">
                        {(testsetResults.baselines['kunji-first'].test.average * 100).toFixed(2)}%
                      </td>
                      <td class="num">
                        {(testsetResults.baselines['kunji-first'].test.pooled * 100).toFixed(2)}%
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>empty</code>
                      </td>
                      <td>
                        {lang === 'hi' ? 'स्कोर की जाँच (खाली पाठ)' : <>Scorer sanity check (empty string)</>}
                      </td>
                      <td class="num">{(testsetResults.baselines.empty.dev.average * 100).toFixed(2)}%</td>
                      <td class="num">{(testsetResults.baselines.empty.test.average * 100).toFixed(2)}%</td>
                      <td class="num">{(testsetResults.baselines.empty.test.pooled * 100).toFixed(2)}%</td>
                    </tr>
                  </tbody>
                </table>
              </section>
              <p class="note-text">
                {lang === 'hi' ? (
                  'सही पाठ तक पहुँचने के लिए जितने अक्षर जोड़ने, हटाने या बदलने पड़ें, उन्हें संदर्भ पाठ के अक्षरों की गिनती से भाग दें। दोनों पाठों से खाली जगह, विराम चिह्न, प्रतीक और नुक़्ते हटते हैं। १८८० और 1880 एक ही माने जाते हैं। छूटी पंक्ति पूरी ग़लत गिनी जाती है।'
                ) : (
                  <>
                    Metric: Levenshtein edit distance ÷ truth length against <code>normal</code> after NFC,
                    with spaces, punctuation, symbols and nukta removed. Devanagari and ASCII digits count as
                    the same. Missing lines count as 100% wrong.
                  </>
                )}
              </p>
            </section>

            {/* In-browser scorer */}
            <section class="rule-top">
              <h2 class="section-heading" style={{ marginTop: 0 }}>
                {lang === 'hi'
                  ? 'अपने मॉडल को यहीं ब्राउज़र में जाँचिए (कुछ अपलोड नहीं होता)'
                  : 'Score your predictions in the browser (nothing uploaded)'}
              </h2>
              <p class="note-text">
                {lang === 'hi' ? 'हर पंक्ति अलग JSON में लिखिए।' : <>Format: JSON lines, one per line:</>}{' '}
                <code>{`{"id":"XIII-05","text":"..."}`}</code>
              </p>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '12px',
                  alignItems: 'center',
                  margin: '10px 0',
                }}
              >
                <label class="btn btn-secondary" style={{ cursor: 'pointer' }}>
                  {lang === 'hi' ? 'JSONL फ़ाइल चुनिए' : 'Open JSONL file'}
                  <input type="file" accept=".jsonl,.txt,.json" class="file-control" onChange={onFile} />
                </label>
                <select
                  aria-label="Split"
                  class="field-input"
                  value={splitFilter}
                  onChange={(e) =>
                    setSplitFilter((e.target as HTMLSelectElement).value as 'test' | 'dev' | 'all')
                  }
                >
                  <option value="test">
                    {lang === 'hi' ? 'जाँच (18 लिखावटें)' : <>test split (18 hands)</>}
                  </option>
                  <option value="dev">{lang === 'hi' ? 'अभ्यास (7 लिखावटें)' : <>dev split (7 hands)</>}</option>
                  <option value="all">{lang === 'hi' ? 'सभी 25 लिखावटें' : <>all 25 hands</>}</option>
                </select>
                <button
                  type="button"
                  class="btn-plain"
                  onClick={() =>
                    setJsonlInput(
                      truth
                        .filter((t) => splitFilter === 'all' || t.split === splitFilter)
                        .map((t) => JSON.stringify({ id: t.id, text: t.written }))
                        .join('\n'),
                    )
                  }
                >
                  {lang === 'hi' ? 'नमूना (one-to-one) भरिए' : 'Load one-to-one sample'}
                </button>
              </div>
              {fileError && (
                <p role="alert">
                  {lang === 'hi'
                    ? 'फ़ाइल नहीं खुली। 4 MB तक की JSONL फ़ाइल चुनिए।'
                    : 'Could not read file. Choose a JSONL file up to 4 MB.'}
                </p>
              )}
              <textarea
                aria-label="Predictions JSONL"
                class="field-input"
                rows={5}
                style={{ width: '100%', fontFamily: 'monospace', fontSize: '14px' }}
                placeholder='{"id":"VIII-01","text":"..."}'
                value={jsonlInput}
                onInput={(e) => setJsonlInput((e.target as HTMLTextAreaElement).value)}
              />

              {scored && (
                <div class="rule-red" aria-live="polite">
                  {scored.problems.length > 0 && (
                    <div class="doubt-box">
                      {scored.problems.slice(0, 5).map((p, i) => (
                        <div key={i}>{p.message[lang]}</div>
                      ))}
                    </div>
                  )}
                  {scored.unknown.length > 0 && (
                    <div class="doubt-box">
                      {lang === 'hi'
                        ? `${scored.unknown.length} id परीक्षण सेट की किसी पंक्ति से नहीं मिले और छोड़ दिए गए: `
                        : `${scored.unknown.length} id(s) match no line of the test set and were ignored: `}
                      {scored.unknown.slice(0, 5).join(', ')}
                      {scored.unknown.length > 5 ? ' …' : ''}{' '}
                      {lang === 'hi' ? 'सही id ऐसा दिखता है: VIII-03' : 'A valid id looks like VIII-03.'}
                    </div>
                  )}
                  {scored.matched === 0 && (
                    <div class="doubt-box">
                      {lang === 'hi'
                        ? 'कोई पंक्ति नहीं मिली, इसलिए नीचे सब छूटी हुई गिनी गई हैं। यह औज़ार का नतीजा नहीं है।'
                        : 'No line matched, so every line below counts as missing. This is not a result for your tool.'}
                    </div>
                  )}
                  <p class="reading-large tabular" style={{ margin: '0 0 8px' }}>
                    {lang === 'hi' ? 'औसत CER' : 'Macro CER'} {(scored.average * 100).toFixed(2)}% ·{' '}
                    {lang === 'hi' ? 'संयुक्त CER' : 'Pooled'} {(scored.pooled * 100).toFixed(2)}%
                  </p>
                  <section
                    class="table-scroll"
                    // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard-scrollable table for WCAG 2.2 AA
                    tabIndex={0}
                    aria-label={lang === 'hi' ? 'स्कोर तालिका' : 'Score results table'}
                  >
                    <table class="ledger-table">
                      <thead>
                        <tr>
                          <th>{lang === 'hi' ? 'लिखावट' : <>Hand</>}</th>
                          <th class="num">{lang === 'hi' ? 'पंक्तियाँ' : <>Lines</>}</th>
                          <th class="num">{lang === 'hi' ? 'अक्षर' : <>Letters</>}</th>
                          <th class="num">{lang === 'hi' ? 'बदलाव' : <>Edits</>}</th>
                          <th class="num">{lang === 'hi' ? 'छूटी पंक्तियाँ' : <>Missing</>}</th>
                          <th class="num">CER</th>
                        </tr>
                      </thead>
                      <tbody>
                        {scored.hands.map((h) => (
                          <tr key={h.hand}>
                            <td>{h.hand}</td>
                            <td class="num">{h.lines}</td>
                            <td class="num">{h.letters}</td>
                            <td class="num">{h.edits}</td>
                            <td class="num">{h.missing}</td>
                            <td class="num">{(h.rate * 100).toFixed(2)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                </div>
              )}
            </section>
          </div>

          {/* Right ledger column */}
          <aside class="ledger-aside">
            <dl>
              <dt>{lang === 'hi' ? 'कुल पंक्तियाँ' : <>Total lines</>}</dt>
              <dd class="tabular">{testsetResults.totalLines}</dd>
              <dt>{lang === 'hi' ? 'अभ्यास (7 लिखावटें)' : 'Dev split (7 hands)'}</dt>
              <dd style={{ fontSize: '17px', fontFamily: 'var(--font-body)' }}>{splits.dev.join(', ')}</dd>
              <dt>{lang === 'hi' ? 'जाँच (18 लिखावटें)' : 'Test split (18 hands)'}</dt>
              <dd style={{ fontSize: '17px', fontFamily: 'var(--font-body)' }}>{splits.test.join(', ')}</dd>
              <dt>{lang === 'hi' ? 'लाइसेंस' : <>Licence</>}</dt>
              <dd style={{ fontSize: '17px', fontFamily: 'var(--font-body)' }}>
                {lang === 'hi' ? (
                  'CC BY 4.0 (1881 की तस्वीरें और पाठ सार्वजनिक हैं)'
                ) : (
                  <>CC BY 4.0 (1881 scans & text public domain)</>
                )}
              </dd>
            </dl>
            <p class="note-text">
              {lang === 'hi' ? (
                'सभी पंक्तियों की तस्वीरें, पाठ और जाँच का ब्योरा प्रोजेक्ट के data/testset फ़ोल्डर में हैं।'
              ) : (
                <>
                  Full-size line images (<code>data/testset/lines/*.webp</code>), <code>lines.jsonl</code>,{' '}
                  <code>splits.json</code> and <code>DATACARD.md</code> live in the repository. Other Kaithi
                  tools (Kaithi Sahayak, MultiLipi, KaithiLens, Kaithi-Drishyam) are invited to submit
                  predictions via a pull request.
                </>
              )}
            </p>
          </aside>
        </div>
      </div>
    </Layout>
  );
}

render(<TestsetApp />, document.getElementById('app') as HTMLElement);
