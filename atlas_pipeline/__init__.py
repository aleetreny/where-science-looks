"""Spatial Science Atlas data pipeline shared utilities."""

from __future__ import annotations

import os
import re
import ssl
import time
import unicodedata
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import certifi
import requests

MAILTO = "alejandrotreny100@gmail.com"
USER_AGENT = f"SpatialScienceAtlas/1.0 (mailto:{MAILTO})"
OPENALEX_BASE = "https://api.openalex.org"
ROR_BASE = "https://api.ror.org/v2"
ORCID_BASE = "https://pub.orcid.org/v3.0"

WORK_SELECT_FIELDS = ",".join(
    [
        "id",
        "doi",
        "title",
        "publication_year",
        "publication_date",
        "type",
        "fwci",
        "cited_by_count",
        "open_access",
        "primary_location",
        "locations",
        "authorships",
        "primary_topic",
        "topics",
        "abstract_inverted_index",
        "referenced_works_count",
    ]
)

CORE_TOPIC_IDS = [
    "T11980",  # Human Mobility and Location-Based Analysis
    "T11014",  # Agglomeration and Urban Systems
    "T10239",  # Urban Planning and Governance
    "T12483",  # Global Urban Networks and Dynamics
    "T12011",  # Insurance, Mortality, Demography, Risk Management
    "T11858",  # Urban Development and Societal Issues
    "T13920",  # Urban Planning and Valuation
]

RELEVANT_SUBFIELD_NAMES = {
    "Urban Studies",
    "Geography, Planning and Development",
    "Transportation",
    "Demography",
    "Economics and Econometrics",
    "Economics, Econometrics and Finance",
    "Sociology and Political Science",
    "Statistical and Nonlinear Physics",
    "Computer Networks and Communications",
    "Information Systems",
    "Environmental Science",
    "Global and Planetary Change",
    "Public Health, Environmental and Occupational Health",
    "Health (social science)",
    "Health(social science)",
    "Health",
    "Gender Studies",
    "Anthropology",
    "Development",
    "Earth and Planetary Sciences",
    "Management, Monitoring, Policy and Law",
    "Nature and Landscape Conservation",
    "Architecture",
    "Civil and Structural Engineering",
    "Building and Construction",
    "General Social Sciences",
    "Multidisciplinary",
    "Artificial Intelligence",
    "Computer Science Applications",
    "Data Science",
    "Modeling and Simulation",
}

# Strict core spatial/urban/mobility/demography subfields that pass relevance directly
STRICT_SPATIAL_SUBFIELDS = {
    "Urban Studies",
    "Geography, Planning and Development",
    "Transportation",
    "Demography",
}

