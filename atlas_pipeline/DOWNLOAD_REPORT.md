# Spatial Science Atlas — Corpus Download & Registry Verification Report

- **Generated:** 2026-12-11 15:05 UTC
- **Download runtime:** 23.7s (0 OpenAlex API calls, 0 credits used)
- **Output files:** `data/atlas/registry_verified.json`, `data/atlas/works_raw.jsonl.gz`

## 1. Verified Global Research Groups Registry

- **Total research groups verified:** **65**
  - Standalone institutes (verified OpenAlex Institution ID + ROR): **13**
  - University-embedded labs (parent OpenAlex ID + affiliation patterns + verified PIs): **52**
- **Total verified flagship PIs:** **353** (337 verified directly against institution affiliations)
- **Regional breakdown:** Africa: 1, Asia-Pacific: 9, Continental Europe: 24, Latin America: 4, North America: 15, UK & Ireland: 12
- **Curated core journals verified:** **25**

## 2. Downloaded OpenAlex Corpus Summary (2018–2026)

| Metric | Value |
|---|---:|
| Total unique works (`works_raw.jsonl.gz`) | **45,750** |
| Journal articles & reviews | 42,051 (91.9%) |
| Preprints (arXiv, SocArXiv, OSF, SSRN, etc.) | 3,699 (8.1%) |
| Linked preprint ↔ published journal pairs | 57 |
| Canonical deduplicated works (`canonical_dedup_keep=True`) | **45,693** |
| Abstract coverage (`abstract_inverted_index` present) | 28,337 (61.9%) |
| FWCI coverage (`fwci` non-null) | 42,549 (93.0%) |
| DOI coverage | 44,485 (97.2%) |
| Open Access works | 30,718 (67.1%) |

### Stream Breakdown (with overlap before deduplication)

| Stream | Description | Fetched Works |
|---|---|---:|
| `stream_a_core_journals` | 100% complete harvest of all 25 core journals (2018–2026, zero sampling) | 29,590 |
| `stream_b_standalone` | Standalone institutes in registry (2018–2026, articles + preprints) | 5,195 |
| `stream_b_pi_backfill` | Verified flagship PIs across all 65 groups (2018–2026, articles + preprints, relevance-filtered) | 12,328 |
| `stream_b_preprints` | Recent 2024–2026 preprints across 7 core spatial/urban/mobility/demography topics | 1,854 |

### Publication Year Distribution

| Year | Works |
|---:|---:|
| 2018 | 4,116 |
| 2019 | 4,095 |
| 2020 | 4,355 |
| 2021 | 4,842 |
| 2022 | 4,528 |
| 2023 | 4,442 |
| 2024 | 5,775 |
| 2025 | 6,303 |
| 2026 | 7,294 |

### Core Journal Coverage (Stream A — Complete 2018–2026 Harvest)

| Source ID | Journal | Pillar | Expected (2018–26) | Downloaded |
|---|---|---|---:|---:|
| `S147692640` | Journal of Urban Economics | `urban_economics` | 458 | 458 |
| `S107631327` | Regional Science and Urban Economics | `urban_economics` | 614 | 614 |
| `S65528657` | Journal of Regional Science | `urban_economics` | 453 | 453 |
| `S7161550` | Spatial Economic Analysis | `urban_economics` | 331 | 331 |
| `S50366009` | Urban Studies | `urban_studies` | 1,622 | 1,622 |
| `S137445289` | Cities | `urban_studies` | 5,093 | 5,093 |
| `S87933477` | Environment and Planning A Economy and Space | `urban_studies` | 932 | 932 |
| `S4210191690` | Environment and Planning B Urban Analytics and City Science | `spatial_data_science` | 1,144 | 1,144 |
| `S60115552` | Computers Environment and Urban Systems | `spatial_data_science` | 907 | 907 |
| `S111872859` | International Journal of Geographical Information Science | `spatial_data_science` | 1,002 | 1,002 |
| `S159894308` | Geographical Analysis | `spatial_data_science` | 301 | 301 |
| `S4390297069` | Nature Cities | `urban_science` | 461 | 461 |
| `S2504380752` | EPJ Data Science | `spatial_data_science` | 583 | 583 |
| `S80150607` | Journal of Transport Geography | `human_mobility` | 2,178 | 2,178 |
| `S64511102` | Transportation Research Part C Emerging Technologies | `human_mobility` | 3,302 | 3,302 |
| `S159637997` | Transportation Research Part A Policy and Practice | `human_mobility` | 2,764 | 2,764 |
| `S2764874763` | Travel Behaviour and Society | `human_mobility` | 1,208 | 1,208 |
| `S104597489` | Landscape and Urban Planning | `urban_science` | 1,799 | 1,799 |
| `S30543418` | Demography | `demography` | 824 | 824 |
| `S32314625` | Population and Development Review | `demography` | 526 | 526 |
| `S184793761` | Demographic Research | `demography` | 797 | 797 |
| `S79946630` | Population Space and Place | `demography` | 1,089 | 1,089 |
| `S4210206495` | European Journal of Population / Revue européenne de Démographie | `demography` | 298 | 298 |
| `S3035070908` | Genus | `demography` | 261 | 261 |
| `S90857023` | International Migration Review | `demography` | 643 | 643 |

