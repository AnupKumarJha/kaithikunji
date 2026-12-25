# Validation

This document explains what evidence each part of Kaithi Kunji rests on, what was checked against outside published sources, what we measured ourselves, and where the evidence is thin.

## 1. Published-source proof checks (`npm run proof`, `/proof`)

`src/proof/checks.ts` contains **80 checks**. Some compare published examples, some derive values from published definitions and others test safeguards such as refusing ambiguous input. No expected value or tolerance changed in the review. One check, `unit-kattha-patna`, tests arithmetic only: the glossary prints about 1,361 sq ft for a Patna kattha and no laggi length, so the 8 ft 3 in used there is our own back-calculation from that figure.

| Group                           | Checks |  Match | Known differs |  Fail | Sources                                                             |
| ------------------------------- | -----: | -----: | ------------: | ----: | ------------------------------------------------------------------- |
| Numbers: land, money and weight |     30 |     29 |             1 |     0 | Grierson 1881 Plate IV & X; Pandey N3367 (2007); UnicodeData.txt    |
| Units: land area and weight     |     13 |     13 |             0 |     0 | Grierson _Bihar Peasant Life_ (1885); Bihar Revenue Glossary (2025) |
| Spelling rules: Kaithi to Hindi |     27 |     26 |             1 |     0 | Grierson 1881 pp. 2–4 & Plates V, VIII, XIII; Pandey N3389 (2007)   |
| Script mapping, dates and pages |     10 |     10 |             0 |     0 | UnicodeData.txt; Pandey N3389; Grierson 1881 Plates V–XXX           |
| **Total**                       | **80** | **78** |         **2** | **0** |                                                                     |

### The two explained known differences

1. **`num-weight-odd-drawn`:** On Plate IV (PDF 25), the example labelled `1 Md. 10 Srs. 10 Chhṭks.` draws an `S` mark instead of a vertical quarter stroke between `1` and the circle (`1 S o | | - -`). Read strictly as drawn there is no ser stroke, yielding `1 maund 10 chhatank` (`0 ser`). Our decoder returns both readings (labelled and as-drawn) with a note rather than hiding the discrepancy.
2. **`sp-r6b`:** Pandey N3389 (p. 25) gives `जोग → योग्य` as an example of `ज` for `य`, where the final `य` is also dropped. Because our engine intentionally never invents dropped final consonants, `explain('जोग', 'योग्य')` returns no rule and `readWord('जोग')` offers `योग`.

## 2. How the 25 hands were split and what was frozen

The 25 hand labels (377 lines) represent **at most 23 scribes**. Each label stays in a single split (`data/testset/splits.json`):

- **`dev` (7 hands, 126 lines):** `V`, `VIa`, `VIb`, `VIIa`, `VIIb` (one petition in five hands, kept together), `X`, `XIII`.
- **`test` (18 hands, 251 lines):** `VIII`, `IX`, `XI`, `XII`, `XIV`, `XV`, `XVII`, `XVIII`, `XX`, `XXII`, `XXIII`, `XXIVa`, `XXIVb`, `XXVIa`, `XXVIb`, `XXVIII`, `XXIX`, `XXX`. Multi-plate texts (`XI`+`XII` and `XXIX`+`XXX`) stay together in `test`.

**Frozen before scoring held-out hands (24 December 2026):**

- Spelling rule costs (`src/core/rules.ts`), rarity weight (`0.45`), and word-break weights (`4.2 / 1.6 / 0.9`).
- `data/lexicon/terms.txt` (591 land, court, and petition terms compiled by an AI model; frozen SHA-256 `fba849f68245f6c84f771bd3223e66f5a9c4e3cff7c17f15c51bef67149c8e8b`, checked by `tests/integrity.test.ts`).
- `data/lexicon/words.tsv` (29,776 words counted from 619 public-domain Hindi Wikisource novel pages, confirmed against CC0/CC-BY Aksharantar subsets).

`tests/findings.test.ts` fails if any of these costs or weights changes.

