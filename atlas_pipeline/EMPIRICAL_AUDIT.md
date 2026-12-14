# Where Science Looks — Empirical Scientific Audit

> **Generated:** `2026-12-14 16:55 UTC`  
> **Domain:** Spatial Data Science, Urban Science, Demography & Human Mobility  
> **Date Span:** `2018-01-01` → `2026-12-31`  
> **Canonical Corpus:** `75,222` works (`69,215` peer-reviewed articles, `6,007` standalone preprints, `129` deduplicated preprint→journal pairs)

---

## Q1. Can We Cleanly Attribute Papers to Research Groups?

- **Registry size:** `266` verified research groups (`42` standalone institutes, `224` university labs/centers); `266` active in corpus (`0` with 0 matched works, `0` with `< 15` works).
- **Group-attributed canonical works:** `56,717` (`75.4%` of canonical corpus); `11,652` papers are co-authored across `>= 2` atlas groups.

### Attribution Method Breakdown (group-work links)
| Attribution Method | Group-Work Links | Share |
|---|---:|---:|
| `verified_pi` | 44,482 | 35.2% |
| `affiliation_parent_scoped` | 38,804 | 30.7% |
| `affiliation_strong` | 25,375 | 20.1% |
| `standalone_inst` | 17,877 | 14.1% |

### Top 10 Most Prolific Groups & Sample-Size Audit
| Group | Type | City (CC) | Works | Articles | Preprints | Median FWCI | PP(top 10%) |
|---|---|---|---:|---:|---:|---:|---:|
| IIPS Mumbai (`iips-mumbai`) | standalone_institute | Mumbai (IN) | 2,015 | 1,844 | 171 | 1.43 | 6.4% |
| INED Paris (`ined-paris`) | standalone_institute | Aubervilliers (FR) | 1,816 | 1,592 | 224 | 1.26 | 4.7% |
| MPIDR Rostock (`mpidr`) | standalone_institute | Rostock (DE) | 1,294 | 1,180 | 114 | 1.96 | 10.1% |
| HKPolyU LSGI/CEE (`hkpolyu-lsgi-cee`) | university_lab | Hong Kong (HK) | 957 | 934 | 23 | 2.10 | 8.7% |
| BJTU Transport (`bjtu-transp`) | university_lab | Beijing (CN) | 928 | 899 | 29 | 2.20 | 5.1% |
| CIRRELT Montreal (`cirrelt-montreal`) | standalone_institute | Montreal (CA) | 923 | 871 | 52 | 1.75 | 3.4% |
| TU Delft Urban (`tu-delft-urban`) | university_lab | Delft (NL) | 919 | 834 | 85 | 2.73 | 10.6% |
| Singapore-ETH FCL (`sec-fcl`) | standalone_institute | Singapore (SG) | 909 | 842 | 67 | 2.17 | 10.9% |
| Southeast Univ Transp (`seu-transp`) | university_lab | Nanjing (CN) | 894 | 880 | 14 | 2.27 | 10.2% |
| CAS IGSNRR/LREIS (`cas-igsnrr`) | standalone_institute | Beijing (CN) | 887 | 879 | 8 | 2.28 | 12.5% |

---

## Q2. Preprints vs. Peer-Reviewed Journal Articles (Zero Double-Counting)

| Category | Count | Share of Raw | Median FWCI (non-null n) |
|---|---:|---:|---:|
| Raw Works Downloaded | 75,351 | 100.0% | — |
| Peer-Reviewed Journal Articles (matured 2018–2025, used for FWCI/PP10) | 60,416 | 80.2% | 2.09 (n=60,416) |
| Peer-Reviewed Journal Articles (immature 2026, excluded from FWCI/PP10) | 8,736 | 11.6% | 0.00 (n=8,736, 53.8% zero) |
| Standalone Preprints & Repository Deposits (excluded from FWCI/PP10) | 6,007 | 8.0% | 0.00 (n=1,182) |
| Deduplicated Preprint → Journal Pairs | 129 | 0.2% | — |
| Other Canonical Types (chapters, datasets, etc.) | 0 | 0.0% | — |

