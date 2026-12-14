# Spatial Science Atlas — Corpus Download & Registry Verification Report

- **Generated:** 2026-12-14 16:53 UTC
- **Download runtime:** 697.2s (393 OpenAlex API calls, 393 credits used)
- **Output files:** `data/atlas/registry_verified.json`, `data/atlas/works_raw.jsonl.gz`

## 1. Verified Global Research Groups Registry

- **Total research groups verified:** **266**
  - Standalone institutes (verified OpenAlex Institution ID + ROR): **42**
  - University-embedded labs (parent OpenAlex ID + affiliation patterns + verified PIs): **224**
- **Total verified flagship PIs:** **1507** (1506 verified directly against institution affiliations)
- **Regional breakdown:** Africa: 9, Asia-Pacific: 60, Continental Europe: 90, Latin America: 13, Middle East & North Africa: 8, North America: 58, UK & Ireland: 28
- **Curated core journals verified:** **25**

## 2. Downloaded OpenAlex Corpus Summary (2018–2026)

| Metric | Value |
|---|---:|
| Total unique works (`works_raw.jsonl.gz`) | **75,351** |
| Journal articles & reviews | 69,215 (91.9%) |
| Preprints & repository deposits | 6,136 (8.1%) |
| Linked preprint ↔ published journal pairs | 126 |
| Deduplicated exact-DOI duplicates | 0 |
| Canonical deduplicated works (`canonical_dedup_keep=True`) | **75,225** |
| Abstract coverage (`abstract_inverted_index` present) | 49,652 (65.9%) |
| FWCI coverage (`fwci` non-null) | 70,369 (93.4%) |
| DOI coverage | 72,685 (96.5%) |
| Open Access works | 51,061 (67.8%) |

### Stream Breakdown (with overlap before deduplication)

| Stream | Description | Fetched Works |
|---|---|---:|
| `stream_a_core_journals` | 100% complete harvest of all 25 core journals (2018–2026, zero sampling) | 29,590 |
| `stream_b_standalone` | Standalone institutes in registry (2018–2026, articles + preprints) | 18,821 |
| `stream_b_pi_backfill` | Verified flagship PIs across all 266 groups (2018–2026, articles + preprints, relevance-filtered) | 47,173 |
| `stream_b_preprints` | Recent 2024–2026 preprints across 7 core spatial/urban/mobility/demography topics | 1,854 |

### Publication Year Distribution

| Year | Works |
|---:|---:|
| 2018 | 6,937 |
| 2019 | 7,113 |
| 2020 | 7,684 |
| 2021 | 8,488 |
| 2022 | 7,844 |
| 2023 | 7,686 |
| 2024 | 9,121 |
| 2025 | 9,685 |
| 2026 | 10,793 |

### Core Journal Coverage (Stream A — Complete 2018–2026 Harvest)

| Source ID | Journal | Pillar | Expected (2018–26) | Downloaded |
|---|---|---|---:|---:|
| `S147692640` | Journal of Urban Economics | `urban_economics` | 458 | 458 |
| `S107631327` | Regional Science and Urban Economics | `urban_economics` | 614 | 614 |
| `S65528657` | Journal of Regional Science | `urban_economics` | 453 | 454 |
| `S7161550` | Spatial Economic Analysis | `urban_economics` | 331 | 331 |
| `S50366009` | Urban Studies | `urban_studies` | 1,622 | 1,622 |
| `S137445289` | Cities | `urban_studies` | 5,093 | 5,093 |
| `S87933477` | Environment and Planning A Economy and Space | `urban_studies` | 932 | 932 |
| `S4210191690` | Environment and Planning B Urban Analytics and City Science | `spatial_data_science` | 1,144 | 1,146 |
| `S60115552` | Computers Environment and Urban Systems | `spatial_data_science` | 907 | 908 |
| `S111872859` | International Journal of Geographical Information Science | `spatial_data_science` | 1,002 | 1,002 |
| `S159894308` | Geographical Analysis | `spatial_data_science` | 301 | 301 |
| `S4390297069` | Nature Cities | `urban_science` | 461 | 461 |
| `S2504380752` | EPJ Data Science | `spatial_data_science` | 583 | 583 |
| `S80150607` | Journal of Transport Geography | `human_mobility` | 2,178 | 2,178 |
| `S64511102` | Transportation Research Part C Emerging Technologies | `human_mobility` | 3,302 | 3,304 |
| `S159637997` | Transportation Research Part A Policy and Practice | `human_mobility` | 2,764 | 2,764 |
| `S2764874763` | Travel Behaviour and Society | `human_mobility` | 1,208 | 1,208 |
| `S104597489` | Landscape and Urban Planning | `urban_science` | 1,799 | 1,799 |
| `S30543418` | Demography | `demography` | 824 | 824 |
| `S32314625` | Population and Development Review | `demography` | 526 | 526 |
| `S184793761` | Demographic Research | `demography` | 797 | 797 |
| `S79946630` | Population Space and Place | `demography` | 1,089 | 1,089 |
| `S4210206495` | European Journal of Population / Revue européenne de Démographie | `demography` | 298 | 299 |
| `S3035070908` | Genus | `demography` | 261 | 261 |
| `S90857023` | International Migration Review | `demography` | 643 | 644 |

## 3. Works Matched per Registered Research Group

- **Groups with ≥ 25 matched works:** 265 / 266
- **Groups flagged with < 25 matched works:** `urv-complex` (22)

