# Where Science Looks — Empirical Scientific Audit

> **Generated:** `2026-12-11 15:09 UTC`  
> **Domain:** Spatial Data Science, Urban Science, Demography & Human Mobility  
> **Date Span:** `2018-01-01` → `2026-12-11`  
> **Canonical Corpus:** `45,683` works (`42,051` peer-reviewed articles, `3,632` standalone preprints, `67` deduplicated preprint→journal pairs)

---

## Q1. Can We Cleanly Attribute Papers to Research Groups?

- **Registry size:** `65` verified research groups (`13` standalone institutes, `52` university labs/centers); `65` active in corpus (`0` with 0 matched works, `0` with `< 15` works).
- **Group-attributed canonical works:** `18,233` (`39.9%` of canonical corpus); `1,899` papers are co-authored across `>= 2` atlas groups.

### Attribution Method Breakdown (group-work links)
| Attribution Method | Group-Work Links | Share |
|---|---:|---:|
| `verified_pi` | 11,560 | 29.5% |
| `affiliation_parent_scoped` | 11,169 | 28.5% |
| `affiliation_strong` | 10,166 | 25.9% |
| `standalone_inst` | 6,356 | 16.2% |

### Top 10 Most Prolific Groups & Sample-Size Audit
| Group | Type | City (CC) | Works | Articles | Preprints | Median FWCI | PP(top 10%) |
|---|---|---|---:|---:|---:|---:|---:|
| INED Paris (`ined-paris`) | standalone_institute | Aubervilliers (FR) | 1,788 | 1,569 | 219 | 1.27 | 3.9% |
| MPIDR Rostock (`mpidr`) | standalone_institute | Rostock (DE) | 1,294 | 1,179 | 115 | 1.96 | 8.9% |
| HKU Urban Systems (`hku-usi`) | university_lab | Pok Fu Lam (HK) | 866 | 846 | 20 | 2.80 | 15.6% |
| TU Delft Urban (`tu-delft-urban`) | university_lab | Delft (NL) | 841 | 746 | 95 | 2.66 | 8.5% |
| CED Barcelona (`ced-barcelona`) | standalone_institute | Bellaterra (ES) | 714 | 672 | 42 | 1.48 | 5.5% |
| Géographie-cités / PSE (`cnrs-geocites`) | standalone_institute | Aubervilliers (FR) | 712 | 592 | 120 | 0.74 | 2.4% |
| NIDI The Hague (`nidi-hague`) | standalone_institute | The Hague (NL) | 712 | 596 | 116 | 2.21 | 7.5% |
| Wuhan LIESMARS (`wuhan-liesmars`) | university_lab | Wuhan (CN) | 665 | 645 | 20 | 2.33 | 11.6% |
| ETH Zurich IVT/MIE (`eth-ivt`) | university_lab | Zurich (CH) | 608 | 531 | 77 | 1.79 | 7.7% |
| CUHK ISEIS (`cuhk-iseis`) | university_lab | Hong Kong (HK) | 587 | 576 | 11 | 2.82 | 12.2% |

---

## Q2. Preprints vs. Peer-Reviewed Journal Articles (Zero Double-Counting)

| Category | Count | Share of Raw | Median FWCI (non-null n) |
|---|---:|---:|---:|
| Raw Works Downloaded | 45,750 | 100.0% | — |
| Peer-Reviewed Journal Articles (matured 2018–2025, used for FWCI/PP10) | 36,119 | 78.9% | 2.40 (n=36,119) |
| Peer-Reviewed Journal Articles (immature 2026, excluded from FWCI/PP10) | 5,871 | 12.8% | 0.00 (n=5,871, 53.1% zero) |
| Standalone Preprints & Repository Deposits (excluded from FWCI/PP10) | 3,632 | 7.9% | 0.00 (n=531) |
| Deduplicated Preprint → Journal Pairs | 67 | 0.1% | — |
| Other Canonical Types (chapters, datasets, etc.) | 0 | 0.0% | — |