- **Preprint-to-journal match rate:** `2.1%` of raw preprints/repository deposits matched a published journal article via normalized title + overlapping author surname (or identical arXiv ID) and were collapsed into the canonical journal record (`had_preprint = true`).
- **Preprint citation advantage diagnostic (matured 2018–2025 articles):** Published articles with a prior matched preprint have median FWCI = `1.84` (`n=91`) vs. `2.09` (`n=60,325`) for articles without a matched preprint in our corpus.
- **Methodological Safeguard (FWCI Purity):** `fwci_median` and `top10_share` strictly exclude all preprints, institutional repository deposits (HAL/KNAW/Zenodo/etc., median FWCI = `0.00`), and immature `2026` journal articles (>50% zero-citation lag and tiny-denominator 1-citation spikes). OpenAlex assigns `fwci=null` to `type=preprint` records and exhibits severe denominator distortion on non-peer-reviewed deposits.
- **Caveat:** OpenAlex does not index all SSRN/SocArXiv preprints or link renamed titles after peer review; our title+surname matcher prioritizes zero false merges over aggressive fuzzy merging.

---

## Q3. Are Standardized Multi-Criteria Group Indicators Robust & Discriminative?

We intentionally reject an arbitrary single composite "best lab" rank and instead compute **7 field-standardized, orthogonal dimensions** (with `n >= 5` gates, Wilson 95% CIs on `PP(top 10%)`, and Empirical Bayes shrinkage on 3-year momentum):

| Criterion | Active Groups | Min | P25 | Median | P75 | Max | IQR |
|---|---:|---:|---:|---:|---:|---:|---:|
| `fwci_median` | 266 | 0.19 | 1.84 | **2.25** | 2.73 | 4.64 | 0.89 |
| `top10_share` | 266 | 0.0 | 7.69 | **11.04** | 15.84 | 34.38 | 8.15 |
| `momentum_3y` | 266 | -51.78 | -0.65 | **15.95** | 32.64 | 89.58 | 33.29 |
| `open_science_rate` | 266 | 28.46 | 60.01 | **77.62** | 88.24 | 100.0 | 28.23 |
| `geo_breadth_countries` | 266 | 1.34 | 3.55 | **6.17** | 10.27 | 41.81 | 6.72 |
| `efficiency_per_author` | 266 | 0.54 | 2.81 | **3.74** | 4.96 | 9.5 | 2.14 |
| `collab_centrality` | 266 | 1.89 | 9.06 | **16.04** | 22.17 | 48.3 | 13.11 |

### Pairwise Spearman Rank Correlations (Orthogonality Check)
| Dimension A | Dimension B | Spearman ρ | N Groups |
|---|---|---:|---:|
| `fwci_median` | `top10_share` | 0.793 | 266 |
| `fwci_median` | `momentum_3y` | 0.158 | 266 |
| `fwci_median` | `open_science_rate` | 0.186 | 266 |
| `fwci_median` | `geo_breadth_countries` | 0.269 | 266 |
| `fwci_median` | `efficiency_per_author` | 0.349 | 266 |
| `fwci_median` | `collab_centrality` | 0.320 | 266 |
| `geo_breadth_countries` | `collab_centrality` | 0.167 | 266 |

- **Interpretation:** High correlation between `fwci_median` and `top10_share` validates convergent impact validity, while low/moderate correlations across `momentum_3y`, `open_science_rate`, `geo_breadth_countries`, `efficiency_per_author`, and `collab_centrality` confirm that these dimensions capture genuinely distinct facets of research excellence.

---

## Q4. Study-Region Geoparsing Reliability, Epistemic Deserts & OD Gravity

### Coverage & 100-Paper Stratified Audit Sample
- **Corpus geo-tagging coverage:** `36,945` / `75,222` canonical works (`49.1%`) extracted >= 1 empirical study country strictly from `title + abstract` (excluding all author affiliations); `15,454` works (`20.5%`) resolved to >= 1 specific global city.
- **Distinct places studied:** `197` / `218` countries and `341` major cities.
- **Stratified 100-paper audit file:** `data/atlas/geoparse_audit_sample_100.csv` (`n=100`: `85` tagged, `42` city-level, `46` title-confirmed, `72` high-confidence, `5` auto-flagged for manual review -> automated upper-bound precision `94.1%`).