**Caveat on `data/gold/modern.tsv`:** The modern-word mapping (`modern-draft.txt`, imported into `data/gold/modern.tsv`) was drafted by a language model while seeing the 1881 printed readings of hands `V`–`XIII` (including four of the `test` hands: `VIII`, `IX`, `XI`, `XII`), and no Hindi scholar has verified it yet.

## 3. Empirical measurements (`npm run measure`, `data/results/*.json`)

These figures have no outside published ground truth and are kept separate from the 80 proof checks. All were computed directly by `scripts/measure.mjs` and `scripts/measure-vision.mjs` on the settled 25-hand dataset.

### 3.1 Reading aid (written letters → modern Hindi vs 1881 spelling)

| Hand group                                              |     Words | 1-to-1 conversion | First dictionary word (or as-written) | Right word in short list | No dictionary word | Median / p90 list length |
| ------------------------------------------------------- | --------: | ----------------: | ------------------------------------: | -----------------------: | -----------------: | -----------------------: |
| Design hands (7 `dev` hands)                            |       529 |             59.7% |                                 72.6% |                    81.3% |              14.9% |                    2 / 3 |
| Four test labels (`VIII`, `IX`, `XI`, `XII`)            |       644 |             52.0% |                                 66.6% |                    78.1% |              21.9% |                    2 / 3 |
| All 18 held-out `test` hands                            |     1,632 |             61.0% |                                 72.7% |                    82.7% |              20.8% |                    2 / 3 |
| **Against Grierson's own 1881 spelling (all 25 hands)** | **2,205** |         **68.6%** |                             **73.0%** |                        — |                  — |                        — |

The AI readers saw the printed text. These are consistency measurements on their `written` layer. The word comparison excludes lines with unequal token counts, line-break fragments, some apostrophe forms, digits, empty tokens and non-initial capitalised names. It skips explicit exclusions in `modern.tsv` and falls back to the scoring spelling when an entry is absent. The word and line metrics therefore use different populations. Roughly 1 word in 5 on held-out hands finds no dictionary word, and against Grierson's own conservative 1881 spelling (`pakar`, `moje`, `kiá`) the gain over plain 1-to-1 conversion is modest (73.0% vs 68.6%) because the dictionary prefers modern Hindi forms (`पकड़`, `मौज़े`, `किया`).

### 3.2 Test-set baselines (Character Error Rate, lower is better)

Scored against regenerated `normal` after NFC with spaces, punctuation, symbols, selected invisible characters and nukta removed, and Devanagari digits read as ASCII digits. Starts from AI-read letters — no photo-to-text OCR model is listed yet.

| Baseline                                               | `dev` macro CER (7 hands) | `test` macro CER (18 hands) | `test` pooled CER |
| ------------------------------------------------------ | ------------------------: | --------------------------: | ----------------: |
| `one-to-one` (AI-read written letters)                 |                    11.60% |                      10.65% |            11.21% |
| `kunji-first` (first dictionary word; cues skip names) |                    12.97% |                      10.94% |            11.40% |
| `empty` (scorer sanity check)                          |                   100.00% |                     100.00% |           100.00% |

**Corrected on 25 December 2026.** Until then the scorer counted a Devanagari digit as an error against the ASCII digit in `normal`, so a perfect reading could score 0.89%. The earlier published figures (14.06% and 11.54% for `one-to-one`, 15.42% and 11.83% for `kunji-first`) were too high for that reason. `tests/findings.test.ts` now checks that a perfect reading scores 0 in either digit form and recomputes the `one-to-one` rates from `lines.jsonl`.

Note that `kunji-first` scores slightly _worse_ than `one-to-one` against Grierson's `normal` (10.94% vs 10.65% on `test`) for the same reason noted in §3.1: Grierson's transliteration preserves older historical spellings that the modern Hindi lexicon modernises.

### 3.3 Tracing, word spotting, word breaks, name cues, and numbers