- **Preprint-to-journal match rate:** `1.8%` of raw preprints/repository deposits matched a published journal article via normalized title + overlapping author surname (or identical arXiv ID) and were collapsed into the canonical journal record (`had_preprint = true`).
- **Preprint citation advantage diagnostic (matured 2018–2025 articles):** Published articles with a prior matched preprint have median FWCI = `2.99` (`n=44`) vs. `2.40` (`n=36,075`) for articles without a matched preprint in our corpus.
- **Methodological Safeguard (FWCI Purity):** `fwci_median` and `top10_share` strictly exclude all preprints, institutional repository deposits (HAL/KNAW/Zenodo/etc., median FWCI = `0.00`), and immature `2026` journal articles (>50% zero-citation lag and tiny-denominator 1-citation spikes). OpenAlex assigns `fwci=null` to `type=preprint` records and exhibits severe denominator distortion on non-peer-reviewed deposits.
- **Caveat:** OpenAlex does not index all SSRN/SocArXiv preprints or link renamed titles after peer review; our title+surname matcher prioritizes zero false merges over aggressive fuzzy merging.

---

## Q3. Are Standardized Multi-Criteria Group Indicators Robust & Discriminative?

We intentionally reject an arbitrary single composite "best lab" rank and instead compute **7 field-standardized, orthogonal dimensions** (with `n >= 5` gates, Wilson 95% CIs on `PP(top 10%)`, and Empirical Bayes shrinkage on 3-year momentum):

| Criterion | Active Groups | Min | P25 | Median | P75 | Max | IQR |
|---|---:|---:|---:|---:|---:|---:|---:|
| `fwci_median` | 65 | 0.71 | 1.91 | **2.53** | 2.95 | 5.22 | 1.04 |
| `top10_share` | 65 | 0.0 | 7.79 | **12.08** | 18.37 | 36.9 | 10.58 |
| `momentum_3y` | 65 | -25.96 | 6.86 | **22.1** | 41.73 | 90.17 | 34.87 |
| `open_science_rate` | 65 | 42.69 | 72.09 | **81.82** | 92.42 | 98.48 | 20.33 |
| `geo_breadth_countries` | 65 | 1.91 | 4.84 | **7.19** | 12.0 | 37.02 | 7.16 |
| `efficiency_per_author` | 65 | 1.52 | 2.85 | **4.26** | 5.44 | 9.87 | 2.59 |
| `collab_centrality` | 65 | 1.56 | 18.75 | **26.56** | 39.06 | 64.06 | 20.31 |

### Pairwise Spearman Rank Correlations (Orthogonality Check)
| Dimension A | Dimension B | Spearman ρ | N Groups |
|---|---|---:|---:|
| `fwci_median` | `top10_share` | 0.842 | 65 |
| `fwci_median` | `momentum_3y` | 0.174 | 65 |
| `fwci_median` | `open_science_rate` | 0.097 | 65 |
| `fwci_median` | `geo_breadth_countries` | 0.221 | 65 |
| `fwci_median` | `efficiency_per_author` | 0.311 | 65 |
| `fwci_median` | `collab_centrality` | 0.219 | 65 |
| `geo_breadth_countries` | `collab_centrality` | 0.157 | 65 |

- **Interpretation:** High correlation between `fwci_median` and `top10_share` validates convergent impact validity, while low/moderate correlations across `momentum_3y`, `open_science_rate`, `geo_breadth_countries`, `efficiency_per_author`, and `collab_centrality` confirm that these dimensions capture genuinely distinct facets of research excellence.

---

## Q4. Study-Region Geoparsing Reliability, Epistemic Deserts & OD Gravity

### Coverage & 100-Paper Stratified Audit Sample
- **Corpus geo-tagging coverage:** `21,950` / `45,683` canonical works (`48.0%`) extracted >= 1 empirical study country strictly from `title + abstract` (excluding all author affiliations); `9,005` works (`19.7%`) resolved to >= 1 specific global city.
- **Distinct places studied:** `189` / `218` countries and `333` major cities.
- **Stratified 100-paper audit file:** `data/atlas/geoparse_audit_sample_100.csv` (`n=100`: `85` tagged, `42` city-level, `44` title-confirmed, `68` high-confidence, `3` auto-flagged for manual review -> automated upper-bound precision `96.5%`).

