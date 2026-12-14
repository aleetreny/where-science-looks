# Where Science Looks

**Dónde mira la ciencia** · Spatial science, 2018–2026

An interactive atlas of who studies which places in spatial data science, urban science, demography and human mobility, and of the countries that research leaves out.

**[Open the atlas →](https://aleetreny.github.io/where-science-looks/)**

![The Places view: research attention per country compared with its population](docs/places.png)

## What you can see

The atlas has three views, all driven by one rotary dial on the left.

| View | Question it answers |
|---|---|
| **Groups** | Which countries does each of 266 research groups study, and who does it write with? |
| **Places** | Which countries get more or less research attention than their population, economy or area would suggest, and is that research written from inside or from abroad? |
| **Publications** | How much does each group, or the research on each country, publish month by month and year by year, and how has that changed? |

Every figure comes from 75,222 canonical works (69,215 peer-reviewed articles and 6,007 standalone preprints) published from 2018 to 2026 and indexed in [OpenAlex](https://openalex.org/).

<p>
  <img src="docs/groups.png" alt="The Groups view: countries a research group studies" width="49%">
  <img src="docs/publications.png" alt="The Publications view: monthly and yearly output" width="49%">
</p>

## How it is built

- **Groups.** 266 verified groups across 7 world regions. 42 independent institutes are matched by their [ROR](https://ror.org/) identifier. 224 university labs are matched by affiliation patterns scoped to their parent university and by 1,507 verified principal investigators (1,506 institution-verified).
- **Places.** Study locations are read from each paper's title and abstract, never from author affiliations. A stratified 100-paper audit puts the precision upper bound at 94.1 %. Attention is compared with World Bank population, GDP and land area.
- **Metrics.** Groups are compared on seven separate criteria, never one combined score: field-weighted citation impact, share in the most-cited 10 %, recent growth, open access, geographic spread, output per author and collaboration.
- **Updates.** A [GitHub Actions workflow](.github/workflows/deploy-pages.yml) refreshes the data on the 2nd of every month and redeploys the site.

The full method and its checks are in [EMPIRICAL_AUDIT.md](atlas_pipeline/EMPIRICAL_AUDIT.md) and [DOWNLOAD_REPORT.md](atlas_pipeline/DOWNLOAD_REPORT.md). The four derived tables can be downloaded as CSV from the site's *About* panel or from [`apps/atlas/public/data/downloads/`](apps/atlas/public/data/downloads/).

## Repository

| Path | Contents |
|---|---|
| [`apps/atlas/`](apps/atlas/) | The website: Vite, React and TypeScript, static, bilingual (ES/EN) |
| [`atlas_pipeline/`](atlas_pipeline/) | The Python pipeline that downloads, geoparses and measures the corpus |
| [`data/atlas/`](data/atlas/) | The verified group registry and geographic reference tables |

### Run the site

```bash
cd apps/atlas
npm ci
npm run dev      # local server
npm test         # unit tests
npm run build    # static build in apps/atlas/dist
```

### Rebuild the data

Requires Python 3.12 and a free [OpenAlex API key](https://openalex.org/settings/api).

```bash
python -m venv .venv && source .venv/bin/activate
pip install -e .
export OPENALEX_API_KEY="your-key"

python atlas_pipeline/01_build_registry.py
python atlas_pipeline/02_download_corpus.py
python atlas_pipeline/geo_gazetteer.py
python atlas_pipeline/03_geoparse.py
python atlas_pipeline/04_metrics_and_export.py
python atlas_pipeline/05_audit_questions.py
cp data/atlas/atlas-data.json apps/atlas/public/data/
cp data/atlas/downloads/*.csv apps/atlas/public/data/downloads/
```

## History

This repository started as *ScholarPulse*, an arXiv paper feed. That version is preserved under the tag [`legacy-2026-09`](https://github.com/aleetreny/where-science-looks/tree/legacy-2026-09).

## Citation and licence

**Alejandro Treny Ortega**, University College London ([ORCID 0009-0006-5270-0481](https://orcid.org/0009-0006-5270-0481)). See [CITATION.cff](CITATION.cff).

Code is under the [MIT licence](LICENSE). The registry, audit documents and derived tables are under CC BY 4.0. Sources: [OpenAlex](https://openalex.org/) (CC0), [ROR](https://ror.org/), the [World Bank](https://data.worldbank.org/) and [Natural Earth](https://www.naturalearthdata.com/).
