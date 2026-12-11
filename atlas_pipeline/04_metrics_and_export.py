#!/usr/bin/env python3
"""Step 4: Compute standardized multi-criteria metrics, Epistemic Deserts, OD flows, and export atlas JSON/CSV.

Inputs:
  - ``data/atlas/registry_verified.json``
  - ``data/atlas/works_raw.jsonl.gz``
  - ``data/atlas/works_geoparsed.jsonl.gz``
  - ``data/atlas/geo_ref/{countries,cities}.json``

Outputs:
  - ``data/atlas/atlas-data.json`` (compact frontend-ready payload, target < 4 MB)
  - ``data/atlas/works_canonical_summary.jsonl.gz`` (deduplicated canonical work index for Step 5 audit)
  - ``data/atlas/downloads/groups_profile.csv``
  - ``data/atlas/downloads/places_attention.csv``
  - ``data/atlas/downloads/od_flows.csv``
  - ``data/atlas/downloads/monthly_pulse.csv``

Usage:
    python atlas_pipeline/04_metrics_and_export.py [--data-dir PATH]
"""

from __future__ import annotations

import argparse
import csv
import gzip
import json
import logging
import math
import re
import unicodedata
from collections import Counter, defaultdict
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import numpy as np
from scipy.stats import rankdata

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("04_metrics_and_export")

REPO_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = REPO_ROOT / "data" / "atlas"

# ---------------------------------------------------------------------------
# 8 Intuitive Thematic Pillars mapped from OpenAlex Taxonomy
# ---------------------------------------------------------------------------
THEMES: list[dict[str, str]] = [
    {
        "id": "urban_economics_housing",
        "label": "Urban Economics & Housing",
        "short_label": "Urban Econ & Housing",
        "color": "#2563eb",
        "description": "Housing markets, real estate valuation, agglomeration economies, regional labor markets, and urban land rent.",
    },
    {
        "id": "human_mobility_transport",
        "label": "Human Mobility & Transport",
        "short_label": "Mobility & Transport",
        "color": "#0891b2",
        "description": "Commuting, transit networks, travel behavior, active mobility, accessibility, and human trajectory analysis.",
    },
    {
        "id": "demography_migration",
        "label": "Demography & Migration",
        "short_label": "Demography & Migration",
        "color": "#7c3aed",
        "description": "Mortality, fertility, population ageing, internal and international migration, and subnational population forecasting.",
    },
    {
        "id": "spatial_complexity_networks",
        "label": "Spatial Complexity & Networks",
        "short_label": "Complexity & Networks",
        "color": "#db2777",
        "description": "Urban scaling laws, complex spatial networks, street topology, self-organization, and computational social physics.",
    },
    {
        "id": "gis_geoai_remote_sensing",
        "label": "GIScience, GeoAI & Remote Sensing",
        "short_label": "GIS & GeoAI",
        "color": "#059669",
        "description": "Geographic information science, satellite remote sensing, spatial statistics, machine learning, and geospatial data.",
    },
    {
        "id": "urban_planning_sustainability",
        "label": "Urban Planning & Sustainability",
        "short_label": "Planning & Sustainability",
        "color": "#65a30d",
        "description": "Land-use planning, urban form, smart cities, governance, sustainable development, and green infrastructure.",
    },
    {
        "id": "climate_hazards_resilience",
        "label": "Urban Climate & Hazards",
        "short_label": "Climate & Hazards",
        "color": "#ea580c",
        "description": "Urban heat islands, flood exposure, natural hazards, climate adaptation, emissions, and territorial resilience.",
    },
    {
        "id": "social_inequality_health",
        "label": "Spatial Inequality & Urban Health",
        "short_label": "Inequality & Health",
        "color": "#dc2626",
        "description": "Residential segregation, gentrification, urban health disparities, environmental justice, and regional socioeconomic policy.",
    },
]

THEME_IDS = [t["id"] for t in THEMES]

# Ordered keyword rules evaluated first against OpenAlex primary_topic + topics + subfield,
# then title fallback only if OpenAlex topics give no match.
THEME_TAXONOMY_RULES: list[tuple[str, tuple[str, ...]]] = [
    (
        "demography_migration",
        (
            "demograph", "mortality", "fertility", "life expectancy", "longevity",
            "migration", "immigrant", "emigration", "refugee", "diaspora",
            "ageing", "aging", "birth rate", "population dynamics", "population projection",
            "population growth", "household structure", "marriage", "divorce", "kinship",
        ),
    ),
    (
        "human_mobility_transport",
        (
            "human mobility", "mobility", "transport", "transit", "commut",
            "traffic", "travel behavior", "travel demand", "cycling", "bicycle",
            "bike-shar", "pedestrian", "walkability", "autonomous vehicle", "ride-hailing",
            "ride-sourc", "micro-mobility", "aviation", "railway", "metro", "subway",
            "accessibility", "origin-destination", "trajectory", "trajectories",
            "location-based", "vehicle routing", "congestion",
        ),
    ),
    (
        "urban_economics_housing",
        (
            "housing", "real estate", "agglomeration", "urban economics", "regional economics",
            "regional science", "economic geography", "gentrification", "land value",
            "land market", "rent", "mortgage", "homeownership", "affordability",
            "airbnb", "short-term rental", "property price", "labor market", "labour market",
            "wage", "productivity", "innovation cluster", "industrial cluster", "trade",
            "regional growth", "spatial econometrics", "economics and econometrics",
        ),
    ),
    (
        "gis_geoai_remote_sensing",
        (
            "remote sensing", "geographic information", "gis", "geoai", "geospatial",
            "satellite", "nighttime light", "night-time light", "lidar", "street view",
            "street-view", "computer vision", "earth observation", "photogrammetry",
            "cartograph", "spatial statistics", "spatial interpolation", "kriging",
            "geographically weighted", "point cloud", "openstreetmap", "volunteered geographic",
            "land cover classification", "deep learning", "spatial data", "location intelligence",
        ),
    ),
    (
        "climate_hazards_resilience",
        (
            "heat island", "urban heat", "thermal comfort", "flood", "wildfire",
            "earthquake", "hurricane", "cyclone", "disaster", "hazard", "resilience",
            "climate change", "climate adaptation", "greenhouse gas", "carbon emission",
            "co2 emission", "air quality", "air pollution", "pm2.5", "urban climate",
            "sea level", "drought", "stormwater", "extreme weather", "global and planetary change",
        ),
    ),
    (
        "spatial_complexity_networks",
        (
            "complex network", "urban scaling", "scaling law", "statistical physics",
            "nonlinear physics", "network science", "spatial network", "street network",
            "fractal", "cellular automata", "agent-based", "self-organization",
            "entropy", "power law", "zipf", "gravity model", "radiation model",
            "information theory", "graph neural", "community detection", "epidemic",
            "contagion", "disease spread", "spreading", "computational social",
            "global urban networks", "physics",
        ),
    ),
    (
        "social_inequality_health",
        (
            "segregation", "inequality", "poverty", "deprivation", "slum", "informal settlement",
            "environmental justice", "social justice", "equity", "disparit", "crime",
            "policing", "public health", "urban health", "epidemiology", "mental health",
            "well-being", "wellbeing", "obesity", "covid-19", "pandemic", "food desert",
            "healthcare access", "social capital", "social cohesion", "racial", "ethnic",
            "housing insecurity", "eviction", "homelessness", "health (social science)",
        ),
    ),
    (
        "urban_planning_sustainability",
        (
            "urban planning", "land use", "land-use", "zoning", "smart city", "smart cities",
            "urban governance", "urban design", "urban morphology", "urban form",
            "urban sprawl", "compact city", "densification", "green space", "greenspace",
            "urban park", "urban forest", "ecosystem service", "sustainability",
            "sustainable urban", "circular economy", "infrastructure", "architecture",
            "built environment", "urban renewal", "regeneration", "urbanization",
            "urbanisation", "urban studies", "urban development", "geography, planning",
        ),
    ),
]

CRITERIA_METADATA: list[dict[str, Any]] = [
    {
        "id": "fwci_median",
        "label": "Field-Weighted Impact (Median FWCI)",
        "short_label": "Median FWCI",
        "unit": "ratio (1.0 = world avg)",
        "higher_is_better": True,
        "min_n": 5,
        "description": (
            "Median OpenAlex Field-Weighted Citation Impact across matured peer-reviewed journal "
            "articles (2018–2025; excludes preprints/repositories and immature 2026 works whose "
            "citation window is incomplete; 1.0 equals the global field-and-year average)."
        ),
    },
    {
        "id": "top10_share",
        "label": "Top 10% Corpus Impact Share (PP top 10%)",
        "short_label": "PP(top 10%)",
        "unit": "%",
        "higher_is_better": True,
        "min_n": 5,
        "description": (
            "Leiden Ranking-style share of a group's matured peer-reviewed articles (2018–2025) "
            "placing in the top 10% of within-year FWCI across the Spatial Science Atlas corpus, "
            "with 95% Wilson CI (preprints/repositories and immature 2026 articles excluded)."
        ),
    },
    {
        "id": "momentum_3y",
        "label": "3-Year Momentum (EB-Shrunk)",
        "short_label": "3Y Momentum",
        "unit": "% change",
        "higher_is_better": True,
        "min_n": 5,
        "description": (
            "Annualized output growth comparing 2024–2026 vs. 2021–2023, stabilized with "
            "Empirical Bayes shrinkage (prior k=6/yr) so small labs do not produce unstable ratios."
        ),
    },
    {
        "id": "open_science_rate",
        "label": "Open Science & Code Rate",
        "short_label": "Open Science",
        "unit": "%",
        "higher_is_better": True,
        "min_n": 5,
        "description": (
            "Share of canonical works that are Open Access (OpenAlex is_oa), tracked alongside "
            "explicit code/data repository disclosure (GitHub, Zenodo, OSF, Figshare, Dataverse)."
        ),
    },
    {
        "id": "geo_breadth_countries",
        "label": "Geographic Breadth (Effective Countries)",
        "short_label": "Geo Breadth",
        "unit": "effective countries (Hill q=1)",
        "higher_is_better": True,
        "min_n": 5,
        "description": (
            "Shannon-effective number of distinct countries empirically studied (exp of Shannon entropy), "
            "rewarding groups that study diverse global settings rather than a single home city."
        ),
    },
    {
        "id": "efficiency_per_author",
        "label": "Fractional Impact per Core Author",
        "short_label": "Impact / Author",
        "unit": "frac. FWCI / author",
        "higher_is_better": True,
        "min_n": 5,
        "description": (
            "Leiden-style fractional credit weighted by winsorized FWCI per active core author, "
            "preventing large institutes from mechanically dominating small high-impact labs."
        ),
    },
    {
        "id": "collab_centrality",
        "label": "Inter-Group Collaboration Centrality",
        "short_label": "Collab Centrality",
        "unit": "% of atlas groups",
        "higher_is_better": True,
        "min_n": 1,
        "description": (
            "Normalized degree centrality: share of all other atlas research groups with which "
            "this group has co-authored at least one canonical paper."
        ),
    },
]