### Sample Rows from Deterministic 100-Paper Geoparse Audit
| Stratum | Confidence | Extracted Places | Title & Evidence Snippet |
|---|---|---|---|
| `city_tagged` | `medium` | `IE:dublin` | Assessing modal tradeoffs and associated built environment characteristics using — *offs between transportation modes for commuters in the Dublin metropolitan area and employs ran* |
| `city_tagged` | `high` | `NL:amsterdam` | Integrating human perception in 3D city models and urban digital twins — *JSON dataset representing thousands of 3D buildings in Amsterdam, the Netherlands. To facilitat* |
| `city_tagged` | `high` | `CA:montreal` | Street review: A participatory AI-based framework for assessing streetscape incl — *I-based analysis to assess streetscape inclusivity. In Montréal, Canada, 28 residents participa* |
| `city_tagged` | `high` | `HK:hong-kong` | Jobs-housing balance and travel patterns among different occupations as revealed — *revealed by Hidden Markov mixture models: the case of Hong Kong* |
| `city_tagged` | `high` | `TR:istanbul` | Power dynamics in negotiated developer obligations: Evidence from Istanbul case — *ics in negotiated developer obligations: Evidence from Istanbul case* |
| `city_tagged` | `medium` | `CN:shanghai` | Novel Three-Stage Framework for Prioritizing and Selecting Feature Variables for — *is demonstrated and validated with data collected from Shanghai Metro Automatic Fare Collection* |
| `city_tagged` | `high` | `AU:sydney` | Accessory Dwelling Units and Incremental Urbanism: Becoming 'Urban' or just 'Int — *st 'urban'. This paper presents an analysis of ADUs in Sydney, Australia, where we identify a s* |
| `city_tagged` | `high` | `CN:shanghai` | Job-housing distance, neighborhood environment, and mental health in suburban Sh — *eighborhood environment, and mental health in suburban Shanghai: A gender difference perspectiv* |
| `city_tagged` | `high` | `NL:amsterdam` | Sensing the city: Experiences of loneliness among students in Amsterdam — *the city: Experiences of loneliness among students in Amsterdam* |
| `city_tagged` | `high` | `US:new-york-city` | (Community) garden in the city: Conspicuous labor and gentrification — *ring the historical context of the community garden in New York and Oakland California and posi* |

### Most Over-Studied Countries (Population-Normalized Attention)
| Country | Region | Papers | Weighted | Pop (M) | Ratio vs Pop | log2 Ratio | Local Auth % | Parachute % |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Hong Kong (`HK`) | East Asia & Pacific | 453 | 379.2 | 7.5 | 18.93x | **+4.21** | 75.9% | 24.1% |
| The Netherlands (`NL`) | Europe & Central Asia | 994 | 834.8 | 18.1 | 17.27x | **+4.10** | 87.9% | 12.1% |
| Finland (`FI`) | Europe & Central Asia | 352 | 265.6 | 5.6 | 17.61x | **+4.09** | 85.2% | 14.8% |
| Sweden (`SE`) | Europe & Central Asia | 643 | 480.3 | 10.6 | 16.96x | **+4.06** | 76.8% | 23.2% |
| Singapore (`SG`) | East Asia & Pacific | 241 | 196.7 | 6.1 | 12.04x | **+3.55** | 68.5% | 31.5% |
| Denmark (`DK`) | Europe & Central Asia | 268 | 192.8 | 6.0 | 12.01x | **+3.54** | 74.2% | 25.8% |
| Norway (`NO`) | Europe & Central Asia | 254 | 176.9 | 5.6 | 11.80x | **+3.52** | 74.4% | 25.6% |
| Switzerland (`CH`) | Europe & Central Asia | 336 | 266.9 | 9.1 | 10.99x | **+3.43** | 82.7% | 17.3% |
| Macao (`MO`) | East Asia & Pacific | 50 | 23.3 | 0.7 | 12.73x | **+3.35** | 16.0% | 84.0% |
| Australia (`AU`) | East Asia & Pacific | 823 | 708.4 | 27.6 | 9.60x | **+3.25** | 85.3% | 14.7% |