| Measurement                                       |       Sample | Result                                                                         | Notes and decision rule                                                                                              |
| ------------------------------------------------- | -----------: | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Letter tracing (Plates I–II, leave-one-style-out) |          190 | Top-1 67.9% · Top-3 84.2% · Top-5 88.9%                                        | Thinned ink skeletons across unseen styles (grouped equivalent signs). With simulated wobble: 60.0% / 84.2% / 87.9%. |
| Letter tracing on Plate XIII real cut-out letters |          205 | Top-1 50.2% · Top-3 69.8% · Top-5 **81.0%**                                    | Above 75% top-5 threshold (spec §3.2), so tracing stays primary alongside the 1-tap full chart.                      |
| "और कहाँ?" spotting on real word boxes (6 hands)   |    81 trials | Top-1 44.4% · Top-3 **67.9%** · Top-5 72.8% · mAP 0.563                        | Above 50% top-3 threshold (spec §11). On Plate XIII: 6 trials, top-1 83.3%, top-3 100%. Look-alike hint only.        |
| Unspaced word breaks (R10)                        |     25 hands | `dev` F1 **0.778** (P 0.729, R 0.834) · `test` F1 **0.774** (P 0.747, R 0.802) | Suggestion only; never applied silently.                                                                             |
| Name cue words (§4.4)                             | 2,216 tokens | Recall **23.9%** (69/289) · False positive **1.4%** (27/1,927)                 | Proposes a "name?" toggle only.                                                                                      |
| Number round-trip (`write` → `read`)              |       59,198 | 39,999/39,999 land (both systems) · 19,199/19,199 money                        | Tested exhaustively in `tests/core.test.ts` (0–99 bigha, 0–99 rupees).                                               |

### Letter matching on each hand

Every hand here is unseen in one sense: its own letters were left out of the comparison set. All are still 1881 plates, and all shapes but the last row's are thinned ink. None are finger strokes.

| Hand                                        | Letters | Right letter in first five | In first ten |
| ------------------------------------------- | ------: | -------------------------: | -----------: |
| Plate I, Kaithi                             |      56 |                 53 (94.6%) |   55 (98.2%) |
| Plates I–II, Magahi                         |      42 |                 37 (88.1%) |   39 (92.9%) |
| Plates I–II, Tirhuti                        |      44 |                 40 (90.9%) |   42 (95.5%) |
| Plates I–II, Bhojpuri                       |      48 |                 39 (81.3%) |   44 (91.7%) |
| Plate XIII, a running petition              |     205 |                      81.0% |        86.3% |
| Plate XX, strokes placed by an AI by script |      10 |                          5 |            8 |

The first four rows are copybook letters written one by one. Running handwriting is harder, and the last row is the only trial with drawn strokes on a hand that no part of this project was tuned on. An AI reviewer looked at line XX-05, typed stroke coordinates over ten letters and replayed them by script. Five were in the first five, three came seventh to ninth and two were not in the first ten. The trial put points two pixels apart. At the four pixels the bench uses, the same strokes give 4 of 10 in the first five and 8 in the first ten. The [strokes](../data/letters/XX-scripted-strokes.json) are in the repository and `npm run measure` repeats both counts. **No person has traced with a finger yet.** Ten letters cannot give a rate, but it is a warning: **on a new hand, expect the right letter to be missing from the first five about half the time.** The bench therefore offers the next five, says this beside the choices and keeps the full chart one tap away. We have no boxed letters for the other 24 hands, so we cannot give a measured figure for them.

### What the measurements leave out

`npm run measure` recomputes the text, template and small round-trip measurements. The exhaustive round trips are in `npm test`. The two image results are stored in [vision.json](../data/results/vision.json). Reproducing those needs the separately prepared page scans and annotations, Python via uv, Pillow and NumPy. We reran `node scripts/measure-vision.mjs --from <prepared-data-dir>` and obtained the same results. Both scripts now also record the first ten. The matcher uses 205 of 314 Plate XIII boxes after filtering to individual Devanagari letters in the eligible range, represented sign groups and usable skeletons. The spotting test uses repeated spellings of at least three code points. It counts a hit at 25% overlap relative to the smaller box. Its reported mAP uses up to six results and allows more than one overlap with the same target, so it can overstate retrieval quality. Neither experiment measures a person using a phone.