## 3. Works Matched per Registered Research Group

- **Groups with ≥ 25 matched works:** 65 / 65
- **Groups flagged with < 25 matched works:** None! All groups have strong coverage.

| # | Group ID | Name | Region | Type | PIs | Total Works | Preprints | Match Breakdown |
|---:|---|---|---|---|---:|---:|---:|---|
| 1 | `ined-paris` | INED Paris | Continental Europe | `standalone_institute` | 5 | **1,790** | 221 | standalone_inst:1771, affiliation_parent_scoped:1029, affiliation_strong:975, verified_pi:153 |
| 2 | `mpidr` | MPIDR Rostock | Continental Europe | `standalone_institute` | 5 | **1,296** | 117 | standalone_inst:1274, affiliation_parent_scoped:1246, affiliation_strong:1158, verified_pi:158 |
| 3 | `hku-usi` | HKU Urban Systems | Asia-Pacific | `university_lab` | 5 | **866** | 20 | affiliation_parent_scoped:686, verified_pi:531, affiliation_strong:139 |
| 4 | `tu-delft-urban` | TU Delft Urban | Continental Europe | `university_lab` | 7 | **849** | 104 | verified_pi:713, affiliation_parent_scoped:400, affiliation_strong:253 |
| 5 | `nidi-hague` | NIDI The Hague | Continental Europe | `standalone_institute` | 6 | **716** | 120 | standalone_inst:697, affiliation_strong:660, affiliation_parent_scoped:418, verified_pi:205 |
| 6 | `ced-barcelona` | CED Barcelona | Continental Europe | `standalone_institute` | 4 | **714** | 42 | standalone_inst:700, affiliation_strong:507, affiliation_parent_scoped:285, verified_pi:149 |
| 7 | `cnrs-geocites` | Géographie-cités / PSE | Continental Europe | `standalone_institute` | 5 | **712** | 120 | affiliation_strong:678, standalone_inst:653, affiliation_parent_scoped:138, verified_pi:23 |
| 8 | `wuhan-liesmars` | Wuhan LIESMARS | Asia-Pacific | `university_lab` | 6 | **668** | 23 | affiliation_parent_scoped:561, affiliation_strong:423, verified_pi:422 |
| 9 | `eth-ivt` | ETH Zurich IVT/MIE | Continental Europe | `university_lab` | 7 | **612** | 81 | verified_pi:551, affiliation_strong:308, affiliation_parent_scoped:131 |
| 10 | `cuhk-iseis` | CUHK ISEIS | Asia-Pacific | `university_lab` | 6 | **589** | 13 | affiliation_parent_scoped:511, verified_pi:465, affiliation_strong:348 |
| 11 | `tsinghua-urban` | Tsinghua Urban/BCL | Asia-Pacific | `university_lab` | 6 | **537** | 22 | affiliation_parent_scoped:373, verified_pi:269 |
| 12 | `pku-urban` | Peking Univ Urban | Asia-Pacific | `university_lab` | 6 | **528** | 22 | affiliation_strong:402, verified_pi:349, affiliation_parent_scoped:285 |
| 13 | `utrecht-geo` | Utrecht Geography | Continental Europe | `university_lab` | 6 | **514** | 23 | affiliation_parent_scoped:451, affiliation_strong:361, verified_pi:326 |
| 14 | `nus-ual` | NUS Urban Analytics | Asia-Pacific | `university_lab` | 5 | **475** | 28 | affiliation_parent_scoped:363, verified_pi:348, affiliation_strong:4 |
| 15 | `leeds-cdrc` | Leeds CDRC / CSAP | UK & Ireland | `university_lab` | 4 | **420** | 20 | affiliation_parent_scoped:362, verified_pi:175, affiliation_strong:42 |
| 16 | `mcgill-tram` | McGill TRAM | North America | `university_lab` | 5 | **392** | 45 | verified_pi:364, affiliation_parent_scoped:190, affiliation_strong:5 |
| 17 | `vid-iiasa` | VID / IIASA Vienna | Continental Europe | `standalone_institute` | 5 | **383** | 29 | affiliation_strong:336, standalone_inst:317, affiliation_parent_scoped:233, verified_pi:128 |
| 18 | `mit-dusp-cityscience` | MIT DUSP / City Sci | North America | `university_lab` | 5 | **377** | 55 | affiliation_strong:269, verified_pi:264, affiliation_parent_scoped:21 |
| 19 | `utoronto-cities` | U of Toronto Cities | North America | `university_lab` | 5 | **370** | 36 | verified_pi:298, affiliation_parent_scoped:108, affiliation_strong:17 |
| 20 | `dtu-transport` | DTU Copenhagen | Continental Europe | `university_lab` | 6 | **356** | 69 | verified_pi:329, affiliation_parent_scoped:97, affiliation_strong:53 |
| 21 | `utokyo-csis` | UTokyo CSIS | Asia-Pacific | `university_lab` | 6 | **356** | 21 | verified_pi:261, affiliation_strong:173, affiliation_parent_scoped:81 |
| 22 | `epfl-lasur-luts` | EPFL LASUR / LUTS | Continental Europe | `university_lab` | 6 | **310** | 52 | verified_pi:299, affiliation_strong:124, affiliation_parent_scoped:63 |
| 23 | `ucsb-spatial` | UCSB Spatial | North America | `university_lab` | 6 | **308** | 19 | affiliation_parent_scoped:262, verified_pi:226, affiliation_strong:17 |
| 24 | `melbourne-aurin` | Melbourne AURIN/THUD | Asia-Pacific | `university_lab` | 5 | **298** | 19 | verified_pi:292, affiliation_parent_scoped:82, affiliation_strong:20 |
| 25 | `ucl-casa` | UCL CASA | UK & Ireland | `university_lab` | 7 | **284** | 45 | affiliation_strong:242, verified_pi:168, affiliation_parent_scoped:105 |
| 26 | `asu-sparc` | ASU SPARC | North America | `university_lab` | 5 | **276** | 19 | affiliation_parent_scoped:218, verified_pi:187, affiliation_strong:27 |
| 27 | `kth-urban` | KTH Urban / Transport | Continental Europe | `university_lab` | 5 | **270** | 20 | verified_pi:238, affiliation_parent_scoped:77, affiliation_strong:57 |
| 28 | `unsw-cityfutures` | UNSW City Futures | Asia-Pacific | `university_lab` | 6 | **257** | 15 | verified_pi:203, affiliation_parent_scoped:179, affiliation_strong:124 |
| 29 | `csh-vienna` | CSH Vienna | Continental Europe | `standalone_institute` | 7 | **247** | 46 | affiliation_strong:238, standalone_inst:238, verified_pi:148 |
| 30 | `liverpool-gdsl` | Liverpool GDSL | UK & Ireland | `university_lab` | 5 | **217** | 39 | verified_pi:162, affiliation_parent_scoped:150, affiliation_strong:79 |
| 31 | `nyu-cusp` | NYU CUSP | North America | `university_lab` | 6 | **211** | 38 | verified_pi:201, affiliation_strong:97, affiliation_parent_scoped:12 |
| 32 | `puc-chile-cedeus` | PUC Chile CEDEUS | Latin America | `university_lab` | 5 | **207** | 8 | verified_pi:146, affiliation_parent_scoped:122, affiliation_strong:81 |
| 33 | `mit-senseable` | MIT Senseable City | North America | `university_lab` | 6 | **205** | 21 | affiliation_parent_scoped:182, affiliation_strong:182, verified_pi:113 |
| 34 | `southampton-worldpop` | Southampton WorldPop | UK & Ireland | `university_lab` | 5 | **202** | 26 | verified_pi:159, affiliation_strong:143, affiliation_parent_scoped:140 |
| 35 | `polimi-dastu` | PoliMi DAStU | Continental Europe | `university_lab` | 6 | **201** | 12 | verified_pi:142, affiliation_parent_scoped:99, affiliation_strong:43 |
| 36 | `uchicago-csds` | UChicago CSDS | North America | `university_lab` | 6 | **184** | 27 | verified_pi:173, affiliation_strong:87, affiliation_parent_scoped:47 |
| 37 | `jrc-ghsl` | EC JRC (GHSL) | Continental Europe | `standalone_institute` | 6 | **174** | 12 | affiliation_strong:159, standalone_inst:150, affiliation_parent_scoped:70, verified_pi:63 |
| 38 | `santa-fe-institute` | Santa Fe Institute | North America | `standalone_institute` | 5 | **166** | 30 | standalone_inst:158, affiliation_strong:156, verified_pi:61, affiliation_parent_scoped:1 |
| 39 | `bristol-geog` | Bristol Geography | UK & Ireland | `university_lab` | 5 | **165** | 20 | affiliation_parent_scoped:125, verified_pi:118 |
| 40 | `oxford-lcds` | Oxford LCDS | UK & Ireland | `university_lab` | 6 | **164** | 29 | affiliation_parent_scoped:117, verified_pi:116, affiliation_strong:113 |
| 41 | `standrews-cpc` | St Andrews Population | UK & Ireland | `university_lab` | 6 | **162** | 6 | verified_pi:114, affiliation_parent_scoped:110 |
| 42 | `stanford-urban` | Stanford Urban | North America | `university_lab` | 5 | **160** | 30 | verified_pi:159, affiliation_strong:35, affiliation_parent_scoped:3 |
| 43 | `ucb-iurd` | UC Berkeley Urban | North America | `university_lab` | 6 | **157** | 26 | verified_pi:110, affiliation_parent_scoped:59, affiliation_strong:8 |
| 44 | `uva-cus` | UvA Urban Studies | Continental Europe | `university_lab` | 6 | **155** | 17 | verified_pi:140, affiliation_strong:22, affiliation_parent_scoped:21 |
| 45 | `turing-urban` | Alan Turing Urban | UK & Ireland | `standalone_institute` | 4 | **154** | 23 | standalone_inst:142, affiliation_strong:140, verified_pi:31 |
| 46 | `lse-cities-spatial` | LSE Spatial / Cities | UK & Ireland | `university_lab` | 5 | **142** | 24 | verified_pi:83, affiliation_parent_scoped:75, affiliation_strong:43 |
| 47 | `glasgow-ubdc` | Glasgow UBDC | UK & Ireland | `university_lab` | 5 | **142** | 8 | verified_pi:95, affiliation_strong:75, affiliation_parent_scoped:62 |
| 48 | `isi-turin` | ISI Foundation | Continental Europe | `standalone_institute` | 6 | **132** | 31 | standalone_inst:128, affiliation_strong:124, affiliation_parent_scoped:114, verified_pi:70 |
| 49 | `edinburgh-geo` | Edinburgh Spatial | UK & Ireland | `university_lab` | 5 | **129** | 5 | verified_pi:111, affiliation_parent_scoped:94, affiliation_strong:28 |
| 50 | `helsinki-dgl` | Helsinki Digital Geog | Continental Europe | `university_lab` | 5 | **124** | 17 | verified_pi:107, affiliation_parent_scoped:74, affiliation_strong:59 |
| 51 | `upm-transyt` | UPM TRANSyT | Continental Europe | `university_lab` | 4 | **111** | 2 | affiliation_parent_scoped:91, affiliation_strong:86, verified_pi:76 |
| 52 | `sciencespo-cities` | Sciences Po Cities | Continental Europe | `university_lab` | 5 | **108** | 26 | affiliation_parent_scoped:83, verified_pi:54 |
| 53 | `northeastern-netsi` | Northeastern NetSI | North America | `university_lab` | 6 | **104** | 23 | affiliation_strong:91, verified_pi:86 |
| 54 | `columbia-ciesin` | Columbia CIESIN | North America | `university_lab` | 5 | **99** | 6 | verified_pi:68, affiliation_strong:66, affiliation_parent_scoped:64 |
| 55 | `harvard-cga-oi` | Harvard CGA / OI | North America | `university_lab` | 4 | **98** | 3 | verified_pi:63, affiliation_strong:49, affiliation_parent_scoped:5 |
| 56 | `upenn-urban` | UPenn Urban / MUSA | North America | `university_lab` | 4 | **95** | 5 | verified_pi:65, affiliation_parent_scoped:52, affiliation_strong:15 |
| 57 | `uct-acc` | UCT African Cities | Africa | `university_lab` | 6 | **86** | 5 | verified_pi:74, affiliation_strong:51, affiliation_parent_scoped:11 |
| 58 | `oxford-oii` | Oxford OII | UK & Ireland | `university_lab` | 6 | **74** | 19 | verified_pi:67, affiliation_strong:58 |
| 59 | `cnr-isti-kdd` | CNR-ISTI KDD Lab | Continental Europe | `standalone_institute` | 6 | **73** | 17 | standalone_inst:70, affiliation_parent_scoped:61, verified_pi:60, affiliation_strong:6 |
| 60 | `barcelona-urban-hub` | Barcelona Urban (UB) | Continental Europe | `university_lab` | 6 | **71** | 18 | verified_pi:52, affiliation_parent_scoped:50, affiliation_strong:12 |
| 61 | `ifisc-palma` | IFISC Palma | Continental Europe | `standalone_institute` | 5 | **70** | 7 | affiliation_strong:65, standalone_inst:65, verified_pi:56, affiliation_parent_scoped:55 |
| 62 | `usp-cem` | USP CEM São Paulo | Latin America | `university_lab` | 6 | **69** | 10 | verified_pi:67, affiliation_strong:24, affiliation_parent_scoped:8 |
| 63 | `unam-igg` | UNAM Geografía | Latin America | `university_lab` | 5 | **51** | 1 | verified_pi:46, affiliation_parent_scoped:35, affiliation_strong:4 |
| 64 | `urv-complex` | URV Complex Systems | Continental Europe | `university_lab` | 5 | **45** | 4 | verified_pi:44, affiliation_parent_scoped:24 |
| 65 | `colmex-cedua` | Colmex CEDUA | Latin America | `university_lab` | 4 | **29** | 1 | verified_pi:21, affiliation_strong:15, affiliation_parent_scoped:3 |

