import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import metricsData from '../../data/results/metrics.json';
import readingAidData from '../../data/results/reading-aid.json';
import testsetData from '../../data/results/testset.json';
import tracingData from '../../data/results/tracing.json';
import visionData from '../../data/results/vision.json';
import { groups } from '../proof/checks.ts';
import { type Check, type Result, runAll, type Summary, summarise } from '../proof/harness.ts';
import { claims } from './proof-hi.ts';
import './bahi.css';
import { useLang, valueHi } from './i18n.ts';
import { Layout } from './Layout.tsx';
import { LedgerRules } from './LedgerRules.tsx';

const scriptedXX = tracingData.scriptedPlateXX;

const KNOWN_HI: Record<string, string> = {
  'sp-r6b': 'हमारा नियम छूटा हुआ य नहीं जोड़ता। जोग से योग मिलता है, योग्य नहीं।',
  'num-weight-odd-drawn':
    'गोले से पहले खड़ी लकीर की जगह S है। निशान से सेर नहीं निकलता, जबकि छपे मान में 10 सेर है। दोनों अर्थ दिखाए हैं।',
};
// On a phone the list of 80 is long, so each group waits behind its count.
const WIDE = typeof window !== 'undefined' && window.matchMedia('(min-width: 901px)').matches;

function ProofApp() {
  const [lang, toggleLang] = useLang();
  const [results, setResults] = useState<Result[]>([]);
  const [running, setRunning] = useState(true);

  const execute = async () => {
    setRunning(true);
    setResults([]);
    const collected: Result[] = [];
    await runAll(groups, (r) => {
      collected.push(r);
      setResults([...collected]);
    });
    const summary = summarise(collected);
    document.documentElement.dataset.proof = JSON.stringify({
      total: summary.total,
      match: summary.match,
      differs: summary.differs,
      fail: summary.fail + summary.error,
    });
    setRunning(false);
  };

  useEffect(() => {
    execute();
  }, []);

  const summary: Summary = summarise(results);
  const byId = new Map(results.map((r) => [r.check.id, r]));
  const show = (v: string | number | boolean) => (lang === 'hi' ? valueHi(v) : String(v));
  const known = results.filter((r) => r.verdict === 'differs');
  const countOf = (checks: readonly Check[]) => {
    const done = checks.flatMap((c) => byId.get(c.id) ?? []);
    const s = summarise(done);
    const failed = s.fail + s.error;
    return lang === 'hi'
      ? `${checks.length} में ${s.match} सही${s.differs ? `, ${s.differs} अंतर` : ''}${failed ? `, ${failed} विफल` : ''}`
      : `${s.match} of ${checks.length} match${s.differs ? `, ${s.differs} differ` : ''}${failed ? `, ${failed} fail` : ''}`;
  };
  const why = (c: Check) => (lang === 'hi' ? KNOWN_HI[c.id] : c.knownDifference);

  return (
    <Layout page="proof" lang={lang} onToggleLang={toggleLang}>
      <div class="leaf">
        <LedgerRules columnWidth={270} />
        <h1 class="page-title">
          {lang === 'hi' ? 'जाँच — प्रकाशित स्रोतों से सीधा मिलान' : 'Proof — checked against published sources'}
        </h1>
        <div class="ledger-grid proof-grid">
          <div style={{ minWidth: 0 }}>
            <p class="body-copy">
              {lang === 'hi'
                ? 'यही 80 जाँचें आपके ब्राउज़र में, कमांड लाइन पर और टेस्ट सूट में एक साथ चलती हैं। इनमें मूल उदाहरण, उनसे निकले हिसाब और हमारे नियमों की जाँच है। सामग्री 1881 की किताब (ग्रियर्सन), 1885 की बिहार पीज़ेंट लाइफ, 2007 के यूनिकोड प्रस्तावों (N3367, N3389), UnicodeData.txt या 2025 की बिहार राजस्व शब्दावली से ली गई है।'
                : 'These exact 80 checks run live in your browser, in the CLI, and in the test suite. These include printed examples, derived calculations and software safeguards based on Grierson (1881, 1885), Pandey (N3367, N3389), UnicodeData.txt, or the Bihar Revenue Glossary (2025).'}
            </p>

            <section class="rule-red">
              <h2 class="section-heading" style={{ marginTop: 0 }}>
                {lang === 'hi' ? 'जहाँ हम स्रोत से अलग हैं' : 'Where we differ from a source'}
              </h2>
              {known.map((r) => (
                <div class="doubt-box" key={r.check.id}>
                  <strong>{lang === 'hi' ? claims[r.check.id] : r.check.claim}</strong>
                  <div>
                    {lang === 'hi' ? 'छपा मान' : 'Published'}: {show(r.check.expected)} ·{' '}
                    {lang === 'hi' ? 'हमारा उत्तर' : 'ours'}: {show(r.actual ?? '')}
                  </div>
                  <div class="note-text">{why(r.check)}</div>
                </div>
              ))}
              {running && <p class="note-text">{lang === 'hi' ? 'जाँच चल रही है…' : 'Running…'}</p>}
            </section>

            {/* Ledger check groups */}
            {groups.map((g) => (
              <details key={g.id} class="rule-red proof-group" open={WIDE}>
                <summary>
                  <h2 class="section-heading">
                    {lang === 'hi'
                      ? (
                          {
                            numbers: 'अंक और नाप',
                            units: 'क्षेत्रफल और तौल',
                            spelling: 'कैथी से हिंदी की वर्तनी',
                            'script-dates-pages': 'लिपि, तारीख़ और पन्ने',
                          } as Record<string, string>
                        )[g.id]
                      : g.title}
                  </h2>
                  <span class="tabular">{countOf(g.checks)}</span>
                </summary>
                <p class="note-text" style={{ marginTop: 0 }}>
                  {lang === 'hi'
                    ? (
                        {
                          numbers:
                            'ग्रियर्सन प्लेट IV (1881), पांडेय N3367 (2007), प्लेट X (1880) और UnicodeData.txt से मिलान।',
                          units:
                            'ग्रियर्सन की बिहार पीज़ेंट लाइफ (1885) और बिहार राजस्व शब्दावली (2025) की इकाइयों से मिलान।',
                          spelling:
                            'ग्रियर्सन और पांडेय के चुने उदाहरण, एआई पाठ से हमारे अवलोकन और सुरक्षा नियमों की जाँच।',
                          'script-dates-pages':
                            'UnicodeData.txt और ग्रियर्सन (1881) के आधार पर लिपि रूपांतरण, तारीख़ और पन्नों की गिनती।',
                        } as Record<string, string>
                      )[g.id]
                    : g.about}
                </p>
                <div class="table-scroll">
                  <table class="ledger-table stacked">
                    <thead>
                      <tr>
                        <th>{lang === 'hi' ? 'दावा' : 'Claim'}</th>
                        <th>{lang === 'hi' ? 'अपेक्षित मान' : 'Expected'}</th>
                        <th>{lang === 'hi' ? 'हमारा उत्तर' : 'Ours'}</th>
                        <th>{lang === 'hi' ? 'नतीजा' : 'Verdict'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.checks.map((c) => {
                        const res = byId.get(c.id);
                        const isDiff = res?.verdict === 'differs';
                        const isFail = res?.verdict === 'fail' || res?.verdict === 'error';
                        return (
                          <tr
                            key={c.id}
                            style={{
                              background: isDiff ? 'var(--doubt-tint)' : 'transparent',
                            }}
                          >
                            <td>
                              <div>{lang === 'hi' ? claims[c.id] : c.claim}</div>
                              <div class="note-text" style={{ fontSize: '14px' }}>
                                <a href={c.source.url} target="_blank" rel="noopener noreferrer">
                                  {c.source.title}
                                </a>{' '}
                                — {c.source.where}
                                {c.tolerance ? ` (±${c.tolerance}: ${c.toleranceReason})` : ''}
                              </div>
                              {isDiff && c.knownDifference && (
                                <div class="doubt-label" style={{ fontSize: '15px', marginTop: '4px' }}>
                                  {why(c)}
                                </div>
                              )}
                            </td>
                            <td class="tabular" data-label={lang === 'hi' ? 'अपेक्षित' : 'Expected'}>
                              {show(c.expected)}
                            </td>
                            <td class="tabular" data-label={lang === 'hi' ? 'हमारा उत्तर' : 'Ours'}>
                              {res ? show(res.actual ?? res.error ?? '') : '…'}
                            </td>
                            <td data-label={lang === 'hi' ? 'नतीजा' : 'Verdict'} style={{ fontWeight: 600 }}>
                              {!res ? (
                                '…'
                              ) : res.verdict === 'match' ? (
                                lang === 'hi' ? (
                                  'सही मिला'
                                ) : (
                                  'Match'
                                )
                              ) : isDiff ? (
                                <span class="doubt-label">{lang === 'hi' ? 'ज्ञात अंतर' : 'Known diff'}</span>
                              ) : isFail ? (
                                <span style={{ color: 'var(--rule-strong)' }}>
                                  {lang === 'hi' ? 'विफल' : 'Fail'}
                                </span>
                              ) : (
                                res.verdict
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </details>
            ))}

            {/* Part 2: Our own empirical measurements, strictly separated from published proof checks */}
            <section class="rule-top" style={{ marginTop: '40px' }}>
              <h2 class="page-title">
                {lang === 'hi'
                  ? 'कितनी बार सही (हमारी अपनी माप, जाँच में शामिल नहीं)'
                  : 'How often is it right (our own measurements, separate from proof)'}
              </h2>
              <p class="body-copy">
                {lang === 'hi'
                  ? 'इन संख्याओं का कोई बाहरी प्रकाशित उत्तर नहीं है, इसलिए इन्हें ऊपर की 80 जाँचों में नहीं गिना गया है। आँकड़े data/results में हैं। एआई ने अक्षर पढ़े हैं, किसी कैथी विशेषज्ञ ने अभी नहीं जाँचा है।'
                  : 'These measurements have no outside published ground truth, so they are kept apart from the 80 proof checks above. See data/results for measurements and scripts. The written-letter input was drafted by AI readers.'}
              </p>

              <h3 class="section-heading">
                {lang === 'hi'
                  ? '1. वर्तनी नियम और शब्द-सूची (आधुनिक हिंदी बनाम 1881 वर्तनी)'
                  : '1. Spelling rules and lexicon (modern Hindi vs 1881 spelling)'}
              </h3>
              <div class="table-scroll">
                <table class="ledger-table">
                  <thead>
                    <tr>
                      <th>{lang === 'hi' ? 'हाथों का समूह' : 'Split'}</th>
                      <th class="num">{lang === 'hi' ? 'शब्द' : 'Words'}</th>
                      <th class="num">{lang === 'hi' ? 'सीधा अनुवाद' : '1-to-1'}</th>
                      <th class="num">{lang === 'hi' ? 'पहला शब्द' : 'First word'}</th>
                      <th class="num">{lang === 'hi' ? 'छोटी सूची में' : 'In short list'}</th>
                      <th class="num">{lang === 'hi' ? 'सूची में नहीं' : 'No dict word'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{lang === 'hi' ? 'बनाने वाले 7 हाथ (dev)' : 'Design hands (7 dev hands)'}</td>
                      <td class="num">{readingAidData.dev.words}</td>
                      <td class="num">{readingAidData.dev.oneToOnePct}%</td>
                      <td class="num">{readingAidData.dev.firstDictPct}%</td>
                      <td class="num">{readingAidData.dev.inShortListPct}%</td>
                      <td class="num">{readingAidData.dev.noDictPct}%</td>
                    </tr>
                    <tr>
                      <td>
                        {lang === 'hi'
                          ? 'जाँच की 4 लिखावटें (VIII, IX, XI, XII)'
                          : 'Four test labels (VIII, IX, XI, XII)'}
                      </td>
                      <td class="num">{readingAidData.unseen4.words}</td>
                      <td class="num">{readingAidData.unseen4.oneToOnePct}%</td>
                      <td class="num">{readingAidData.unseen4.firstDictPct}%</td>
                      <td class="num">{readingAidData.unseen4.inShortListPct}%</td>
                      <td class="num">{readingAidData.unseen4.noDictPct}%</td>
                    </tr>
                    <tr>
                      <td>{lang === 'hi' ? 'सभी 18 परीक्षण हाथ (test)' : 'All 18 held-out test hands'}</td>
                      <td class="num">{readingAidData.testAll18.words}</td>
                      <td class="num">{readingAidData.testAll18.oneToOnePct}%</td>
                      <td class="num">{readingAidData.testAll18.firstDictPct}%</td>
                      <td class="num">{readingAidData.testAll18.inShortListPct}%</td>
                      <td class="num">{readingAidData.testAll18.noDictPct}%</td>
                    </tr>
                    <tr>
                      <td>
                        {lang === 'hi'
                          ? 'ग्रियर्सन की 1881 वर्तनी पर (सभी 25 लिखावटें)'
                          : "Against Grierson's own 1881 spelling (25 hands)"}
                      </td>
                      <td class="num">{readingAidData.all25.griersonTotal}</td>
                      <td class="num">{readingAidData.all25.griersonOneToOnePct}%</td>
                      <td class="num">{readingAidData.all25.griersonFirstPct}%</td>
                      <td class="num">—</td>
                      <td class="num">—</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3 class="section-heading">
                {lang === 'hi'
                  ? '2. अक्षर ट्रेसिंग, शब्द खोजना, शब्द तोड़ना, नाम संकेत और अंक'
                  : '2. Tracing, word spotting, word breaks, name cues and numbers'}
              </h3>
              <div class="table-scroll">
                <table class="ledger-table">
                  <thead>
                    <tr>
                      <th>{lang === 'hi' ? 'माप' : 'Measurement'}</th>
                      <th>{lang === 'hi' ? 'परिणाम' : 'Result'}</th>
                      <th>{lang === 'hi' ? 'सीमा / टिप्पणी' : 'Caveat'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        {lang === 'hi'
                          ? 'ट्रेसिंग (प्लेट I–II, अलग शैली)'
                          : 'Tracing (Plates I–II, leave-one-style-out)'}
                      </td>
                      <td class="tabular">
                        n={tracingData.clean.n}: {tracingData.clean.top1Pct}% / {tracingData.clean.top3Pct}% /{' '}
                        {tracingData.clean.top5Pct}% ({lang === 'hi' ? 'कंपन सहित' : 'wobble'}:{' '}
                        {tracingData.simulatedWobble.top1Pct}% / {tracingData.simulatedWobble.top3Pct}% /{' '}
                        {tracingData.simulatedWobble.top5Pct}%)
                      </td>
                      <td class="note-text">
                        {lang === 'hi'
                          ? 'पतले किए अक्षर व बनावटी कंपन, असली उँगली ट्रेसिंग नहीं।'
                          : 'Thinned ink + simulated wobble, not human finger tracings.'}
                      </td>
                    </tr>
                    <tr>
                      <td>
                        {lang === 'hi'
                          ? 'ट्रेसिंग (प्लेट XIII के असली अक्षर)'
                          : 'Tracing on Plate XIII real cut-out letters'}
                      </td>
                      <td class="tabular">
                        n={visionData.xiiiTracing.n}: {visionData.xiiiTracing.top1Pct}% /{' '}
                        {visionData.xiiiTracing.top3Pct}% / {visionData.xiiiTracing.top5Pct}%
                      </td>
                      <td class="note-text">
                        {lang === 'hi'
                          ? 'शीर्ष 5 में 75% से ऊपर, इसलिए ट्रेसिंग मुख्य तरीका है।'
                          : 'Above 75% top-5 threshold, so tracing stays primary alongside the chart.'}
                      </td>
                    </tr>
                    <tr>
                      <td>
                        {lang === 'hi'
                          ? 'नई लिखावट (प्लेट XX), AI की स्क्रिप्ट से रखी लकीरें'
                          : 'New hand (Plate XX), strokes placed by an AI by script'}
                      </td>
                      <td class="tabular">
                        n={scriptedXX.n}: {lang === 'hi' ? 'पहले पाँच में' : 'in the first five'}{' '}
                        {scriptedXX.asTried.top5} (
                        {lang === 'hi' ? 'बेंच की दूरी पर' : 'at the bench’s point spacing'}:{' '}
                        {scriptedXX.asBench.top5})
                      </td>
                      <td class="note-text">
                        {lang === 'hi'
                          ? 'दस अक्षर, दर बताने के लिए कम। किसी इंसान ने अभी उँगली से जाँच नहीं की है।'
                          : 'Ten letters, too few for a rate. No person has traced with a finger yet.'}
                      </td>
                    </tr>
                    <tr>
                      <td>
                        {lang === 'hi'
                          ? '“और कहाँ?” (6 हाथों के असली शब्द डिब्बों पर)'
                          : '“Where else?” on real word boxes (6 hands)'}
                      </td>
                      <td class="tabular">
                        n={visionData.spotting.trials}: {lang === 'hi' ? 'शीर्ष 1' : 'top-1'}{' '}
                        {visionData.spotting.top1Pct}%, {lang === 'hi' ? 'शीर्ष 3' : 'top-3'}{' '}
                        {visionData.spotting.top3Pct}%, {lang === 'hi' ? 'शीर्ष 5' : 'top-5'}{' '}
                        {visionData.spotting.top5Pct}%, mAP {visionData.spotting.mAP}
                      </td>
                      <td class="note-text">
                        {lang === 'hi'
                          ? 'एक ही हाथ के भीतर मिलती-जुलती जगहें; प्रमाण नहीं।'
                          : 'Same-hand look-alike hints only, never proof of identity.'}
                      </td>
                    </tr>
                    <tr>
                      <td>
                        {lang === 'hi' ? 'बिना जगह वाले शब्दों को तोड़ना (F1)' : 'Unspaced word breaks (R10, F1)'}
                      </td>
                      <td class="tabular">
                        {lang === 'hi' ? 'अभ्यास' : 'dev'} {metricsData.breaks.dev.f1} ·{' '}
                        {lang === 'hi' ? 'जाँच' : 'test'} {metricsData.breaks.test.f1}
                      </td>
                      <td class="note-text">
                        {lang === 'hi'
                          ? 'केवल सुझाव; उपयोगकर्ता टैप करके बदल सकता है।'
                          : 'Suggestion only; user adjusts breaks by tapping.'}
                      </td>
                    </tr>
                    <tr>
                      <td>
                        {lang === 'hi'
                          ? 'नाम संकेत शब्द (recall / ग़लत संकेत)'
                          : 'Name cue words (recall / false positive)'}
                      </td>
                      <td class="tabular">
                        {metricsData.nameCues.all.recallPct}% ({metricsData.nameCues.all.caughtNames}/
                        {metricsData.nameCues.all.trueNames}) · {lang === 'hi' ? 'ग़लत संकेत' : 'FP'}{' '}
                        {metricsData.nameCues.all.falsePositivePct}% ({metricsData.nameCues.all.falseCaught}/
                        {metricsData.nameCues.all.nonNames})
                      </td>
                      <td class="note-text">
                        {lang === 'hi'
                          ? 'संकेत मिलने पर नाम का विकल्प चालू होता है। ज़्यादातर नाम नहीं पहचाने जाते।'
                          : 'Cues switch on name mode. Most names are missed.'}
                      </td>
                    </tr>
                    <tr>
                      <td>
                        {lang === 'hi'
                          ? 'परीक्षण सेट आधारभूत CER (जाँच की 18 लिखावटें)'
                          : 'Test-set baseline CER (18 test hands)'}
                      </td>
                      <td class="tabular">
                        {lang === 'hi' ? 'सीधा' : '1-to-1'}{' '}
                        {(testsetData.baselines['one-to-one'].test.average * 100).toFixed(2)}% ·{' '}
                        {lang === 'hi' ? 'शब्दकोश पहला' : 'kunji-first'}{' '}
                        {(testsetData.baselines['kunji-first'].test.average * 100).toFixed(2)}% ·{' '}
                        {lang === 'hi' ? 'खाली' : 'empty'} 100%
                      </td>
                      <td class="note-text">
                        {lang === 'hi'
                          ? 'मॉडल-पढ़े अक्षरों से, फोटो-से-टेक्स्ट नहीं।'
                          : 'Starts from AI-read letters, not a photo OCR model.'}
                      </td>
                    </tr>
                    <tr>
                      <td>{lang === 'hi' ? 'अंक लिखकर फिर पढ़ना' : 'Number write-and-read round-trip'}</td>
                      <td class="tabular">
                        {metricsData.numberRoundTrips.landOk}/{metricsData.numberRoundTrips.landTotal}{' '}
                        {lang === 'hi' ? 'ज़मीन' : 'land'} · {metricsData.numberRoundTrips.moneyOk}/
                        {metricsData.numberRoundTrips.moneyTotal} {lang === 'hi' ? 'पैसा' : 'money'}
                      </td>
                      <td class="note-text">
                        {lang === 'hi'
                          ? 'टेस्ट सूट में 39,999 ज़मीन और 19,199 पैसे के मान भी जाँचे जाते हैं।'
                          : 'Unit tests also verify all 39,999 land and 19,199 money values.'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3 class="section-heading">
                {lang === 'hi'
                  ? '3. एक ही एआई ने दो बार पढ़ा। कितना मेल था?'
                  : '3. Agreement between two readings by the same AI model'}
              </h3>
              <p class="note-text">
                {lang === 'hi'
                  ? 'दोनों बार सामने छपा पाठ था। लिखे अक्षरों में 98.96% और रोमन पाठ में 99.19% मेल था। बाद में 40 पंक्तियाँ फिर पढ़ने पर 1,079 में 16 लिखे अक्षरों का फ़र्क मिला। एक ही ग़लती दो बार हो सकती है। ये आँकड़े सही होने की गारंटी नहीं हैं।'
                  : metricsData.agreementNote +
                    ' Agreement was 98.96% for written letters and 99.19% for Roman. A separate 40-line AI audit differed on 16 of 1,079 written characters.'}
              </p>
              <div class="table-scroll">
                <table class="ledger-table">
                  <thead>
                    <tr>
                      <th>{lang === 'hi' ? 'हाथ' : 'Hand'}</th>
                      <th>{lang === 'hi' ? 'भाग' : 'Split'}</th>
                      <th class="num">{lang === 'hi' ? 'पंक्तियाँ' : 'Lines'}</th>
                      <th class="num">{lang === 'hi' ? 'रोमन सहमति' : 'Roman'}</th>
                      <th class="num">{lang === 'hi' ? 'लिखे अक्षर सहमति' : 'Written'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metricsData.agreement.map((row) => (
                      <tr key={row.hand}>
                        <td>{row.hand}</td>
                        <td>{row.split}</td>
                        <td class="num">{row.lines}</td>
                        <td class="num">{row.roman !== null ? `${(row.roman * 100).toFixed(1)}%` : '—'}</td>
                        <td class="num">
                          {row.written !== null ? `${(row.written * 100).toFixed(1)}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Right summary column */}
          <aside class="ledger-aside proof-totals" aria-label={lang === 'hi' ? 'जाँच सारांश' : 'Proof summary'}>
            <dl>
              <dt>{lang === 'hi' ? 'कुल जाँचें' : 'Total checks'}</dt>
              <dd class="tabular">{summary.total}</dd>
              <dt>{lang === 'hi' ? 'सही मिलीं' : 'Match'}</dt>
              <dd class="tabular">{summary.match}</dd>
              <dt>{lang === 'hi' ? 'ज्ञात अंतर (समझाए गए)' : 'Known differences'}</dt>
              <dd class="tabular doubt-label">{summary.differs}</dd>
              <dt>{lang === 'hi' ? 'विफल' : 'Fail'}</dt>
              <dd class="tabular">{summary.fail + summary.error}</dd>
            </dl>
            <button type="button" class="btn" style={{ width: '100%' }} disabled={running} onClick={execute}>
              {running
                ? lang === 'hi'
                  ? 'जाँच चल रही है…'
                  : 'Running…'
                : lang === 'hi'
                  ? 'फिर चलाइए'
                  : 'Run again'}
            </button>
            <p class="note-text" style={{ marginTop: '10px' }}>
              <a href="./testset">
                {lang === 'hi' ? 'परीक्षण सेट और स्कोरर खोलिए →' : 'Open test set and scorer →'}
              </a>
            </p>
          </aside>
        </div>
      </div>
    </Layout>
  );
}

render(<ProofApp />, document.getElementById('app') as HTMLElement);
