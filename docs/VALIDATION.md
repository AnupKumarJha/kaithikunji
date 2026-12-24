# Validation

This document explains what evidence each part of Kaithi Kunji rests on, what was checked against outside published sources, what we measured ourselves, and where the evidence is thin.

## 1. Published-source proof checks (`npm run proof`, `/proof`)

`src/proof/checks.ts` contains **80 checks** whose expected values were copied directly from published sources without tuning tolerances:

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

All 25 transcribed hands (377 lines) from Grierson (1881) are split **strictly by scribe, never by line** (`data/testset/splits.json`):

- **`dev` (7 hands, 126 lines):** `V`, `VIa`, `VIb`, `VIIa`, `VIIb` (one petition in five hands, kept together), `X`, `XIII`.
- **`test` (18 hands, 251 lines):** `VIII`, `IX`, `XI`, `XII`, `XIV`, `XV`, `XVII`, `XVIII`, `XX`, `XXII`, `XXIII`, `XXIVa`, `XXIVb`, `XXVIa`, `XXVIb`, `XXVIII`, `XXIX`, `XXX`. Multi-plate texts (`XI`+`XII` and `XXIX`+`XXX`) stay together in `test`.

**Frozen before scoring held-out hands (24 December 2026):**

- Spelling rule costs (`src/core/rules.ts`), rarity weight (`0.45`), and word-break weights (`4.2 / 1.6 / 0.9`).
- `data/lexicon/terms.txt` (591 land, court, and petition terms; frozen SHA-256 `fba849f68245f6c84f771bd3223e66f5a9c4e3cff7c17f15c51bef67149c8e8b`, checked by `tests/integrity.test.ts`).
- `data/lexicon/words.tsv` (29,776 words counted from 619 public-domain Hindi Wikisource novel pages, confirmed against CC0/CC-BY Aksharantar subsets).

**Caveat on `data/gold/modern.tsv`:** The modern-word mapping (`modern-draft.txt`, imported into `data/gold/modern.tsv`) was drafted by a language model while seeing the 1881 printed readings of hands `V`–`XIII` (including four of the `test` hands: `VIII`, `IX`, `XI`, `XII`), and no Hindi scholar has verified it yet.

## 3. Empirical measurements (`npm run measure`, `data/results/*.json`)

These figures have no outside published ground truth and are kept separate from the 80 proof checks. All were computed directly by `scripts/measure.mjs` and `scripts/measure-vision.mjs` on the settled 25-hand dataset.

### 3.1 Reading aid (written letters → modern Hindi vs 1881 spelling)

| Hand group                                              |     Words | 1-to-1 conversion | First dictionary word (or as-written) | Right word in short list | No dictionary word | Median / p90 list length |
| ------------------------------------------------------- | --------: | ----------------: | ------------------------------------: | -----------------------: | -----------------: | -----------------------: |
| Design hands (7 `dev` hands)                            |       529 |             59.7% |                                 72.6% |                    81.3% |              14.9% |                    2 / 3 |
| Original 4 unseen hands (`VIII`, `IX`, `XI`, `XII`)     |       644 |             52.0% |                                 66.6% |                    78.1% |              21.9% |                    2 / 3 |
| All 18 held-out `test` hands                            |     1,632 |             61.0% |                                 72.7% |                    82.7% |              20.8% |                    2 / 3 |
| **Against Grierson's own 1881 spelling (all 25 hands)** | **2,205** |         **68.6%** |                             **73.0%** |                        — |                  — |                        — |

Input is the AI-read `written` layer, **not** photo-to-text OCR. Roughly 1 word in 5 on held-out hands finds no dictionary word, and against Grierson's own conservative 1881 spelling (`pakar`, `moje`, `kiá`) the gain over plain 1-to-1 conversion is modest (73.0% vs 68.6%) because the dictionary prefers modern Hindi forms (`पकड़`, `मौज़े`, `किया`).

### 3.2 Test-set baselines (Character Error Rate, lower is better)

Scored against regenerated `normal` after NFC with spaces, punctuation, and nukta removed. Starts from AI-read letters — no photo-to-text OCR model is listed yet.

| Baseline                                               | `dev` macro CER (7 hands) | `test` macro CER (18 hands) | `test` pooled CER |
| ------------------------------------------------------ | ------------------------: | --------------------------: | ----------------: |
| `one-to-one` (AI-read written letters)                 |                    11.79% |                      11.54% |            10.71% |
| `kunji-first` (first dictionary word; cues skip names) |                    12.16% |                      11.83% |            11.46% |
| `empty` (scorer sanity check)                          |                   100.00% |                     100.00% |           100.00% |

Note that `kunji-first` scores slightly _worse_ than `one-to-one` against Grierson's `normal` (11.83% vs 11.54% on `test`) for the same reason noted in §3.1: Grierson's transliteration preserves older historical spellings that the modern Hindi lexicon modernises.