CODE_DATA_RE = re.compile(
    r"(?:github\.com|gitlab\.com|zenodo\.org|osf\.io|figshare\.com|dataverse|"
    r"huggingface\.co|kaggle\.com|bitbucket\.org|"
    r"\b(?:code\s+(?:and\s+data\s+)?(?:is|are)\s+available|"
    r"replication\s+(?:code|data|package)|open[- ]source\s+(?:code|package|tool|library|software)|"
    r"publicly\s+available\s+(?:code|dataset|data)|data\s+and\s+code\s+available)\b)",
    re.IGNORECASE,
)

PREPRINT_HOSTS_RE = re.compile(
    r"\b(?:arxiv|socarxiv|osf preprints|ssrn|medrxiv|biorxiv|eartharxiv|engrxiv|preprints\.org|research square)\b",
    re.IGNORECASE,
)

ARXIV_ID_RE = re.compile(r"(?:arxiv\.org/(?:abs|pdf)/|10\.48550/arxiv\.)(\d{4}\.\d{4,5})", re.IGNORECASE)


def normalize_title(title: str | None) -> str:
    if not title:
        return ""
    norm = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode("ascii").lower()
    norm = re.sub(r"<[^>]+>", " ", norm)
    norm = re.sub(r"[^a-z0-9]+", " ", norm).strip()
    return norm


def extract_author_surnames(work: dict[str, Any]) -> set[str]:
    surnames: set[str] = set()
    for au in work.get("authorships") or []:
        name = ((au.get("author") or {}).get("display_name") or au.get("raw_author_name") or "").strip()
        if not name:
            continue
        norm = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii").lower()
        parts = [p for p in re.split(r"[\s,.\-]+", norm) if p]
        if parts:
            surnames.add(parts[-1])
    return surnames


def extract_arxiv_id(work: dict[str, Any]) -> str | None:
    candidates: list[str] = []
    if work.get("doi"):
        candidates.append(str(work["doi"]))
    pl = work.get("primary_location") or {}
    for k in ("landing_page_url", "pdf_url"):
        if pl.get(k):
            candidates.append(str(pl[k]))
    for loc in work.get("locations") or []:
        for k in ("landing_page_url", "pdf_url"):
            if loc.get(k):
                candidates.append(str(loc[k]))
    for txt in candidates:
        m = ARXIV_ID_RE.search(txt)
        if m:
            return m.group(1)
    return None


FWCI_MAX_MATURE_YEAR = 2025  # Exclude immature 2026 citation year from FWCI & PP(top 10%)


def classify_work_kind(work: dict[str, Any]) -> str:
    """Return 'preprint', 'article', or 'other'.

    Harmonized with Step 2 (`02_download_corpus.py`):
      - Explicit `type == 'preprint'` -> 'preprint'
      - Verified journal source (`source.type == 'journal'`) -> 'article' (even if OpenAlex
        retained a legacy SSRN/arXiv DOI)
      - Repository deposits (`source.type == 'repository'`, e.g. HAL, KNAW, Zenodo, Figshare,
        arXiv, SocArXiv, OSF, RePEc — excluding peer-reviewed DOAJ/DROPS) -> 'preprint'
      - Preprint-server DOIs when source is not a journal -> 'preprint'
      - Remaining `article` / `review` -> 'article'
    """
    wtype = (work.get("type") or "").lower().strip()
    doi = (work.get("doi") or "").lower()
    pl = work.get("primary_location") or {}
    source = pl.get("source") or {}
    source_name = (source.get("display_name") or "").strip()
    source_name_l = source_name.lower()
    source_type = (source.get("type") or "").lower()

    if wtype == "preprint":
        return "preprint"
    if source_type == "journal":
        return "article"
    if source_type == "repository":
        # DOAJ (journal directory) and DROPS (Dagstuhl peer-reviewed conference proceedings)
        # are peer-reviewed venues; institutional/preprint repositories are unrefereed deposits.
        if "doaj" in source_name_l or "drops" in source_name_l:
            return "article"
        return "preprint"
    if (
        "10.48550/arxiv" in doi
        or "10.31235/osf.io" in doi
        or "10.2139/ssrn" in doi
        or "10.1101/" in doi
    ):
        return "preprint"
    if PREPRINT_HOSTS_RE.search(source_name):
        return "preprint"
    if wtype in {"article", "review"}:
        return "article"
    return "other"


def extract_work_groups(
    work: dict[str, Any],
    registry_groups: list[dict[str, Any]],
) -> tuple[list[str], dict[str, list[str]]]:
    """Extract (group_ids, group_id -> attribution_methods) flexibly from works_raw record."""
    methods_by_group: dict[str, list[str]] = defaultdict(list)

    # Support common schema conventions from 02_download_corpus.py
    raw_attr = work.get("group_attributions") or work.get("attribution_methods")
    if isinstance(raw_attr, dict):
        for gid, m in raw_attr.items():
            if isinstance(m, list):
                methods_by_group[str(gid)].extend(str(x) for x in m)
            elif m:
                methods_by_group[str(gid)].append(str(m))
    elif isinstance(raw_attr, list):
        for item in raw_attr:
            if isinstance(item, dict) and item.get("group_id"):
                gid = str(item["group_id"])
                meth = item.get("method") or item.get("methods") or "unspecified"
                if isinstance(meth, list):
                    methods_by_group[gid].extend(str(x) for x in meth)
                else:
                    methods_by_group[gid].append(str(meth))

    raw_gids = work.get("group_ids") or work.get("matched_groups") or []
    if isinstance(raw_gids, list):
        for g in raw_gids:
            if isinstance(g, dict) and "group_id" in g:
                gid = str(g["group_id"])
                ms = g.get("match_methods") or g.get("methods")
                if isinstance(ms, list) and ms:
                    methods_by_group[gid].extend(str(x) for x in ms)
                elif gid not in methods_by_group:
                    methods_by_group[gid].append("pipeline_tag")
            else:
                gid = str(g)
                if gid and gid not in methods_by_group:
                    methods_by_group[gid].append("pipeline_tag")

    # Fallback ONLY when the work record literally lacks precomputed group attribution fields
    # (never override an intentional empty `matched_groups: []` from Step 2's strict scoping!)
    has_precomputed_field = (
        "matched_groups" in work
        or "group_ids" in work
        or "group_attributions" in work
        or "attribution_methods" in work
    )
    if not methods_by_group and not has_precomputed_field and registry_groups:
        inst_ids: set[str] = set()
        author_ids: set[str] = set()
        raw_affs: list[str] = []
        for au in work.get("authorships") or []:
            aid = ((au.get("author") or {}).get("id") or "").rsplit("/", 1)[-1]
            if aid:
                author_ids.add(aid)
            for inst in au.get("institutions") or []:
                iid = (inst.get("id") or "").rsplit("/", 1)[-1]
                if iid:
                    inst_ids.add(iid)
            for s in au.get("raw_affiliation_strings") or []:
                if s:
                    raw_affs.append(s.lower())

        aff_blob = " | ".join(raw_affs)
        for g in registry_groups:
            gid = g["group_id"]
            if g.get("openalex_inst_id") and g["openalex_inst_id"] in inst_ids:
                methods_by_group[gid].append("inst_ror")
            pi_ids = {a.get("author_id") for a in g.get("verified_authors") or [] if a.get("author_id")}
            if pi_ids & author_ids:
                methods_by_group[gid].append("pi_author")
            for pat in g.get("strong_patterns") or []:
                if pat and pat.lower() in aff_blob:
                    methods_by_group[gid].append("affiliation_regex")
                    break

    clean_methods = {gid: sorted(set(ms)) for gid, ms in methods_by_group.items()}
    return sorted(clean_methods.keys()), clean_methods


def classify_theme(work: dict[str, Any]) -> tuple[str, str, bool]:
    """Map OpenAlex primary_topic/topics/subfield into one of our 8 themes.

    Returns ``(theme_id, source_tier, has_openalex_primary_topic)``.
    ``source_tier`` is one of ``'primary_topic'``, ``'secondary_topics'``, ``'subfield'``,
    ``'title_fallback'``, ``'default_planning'``.
    """
    pt = work.get("primary_topic") or {}
    has_pt = bool(pt.get("display_name"))

    pt_text = " ".join(
        filter(
            None,
            [
                pt.get("display_name"),
                (pt.get("subfield") or {}).get("display_name"),
            ],
        )
    ).lower()

    if pt_text:
        for theme_id, keywords in THEME_TAXONOMY_RULES:
            if any(kw in pt_text for kw in keywords):
                return theme_id, "primary_topic", has_pt

    # Check all OpenAlex topics (top 3 topics)
    topics_text = " ".join(
        filter(
            None,
            [
                t.get("display_name")
                for t in (work.get("topics") or [])
                if isinstance(t, dict)
            ]
            + [
                ((t.get("subfield") or {}).get("display_name"))
                for t in (work.get("topics") or [])
                if isinstance(t, dict)
            ],
        )
    ).lower()
    if topics_text:
        for theme_id, keywords in THEME_TAXONOMY_RULES:
            if any(kw in topics_text for kw in keywords):
                return theme_id, "secondary_topics", has_pt

    # Fallback: title text
    title_l = (work.get("title") or "").lower()
    if title_l:
        for theme_id, keywords in THEME_TAXONOMY_RULES:
            if any(kw in title_l for kw in keywords):
                return theme_id, "title_fallback", has_pt

    # Broad field fallback
    field_name = ((pt.get("field") or {}).get("display_name") or "").lower()
    if "econom" in field_name:
        return "urban_economics_housing", "subfield", has_pt
    if "computer" in field_name or "earth" in field_name:
        return "gis_geoai_remote_sensing", "subfield", has_pt
    if "environment" in field_name:
        return "climate_hazards_resilience", "subfield", has_pt
    if "medicine" in field_name or "health" in field_name:
        return "social_inequality_health", "subfield", has_pt
    if "physics" in field_name or "math" in field_name:
        return "spatial_complexity_networks", "subfield", has_pt

    return "urban_planning_sustainability", "default_planning", has_pt


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two coordinates in kilometers."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dl / 2.0) ** 2
    return round(2.0 * r * math.asin(min(1.0, math.sqrt(a))), 1)


def wilson_ci(successes: int, total: int, z: float = 1.96) -> tuple[float, float]:
    """Return 95% Wilson score confidence interval (as percentages 0..100)."""
    if total <= 0:
        return (0.0, 0.0)
    p = successes / total
    denom = 1.0 + (z * z) / total
    center = (p + (z * z) / (2.0 * total)) / denom
    half = (z * math.sqrt((p * (1.0 - p) + (z * z) / (4.0 * total)) / total)) / denom
    return (round(max(0.0, center - half) * 100.0, 2), round(min(1.0, center + half) * 100.0, 2))


def trimmed_mean(values: list[float], trim_frac: float = 0.10) -> float | None:
    if not values:
        return None
    arr = sorted(values)
    k = int(len(arr) * trim_frac)
    trimmed = arr[k : len(arr) - k] if len(arr) > 2 * k else arr
    return round(float(np.mean(trimmed)), 3)