### Sample Rows from Deterministic 100-Paper Geoparse Audit
| Stratum | Confidence | Extracted Places | Title & Evidence Snippet |
|---|---|---|---|
| `city_tagged` | `high` | `CN:xi-an` | Spatiotemporal distribution characteristics and mechanism analysis of urban popu — *hanism analysis of urban population density: A case of Xi'an, Shaanxi, China* |
| `city_tagged` | `high` | `IN:delhi` | Trends and determinants of obesity among ever-married women aged 15–49 in India: — *ants of obesity among ever-married women aged 15–49 in India: insights from National Family Hea* |
| `city_tagged` | `high` | `US:denver` | Comparing the travel behavior of affordable and market-rate housing residents in — *housing residents in the transit-rich neighborhoods of Denver, CO* |
| `city_tagged` | `high` | `FI:helsinki` | Exploring the plot patterns of the retail landscape: The case of the Helsinki Me — *plot patterns of the retail landscape: The case of the Helsinki Metropolitan area* |
| `city_tagged` | `high` | `VN:ho-chi-minh-city` | Factors associated with adolescent active travel: A perceptive and mobility cult — *rceptive and mobility culture approach – Insights from Ho Chi Minh City, Vietnam* |
| `city_tagged` | `high` | `NL:amsterdam` | Disadvantaged neighborhoods, birth weight, and problem behavior in five- and six — *ld pre-school children: Evidence from a cohort born in Amsterdam* |
| `city_tagged` | `medium` | `NL:amsterdam` | A compact and scalable representation of network traffic dynamics using shapes a — *us method for travel prediction of an urban network of Amsterdam. Our method also outperforms h* |
| `city_tagged` | `high` | `CA:toronto, CA:vancouver` | Bike-sharing ridership prediction for network expansion using graph neural netwo — *ion properties. We present the case study of Bikeshare Toronto to train and test the GNN model * |
| `city_tagged` | `high` | `BE:brussels` | Modelling transitions in sealed surface cover fraction with Quantitative State C — *trated for Sealed Surface Density (SSD) transitions in Brussels and part of Flanders (Belgium).* |
| `city_tagged` | `high` | `US:los-angeles` | Short-term rentals and the housing market: Quasi-experimental evidence from Airb — *ing market: Quasi-experimental evidence from Airbnb in Los Angeles* |

### Most Over-Studied Countries (Population-Normalized Attention)
| Country | Region | Papers | Weighted | Pop (M) | Ratio vs Pop | log2 Ratio | Local Auth % | Parachute % |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Norway (`NO`) | Europe & Central Asia | 637 | 493.1 | 5.6 | 19.54x | **+4.26** | 84.3% | 15.7% |
| Sweden (`SE`) | Europe & Central Asia | 1,144 | 887.9 | 10.6 | 18.63x | **+4.21** | 82.9% | 17.1% |
| Hong Kong (`HK`) | East Asia & Pacific | 610 | 496.9 | 7.5 | 14.73x | **+3.86** | 73.8% | 26.2% |
| Finland (`FI`) | Europe & Central Asia | 488 | 366.1 | 5.6 | 14.42x | **+3.82** | 85.0% | 15.0% |
| Singapore (`SG`) | East Asia & Pacific | 450 | 376.7 | 6.1 | 13.71x | **+3.75** | 76.0% | 24.0% |
| Luxembourg (`LU`) | Europe & Central Asia | 63 | 45.0 | 0.7 | 14.56x | **+3.66** | 61.9% | 38.1% |
| The Netherlands (`NL`) | Europe & Central Asia | 1,263 | 1024.5 | 18.1 | 12.60x | **+3.65** | 84.3% | 15.7% |
| Macao (`MO`) | East Asia & Pacific | 85 | 36.6 | 0.7 | 11.86x | **+3.37** | 11.8% | 88.2% |
| New Zealand (`NZ`) | East Asia & Pacific | 299 | 247.4 | 5.3 | 10.33x | **+3.34** | 75.9% | 24.1% |
| Estonia (`EE`) | Europe & Central Asia | 105 | 63.2 | 1.4 | 10.28x | **+3.26** | 71.4% | 28.6% |