| # | Group ID | Name | Region | Type | PIs | Total Works | Preprints | Match Breakdown |
|---:|---|---|---|---|---:|---:|---:|---|
| 1 | `iips-mumbai` | IIPS Mumbai | Asia-Pacific | `standalone_institute` | 6 | **2,017** | 173 | standalone_inst:2011, affiliation_strong:1904, verified_pi:321 |
| 2 | `ined-paris` | INED Paris | Continental Europe | `standalone_institute` | 6 | **1,818** | 226 | standalone_inst:1797, affiliation_parent_scoped:1054, affiliation_strong:976, verified_pi:172 |
| 3 | `mpidr` | MPIDR Rostock | Continental Europe | `standalone_institute` | 6 | **1,296** | 116 | standalone_inst:1276, affiliation_parent_scoped:1248, affiliation_strong:1160, verified_pi:274 |
| 4 | `hkpolyu-lsgi-cee` | HKPolyU LSGI/CEE | Asia-Pacific | `university_lab` | 7 | **958** | 24 | affiliation_parent_scoped:713, verified_pi:606 |
| 5 | `bjtu-transp` | BJTU Transport | Asia-Pacific | `university_lab` | 6 | **928** | 29 | affiliation_parent_scoped:727, verified_pi:651 |
| 6 | `cirrelt-montreal` | CIRRELT Montreal | North America | `standalone_institute` | 6 | **926** | 55 | standalone_inst:917, affiliation_strong:877, verified_pi:218 |
| 7 | `tu-delft-urban` | TU Delft Urban | Continental Europe | `university_lab` | 7 | **925** | 92 | verified_pi:661, affiliation_parent_scoped:619, affiliation_strong:54 |
| 8 | `sec-fcl` | Singapore-ETH FCL | Asia-Pacific | `standalone_institute` | 6 | **912** | 70 | standalone_inst:902, affiliation_strong:839, verified_pi:99 |
| 9 | `seu-transp` | Southeast Univ Transp | Asia-Pacific | `university_lab` | 6 | **894** | 14 | affiliation_parent_scoped:811, verified_pi:450, affiliation_strong:6 |
| 10 | `cas-igsnrr` | CAS IGSNRR/LREIS | Asia-Pacific | `standalone_institute` | 7 | **887** | 8 | standalone_inst:882, affiliation_strong:793, verified_pi:298 |
| 11 | `hku-usi` | HKU Urban Systems | Asia-Pacific | `university_lab` | 6 | **868** | 20 | affiliation_parent_scoped:719, verified_pi:512, affiliation_strong:138 |
| 12 | `tongji-caup-tr` | Tongji Urban/Transp | Asia-Pacific | `university_lab` | 7 | **859** | 21 | affiliation_parent_scoped:680, verified_pi:392 |
| 13 | `vti-sweden` | VTI Sweden | Continental Europe | `standalone_institute` | 6 | **858** | 58 | standalone_inst:833, affiliation_strong:728, verified_pi:130 |
| 14 | `pku-urban` | Peking Univ Urban | Asia-Pacific | `university_lab` | 6 | **754** | 26 | affiliation_parent_scoped:521, verified_pi:428, affiliation_strong:154 |
| 15 | `ced-barcelona` | CED Barcelona | Continental Europe | `standalone_institute` | 5 | **717** | 43 | standalone_inst:701, affiliation_strong:508, affiliation_parent_scoped:285, verified_pi:190 |
| 16 | `nidi-hague` | NIDI The Hague | Continental Europe | `standalone_institute` | 5 | **709** | 113 | standalone_inst:697, affiliation_strong:660, affiliation_parent_scoped:418, verified_pi:197 |
| 17 | `eth-ivt` | ETH Zurich IVT/IKG | Continental Europe | `university_lab` | 8 | **674** | 78 | verified_pi:590, affiliation_strong:353, affiliation_parent_scoped:167 |
| 18 | `cnrs-geocites` | Géographie-cités | Continental Europe | `standalone_institute` | 7 | **665** | 116 | standalone_inst:653, affiliation_strong:630, affiliation_parent_scoped:138, verified_pi:99 |
| 19 | `wuhan-liesmars` | Wuhan LIESMARS | Asia-Pacific | `university_lab` | 6 | **658** | 16 | affiliation_parent_scoped:572, affiliation_strong:378, verified_pi:317 |
| 20 | `igipz-pan` | IGiPZ PAN Warsaw | Continental Europe | `standalone_institute` | 6 | **648** | 26 | standalone_inst:590, affiliation_strong:568, verified_pi:148 |
| 21 | `swjtu-transp` | SWJTU Transport | Asia-Pacific | `university_lab` | 5 | **585** | 17 | affiliation_parent_scoped:510, verified_pi:425, affiliation_strong:209 |
| 22 | `toi-oslo` | TØI Oslo | Continental Europe | `standalone_institute` | 6 | **583** | 30 | standalone_inst:548, affiliation_strong:528, verified_pi:118 |
| 23 | `cuhk-iseis` | CUHK ISEIS | Asia-Pacific | `university_lab` | 5 | **577** | 9 | affiliation_parent_scoped:502, verified_pi:411, affiliation_strong:338 |
| 24 | `isci-chile` | ISCI Santiago | Latin America | `standalone_institute` | 6 | **573** | 21 | standalone_inst:568, affiliation_strong:456, verified_pi:166 |
| 25 | `utrecht-geo` | Utrecht Geography | Continental Europe | `university_lab` | 5 | **536** | 12 | affiliation_parent_scoped:494, affiliation_strong:399, verified_pi:291 |
| 26 | `ioer-dresden` | IOER Dresden | Continental Europe | `standalone_institute` | 6 | **530** | 30 | standalone_inst:523, affiliation_strong:490, verified_pi:134 |
| 27 | `hkust-cee-pp` | HKUST Transport/Urban | Asia-Pacific | `university_lab` | 6 | **529** | 40 | verified_pi:439, affiliation_parent_scoped:433 |
| 28 | `sysu-geo` | Sun Yat-sen Geography | Asia-Pacific | `university_lab` | 5 | **512** | 4 | affiliation_parent_scoped:491, verified_pi:211 |
| 29 | `tsinghua-urban` | Tsinghua Urban/BCL | Asia-Pacific | `university_lab` | 5 | **507** | 23 | affiliation_parent_scoped:336, verified_pi:296 |
| 30 | `krihs-korea` | KRIHS Korea | Asia-Pacific | `standalone_institute` | 4 | **504** | 12 | standalone_inst:494, affiliation_strong:237, verified_pi:23 |
| 31 | `zju-ccea-its` | Zhejiang Urban/ITS | Asia-Pacific | `university_lab` | 6 | **502** | 19 | affiliation_parent_scoped:424, verified_pi:368, affiliation_strong:39 |
| 32 | `vid-vienna` | VID Vienna | Continental Europe | `standalone_institute` | 7 | **496** | 27 | standalone_inst:482, affiliation_strong:394, affiliation_parent_scoped:233, verified_pi:171 |
| 33 | `leeds-its` | Leeds ITS | UK & Ireland | `university_lab` | 7 | **484** | 32 | affiliation_parent_scoped:410, verified_pi:353, affiliation_strong:317 |
| 34 | `usyd-itls` | USyd ITLS | Asia-Pacific | `university_lab` | 6 | **463** | 24 | verified_pi:389, affiliation_strong:244, affiliation_parent_scoped:230 |
| 35 | `hiroshima-uds` | Hiroshima Urban/Data | Asia-Pacific | `university_lab` | 5 | **453** | 21 | verified_pi:433, affiliation_parent_scoped:314 |
| 36 | `mit-dusp-cityscience` | MIT DUSP / City Sci | North America | `university_lab` | 6 | **447** | 68 | affiliation_parent_scoped:328, verified_pi:320, affiliation_strong:235 |
| 37 | `utoronto-cities` | U of Toronto Cities | North America | `university_lab` | 6 | **444** | 40 | verified_pi:338, affiliation_parent_scoped:298, affiliation_strong:21 |
| 38 | `monash-its` | Monash ITS | Asia-Pacific | `university_lab` | 6 | **427** | 16 | verified_pi:323, affiliation_parent_scoped:309, affiliation_strong:94 |
| 39 | `nus-ual` | NUS Urban Analytics | Asia-Pacific | `university_lab` | 5 | **414** | 20 | affiliation_parent_scoped:365, verified_pi:242, affiliation_strong:2 |
| 40 | `tamu-tti-urban` | Texas A&M Urban/TTI | North America | `university_lab` | 5 | **412** | 24 | verified_pi:332, affiliation_parent_scoped:301, affiliation_strong:6 |
| 41 | `tum-mobility-eo` | TU Munich Mobility/EO | Continental Europe | `university_lab` | 6 | **411** | 39 | verified_pi:351, affiliation_strong:144, affiliation_parent_scoped:113 |
| 42 | `uw-seattle-transp-csde` | UW Seattle Urban/CSDE | North America | `university_lab` | 7 | **400** | 29 | verified_pi:339, affiliation_parent_scoped:264, affiliation_strong:21 |
| 43 | `ghent-geo-seg` | Ghent Geography/SEG | Continental Europe | `university_lab` | 4 | **399** | 4 | affiliation_parent_scoped:375, verified_pi:229 |
| 44 | `bib-wiesbaden` | BiB Wiesbaden | Continental Europe | `standalone_institute` | 6 | **398** | 28 | standalone_inst:387, affiliation_strong:379, verified_pi:147 |
| 45 | `mcgill-tram` | McGill TRAM | North America | `university_lab` | 5 | **397** | 44 | verified_pi:356, affiliation_parent_scoped:201, affiliation_strong:5 |
| 46 | `qut-abe-carrsq` | QUT Urban/Transport | Asia-Pacific | `university_lab` | 5 | **392** | 42 | verified_pi:353, affiliation_parent_scoped:203, affiliation_strong:2 |
| 47 | `ntu-cee-sg` | NTU Singapore CEE | Asia-Pacific | `university_lab` | 6 | **387** | 8 | verified_pi:347, affiliation_parent_scoped:310, affiliation_strong:2 |
| 48 | `uq-sees-ce` | UQ Spatial/Transp | Asia-Pacific | `university_lab` | 6 | **387** | 9 | verified_pi:305, affiliation_parent_scoped:293, affiliation_strong:41 |
| 49 | `cityu-ace` | CityU HK Urban | Asia-Pacific | `university_lab` | 6 | **378** | 12 | verified_pi:270, affiliation_parent_scoped:252 |
| 50 | `iiasa-pop` | IIASA Population | Continental Europe | `standalone_institute` | 6 | **375** | 24 | standalone_inst:356, affiliation_parent_scoped:293, affiliation_strong:199, verified_pi:122 |
| 51 | `ucl-bsp` | UCL Bartlett Planning | UK & Ireland | `university_lab` | 7 | **367** | 11 | verified_pi:301, affiliation_strong:270, affiliation_parent_scoped:65 |
| 52 | `twente-itc` | Twente ITC | Continental Europe | `university_lab` | 6 | **361** | 28 | verified_pi:274, affiliation_strong:159, affiliation_parent_scoped:108 |
| 53 | `utokyo-csis` | UTokyo CSIS | Asia-Pacific | `university_lab` | 6 | **360** | 19 | affiliation_parent_scoped:252, verified_pi:244, affiliation_strong:135 |
| 54 | `csu-traffic-geo` | Central South Geo/Traffic | Asia-Pacific | `university_lab` | 5 | **359** | 1 | affiliation_parent_scoped:323, verified_pi:232 |
| 55 | `ut-austin-ctr` | UT Austin CTR/UIL | North America | `university_lab` | 6 | **357** | 19 | verified_pi:322, affiliation_parent_scoped:260, affiliation_strong:9 |
| 56 | `hu-berlin-geo` | HU Berlin Geography | Continental Europe | `university_lab` | 6 | **348** | 32 | verified_pi:295, affiliation_parent_scoped:229 |
| 57 | `dtu-transport` | DTU Copenhagen | Continental Europe | `university_lab` | 6 | **345** | 62 | verified_pi:304, affiliation_parent_scoped:105, affiliation_strong:45 |
| 58 | `ecnu-geo` | ECNU Geography | Asia-Pacific | `university_lab` | 6 | **344** | 1 | affiliation_parent_scoped:251, verified_pi:231 |
| 59 | `stockholm-suda` | Stockholm SUDA/Geo | Continental Europe | `university_lab` | 7 | **341** | 25 | affiliation_parent_scoped:282, verified_pi:159, affiliation_strong:48 |
| 60 | `tsinghua-svm` | Tsinghua Mobility | Asia-Pacific | `university_lab` | 6 | **339** | 18 | verified_pi:235, affiliation_parent_scoped:163, affiliation_strong:146 |
| 61 | `hanyang-urban` | Hanyang Urban Studies | Asia-Pacific | `university_lab` | 5 | **338** | 9 | verified_pi:305, affiliation_parent_scoped:208 |
| 62 | `chalmers-ace` | Chalmers SMoG/Transp | Continental Europe | `university_lab` | 6 | **335** | 91 | verified_pi:251, affiliation_parent_scoped:154 |
| 63 | `nyu-c2smart` | NYU C2SMART/Furman | North America | `university_lab` | 5 | **333** | 40 | verified_pi:248, affiliation_parent_scoped:174, affiliation_strong:112 |
| 64 | `umd-ntsc-geog` | UMD Geog/NTSC | North America | `university_lab` | 6 | **327** | 28 | verified_pi:252, affiliation_parent_scoped:247, affiliation_strong:31 |
| 65 | `tue-upt` | TU Eindhoven UPT | Continental Europe | `university_lab` | 6 | **326** | 13 | verified_pi:263, affiliation_parent_scoped:163, affiliation_strong:109 |
| 66 | `beihang-transp` | Beihang Transport | Asia-Pacific | `university_lab` | 5 | **326** | 6 | verified_pi:213, affiliation_parent_scoped:194 |
| 67 | `nju-geo` | Nanjing Univ Geog | Asia-Pacific | `university_lab` | 5 | **326** | 4 | affiliation_parent_scoped:291, verified_pi:187 |
| 68 | `uab-icta-gemott` | UAB GEMOTT/ICTA | Continental Europe | `university_lab` | 6 | **322** | 21 | verified_pi:251, affiliation_parent_scoped:202, affiliation_strong:98 |
| 69 | `hku-its` | HKU Transport | Asia-Pacific | `university_lab` | 5 | **313** | 12 | verified_pi:288, affiliation_parent_scoped:218, affiliation_strong:2 |
| 70 | `rmit-cur` | RMIT CUR | Asia-Pacific | `university_lab` | 6 | **309** | 34 | verified_pi:252, affiliation_parent_scoped:190, affiliation_strong:100 |
| 71 | `iihs-bengaluru` | IIHS Bengaluru | Asia-Pacific | `standalone_institute` | 6 | **308** | 23 | standalone_inst:303, affiliation_strong:278, verified_pi:131 |
| 72 | `szu-urban` | Shenzhen Univ Urban | Asia-Pacific | `university_lab` | 6 | **307** | 11 | affiliation_parent_scoped:251, verified_pi:232, affiliation_strong:33 |
| 73 | `ucl-casa` | UCL CASA | UK & Ireland | `university_lab` | 7 | **306** | 43 | affiliation_strong:267, verified_pi:173, affiliation_parent_scoped:121 |
| 74 | `melbourne-aurin` | Melbourne AURIN/THUD | Asia-Pacific | `university_lab` | 5 | **301** | 11 | verified_pi:212, affiliation_parent_scoped:135, affiliation_strong:16 |
| 75 | `imperial-cts` | Imperial CTS | UK & Ireland | `university_lab` | 7 | **300** | 31 | verified_pi:231, affiliation_parent_scoped:212, affiliation_strong:44 |
| 76 | `ucdavis-its` | UC Davis ITS | North America | `university_lab` | 6 | **299** | 49 | verified_pi:263, affiliation_parent_scoped:178, affiliation_strong:117 |
| 77 | `cug-geo` | CUG Wuhan GeoInfo | Asia-Pacific | `university_lab` | 5 | **293** | 10 | affiliation_parent_scoped:244, verified_pi:185 |
| 78 | `groningen-frw-prc` | Groningen Spatial/PRC | Continental Europe | `university_lab` | 7 | **292** | 15 | affiliation_parent_scoped:231, verified_pi:187, affiliation_strong:165 |
| 79 | `ubc-scarp-transp` | UBC SCARP/Transp | North America | `university_lab` | 6 | **292** | 8 | verified_pi:229, affiliation_parent_scoped:176 |
| 80 | `csic-iegd` | CSIC IEGD Madrid | Continental Europe | `standalone_institute` | 5 | **290** | 16 | standalone_inst:282, affiliation_strong:220, verified_pi:37 |
| 81 | `nus-ctr` | NUS Transport (CTR) | Asia-Pacific | `university_lab` | 6 | **287** | 7 | affiliation_parent_scoped:266, verified_pi:218 |
| 82 | `unsw-rciti` | UNSW rCITI | Asia-Pacific | `university_lab` | 5 | **287** | 34 | affiliation_parent_scoped:233, verified_pi:213, affiliation_strong:159 |
| 83 | `bnu-geo` | BNU Geography | Asia-Pacific | `university_lab` | 5 | **286** | 5 | affiliation_parent_scoped:268, verified_pi:126 |
| 84 | `gatech-cee-scarp` | Georgia Tech SCaRP/CEE | North America | `university_lab` | 6 | **285** | 15 | verified_pi:219, affiliation_parent_scoped:210, affiliation_strong:4 |
| 85 | `utah-mrc-geog` | Univ of Utah MRC/Geog | North America | `university_lab` | 5 | **283** | 12 | verified_pi:262, affiliation_parent_scoped:174 |
| 86 | `psu-pri-geovista` | Penn State PRI/GeoVISTA | North America | `university_lab` | 6 | **281** | 29 | verified_pi:214, affiliation_parent_scoped:180, affiliation_strong:16 |
| 87 | `epfl-lasur-luts` | EPFL LASUR / LUTS | Continental Europe | `university_lab` | 6 | **277** | 42 | verified_pi:263, affiliation_strong:120, affiliation_parent_scoped:65 |
| 88 | `ntua-transport` | NTUA Transport | Continental Europe | `university_lab` | 5 | **275** | 7 | verified_pi:261, affiliation_parent_scoped:138, affiliation_strong:24 |
| 89 | `unc-cpc` | UNC CPC / DCRP | North America | `university_lab` | 6 | **275** | 4 | verified_pi:214, affiliation_parent_scoped:131, affiliation_strong:74 |
| 90 | `ucsb-spatial` | UCSB Spatial | North America | `university_lab` | 6 | **271** | 15 | affiliation_parent_scoped:229, verified_pi:205, affiliation_strong:2 |
| 91 | `umn-cts` | UMN CTS / Urban | North America | `university_lab` | 7 | **270** | 7 | verified_pi:193, affiliation_parent_scoped:129, affiliation_strong:4 |
| 92 | `puc-chile-cedeus` | PUC Chile CEDEUS | Latin America | `university_lab` | 6 | **269** | 8 | affiliation_parent_scoped:178, verified_pi:164, affiliation_strong:82 |
| 93 | `cambridge-landecon-martin` | Cambridge Land Economy | UK & Ireland | `university_lab` | 7 | **266** | 28 | affiliation_parent_scoped:216, verified_pi:173, affiliation_strong:25 |
| 94 | `vu-spatial-econ` | VU Spatial Economics | Continental Europe | `university_lab` | 7 | **266** | 29 | verified_pi:232, affiliation_parent_scoped:203, affiliation_strong:54 |
| 95 | `cas-rcees` | CAS RCEES | Asia-Pacific | `standalone_institute` | 6 | **266** | 7 | standalone_inst:259, affiliation_strong:242, verified_pi:234 |
| 96 | `uiuc-cybergis` | UIUC CyberGIS | North America | `university_lab` | 6 | **265** | 12 | verified_pi:172, affiliation_parent_scoped:117, affiliation_strong:57 |
| 97 | `uge-lvmt-licit` | Gustave Eiffel LVMT/LICIT | Continental Europe | `university_lab` | 7 | **263** | 32 | affiliation_parent_scoped:197, verified_pi:181, affiliation_strong:99 |
| 98 | `kuleuven-geo` | KU Leuven Geography | Continental Europe | `university_lab` | 6 | **260** | 12 | verified_pi:226, affiliation_parent_scoped:130 |
| 99 | `kth-urban` | KTH Urban / Transport | Continental Europe | `university_lab` | 5 | **257** | 17 | verified_pi:206, affiliation_parent_scoped:130 |
| 100 | `asu-sparc` | ASU SPARC | North America | `university_lab` | 6 | **257** | 17 | affiliation_parent_scoped:203, verified_pi:177, affiliation_strong:24 |
| 101 | `snu-gses` | SNU Urban/Env | Asia-Pacific | `university_lab` | 6 | **254** | 22 | verified_pi:212, affiliation_parent_scoped:173, affiliation_strong:61 |
| 102 | `umich-mobility-cee` | UMich Mobility/CEE | North America | `university_lab` | 6 | **253** | 24 | affiliation_parent_scoped:191, verified_pi:189, affiliation_strong:41 |
| 103 | `northwestern-nutc` | Northwestern NUTC | North America | `university_lab` | 5 | **251** | 14 | verified_pi:236, affiliation_parent_scoped:184, affiliation_strong:27 |
| 104 | `vub-cosmopolis` | VUB Cosmopolis | Continental Europe | `university_lab` | 5 | **251** | 37 | verified_pi:203, affiliation_parent_scoped:94, affiliation_strong:88 |
| 105 | `western-geo-pop` | Western Geo/Pop | North America | `university_lab` | 6 | **248** | 10 | verified_pi:221, affiliation_parent_scoped:171, affiliation_strong:10 |
| 106 | `ufl-urp-cee` | Univ of Florida UFTI/URP | North America | `university_lab` | 5 | **248** | 29 | verified_pi:176, affiliation_parent_scoped:154, affiliation_strong:2 |
| 107 | `unsw-cityfutures` | UNSW City Futures | Asia-Pacific | `university_lab` | 6 | **246** | 15 | verified_pi:179, affiliation_parent_scoped:176, affiliation_strong:114 |
| 108 | `aalto-be` | Aalto Built Env | Continental Europe | `university_lab` | 6 | **246** | 16 | affiliation_parent_scoped:197, verified_pi:179, affiliation_strong:1 |
| 109 | `ils-dortmund` | ILS Dortmund | Continental Europe | `standalone_institute` | 5 | **244** | 19 | standalone_inst:240, affiliation_strong:222, verified_pi:59 |
| 110 | `ucla-ccpr-luskin` | UCLA CCPR/Luskin | North America | `university_lab` | 7 | **243** | 35 | verified_pi:193, affiliation_parent_scoped:89, affiliation_strong:48 |
| 111 | `leeds-cdrc` | Leeds CDRC / CSAP | UK & Ireland | `university_lab` | 5 | **242** | 14 | affiliation_parent_scoped:206, verified_pi:131, affiliation_strong:48 |
| 112 | `nnu-vge-gis` | Nanjing Normal VGE | Asia-Pacific | `university_lab` | 5 | **242** | 2 | affiliation_parent_scoped:152, affiliation_strong:131, verified_pi:114 |
| 113 | `tohoku-spatial` | Tohoku Spatial | Asia-Pacific | `university_lab` | 5 | **238** | 17 | verified_pi:215, affiliation_parent_scoped:174 |
| 114 | `liverpool-gdsl` | Liverpool GDSL | UK & Ireland | `university_lab` | 6 | **233** | 40 | verified_pi:170, affiliation_parent_scoped:160, affiliation_strong:75 |
| 115 | `auckland-env-trc` | Auckland Spatial/TRC | Asia-Pacific | `university_lab` | 6 | **231** | 12 | verified_pi:198, affiliation_parent_scoped:75, affiliation_strong:2 |
| 116 | `ucl-spacetimelab-cts` | UCL SpaceTimeLab/CTS | UK & Ireland | `university_lab` | 7 | **225** | 14 | affiliation_parent_scoped:180, verified_pi:119, affiliation_strong:36 |
| 117 | `ucb-its` | UC Berkeley ITS | North America | `university_lab` | 6 | **225** | 25 | verified_pi:210, affiliation_parent_scoped:59, affiliation_strong:32 |
| 118 | `knust-planning` | KNUST Planning | Africa | `university_lab` | 6 | **224** | 6 | verified_pi:217, affiliation_parent_scoped:193 |
| 119 | `manchester-mui` | Manchester MUI | UK & Ireland | `university_lab` | 7 | **222** | 13 | verified_pi:156, affiliation_parent_scoped:128, affiliation_strong:36 |
| 120 | `dlr-eoc-vf` | DLR EOC / Transport | Continental Europe | `standalone_institute` | 6 | **222** | 11 | standalone_inst:212, verified_pi:113, affiliation_strong:99, affiliation_parent_scoped:74 |
| 121 | `mit-senseable` | MIT Senseable City | North America | `university_lab` | 6 | **218** | 21 | affiliation_parent_scoped:189, affiliation_strong:189, verified_pi:151 |
| 122 | `ufmg-cedeplar` | UFMG Cedeplar | Latin America | `university_lab` | 6 | **217** | 21 | verified_pi:201, affiliation_strong:68, affiliation_parent_scoped:23 |
| 123 | `purdue-transp` | Purdue Transport | North America | `university_lab` | 5 | **217** | 30 | verified_pi:184, affiliation_strong:182, affiliation_parent_scoped:19 |
| 124 | `mit-its-ctl` | MIT ITS/CTL | North America | `university_lab` | 5 | **216** | 23 | affiliation_parent_scoped:144, verified_pi:107, affiliation_strong:12 |
| 125 | `osu-cura` | Ohio State CURA | North America | `university_lab` | 6 | **210** | 9 | affiliation_parent_scoped:182, verified_pi:155, affiliation_strong:25 |
| 126 | `liser-udm` | LISER Luxembourg | Continental Europe | `standalone_institute` | 6 | **206** | 7 | standalone_inst:196, affiliation_strong:176, verified_pi:134, affiliation_parent_scoped:75 |
| 127 | `helsinki-pru` | Helsinki Demography | Continental Europe | `university_lab` | 6 | **206** | 10 | verified_pi:193, affiliation_strong:103, affiliation_parent_scoped:73 |
| 128 | `curtin-dbe` | Curtin Urban/Spatial | Asia-Pacific | `university_lab` | 5 | **206** | 16 | verified_pi:194, affiliation_parent_scoped:107, affiliation_strong:25 |
| 129 | `uci-its-econ` | UC Irvine ITS/Econ | North America | `university_lab` | 5 | **204** | 25 | verified_pi:169, affiliation_parent_scoped:106 |
| 130 | `sjtu-urban-transp` | SJTU Urban/Transp | Asia-Pacific | `university_lab` | 5 | **202** | 4 | verified_pi:144, affiliation_parent_scoped:130, affiliation_strong:64 |
| 131 | `tmu-litrans` | TMU LiTrans Toronto | North America | `university_lab` | 5 | **202** | 19 | verified_pi:171, affiliation_parent_scoped:147, affiliation_strong:47 |
| 132 | `erasmus-ihs` | Erasmus IHS | Continental Europe | `university_lab` | 6 | **201** | 10 | verified_pi:134, affiliation_parent_scoped:74, affiliation_strong:44 |
| 133 | `tudresden-vwi` | TU Dresden Transport | Continental Europe | `university_lab` | 6 | **198** | 25 | verified_pi:157, affiliation_parent_scoped:124 |
| 134 | `kaist-cee-mob` | KAIST Mobility | Asia-Pacific | `university_lab` | 5 | **198** | 10 | verified_pi:153, affiliation_parent_scoped:140, affiliation_strong:64 |
| 135 | `lse-cities-spatial` | LSE Spatial / Cities | UK & Ireland | `university_lab` | 7 | **194** | 21 | verified_pi:131, affiliation_parent_scoped:104, affiliation_strong:49 |
| 136 | `world-bank-urban` | World Bank Urban | North America | `standalone_institute` | 6 | **193** | 26 | standalone_inst:163, affiliation_strong:101, verified_pi:58 |
| 137 | `mcmaster-sees` | McMaster TransLAB | North America | `university_lab` | 6 | **193** | 9 | verified_pi:188, affiliation_parent_scoped:55, affiliation_strong:34 |
| 138 | `tehran-urban-gis` | Univ of Tehran Urban | Middle East & North Africa | `university_lab` | 6 | **192** | 12 | verified_pi:154, affiliation_parent_scoped:132 |
| 139 | `sheffield-usp-ui` | Sheffield Urban Inst | UK & Ireland | `university_lab` | 7 | **190** | 7 | verified_pi:153, affiliation_parent_scoped:121, affiliation_strong:46 |
| 140 | `southampton-worldpop` | Southampton WorldPop | UK & Ireland | `university_lab` | 5 | **186** | 23 | verified_pi:139, affiliation_parent_scoped:138, affiliation_strong:112 |
| 141 | `jrc-ghsl` | EC JRC (GHSL) | Continental Europe | `standalone_institute` | 6 | **186** | 15 | standalone_inst:169, affiliation_strong:138, affiliation_parent_scoped:82, verified_pi:53 |
| 142 | `uw-madison-geods` | UW-Madison GeoDS | North America | `university_lab` | 5 | **186** | 9 | verified_pi:173, affiliation_parent_scoped:143, affiliation_strong:43 |
| 143 | `uj-urban-geog` | Univ of Johannesburg Urban | Africa | `university_lab` | 5 | **186** | 15 | verified_pi:144, affiliation_parent_scoped:91, affiliation_strong:2 |
| 144 | `tartu-mobility` | Tartu Mobility Lab | Continental Europe | `university_lab` | 6 | **184** | 11 | affiliation_parent_scoped:151, verified_pi:84, affiliation_strong:12 |
| 145 | `technion-arch-tri` | Technion Urban/TRI | Middle East & North Africa | `university_lab` | 6 | **184** | 10 | verified_pi:149, affiliation_parent_scoped:138, affiliation_strong:24 |
| 146 | `sapienza-memotef` | Sapienza MEMOTEF | Continental Europe | `university_lab` | 6 | **183** | 11 | verified_pi:161, affiliation_parent_scoped:109 |
| 147 | `ulisboa-ist-igot` | ULisboa IST/IGOT | Continental Europe | `university_lab` | 6 | **183** | 12 | affiliation_parent_scoped:129, verified_pi:121, affiliation_strong:58 |
| 148 | `tuberlin-vsp-urban` | TU Berlin VSP/Urban | Continental Europe | `university_lab` | 5 | **183** | 19 | verified_pi:172, affiliation_parent_scoped:52, affiliation_strong:36 |
| 149 | `uchicago-csds` | UChicago CSDS | North America | `university_lab` | 6 | **182** | 23 | verified_pi:159, affiliation_strong:89, affiliation_parent_scoped:41 |
| 150 | `lund-ced-ts` | Lund CED/Transport | Continental Europe | `university_lab` | 6 | **182** | 10 | affiliation_parent_scoped:147, verified_pi:104, affiliation_strong:16 |
| 151 | `polimi-dastu` | PoliMi DAStU | Continental Europe | `university_lab` | 6 | **181** | 12 | verified_pi:113, affiliation_parent_scoped:96, affiliation_strong:51 |
| 152 | `ucd-apep` | UCD Planning/Spatial | UK & Ireland | `university_lab` | 6 | **181** | 8 | verified_pi:155, affiliation_parent_scoped:128 |
| 153 | `cornell-crp-sys` | Cornell CRP/Mobility | North America | `university_lab` | 5 | **181** | 16 | verified_pi:127, affiliation_parent_scoped:101, affiliation_strong:7 |
| 154 | `oxford-tsu` | Oxford TSU | UK & Ireland | `university_lab` | 5 | **180** | 9 | affiliation_parent_scoped:137, verified_pi:132, affiliation_strong:121 |
| 155 | `nyuad-c2smart-pop` | NYU Abu Dhabi | Middle East & North Africa | `university_lab` | 6 | **178** | 9 | verified_pi:159, affiliation_parent_scoped:119 |
| 156 | `glasgow-ubdc` | Glasgow UBDC | UK & Ireland | `university_lab` | 6 | **176** | 12 | verified_pi:124, affiliation_strong:74, affiliation_parent_scoped:70 |
| 157 | `uzh-gis` | UZH GIScience | Continental Europe | `university_lab` | 6 | **174** | 10 | affiliation_parent_scoped:151, verified_pi:151, affiliation_strong:1 |
| 158 | `ucb-iurd` | UC Berkeley Urban | North America | `university_lab` | 5 | **172** | 22 | affiliation_parent_scoped:120, verified_pi:84, affiliation_strong:15 |
| 159 | `copenhagen-ign` | Copenhagen IGN | Continental Europe | `university_lab` | 5 | **169** | 22 | affiliation_parent_scoped:139, verified_pi:115 |
| 160 | `isglobal-urban` | ISGlobal Urban Health | Continental Europe | `standalone_institute` | 6 | **168** | 8 | standalone_inst:165, affiliation_strong:158, verified_pi:125 |
| 161 | `florence-disia` | Florence DiSIA | Continental Europe | `university_lab` | 6 | **167** | 19 | verified_pi:140, affiliation_parent_scoped:96 |
| 162 | `uniandes-sur` | Uniandes SUR Bogotá | Latin America | `university_lab` | 4 | **166** | 7 | verified_pi:163, affiliation_parent_scoped:86, affiliation_strong:5 |
| 163 | `warsaw-cmr-euroreg` | Warsaw CMR/EUROREG | Continental Europe | `university_lab` | 6 | **164** | 13 | affiliation_parent_scoped:121, verified_pi:114, affiliation_strong:10 |
| 164 | `upm-transyt` | UPM TRANSyT | Continental Europe | `university_lab` | 4 | **163** | 4 | affiliation_parent_scoped:138, affiliation_strong:127, verified_pi:127 |
| 165 | `oslo-iss-cfh` | Oslo Demog/Geo | Continental Europe | `university_lab` | 6 | **161** | 23 | verified_pi:125, affiliation_parent_scoped:89 |
| 166 | `itb-sappk` | ITB Bandung SAPPK | Asia-Pacific | `university_lab` | 6 | **161** | 5 | verified_pi:155, affiliation_parent_scoped:53 |
| 167 | `canterbury-geog` | Canterbury NZ Geo/CTS | Asia-Pacific | `university_lab` | 5 | **160** | 10 | verified_pi:126, affiliation_parent_scoped:97, affiliation_strong:65 |
| 168 | `standrews-cpc` | St Andrews Population | UK & Ireland | `university_lab` | 6 | **159** | 5 | affiliation_parent_scoped:109, verified_pi:109 |
| 169 | `uva-cus` | UvA Urban Studies | Continental Europe | `university_lab` | 6 | **158** | 18 | verified_pi:139, affiliation_parent_scoped:44, affiliation_strong:10 |
| 170 | `upenn-psc` | UPenn PSC | North America | `university_lab` | 7 | **158** | 9 | verified_pi:125, affiliation_parent_scoped:81, affiliation_strong:55 |
| 171 | `turing-urban` | Alan Turing Urban | UK & Ireland | `standalone_institute` | 6 | **157** | 22 | standalone_inst:146, affiliation_strong:144, verified_pi:40 |
| 172 | `tudortmund-rp` | TU Dortmund Spatial | Continental Europe | `university_lab` | 5 | **157** | 13 | affiliation_parent_scoped:121, verified_pi:118 |
| 173 | `buffalo-ncgia` | UB Buffalo NCGIA | North America | `university_lab` | 5 | **156** | 10 | affiliation_parent_scoped:110, verified_pi:102 |
| 174 | `waterloo-planning` | Waterloo Planning | North America | `university_lab` | 5 | **156** | 4 | affiliation_parent_scoped:119, verified_pi:119 |
| 175 | `tuwien-spatial` | TU Wien Spatial | Continental Europe | `university_lab` | 5 | **156** | 7 | verified_pi:137, affiliation_parent_scoped:81 |
| 176 | `bristol-geog` | Bristol Geography | UK & Ireland | `university_lab` | 5 | **155** | 18 | affiliation_parent_scoped:120, verified_pi:103 |
| 177 | `lodz-urban-geog` | Łódź Urban Geog | Continental Europe | `university_lab` | 5 | **154** | 6 | verified_pi:145, affiliation_parent_scoped:71, affiliation_strong:41 |
| 178 | `uw-madison-cde` | UW-Madison CDE | North America | `university_lab` | 6 | **152** | 15 | verified_pi:121, affiliation_parent_scoped:82, affiliation_strong:56 |
| 179 | `usc-ssi-price` | USC Spatial/Price | North America | `university_lab` | 6 | **152** | 18 | affiliation_parent_scoped:110, verified_pi:107 |
| 180 | `turku-demog` | Turku Demography | Continental Europe | `university_lab` | 5 | **151** | 24 | verified_pi:123, affiliation_parent_scoped:75, affiliation_strong:30 |
| 181 | `csh-vienna` | CSH Vienna | Continental Europe | `standalone_institute` | 7 | **150** | 19 | affiliation_strong:148, standalone_inst:148, verified_pi:59 |
| 182 | `nyu-cusp` | NYU CUSP | North America | `university_lab` | 6 | **150** | 34 | verified_pi:123, affiliation_strong:83, affiliation_parent_scoped:24 |
| 183 | `shu-adri` | Shanghai Univ ADRI | Asia-Pacific | `university_lab` | 5 | **150** | 6 | verified_pi:123, affiliation_strong:69, affiliation_parent_scoped:11 |
| 184 | `cmu-mobility-heinz` | CMU Mobility21 | North America | `university_lab` | 5 | **150** | 12 | verified_pi:128, affiliation_parent_scoped:96 |
| 185 | `princeton-opr` | Princeton OPR | North America | `university_lab` | 6 | **149** | 6 | verified_pi:121, affiliation_parent_scoped:70 |
| 186 | `up-ctd` | Pretoria Transport | Africa | `university_lab` | 6 | **149** | 8 | verified_pi:147, affiliation_parent_scoped:106, affiliation_strong:12 |
| 187 | `ntnu-urban-geo` | NTNU Trondheim | Continental Europe | `university_lab` | 5 | **149** | 13 | verified_pi:124, affiliation_parent_scoped:100 |
| 188 | `oxford-lcds` | Oxford LCDS | UK & Ireland | `university_lab` | 6 | **148** | 23 | affiliation_parent_scoped:106, affiliation_strong:102, verified_pi:100 |
| 189 | `unil-igd` | UNIL Lausanne IGD | Continental Europe | `university_lab` | 5 | **146** | 20 | verified_pi:134, affiliation_strong:49, affiliation_parent_scoped:36 |
| 190 | `aphrc-nairobi` | APHRC Nairobi | Africa | `standalone_institute` | 6 | **143** | 8 | standalone_inst:137, verified_pi:123, affiliation_strong:117 |
| 191 | `iisc-cistup` | IISc CiSTUP | Asia-Pacific | `university_lab` | 4 | **137** | 7 | verified_pi:134, affiliation_parent_scoped:111, affiliation_strong:45 |
| 192 | `tcd-cee-geog` | Trinity Dublin Urban | UK & Ireland | `university_lab` | 5 | **136** | 8 | verified_pi:125, affiliation_parent_scoped:86 |
| 193 | `anu-demog` | ANU Demography | Asia-Pacific | `university_lab` | 6 | **134** | 1 | verified_pi:109, affiliation_parent_scoped:106, affiliation_strong:54 |
| 194 | `iitb-cuse` | IIT Bombay C-USE | Asia-Pacific | `university_lab` | 5 | **134** | 8 | verified_pi:126, affiliation_parent_scoped:79, affiliation_strong:32 |
| 195 | `wits-gcro-demog` | Wits / GCRO | Africa | `university_lab` | 6 | **133** | 3 | affiliation_parent_scoped:111, verified_pi:92, affiliation_strong:11 |
| 196 | `polito-dist` | PoliTo DIST | Continental Europe | `university_lab` | 5 | **132** | 10 | verified_pi:102, affiliation_strong:58, affiliation_parent_scoped:49 |
| 197 | `harvard-cga-oi` | Harvard CGA / OI | North America | `university_lab` | 5 | **131** | 10 | verified_pi:80, affiliation_strong:61, affiliation_parent_scoped:4 |
| 198 | `sdu-cpop` | SDU Odense CPop | Continental Europe | `university_lab` | 5 | **131** | 16 | affiliation_strong:97, verified_pi:83, affiliation_parent_scoped:16 |
| 199 | `ruc-pop-urban` | Renmin Univ Urban/Pop | Asia-Pacific | `university_lab` | 4 | **130** | 0 | affiliation_parent_scoped:100, verified_pi:65 |
| 200 | `bologna-stat-demog` | Bologna Demography | Continental Europe | `university_lab` | 5 | **128** | 8 | affiliation_parent_scoped:91, verified_pi:87 |
| 201 | `uclouvain-demo` | UCLouvain DEMO/CORE | Continental Europe | `university_lab` | 5 | **128** | 6 | verified_pi:100, affiliation_parent_scoped:81 |
| 202 | `kyoto-urban` | Kyoto Urban Mgmt | Asia-Pacific | `university_lab` | 5 | **127** | 9 | verified_pi:119, affiliation_parent_scoped:61 |
| 203 | `edinburgh-geo` | Edinburgh Spatial | UK & Ireland | `university_lab` | 5 | **125** | 3 | affiliation_parent_scoped:97, verified_pi:95, affiliation_strong:26 |
| 204 | `helsinki-dgl` | Helsinki Digital Geog | Continental Europe | `university_lab` | 6 | **123** | 15 | verified_pi:94, affiliation_parent_scoped:78, affiliation_strong:58 |
| 205 | `kcl-geo-cusp` | KCL Geography/CUSP | UK & Ireland | `university_lab` | 5 | **117** | 7 | verified_pi:88, affiliation_parent_scoped:69, affiliation_strong:1 |
| 206 | `umn-mpc-ipums` | UMN MPC / IPUMS | North America | `university_lab` | 6 | **116** | 8 | verified_pi:89, affiliation_strong:72, affiliation_parent_scoped:6 |
| 207 | `bocconi-dondena` | Bocconi Dondena | Continental Europe | `university_lab` | 5 | **116** | 11 | affiliation_parent_scoped:84, verified_pi:81, affiliation_strong:36 |
| 208 | `boku-its` | BOKU Vienna ITS | Continental Europe | `university_lab` | 5 | **116** | 6 | verified_pi:86, affiliation_parent_scoped:81 |
| 209 | `upenn-urban` | UPenn Urban / MUSA | North America | `university_lab` | 6 | **115** | 8 | verified_pi:72, affiliation_parent_scoped:56, affiliation_strong:20 |
| 210 | `iitd-tripc` | IIT Delhi TRIPC | Asia-Pacific | `university_lab` | 5 | **115** | 3 | verified_pi:106, affiliation_parent_scoped:57, affiliation_strong:47 |
| 211 | `porto-citta` | Porto CITTA | Continental Europe | `university_lab` | 5 | **115** | 6 | affiliation_parent_scoped:92, verified_pi:89, affiliation_strong:44 |
| 212 | `sciencespo-cities` | Sciences Po Cities | Continental Europe | `university_lab` | 6 | **114** | 22 | affiliation_parent_scoped:91, verified_pi:59, affiliation_strong:6 |
| 213 | `gssi-social` | GSSI L'Aquila | Continental Europe | `standalone_institute` | 6 | **114** | 7 | standalone_inst:110, affiliation_strong:107, verified_pi:58 |
| 214 | `isi-turin` | ISI Foundation | Continental Europe | `standalone_institute` | 6 | **113** | 26 | standalone_inst:112, affiliation_strong:110, affiliation_parent_scoped:104, verified_pi:49 |
| 215 | `inpe-brazil` | INPE Brazil | Latin America | `standalone_institute` | 6 | **113** | 12 | standalone_inst:105, verified_pi:103, affiliation_strong:102 |
| 216 | `newcastle-curds` | Newcastle CURDS | UK & Ireland | `university_lab` | 7 | **111** | 13 | verified_pi:96, affiliation_parent_scoped:58, affiliation_strong:52 |
| 217 | `unicamp-nepo` | UNICAMP NEPO | Latin America | `university_lab` | 5 | **111** | 13 | verified_pi:102, affiliation_parent_scoped:15, affiliation_strong:7 |
| 218 | `itu-istanbul-urban` | ITU Istanbul Urban | Middle East & North Africa | `university_lab` | 5 | **110** | 3 | verified_pi:99, affiliation_parent_scoped:67 |
| 219 | `heidelberg-giscience-heigit` | Heidelberg GIS/HeiGIT | Continental Europe | `university_lab` | 6 | **109** | 5 | verified_pi:92, affiliation_parent_scoped:86, affiliation_strong:57 |
| 220 | `rutgers-bloustein` | Rutgers Bloustein/VTC | North America | `university_lab` | 5 | **109** | 2 | verified_pi:85, affiliation_parent_scoped:77, affiliation_strong:57 |
| 221 | `maynooth-ncg` | Maynooth NCG | UK & Ireland | `university_lab` | 6 | **107** | 9 | verified_pi:104, affiliation_strong:38, affiliation_parent_scoped:28 |
| 222 | `ucm-tgis` | UCM Madrid tGIS | Continental Europe | `university_lab` | 5 | **107** | 4 | verified_pi:83, affiliation_parent_scoped:64, affiliation_strong:14 |
| 223 | `ipea-brazil` | IPEA Brazil | Latin America | `standalone_institute` | 5 | **105** | 11 | standalone_inst:80, verified_pi:76, affiliation_strong:73 |
| 224 | `ug-rips-geog` | Univ of Ghana RIPS | Africa | `university_lab` | 6 | **104** | 5 | verified_pi:92, affiliation_strong:57, affiliation_parent_scoped:30 |
| 225 | `cuboulder-ibs` | CU Boulder IBS/Geog | North America | `university_lab` | 5 | **103** | 7 | affiliation_parent_scoped:89, verified_pi:66 |
| 226 | `ntu-taiwan-geog` | NTU Taiwan Geog/Urban | Asia-Pacific | `university_lab` | 5 | **101** | 3 | verified_pi:91, affiliation_parent_scoped:72 |
| 227 | `cardiff-geo-plan` | Cardiff Geog/Plan | UK & Ireland | `university_lab` | 5 | **101** | 3 | verified_pi:68, affiliation_parent_scoped:66 |
| 228 | `uppsala-ibf` | Uppsala IBF | Continental Europe | `university_lab` | 6 | **100** | 6 | verified_pi:62, affiliation_parent_scoped:41, affiliation_strong:40 |
| 229 | `umich-psc` | UMich PSC | North America | `university_lab` | 6 | **100** | 1 | affiliation_parent_scoped:79, verified_pi:51, affiliation_strong:14 |
| 230 | `birmingham-cityredi` | Birmingham City-REDI | UK & Ireland | `university_lab` | 5 | **99** | 6 | verified_pi:63, affiliation_parent_scoped:51, affiliation_strong:20 |
| 231 | `loughborough-gawc` | Loughborough GaWC | UK & Ireland | `university_lab` | 5 | **98** | 7 | verified_pi:70, affiliation_parent_scoped:65 |
| 232 | `uct-acc` | UCT African Cities | Africa | `university_lab` | 6 | **96** | 4 | verified_pi:69, affiliation_strong:49, affiliation_parent_scoped:26 |
| 233 | `pse-spatial` | PSE Paris | Continental Europe | `standalone_institute` | 5 | **93** | 14 | standalone_inst:84, affiliation_strong:77, verified_pi:56 |
| 234 | `santa-fe-institute` | Santa Fe Institute | North America | `standalone_institute` | 6 | **92** | 13 | standalone_inst:89, affiliation_strong:87, verified_pi:44, affiliation_parent_scoped:1 |
| 235 | `huji-geo-demog` | Hebrew Univ Geo/Demog | Middle East & North Africa | `university_lab` | 6 | **91** | 6 | verified_pi:74, affiliation_parent_scoped:62 |
| 236 | `tau-geo-lcud` | Tel Aviv Univ Geo | Middle East & North Africa | `university_lab` | 6 | **89** | 4 | verified_pi:86, affiliation_parent_scoped:26, affiliation_strong:3 |
| 237 | `barcelona-urban-hub` | Barcelona Urban (UB) | Continental Europe | `university_lab` | 6 | **85** | 14 | affiliation_parent_scoped:59, verified_pi:48, affiliation_strong:25 |
| 238 | `stellenbosch-cruise-mob` | Stellenbosch Urban | Africa | `university_lab` | 6 | **83** | 5 | verified_pi:79, affiliation_parent_scoped:38, affiliation_strong:9 |
| 239 | `fbk-mobs` | FBK Trento | Continental Europe | `standalone_institute` | 6 | **75** | 14 | standalone_inst:75, verified_pi:58, affiliation_strong:57, affiliation_parent_scoped:10 |
| 240 | `upf-demosoc` | UPF DemoSoc | Continental Europe | `university_lab` | 5 | **74** | 15 | verified_pi:46, affiliation_parent_scoped:36, affiliation_strong:7 |
| 241 | `columbia-ciesin` | Columbia CIESIN | North America | `university_lab` | 4 | **73** | 6 | affiliation_parent_scoped:48, affiliation_strong:47, verified_pi:47 |
| 242 | `brown-pstc-s4` | Brown PSTC / S4 | North America | `university_lab` | 5 | **71** | 2 | verified_pi:57, affiliation_parent_scoped:21, affiliation_strong:3 |
| 243 | `padua-demog-stat` | Padua Demography | Continental Europe | `university_lab` | 5 | **68** | 8 | affiliation_parent_scoped:50, verified_pi:50 |
| 244 | `wageningen-larch-grs` | Wageningen GIS/Plan | Continental Europe | `university_lab` | 5 | **67** | 9 | verified_pi:36, affiliation_strong:28, affiliation_parent_scoped:20 |
| 245 | `usp-cem` | USP CEM São Paulo | Latin America | `university_lab` | 6 | **66** | 9 | verified_pi:64, affiliation_parent_scoped:26, affiliation_strong:1 |
| 246 | `uba-urban-complex` | UBA Buenos Aires | Latin America | `university_lab` | 6 | **66** | 6 | verified_pi:63, affiliation_strong:15, affiliation_parent_scoped:6 |
| 247 | `northeastern-netsi` | Northeastern NetSI | North America | `university_lab` | 6 | **64** | 11 | verified_pi:50, affiliation_parent_scoped:48, affiliation_strong:11 |
| 248 | `stanford-urban` | Stanford Urban | North America | `university_lab` | 6 | **63** | 14 | verified_pi:63, affiliation_parent_scoped:15, affiliation_strong:2 |
| 249 | `cnr-isti-kdd` | CNR-ISTI KDD Lab | Continental Europe | `standalone_institute` | 6 | **61** | 13 | standalone_inst:59, affiliation_parent_scoped:51, verified_pi:48, affiliation_strong:6 |
| 250 | `metu-crp` | METU Ankara Planning | Middle East & North Africa | `university_lab` | 5 | **60** | 6 | verified_pi:56, affiliation_parent_scoped:27 |
| 251 | `wri-ross-cities` | WRI Ross Cities | North America | `standalone_institute` | 5 | **59** | 2 | verified_pi:51, affiliation_strong:22, standalone_inst:22 |
| 252 | `udd-ids-cics` | UDD Data Sci/CICS | Latin America | `university_lab` | 6 | **59** | 8 | verified_pi:56, affiliation_parent_scoped:22, affiliation_strong:5 |
| 253 | `eafit-rise` | EAFIT RiSE Medellín | Latin America | `university_lab` | 5 | **59** | 10 | verified_pi:51, affiliation_strong:32, affiliation_parent_scoped:23 |
| 254 | `makerere-urban` | Makerere Urban/Transp | Africa | `university_lab` | 4 | **59** | 4 | verified_pi:57, affiliation_parent_scoped:23, affiliation_strong:13 |
| 255 | `itu-nerds` | ITU Copenhagen NERDS | Continental Europe | `university_lab` | 5 | **53** | 10 | verified_pi:43, affiliation_strong:20, affiliation_parent_scoped:11 |
| 256 | `ifisc-palma` | IFISC Palma | Continental Europe | `standalone_institute` | 5 | **51** | 7 | affiliation_strong:46, standalone_inst:46, affiliation_parent_scoped:40, verified_pi:39 |
| 257 | `charles-urrlab` | Charles Univ URRLab | Continental Europe | `university_lab` | 5 | **50** | 3 | verified_pi:42, affiliation_parent_scoped:37, affiliation_strong:1 |
| 258 | `pbl-netherlands` | PBL Netherlands | Continental Europe | `standalone_institute` | 5 | **50** | 7 | standalone_inst:43, affiliation_strong:39, verified_pi:29 |
| 259 | `urban-institute-metro` | Urban Institute DC | North America | `standalone_institute` | 6 | **48** | 2 | standalone_inst:41, verified_pi:32, affiliation_strong:8 |
| 260 | `ceu-dnds` | CEU Vienna DNDS | Continental Europe | `university_lab` | 5 | **46** | 7 | affiliation_parent_scoped:43, verified_pi:33 |
| 261 | `colmex-cedua` | Colmex CEDUA | Latin America | `university_lab` | 6 | **43** | 3 | verified_pi:35, affiliation_strong:20, affiliation_parent_scoped:3 |
| 262 | `aub-beirut-urban` | AUB Beirut Urban Lab | Middle East & North Africa | `university_lab` | 5 | **43** | 4 | verified_pi:43, affiliation_parent_scoped:14, affiliation_strong:5 |
| 263 | `corvinus-aneti` | Corvinus ANETI/CCL | Continental Europe | `university_lab` | 5 | **41** | 10 | verified_pi:36, affiliation_strong:12, affiliation_parent_scoped:9 |
| 264 | `unam-igg` | UNAM Geografía | Latin America | `university_lab` | 6 | **38** | 1 | verified_pi:32, affiliation_parent_scoped:25, affiliation_strong:3 |
| 265 | `oxford-oii` | Oxford OII | UK & Ireland | `university_lab` | 6 | **36** | 3 | affiliation_strong:31, verified_pi:29 |
| 266 | `urv-complex` | URV Complex Systems | Continental Europe | `university_lab` | 5 | **22** | 1 | verified_pi:21, affiliation_parent_scoped:12 |