## 4. Source and release audit, 25 December 2026

The [source counts](../data/results/source-counts.json), [AI audit](../data/results/audit.json) and [rule observations](../data/results/rules-observed.json) accompany this release. We compared every settled line, note, alternative, polygon and split with the prepared source and ran its validator. All 25 JSON files were present. A directory link count of 27 includes the directory entries for self and parent. There are 21 text plates. XI and XII share one writer, XXIX and XXX another. XXIII and XXIVa might also share a writer. All three pairs stay in the test split. The macro CER gives each label one vote.

The 377 lines contain 2,948 reader-spaced words excluding standalone punctuation, 10,528 letters, marks and digits, and 230 recorded doubts across 157 lines. The 678 placed words include 94 on XIII and 584 occurrences on V–VII. There are 314 letter boxes on XIII. The source has 974 letter images. The project uses 904 after excluding 70 Mahajani images, plus all 71 number images. AI readers copied 309 Roman lines directly and assembled 68 from print where line breaks differ. No human Kaithi reader checked the boxes or readings.

### Two converters and one scoring target

`settled_normal` preserves the source Python output. `normal` is the existing TypeScript scoring target. The [complete delta](../data/plates/normal-changes.json) covers 61 lines. Comparing Unicode code points with Python SequenceMatcher gives 79 edits across those lines.

- 34 vowel-separating hyphens were removed.
- 26 instances of ञ and 13 of ञ् became ं.
- Three र्स. became रु॰ on X-04 and XXIX-09.
- Two Latin ḥ became ः on XVIII-02 and XVIII-04. On XXX-05, ḳअ became क.

These are conversion choices. The source reports 76 potentially faulty lines, counting overlapping flags once. Of these, 33 changed and 43 stayed the same. Another 28 changed outside the flagged set. The ञ and Latin flags clear, but 48 lines with certain न् clusters and seven with parenthetical remarks still trigger the original tests, 52 distinct lines. Some clusters are correct. The scorer retains the specified strict comparison, so it may penalise valid variants such as a nasal dot in place of a class nasal. Do not interpret the changed lines as verified corrections. `tests/review.test.ts` checks the counts against the two targets and the audit.

### Agreement and uncertainty

Claude Opus 5.6 read each line in two sessions with the printed answer visible. A further session settled differences. Before settling, the written passes differed by 110 of 10,546 code points (98.96% agreement, 284 identical lines, 97.03–100% per hand). Roman differed by 99 of 12,270 (99.19%, 334 identical lines). The denominator uses the longer reading of each pair, so it differs from the settled character count. With notation harmonised, the source reports 99.08% written and 99.76% Roman agreement.

The separate audit sampled one line per hand plus 15 more (seed 1881). Four lines seen earlier were replaced. Of the 40 blind readings, 36 were by Claude Fable 5.2 and four by Claude Opus 5.6. The auditor saw print and a summary of difficult words. Written disagreement was 16/1,079 (29 identical lines), Roman 2/1,261 (38 identical). Reinspection found no definite reading correction and left four characters open in three places. The audit added the alternative मेड़बं for मेडवं on XI-04 and recorded 25 mechanical fixes. These models can share errors. This does not establish a human error rate.

### Spot checks against published pages