## 4. Top 30 Unregistered Institutions Discovered Automatically in Core Journals (Stream A)

Institutions publishing the highest volume of papers across our 25 core spatial/urban/mobility/demography journals (2018–2026) that are not yet registered in the 65-group catalog:

| Rank | OpenAlex Inst ID | Institution | Country | Core Journal Works (2018–26) | Recent (2023–26) |
|---:|---|---|---|---:|---:|
| 1 | `I116953780` | Tongji University | CN | **614** | 369 |
| 2 | `I14243506` | Hong Kong Polytechnic University | HK | **598** | 385 |
| 3 | `I19820366` | Chinese Academy of Sciences | CN | **463** | 289 |
| 4 | `I76569877` | Southeast University | CN | **442** | 288 |
| 5 | `I21193070` | Beijing Jiaotong University | CN | **401** | 280 |
| 6 | `I157773358` | Sun Yat-sen University | CN | **332** | 170 |
| 7 | `I76130692` | Zhejiang University | CN | **308** | 198 |
| 8 | `I129604602` | The University of Sydney | AU | **306** | 169 |
| 9 | `I1294671590` | Centre National de la Recherche Scientifique | FR | **295** | 129 |
| 10 | `I4210160793` | Institute of Geographic Sciences and Natural Resources Research | CN | **284** | 170 |
| 11 | `I27837315` | University of Michigan | US | **262** | 106 |
| 12 | `I56590836` | Monash University | AU | **253** | 127 |
| 13 | `I4800084` | Southwest Jiaotong University | CN | **253** | 168 |
| 14 | `I169381384` | University of Groningen | NL | **251** | 129 |
| 15 | `I135310074` | University of Wisconsin–Madison | US | **249** | 136 |
| 16 | `I4210165038` | University of Chinese Academy of Sciences | CN | **239** | 157 |
| 17 | `I66867065` | East China Normal University | CN | **236** | 134 |
| 18 | `I165143802` | The University of Queensland | AU | **231** | 97 |
| 19 | `I86519309` | The University of Texas at Austin | US | **231** | 117 |
| 20 | `I161593684` | Stockholm University | SE | **223** | 105 |
| 21 | `I241749` | University of Cambridge | GB | **222** | 118 |
| 22 | `I200769079` | Hong Kong University of Science and Technology | HK | **211** | 151 |
| 23 | `I157725225` | University of Illinois Urbana-Champaign | US | **210** | 82 |
| 24 | `I141945490` | University of British Columbia | CA | **210** | 110 |
| 25 | `I32597200` | Ghent University | BE | **209** | 96 |
| 26 | `I82880672` | Beihang University | CN | **203** | 132 |
| 27 | `I201448701` | University of Washington | US | **203** | 98 |
| 28 | `I168719708` | City University of Hong Kong | HK | **200** | 118 |
| 29 | `I62916508` | Technical University of Munich | DE | **200** | 131 |
| 30 | `I3124059619` | China University of Geosciences | CN | **198** | 114 |
