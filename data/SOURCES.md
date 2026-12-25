# Data Sources

Every third-party source used to build the derived files in `data/`, with origin URL, licence, date fetched, checksum, and changes made.

| File / Dataset | Origin URL | Licence | Date fetched | SHA-256 | What was changed |
|---|---|---|---|---|---|
| Grierson, *A Handbook to the Kayathi Character* (Calcutta, 1881), PDF (6.2 MB) | https://archive.org/details/handbooktokayath00grie | Public domain (author died 1941; Library of Congress copy: "unaware of any copyright restrictions") | 2026-12-24 | `495e56cb65fa2edbc1314cc04a4b756b276347ff04371b0fb999ce42e46e13cb` | Reference PDF for plate layout, rules, and transliterations. Not committed in the repository. |
| Grierson, *A Handbook to the Kayathi Character* (1881), JP2 scans (44 MB) | https://archive.org/download/handbooktokayath00grie/handbooktokayath00grie_jp2.zip | Public domain (as above) | 2026-12-24 | `dbe7cced93fbee6f56a27bc43d3cd34d25f922b79795b58e14ef2123ed5c690d` | Flattened, cropped into line images (`testset/lines/*.webp`), Plate XIII & five-hand ink masks, Plate I/II letter sprites, and Plate IV number cut-outs. Originals not committed. |
| *Kaithi Varna Mala*, Part 1 (Naval Kishore Press, 1881), PDF (9.3 MB) | https://archive.org/details/Bczy_kaithi-varna-mala-part-1-1881-naval-kishore-press | CC0 1.0 | 2026-12-24 | `0fcc9f63e2b2260fadc943bb129e6bb86c3ef74f6bdd22846c330809882b90e2` | Extracted printed letter cut-outs into `letters/sheet-print.webp` and `letters/templates.json`. Original PDF not committed. |
| Unicode Character Database, `UnicodeData.txt` | https://www.unicode.org/Public/UCD/latest/ucd/UnicodeData.txt | Unicode License v3 | 2026-12-24 | `0736451de439ae7baf1425136617da495e09ee5afbe6e394374db7009ea08950` | Filtered to Kaithi, Devanagari and North Indic Number Forms in `data/unicode/excerpt.txt` (`66ae8031277f679c11a8338e5811b10e3f3777c6ecd878a84aa71843a5472675`) and compiled into `src/core/kaithi-table.ts`. |
| Hindi Wikisource public-domain novels (Premchand, d. 1936; Devaki Nandan Khatri, d. 1913; 619 pages, 10.6M chars) | https://hi.wikisource.org/ | Public domain | 2026-12-24 | Derived word counts `words.tsv`: `9547d7bb43804bb767147d7105a89cbb8e79e5504e63d5e70963b0d0b893189f` | Tokenised and counted; kept 29,776 words occurring on 3+ pages or confirmed in CC0/CC-BY Aksharantar parts. No novel text is stored. |
| AI4Bharat Aksharantar (Hindi subset, 33 MB zip) | https://huggingface.co/datasets/ai4bharat/Aksharantar | Mined parts CC0; AK-Freq CC BY 4.0 (Dakshina, Existing, Wikidata, and name subsets excluded) | 2026-12-24 | `208c2d1b128234e6dc777b50779b4f5e6214ab43244039349b530bf9868bdaf` | Used only to confirm existence of rare Wikisource words; no rows copied. |
| Land, court and petition vocabulary (`data/lexicon/terms.txt`, 591 terms) | Original to this project: compiled by an AI model under the maintainer's direction, not checked by a Hindi or revenue expert (frozen 2026-12-24 before scoring the test split) | CC BY 4.0 | 2026-12-24 | `fba849f68245f6c84f771bd3223e66f5a9c4e3cff7c17f15c51bef67149c8e8b` | Added to the lexicon at count 20. |
| Grierson, *Bihar Peasant Life* (1885) | https://archive.org/details/cu31924072688025 | Public domain | 2026-12-24 | Cited only | Unit conversion facts (§§1490–1498). Not stored. |
| Bihar Revenue Glossary (approved 13 Oct 2025) | https://biharbhumi.bihar.gov.in/BiharBhumi/CitizenInfoDoc/Revenue%20Glossary%20Terms%20Final%20Approved%20131025.pdf | Licence not stated | 2026-12-24 | `f2dc7acde5565e77cdc73b794ef9e5b01c56f142a547601acc24da9916384f55` | Cited for 4 unit values (kattha in Patna ~1,361 sq ft, dhurki, decimal, acre). Document not stored. |
| Pandey, Unicode proposals N3389 & N3367 (2007) | https://www.unicode.org/wg2/docs/n3389.pdf , https://www.unicode.org/wg2/docs/n3367.pdf | Licence not stated | 2026-12-24 | N3389: `8c2949eb6c9a950fead21e75e023d896072e065b64bb078500b55da1e2cd674f` | Cited for spelling rules and North Indic number forms. No figures or files copied. |
| Plate transcriptions, polygons, doubts, gold list | Original (AI readers settled against Grierson 1881, Dec 2026; unchecked by a human Kaithi reader) | CC BY 4.0 (Grierson's 1881 text is public domain) | 2026-12-24 | — | Imported into `data/plates/`, `data/testset/`, `data/gold/modern.tsv`. |

## Explicitly excluded

- `cs-khatiyan-cc-12-58-65-129-150-33-4-99` on archive.org: excluded because it names real landholders on identifiable plots.
- `KhatianDoc` (CC BY-NC 4.0): cited in research only, never shipped.
- `Aksharamukha` (AGPL 3.0): never copied or translated.

## Unicode License v3 notice (`data/unicode/excerpt.txt`)

```text
UNICODE LICENSE V3

COPYRIGHT AND PERMISSION NOTICE

Copyright © 1991-2026 Unicode, Inc.

NOTICE TO USER: Carefully read the following legal agreement. BY
DOWNLOADING, INSTALLING, COPYING OR OTHERWISE USING DATA FILES, AND/OR
SOFTWARE, YOU UNEQUIVOCALLY ACCEPT, AND AGREE TO BE BOUND BY, ALL OF THE
TERMS AND CONDITIONS OF THIS AGREEMENT. IF YOU DO NOT AGREE, DO NOT
DOWNLOAD, INSTALL, COPY, DISTRIBUTE OR USE THE DATA FILES OR SOFTWARE.

Permission is hereby granted, free of charge, to any person obtaining a
copy of data files and any associated documentation (the "Data Files") or
software and any associated documentation (the "Software") to deal in the
Data Files or Software without restriction, including without limitation
the rights to use, copy, modify, merge, publish, distribute, and/or sell
copies of the Data Files or Software, and to permit persons to whom the
Data Files or Software are furnished to do so, provided that either (a)
this copyright and permission notice appear with all copies of the Data
Files or Software, or (b) this copyright and permission notice appear in
associated Documentation.

THE DATA FILES AND SOFTWARE ARE PROVIDED "AS IS", WITHOUT WARRANTY OF ANY
KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT OF
THIRD PARTY RIGHTS.
```
