"""Spatial Science Atlas data pipeline shared utilities."""

from __future__ import annotations

import os
import ssl
import time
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
        """Iterate over works using cursor pagination (costs 1 credit per 200 works)."""
        cursor = "*"
        yielded = 0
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


def ensure_data_dir() -> Path:
    path = Path(__file__).resolve().parent.parent / "data" / "atlas"
    path.mkdir(parents=True, exist_ok=True)
    return path
