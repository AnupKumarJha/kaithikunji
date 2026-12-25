# कैथी कुंजी — Kaithi Kunji

**बिहार के पुराने कैथी काग़ज़ अक्षर-अक्षर खुद पढ़िए, हर शक के साथ और बिना कुछ अपलोड किए।**

An offline, Hindi-first workbench for families, learners, and developers to read historical Kaithi handwriting letter by letter, decode old Bihar land and money marks, and benchmark Kaithi readers on an open test set — with nothing uploaded from the device.

**Live site:** https://kaithikunji.vercel.app

![Kaithi Kunji reading glass over the 1880 Patna petition](docs/screenshot.png)

## Try it in 60 seconds

- **Site (works offline after first visit):** Open https://kaithikunji.vercel.app and drag the reading glass across the 1 November 1880 Patna petition (Plate XIII) to compare the ink with an AI Hindi draft; compare five scribes on `/hands`; decode `10 bigha 16 kattha 6 dhur` on `/numbers`; or open your own photograph privately on `/bench`.
- **Command line** (Node 20+):

  ```bash
  npx github:AnupKumarJha/kaithikunji read लीखा पकर मे
  npx github:AnupKumarJha/kaithikunji read --name रंजीत
  npx github:AnupKumarJha/kaithikunji number land "S 1"
  npx github:AnupKumarJha/kaithikunji area 10-16-6 --laggi 8.25ft
  printf '%s\n' '{"id":"VIII-03","text":"इसटेशन"}' > predictions.jsonl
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

The same 80 checks cover printed examples, derived calculations and safeguards in `npm run proof`, `npm test`, and in your browser on [/proof](https://kaithikunji.vercel.app/proof):

```text
Compared with published values                  checks   match  differs    fail
Numbers: land, money and weight                     30      29        1       0
Units: land area and weight                         13      13        0       0
Spelling rules: Kaithi to Hindi                     27      26        1       0
Script mapping, dates and pages                     10      10        0       0
Total                                               80      78        2       0
```

The two `differs` rows are disagreements with the sources (`1So||--` drawn without a ser stroke on Grierson Plate IV; `जोग → योग्य` dropping a final `य` in Pandey N3389 p. 25).

### Agreement with reference spellings (`npm run measure`)

The [data card](data/testset/DATACARD.md) describes 377 lines on 21 plates. The 25 hand labels represent at most 23 scribes. One AI model read each line twice with the print in view. The readings agreed on 98.96% of written characters and 99.19% of Roman characters. Shared mistakes are invisible here. The release retains 230 doubts on 157 lines. Of the Roman lines, 68 were assembled from printed words. The scoring conversion differs from the source converter on [61 lines](data/plates/normal-changes.json). Both versions ship.

These word results start from AI-read letters. They measure agreement on eligible words against a partly AI-drafted reference. The modern reference author saw four test hands. Lexicon (`29,776` Wikisource words + `591` frozen terms compiled by an AI model) and rule costs were frozen before scoring held-out hands.

| Hand group                                          | Words | 1-to-1 conversion | First word (or as-written) | In short list | No dict word |
| --------------------------------------------------- | ----: | ----------------: | -------------------------: | ------------: | -----------: |
| Design hands (7 `dev` hands)                        |   529 |             59.7% |                      72.6% |         81.3% |        14.9% |
| Four test labels (`VIII`, `IX`, `XI`, `XII`)        |   644 |             52.0% |                      66.6% |         78.1% |        21.9% |
| All 18 held-out `test` hands                        | 1,632 |             61.0% |                      72.7% |         82.7% |        20.8% |
| Against Grierson's own 1881 spelling (all 25 hands) | 2,205 |             68.6% |                      73.0% |             — |            — |

The dictionary method scores **worse** than direct conversion on whole lines. In the [results](data/results/testset.json), test-set CER on 18 held-out hands is **10.65%** (`one-to-one`), **10.94%** (`kunji-first`), **100.00%** (`empty`); letter matching top-5 is **88.9%** on Plates I–II leave-one-style-out (`n=190`, **87.9%** with simulated wobble) and **81.0%** on selected Plate XIII cut-outs (`n=205` of 314 boxes, no finger study; when an AI reviewer placed strokes by script over ten letters of Plate XX, a hand not used for tuning, 5 of 10 were in the first five, and 4 of 10 at the bench's own point spacing); same-hand word spotting ("और कहाँ?") top-3 is **67.9%** (`n=81`, reported overlap score `0.563`, see [limitations](docs/VALIDATION.md)); word-break F1 is **0.774** on `test`.

## Limits and misuse

- **A reading aid, not a certified translation.** Do not use Kaithi Kunji to settle land disputes or file court claims. Bench printouts and exports preserve marked doubts. Automatic cues miss most names. Select name mode yourself. For a certified translation, ask your district revenue office; a news report of 30 January 2026 ([Patna Press](https://patnapress.com/bihar-katthi-script-translation-service-launch/)) mentions 29 state-empanelled translators at Rs 220 per page (we have not used that service).
- **Study aid and reference, not an automatic reader.** Today Kaithi Kunji is a study aid and reference with a private workbench; it does not read an unknown document by itself. On a Plate XIV crop darkened and tilted by software, an AI reviewer working without the printed answer could identify only three letters (`ह`, and tentatively `र` and `म`). No person has tried this yet. On `/bench`, you trace or pick letters yourself; the site processes your photograph locally. Downloaded JSON includes a working photo. Erase stored work on shared devices and protect downloaded files.
- **No human Kaithi expert has checked this yet.** AI models drafted the positions, transcriptions, modern Hindi and interface copy. The code was also written by AI coding assistants under the maintainer's direction. A native speaker still needs to review the Hindi — see [docs/PROVENANCE.md](docs/PROVENANCE.md), [docs/VALIDATION.md](docs/VALIDATION.md), and [docs/LIMITS.md](docs/LIMITS.md).

## Context and other Kaithi tools

In July 2025 the Government of Bihar and the Digital India BHASHINI Division [signed an agreement](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2142209) for AI transliteration of Kaithi records into Devanagari. In the same release the state's land department says that people and survey staff have great difficulty reading the old survey records. That is the main official effort, and it is far larger than this one. Kaithi Kunji is independent of it and has no link with either body. The two could complement each other: an open test set with a published scorer lets anyone, including that project, report an error rate that others can check, and a reading aid lets a family examine a machine's reading against the ink. We found no public product or published accuracy from it as of December 2026.

Other Kaithi reading tools exist — including Kaithi Sahayak, MultiLipi, KaithiLens, and Kaithi-Drishyam — and a single-character recognition paper appeared in February 2026 (Rajak & Prakash, Springer LNNS, doi `10.1007/978-3-032-09825-2_30`). We offer **open handwritten Kaithi text, line by line, with a published reading** (`data/testset/`). All Kaithi tools are invited to run our scorer and submit predictions via pull request.

## How it works

`src/core/` holds pure TypeScript modules (script mapping from UnicodeData.txt, 19 Kaithi spelling rules, multi-key lexicon, Plate IV + N3367 number decoder, laggi-gated unit math, Sauvola ink/line finder, Zhang-Suen traced-letter matcher, HOG query-by-example word spotter, and CER scorer). See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DPG.md](docs/DPG.md).

## Roadmap and contributing

See [ROADMAP.md](ROADMAP.md) for deliberately excluded features (OCR model, Fasli/Samvat dates, share fractions, ruled tabular khatiyans, sister scripts) and [CONTRIBUTING.md](CONTRIBUTING.md) for how to report transcription errors or submit test-set results.

## Licence and citation

- Code: **Apache-2.0** ([LICENSE](LICENSE))
- Original data and documentation: **CC BY 4.0** ([data/SOURCES.md](data/SOURCES.md), [data/testset/DATACARD.md](data/testset/DATACARD.md))
- Grierson's 1881 scans and printed readings: **Public domain**
- Citation metadata: [CITATION.cff](CITATION.cff)
