# Changelog

All notable changes to Kaithi Kunji are recorded here.

## [0.1.0] — 2026-12-25

### Corrected after review, 25 December 2026

- The scorer counted Devanagari digits as errors against ASCII ones, so every published error rate was too high. Test-set macro CER for `one-to-one` is 10.65%, not 11.54%.
- `||`, `10||` and `|||1` got one confident reading. Every split into kattha and dhur is now listed, marked as our inference, and the acreage is withheld.
- The Patna laggi of 8 ft 3 in was cited to a page that does not give it. It is now labelled as worked back from the state's 1,361 sq ft.
- `convert` and other long output was cut off in a pipe. `score` warns about ids that match no line and returns the same exit code with and without `--json`.
- Two software trials run by AI agents were worded as if a person had done them, and the 591-word court list was credited to the maintainer. The text now says who did what. The Plate XX strokes are published, `npm run measure` repeats the count, and the note that one letter missed the first nine is corrected to two.
- Listed words such as नाम and थाने were reported as missing from the word list. Rare look-alikes of common words are marked as possible misprints.
- A paper with unread lines no longer reports "0 doubts" on screen, in print or in the files.
- The bench finds the page in a photograph, has a crop frame with corners to drag, and keeps the ink and the word in view on a phone.

### Added

- **Pure TypeScript core (`src/core/`):** Unicode Kaithi ↔ Devanagari mapping (63 name-matched characters + 5 explicit signs), Grierson 1881 Roman → Devanagari converter, 19 spelling rules (R1–R19) with DP cost explainer, multi-key lexicon over 29,776 Wikisource Hindi words + 591 frozen revenue/court terms, unranked name mode with cue detection, DP word-break suggester, Plate IV + N3367 + Plate X land/money/weight decoder & encoder, laggi-gated area converter, 1800–1960 Gregorian weekday checker, image flattening/Sauvola ink/tilt/line detection/Zhang-Suen thinning, 72-point traced-letter matcher, HOG query-by-example word spotter ("और कहाँ?"), CER benchmark scorer, warning-enforcing transcript exporter, practice marker, and GitHub correction-issue helper.
- **Source and safeguard checks (`src/proof/`):** 80 checks (78 match, 2 explained known differences, 0 fail) shared identically by Vitest, `npm run proof`, and `/proof`.
- **Command-line interface (`bin/cli.js`):** `read`, `number`, `area`, `weekday`, `score`, and `convert` with `--json` support.
- **Hindi-first offline Bahi web application:** Opening 1880 Patna petition sheet with interactive reading glass (`/`), Five Hands comparison (`/hands`), Numbers & Land decoder (`/numbers`), private on-device Reading Bench with tracing, chart, IndexedDB save, and doubt-preserving A4 print (`/bench`), real-plate Practice (`/practice`), Open Test Set & browser JSONL scorer (`/testset`), live Proof ledger (`/proof`), and 404 page.
- **Open Kaithi handwriting test set (`data/testset/`):** 377 lines across 25 hand labels (at most 23 scribes) from Grierson (1881), split strictly by scribe (7 dev, 18 test), with both conversion targets, 230 doubts, audit records, baseline CER scores and a data card.