### Deepest Epistemic Deserts (Countries with Pop >= 20M, Population-Normalized)
| Country | Region | Papers | Pop (M) | Expected (Pop) | log2 Ratio | Local Auth % | Parachute % |
|---|---|---:|---:|---:|---:|---:|---:|
| Yemen (`YE`) | Middle East, North Africa, Afghanistan & Pakistan | 2 | 41.8 | 187.9 | **-6.24** | 50.0% | 50.0% |
| Angola (`AO`) | Sub-Saharan Africa | 8 | 39.0 | 175.6 | **-6.15** | 0.0% | 100.0% |
| Chad (`TD`) | Sub-Saharan Africa | 5 | 21.0 | 94.5 | **-5.88** | 0.0% | 100.0% |
| Democratic Republic of the Congo (`CD`) | Sub-Saharan Africa | 25 | 112.8 | 507.4 | **-5.11** | 20.0% | 80.0% |
| Sudan (`SD`) | Sub-Saharan Africa | 11 | 51.7 | 232.3 | **-5.05** | 0.0% | 100.0% |
| Uzbekistan (`UZ`) | Europe & Central Asia | 6 | 37.1 | 166.6 | **-5.01** | 50.0% | 50.0% |
| Algeria (`DZ`) | Middle East, North Africa, Afghanistan & Pakistan | 23 | 47.4 | 213.3 | **-4.22** | 43.5% | 56.5% |
| Niger (`NE`) | Sub-Saharan Africa | 12 | 27.9 | 125.5 | **-4.22** | 25.0% | 75.0% |
| Iraq (`IQ`) | Middle East, North Africa, Afghanistan & Pakistan | 29 | 47.0 | 211.4 | **-4.21** | 6.9% | 93.1% |
| Pakistan (`PK`) | Middle East, North Africa, Afghanistan & Pakistan | 138 | 255.2 | 1,147.7 | **-3.65** | 33.3% | 66.7% |

### Highest Parachute-Science Share (Countries with >= 5 Papers)
| Country | Region | Papers | Local Auth % | Parachute % |
|---|---|---:|---:|---:|
| North Korea (`KP`) | East Asia & Pacific | 23 | 0.0% | **100.0%** |
| Cuba (`CU`) | Latin America & Caribbean | 20 | 0.0% | **100.0%** |
| El Salvador (`SV`) | Latin America & Caribbean | 20 | 0.0% | **100.0%** |
| Panama (`PA`) | Latin America & Caribbean | 16 | 0.0% | **100.0%** |
| Honduras (`HN`) | Latin America & Caribbean | 14 | 0.0% | **100.0%** |
| Kyrgyzstan (`KG`) | Europe & Central Asia | 13 | 0.0% | **100.0%** |
| Armenia (`AM`) | Europe & Central Asia | 13 | 0.0% | **100.0%** |
| Burundi (`BI`) | Sub-Saharan Africa | 12 | 0.0% | **100.0%** |
| Sudan (`SD`) | Sub-Saharan Africa | 11 | 0.0% | **100.0%** |
| Haiti (`HT`) | Latin America & Caribbean | 11 | 0.0% | **100.0%** |

### Top Studied Cities vs. Megacity Epistemic Deserts (Pop >= 5M)
| Top Studied City | Papers | Pop (M) | Papers/1M | || Megacity Desert | Papers | Pop (M) | log2 Ratio |
|---|---:|---:|---:|---|---|---|---:|---:|---:|
| Beijing (CN) | 875 | 19.0 | 46.1 | | Baghdad (IQ) | 0 | 7.2 | -7.80 |
| Hong Kong (HK) | 610 | 7.4 | 82.5 | | Kinshasa (CD) | 3 | 16.0 | -7.28 |
| New York City (US) | 596 | 8.8 | 67.7 | | Abidjan (CI) | 5 | 6.3 | -4.65 |
| Shanghai (CN) | 566 | 24.9 | 22.8 | | Hefei (CN) | 9 | 9.5 | -4.33 |
| London (GB) | 518 | 9.0 | 57.8 | | Alexandria (EG) | 6 | 5.3 | -4.03 |
| Seoul (KR) | 470 | 10.3 | 45.4 | | Karachi (PK) | 14 | 11.6 | -3.95 |
| Singapore (SG) | 450 | 5.6 | 79.8 | | Ho Chi Minh City (VN) | 18 | 14.0 | -3.77 |
| Shenzhen (CN) | 418 | 17.5 | 23.9 | | Lahore (PK) | 16 | 13.0 | -3.76 |
| Barcelona (ES) | 385 | 1.7 | 228.3 | | Jinan (CN) | 11 | 8.4 | -3.75 |
| Chicago (US) | 341 | 2.7 | 128.0 | | Saint Petersburg (RU) | 10 | 5.4 | -3.58 |

