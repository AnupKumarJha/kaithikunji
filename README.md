# कैथी कुंजी — Kaithi Kunji

**बिहार के पुराने कैथी काग़ज़ अक्षर-अक्षर खुद पढ़िए, हर शक के साथ और बिना कुछ अपलोड किए।**

An offline, Hindi-first workbench for families, learners, and developers to read historical Kaithi handwriting letter by letter, decode old Bihar land and money marks, and benchmark Kaithi readers on an open test set — with nothing uploaded from the device.

**Live site:** https://kaithikunji.vercel.app

![Kaithi Kunji reading glass over the 1880 Patna petition](docs/screenshot.png)

## Try it in 60 seconds

- **Site (works offline after first visit):** Open https://kaithikunji.vercel.app and drag the reading glass across the 1 November 1880 Patna petition (Plate XIII) to see it turn into Hindi; compare five scribes on `/hands`; decode `10 bigha 16 kattha 6 dhur` on `/numbers`; or open your own photograph privately on `/bench`.
- **Command line:**

  ```bash
  npx github:AnupKumarJha/kaithikunji read लीखा पकर मे
  npx github:AnupKumarJha/kaithikunji read --name रंजीत
  npx github:AnupKumarJha/kaithikunji number land "S 1"
  npx github:AnupKumarJha/kaithikunji area 10-16-6 --laggi 8.25ft
  npx github:AnupKumarJha/kaithikunji score predictions.jsonl --split test
  ```
- **Library (pure TypeScript, zero DOM/network):**

  ```bash
  npm install github:AnupKumarJha/kaithikunji
  ```

  ```ts
  import { buildLexicon, readWord, readLand, landArea } from 'kaithikunji';
  ```

## How we know it is right

Every published-source check runs identically in `npm run proof`, `npm test`, and live in your browser on [/proof](https://kaithikunji.vercel.app/proof):

```text
Compared with published values                  checks   match  differs    fail
Numbers: land, money and weight                     30      29        1       0
Units: land area and weight                         13      13        0       0
Spelling rules: Kaithi to Hindi                     27      26        1       0
Script mapping, dates and pages                     10      10        0       0
Total                                               80      78        2       0
```

The two `differs` rows are honest, explained disagreements with printed source quirks (`1So||--` drawn without a ser stroke on Grierson Plate IV; `जोग → योग्य` dropping a final `य` in Pandey N3389 p. 25).

### Reading-aid accuracy on settled hands (`npm run measure`)

Input is the AI-read written-letter layer (not photo-to-text OCR). Lexicon (`29,776` Wikisource words + `591` frozen terms) and rule costs were frozen before scoring held-out hands.

| Hand group                                          | Words | 1-to-1 conversion | First word (or as-written) | In short list | No dict word |
| --------------------------------------------------- | ----: | ----------------: | -------------------------: | ------------: | -----------: |
| Design hands (7 `dev` hands)                        |   529 |             59.7% |                      72.6% |         81.3% |        14.9% |
| Original 4 unseen hands (`VIII`, `IX`, `XI`, `XII`) |   644 |             52.0% |                      66.6% |         78.1% |        21.9% |
| All 18 held-out `test` hands                        | 1,632 |             61.0% |                      72.7% |         82.7% |        20.8% |
| Against Grierson's own 1881 spelling (all 25 hands) | 2,205 |             68.6% |                      73.0% |             — |            — |

Other measured baselines (`data/results/*.json`): test-set CER on 18 held-out hands is **11.54%** (`one-to-one`), **11.83%** (`kunji-first`), **100.00%** (`empty`); letter tracing top-5 is **88.9%** on Plates I–II leave-one-style-out (`n=190`, **87.9%** with simulated wobble) and **81.0%** on Plate XIII cut-outs (`n=205`); same-hand word spotting ("और कहाँ?") top-3 is **67.9%** (`n=81`, mAP `0.563`); word-break F1 is **0.774** on `test`.

## Limits and misuse

- **A reading aid, not a certified translation.** Do not use Kaithi Kunji to settle land disputes or file court claims. Every printed page and export repeats this warning and keeps every doubt visible. For a certified translation, ask your district revenue office; a news report of 30 January 2026 ([Patna Press](https://patnapress.com/bihar-katthi-script-translation-service-launch/)) mentions 29 state-empanelled translators at Rs 220 per page (we have not used that service).
- **Not a photo-to-text OCR tool.** On `/bench`, you trace or pick letters yourself; your photograph never leaves the device.
- **No human Kaithi expert has checked this yet.** All added transcriptions, modern Hindi drafts, and Hindi UI copy were produced by AI models — see [docs/PROVENANCE.md](docs/PROVENANCE.md), [docs/VALIDATION.md](docs/VALIDATION.md), and [docs/LIMITS.md](docs/LIMITS.md).

## Context and other Kaithi tools

An official Press Information Bureau release (4 July 2025, [PRID 2142209](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2142209)) notes that _"most of old records of cadastral and revisional Survey are written in Kaithi Script and the raiyats as well as survey staff is facing lots of difficulties in deciphering these documents."_ Other Kaithi reading tools exist — including Kaithi Sahayak, MultiLipi, KaithiLens, and Kaithi-Drishyam — and a single-character recognition paper appeared in February 2026 (Rajak & Prakash, Springer LNNS, doi `10.1007/978-3-032-09825-2_30`). The open gap we address is **open handwritten Kaithi text, line by line, with a published reading** (`data/testset/`). All Kaithi tools are invited to run our scorer and submit predictions via pull request.

## How it works

`src/core/` holds pure TypeScript modules (script mapping from UnicodeData.txt, 19 Kaithi spelling rules, multi-key lexicon, Plate IV + N3367 number decoder, laggi-gated unit math, Sauvola ink/line finder, Zhang-Suen traced-letter matcher, HOG query-by-example word spotter, and CER scorer). See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DPG.md](docs/DPG.md).

## Roadmap and contributing

See [ROADMAP.md](ROADMAP.md) for deliberately excluded features (OCR model, Fasli/Samvat dates, share fractions, ruled tabular khatiyans, sister scripts) and [CONTRIBUTING.md](CONTRIBUTING.md) for how to report transcription errors or submit test-set results.

## Licence and citation

- Code: **Apache-2.0** ([LICENSE](LICENSE))
- Original data and documentation: **CC BY 4.0** ([data/SOURCES.md](data/SOURCES.md), [data/testset/DATACARD.md](data/testset/DATACARD.md))
- Grierson's 1881 scans and printed readings: **Public domain**
- Citation metadata: [CITATION.cff](CITATION.cff)