- [Grierson 1881, Plate IV, PDF 25](https://archive.org/details/handbooktokayath00grie) shows `10|||1|1` for 10 bigha 16 kattha 6 dhur, `|1` for 6 kattha, `|||o` for 15 kattha, `SS||1` for 11 dhur and `SS|o` for 5 dhur. The money rows include `|-)` for 5 anna, `|||)` for 12 anna, `)|||` for 9 pie and `7||--)|1` for 7 rupees 10 anna 4 pie. Weight examples include `S||-` for 9 chhatank, `|1` for 11 ser and `|||` for 30 ser. The maund discrepancy remains above. The six-pie mark is uncertain. The tests require each of 57 non-digit examples to include the labelled value among the alternatives.
- [Pandey N3389](https://www.unicode.org/wg2/docs/n3389.pdf) §5.3 p. 25 and §5.6 p. 27 give the जोग / योग्य issue and examples behind पता / पत्ता, करम / कर्म and परदेस / प्रदेश. [N3367](https://www.unicode.org/wg2/docs/n3367.pdf) §5.2 describes the circle convention.
- [Grierson 1885](https://archive.org/details/cu31924072688025) §§1490–1492, 1495 and 1498 support the assumed 18-inch hath, six hath to three yards, a kos of 1,200 such laggi (80 yards over two miles), 20 dhur to one kattha, 400 to a bigha, 1,600 square yards per pakka bigha, 4,840 per acre and the standard maund of about 82.286 pounds. A village measure can differ.

### Second Chrome exercise: an imitated page on a table

An AI reviewer made two pictures by software from plate scans: each page was set on a dark background, tilted 2.5°, blurred and shaded from one side to imitate a photograph on a table. No camera was used. They were opened at 360 × 780. Before this review the bench read table and page edges as lines (13 bands, five of them false on one picture) and opened on a black strip. It now finds the page, sets the crop frame to it and drops bands that are dark or empty. On the same pictures it finds 9 bands (two are the printed headings, seven are writing) and 13 bands (all writing). `tests/photo.test.ts` repeats the case with a drawn picture whose lit table is as bright as its shaded paper. Photographs with a pale table, a curled page or a second page beside the first still need the corners set by hand.

### Chrome exercise

In a 360 × 780 touch viewport, a Plate XIV crop (scan i42, x 160, y 2015, 2880 × 1330) was reduced, darkened unevenly, tilted +3° and saved as JPEG. The bench estimated −3° and found six bands including a partial line. The exercise was run by an AI reviewer (OpenAI Codex). Working without the printed answer to XIV-09, it could identify only ह and tentatively र and म. The disputed ज / प was absent from the returned five. The full AI draft, हजुर मे जाकर नालीश करो, required the reference. This was a software exercise on one plate, with no person reading, and no teacher, physical Android handset or 1912 record involved.

Chrome recorded no HTTP request during photo input and line detection. Tests included malformed, dark and blank images, keyboard file opening, quarter-turn dimensions, offline reopening, erase, JSON restoration, rejection of an external photo URL and six pages of PDF output. In a throwaway clone the original tests caught a wrong bigha conversion but missed faulty explanation arithmetic and deleted JSONL doubts. Regression tests cover both omissions.

## 5. Evidence map by component

| Component                                           | Grounded in                                                                                      | Unverified / thin                                           |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Script mapping (`script.ts`)                        | UnicodeData.txt (63 pairs + 5 explicit signs), N3389                                             | —                                                           |
| Numbers & units (`numbers.ts`, `units.ts`)          | Grierson 1881 Plate IV & X, Pandey N3367, _Bihar Peasant Life_ 1885, Bihar Revenue Glossary 2025 | District frequency of Plate IV vs N3367 conventions unknown |
| Published spelling rules (R1–R12, R14, R17)         | Grierson 1881 pp. 2–4, Pandey N3389 §5                                                           | R9 sources disagree (both cited)                            |
| Observed spelling rules (R13, R15, R16, R18, R19)   | Our comparison of 21 plates with modern Hindi                                                    | Not from a printed Kaithi grammar                           |
| Plate XIII & 25-hand `written` / `modern` / `words` | AI vision-language readers settled against Grierson's 1881 print                                 | **No human Kaithi reader has checked them yet**             |
| Tracing & word spotting (`match.ts`, `spot.ts`)     | Thinned Plate I–II sprites, Plate XIII cut-outs, 6-hand word boxes                               | No live human finger-tracing study yet                      |