### Origin → Target OD Gravity & Home-Bias Diagnostic
- **Home-country study share (group→country flows):** `52.0%` across `43,046` group→country paper mentions (`6,327` distinct origin–destination pairs).
- **Log-linear gravity OLS (`R² = 0.455`):**
  - Distance elasticity `β_dist = -0.194` (`t = -18.99`) — research attention decays significantly with geographic distance.
  - Domestic border premium `β_domestic = +2.675` (`t = +44.68`) — groups study their own country roughly **`14.5×`** more intensively than equidistant foreign countries.
  - Target population elasticity `β_pop = +0.178` (`t = +27.91`).

---

## Q5. Are OpenAlex Categories Robust & Comprehensive?

- **OpenAlex `primary_topic` coverage:** `99.9%` of canonical works carry an OpenAlex `primary_topic`.
- **Mapping tier breakdown:** `primary_topic`: 60,320 (80.2%), `secondary_topics`: 10,937 (14.5%), `default_planning`: 2,216 (2.9%), `subfield`: 1,018 (1.4%), `title_fallback`: 731 (1.0%)

### Corpus Distribution Across the 8 Thematic Pillars
| Thematic Pillar | Works | Corpus Share |
|---|---:|---:|
| Urban Economics & Housing (`urban_economics_housing`) | 8,111 | 10.8% |
| Human Mobility & Transport (`human_mobility_transport`) | 26,440 | 35.1% |
| Demography & Migration (`demography_migration`) | 8,641 | 11.5% |
| Spatial Complexity & Networks (`spatial_complexity_networks`) | 835 | 1.1% |
| GIScience, GeoAI & Remote Sensing (`gis_geoai_remote_sensing`) | 3,191 | 4.2% |
| Urban Planning & Sustainability (`urban_planning_sustainability`) | 14,453 | 19.2% |
| Urban Climate & Hazards (`climate_hazards_resilience`) | 5,874 | 7.8% |
| Spatial Inequality & Urban Health (`social_inequality_health`) | 7,677 | 10.2% |

### Thematic Specialization Separation (Balassa RCA Across Flagship Groups)
| Research Group | Works | Primary Theme | Top-2 Revealed Comparative Advantage (RCA) |
|---|---:|---|---|
| UCL CASA | 305 | **Mobility & Transport** | Complexity & Networks (2.36x), Planning & Sustainability (1.40x) |
| MPIDR Rostock | 1,294 | **Demography & Migration** | Inequality & Health (3.97x), Demography & Migration (3.78x) |
| CSH Vienna | 149 | **Urban Econ & Housing** | Complexity & Networks (4.84x), Urban Econ & Housing (1.49x) |
| MIT Senseable City | 216 | **Mobility & Transport** | GIS & GeoAI (1.53x), Mobility & Transport (1.33x) |
| Alan Turing Urban | 157 | **Mobility & Transport** | Complexity & Networks (4.02x), GIS & GeoAI (2.70x) |
| ETH Zurich IVT/IKG | 670 | **Mobility & Transport** | Mobility & Transport (2.13x), GIS & GeoAI (0.70x) |
| LSE Spatial / Cities | 194 | **Urban Econ & Housing** | Urban Econ & Housing (5.35x), Complexity & Networks (1.86x) |
| NYU C2SMART/Furman | 331 | **Mobility & Transport** | Mobility & Transport (1.86x), Inequality & Health (1.18x) |
| TU Delft Urban | 919 | **Mobility & Transport** | GIS & GeoAI (2.21x), Mobility & Transport (1.80x) |
| CED Barcelona | 717 | **Demography & Migration** | Demography & Migration (4.52x), Inequality & Health (2.83x) |

- **Conclusion on Q5:** OpenAlex topic/subfield taxonomy achieves near-complete coverage and cleanly separates specialist profiles (e.g., Demography vs. Spatial Complexity vs. Urban Economics vs. GIS/Mobility) via Revealed Comparative Advantage (`RCA > 1.5` = strong specialist). Key caveat: OpenAlex assigns one primary topic per work, so deeply interdisciplinary papers (e.g. urban climate + inequality) are assigned to their highest-scoring primary pillar.