def extract_author_countries(work: dict[str, Any]) -> set[str]:
    countries: set[str] = set()
    for au in work.get("authorships") or []:
        for cc in au.get("countries") or []:
            if cc and len(str(cc)) == 2:
                countries.add(str(cc).upper())
        for inst in au.get("institutions") or []:
            cc = inst.get("country_code")
            if cc and len(str(cc)) == 2:
                countries.add(str(cc).upper())
    return countries


def compute_fractional_group_credit(
    work: dict[str, Any],
    group_id: str,
    group_spec: dict[str, Any],
    n_matched_groups: int,
) -> tuple[float, set[str]]:
    """Compute Leiden-style fractional credit for group_id on work and return matched author IDs."""
    authorships = work.get("authorships") or []
    n_authors = len(authorships)
    if n_authors == 0:
        return 1.0 / max(1, n_matched_groups), set()

    pi_ids = {a.get("author_id") for a in group_spec.get("verified_authors") or [] if a.get("author_id")}
    standalone_inst = group_spec.get("openalex_inst_id")
    parent_inst = group_spec.get("parent_inst_id")
    strong_pats = [p.lower() for p in (group_spec.get("strong_patterns") or []) if p]
    parent_pats = [p.lower() for p in (group_spec.get("parent_scoped_patterns") or []) if p]

    matched_author_indices = 0
    matched_aids: set[str] = set()

    for au in authorships:
        aid = ((au.get("author") or {}).get("id") or "").rsplit("/", 1)[-1]
        inst_ids = {
            (inst.get("id") or "").rsplit("/", 1)[-1]
            for inst in (au.get("institutions") or [])
            if inst.get("id")
        }
        aff_str = " | ".join(s.lower() for s in (au.get("raw_affiliation_strings") or []) if s)

        is_univ = group_spec.get("entity_type") != "standalone_institute" and bool(parent_inst)
        inst_name_norm = normalize_title(group_spec.get("institution_name"))
        has_parent = (
            (bool(parent_inst) and parent_inst in inst_ids)
            or (bool(standalone_inst) and standalone_inst in inst_ids)
            or (bool(aff_str) and bool(inst_name_norm) and inst_name_norm in normalize_title(aff_str))
        )
        hit = False
        if aid and aid in pi_ids and (has_parent or len(inst_ids) == 0):
            hit = True
        elif standalone_inst and standalone_inst in inst_ids:
            hit = True
        elif ((not is_univ) or (parent_inst in inst_ids)) and any(p in aff_str for p in strong_pats):
            hit = True
        elif parent_inst and parent_inst in inst_ids and any(p in aff_str for p in parent_pats):
            hit = True

        if hit:
            matched_author_indices += 1
            if aid:
                matched_aids.add(aid)

    if matched_author_indices > 0:
        return matched_author_indices / n_authors, matched_aids
    return 1.0 / max(1, n_matched_groups), matched_aids


def reconstruct_abstract_snippet(work: dict[str, Any]) -> str:
    raw = work.get("abstract")
    if isinstance(raw, str) and raw:
        return raw
    inv = work.get("abstract_inverted_index")
    if not isinstance(inv, dict) or not inv:
        return ""
    # Fast scan of keys (for code/data regex, joining keys + reconstructed string is safe)
    max_pos = max((max(v) for v in inv.values() if v), default=-1)
    if max_pos < 0:
        return ""
    tokens = [""] * (max_pos + 1)
    for w, poss in inv.items():
        for p in poss:
            if 0 <= p <= max_pos:
                tokens[p] = w
    return " ".join(t for t in tokens if t)