# Compiled word-boundary spatial title regex (fixes mid-word substring FPs like
# 'rent' in 'different'/'parental', 'gis' in 'register'/'logistics', 'city' in 'capacity',
# 'transit' in 'transition', 'aging' in 'leveraging', 'place' in 'replacement').
SPATIAL_TITLE_RE = re.compile(
    r"\b(?:"
    r"urban\w*|cities|city|metropol\w*|suburb\w*|neighbo[u]?rhood\w*|spatial\w*|geospatial\w*|"
    r"geograph\w*|cartograph\w*|gis|geoai|geocomput\w*|remote\s+sensing|satellite\s+imager\w*|"
    r"street\s+view|nighttime\s+light\w*|night-time\s+light\w*|land\s+use|land-use|land\s+cover|"
    r"zoning|gentrific\w*|segregat\w*|housing|rent(?:s|al|als|ing)?|real\s+estate|agglomerat\w*|"
    r"commut\w*|transit|public\s+transport\w*|mobility|human\s+mobility|human\s+movement|"
    r"pedestrian\w*|walkabil\w*|cycling|bicycle\w*|bikeshare|bike[- ]shar\w*|traffic|"
    r"ride[- ]hail\w*|ride[- ]sourc\w*|micromobilit\w*|micro-mobilit\w*|transport\w*|"
    r"rail(?:way|road)?s?|metro|subway|highway\w*|road\s+network\w*|street\s+network\w*|"
    r"accessibil\w*|travel\s+behavio[u]?r|travel\s+time|travel\s+demand|origin[- ]destination|"
    r"demograph\w*|population\w*|fertilit\w*|mortalit\w*|life\s+expectanc\w*|migrat\w*|"
    r"immigra\w*|emigra\w*|longevit\w*|aging|ageing|census|household\w*|slum\w*|"
    r"informal\s+settlement\w*|human\s+settlement\w*|sprawl|compact\s+cit\w*|smart\s+cit\w*|"
    r"green\s+space\w*|greenspace\w*|heat\s+island\w*|built\s+environment|"
    r"regional\s+econom\w*|regional\s+science|regional\s+develop\w*|regional\s+plan\w*|"
    r"regional\s+inequalit\w*|regional\s+polic\w*|economic\s+geograph\w*|spatial\s+econom\w*|"
    r"place(?:s|making)?|megacit\w*|polycentric\w*|monocentric\w*|central\s+place|"
    r"urban\s+scaling|street\s+layout|eviction\w*|homelessness|"
    # Non-English (FR / ES / PT / DE / IT) spatial & demographic stems
    r"urbain\w*|urbano\w*|urbana\w*|ville[s]?|ciudad\w*|cidade\w*|stadt\w*|städte\w*|città|"
    r"mobilit[ée]\w*|movilidad\w*|mobilidade\w*|verkehr\w*|territoire\w*|territorio\w*|territorial\w*|"
    r"démograph\w*|demograf\w*|logement\w*|vivienda\w*|habita[çc][ãa]o|quartier\w*|barrio\w*|"
    r"banlieue\w*|périurb\w*|periurb\w*|métropol\w*|géograph\w*|geograf\w*|"
    r"aménagement|ordenamiento|inmigra\w*|migrac\w*|mortalidad\w*|fecundidad\w*|fécondité"
    r")\b",
    re.IGNORECASE,
)

# Preprint / institutional repository detection shared across Step 2 and Step 4
PREPRINT_HOST_RE = re.compile(
    r"(arxiv|socarxiv|osf\s*preprints|biorxiv|medrxiv|ssrn|research\s*square|"
    r"engrxiv|eartharxiv|psyarxiv|preprints\.org|zenodo|repec|hal\b|mpra|nber\s*working|"
    r"iza\s*discussion|cepr\s*discussion|working\s*paper|discussion\s*paper|"
    r"cern\s*european\s*organization|repository|eprints|open\s*research\s*archive|"
    r"figshare|dspace|scholarworks|escholarship|hal-shs|sciencespo\s*spire)",
    re.IGNORECASE,
)
PREPRINT_DOI_RE = re.compile(
    r"(10\.48550/arxiv|10\.31235/osf|10\.31219/osf|10\.2139/ssrn|10\.21203/rs|"
    r"10\.1101/|10\.31223/|10\.5281/zenodo|10\.20944/preprints)",
    re.IGNORECASE,
)
ARXIV_ID_RE = re.compile(r"(?:arxiv[:./\s]*)(\d{4}\.\d{4,5})", re.IGNORECASE)


def normalize_title_text(title: str | None) -> str:
    if not title:
        return ""
    s = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"<[^>]+>", " ", s)
    s = re.sub(r"[^a-z0-9\s]", " ", s.lower())
    return re.sub(r"\s+", " ", s).strip()


def extract_work_arxiv_id(work: dict[str, Any]) -> str | None:
    for field in (work.get("doi"), work.get("id")):
        if field:
            m = ARXIV_ID_RE.search(str(field))
            if m:
                return m.group(1)
    for loc in [work.get("primary_location")] + list(work.get("locations") or []):
        if not isinstance(loc, dict):
            continue
        for k in ("landing_page_url", "pdf_url"):
            u = loc.get(k)
            if u:
                m = ARXIV_ID_RE.search(str(u))
                if m:
                    return m.group(1)
    return None


