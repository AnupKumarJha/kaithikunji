# Roadmap

Items deliberately left out of v0.1.0 to keep the first release small, honest, and finished, plus follow-on work once human Kaithi readers review the dataset.

## Human review (highest priority)

- Review of all 377 AI-drafted letter-by-letter plate readings (`data/testset/lines.jsonl`), word boxes, modern Hindi drafts (`data/gold/modern.tsv`), and look-alike tables by experienced Kaithi readers.
- Native Hindi review of all UI copy, rule explanations, and print wording.
- Field usability trials on mid-range Android phones with families holding real 1900–1920 cadastral _khatiyans_.

## Deliberately out of v0.1.0 (spec section 2)

- **Trained handwriting recogniser (OCR model):** Not trained for this release; the test set and scorer are published first so any future or external recogniser can be evaluated transparently.
- **Historical calendars:** Fasli, Samvat, and lunar _tithi_ date conversion (currently refused rather than guessed).
- **Fractional estate shares:** _Ana_, _dam_, _kauri_, _bauri_, _phauri_, _rauri_ share arithmetic (Grierson, _Bihar Peasant Life_ §1496).
- **Four-corner perspective correction:** Current bench supports 90° rotation, ±15° tilt, contrast, and rectangular cropping only.
- **Ruled tabular _khatiyan_ support:** Column and cell detection for survey tables, once consented public-domain or anonymised _khatiyan_ scans are available.
- **Land-record glossary & village-name lists:** Excluded until definitions can be verified and historical caste/community terms handled carefully.
- **Sister scripts:** Mahajani, Tirhuta (Mithilakshar), and Modi.
- **Printed Kaithi test set:** A second benchmark from public-domain 19th-century printed Kaithi books (_Kaithi Varna Mala_, 1881; _Psalms and Proverbs_, 1845).
- **Letter boxes on more hands:** Only Plate XIII has boxed letters in running handwriting. Boxes on the test hands would give a measured tracing figure for each.
- **Real finger-tracing dataset:** Collecting real touch-screen tracings to measure and tune letter matching beyond thinned-ink simulations.