def deduplicate_preprints(
    works: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Deduplicate preprint->journal pairs without double-counting; return canonical works & stats."""
    articles: list[dict[str, Any]] = []
    preprints: list[dict[str, Any]] = []
    others: list[dict[str, Any]] = []

    for w in works:
        kind = w["_kind"]
        if kind == "article":
            articles.append(w)
        elif kind == "preprint":
            preprints.append(w)
        else:
            others.append(w)

    # Index published journal articles by normalized title and arXiv ID
    articles_by_title: dict[str, list[dict[str, Any]]] = defaultdict(list)
    articles_by_arxiv: dict[str, dict[str, Any]] = {}
    for a in articles:
        nt = a["_norm_title"]
        if len(nt) >= 18:
            articles_by_title[nt].append(a)
        ax = a["_arxiv_id"]
        if ax and ax not in articles_by_arxiv:
            articles_by_arxiv[ax] = a

    deduped_pairs = 0
    standalone_preprints: list[dict[str, Any]] = []
    pair_examples: list[dict[str, Any]] = []

    for p in preprints:
        matched_article: dict[str, Any] | None = None
        match_reason = ""

        # 1. Match by arXiv ID
        if p["_arxiv_id"] and p["_arxiv_id"] in articles_by_arxiv:
            matched_article = articles_by_arxiv[p["_arxiv_id"]]
            match_reason = "arxiv_id"
        else:
            # 2. Match by normalized title + overlapping author surname
            nt = p["_norm_title"]
            if len(nt) >= 18 and nt in articles_by_title:
                p_surnames = p["_surnames"]
                for cand in articles_by_title[nt]:
                    c_surnames = cand["_surnames"]
                    if (not p_surnames or not c_surnames) or (p_surnames & c_surnames):
                        matched_article = cand
                        match_reason = "title_and_author"
                        break

        if matched_article is not None:
            deduped_pairs += 1
            matched_article["_had_preprint"] = True
            matched_article["_deduped_preprint_id"] = p["id"]
            # Merge group attributions & code signal & geo if published record lacked abstract/geo
            for gid, ms in p["_group_methods"].items():
                existing = set(matched_article["_group_methods"].get(gid, []))
                existing.update(ms)
                matched_article["_group_methods"][gid] = sorted(existing)
            matched_article["_group_ids"] = sorted(matched_article["_group_methods"].keys())
            if p["_has_code_data"]:
                matched_article["_has_code_data"] = True
            if not matched_article["_study_countries"] and p["_study_countries"]:
                matched_article["_study_countries"] = list(p["_study_countries"])
                matched_article["_study_cities"] = list(p["_study_cities"])
                matched_article["_geo_scope"] = p["_geo_scope"]
                matched_article["_geo_confidence"] = p["_geo_confidence"]
            if len(pair_examples) < 10:
                pair_examples.append(
                    {
                        "preprint_id": p["id"],
                        "article_id": matched_article["id"],
                        "title": (matched_article.get("title") or "")[:140],
                        "match_reason": match_reason,
                        "preprint_year": p.get("publication_year"),
                        "article_year": matched_article.get("publication_year"),
                    }
                )
        else:
            standalone_preprints.append(p)

    # Also deduplicate duplicate published records sharing exact same DOI (rare OpenAlex artifact)
    canonical_all: list[dict[str, Any]] = []
    seen_dois: set[str] = set()
    dup_doi_count = 0
    for w in articles + standalone_preprints + others:
        doi = (w.get("doi") or "").strip().lower()
        if doi and doi in seen_dois:
            dup_doi_count += 1
            continue
        if doi:
            seen_dois.add(doi)
        canonical_all.append(w)

    stats = {
        "raw_works_total": len(works),
        "published_articles": sum(1 for w in canonical_all if w["_kind"] == "article"),
        "standalone_preprints": sum(1 for w in canonical_all if w["_kind"] == "preprint"),
        "other_works": sum(1 for w in canonical_all if w["_kind"] == "other"),
        "deduplicated_preprint_pairs": deduped_pairs,
        "deduplicated_same_doi": dup_doi_count,
        "canonical_works_total": len(canonical_all),
        "preprint_pair_examples": pair_examples,
    }
    return canonical_all, stats


def run_metrics_and_export(data_dir: Path = DATA_DIR) -> dict[str, Any]:
    registry_path = data_dir / "registry_verified.json"
    works_path = data_dir / "works_raw.jsonl.gz"
    geo_path = data_dir / "works_geoparsed.jsonl.gz"
    geo_ref_dir = data_dir / "geo_ref"

    registry = json.loads(registry_path.read_text(encoding="utf-8"))
    registry_groups: list[dict[str, Any]] = registry.get("groups", [])
    groups_by_id = {g["group_id"]: g for g in registry_groups}

    countries_ref: list[dict[str, Any]] = json.loads(
        (geo_ref_dir / "countries.json").read_text(encoding="utf-8")
    )
    cities_ref: list[dict[str, Any]] = json.loads(
        (geo_ref_dir / "cities.json").read_text(encoding="utf-8")
    )
    countries_by_iso2 = {c["iso2"]: c for c in countries_ref}
    cities_by_id = {c["city_id"]: c for c in cities_ref}

    # Load geoparsed outputs indexed by work id
    geo_by_id: dict[str, dict[str, Any]] = {}
    geo_opener = gzip.open if str(geo_path).endswith(".gz") else open
    with geo_opener(geo_path, "rt", encoding="utf-8") as gfh:
        for line in gfh:
            line = line.strip()
            if not line:
                continue
            rec = json.loads(line)
            geo_by_id[rec["id"]] = rec
    logger.info("Loaded %d geoparsed work records.", len(geo_by_id))

    # Load raw works & annotate
    raw_works: list[dict[str, Any]] = []
    seen_work_ids: set[str] = set()
    works_opener = gzip.open if str(works_path).endswith(".gz") else open
    with works_opener(works_path, "rt", encoding="utf-8") as wfh:
        for line in wfh:
            line = line.strip()
            if not line:
                continue
            w = json.loads(line)
            wid = w.get("id")
            if not wid or wid in seen_work_ids:
                continue
            seen_work_ids.add(wid)

            gids, gmethods = extract_work_groups(w, registry_groups)
            theme_id, theme_tier, has_pt = classify_theme(w)
            geo = geo_by_id.get(wid, {})
            abs_text = reconstruct_abstract_snippet(w)
            has_code = bool(CODE_DATA_RE.search(f"{w.get('title') or ''} {abs_text}"))

            w["_kind"] = classify_work_kind(w)
            w["_norm_title"] = normalize_title(w.get("title"))
            w["_surnames"] = extract_author_surnames(w)
            w["_arxiv_id"] = extract_arxiv_id(w)
            w["_group_ids"] = gids
            w["_group_methods"] = gmethods
            w["_theme_id"] = theme_id
            w["_theme_tier"] = theme_tier
            w["_has_primary_topic"] = has_pt
            w["_has_code_data"] = has_code
            w["_is_oa"] = bool((w.get("open_access") or {}).get("is_oa"))
            w["_author_countries"] = extract_author_countries(w)
            w["_study_countries"] = list(geo.get("study_countries") or [])
            w["_study_cities"] = list(geo.get("study_cities") or [])
            w["_geo_scope"] = geo.get("geo_scope", "unspecified")
            w["_geo_confidence"] = geo.get("geo_confidence", "none")
            w["_had_preprint"] = False
            w["_deduped_preprint_id"] = None
            raw_works.append(w)

    logger.info("Loaded %d unique raw works.", len(raw_works))

    # 1. Deduplicate preprint -> journal pairs
    canonical_works, dedup_stats = deduplicate_preprints(raw_works)
    logger.info("Deduplication stats: %s", json.dumps({k: v for k, v in dedup_stats.items() if k != "preprint_pair_examples"}))

    # Determine corpus date span & partial-year exposure for momentum
    pub_dates = [
        str(w.get("publication_date"))
        for w in canonical_works
        if w.get("publication_date") and len(str(w.get("publication_date"))) >= 7
    ]
    max_pub_date = max(pub_dates) if pub_dates else "2026-12-01"
    min_pub_date = min(pub_dates) if pub_dates else "2018-01-01"

    # Compute exact year exposure for 2024-2026 window
    try:
        max_dt = datetime.strptime(max_pub_date[:10], "%Y-%m-%d")
        recent_years = max(0.25, (max_dt - datetime(2024, 1, 1)).days / 365.25)
    except ValueError:
        recent_years = 2.5
    prior_years = 3.0  # 2021-01-01 to 2023-12-31

    # 2. Compute within-year 90th-percentile FWCI threshold across matured peer-reviewed articles
    #    Strictly exclude preprints/repositories AND immature 2026 articles (53% zero-FWCI lag)
    fwci_by_year: dict[int, list[float]] = defaultdict(list)
    immature_2026_fwci: list[float] = []
    preprint_nonnull_fwci: list[float] = []
    for w in canonical_works:
        yr = w.get("publication_year")
        fv = w.get("fwci")
        if w["_kind"] == "article" and fv is not None and isinstance(yr, int):
            if yr <= FWCI_MAX_MATURE_YEAR:
                fwci_by_year[yr].append(float(fv))
            else:
                immature_2026_fwci.append(float(fv))
        elif w["_kind"] == "preprint" and fv is not None:
            preprint_nonnull_fwci.append(float(fv))

    all_article_fwci = [v for vals in fwci_by_year.values() for v in vals]
    global_p90 = float(np.percentile(all_article_fwci, 90)) if all_article_fwci else 2.0
    p90_by_year: dict[int, float] = {}
    for yr, vals in fwci_by_year.items():
        p90_by_year[yr] = float(np.percentile(vals, 90)) if len(vals) >= 20 else global_p90

    # Corpus-wide thematic baseline for RCA
    corpus_theme_counts = Counter(w["_theme_id"] for w in canonical_works)
    corpus_total = max(1, len(canonical_works))
    corpus_theme_shares = {tid: corpus_theme_counts[tid] / corpus_total for tid in THEME_IDS}

    # Corpus-wide momentum baseline (for Empirical Bayes prior)
    corpus_recent = sum(
        1 for w in canonical_works if isinstance(w.get("publication_year"), int) and 2024 <= w["publication_year"] <= 2026
    )
    corpus_prior = sum(
        1 for w in canonical_works if isinstance(w.get("publication_year"), int) and 2021 <= w["publication_year"] <= 2023
    )
    corpus_momentum_ratio = (
        (corpus_recent / recent_years) / (corpus_prior / prior_years)
        if corpus_prior > 0
        else 1.0
    )

    # 3. Aggregate per-group statistics, collaboration edges, places, OD flows, monthly pulse
    group_works: dict[str, list[dict[str, Any]]] = defaultdict(list)
    group_attr_method_counts: dict[str, Counter[str]] = defaultdict(Counter)
    edge_shared: Counter[tuple[str, str]] = Counter()
    edge_themes: dict[tuple[str, str], Counter[str]] = defaultdict(Counter)

    # Places & OD accumulators
    country_paper_count: Counter[str] = Counter()
    country_weighted: defaultdict[str, float] = defaultdict(float)
    country_local_count: Counter[str] = Counter()
    country_themes: dict[str, Counter[str]] = defaultdict(Counter)
    country_groups: dict[str, Counter[str]] = defaultdict(Counter)

    city_paper_count: Counter[str] = Counter()
    city_weighted: defaultdict[str, float] = defaultdict(float)
    city_local_count: Counter[str] = Counter()
    city_themes: dict[str, Counter[str]] = defaultdict(Counter)
    city_groups: dict[str, Counter[str]] = defaultdict(Counter)

    od_group_country: Counter[tuple[str, str]] = Counter()
    od_group_country_w: defaultdict[tuple[str, str], float] = defaultdict(float)
    od_group_country_themes: dict[tuple[str, str], Counter[str]] = defaultdict(Counter)
    od_group_city: Counter[tuple[str, str]] = Counter()
    od_country_country: Counter[tuple[str, str]] = Counter()

    monthly_buckets: dict[str, dict[str, Any]] = {}

    # Per-entity publication history (corpus, each group, each studied country):
    # monthly [articles, preprints] and yearly [works, preprints, open access, themes...]
    theme_index = {tid: i for i, tid in enumerate(THEME_IDS)}
    hist_monthly: dict[str, dict[str, list[int]]] = defaultdict(dict)
    hist_yearly: dict[str, dict[str, list[int]]] = defaultdict(dict)

    def _hist_add(key: str, ym: str, yr: str, w: dict[str, Any]) -> None:
        m = hist_monthly[key].setdefault(ym, [0, 0])
        y = hist_yearly[key].setdefault(yr, [0, 0, 0] + [0] * len(THEME_IDS))
        y[0] += 1
        if w["_kind"] == "article":
            m[0] += 1
        elif w["_kind"] == "preprint":
            m[1] += 1
            y[1] += 1
        if w["_is_oa"]:
            y[2] += 1
        ti = theme_index.get(w["_theme_id"])
        if ti is not None:
            y[3 + ti] += 1

    for w in canonical_works:
        gids = [g for g in w["_group_ids"] if g in groups_by_id]
        for gid in gids:
            group_works[gid].append(w)
            for meth in w["_group_methods"].get(gid, []):
                group_attr_method_counts[gid][meth] += 1

        # Inter-group collaboration edges
        if len(gids) >= 2:
            for i in range(len(gids)):
                for j in range(i + 1, len(gids)):
                    pair = (gids[i], gids[j]) if gids[i] < gids[j] else (gids[j], gids[i])
                    edge_shared[pair] += 1
                    edge_themes[pair][w["_theme_id"]] += 1

        # Places & OD
        sc = [c for c in w["_study_countries"] if c in countries_by_iso2]
        sc_cities = [cid for cid in w["_study_cities"] if cid in cities_by_id]
        au_countries = w["_author_countries"]
        # Also include atlas group countries in author countries if authorships lacked country_code
        for gid in gids:
            gcc = (groups_by_id[gid].get("country_code") or "").upper()
            if gcc:
                au_countries = au_countries | {gcc}

        if sc:
            w_frac = 1.0 / len(sc)
            for iso2 in sc:
                country_paper_count[iso2] += 1
                country_weighted[iso2] += w_frac
                if iso2 in au_countries:
                    country_local_count[iso2] += 1
                country_themes[iso2][w["_theme_id"]] += 1
                for gid in gids:
                    country_groups[iso2][gid] += 1
                    od_group_country[(gid, iso2)] += 1
                    od_group_country_w[(gid, iso2)] += w_frac
                    od_group_country_themes[(gid, iso2)][w["_theme_id"]] += 1
                for orig_cc in au_countries:
                    if orig_cc in countries_by_iso2:
                        od_country_country[(orig_cc, iso2)] += 1

        if sc_cities:
            c_frac = 1.0 / len(sc_cities)
            for cid in sc_cities:
                city_paper_count[cid] += 1
                city_weighted[cid] += c_frac
                c_iso2 = cities_by_id[cid]["country_iso2"]
                if c_iso2 in au_countries:
                    city_local_count[cid] += 1
                city_themes[cid][w["_theme_id"]] += 1
                for gid in gids:
                    city_groups[cid][gid] += 1
                    od_group_city[(gid, cid)] += 1

        # Monthly Pulse
        pdate = str(w.get("publication_date") or "")
        if len(pdate) >= 7 and pdate[:4].isdigit():
            ym = pdate[:7]
            yr_num = int(pdate[:4])
            if 2018 <= yr_num <= 2026:
                b = monthly_buckets.get(ym)
                if b is None:
                    b = {
                        "month": ym,
                        "total_works": 0,
                        "articles": 0,
                        "preprints": 0,
                        "oa_works": 0,
                        "code_data_works": 0,
                        "geo_tagged_works": 0,
                        "themes": {tid: 0 for tid in THEME_IDS},
                    }
                    monthly_buckets[ym] = b
                b["total_works"] += 1
                if w["_kind"] == "article":
                    b["articles"] += 1
                elif w["_kind"] == "preprint":
                    b["preprints"] += 1
                if w["_is_oa"]:
                    b["oa_works"] += 1
                if w["_has_code_data"]:
                    b["code_data_works"] += 1
                if sc:
                    b["geo_tagged_works"] += 1
                b["themes"][w["_theme_id"]] += 1
                yr_key = pdate[:4]
                _hist_add("all", ym, yr_key, w)
                for gid in gids:
                    _hist_add(f"g:{gid}", ym, yr_key, w)
                for iso2 in set(sc):
                    _hist_add(f"c:{iso2}", ym, yr_key, w)

    # 4. Build per-group standardized multi-criteria profiles
    active_group_ids = [g["group_id"] for g in registry_groups if len(group_works.get(g["group_id"], [])) > 0]
    n_active_groups = max(1, len(active_group_ids))

    # Precompute collaboration partners per group
    partners_by_group: dict[str, set[str]] = defaultdict(set)
    intergroup_papers_by_group: Counter[str] = Counter()
    for (g1, g2), cnt in edge_shared.items():
        partners_by_group[g1].add(g2)
        partners_by_group[g2].add(g1)
        intergroup_papers_by_group[g1] += cnt
        intergroup_papers_by_group[g2] += cnt

    eb_k = 6.0  # Empirical Bayes shrinkage prior strength (annualized papers)
    group_profiles: list[dict[str, Any]] = []

    for g in registry_groups:
        gid = g["group_id"]
        gworks = group_works.get(gid, [])
        n_total = len(gworks)
        articles_g = [w for w in gworks if w["_kind"] == "article"]
        preprints_g = [w for w in gworks if w["_kind"] == "preprint"]
        n_articles = len(articles_g)
        n_preprints = len(preprints_g)
        had_preprint_count = sum(1 for w in articles_g if w["_had_preprint"])

        # Criterion 1 & 2: FWCI & PP(top 10%) strictly on matured peer-reviewed articles (<= 2025)
        fwci_vals: list[float] = []
        top10_hits = 0
        for w in articles_g:
            fv = w.get("fwci")
            yr = w.get("publication_year")
            if fv is not None and isinstance(yr, int) and yr <= FWCI_MAX_MATURE_YEAR:
                fv_f = float(fv)
                fwci_vals.append(fv_f)
                if fv_f >= p90_by_year.get(yr, global_p90):
                    top10_hits += 1

        n_fwci = len(fwci_vals)
        fwci_median = round(float(np.median(fwci_vals)), 3) if n_fwci >= 5 else None
        fwci_trimmed = trimmed_mean(fwci_vals, 0.10) if n_fwci >= 5 else None
        if n_fwci >= 5:
            top10_share = round((top10_hits / n_fwci) * 100.0, 2)
            top10_ci_low, top10_ci_high = wilson_ci(top10_hits, n_fwci)
        else:
            top10_share, top10_ci_low, top10_ci_high = None, None, None

        # Criterion 3: 3-Year Momentum (EB-shrunk)
        n_recent = sum(
            1 for w in gworks if isinstance(w.get("publication_year"), int) and 2024 <= w["publication_year"] <= 2026
        )
        n_prior = sum(
            1 for w in gworks if isinstance(w.get("publication_year"), int) and 2021 <= w["publication_year"] <= 2023
        )
        if n_total >= 5:
            r_recent = n_recent / recent_years
            r_prior = n_prior / prior_years
            eb_ratio = (r_recent + eb_k * corpus_momentum_ratio) / (r_prior + eb_k)
            momentum_3y = round((eb_ratio - 1.0) * 100.0, 2)
        else:
            momentum_3y = None

        # Criterion 4: Open Science & Code/Data Rate
        oa_count = sum(1 for w in gworks if w["_is_oa"])
        code_count = sum(1 for w in gworks if w["_has_code_data"])
        oa_rate = round((oa_count / n_total) * 100.0, 2) if n_total >= 5 else None
        code_data_rate = round((code_count / n_total) * 100.0, 2) if n_total >= 5 else None
        open_science_rate = oa_rate  # Primary transparent metric is OA%; code_data_rate stored explicitly

        # Criterion 5: Geographic Breadth (Hill q=1 effective countries)
        g_country_counts: Counter[str] = Counter()
        g_city_counts: Counter[str] = Counter()
        geo_tagged_n = 0
        domestic_n = 0
        home_cc = (g.get("country_code") or "").upper()
        for w in gworks:
            sc = [c for c in w["_study_countries"] if c in countries_by_iso2]
            if sc:
                geo_tagged_n += 1
                if home_cc and home_cc in sc:
                    domestic_n += 1
                for c in sc:
                    g_country_counts[c] += 1
            for cid in w["_study_cities"]:
                if cid in cities_by_id:
                    g_city_counts[cid] += 1

        if geo_tagged_n >= 5 and g_country_counts:
            tot_m = sum(g_country_counts.values())
            entropy = -sum((v / tot_m) * math.log(v / tot_m) for v in g_country_counts.values() if v > 0)
            geo_breadth = round(math.exp(entropy), 2)
            domestic_share = round((domestic_n / geo_tagged_n) * 100.0, 2)
        else:
            geo_breadth = None
            domestic_share = round((domestic_n / geo_tagged_n) * 100.0, 2) if geo_tagged_n > 0 else None

        # Criterion 6: Efficiency per Core Author (Leiden fractional FWCI-weighted output)
        frac_works = 0.0
        frac_fwci_sum = 0.0
        matched_author_ids: set[str] = set()
        for w in gworks:
            n_g = max(1, len([x for x in w["_group_ids"] if x in groups_by_id]))
            frac, aids = compute_fractional_group_credit(w, gid, g, n_g)
            frac_works += frac
            matched_author_ids.update(aids)
            yr = w.get("publication_year")
            if (
                w["_kind"] == "article"
                and w.get("fwci") is not None
                and isinstance(yr, int)
                and yr <= FWCI_MAX_MATURE_YEAR
            ):
                frac_fwci_sum += frac * min(float(w["fwci"]), 25.0)
            else:
                # Neutral 1.0 weight for immature 2026 articles, preprints, and null-FWCI works
                frac_fwci_sum += frac * 1.0

        n_verified_pis = len(g.get("verified_authors") or [])
        active_core_authors = max(3, n_verified_pis, len(matched_author_ids))
        efficiency_per_author = round(frac_fwci_sum / active_core_authors, 2) if n_total >= 5 else None

        # Criterion 7: Inter-Group Collaboration Centrality
        collab_partners = len(partners_by_group.get(gid, set()))
        collab_centrality = round((collab_partners / max(1, n_active_groups - 1)) * 100.0, 2)

        # Thematic specialization vector & Balassa RCA
        g_theme_counts = Counter(w["_theme_id"] for w in gworks)
        theme_shares: dict[str, float] = {}
        theme_rca: dict[str, float] = {}
        for tid in THEME_IDS:
            share = (g_theme_counts[tid] / n_total) if n_total > 0 else 0.0
            theme_shares[tid] = round(share, 4)
            base = corpus_theme_shares.get(tid, 0.0)
            theme_rca[tid] = round(share / base, 3) if (base > 0 and n_total >= 5) else 0.0

        # Primary theme: balance volume dominance with Balassa RCA specialization so rare
        # themes cannot hijack flagship demography/mobility institutes (e.g. MPIDR, INED, WorldPop)
        primary_theme = "urban_planning_sustainability"
        if n_total > 0:
            top_share_tid = max(THEME_IDS, key=lambda t: theme_shares[t])
            if n_total >= 5 and theme_shares[top_share_tid] >= 0.38 and theme_rca[top_share_tid] >= 1.25:
                primary_theme = top_share_tid
            else:
                eligible = [tid for tid in THEME_IDS if theme_shares[tid] >= 0.15 and theme_rca[tid] >= 1.0]
                if eligible and n_total >= 5:
                    primary_theme = max(
                        eligible,
                        key=lambda t: (theme_shares[t] * (theme_rca[t] ** 0.75), theme_shares[t]),
                    )
                else:
                    primary_theme = top_share_tid

        # Representative top 5 high-impact recent papers for group drawer UI
        top_papers_sorted = sorted(
            gworks,
            key=lambda w: (
                w["_kind"] == "article",
                float(w.get("fwci") or 0.0),
                int(w.get("cited_by_count") or 0),
            ),
            reverse=True,
        )[:5]
        def _paper_meta(w: dict[str, Any]) -> dict[str, Any]:
            auths = [
                ((au.get("author") or {}).get("display_name") or "").strip()
                for au in (w.get("authorships") or [])[:3]
            ]
            auths = [a for a in auths if a]
            authors_label = (
                f"{auths[0]} et al."
                if len(w.get("authorships") or []) > 2 and auths
                else ", ".join(auths) or "—"
            )
            venue = (((w.get("primary_location") or {}).get("source") or {}).get("display_name") or "").strip()
            if not venue:
                venue = "Preprint" if w["_kind"] == "preprint" else "OpenAlex"
            pdate = str(w.get("publication_date") or f"{w.get('publication_year') or 2026}-01-01")[:10]
            return {
                "id": w["id"],
                "title": (w.get("title") or "")[:180],
                "year": w.get("publication_year"),
                "date": pdate,
                "month": pdate[:7],
                "venue": venue[:90],
                "authors_label": authors_label[:80],
                "kind": w["_kind"],
                "fwci": round(float(w["fwci"]), 2) if w.get("fwci") is not None else None,
                "cited_by_count": int(w.get("cited_by_count") or 0),
                "doi": w.get("doi"),
                "theme": w["_theme_id"],
                "study_countries": w["_study_countries"][:5],
                "study_cities": w["_study_cities"][:4],
                "is_oa": w["_is_oa"],
                "has_code": w["_has_code_data"],
            }

        top_papers = [_paper_meta(w) for w in top_papers_sorted]

        # Recent 2025-2026 papers for this group (for live Monthly Pulse & Dossier)
        recent_gworks = sorted(
            [w for w in gworks if (w.get("publication_date") or "") >= "2025-01-01"],
            key=lambda w: (str(w.get("publication_date") or ""), float(w.get("fwci") or 0.0)),
            reverse=True,
        )[:6]
        recent_papers_group = [_paper_meta(w) for w in recent_gworks]
        recent_90d_count = sum(
            1 for w in gworks if str(w.get("publication_date") or "") >= "2026-09-01"
        )

        yearly_counts = Counter(
            w.get("publication_year")
            for w in gworks
            if isinstance(w.get("publication_year"), int) and 2018 <= w["publication_year"] <= 2026
        )

        group_profiles.append(
            {
                "group_id": gid,
                "name": g.get("name"),
                "short_name": g.get("short_name"),
                "institution_name": g.get("institution_name"),
                "entity_type": g.get("entity_type"),
                "region": g.get("region"),
                "city": g.get("city"),
                "country_code": home_cc,
                "lat": g.get("lat"),
                "lon": g.get("lon"),
                "ror": g.get("ror"),
                "subfields": g.get("subfields", []),
                "monthly_papers": recent_90d_count,
                "counts": {
                    "total_works": n_total,
                    "articles": n_articles,
                    "standalone_preprints": n_preprints,
                    "articles_with_prior_preprint": had_preprint_count,
                    "n_fwci": n_fwci,
                    "works_2021_2023": n_prior,
                    "works_2024_2026": n_recent,
                    "geo_tagged_works": geo_tagged_n,
                    "distinct_countries_studied": len(g_country_counts),
                    "distinct_cities_studied": len(g_city_counts),
                    "fractional_works": round(frac_works, 2),
                    "active_core_authors": active_core_authors,
                    "verified_pis": n_verified_pis,
                    "collab_partners": collab_partners,
                    "intergroup_papers": intergroup_papers_by_group.get(gid, 0),
                },
                "metrics": {
                    "fwci_median": fwci_median,
                    "fwci_trimmed_mean": fwci_trimmed,
                    "top10_share": top10_share,
                    "top10_ci_low": top10_ci_low,
                    "top10_ci_high": top10_ci_high,
                    "momentum_3y": momentum_3y,
                    "open_science_rate": open_science_rate,
                    "code_data_rate": code_data_rate,
                    "geo_breadth_countries": geo_breadth,
                    "domestic_study_share": domestic_share,
                    "efficiency_per_author": efficiency_per_author,
                    "collab_centrality": collab_centrality,
                },
                "percentiles": {},  # Filled below
                "primary_theme": primary_theme,
                "theme_shares": theme_shares,
                "theme_rca": theme_rca,
                "top_studied_countries": [
                    {"iso2": iso2, "count": cnt}
                    for iso2, cnt in g_country_counts.most_common(8)
                ],
                "top_studied_cities": [
                    {
                        "city_id": cid,
                        "name": cities_by_id[cid]["name"],
                        "count": cnt,
                    }
                    for cid, cnt in g_city_counts.most_common(8)
                ],
                "yearly_counts": {str(yr): yearly_counts.get(yr, 0) for yr in range(2018, 2027)},
                "attribution_methods": dict(group_attr_method_counts.get(gid, {})),
                "top_papers": top_papers,
                "recent_papers": recent_papers_group,
            }
        )

    # Compute within-atlas percentile ranks (0..100) for each standardized criterion
    metric_keys = [c["id"] for c in CRITERIA_METADATA]
    for mk in metric_keys:
        valid_idxs = [i for i, gp in enumerate(group_profiles) if gp["metrics"].get(mk) is not None]
        if len(valid_idxs) >= 2:
            vals = [float(group_profiles[i]["metrics"][mk]) for i in valid_idxs]
            ranks = rankdata(vals, method="average")
            for idx, rk in zip(valid_idxs, ranks, strict=True):
                pct = round(((rk - 1.0) / (len(valid_idxs) - 1.0)) * 100.0, 1)
                group_profiles[idx]["percentiles"][mk] = pct
        for gp in group_profiles:
            if mk not in gp["percentiles"]:
                gp["percentiles"][mk] = None

    group_profiles.sort(key=lambda g: (-g["counts"]["total_works"], g["group_id"]))

    # 5. Build Epistemic Deserts tables (Countries & Major Cities)
    total_country_w = sum(country_weighted.values())
    total_pop = sum(c["population"] for c in countries_ref if c.get("population") and c["population"] > 0)
    total_gdp = sum(c["gdp_usd"] for c in countries_ref if c.get("gdp_usd") and c["gdp_usd"] > 0)
    total_area = sum(c["area_km2"] for c in countries_ref if c.get("area_km2") and c["area_km2"] > 0)

    places_countries: list[dict[str, Any]] = []
    for c in countries_ref:
        iso2 = c["iso2"]
        cnt = int(country_paper_count.get(iso2, 0))
        w_cnt = round(float(country_weighted.get(iso2, 0.0)), 3)
        actual_share = (w_cnt / total_country_w) if total_country_w > 0 else 0.0

        pop = c.get("population") or 0
        gdp = c.get("gdp_usd")
        area = c.get("area_km2")

        def _attention(
            denom: float | None,
            denom_total: float,
            w_val: float = w_cnt,
            act_share: float = actual_share,
        ) -> tuple[float | None, float | None, float | None]:
            if not denom or denom <= 0 or denom_total <= 0 or total_country_w <= 0:
                return None, None, None
            share = denom / denom_total
            expected = share * total_country_w
            ratio = act_share / share if share > 0 else None
            # Laplace-smoothed log2 ratio so zero-paper deserts have finite interpretable negative scores
            log2_r = math.log2((w_val + 0.5) / (expected + 0.5))
            return round(expected, 2), (round(ratio, 3) if ratio is not None else None), round(log2_r, 3)

        exp_pop, ratio_pop, log2_pop = _attention(float(pop) if pop else None, float(total_pop))
        exp_gdp, ratio_gdp, log2_gdp = _attention(float(gdp) if gdp else None, float(total_gdp))
        exp_area, ratio_area, log2_area = _attention(float(area) if area else None, float(total_area))

        local_n = int(country_local_count.get(iso2, 0))
        local_share = round((local_n / cnt) * 100.0, 2) if cnt > 0 else None
        parachute_share = round(100.0 - local_share, 2) if local_share is not None else None

        places_countries.append(
            {
                "iso2": iso2,
                "iso3": c["iso3"],
                "name": c["name"],
                "region": c["region"],
                "income_level": c.get("income_level", "Unknown"),
                "lat": c["lat"],
                "lon": c["lon"],
                "population": pop,
                "gdp_usd": gdp,
                "area_km2": area,
                "paper_count": cnt,
                "weighted_papers": w_cnt,
                "expected_pop": exp_pop,
                "attention_ratio_pop": ratio_pop,
                "log2_ratio_pop": log2_pop,
                "expected_gdp": exp_gdp,
                "attention_ratio_gdp": ratio_gdp,
                "log2_ratio_gdp": log2_gdp,
                "expected_area": exp_area,
                "attention_ratio_area": ratio_area,
                "log2_ratio_area": log2_area,
                "local_papers": local_n,
                "local_authorship_share": local_share,
                "parachute_share": parachute_share,
                "top_groups": [
                    {"group_id": gid, "count": gcnt}
                    for gid, gcnt in country_groups[iso2].most_common(5)
                ],
                "top_themes": [
                    {"theme": tid, "count": tcnt}
                    for tid, tcnt in country_themes[iso2].most_common(3)
                ],
            }
        )

    places_countries.sort(key=lambda x: (-x["paper_count"], -(x["population"] or 0)))

    # City-level Epistemic Deserts
    total_city_w = sum(city_weighted.values())
    total_city_pop = sum(c["population"] for c in cities_ref if c.get("population") and c["population"] > 0)

    places_cities: list[dict[str, Any]] = []
    for c in cities_ref:
        cid = c["city_id"]
        cnt = int(city_paper_count.get(cid, 0))
        pop = int(c.get("population") or 0)
        # Keep all studied cities plus major unstudied megacities (>= 2M pop) to expose urban deserts
        if cnt == 0 and pop < 2_000_000:
            continue
        w_cnt = round(float(city_weighted.get(cid, 0.0)), 3)
        pop_share = (pop / total_city_pop) if (pop > 0 and total_city_pop > 0) else 0.0
        expected_pop = pop_share * total_city_w if total_city_w > 0 else 0.0
        ratio_pop = ((w_cnt / total_city_w) / pop_share) if (total_city_w > 0 and pop_share > 0) else None
        log2_pop = math.log2((w_cnt + 0.5) / (expected_pop + 0.5)) if total_city_w > 0 else None
        per_m = round((cnt / (pop / 1_000_000.0)), 2) if pop > 0 else None

        local_n = int(city_local_count.get(cid, 0))
        local_share = round((local_n / cnt) * 100.0, 2) if cnt > 0 else None
        parachute_share = round(100.0 - local_share, 2) if local_share is not None else None

        places_cities.append(
            {
                "city_id": cid,
                "name": c["name"],
                "country_iso2": c["country_iso2"],
                "country_name": c["country_name"],
                "region": c["region"],
                "lat": c["lat"],
                "lon": c["lon"],
                "population": pop,
                "paper_count": cnt,
                "weighted_papers": w_cnt,
                "papers_per_million_pop": per_m,
                "expected_pop": round(expected_pop, 2),
                "attention_ratio_pop": round(ratio_pop, 3) if ratio_pop is not None else None,
                "log2_ratio_pop": round(log2_pop, 3) if log2_pop is not None else None,
                "local_papers": local_n,
                "local_authorship_share": local_share,
                "parachute_share": parachute_share,
                "top_groups": [
                    {"group_id": gid, "count": gcnt}
                    for gid, gcnt in city_groups[cid].most_common(5)
                ],
                "top_themes": [
                    {"theme": tid, "count": tcnt}
                    for tid, tcnt in city_themes[cid].most_common(3)
                ],
            }
        )

    places_cities.sort(key=lambda x: (-x["paper_count"], -x["population"]))

    # 6. Origin -> Target OD Flows
    group_to_country_flows: list[dict[str, Any]] = []
    for (gid, iso2), cnt in od_group_country.most_common():
        g = groups_by_id[gid]
        tc = countries_by_iso2[iso2]
        dist = (
            haversine_km(float(g["lat"]), float(g["lon"]), float(tc["lat"]), float(tc["lon"]))
            if g.get("lat") is not None and g.get("lon") is not None
            else None
        )
        top_th = od_group_country_themes[(gid, iso2)].most_common(1)
        group_to_country_flows.append(
            {
                "origin_group_id": gid,
                "origin_country": (g.get("country_code") or "").upper(),
                "origin_lat": g.get("lat"),
                "origin_lon": g.get("lon"),
                "target_country": iso2,
                "target_name": tc["name"],
                "target_lat": tc["lat"],
                "target_lon": tc["lon"],
                "count": cnt,
                "weighted_count": round(od_group_country_w[(gid, iso2)], 3),
                "is_domestic": ((g.get("country_code") or "").upper() == iso2),
                "distance_km": dist,
                "top_theme": top_th[0][0] if top_th else None,
            }
        )

    group_to_city_flows: list[dict[str, Any]] = []
    for (gid, cid), cnt in od_group_city.most_common(2500):
        g = groups_by_id[gid]
        tc = cities_by_id[cid]
        dist = (
            haversine_km(float(g["lat"]), float(g["lon"]), float(tc["lat"]), float(tc["lon"]))
            if g.get("lat") is not None and g.get("lon") is not None
            else None
        )
        group_to_city_flows.append(
            {
                "origin_group_id": gid,
                "origin_country": (g.get("country_code") or "").upper(),
                "target_city_id": cid,
                "target_city_name": tc["name"],
                "target_country": tc["country_iso2"],
                "target_lat": tc["lat"],
                "target_lon": tc["lon"],
                "count": cnt,
                "is_domestic": ((g.get("country_code") or "").upper() == tc["country_iso2"]),
                "distance_km": dist,
            }
        )

    country_to_country_flows: list[dict[str, Any]] = []
    for (orig_cc, targ_cc), cnt in od_country_country.most_common():
        if cnt < 2 and len(od_country_country) > 1500:
            continue
        oc = countries_by_iso2[orig_cc]
        tc = countries_by_iso2[targ_cc]
        dist = haversine_km(float(oc["lat"]), float(oc["lon"]), float(tc["lat"]), float(tc["lon"]))
        country_to_country_flows.append(
            {
                "origin_country": orig_cc,
                "origin_name": oc["name"],
                "target_country": targ_cc,
                "target_name": tc["name"],
                "count": cnt,
                "is_domestic": (orig_cc == targ_cc),
                "distance_km": dist,
            }
        )

    # 7. Collaboration network edges
    group_edges: list[dict[str, Any]] = []
    for (g1, g2), cnt in edge_shared.most_common():
        n1 = len(group_works.get(g1, []))
        n2 = len(group_works.get(g2, []))
        jaccard = round(cnt / max(1, n1 + n2 - cnt), 4)
        top_t = [t for t, _ in edge_themes[(g1, g2)].most_common(2)]
        group_edges.append(
            {
                "source": g1,
                "target": g2,
                "shared_papers": cnt,
                "jaccard": jaccard,
                "top_themes": top_t,
            }
        )

    # 8. Monthly Pulse sorted chronologically
    monthly_pulse = [monthly_buckets[m] for m in sorted(monthly_buckets.keys())]

    # 8b. Compact publication history per entity for the Publications view
    recent_months = sorted(monthly_buckets.keys())[-12:]
    history_years = [str(y) for y in range(2018, 2027)]

    def _history_entry(key: str) -> dict[str, Any]:
        months = hist_monthly.get(key, {})
        years = hist_yearly.get(key, {})
        return {
            "m": [months.get(ym, [0, 0]) for ym in recent_months],
            "y": [years.get(yr, [0, 0, 0] + [0] * len(THEME_IDS)) for yr in history_years],
        }

    publication_history = {
        "months": recent_months,
        "years": history_years,
        "year_fields": ["works", "preprints", "open_access", *THEME_IDS],
        "corpus": _history_entry("all"),
        "groups": {gid: _history_entry(f"g:{gid}") for gid in group_works},
        "countries": {
            key[2:]: _history_entry(key) for key in hist_yearly if key.startswith("c:")
        },
    }

    # 9. Compute live empirical audit diagnostics (geoparsing sample, OD gravity OLS, FWCI maturity)
    geo_tagged_canonical = sum(1 for w in canonical_works if w["_study_countries"])
    city_tagged_canonical = sum(1 for w in canonical_works if w["_study_cities"])
    pt_covered = sum(1 for w in canonical_works if w["_has_primary_topic"])

    # 9a. Live geoparse audit summary from geoparse_audit_sample_100.json
    audit_sample_path = data_dir / "geoparse_audit_sample_100.json"
    audit_sample: list[dict[str, Any]] = (
        json.loads(audit_sample_path.read_text(encoding="utf-8"))
        if audit_sample_path.exists()
        else []
    )
    n_sample = len(audit_sample)
    n_sample_tagged = sum(1 for r in audit_sample if r.get("study_countries"))
    n_sample_city = sum(1 for r in audit_sample if r.get("study_cities"))
    n_sample_title = sum(
        1 for r in audit_sample if any(m.get("field") == "title" for m in (r.get("mentions") or []))
    )
    n_sample_high = sum(1 for r in audit_sample if r.get("geo_confidence") == "high")
    n_sample_low = sum(1 for r in audit_sample if r.get("geo_confidence") == "low")
    suspect_audit_tokens = {
        "Jordan", "Georgia", "Turkey", "China", "Chile", "Reading", "Bath", "Nice",
        "Orange", "Mobile", "Normal", "Split", "Victoria", "Washington", "Cambridge",
        "Oxford", "London", "Paris", "Birmingham", "Portland", "Santiago", "Valencia",
    }
    flagged_suspect_n = 0
    for r in audit_sample:
        row_flagged = False
        for m in r.get("mentions") or []:
            surf = m.get("surface", "")
            snip = (m.get("snippet") or "").lower()
            if any(k in snip for k in ("university", "institute", "et al.", "press", "theorem", "matrix")):
                row_flagged = True
                break
            if surf in suspect_audit_tokens and r.get("geo_confidence") == "low":
                row_flagged = True
                break
        if row_flagged:
            flagged_suspect_n += 1

    geo_precision_ub = (
        round(1.0 - (flagged_suspect_n / max(1, n_sample_tagged)), 4) if n_sample_tagged > 0 else 0.0
    )
    # Stratified sample has 85 tagged quotas (city/country/multi) + 15 untagged/global;
    # report corpus empirical recall proxy as title+abstract coverage among abstracts-present works
    works_with_abs = sum(1 for w in canonical_works if geo_by_id.get(w["id"], {}).get("has_abstract"))
    tagged_with_abs = sum(
        1
        for w in canonical_works
        if geo_by_id.get(w["id"], {}).get("has_abstract") and w["_study_countries"]
    )
    geo_recall_proxy = round(tagged_with_abs / max(1, works_with_abs), 4) if works_with_abs > 0 else 0.0
    geo_f1_proxy = (
        round(2.0 * geo_precision_ub * geo_recall_proxy / (geo_precision_ub + geo_recall_proxy), 4)
        if (geo_precision_ub + geo_recall_proxy) > 0
        else 0.0
    )
    geoparse_audit_meta = {
        "sample_size": n_sample,
        "tagged_count": n_sample_tagged,
        "city_tagged_count": n_sample_city,
        "title_confirmed_count": n_sample_title,
        "high_conf_count": n_sample_high,
        "low_conf_count": n_sample_low,
        "auto_flagged_suspect_papers": flagged_suspect_n,
        "heuristic_precision_upper_bound": geo_precision_ub,
        "abstract_geo_tagging_rate": geo_recall_proxy,
        "f1_proxy": geo_f1_proxy,
    }

    # 9b. Live OD gravity + domestic border OLS regression
    grav_rows: list[tuple[float, float, float, float]] = []
    dom_od_cnt = 0
    for_od_cnt = 0
    for f in group_to_country_flows:
        cnt_f = int(f.get("count") or 0)
        dist_f = f.get("distance_km")
        tc_f = countries_by_iso2.get(f["target_country"], {})
        pop_f = tc_f.get("population") or 0
        if f.get("is_domestic"):
            dom_od_cnt += cnt_f
        else:
            for_od_cnt += cnt_f
        if cnt_f > 0 and dist_f is not None and pop_f > 0:
            grav_rows.append(
                (
                    math.log(cnt_f),
                    math.log(max(50.0, float(dist_f) + 50.0)),
                    1.0 if f.get("is_domestic") else 0.0,
                    math.log(float(pop_f)),
                )
            )
    tot_od_mentions = dom_od_cnt + for_od_cnt
    dom_share_pct = round((dom_od_cnt / max(1, tot_od_mentions)) * 100.0, 2)
    od_gravity_meta: dict[str, Any] = {
        "n_pairs": len(grav_rows),
        "total_od_mentions": tot_od_mentions,
        "domestic_paper_share_pct": dom_share_pct,
        "fitted": False,
    }
    if len(grav_rows) >= 15:
        arr_g = np.array(grav_rows, dtype=float)
        y_g = arr_g[:, 0]
        X_g = np.column_stack([np.ones(len(grav_rows)), arr_g[:, 1], arr_g[:, 2], arr_g[:, 3]])
        beta_g, _, _, _ = np.linalg.lstsq(X_g, y_g, rcond=None)
        yhat_g = X_g @ beta_g
        ss_res_g = float(np.sum((y_g - yhat_g) ** 2))
        ss_tot_g = float(np.sum((y_g - np.mean(y_g)) ** 2))
        r2_g = 1.0 - (ss_res_g / ss_tot_g) if ss_tot_g > 0 else 0.0
        dof_g = max(1, len(grav_rows) - X_g.shape[1])
        s2_g = ss_res_g / dof_g
        try:
            cov_g = s2_g * np.linalg.inv(X_g.T @ X_g)
            se_g = np.sqrt(np.maximum(0.0, np.diag(cov_g)))
            t_g = beta_g / np.where(se_g > 0, se_g, np.nan)
        except np.linalg.LinAlgError:
            t_g = np.full(4, np.nan)
        od_gravity_meta.update(
            {
                "fitted": True,
                "r2": round(r2_g, 4),
                "beta_distance": round(float(beta_g[1]), 3),
                "t_distance": round(float(t_g[1]), 2),
                "beta_domestic": round(float(beta_g[2]), 3),
                "t_domestic": round(float(t_g[2]), 2),
                "domestic_multiplier": round(math.exp(float(beta_g[2])), 2),
                "beta_population": round(float(beta_g[3]), 3),
                "t_population": round(float(t_g[3]), 2),
            }
        )

    # 9c. Live preprint/repository & 2026 citation-maturity FWCI audit
    immature_zero_pct = (
        round(sum(1 for v in immature_2026_fwci if v == 0.0) / len(immature_2026_fwci) * 100.0, 2)
        if immature_2026_fwci
        else 0.0
    )
    preprint_fwci_audit_meta = {
        "fwci_maturity_window": f"2018-{FWCI_MAX_MATURE_YEAR}",
        "excluded_immature_year": FWCI_MAX_MATURE_YEAR + 1,
        "matured_article_fwci_n": len(all_article_fwci),
        "matured_article_fwci_median": round(float(np.median(all_article_fwci)), 3) if all_article_fwci else None,
        "immature_2026_article_n": len(immature_2026_fwci),
        "immature_2026_zero_fwci_pct": immature_zero_pct,
        "immature_2026_fwci_median": round(float(np.median(immature_2026_fwci)), 3) if immature_2026_fwci else None,
        "standalone_preprints_total": dedup_stats["standalone_preprints"],
        "preprints_with_nonnull_fwci_n": len(preprint_nonnull_fwci),
        "preprints_fwci_median": round(float(np.median(preprint_nonnull_fwci)), 3) if preprint_nonnull_fwci else None,
        "warning": (
            "FWCI and PP(top 10%) are computed strictly on matured peer-reviewed journal articles "
            f"(2018–{FWCI_MAX_MATURE_YEAR}). Standalone preprints and institutional repository deposits "
            "(OpenAlex preprint FWCI is mostly null or suffers tiny-denominator bias; repository deposits "
            "have median FWCI 0.0) and immature 2026 articles "
            f"({immature_zero_pct:.1f}% zero-FWCI citation lag) are excluded from citation impact rankings."
        ),
    }

    now_iso = datetime.now(UTC).isoformat()
    ror_groups_n = sum(1 for g in group_profiles if g.get("ror"))
    ror_cov_pct = round((ror_groups_n / max(1, len(group_profiles))) * 100.0, 1)

    meta = {
        "generated_at_utc": now_iso,
        "schema_version": "2.1.0",
        "domain": "Spatial Data Science, Urban Science, Demography & Human Mobility",
        "date_range": {"min": min_pub_date, "max": max_pub_date},
        "fwci_maturity_window": f"2018-{FWCI_MAX_MATURE_YEAR}",
        "momentum_windows": {
            "prior": "2021-2023",
            "recent": "2024-2026",
            "prior_years": prior_years,
            "recent_years": round(recent_years, 3),
            "corpus_baseline_ratio": round(corpus_momentum_ratio, 3),
            "eb_prior_k": eb_k,
        },
        "corpus_breakdown": {
            **{k: v for k, v in dedup_stats.items() if k != "preprint_pair_examples"},
            "geo_tagged_works": geo_tagged_canonical,
            "geo_tagged_rate": round(geo_tagged_canonical / max(1, len(canonical_works)), 4),
            "city_tagged_works": city_tagged_canonical,
            "city_tagged_rate": round(city_tagged_canonical / max(1, len(canonical_works)), 4),
            "openalex_primary_topic_rate": round(pt_covered / max(1, len(canonical_works)), 4),
            "oa_rate": round(sum(1 for w in canonical_works if w["_is_oa"]) / max(1, len(canonical_works)), 4),
            "code_data_rate": round(sum(1 for w in canonical_works if w["_has_code_data"]) / max(1, len(canonical_works)), 4),
        },
        "counts": {
            "groups_total": len(group_profiles),
            "groups_active": len(active_group_ids),
            "countries_total": len(places_countries),
            "countries_studied": sum(1 for c in places_countries if c["paper_count"] > 0),
            "cities_exported": len(places_cities),
            "cities_studied": sum(1 for c in places_cities if c["paper_count"] > 0),
            "group_edges": len(group_edges),
            "months": len(monthly_pulse),
        },
        "fwci_p90_thresholds_by_year": {str(k): round(v, 3) for k, v in sorted(p90_by_year.items())},
        "corpus_theme_shares": {tid: round(corpus_theme_shares[tid], 4) for tid in THEME_IDS},
        "geoparse_audit": geoparse_audit_meta,
        "preprint_fwci_audit": preprint_fwci_audit_meta,
        "od_gravity": od_gravity_meta,
    }

    grav_note_en = (
        f"OD gravity OLS across {od_gravity_meta['n_pairs']:,} group→country pairs (R²={od_gravity_meta['r2']:.3f}): "
        f"β_dist={od_gravity_meta['beta_distance']:.3f}, domestic border premium β_dom=+{od_gravity_meta['beta_domestic']:.3f} "
        f"({od_gravity_meta['domestic_multiplier']:.1f}× home-country bias; {dom_share_pct:.1f}% domestic share)."
        if od_gravity_meta.get("fitted")
        else ""
    )
    grav_note_es = (
        f"Regresión gravitacional OD en {od_gravity_meta['n_pairs']:,} pares grupo→país (R²={od_gravity_meta['r2']:.3f}): "
        f"β_dist={od_gravity_meta['beta_distance']:.3f}, sesgo doméstico β_dom=+{od_gravity_meta['beta_domestic']:.3f} "
        f"({od_gravity_meta['domestic_multiplier']:.1f}× hacia el propio país; {dom_share_pct:.1f}% doméstico)."
        if od_gravity_meta.get("fitted")
        else ""
    )

    audit_block = {
        "generated_at": now_iso,
        "window_label": f"{min_pub_date[:4]}–{max_pub_date[:4]}",
        "corpus_articles": dedup_stats["published_articles"],
        "corpus_preprints": dedup_stats["standalone_preprints"],
        "geoparsing_precision": geo_precision_ub,
        "geoparsing_recall": geo_recall_proxy,
        "geoparsing_f1": geo_f1_proxy,
        "audit_sample_size": n_sample,
        "ror_coverage_pct": ror_cov_pct,
        "data_sources": [
            "OpenAlex (2018–2026)",
            "ROR Registry",
            "World Bank (Pop/GDP)",
            "GeoNames Gazetteer",
            "arXiv / SocArXiv / OSF",
        ],
        "notes_en": (
            f"Corpus of {dedup_stats['canonical_works_total']:,} canonical works "
            f"({dedup_stats['published_articles']:,} peer-reviewed articles, "
            f"{dedup_stats['standalone_preprints']:,} standalone preprints & repository deposits, "
            f"{dedup_stats['deduplicated_preprint_pairs']:,} deduplicated preprint→journal pairs) across "
            f"{len(group_profiles)} verified research groups. FWCI and PP(top 10%) strictly cover "
            f"matured peer-reviewed articles (2018–{FWCI_MAX_MATURE_YEAR}; median FWCI "
            f"{preprint_fwci_audit_meta['matured_article_fwci_median']}), excluding preprints/repositories "
            f"and immature 2026 articles ({immature_zero_pct:.1f}% zero-FWCI citation lag). "
            f"Geoparsing strictly parses title+abstract (never author affiliations; n={n_sample} audit "
            f"precision upper bound {geo_precision_ub * 100:.1f}%). {grav_note_en}"
        ),
        "notes_es": (
            f"Corpus de {dedup_stats['canonical_works_total']:,} trabajos canónicos "
            f"({dedup_stats['published_articles']:,} artículos revisados por pares, "
            f"{dedup_stats['standalone_preprints']:,} preprints y depósitos en repositorios, "
            f"{dedup_stats['deduplicated_preprint_pairs']:,} pares preprint→revista deduplicados) en "
            f"{len(group_profiles)} grupos de investigación verificados. FWCI y PP(top 10%) se calculan "
            f"estrictamente sobre artículos maduros (2018–{FWCI_MAX_MATURE_YEAR}; mediana FWCI "
            f"{preprint_fwci_audit_meta['matured_article_fwci_median']}), excluyendo preprints/repositorios "
            f"y artículos inmaduros de 2026 ({immature_zero_pct:.1f}% con FWCI=0). El geoparsing analiza "
            f"estrictamente título+resumen (nunca afiliaciones; cota de precisión {geo_precision_ub * 100:.1f}% en n={n_sample}). {grav_note_es}"
        ),
    }

    atlas_payload = {
        "meta": meta,
        "audit": audit_block,
        "criteria": CRITERIA_METADATA,
        "themes": THEMES,
        "groups": group_profiles,
        "places": {
            "countries": places_countries,
            "cities": places_cities,
        },
        "od_flows": {
            "group_to_country": group_to_country_flows,
            "group_to_city": group_to_city_flows,
            "country_to_country": country_to_country_flows,
        },
        "group_edges": group_edges,
        "monthly_pulse": monthly_pulse,
        "publication_history": publication_history,
    }

    atlas_json_path = data_dir / "atlas-data.json"
    atlas_json_path.write_text(
        json.dumps(atlas_payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    size_mb = atlas_json_path.stat().st_size / (1024 * 1024)
    logger.info("Wrote %s (%.2f MB uncompressed).", atlas_json_path, size_mb)

    # Save lightweight canonical work summary for Step 5 Empirical Audit
    canon_path = data_dir / "works_canonical_summary.jsonl.gz"
    with gzip.open(canon_path, "wt", encoding="utf-8") as cfh:
        for w in canonical_works:
            cfh.write(
                json.dumps(
                    {
                        "id": w["id"],
                        "title": (w.get("title") or "")[:180],
                        "publication_year": w.get("publication_year"),
                        "kind": w["_kind"],
                        "had_preprint": w["_had_preprint"],
                        "fwci": w.get("fwci"),
                        "cited_by_count": w.get("cited_by_count"),
                        "is_oa": w["_is_oa"],
                        "has_code_data": w["_has_code_data"],
                        "group_ids": w["_group_ids"],
                        "group_methods": w["_group_methods"],
                        "theme_id": w["_theme_id"],
                        "theme_tier": w["_theme_tier"],
                        "has_primary_topic": w["_has_primary_topic"],
                        "primary_topic_name": (w.get("primary_topic") or {}).get("display_name"),
                        "study_countries": w["_study_countries"],
                        "study_cities": w["_study_cities"],
                        "geo_scope": w["_geo_scope"],
                        "geo_confidence": w["_geo_confidence"],
                        "author_countries": sorted(w["_author_countries"]),
                    },
                    ensure_ascii=False,
                )
                + "\n"
            )

    # Save preprint deduplication examples for audit
    (data_dir / "dedup_audit_meta.json").write_text(
        json.dumps(dedup_stats, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    # 10. Export Downloadable CSV Tables
    downloads_dir = data_dir / "downloads"
    downloads_dir.mkdir(parents=True, exist_ok=True)
    _export_downloads_csvs(
        downloads_dir=downloads_dir,
        group_profiles=group_profiles,
        places_countries=places_countries,
        places_cities=places_cities,
        group_to_country_flows=group_to_country_flows,
        monthly_pulse=monthly_pulse,
    )

    return meta


def _export_downloads_csvs(
    downloads_dir: Path,
    group_profiles: list[dict[str, Any]],
    places_countries: list[dict[str, Any]],
    places_cities: list[dict[str, Any]],
    group_to_country_flows: list[dict[str, Any]],
    monthly_pulse: list[dict[str, Any]],
) -> None:
    # 1. groups_profile.csv
    with open(downloads_dir / "groups_profile.csv", "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(
            [
                "group_id", "name", "short_name", "entity_type", "region", "city", "country_code",
                "total_works", "articles", "standalone_preprints", "n_fwci",
                "fwci_median", "fwci_trimmed_mean", "top10_share", "top10_ci_low", "top10_ci_high",
                "momentum_3y", "open_science_rate", "code_data_rate",
                "geo_breadth_countries", "distinct_countries_studied", "domestic_study_share",
                "efficiency_per_author", "fractional_works", "active_core_authors",
                "collab_centrality", "collab_partners", "primary_theme",
            ]
            + [f"rca_{tid}" for tid in THEME_IDS]
        )
        for g in group_profiles:
            c = g["counts"]
            m = g["metrics"]
            w.writerow(
                [
                    g["group_id"], g["name"], g["short_name"], g["entity_type"], g["region"],
                    g["city"], g["country_code"], c["total_works"], c["articles"],
                    c["standalone_preprints"], c["n_fwci"], m["fwci_median"], m["fwci_trimmed_mean"],
                    m["top10_share"], m["top10_ci_low"], m["top10_ci_high"], m["momentum_3y"],
                    m["open_science_rate"], m["code_data_rate"], m["geo_breadth_countries"],
                    c["distinct_countries_studied"], m["domestic_study_share"],
                    m["efficiency_per_author"], c["fractional_works"], c["active_core_authors"],
                    m["collab_centrality"], c["collab_partners"], g["primary_theme"],
                ]
                + [g["theme_rca"].get(tid, 0.0) for tid in THEME_IDS]
            )

    # 2. places_attention.csv
    with open(downloads_dir / "places_attention.csv", "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(
            [
                "place_type", "place_id", "name", "country_iso2", "region", "income_level",
                "lat", "lon", "population", "gdp_usd", "area_km2",
                "paper_count", "weighted_papers", "expected_pop", "attention_ratio_pop", "log2_ratio_pop",
                "attention_ratio_gdp", "log2_ratio_gdp", "attention_ratio_area", "log2_ratio_area",
                "local_authorship_share", "parachute_share",
            ]
        )
        for p in places_countries:
            w.writerow(
                [
                    "country", p["iso2"], p["name"], p["iso2"], p["region"], p["income_level"],
                    p["lat"], p["lon"], p["population"], p["gdp_usd"], p["area_km2"],
                    p["paper_count"], p["weighted_papers"], p["expected_pop"], p["attention_ratio_pop"],
                    p["log2_ratio_pop"], p["attention_ratio_gdp"], p["log2_ratio_gdp"],
                    p["attention_ratio_area"], p["log2_ratio_area"], p["local_authorship_share"],
                    p["parachute_share"],
                ]
            )
        for p in places_cities:
            w.writerow(
                [
                    "city", p["city_id"], p["name"], p["country_iso2"], p["region"], "",
                    p["lat"], p["lon"], p["population"], "", "",
                    p["paper_count"], p["weighted_papers"], p["expected_pop"], p["attention_ratio_pop"],
                    p["log2_ratio_pop"], "", "", "", "", p["local_authorship_share"],
                    p["parachute_share"],
                ]
            )

    # 3. od_flows.csv
    with open(downloads_dir / "od_flows.csv", "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(
            [
                "origin_group_id", "origin_country", "target_country", "target_name",
                "count", "weighted_count", "is_domestic", "distance_km", "top_theme",
            ]
        )
        for f in group_to_country_flows:
            w.writerow(
                [
                    f["origin_group_id"], f["origin_country"], f["target_country"], f["target_name"],
                    f["count"], f["weighted_count"], f["is_domestic"], f["distance_km"], f["top_theme"],
                ]
            )

    # 4. monthly_pulse.csv
    with open(downloads_dir / "monthly_pulse.csv", "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(
            ["month", "total_works", "articles", "preprints", "oa_works", "code_data_works", "geo_tagged_works"]
            + [f"theme_{tid}" for tid in THEME_IDS]
        )
        for m in monthly_pulse:
            w.writerow(
                [
                    m["month"], m["total_works"], m["articles"], m["preprints"],
                    m["oa_works"], m["code_data_works"], m["geo_tagged_works"],
                ]
                + [m["themes"].get(tid, 0) for tid in THEME_IDS]
            )

    logger.info("Exported 4 CSV download tables to %s", downloads_dir)


def main() -> None:
    ap = argparse.ArgumentParser(description="Compute Where Science Looks metrics and export JSON/CSV.")
    ap.add_argument("--data-dir", type=Path, default=DATA_DIR)
    args = ap.parse_args()
    meta = run_metrics_and_export(args.data_dir)
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