## 4. Top 30 Unregistered Institutions Discovered Automatically in Core Journals (Stream A)

Institutions publishing the highest volume of papers across our 25 core spatial/urban/mobility/demography journals (2018–2026) that are not yet registered in the 266-group catalog:

| Rank | OpenAlex Inst ID | Institution | Country | Core Journal Works (2018–26) | Recent (2023–26) |
|---:|---|---|---|---:|---:|
| 1 | `I19820366` | Chinese Academy of Sciences | CN | **463** | 289 |
| 2 | `I1294671590` | Centre National de la Recherche Scientifique | FR | **295** | 129 |
| 3 | `I4210165038` | University of Chinese Academy of Sciences | CN | **239** | 157 |
| 4 | `I211433327` | Ministry of Natural Resources | CN | **133** | 107 |
| 5 | `I25355098` | Chang'an University | CN | **125** | 83 |
| 6 | `I204983213` | Harbin Institute of Technology | CN | **107** | 80 |
| 7 | `I47720641` | Huazhong University of Science and Technology | CN | **103** | 72 |
| 8 | `I162868743` | Tianjin University | CN | **101** | 64 |
| 9 | `I69737025` | Universidad de Chile | CL | **98** | 50 |
| 10 | `I24943067` | Fudan University | CN | **96** | 57 |
| 11 | `I197518295` | IZA - Institute of Labor Economics | DE | **93** | 34 |
| 12 | `I90610280` | South China University of Technology | CN | **93** | 68 |
| 13 | `I87216513` | Michigan State University | US | **92** | 45 |
| 14 | `I158842170` | Chongqing University | CN | **92** | 65 |
| 15 | `I27357992` | Dalian University of Technology | CN | **86** | 55 |
| 16 | `I103163165` | Florida State University | US | **85** | 45 |
| 17 | `I37796252` | Beijing University of Technology | CN | **81** | 51 |
| 18 | `I102149020` | University of North Carolina at Charlotte | US | **80** | 34 |
| 19 | `I106165777` | University of Central Florida | US | **80** | 40 |
| 20 | `I145311948` | Johns Hopkins University | US | **79** | 37 |
| 21 | `I129774422` | University of Vienna | AT | **78** | 47 |
| 22 | `I1321305853` | National Bureau of Economic Research | US | **77** | 22 |
| 23 | `I859038795` | Virginia Tech | US | **77** | 43 |
| 24 | `I9842412` | Nanjing University of Aeronautics and Astronautics | CN | **77** | 37 |
| 25 | `I39422238` | University of Illinois Chicago | US | **76** | 34 |
| 26 | `I168635309` | University of Calgary | CA | **76** | 36 |
| 27 | `I149213910` | University of Antwerp | BE | **76** | 39 |
| 28 | `I193223587` | University of Trento | IT | **74** | 39 |
| 29 | `I16365422` | Hefei University of Technology | CN | **74** | 60 |
| 30 | `I881427289` | University of Gothenburg | SE | **73** | 33 |
