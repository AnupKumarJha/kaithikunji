# Data Card: Kaithi Kunji Handwriting Test Set

## Summary

An open, line-aligned Kaithi handwriting test set built from George A. Grierson's *A Handbook to the Kayathi Character* (Calcutta, Thacker Spink, 1881): **377 upright line crops** across **25 scribes' hands** (Plates V to XXX), each paired with Grierson's 1881 printed Roman transliteration, a deterministic normalised Devanagari reading (`normal`), and an AI-drafted letter-by-letter Kaithi transcription (`written`) with explicit doubt annotations.

**The gap this dataset addresses:** open handwritten Kaithi text, line by line, with a published reading. Rechecked on 24 December 2026:

- GitHub `Anu700p/kaithi-revenue-dataset` and `Anu700p/kaithi-currency-dataset` (announced July 2026) were both empty (size 0).
- No matching open line-level Kaithi dataset was found on Hugging Face, Kaggle, Zenodo, DataCite, or Mendeley Data (IEEE DataPort search gave no clear result and is not claimed ruled out).
- A single-character paper exists: Rajak and Prakash, *"Utilizing Data Augmentation to Enhance Handwritten Kaithi Character Recognition"*, Springer LNNS, 21 Feb 2026, doi `10.1007/978-3-032-09825-2_30` (single characters, not lines; no public download found; full text not read).

## Layers and provenance

Each entry in `lines.jsonl` contains:

| Field | Who produced it | Status |
|---|---|---|
| `image` (`lines/<id>.webp`) | Affine-warped upright crop from Library of Congress JP2 scan of Grierson (1881), quality 80 greyscale | Public domain scan |
| `roman` | Transcribed from Grierson's 1881 printed transliteration facing each plate | Public domain text; printed 1881 quirks kept as printed |
| `normal` | Deterministic conversion of `roman` via `romanToDevanagari()` (`src/core/script.ts`) | Primary scoring target (tidied by Grierson, not letter-for-letter) |
| `written` | Drafted independently twice by AI vision-language readers looking at the plate scan and adjudicated against the enlarged image | **`written_status: "machine-drafted twice, unchecked"` — no human Kaithi reader has checked it yet** |
| `doubts` | Recorded wherever ink strokes were ambiguous or conflicted with 1881 print | Machine-drafted, unchecked |

### Agreement caution

Inter-reader character agreement between the two AI passes ranges from 94.3% to 100.0% per hand (`data/results/metrics.json`). Because both passes used the same model family, agreement overstates accuracy relative to a human Kaithi expert.

### Known 1881 normalisation and quirks

- Grierson (p. 4) explicitly notes that his Roman transliteration normalises scribal spelling (e.g., printing short `i` where a scribe wrote long `í`, or `s` where the scribe wrote `ś`). Therefore `normal` is a normalised target, not a literal glyph-for-glyph transcription.
- Known printed errors in Grierson's 1881 text (such as `Navamr` on Plate XIII line 8) are kept verbatim in `roman`.

## Splits

Splits (`splits.json`) are strictly **by scribe, never by line**. Hands sharing the same underlying text stay in the same split:

- **`dev` (7 hands, 126 lines):** `V`, `VIa`, `VIb`, `VIIa`, `VIIb` (one Patna petition in five hands), `X`, `XIII`.
- **`test` (18 hands, 251 lines):** `VIII`, `IX`, `XI`, `XII` (one partition objection across two plates), `XIV`, `XV`, `XVII`, `XVIII`, `XX`, `XXII`, `XXIII`, `XXIVa`, `XXIVb`, `XXVIa`, `XXVIb`, `XXVIII`, `XXIX`, `XXX` (one Tirhuti letter across two plates).

## Scoring and format

Predictions are UTF-8 JSON lines: `{"id":"XIII-05","text":"..."}`. Character Error Rate (CER) is Levenshtein edit distance divided by truth length against `normal` after NFC normalisation with spaces, punctuation, and nukta removed. Missing lines count as 100% wrong. Both macro-average over hands and pooled CER are reported.

## Intended and unsuitable uses

- **Intended:** Benchmarking Kaithi handwriting recognition and transliteration systems, studying scribal variation across Bihar hands (Tirhuti, Bhojpuri, Magahi), and building educational practice tools.
- **Unsuitable:** Legal or revenue decision-making, training models claimed to work on 1900–1920 ruled tabular *khatiyans* (not represented here), or treating `written` as expert-verified epigraphic ground truth.

## Licence and corrections

- Grierson's 1881 scans, Roman text, and English translations: **Public domain**.
- Added annotations (polygons, `written`, `normal`, `doubts`, splits, documentation): **CC BY 4.0** (Anup Kumar Jha, December 2026).
- Found an error on any line? Use the *"Wrong? / ग़लत है?"* button on the site or open an issue at `https://github.com/AnupKumarJha/kaithikunji/issues/new`.