### Deepest Epistemic Deserts (Countries with Pop >= 20M, Population-Normalized)
| Country | Region | Papers | Pop (M) | Expected (Pop) | log2 Ratio | Local Auth % | Parachute % |
|---|---|---:|---:|---:|---:|---:|---:|
| Yemen (`YE`) | Middle East, North Africa, Afghanistan & Pakistan | 2 | 41.8 | 111.6 | **-6.07** | 50.0% | 50.0% |
| Angola (`AO`) | Sub-Saharan Africa | 6 | 39.0 | 104.3 | **-5.83** | 0.0% | 100.0% |
| Chad (`TD`) | Sub-Saharan Africa | 3 | 21.0 | 56.1 | **-5.41** | 0.0% | 100.0% |
| Uzbekistan (`UZ`) | Europe & Central Asia | 4 | 37.1 | 99.0 | **-5.05** | 50.0% | 50.0% |
| Democratic Republic of the Congo (`CD`) | Sub-Saharan Africa | 18 | 112.8 | 301.5 | **-4.93** | 16.7% | 83.3% |
| Sudan (`SD`) | Sub-Saharan Africa | 9 | 51.7 | 138.0 | **-4.43** | 0.0% | 100.0% |
| Iraq (`IQ`) | Middle East, North Africa, Afghanistan & Pakistan | 20 | 47.0 | 125.6 | **-4.02** | 5.0% | 95.0% |
| Afghanistan (`AF`) | Middle East, North Africa, Afghanistan & Pakistan | 22 | 43.8 | 117.1 | **-3.75** | 4.5% | 95.5% |
| Niger (`NE`) | Sub-Saharan Africa | 10 | 27.9 | 74.6 | **-3.64** | 20.0% | 80.0% |
| Algeria (`DZ`) | Middle East, North Africa, Afghanistan & Pakistan | 19 | 47.4 | 126.7 | **-3.63** | 36.8% | 63.2% |

### Highest Parachute-Science Share (Countries with >= 5 Papers)
| Country | Region | Papers | Local Auth % | Parachute % |
|---|---|---:|---:|---:|
| Cuba (`CU`) | Latin America & Caribbean | 18 | 0.0% | **100.0%** |
| Bolivia (`BO`) | Latin America & Caribbean | 13 | 0.0% | **100.0%** |
| El Salvador (`SV`) | Latin America & Caribbean | 13 | 0.0% | **100.0%** |
| North Korea (`KP`) | East Asia & Pacific | 11 | 0.0% | **100.0%** |
| Honduras (`HN`) | Latin America & Caribbean | 11 | 0.0% | **100.0%** |
| Haiti (`HT`) | Latin America & Caribbean | 10 | 0.0% | **100.0%** |
| Sudan (`SD`) | Sub-Saharan Africa | 9 | 0.0% | **100.0%** |
| Jamaica (`JM`) | Latin America & Caribbean | 9 | 0.0% | **100.0%** |
| Burundi (`BI`) | Sub-Saharan Africa | 8 | 0.0% | **100.0%** |
| Tajikistan (`TJ`) | Europe & Central Asia | 8 | 0.0% | **100.0%** |

### Top Studied Cities vs. Megacity Epistemic Deserts (Pop >= 5M)
| Top Studied City | Papers | Pop (M) | Papers/1M | || Megacity Desert | Papers | Pop (M) | log2 Ratio |
|---|---:|---:|---:|---|---|---|---:|---:|---:|
| Beijing (CN) | 470 | 19.0 | 24.8 | | Baghdad (IQ) | 0 | 7.2 | -7.03 |
| Hong Kong (HK) | 453 | 7.4 | 61.2 | | Kinshasa (CD) | 3 | 16.0 | -5.95 |
| New York City (US) | 397 | 8.8 | 45.1 | | Abidjan (CI) | 2 | 6.3 | -4.51 |
| London (GB) | 369 | 9.0 | 41.2 | | Jinan (CN) | 4 | 8.4 | -4.24 |
| Shanghai (CN) | 311 | 24.9 | 12.5 | | Hefei (CN) | 6 | 9.5 | -3.89 |
| Shenzhen (CN) | 256 | 17.5 | 14.6 | | Karachi (PK) | 11 | 11.6 | -3.61 |
| Paris (FR) | 248 | 2.1 | 116.0 | | Harbin (CN) | 8 | 10.0 | -3.49 |
| Toronto (CA) | 243 | 2.8 | 87.0 | | Alexandria (EG) | 5 | 5.3 | -3.40 |
| Singapore (SG) | 241 | 5.6 | 42.7 | | Lahore (PK) | 12 | 13.0 | -3.37 |
| Barcelona (ES) | 236 | 1.7 | 140.0 | | Shenyang (CN) | 8 | 9.1 | -3.35 |

