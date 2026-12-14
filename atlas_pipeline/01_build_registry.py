"""Step 1: Live-verify curated core journals and global research groups (ROR + ORCID + OpenAlex singletons).

ZERO OpenAlex credits consumed:
- Core journals verified via `GET /sources/{source_id}` (0 credits)
- Institutions verified via ROR v2 API (free) -> `GET /institutions/{ror_url}` (0 credits)
- Flagship PIs verified via pre-vetted OpenAlex Author ID singletons (`GET /authors/A...`, 0 credits)
  or quoted ORCID v3 search (free) -> `GET /authors/https://orcid.org/{orcid}` (0 credits)
  with strict surname, institution, and domain guards.

Outputs:
  data/atlas/registry_verified.json
"""

from __future__ import annotations

import json
import re
import sys
import unicodedata
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from atlas_pipeline import (
    ORCID_BASE,
    ROR_BASE,
    OpenAlexClient,
    ensure_data_dir,
    strip_openalex_prefix,
)

# 25 Curated Core Spatial, Urban, Mobility, Demography & Urban Economics Journals
CORE_JOURNALS_SPEC: list[dict[str, Any]] = [
    # Urban & Regional Economics
    {"source_id": "S147692640", "name": "Journal of Urban Economics", "pillar": "urban_economics", "works_2018_2026_count": 458},
    {"source_id": "S107631327", "name": "Regional Science and Urban Economics", "pillar": "urban_economics", "works_2018_2026_count": 614},
    {"source_id": "S65528657", "name": "Journal of Regional Science", "pillar": "urban_economics", "works_2018_2026_count": 453},
    {"source_id": "S7161550", "name": "Spatial Economic Analysis", "pillar": "urban_economics", "works_2018_2026_count": 331},
    # Urban Studies & Science
    {"source_id": "S50366009", "name": "Urban Studies", "pillar": "urban_studies", "works_2018_2026_count": 1622},
    {"source_id": "S137445289", "name": "Cities", "pillar": "urban_studies", "works_2018_2026_count": 5093},
    {"source_id": "S87933477", "name": "Environment and Planning A: Economy and Space", "pillar": "urban_studies", "works_2018_2026_count": 932},
    {"source_id": "S4210191690", "name": "Environment and Planning B: Urban Analytics and City Science", "pillar": "spatial_data_science", "works_2018_2026_count": 1144},
    {"source_id": "S60115552", "name": "Computers, Environment and Urban Systems", "pillar": "spatial_data_science", "works_2018_2026_count": 907},
    {"source_id": "S111872859", "name": "International Journal of Geographical Information Science", "pillar": "spatial_data_science", "works_2018_2026_count": 1002},
    {"source_id": "S159894308", "name": "Geographical Analysis", "pillar": "spatial_data_science", "works_2018_2026_count": 301},
    {"source_id": "S4390297069", "name": "Nature Cities", "pillar": "urban_science", "works_2018_2026_count": 461},
    {"source_id": "S2504380752", "name": "EPJ Data Science", "pillar": "spatial_data_science", "works_2018_2026_count": 583},
    # Mobility & Transport Geography
    {"source_id": "S80150607", "name": "Journal of Transport Geography", "pillar": "human_mobility", "works_2018_2026_count": 2178},
    {"source_id": "S64511102", "name": "Transportation Research Part C: Emerging Technologies", "pillar": "human_mobility", "works_2018_2026_count": 3302},
    {"source_id": "S159637997", "name": "Transportation Research Part A: Policy and Practice", "pillar": "human_mobility", "works_2018_2026_count": 2764},
    {"source_id": "S2764874763", "name": "Travel Behaviour and Society", "pillar": "human_mobility", "works_2018_2026_count": 1208},
    {"source_id": "S104597489", "name": "Landscape and Urban Planning", "pillar": "urban_science", "works_2018_2026_count": 1799},
    # Demography & Population
    {"source_id": "S30543418", "name": "Demography", "pillar": "demography", "works_2018_2026_count": 824},
    {"source_id": "S32314625", "name": "Population and Development Review", "pillar": "demography", "works_2018_2026_count": 526},
    {"source_id": "S184793761", "name": "Demographic Research", "pillar": "demography", "works_2018_2026_count": 797},
    {"source_id": "S79946630", "name": "Population, Space and Place", "pillar": "demography", "works_2018_2026_count": 1089},
    {"source_id": "S4210206495", "name": "European Journal of Population", "pillar": "demography", "works_2018_2026_count": 298},
    {"source_id": "S3035070908", "name": "Genus", "pillar": "demography", "works_2018_2026_count": 261},
    {"source_id": "S90857023", "name": "International Migration Review", "pillar": "demography", "works_2018_2026_count": 643},
]

