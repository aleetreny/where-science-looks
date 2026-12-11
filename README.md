# Where Science Looks — Spatial Science, 2018–2026

An interactive cartographic observatory of **Spatial Data Science, Urban Science, Demography, and Human Mobility** (`2018–2026`). Built around a tactile rotary wheel, an offline Natural Earth world map, multi-criteria research-group profiles, and an empirical atlas of **where science looks** versus where people live.

**[Open the interactive atlas](https://aleetreny.github.io/Scholar-Pulse/)** · **[Empirical Scientific Audit](atlas_pipeline/EMPIRICAL_AUDIT.md)** · **[Corpus Download & Registry Report](atlas_pipeline/DOWNLOAD_REPORT.md)**

> The previous arXiv paper-feed version of this repository (formerly ScholarPulse) is preserved untouched under the git tag [`legacy-2026-09`](../../tree/legacy-2026-09).

---

## What this atlas measures

Rather than producing an opaque composite university ranking or another generic paper feed, this atlas models the discipline as an auditable spatial graph:

$$\text{Research Group } g \text{ (City } A\text{)} \;\xrightarrow{\text{paper } p \text{ in month } t}\; \text{Studied Place } B \text{ (Country / City)}$$

1. **Groups Atlas (Rotary Wheel + Multi-Criteria Profiles):**
   - **65 verified global research groups** across 6 world regions (`13` standalone institutes resolved via ROR/OpenAlex + `52` university-embedded labs such as UCL CASA, Oxford LCDS/OII, LSE, Liverpool GDSL, MIT Senseable, NYU CUSP, UChicago CSDS, CSH Vienna, MPIDR, ETH Zurich IVT, TU Delft, CED Barcelona, NUS, HKU, etc., attributed via strictly parent-institution-scoped affiliation patterns + `353` verified PIs).
   - **7 orthogonal, field-standardized criteria** — intentionally **no single composite score**:
     - Median Field-Weighted Citation Impact (`FWCI`, strictly matured `2018–2025` peer-reviewed articles),
     - `PP(top 10%)` Leiden-style corpus share (with 95% Wilson CIs),
     - 3-year Empirical Bayes–shrunk momentum (`2024–2026` vs. `2021–2023`),
     - Open Access rate (`is_oa`) + explicit code/data indicator,
     - Effective geographic breadth (Hill `q=1` distinct countries studied),
     - Leiden-style fractional impact-weighted output per active core author,
     - Inter-group collaboration centrality (`586` verified inter-group edges).
   - **8 thematic specialization pillars** mapped from OpenAlex `primary_topic` (`99.9%` coverage) with Balassa Revealed Comparative Advantage (`RCA`).
2. **Where Science Looks (Epistemic Deserts & OD Arcs):**
   - Extracts empirical study locations strictly from `title + abstract` (never from author affiliations), masking `246` false-positive phrases (*Monte Carlo*, *Manhattan distance*, *Boston housing*, *Paris Agreement*, *Little India*, publisher imprints, and human-name collisions).
   - **Precision upper bound: `96.5%`** on a deterministic `n = 100` stratified audit sample (`48.0%` of canonical works country-tagged across `189` studied countries and `333` cities).
   - Normalizes spatial attention against World Bank **Population**, **GDP**, and **Land Area**, and decomposes every place into **Local Authorship vs. External / Parachute Share** with Origin → Destination arcs.
   - **Empirical OD gravity diagnostic (`1,883` group→country pairs, `R² = 0.383`):** research attention decays with distance (`β_dist = -0.240, t = -11.68`) and exhibits an **`11.35×` domestic border premium** (`β_domestic = +2.430, t = +19.22`; `42.4%` domestic share).
3. **Automated Monthly Pulse:**
   - Separates peer-reviewed journal articles (`42,051`) from standalone preprints & repository deposits (`3,632`), deduplicating preprint→journal pairs (`67` pairs) with zero double-counting.
   - Refreshed automatically on the 2nd of every month via [GitHub Actions](.github/workflows/deploy-pages.yml) using the repository's `OPENALEX_API_KEY` secret.

---

## Repository structure

| Path | Purpose |
|---|---|
| `apps/atlas/` | Static Vite + React 19 + TypeScript cartographic web application (rotary SVG wheel, WebAudio detent synthesizer, Natural Earth 110m map, bilingual ES/EN, downloadable CSVs) |
| `apps/atlas/public/data/` | Published `atlas-data.json` (`schema_version 2.1.0`) and 4 open CSV tables (`groups_profile.csv`, `places_attention.csv`, `od_flows.csv`, `monthly_pulse.csv`) |
| `atlas_pipeline/` | Reproducible Python pipeline: `01_build_registry.py`, `02_download_corpus.py`, `geo_gazetteer.py`, `03_geoparse.py`, `04_metrics_and_export.py`, `05_audit_questions.py` |
| `data/atlas/` | Versioned `registry_verified.json` and `geo_ref/` reference tables (raw corpora excluded from Git) |
| `atlas_pipeline/EMPIRICAL_AUDIT.md` | Full empirical audit answering attribution, preprint deduplication, metric orthogonality, geoparsing precision, OD gravity, and OpenAlex taxonomy robustness |

---

## Local development & reproduction

### Web atlas

```bash
cd apps/atlas
npm ci
npm test
npm run build
npm run dev
```

### Data pipeline (requires a free `OPENALEX_API_KEY` from [openalex.org/settings/api](https://openalex.org/settings/api))

```bash
export OPENALEX_API_KEY="your-key"
PYTHONPATH=. python atlas_pipeline/02_download_corpus.py
PYTHONPATH=. python atlas_pipeline/03_geoparse.py
PYTHONPATH=. python atlas_pipeline/04_metrics_and_export.py
PYTHONPATH=. python atlas_pipeline/05_audit_questions.py
```

---

## Author & licence

**Alejandro Treny Ortega** — University College London ([ORCID 0009-0006-5270-0481](https://orcid.org/0009-0006-5270-0481)).  
Code under MIT; curated registry tables, audit documentation, and derived CSV outputs under CC BY 4.0. Bibliographic metadata from [OpenAlex](https://openalex.org/) (CC0), institutional identifiers from [ROR](https://ror.org/), demographic/economic denominators from the [World Bank](https://data.worldbank.org/), and base cartography from [Natural Earth](https://www.naturalearthdata.com/).
