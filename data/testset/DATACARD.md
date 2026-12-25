# Data card for the Kaithi Kunji handwriting test set

This set pairs 377 upright handwriting crops from [Grierson’s 1881 handbook](https://archive.org/details/handbooktokayath00grie) with readings derived from the facing print. The 25 hand labels cover 21 plates and at most 23 scribes. The published text regularises spellings. An AI model copied it, placed the boxes and drafted the handwritten layer twice with the print in view. No human Kaithi reader has checked these annotations.

## Reading the JSONL

Each `id` links to `image` in `lines/`, a greyscale WebP crop. `page`, `polygon`, `rotate`, `block`, `plate` and `n` describe the source location. `hand` identifies a piece of writing. `scribe` groups known continuations. `split` is fixed for the whole hand.

- `roman` follows the historical printed reading. `roman_source` distinguishes 309 printed lines from 68 assembled from print at different line breaks.
- `settled_normal` preserves the prepared Python conversion. `normal` is the scoring target from `romanToDevanagari`. The two differ on [61 lines](../plates/normal-changes.json). Of 76 lines flagged in the original conversion, 52 still have possible nasal or parenthesis problems. See [validation](../../docs/VALIDATION.md).
- `written` is an unverified AI reading in Devanagari, with the same sign used for both i lengths and for both u lengths. Spacing is editorial. Dots, tails crossing lines and short forms can be ambiguous. `written_status`, `notes`, `agreement` and `doubts` travel with the text. The 2,948 words include 230 doubts across 157 lines. The source counts 10,528 letters, marks and digits.

The two readings by Claude Opus 5.6 agreed on 98.96% of written characters and 99.19% of Roman characters. A separate [AI audit](../results/audit.json) disagreed on 16 of 1,079 written characters and two of 1,261 Roman characters across 40 lines. Four written characters remained unresolved. Shared errors are invisible to this comparison.

## Splits

Splits (`splits.json`) are strictly **by scribe, never by line**. Hands sharing the same underlying text stay in the same split:

- **`dev` (7 hands, 126 lines):** `V`, `VIa`, `VIb`, `VIIa`, `VIIb` (one Patna petition in five hands), `X`, `XIII`.
- **`test` (18 hands, 251 lines):** `VIII`, `IX`, `XI`, `XII` (one partition objection across two plates), `XIV`, `XV`, `XVII`, `XVIII`, `XX`, `XXII`, `XXIII`, `XXIVa`, `XXIVb`, `XXVIa`, `XXVIb`, `XXVIII`, `XXIX`, `XXX` (one Tirhuti letter across two plates).

## Scoring and format

Predictions are UTF-8 JSON lines: `{"id":"XIII-05","text":"..."}`. Character Error Rate (CER) is Levenshtein edit distance divided by truth length against `normal` after NFC normalisation with spaces, punctuation, symbols, selected invisible characters and nukta removed. Devanagari digits (०–९) count as the same characters as ASCII digits: `normal` uses ASCII, `written` uses Devanagari, and either is right. Missing lines count as 100% wrong. Both the plain average over hand labels and pooled CER are reported. The online book may have been seen in model training.

## Intended and unsuitable uses

Treat historical allegations as claims by the writers. Keep details from personal records out of public corrections.

- **Intended:** Benchmarking Kaithi handwriting recognition and transliteration systems, studying scribal variation across Bihar hands (Tirhuti, Bhojpuri, Magahi), and building educational practice tools.
- **Unsuitable:** Legal or revenue decision-making, training models claimed to work on 1900–1920 ruled tabular *khatiyans* (not represented here), or treating `written` as expert-verified epigraphic ground truth.

## Licence and corrections

- Grierson's 1881 scans, Roman text, and English translations: **Public domain**.
- Added annotations (polygons, `written`, `normal`, `doubts`, splits, documentation), made by AI models under the maintainer's direction: **CC BY 4.0** (attribute Anup Kumar Jha, December 2026).
- Found an error on any line? Use the *"Wrong? / ग़लत है?"* button on the site or open an issue at `https://github.com/AnupKumarJha/kaithikunji/issues/new`.