CATALOG_PATH = Path(__file__).resolve().parent / "groups_catalog.json"
GROUPS_SPEC: list[dict[str, Any]] = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))

# Verified ROR overrides where ROR search can be ambiguous
ROR_HINTS: dict[str, str] = {
    "jrc-ghsl": "https://ror.org/02qezmz13",       # Joint Research Centre (Ispra)
    "cnrs-geocites": "https://ror.org/05yqfzf35",   # UMR Géographie-cités (Paris/Aubervilliers)
    "ced-barcelona": "https://ror.org/0433y0e28",   # Centre d'Estudis Demogràfics
    "ifisc-palma": "https://ror.org/01f075290",     # IFISC (CSIC-UIB)
    "csh-vienna": "https://ror.org/018281k62",      # Complexity Science Hub Vienna
    "cnr-isti-kdd": "https://ror.org/05kacka20",    # ISTI-CNR Pisa
    "isi-turin": "https://ror.org/00te2x188",       # Institute for Scientific Interchange (Turin)
    "nidi-hague": "https://ror.org/02499s189",      # NIDI The Hague
    "ined-paris": "https://ror.org/0102wse16",      # INED Paris
    "utokyo-csis": "https://ror.org/057zh3y96",     # The University of Tokyo
}

FALLBACK_GEO: dict[str, tuple[str, float, float]] = {
    "csh-vienna": ("Vienna", 48.2082, 16.3738),
    "cnrs-geocites": ("Paris", 48.8566, 2.3522),
    "ced-barcelona": ("Bellaterra", 41.5007, 2.1070),
    "ifisc-palma": ("Palma", 39.6380, 2.6468),
    "jrc-ghsl": ("Ispra", 45.8090, 8.6270),
    "turing-urban": ("London", 51.5299, -0.1277),
    "iiasa-pop": ("Laxenburg", 48.0672, 16.3578),
    "vid-vienna": ("Vienna", 48.2082, 16.3738),
    "pse-spatial": ("Paris", 48.8226, 2.3316),
}

# Plausible OpenAlex subfields for spatial, urban, mobility, demographic, economic, and complexity scholars
PLAUSIBLE_AUTHOR_SUBFIELDS = {
    "Urban Studies",
    "Geography, Planning and Development",
    "Transportation",
    "Demography",
    "Economics and Econometrics",
    "Economics, Econometrics and Finance",
    "General Economics, Econometrics and Finance",
    "Sociology and Political Science",
    "Safety, Risk, Reliability and Quality",
    "Global and Planetary Change",
    "Civil and Structural Engineering",
    "Architecture",
    "Building and Construction",
    "Environmental Engineering",
    "Ecology",
    "Management, Monitoring, Policy and Law",
    "Statistical and Nonlinear Physics",
    "Computer Networks and Communications",
    "Artificial Intelligence",
    "Information Systems",
    "Computer Science Applications",
    "Computer Vision and Pattern Recognition",
    "Control and Systems Engineering",
    "Industrial and Manufacturing Engineering",
    "Management Science and Operations Research",
    "Public Health, Environmental and Occupational Health",
    "Nature and Landscape Conservation",
    "Atmospheric Science",
    "Earth-Surface Processes",
    "Computers in Earth Sciences",
    "Statistics and Probability",
    "Modeling and Simulation",
    "Development",
    "Communication",
    "Social Psychology",
    "Health (social science)",
    "Health(social science)",
    "Health",
    "General Social Sciences",
    "Finance",
    "Strategy and Management",
    "Epidemiology",
    "Infectious Diseases",
    "Automotive Engineering",
    "Aerospace Engineering",
    "Ocean Engineering",
    "Mechanical Engineering",
    "Energy Engineering and Power Technology",
    "Renewable Energy, Sustainability and the Environment",
    "Water Science and Technology",
    "Environmental Science",
    "Political Science and International Relations",
    "Public Administration",
    "Gender Studies",
    "Anthropology",
    "History",
    "Cultural Studies",
    "Tourism, Leisure and Hospitality Management",
    "Multidisciplinary",
    "Data Science",
    "Health, Toxicology and Mutagenesis",
}


