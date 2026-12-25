# Provenance

## Who wrote the code

The code, documentation, and site in this repository were written by AI coding assistants — **Claude (Anthropic)**, **Gemini (Google)** and **OpenAI Codex** — under the direction of the maintainer, **Anup Kumar Jha**, in December 2026.

## How the handwriting data was produced

- The page scans, Roman transliterations, and English translations of the 21 text plates come from George A. Grierson, _A Handbook to the Kayathi Character_ (Calcutta, Thacker Spink, 1881), public domain (Library of Congress copy).
- Printed letter cut-outs (`print` style) come from _Kaithi Varna Mala, Part 1_ (Naval Kishore Press, 1881), marked CC0 1.0.
- Everything added on top of the 1881 book — line and word polygons, letter-by-letter Kaithi transcriptions (`written`), modern Hindi drafts (`modern`), doubt notes, and Plate IV stroke descriptions — was produced by AI vision-language readers in separate sessions with the printed answer in view and settled against Grierson's 1881 printed readings where those exist.
- The 591-word land, court and petition list (`data/lexicon/terms.txt`) was compiled by an AI model under the maintainer's direction, from general knowledge of court Hindustani and the Bihar Revenue Glossary. No Hindi or revenue expert has checked it. It is part of the dictionary behind the published accuracy table.
- The software trials called "AI reviewer" in this repository were run by AI agents. Strokes were typed as coordinates and replayed by script (`data/letters/XX-scripted-strokes.json`), and darkened or tilted "photographs" were made from plate scans by software. No person has yet traced a letter with a finger, or used the site on a paper of their own, as part of testing.
- All Hindi interface text, rule explanations, and translations in this repository were machine-drafted and await review by a native Hindi speaker.

## What was machine-checked

- **80 source and safeguard checks** (`src/proof/checks.ts`, runnable via `npm run proof` and live on `/proof`): 78 match expected values exactly (or within stated rounding tolerance), 2 are explained known differences, 0 fail.
- **Automated tests** (`vitest`): all 80 proof checks, exhaustive round-trip of 39,999 land values and 19,199 money values, `fast-check` property tests, malformed/ugly input tests, data-integrity checks (including SHA-256 verification of the frozen `data/lexicon/terms.txt`), and CLI end-to-end tests.
- **Empirical measurements** (`npm run measure` and `scripts/measure-vision.mjs`): reading-aid accuracy on dev and held-out test hands, test-set CER baselines, leave-one-style-out and Plate XIII letter tracing, real-word-box spotting, word-break F1, name-cue recall and false positives, and inter-reader agreement.
- **Browser and release checks**: offline service-worker test across all pages, automated axe accessibility and overflow checks on 360 px phone and 1280 px desktop in light and dark modes, metadata/preview/404 validation, and secret/privacy scan across git history.

## What has NOT been checked yet

**No human reader of Kaithi, no Hindi linguist, and no revenue/legal domain expert has reviewed the code, the letter-by-letter readings, the modern Hindi drafts, the look-alike table, the 591-word land and court list, or the Hindi interface text yet.** Until human Kaithi readers review and correct the transcriptions (use the correction controls or report a line ID in the repository), all machine-drafted layers must be treated as unverified drafts.

Claude Opus 5.6 made both draft readings and settled the differences. Claude Fable 5.2 read 36 of the 40 blind audit lines and Claude Opus 5.6 read four. See the [source report](../data/results/source-counts.json) and [audit](../data/results/audit.json). The AI transcribed the printed Roman text too. Where line breaks differ, it assembled 68 Roman lines. The 1881 author sometimes regularised spellings. Allegations in petitions are claims by their writers.
