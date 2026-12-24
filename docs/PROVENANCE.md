# Provenance

## Who wrote the code

The code, documentation, and site in this repository were written by AI coding assistants — **Claude (Anthropic)**, **Gemini (Google)** and **OpenAI Codex** — under the direction of the maintainer, **Anup Kumar Jha**, in December 2026.

## How the handwriting data was produced

- The page scans, Roman transliterations, and English translations of the 25 plates come from George A. Grierson, _A Handbook to the Kayathi Character_ (Calcutta, Thacker Spink, 1881), public domain (Library of Congress copy).
- Printed letter cut-outs (`print` style) come from _Kaithi Varna Mala, Part 1_ (Naval Kishore Press, 1881), marked CC0 1.0.
- Everything added on top of the 1881 book — line and word polygons, letter-by-letter Kaithi transcriptions (`written`), modern Hindi drafts (`modern`), doubt notes, and Plate IV stroke descriptions — was produced by AI vision-language readers looking at the scans twice independently and settled against Grierson's 1881 printed readings where those exist.
- All Hindi interface text, rule explanations, and translations in this repository were machine-drafted and await review by a native Hindi speaker.

## What was machine-checked

- **80 published-source proof checks** (`src/proof/checks.ts`, runnable via `npm run proof` and live on `/proof`): 78 match published values exactly (or within stated rounding tolerance), 2 are explained known differences, 0 fail.
- **99 automated tests** (`vitest`): all 80 proof checks, exhaustive round-trip of 39,999 land values and 19,199 money values, `fast-check` property tests, malformed/ugly input tests, data-integrity checks (including SHA-256 verification of the frozen `data/lexicon/terms.txt`), and CLI end-to-end tests.
- **Empirical measurements** (`npm run measure` and `scripts/measure-vision.mjs`): reading-aid accuracy on dev and held-out test hands, test-set CER baselines, leave-one-style-out and Plate XIII letter tracing, real-word-box spotting, word-break F1, name-cue recall and false positives, and inter-reader agreement.
- **Browser and release checks**: offline service-worker test across all pages, WCAG 2.2 AA accessibility and overflow audit on 360 px phone and 1280 px desktop in light and dark modes, metadata/preview/404 validation, and secret/privacy scan across git history.

## What has NOT been checked yet

**No human reader of Kaithi, no Hindi linguist, and no revenue/legal domain expert has reviewed the code, the letter-by-letter readings, the modern Hindi drafts, the look-alike table, or the Hindi interface text yet.** Until human Kaithi readers review and correct the transcriptions (every published plate line has a "Wrong? / ग़लत है?" link for reporting errors), all machine-drafted layers must be treated as unverified drafts.