def norm_text(s: str) -> str:
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"[^a-z0-9\s]", " ", s.lower())
    return re.sub(r"\s+", " ", s).strip()


def split_person_name_candidates(name: str) -> list[tuple[str, str]]:
    """Generate (given, family) splits preserving nobiliary particles, hyphens, and Spanish/LatAm compound surnames."""
    parts = name.strip().split()
    if len(parts) <= 1:
        return [(name.strip(), name.strip())]

    particles = {"van", "von", "de", "del", "da", "do", "dos", "le", "la", "te", "di", "du", "der", "den", "al", "el"}
    pairs: list[tuple[str, str]] = []

    if len(parts) == 2:
        pairs.append((parts[0], parts[1]))
    elif len(parts) >= 3 and parts[-2].lower() in particles:
        pairs.append((" ".join(parts[:-2]), " ".join(parts[-2:])))
        pairs.append((parts[0], " ".join(parts[-2:])))
    else:
        # Try both full compound surname (parts[-2:]) and last surname (parts[-1]) and paternal surname (parts[-2])
        pairs.append((parts[0], " ".join(parts[-2:])))
        pairs.append((parts[0], parts[-1]))
        if len(parts) >= 3 and len(parts[-2]) >= 3 and not parts[-2].endswith("."):
            pairs.append((parts[0], parts[-2]))

    out: list[tuple[str, str]] = []
    for p in pairs:
        if p not in out:
            out.append(p)
    return out


def author_matches_domain(oa_author: dict[str, Any]) -> bool:
    topics = oa_author.get("topics") or []
    if not topics:
        return True
    subfields = [
        (t.get("subfield") or {}).get("display_name")
        for t in topics[:6]
        if isinstance(t, dict)
    ]
    subfields = [s for s in subfields if s]
    if not subfields:
        return True
    return any(s in PLAUSIBLE_AUTHOR_SUBFIELDS for s in subfields)


def author_matches_name(query_name: str, display_name: str | None) -> bool:
    """Verify normalized surname overlap and compatible first initial (prevents unrelated namesakes)."""
    if not display_name:
        return False
    q_toks = norm_text(query_name).split()
    d_toks = norm_text(display_name).split()
    if not q_toks or not d_toks:
        return False
    # Surname check: last query token OR compound surname tokens must appear in display_name
    d_set = set(d_toks)
    d_compact = "".join(d_toks)
    q_last = q_toks[-1]
    surname_ok = (q_last in d_set) or (q_last in d_compact)
    if not surname_ok and len(q_toks) >= 3 and len(q_toks[-2]) >= 3:
        surname_ok = q_toks[-2] in d_set
    if not surname_ok:
        return False
    # First-name / initial compatibility
    q_first = q_toks[0]
    first_ok = any(t[0] == q_first[0] for t in d_toks[:-1]) or (d_toks[0][0] == q_first[0])
    # Also allow "A. Stewart Fotheringham" matching "Stewart Fotheringham"
    if not first_ok and len(q_first) >= 3:
        first_ok = any(t.startswith(q_first[:3]) for t in d_toks)
    return first_ok


def format_author_record(
    oa_author: dict[str, Any],
    query_name: str,
    valid_inst_ids: set[str],
) -> dict[str, Any]:
    aff_ids = {
        strip_openalex_prefix((a.get("institution") or {}).get("id"))
        for a in (oa_author.get("affiliations") or [])
    }
    lki_ids = {
        strip_openalex_prefix(x.get("id"))
        for x in (oa_author.get("last_known_institutions") or [])
    }
    verified_via_inst = bool((aff_ids | lki_ids) & valid_inst_ids)
    return {
        "author_id": strip_openalex_prefix(oa_author["id"]),
        "orcid": oa_author.get("orcid"),
        "name": oa_author.get("display_name"),
        "query_name": query_name,
        "works_count": int(oa_author.get("works_count") or 0),
        "cited_by_count": int(oa_author.get("cited_by_count") or 0),
        "h_index": int((oa_author.get("summary_stats") or {}).get("h_index") or 0),
        "verified_via_inst": verified_via_inst,
        "last_known_inst_ids": sorted(x for x in lki_ids if x),
    }