### Origin → Target OD Gravity & Home-Bias Diagnostic
- **Home-country study share (group→country flows):** `42.4%` across `12,915` group→country paper mentions (`1,883` distinct origin–destination pairs).
- **Log-linear gravity OLS (`R² = 0.383`):**
  - Distance elasticity `β_dist = -0.240` (`t = -11.68`) — research attention decays significantly with geographic distance.
  - Domestic border premium `β_domestic = +2.430` (`t = +19.22`) — groups study their own country roughly **`11.3×`** more intensively than equidistant foreign countries.
  - Target population elasticity `β_pop = +0.188` (`t = +14.71`).

---

## Q5. Are OpenAlex Categories Robust & Comprehensive?

- **OpenAlex `primary_topic` coverage:** `99.9%` of canonical works carry an OpenAlex `primary_topic`.
- **Mapping tier breakdown:** `primary_topic`: 36,895 (80.8%), `secondary_topics`: 6,640 (14.5%), `default_planning`: 1,132 (2.5%), `title_fallback`: 595 (1.3%), `subfield`: 421 (0.9%)

### Corpus Distribution Across the 8 Thematic Pillars
| Thematic Pillar | Works | Corpus Share |
|---|---:|---:|
| Urban Economics & Housing (`urban_economics_housing`) | 6,026 | 13.2% |
| Human Mobility & Transport (`human_mobility_transport`) | 13,973 | 30.6% |
| Demography & Migration (`demography_migration`) | 6,184 | 13.5% |
| Spatial Complexity & Networks (`spatial_complexity_networks`) | 710 | 1.6% |
| GIScience, GeoAI & Remote Sensing (`gis_geoai_remote_sensing`) | 2,145 | 4.7% |
| Urban Planning & Sustainability (`urban_planning_sustainability`) | 8,695 | 19.0% |
| Urban Climate & Hazards (`climate_hazards_resilience`) | 3,496 | 7.7% |
| Spatial Inequality & Urban Health (`social_inequality_health`) | 4,454 | 9.7% |

### Thematic Specialization Separation (Balassa RCA Across Flagship Groups)
| Research Group | Works | Primary Theme | Top-2 Revealed Comparative Advantage (RCA) |
|---|---:|---|---|
| UCL CASA | 283 | **Mobility & Transport** | Complexity & Networks (1.59x), Mobility & Transport (1.38x) |
| MPIDR Rostock | 1,294 | **Demography & Migration** | Inequality & Health (4.06x), Demography & Migration (3.23x) |
| CSH Vienna | 245 | **Complexity & Networks** | Complexity & Networks (11.29x), Urban Econ & Housing (2.26x) |
| MIT Senseable City | 203 | **Mobility & Transport** | Mobility & Transport (1.55x), Planning & Sustainability (1.35x) |
| Alan Turing Urban | 154 | **Mobility & Transport** | Complexity & Networks (3.34x), GIS & GeoAI (1.66x) |
| ETH Zurich IVT/MIE | 608 | **Mobility & Transport** | Mobility & Transport (2.52x), GIS & GeoAI (0.70x) |
| LSE Spatial / Cities | 142 | **Urban Econ & Housing** | Urban Econ & Housing (4.38x), Planning & Sustainability (1.11x) |
| NYU CUSP | 211 | **Planning & Sustainability** | Complexity & Networks (6.71x), GIS & GeoAI (3.03x) |
| TU Delft Urban | 841 | **Mobility & Transport** | GIS & GeoAI (3.04x), Mobility & Transport (1.89x) |
| CED Barcelona | 714 | **Demography & Migration** | Demography & Migration (3.84x), Inequality & Health (2.94x) |

- **Conclusion on Q5:** OpenAlex topic/subfield taxonomy achieves near-complete coverage and cleanly separates specialist profiles (e.g., Demography vs. Spatial Complexity vs. Urban Economics vs. GIS/Mobility) via Revealed Comparative Advantage (`RCA > 1.5` = strong specialist). Key caveat: OpenAlex assigns one primary topic per work, so deeply interdisciplinary papers (e.g. urban climate + inequality) are assigned to their highest-scoring primary pillar.