def extract_author_surnames(work: dict[str, Any]) -> set[str]:
    out: set[str] = set()
    for au in work.get("authorships") or []:
        name = ((au.get("author") or {}).get("display_name") or "").strip()
        if not name:
            continue
        toks = normalize_title_text(name).split()
        if toks:
            out.add(toks[-1])
    return out


def classify_work_kind(work: dict[str, Any]) -> str:
    """Return 'article', 'preprint', or 'other' (shared identically across Step 2 and Step 4)."""
    wtype = (work.get("type") or "").lower().strip()
    if wtype == "preprint":
        return "preprint"

    pl = work.get("primary_location") or {}
    src = pl.get("source") or {}
    src_type = (src.get("type") or "").lower()
    src_name = (src.get("display_name") or "").strip()
    src_name_l = src_name.lower()
    doi = (work.get("doi") or "").strip()

    if src_type == "journal":
        return "article"
    if src_type == "repository":
        if "doaj" in src_name_l or "drops" in src_name_l:
            return "article"
        return "preprint"
    if PREPRINT_DOI_RE.search(doi):
        return "preprint"
    if src_name and PREPRINT_HOST_RE.search(src_name):
        return "preprint"
    if wtype in ("article", "review"):
        return "article"
    return "other"


def compile_group_matchers(groups: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Compile uniform word-boundary regexes and multi-ID institution sets for Step 2 and Step 4."""
    compiled = []
    for g in groups:
        strong_res = []
        for p in g.get("strong_patterns", []):
            if not p:
                continue
            if len(p) <= 7 and re.fullmatch(r"[A-Za-z0-9\-]+", p):
                flags = 0 if (len(p) <= 5 and p.isalpha()) else re.IGNORECASE
                strong_res.append(re.compile(rf"\b{re.escape(p)}\b", flags))
            else:
                strong_res.append(re.compile(re.escape(p), re.IGNORECASE))

        scoped_res = []
        for p in g.get("parent_scoped_patterns", []):
            if not p:
                continue
            if len(p) <= 6 and p.isalpha():
                # Short acronyms (<=6 letters) MUST match on word boundaries; preserve case for
                # uppercase/mixed-case acronyms (CASA, IVT, IKG, DAStU, LaSUR, tGIS, CPop)
                scoped_res.append(re.compile(rf"\b{re.escape(p)}\b"))
            elif len(p) <= 8 and re.fullmatch(r"[A-Za-z0-9\-]+", p):
                scoped_res.append(re.compile(rf"\b{re.escape(p)}\b", re.IGNORECASE))
            else:
                scoped_res.append(re.compile(re.escape(p), re.IGNORECASE))

        oa_inst = strip_openalex_prefix(g.get("openalex_inst_id"))
        parent_inst = strip_openalex_prefix(g.get("parent_inst_id"))
        extra_ids = {
            strip_openalex_prefix(eid)
            for eid in (g.get("extra_inst_ids") or [])
            if strip_openalex_prefix(eid)
        }
        standalone_ids = ({oa_inst} | extra_ids) if oa_inst else set(extra_ids)
        parent_ids = ({parent_inst} | extra_ids) if parent_inst else set(extra_ids)
        all_inst_ids = standalone_ids | parent_ids

        inst_name_words = normalize_title_text(g.get("institution_name", ""))
        pi_ids = {a["author_id"] for a in g.get("verified_authors", []) if a.get("author_id")}
        inst_verified_pi_ids = {
            a["author_id"]
            for a in g.get("verified_authors", [])
            if a.get("author_id") and a.get("verified_via_inst")
        }

        compiled.append(
            {
                "group": g,
                "group_id": g["group_id"],
                "entity_type": g["entity_type"],
                "standalone_filter_mode": g.get("standalone_filter_mode"),
                "openalex_inst_id": oa_inst,
                "parent_inst_id": parent_inst,
                "standalone_inst_ids": standalone_ids,
                "parent_inst_ids": parent_ids,
                "all_inst_ids": all_inst_ids,
                "parent_inst_name_norm": inst_name_words,
                "strong_res": strong_res,
                "scoped_res": scoped_res,
                "pi_ids": pi_ids,
                "inst_verified_pi_ids": inst_verified_pi_ids,
            }
        )
    return compiled


def match_authorship_to_group(
    aid: str | None,
    inst_ids: set[str],
    raw_joined: str,
    matcher: dict[str, Any],
    relevant: bool = True,
) -> set[str]:
    """Match a single OpenAlex authorship record to one compiled group matcher.

    Shared identically by Step 2 (`match_work_to_groups`) and Step 4
    (`compute_fractional_group_credit`) so work attribution and Leiden fractional
    author credit cannot diverge.
    """
    methods: set[str] = set()
    standalone_ids = matcher["standalone_inst_ids"]
    parent_ids = matcher["parent_inst_ids"]
    all_inst_ids = matcher["all_inst_ids"]
    is_standalone = matcher["entity_type"] == "standalone_institute"
    is_dedicated = is_standalone and matcher["standalone_filter_mode"] == "all_works"

    # 1. Standalone institute ROR/OpenAlex ID match
    if is_standalone and standalone_ids and (standalone_ids & inst_ids):
        if is_dedicated or relevant:
            methods.add("standalone_inst")

    # 2. Strong affiliation pattern match — strictly scoped to parent_ids for university_labs
    if raw_joined and (is_dedicated or relevant):
        is_univ = (not is_standalone) and bool(parent_ids)
        parent_ok = (
            (not is_univ)
            or bool(parent_ids & inst_ids)
            or (
                len(inst_ids) == 0
                and bool(matcher["parent_inst_name_norm"])
                and matcher["parent_inst_name_norm"] in normalize_title_text(raw_joined)
            )
        )
        if parent_ok:
            for rx in matcher["strong_res"]:
                if rx.search(raw_joined):
                    methods.add("affiliation_strong")
                    break

    # 3. Parent-scoped affiliation pattern match (includes extra facility IDs)
    if raw_joined and parent_ids and (
        bool(parent_ids & inst_ids)
        or (
            len(inst_ids) == 0
            and bool(matcher["parent_inst_name_norm"])
            and matcher["parent_inst_name_norm"] in normalize_title_text(raw_joined)
        )
    ):
        for rx in matcher["scoped_res"]:
            if rx.search(raw_joined):
                if is_dedicated or relevant:
                    methods.add("affiliation_parent_scoped")
                break

    # 4. Verified PI author match — strictly scoped to parent/standalone/facility institution
    #    (or unattributed preprints with len(inst_ids) == 0)
    if aid and aid in matcher["pi_ids"]:
        has_parent = (
            bool(all_inst_ids & inst_ids)
            or (
                bool(raw_joined)
                and bool(matcher["parent_inst_name_norm"])
                and matcher["parent_inst_name_norm"] in normalize_title_text(raw_joined)
            )
        )
        no_inst_listed = len(inst_ids) == 0
        if has_parent and (is_dedicated or relevant):
            methods.add("verified_pi")
        elif no_inst_listed and relevant:
            methods.add("verified_pi")

    return methods

RELEVANT_TITLE_KEYWORDS = (
    "urban",
    "city",
    "cities",
    "metropolitan",
    "spatial",
    "geograph",
    "demograph",
    "population",
    "migration",
    "mobility",
    "commut",
    "transport",
    "transit",
    "housing",
    "gentrification",
    "segregation",
    "neighborhood",
    "neighbourhood",
    "regional",
    "agglomeration",
    "land use",
    "land-use",
    "street",
    "road network",
    "pedestrian",
    "cycling",
    "bicycle",
    "fertility",
    "mortality",
    "life expectancy",
    "ageing",
    "aging",
    "census",
    "gis",
    "geospatial",
    "satellite",
    "remote sensing",
    "nighttime light",
    "settlement",
    "slum",
    "informal",
    "suburb",
    "sprawl",
    "density",
    "zoning",
    "real estate",
    "rent",
    "travel",
    "traffic",
    "trajectory",
    "trajectories",
    "human movement",
    "place",
    "accessibility",
    "walkability",
    "heat island",
    "greenspace",
    "green space",
    "flood",
    "scaling",
    "inequality",
    "income",
    "poverty",
    "socioeconomic",
    "epidemic",
    "pandemic",
)


def strip_openalex_prefix(oa_id: str | None) -> str | None:
    """Convert 'https://openalex.org/W1234' -> 'W1234'."""
    if not oa_id:
        return None
    return oa_id.rstrip("/").split("/")[-1]


def get_ssl_context() -> ssl.SSLContext:
    """Return an SSL context backed by certifi's CA bundle."""
    return ssl.create_default_context(cafile=certifi.where())


def load_openalex_api_key() -> str | None:
    """Read OPENALEX_API_KEY from env or project .env file if present."""
    key = os.environ.get("OPENALEX_API_KEY", "").strip()
    if key:
        return key
    env_file = Path(__file__).resolve().parent.parent / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() == "OPENALEX_API_KEY":
                val = v.strip().strip('"').strip("'")
                if val:
                    return val
    return None


class OpenAlexBudgetExhausted(RuntimeError):
    """Raised immediately when OpenAlex reports daily credit budget exhausted."""


class OpenAlexClient:
    """Polite OpenAlex API client with pacing, retries, optional API key, and certifi SSL."""

    def __init__(
        self,
        min_interval: float = 0.20,
        timeout: float = 30.0,
        max_retries: int = 6,
        api_key: str | None = None,
    ) -> None:
        self.min_interval = min_interval
        self.timeout = timeout
        self.max_retries = max_retries
        self.api_key = api_key if api_key is not None else load_openalex_api_key()
        self._last_request_ts = 0.0
        self.request_count = 0
        self.credits_used = 0
        self.credits_remaining: int | None = None
        self.session = requests.Session()
        self.session.headers.update(
            {
                "User-Agent": USER_AGENT,
                "Accept": "application/json",
            }
        )
        self.verify = (
            os.environ.get("REQUESTS_CA_BUNDLE")
            or os.environ.get("SSL_CERT_FILE")
            or certifi.where()
        )

    def _pace(self) -> None:
        now = time.monotonic()
        elapsed = now - self._last_request_ts
        if elapsed < self.min_interval:
            time.sleep(self.min_interval - elapsed)
        self._last_request_ts = time.monotonic()

    def get(self, endpoint: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        """Perform a GET request to an OpenAlex endpoint with exponential backoff."""
        url = (
            endpoint
            if endpoint.startswith("http")
            else f"{OPENALEX_BASE}/{endpoint.lstrip('/')}"
        )
        query = dict(params or {})
        query["mailto"] = MAILTO
        if self.api_key:
            query["api_key"] = self.api_key

        backoff = 1.5
        last_err: Exception | None = None
        for _ in range(self.max_retries):
            self._pace()
            self.request_count += 1
            try:
                resp = self.session.get(
                    url,
                    params=query,
                    timeout=self.timeout,
                    verify=self.verify,
                )
                used = resp.headers.get("X-RateLimit-Credits-Used")
                if used and used.isdigit():
                    self.credits_used += int(used)
                rem = resp.headers.get("X-RateLimit-Remaining")
                if rem and rem.isdigit():
                    self.credits_remaining = int(rem)

                if resp.status_code == 200:
                    return resp.json()
                if resp.status_code == 429:
                    body = resp.text[:400]
                    if "Insufficient budget" in body or "daily budget" in body:
                        raise OpenAlexBudgetExhausted(
                            f"OpenAlex daily credit budget exhausted (remaining={self.credits_remaining}): {body}"
                        )
                    retry_after = resp.headers.get("Retry-After")
                    wait = float(retry_after) if retry_after and retry_after.isdigit() else backoff
                    time.sleep(min(wait, 25.0))
                    backoff = min(backoff * 2.0, 25.0)
                    last_err = RuntimeError(f"HTTP 429 for {url}: {body}")
                    continue
                if resp.status_code in (500, 502, 503, 504):
                    time.sleep(min(backoff, 25.0))
                    backoff = min(backoff * 2.0, 25.0)
                    last_err = RuntimeError(f"HTTP {resp.status_code} for {url}: {resp.text[:200]}")
                    continue
                if resp.status_code == 404:
                    return {}
                resp.raise_for_status()
            except OpenAlexBudgetExhausted:
                raise
            except (requests.RequestException, ValueError) as exc:
                last_err = exc
                time.sleep(min(backoff, 20.0))
                backoff = min(backoff * 2.0, 20.0)

        raise RuntimeError(f"OpenAlex request failed after {self.max_retries} retries: {last_err}")

    def get_external_json(
        self,
        url: str,
        params: dict[str, Any] | None = None,
        min_interval: float = 0.12,
    ) -> dict[str, Any]:
        """Polite GET helper for ROR v2 and ORCID public APIs."""
        backoff = 1.0
        for _ in range(4):
            time.sleep(min_interval)
            try:
                resp = self.session.get(
                    url,
                    params=params,
                    timeout=self.timeout,
                    verify=self.verify,
                )
                if resp.status_code == 200:
                    return resp.json()
                if resp.status_code == 404:
                    return {}
                if resp.status_code in (429, 500, 502, 503, 504):
                    time.sleep(backoff)
                    backoff = min(backoff * 2.0, 15.0)
                    continue
            except (requests.RequestException, ValueError):
                time.sleep(backoff)
                backoff = min(backoff * 2.0, 15.0)
        return {}

    def count_works(self, filter_str: str) -> int:
        """Return exact count of works matching a filter string (costs 1 credit)."""
        data = self.get(
            "works",
            {"filter": filter_str, "per-page": 1, "select": "id"},
        )
        return int(data.get("meta", {}).get("count", 0))

    def iter_works(
        self,
        filter_str: str,
        select: str = WORK_SELECT_FIELDS,
        per_page: int = 200,
        max_works: int | None = None,
        sort: str | None = None,
    ) -> Iterator[dict[str, Any]]:
        """Iterate over works (cursor pagination when api_key is set; OpenAlex-documented page=1..50 when keyless)."""
        yielded = 0
        if self.api_key:
            cursor = "*"
            while cursor:
                params: dict[str, Any] = {
                    "filter": filter_str,
                    "select": select,
                    "per-page": per_page,
                    "cursor": cursor,
                }
                if sort:
                    params["sort"] = sort
                data = self.get("works", params)
                results = data.get("results") or []
                if not results:
                    break
                for work in results:
                    yield work
                    yielded += 1
                    if max_works is not None and yielded >= max_works:
                        return
                next_cursor = data.get("meta", {}).get("next_cursor")
                if not next_cursor or next_cursor == cursor:
                    break
                cursor = next_cursor
            return

        # Keyless mode: OpenAlex documents `page=1, 2, ...` up to 10,000 results (50 pages x 200)
        page = 1
        max_pages = max(1, 10000 // per_page)
        while page <= max_pages:
            params = {
                "filter": filter_str,
                "select": select,
                "per-page": per_page,
                "page": page,
            }
            if sort:
                params["sort"] = sort
            data = self.get("works", params)
            results = data.get("results") or []
            if not results:
                break
            for work in results:
                yield work
                yielded += 1
                if max_works is not None and yielded >= max_works:
                    return
            total_count = int((data.get("meta") or {}).get("count") or 0)
            if len(results) < per_page or (total_count > 0 and page * per_page >= total_count):
                break
            page += 1


def ensure_data_dir() -> Path:
    path = Path(__file__).resolve().parent.parent / "data" / "atlas"
    path.mkdir(parents=True, exist_ok=True)
    return path