def resolve_ror_institution(
    client: OpenAlexClient,
    gspec: dict[str, Any],
) -> dict[str, Any]:
    """Resolve exact OpenAlex institution via explicit ROR hint or ROR v2 -> 0-credit OpenAlex singleton."""
    group_id = gspec["group_id"]
    ror_url = gspec.get("ror_id") or ROR_HINTS.get(group_id)
    if ror_url:
        oa_inst = client.get(f"institutions/{ror_url}")
        if oa_inst and oa_inst.get("id"):
            return oa_inst

    query = gspec["institution_query"]
    country_code = gspec["country_code"]
    ror_data = client.get_external_json(
        f"{ROR_BASE}/organizations",
        {"query": query},
    )
    items = ror_data.get("items") or []
    q_norm = norm_text(query)

    def score_ror(item: dict[str, Any]) -> tuple[int, int, int]:
        names = [norm_text(n.get("value", "")) for n in (item.get("names") or [])]
        exact = 2 if q_norm in names else (1 if any(q_norm in n for n in names) else 0)
        locs = item.get("locations") or []
        cc_match = 1 if any((loc.get("geonames_details") or {}).get("country_code") == country_code for loc in locs) else 0
        is_edu_or_fac = 1 if any(t in (item.get("types") or []) for t in ("education", "facility", "nonprofit", "government")) else 0
        return (exact, cc_match, is_edu_or_fac)

    items.sort(key=score_ror, reverse=True)
    for item in items[:5]:
        rid = item.get("id")
        if not rid:
            continue
        oa_inst = client.get(f"institutions/{rid}")
        if oa_inst and oa_inst.get("id"):
            return oa_inst

    raise RuntimeError(f"Could not resolve institution via ROR+OpenAlex: {group_id} ({query})")


def resolve_author_verified(
    client: OpenAlexClient,
    name: str,
    inst_name: str,
    valid_inst_ids: set[str],
    author_id_hint: str | None = None,
) -> dict[str, Any] | None:
    """Resolve PI via pre-verified Author ID singleton (0 credits) or fixed quoted ORCID v3 + 0-credit OpenAlex singleton."""
    # Path 1: Pre-vetted OpenAlex Author ID hint -> live 0-credit singleton verification
    if author_id_hint:
        oa_author = client.get(f"authors/{author_id_hint}")
        if oa_author and oa_author.get("id"):
            rec = format_author_record(oa_author, name, valid_inst_ids)
            if rec["works_count"] >= 1:
                return rec

    # Path 2: Quoted ORCID v3 search (fixes hyphen-negation Lucene bug & compound surname truncation)
    inst_short = inst_name.split(",")[0].replace('"', "").strip()
    queries: list[str] = []
    for given, family in split_person_name_candidates(name):
        g_clean = unicodedata.normalize("NFKD", given).encode("ascii", "ignore").decode("ascii").replace('"', "").strip()
        f_clean = unicodedata.normalize("NFKD", family).encode("ascii", "ignore").decode("ascii").replace('"', "").strip()
        if not g_clean or not f_clean:
            continue
        if inst_short:
            queries.append(f'given-names:"{g_clean}" AND family-name:"{f_clean}" AND affiliation-org-name:"{inst_short}"')
        queries.append(f'given-names:"{g_clean}" AND family-name:"{f_clean}"')
        if "-" in f_clean:
            f_space = f_clean.replace("-", " ")
            queries.append(f'given-names:"{g_clean}" AND family-name:"{f_space}"')

    candidates: list[dict[str, Any]] = []
    seen_orcids: set[str] = set()

    for q in queries[:6]:
        data = client.get_external_json(
            f"{ORCID_BASE}/expanded-search/",
            {"q": q, "rows": 8},
            min_interval=0.06,
        )
        rows = data.get("expanded-result") or []
        for row in rows:
            oid = row.get("orcid-id")
            if not oid or oid in seen_orcids:
                continue
            seen_orcids.add(oid)
            oa_author = client.get(f"authors/https://orcid.org/{oid}")
            if not oa_author or not oa_author.get("id"):
                continue
            if not author_matches_name(name, oa_author.get("display_name")):
                continue
            if not author_matches_domain(oa_author):
                continue
            rec = format_author_record(oa_author, name, valid_inst_ids)
            if rec["works_count"] < 3:
                continue
            candidates.append(rec)

        # Only exit early when we have an institution-verified match!
        if any(c["verified_via_inst"] for c in candidates):
            break

    if not candidates:
        return None

    candidates.sort(key=lambda c: (c["verified_via_inst"], c["cited_by_count"]), reverse=True)
    best = candidates[0]
    if not best["verified_via_inst"]:
        # Strict safeguard: never accept an unverified namesake unless exact normalized full name & high footprint
        if norm_text(best.get("name") or "") != norm_text(name) or best["cited_by_count"] < 250:
            return None
    return best