### 3.3 Tracing, word spotting, word breaks, name cues, and numbers

| Measurement                                       |       Sample | Result                                                                         | Notes and decision rule                                                                                              |
| ------------------------------------------------- | -----------: | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Letter tracing (Plates I–II, leave-one-style-out) |          190 | Top-1 67.9% · Top-3 84.2% · Top-5 88.9%                                        | Thinned ink skeletons across unseen styles (grouped equivalent signs). With simulated wobble: 60.0% / 84.2% / 87.9%. |
| Letter tracing on Plate XIII real cut-out letters |          205 | Top-1 50.2% · Top-3 69.8% · Top-5 **81.0%**                                    | Above 75% top-5 threshold (spec §3.2), so tracing stays primary alongside the 1-tap full chart.                      |
| "और कहाँ?" spotting on real word boxes (6 hands)   |    81 trials | Top-1 44.4% · Top-3 **67.9%** · Top-5 72.8% · mAP 0.563                        | Above 50% top-3 threshold (spec §11). On Plate XIII: 6 trials, top-1 83.3%, top-3 100%. Look-alike hint only.        |
| Unspaced word breaks (R10)                        |     25 hands | `dev` F1 **0.778** (P 0.729, R 0.834) · `test` F1 **0.774** (P 0.747, R 0.802) | Suggestion only; never applied silently.                                                                             |
| Name cue words (§4.4)                             | 2,216 tokens | Recall **23.9%** (69/289) · False positive **1.4%** (27/1,927)                 | Proposes a "name?" toggle only.                                                                                      |
| Number round-trip (`write` → `read`)              |       59,198 | 39,999/39,999 land (both systems) · 19,199/19,199 money                        | Tested exhaustively in `tests/core.test.ts` (0–99 bigha, 0–99 rupees).                                               |

## 4. Data provenance, sample check, and `romanToDevanagari` regeneration

- **Data folder status:** All 25 settled `final/*.json` hands, `words/` (including `five-hands.json` and `XIII-letters.json`), `letters/`, `numbers/`, `pages/`, and `gold/modern-draft.txt` were present and imported. The data team's companion `DONE.json` and `audit.json` had not been written at build time; every imported figure in this document was recomputed directly from the imported `data/` files.
- **`normal` regeneration (61 lines changed):** Replacing the earlier Python converter with our TypeScript `romanToDevanagari` (`src/core/script.ts`) fixed 61 of 377 lines (listed in `data/plates/normal-changes.json`), specifically converting vowel-separating hyphens (`muda-i → मुदइ`, `Ma-i → मइ`), `ñ` before consonants/word-end (`báñdh → बांध`, `haiñ → हैं`), and primed `s′ → श`.
- **Visual inspection of crops and scans:** We visually checked Plate XIII (`XIII-1200.webp` and `XIII-04.webp`), rotated Plate VI (`VIa.webp` and `VIa-01.webp` — verifying 90° clockwise upright orientation), Plate VIII (`VIII-sample.webp` — confirming exact line-3 band alignment), and Plate IV (`area-10-bigha-16-kattha-6-dhur.webp`), plus tried reading a degraded crop of Plate VIII from scratch using the Reading Bench (documented below).
- **Inter-reader agreement caution:** Agreement between the two independent AI readers on the 25 hands ranges from 94.3% to 100.0% on `written` (full per-hand table on `/proof` and in `data/results/metrics.json`). Because both readers were from the same family of AI vision-language models, agreement overstates accuracy against a human Kaithi expert.

## 5. Evidence map by component

| Component                                           | Grounded in                                                                                      | Unverified / thin                                           |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Script mapping (`script.ts`)                        | UnicodeData.txt (63 pairs + 5 explicit signs), N3389                                             | —                                                           |
| Numbers & units (`numbers.ts`, `units.ts`)          | Grierson 1881 Plate IV & X, Pandey N3367, _Bihar Peasant Life_ 1885, Bihar Revenue Glossary 2025 | District frequency of Plate IV vs N3367 conventions unknown |
| Published spelling rules (R1–R12, R14, R17)         | Grierson 1881 pp. 2–4, Pandey N3389 §5                                                           | R9 sources disagree (both cited)                            |
| Observed spelling rules (R13, R15, R16, R18, R19)   | Our comparison of Grierson's 25 plates with modern Hindi                                         | Not from a printed Kaithi grammar                           |
| Plate XIII & 25-hand `written` / `modern` / `words` | AI vision-language readers settled against Grierson's 1881 print                                 | **No human Kaithi reader has checked them yet**             |
| Tracing & word spotting (`match.ts`, `spot.ts`)     | Thinned Plate I–II sprites, Plate XIII cut-outs, 6-hand word boxes                               | No live human finger-tracing study yet                      |
