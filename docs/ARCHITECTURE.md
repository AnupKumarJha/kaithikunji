# Architecture

Kaithi Kunji is structured as a pure TypeScript core library (`src/core/`) with three thin layers over it: the CLI (`src/cli/`), the proof harness (`src/proof/`), and the offline multi-page Preact web application (`src/web/`).

```
src/core/          Pure TypeScript (zero DOM, zero network, zero clock, zero Math.random)
  script.ts        Unicode Kaithi <-> Devanagari (from UCD) + Grierson 1881 Roman -> Devanagari
  rules.ts         19 spelling rules (R1-R19), DP cost explainer, per-letter exchange table
  lexicon.ts       Multi-key spelling index over 29,776 Wikisource words + 591 frozen terms
  readings.ts      readWord (word & name modes), nameCue, DP word-break suggester (R10)
  numbers.ts       Land, money, weight mark decoders & encoders (Plate IV + N3367 + Plate X)
  units.ts         Laggi-gated landArea, toDhur, toPie, 1885 standard maund kg, Gregorian weekday
  ink.ts           Integral-image flatten, Sauvola findInk, tilt, autocorrelation findLines, Zhang-Suen thin, page edges (findPage), band filter, whose ink is whose (ownInk)
  match.ts         72-point orientation shape descriptor + 2-stage chamfer/angle letter matcher
  spot.ts          8-bin HOG cell grid + multi-scale normalised cross-correlation ("Where else?")
  score.ts         JSONL prediction parser + NFC/spaceless/nukta-free CER scorer
  transcript.ts    Doubt counter, warning-enforcing text exporter, versioned JSON validator
  practice.ts      Letter-level DP alignment marking right / spelling-difference / wrong
  correction.ts    Pre-filled GitHub issue URL builder for published plate errors only

src/proof/         Source and safeguard check list (80 checks) shared by Vitest, CLI, and /proof
src/cli/main.ts    Bundled Node CLI (bin/cli.js) with --json on every subcommand
src/web/           Multi-page Preact + Vite app (/, /bench, /hands, /numbers, /practice, /testset, /proof, 404)
scripts/           Build, proof runner, data import (run by hand once), empirical measurement, service worker
data/              Committed derived datasets, lexicon, plates, test set (377 lines), results
```

## Key engineering choices

1. **Zero-upload privacy boundary.** All image processing (`flatten`, `findInk`, `findTilt`, `findLines`, `thin`, `matchLetter`, `describePage`, `findAgain`) runs strictly in the user's browser over typed arrays (`Uint8Array`, `Float32Array`). The bench uses local IndexedDB. The downloadable JSON contains a JPEG and the transcript. A legacy text-only file can be read as text but cannot supply a matching photograph. The importer rejects remote URLs and inconsistent image dimensions. `vercel.json` enforces a strict Content Security Policy (`default-src 'self'`, `connect-src 'self'`).
2. **Offline-first caching within budget.** `scripts/service-worker.mjs` runs after `vite build`, hashes every file in `dist/`, injects `offline.js` into all HTML pages, and caches the full site after service-worker installation so every page opens offline after any single first visit. Full-resolution test-set line crops (`data/testset/lines/*.webp`) remain in the repository and are not copied into `dist/`.
3. **Alpha-mask ink rendering.** Plate XIII, the five Magahi hands, letter sprite sheets, Plate IV number cut-outs, and practice strips are stored as transparent alpha-mask WebPs so CSS `mask` renders authentic black ink on white paper in light mode and crisp light ink on dark paper in dark mode without fake sepia or inversion artifacts.
4. **Shared proof list.** `src/proof/checks.ts` is executed identically in `vitest`, `npm run proof`, and `/proof` in the browser, writing `document.documentElement.dataset.proof` when finished.
5. **Reproducible frozen lexicon & splits.** `data/lexicon/terms.txt` is SHA-256 verified by `tests/integrity.test.ts`; test-set splits in `data/testset/splits.json` separate by scribe and keep multi-plate texts together.

6. **One coordinate system.** The bench decodes a local photo at up to 2,400 pixels along its longest side. It estimates tilt, then applies the chosen turn, tilt, crop and contrast before line detection. The corrected raster drives the bands, tracing, spotting and print. Reprocessing a JPEG may lose detail. Keep the original separately.

For an optional Chrome regression, serve the build on loopback and pass its URL and the installed Playwright Core entry to `node scripts/check-bench.mjs <local-url> <path-to-playwright-core/index.mjs>`. The script turns the sample plate sideways, checks the corrected photo geometry, watches for HTTP requests during upload and reopens the saved work offline.