class CachedRegistryClient:
    """Thin resumable cache wrapper around OpenAlexClient singleton lookups (0 credits)."""

    def __init__(self, client: OpenAlexClient, cache_path: Path, fresh: bool = False) -> None:
        self.client = client
        self.cache_path = cache_path
        self.data: dict[str, Any] = {}
        if not fresh and cache_path.exists():
            try:
                self.data = json.loads(cache_path.read_text(encoding="utf-8"))
            except Exception:
                self.data = {}
        self._dirty = 0

    @property
    def request_count(self) -> int:
        return self.client.request_count

    @property
    def credits_used(self) -> int:
        return self.client.credits_used

    def get(self, endpoint: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        key = f"oa:{endpoint}"
        if not params and key in self.data:
            return self.data[key]
        res = self.client.get(endpoint, params=params)
        if not params and res and res.get("id"):
            self.data[key] = res
            self._dirty += 1
            if self._dirty >= 40:
                self.save()
        return res

    def get_external_json(
        self,
        url: str,
        params: dict[str, Any] | None = None,
        min_interval: float = 0.08,
    ) -> dict[str, Any]:
        return self.client.get_external_json(url, params=params, min_interval=min_interval)

    def save(self) -> None:
        if self._dirty > 0:
            self.cache_path.write_text(json.dumps(self.data, ensure_ascii=False), encoding="utf-8")
            self._dirty = 0


def main() -> None:
    fresh = "--fresh" in sys.argv
    raw_client = OpenAlexClient(min_interval=0.05)
    out_dir = ensure_data_dir()
    out_path = out_dir / "registry_verified.json"
    cache_path = out_dir / ".registry_singleton_cache.json"
    client = CachedRegistryClient(raw_client, cache_path, fresh=fresh)

    print(f"[1/2] Live-verifying {len(CORE_JOURNALS_SPEC)} core journals via OpenAlex singletons (0 credits)...", flush=True)
    verified_journals: list[dict[str, Any]] = []
    total_journal_works = 0
    for jspec in CORE_JOURNALS_SPEC:
        src = client.get(f"sources/{jspec['source_id']}")
        if not src or not src.get("id"):
            raise RuntimeError(f"Failed to verify source singleton: {jspec['source_id']}")
        cnt = jspec["works_2018_2026_count"]
        total_journal_works += cnt
        j = {
            "source_id": strip_openalex_prefix(src["id"]),
            "display_name": src.get("display_name"),
            "requested_name": jspec["name"],
            "pillar": jspec["pillar"],
            "issn_l": src.get("issn_l"),
            "host_organization_name": src.get("host_organization_name"),
            "works_count_total": int(src.get("works_count") or 0),
            "cited_by_count_total": int(src.get("cited_by_count") or 0),
            "works_2018_2026_count": cnt,
        }
        verified_journals.append(j)
    print(f"  => Verified {len(verified_journals)} journals ({total_journal_works:,} expected 2018-2026 works; OA_credits={client.credits_used})\n", flush=True)

    print(f"[2/2] Live-verifying {len(GROUPS_SPEC)} global research groups & flagship PIs (ROR + ORCID + OA singletons, 0 OA credits)...", flush=True)
    verified_groups: list[dict[str, Any]] = []
    for idx, gspec in enumerate(GROUPS_SPEC, 1):
        inst = resolve_ror_institution(client, gspec)
        inst_id = strip_openalex_prefix(inst["id"])
        inst_display = inst.get("display_name") or gspec["institution_query"]
        geo = inst.get("geo") or {}
        lat = geo.get("latitude")
        lon = geo.get("longitude")
        city = geo.get("city")
        cc = geo.get("country_code") or inst.get("country_code") or gspec["country_code"]

        if (lat is None or lon is None) and gspec["group_id"] in FALLBACK_GEO:
            fb_city, fb_lat, fb_lon = FALLBACK_GEO[gspec["group_id"]]
            city = city or fb_city
            lat = fb_lat
            lon = fb_lon

        extra_inst_ids = [
            strip_openalex_prefix(eid)
            for eid in (gspec.get("extra_inst_ids") or [])
            if strip_openalex_prefix(eid)
        ]
        valid_inst_ids = {inst_id} | set(extra_inst_ids)
        pi_hints = gspec.get("pi_author_hints") or {}

        resolved_pis: list[dict[str, Any]] = []
        seen_aids: set[str] = set()
        for pname in gspec["pi_names"]:
            a = resolve_author_verified(
                client,
                pname,
                inst_display,
                valid_inst_ids,
                author_id_hint=pi_hints.get(pname),
            )
            if a and a["author_id"] not in seen_aids:
                seen_aids.add(a["author_id"])
                resolved_pis.append(a)

        inst_verified_count = sum(1 for a in resolved_pis if a["verified_via_inst"])
        is_standalone = gspec["entity_type"] == "standalone_institute"

        group_record = {
            "group_id": gspec["group_id"],
            "name": gspec["name"],
            "short_name": gspec["short_name"],
            "institution_name": inst_display,
            "entity_type": gspec["entity_type"],
            "standalone_filter_mode": gspec.get("standalone_filter_mode") if is_standalone else None,
            "region": gspec["region"],
            "subfields": gspec["subfields"],
            "openalex_inst_id": inst_id if is_standalone else None,
            "parent_inst_id": inst_id,
            "extra_inst_ids": extra_inst_ids,
            "ror": inst.get("ror"),
            "city": city,
            "country_code": cc,
            "lat": lat,
            "lon": lon,
            "inst_works_count": int(inst.get("works_count") or 0),
            "strong_patterns": gspec["strong_patterns"],
            "parent_scoped_patterns": gspec["parent_scoped_patterns"],
            "affiliation_patterns": gspec["strong_patterns"] + gspec["parent_scoped_patterns"],
            "verified_authors": resolved_pis,
        }
        verified_groups.append(group_record)
        if idx % 20 == 0 or idx == len(GROUPS_SPEC) or lat is None or len(resolved_pis) < 3:
            print(
                f"  [{idx:03d}/{len(GROUPS_SPEC)}] {gspec['group_id']:26s} | {inst_id:12s} | "
                f"{(city or '?')[:14]:14s} ({cc}) | PIs={len(resolved_pis)} ({inst_verified_count} inst-ok) | OA_credits={client.credits_used}",
                flush=True,
            )

    payload = {
        "generated_at": datetime.now(UTC).isoformat(),
        "total_openalex_requests": client.request_count,
        "total_openalex_credits_used": client.credits_used,
        "summary": {
            "n_journals": len(verified_journals),
            "total_journal_works_2018_2026": total_journal_works,
            "n_groups": len(verified_groups),
            "n_standalone_institutes": sum(1 for g in verified_groups if g["entity_type"] == "standalone_institute"),
            "n_university_labs": sum(1 for g in verified_groups if g["entity_type"] == "university_lab"),
            "total_verified_authors": sum(len(g["verified_authors"]) for g in verified_groups),
            "total_inst_verified_authors": sum(
                sum(1 for a in g["verified_authors"] if a["verified_via_inst"])
                for g in verified_groups
            ),
            "regions": {
                reg: sum(1 for g in verified_groups if g["region"] == reg)
                for reg in sorted({g["region"] for g in verified_groups})
            },
        },
        "core_journals": verified_journals,
        "groups": verified_groups,
    }

    client.save()
    out_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    print(
        f"\nSaved verified registry ({len(verified_groups)} groups, "
        f"{payload['summary']['total_verified_authors']} verified PIs, "
        f"{payload['summary']['total_inst_verified_authors']} inst-ok) to {out_path} "
        f"(OA requests={client.request_count}, OA credits used={client.credits_used}).",
        flush=True,
    )


if __name__ == "__main__":
    main()
