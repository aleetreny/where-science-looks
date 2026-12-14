#!/usr/bin/env python3
"""Step 3: Precision-first geoparsing of empirical study locations from title + abstract.

Strictly excludes author affiliations, institution strings, publisher names, and venue names.
Only parses ``title`` and ``abstract`` (or reconstructed ``abstract_inverted_index``).

Inputs:
  - ``data/atlas/works_raw.jsonl.gz``
  - ``data/atlas/geo_ref/{countries,cities,subnational_regions,disambiguation_rules}.json``

Outputs:
  - ``data/atlas/works_geoparsed.jsonl.gz``
  - ``data/atlas/geoparse_audit_sample_100.json``
  - ``data/atlas/geoparse_audit_sample_100.csv``

Usage:
    python atlas_pipeline/03_geoparse.py [--input PATH] [--output PATH] [--limit N]
"""

from __future__ import annotations

import argparse
import csv
import gzip
import json
import logging
import random
import re
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Any

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("03_geoparse")

REPO_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = REPO_ROOT / "data" / "atlas"
GEO_REF_DIR = DATA_DIR / "geo_ref"

# Boilerplate/copyright/funding tails & pasted affiliation/bio headers in OpenAlex abstracts
BOILERPLATE_PATTERNS = [
    re.compile(r"(?:©|\(c\)|copyright)\s*\d{4}.*$", re.IGNORECASE),
    re.compile(r"\bAll rights reserved\.?.*$", re.IGNORECASE),
    re.compile(r"\bPublished by [A-Z][A-Za-z0-9\s,&\.\-]{2,80}\.?.*$"),
    re.compile(r"\bThis (?:work|research|study) was (?:supported|funded) by\b.*$", re.IGNORECASE),
    re.compile(r"\bsponsored by the [A-Z][A-Za-z0-9\s,&\(\)\-]{2,120}", re.IGNORECASE),
    # Strip pasted author-affiliation headers preceding literal 'ABSTRACT' (including glued 'email@orgABSTRACTThe')
    re.compile(r"^.{0,900}?(?:University|Institute|Department|School|College|@).{0,500}?(?:^|[\s.;:a-z0-9])ABSTRACT(?=\b|[A-Z])"),
    # Strip pasted affiliation blocks with leading letter markers (e.g. "b Department of Economics, ..., UK.")
    re.compile(
        r"(?:^|\.\s*|\b[a-f]\s+)(?:Department|School|Faculty|Institute|Center|Centre|College|Laboratory)\s+"
        r"(?:of|for)\s+[^.;\n]{2,140}(?:,\s*[A-Z][A-Za-z\.\s\-]{1,40}){1,3}\.?"
    ),
    # Strip IEEE/Springer author biography sentences pasted into abstract_inverted_index
    re.compile(
        r"\b(?:received\s+the\s+(?:B\.?S\.?|M\.?S\.?|Ph\.?D\.?|master'?s|bachelor'?s)\s+degree|"
        r"is\s+(?:currently\s+)?(?:a|the)\s+(?:Head|Chair|Full|Associate|Assistant)\s+Professor|"
        r"worked\s+on\s+applications\s+of\b)[^.\n]{0,220}\.?",
        re.IGNORECASE,
    ),
    # Strip book-review publisher imprints (e.g., "London: Routledge (2021)", "Cham, Switzerland: Springer Nature")
    re.compile(
        r"\b[A-Z][A-Za-z\-\s]{2,28}(?:,\s*[A-Z][A-Za-z\.\-\s]{2,24})?\s*:\s*"
        r"(?:Routledge|Springer(?:\s+Nature)?|Wiley|Elsevier|SAGE|Palgrave(?:\s+Macmillan)?|"
        r"Edward Elgar(?:\s+Publishing)?|Zed Books|MIT Press|Oxford University Press|"
        r"Cambridge University Press|Princeton University Press|University of [A-Za-z\s]+ Press|"
        r"Policy Press|Bristol University Press|Ashgate|Pearson|Bloomsbury|Verso|Taylor\s*&\s*Francis)\b"
    ),
]

# Ambiguous place names that also frequently appear as human first names in abstracts/author lists
PERSON_FIRSTNAME_PLACES = {
    "Dominica",
    "Florence",
    "Milan",
    "Virginia",
    "Victoria",
    "Charlotte",
    "Sofia",
    "Austin",
    "Sydney",
    "Orlando",
    "Nancy",
    "Jordan",
    "Chad",
    "Georgia",
    "Helena",
    "Regina",
    "Salvador",
    "Santiago",
    "Dublin",
}

NON_PERSON_NEXT_WORD_RE = re.compile(
    r"^\s+(?:City|State|County|Region|Province|University|Metropolitan|Metro|Area|Valley|"
    r"River|Bay|Island|Islands|Beach|Harbor|Harbour|Basin|Peninsula|Airport|Port|Street|"
    r"Avenue|Road|Line|Station|Subway|Rail|Bus|Transit|Transport|Housing|Urban|Municipal|"
    r"Government|Council|Police|Health|Institute|Center|Centre|School|College|Hospital|"
    r"Museum|Park|Square|Bridge|Tower|District|Municipality|Prefecture|Department|Ministry|"
    r"Bureau|Office|Agency|Authority|Commission|Board|Trains|Fire|Mobility|Memory|Douglas|"
    r"Australia|Italy|USA|US|UK|Canada|Chile|Spain|France|Ireland|Bulgaria|Brazil|El|Using|"
    r"And|In|Of|For|From|With|By|At|On|To|As|Is|Are|Was|Were|Has|Have|Had|Can|Will|May|"
    r"Working|Tech|Central|North|South|East|West|Greater)\b"
)

# Institutional name masking so university mentions inside abstracts do not trigger city/state names
INSTITUTION_MASK_PATTERNS = [
    re.compile(
        r"\b(?:University|Institute|School|College|Department|Faculty|Center|Centre|Laboratory)\s+"
        r"(?:of|for)\s+[A-Z][A-Za-z\-]+(?:\s+[A-Z][A-Za-z\-]+){0,3}\b"
    ),
    re.compile(
        r"\b[A-Z][A-Za-z\-]+(?:\s+[A-Z][A-Za-z\-]+){0,2}\s+"
        r"(?:University|Institute of Technology|School of Economics|Polytechnic|Press)\b"
    ),
]

GLOBAL_SCOPE_RE = re.compile(
    r"\b(?:global(?:ly)?|worldwide|world's cities|around the world|across the world|"
    r"cross-national|cross-country|international comparison|"
    r"(?:\d{2,3})\s+(?:countries|nations|cities worldwide)|"
    r"global\s+(?:south|north|cities|urban|scale|population|migration|mobility))\b",
    re.IGNORECASE,
)


def reconstruct_abstract(work: dict[str, Any]) -> str:
    """Return plain abstract string from either ``abstract`` or OpenAlex ``abstract_inverted_index``."""
    raw_abs = work.get("abstract")
    if isinstance(raw_abs, str) and raw_abs.strip():
        return raw_abs.strip()
    inv = work.get("abstract_inverted_index")
    if not isinstance(inv, dict) or not inv:
        return ""
    max_pos = -1
    for positions in inv.values():
        if positions:
            m = max(positions)
            if m > max_pos:
                max_pos = m
    if max_pos < 0:
        return ""
    tokens = [""] * (max_pos + 1)
    for word, positions in inv.items():
        for p in positions:
            if 0 <= p <= max_pos:
                tokens[p] = word
    return " ".join(t for t in tokens if t).strip()


def _mask_spans(text: str, pattern: re.Pattern[str]) -> str:
    """Replace matched spans with equal-length spaces to preserve character offsets."""
    return pattern.sub(lambda m: " " * (m.end() - m.start()), text)


def _clean_text_for_geoparse(text: str, masked_phrase_re: re.Pattern[str] | None) -> str:
    """Strip copyright/funding boilerplate and mask false-positive idioms & university names."""
    if not text:
        return ""
    cleaned = text
    for bp in BOILERPLATE_PATTERNS:
        cleaned = _mask_spans(cleaned, bp)
    if masked_phrase_re is not None:
        cleaned = _mask_spans(cleaned, masked_phrase_re)
    for ip in INSTITUTION_MASK_PATTERNS:
        cleaned = _mask_spans(cleaned, ip)
    return cleaned


@dataclass
class GazetteerEntry:
    entity_type: str  # "city" | "subnational" | "country"
    entity_id: str  # city_id or country ISO2
    country_iso2: str
    canonical_name: str
    alias: str
    strict_case: bool
    context_required: bool
    homonym_key: str | None = None


class GeoParser:
    """Precision-first study-location geoparser backed by data/atlas/geo_ref/."""

    def __init__(self, geo_ref_dir: Path = GEO_REF_DIR) -> None:
        self.geo_ref_dir = geo_ref_dir
        self.countries: list[dict[str, Any]] = json.loads(
            (geo_ref_dir / "countries.json").read_text(encoding="utf-8")
        )
        self.cities: list[dict[str, Any]] = json.loads(
            (geo_ref_dir / "cities.json").read_text(encoding="utf-8")
        )
        self.subnational: dict[str, list[str]] = json.loads(
            (geo_ref_dir / "subnational_regions.json").read_text(encoding="utf-8")
        )
        self.rules: dict[str, Any] = json.loads(
            (geo_ref_dir / "disambiguation_rules.json").read_text(encoding="utf-8")
        )

        self.countries_by_iso2 = {c["iso2"]: c for c in self.countries}
        self.cities_by_id = {c["city_id"]: c for c in self.cities}

        self.context_required_set = set(self.rules.get("context_required_tokens", []))
        self.never_standalone_set = set(self.rules.get("never_standalone", []))
        self.homonyms: dict[str, dict[str, Any]] = self.rules.get("homonym_disambiguation", {})

        # Compile masked phrase regex (longest first, word-boundary anchored)
        masked_phrases = sorted(
            {p.strip() for p in self.rules.get("masked_phrases", []) if p.strip()},
            key=len,
            reverse=True,
        )
        if masked_phrases:
            self.masked_phrase_re: re.Pattern[str] | None = re.compile(
                r"(?<!\w)(?:" + "|".join(re.escape(p) for p in masked_phrases) + r")(?!\w)",
                re.IGNORECASE,
            )
        else:
            self.masked_phrase_re = None

        # Context validation regexes
        preps = self.rules.get("geo_context_prepositions", [])
        nouns = self.rules.get("geo_context_nouns", [])
        neg_cues = self.rules.get("negative_local_cues", [])

        self.geo_prep_re = re.compile(
            r"\b(?:" + "|".join(re.escape(p) for p in sorted(preps, key=len, reverse=True)) + r")\b",
            re.IGNORECASE,
        )
        self.geo_noun_re = re.compile(
            r"\b(?:" + "|".join(re.escape(n) for n in sorted(nouns, key=len, reverse=True)) + r")\b",
            re.IGNORECASE,
        )
        self.neg_cue_re = re.compile(
            r"\b(?:" + "|".join(re.escape(c) for c in sorted(neg_cues, key=len, reverse=True)) + r")\b",
            re.IGNORECASE,
        )

        # Build unified alias table (cities > subnational > countries, longest alias first)
        self.alias_map: dict[str, GazetteerEntry] = {}
        self._build_matcher()

    def _register_alias(self, entry: GazetteerEntry) -> None:
        alias = entry.alias.strip()
        if not alias or len(alias) < 2:
            return
        # Skip aliases in never_standalone unless it's Georgia (handled by homonym rule)
        if alias in self.never_standalone_set and alias not in self.homonyms:
            return
        # Only register if not already owned by a higher-priority entity
        if alias in self.alias_map:
            return
        self.alias_map[alias] = entry

    def _build_matcher(self) -> None:
        # Priority 1: Cities
        for city in self.cities:
            city_id = city["city_id"]
            iso2 = city["country_iso2"]
            for alias in city.get("aliases", []):
                alias = alias.strip()
                if not alias:
                    continue
                is_homonym = alias if alias in self.homonyms else None
                self._register_alias(
                    GazetteerEntry(
                        entity_type="city",
                        entity_id=city_id,
                        country_iso2=iso2,
                        canonical_name=city["name"],
                        alias=alias,
                        strict_case=True,  # Always preserve case for cities to eliminate common-word FPs
                        context_required=(alias in self.context_required_set),
                        homonym_key=is_homonym,
                    )
                )

        # Priority 2: Subnational regions (including Georgia handled via homonym rule)
        for iso2, region_names in self.subnational.items():
            if iso2 not in self.countries_by_iso2:
                continue
            for alias in region_names:
                alias = alias.strip()
                if not alias:
                    continue
                self._register_alias(
                    GazetteerEntry(
                        entity_type="subnational",
                        entity_id=iso2,
                        country_iso2=iso2,
                        canonical_name=alias,
                        alias=alias,
                        strict_case=True,
                        context_required=(alias in self.context_required_set),
                        homonym_key=(alias if alias in self.homonyms else None),
                    )
                )

        # Priority 3: Countries
        for country in self.countries:
            iso2 = country["iso2"]
            for alias in country.get("aliases", []):
                alias = alias.strip()
                if not alias or len(alias) < 2:
                    continue
                # Skip standalone "US" (keep U.S./USA/US cities); "UK" is kept with strict-case context rules
                if alias == "US":
                    continue
                self._register_alias(
                    GazetteerEntry(
                        entity_type="country",
                        entity_id=iso2,
                        country_iso2=iso2,
                        canonical_name=country["name"],
                        alias=alias,
                        strict_case=True,
                        context_required=(alias in self.context_required_set),
                        homonym_key=(alias if alias in self.homonyms else None),
                    )
                )

        # Ensure "Georgia" is registered with its dedicated homonym rule
        if "Georgia" not in self.alias_map:
            self.alias_map["Georgia"] = GazetteerEntry(
                entity_type="country",
                entity_id="GE",
                country_iso2="GE",
                canonical_name="Georgia",
                alias="Georgia",
                strict_case=True,
                context_required=True,
                homonym_key="Georgia",
            )

        # Compile single case-sensitive longest-first regex for blazing fast matching
        sorted_aliases = sorted(self.alias_map.keys(), key=len, reverse=True)
        # Careful word boundaries for tokens ending in "." (e.g., "U.S.", "U.S.A.", "Washington, D.C.")
        parts: list[str] = []
        for a in sorted_aliases:
            parts.append(re.escape(a) + r"(?!\w)")
        self.master_re = re.compile(r"(?<!\w)(?:" + "|".join(parts) + r")")

    def _has_any_cue(self, text: str, cues: list[str]) -> bool:
        if not cues:
            return False
        for cue in cues:
            if re.search(r"(?<!\w)" + re.escape(cue) + r"(?!\w)", text, re.IGNORECASE):
                return True
        return False

    def _resolve_homonym(
        self, entry: GazetteerEntry, full_text: str
    ) -> tuple[str, str, str] | None:
        """Resolve homonyms like Georgia (US vs GE), Cambridge (GB vs MA), London (GB vs ON).

        Returns ``(entity_type, entity_id, country_iso2)`` or ``None`` if rejected.
        """
        rule = self.homonyms.get(entry.homonym_key or "")
        if not rule:
            return (entry.entity_type, entry.entity_id, entry.country_iso2)

        if entry.homonym_key == "Georgia":
            is_us = self._has_any_cue(full_text, rule.get("us_cues", []))
            is_ge = self._has_any_cue(full_text, rule.get("ge_cues", []))
            if is_us and not is_ge:
                return ("subnational", "US", "US")
            if is_ge and not is_us:
                return ("country", "GE", "GE")
            # Ambiguous Georgia with neither US nor Caucasus cue -> reject (precision-first!)
            return None

        # Check explicit exclusion cues (e.g. "Portland cement", "Santiago de Compostela", "Paris, Texas")
        if self._has_any_cue(full_text, rule.get("exclude_cues", [])):
            return None

        # Check alternate-city/country cues (e.g. London Ontario, Cambridge MA, Birmingham AL)
        if self._has_any_cue(full_text, rule.get("alt_cues", [])):
            alt_city = rule.get("alt_city_id")
            if alt_city and alt_city in self.cities_by_id:
                c = self.cities_by_id[alt_city]
                return ("city", alt_city, c["country_iso2"])
            alt_country = rule.get("alt_country")
            if alt_country:
                return ("subnational", alt_country, alt_country)
            return None

        # If rule demands primary_cues (e.g. San Jose -> must have California/Bay Area/Silicon Valley)
        primary_cues = rule.get("primary_cues")
        if primary_cues is not None:
            if not self._has_any_cue(full_text, primary_cues):
                return None

        default_city = rule.get("default_city_id")
        if default_city and default_city in self.cities_by_id:
            c = self.cities_by_id[default_city]
            return ("city", default_city, c["country_iso2"])

        return (entry.entity_type, entry.entity_id, entry.country_iso2)

    def _passes_local_context(
        self,
        raw_text: str,
        start: int,
        end: int,
        field: str,
        surface: str,
        context_required: bool,
        other_countries_in_doc: set[str],
        country_iso2: str,
    ) -> bool:
        """Evaluate local window around a candidate mention to block false positives."""
        # Tight window (±30 chars) for negative method/affiliation/surname cues
        tight_left = raw_text[max(0, start - 28) : start]
        tight_right = raw_text[end : min(len(raw_text), end + 28)]
        tight_window = f"{tight_left} {tight_right}"

        # Reject surname/citation pattern like "Jordan (2021)", "Jordan et al.",
        # "Ford, Kempson and England 1996", or "A. Jordan" (without blocking "India 2011" / "London 2012")
        if re.search(r"^\s*(?:et\s+al\.|\(\d{4}\)|and\s+[A-Z][a-z]+\s*\(?\d{4}\)?)", tight_right):
            return False
        if re.search(r"\band\s+$", tight_left) and re.search(r"^\s*,?\s*(?:19|20)\d{2}\b", tight_right):
            return False
        if re.search(r"\b[A-Z]\.\s*$", tight_left):
            return False
        # Reject person full-name patterns for ambiguous first-name places (e.g. "Milan Bouchet-Valat",
        # "Florence Maillochon", "Dominica D'Arcangelo", "Virginia Zarulli")
        if surface in PERSON_FIRSTNAME_PLACES:
            if re.search(r"^\s+[A-Z][a-zÀ-ÿ'\-]{2,}\b", tight_right) and not NON_PERSON_NEXT_WORD_RE.search(
                tight_right
            ):
                return False
            # Reject famous demographer/statistician surname list e.g. "(e.g., Dublin, Fischer, Lotka, Pearson)"
            if surface == "Dublin" and re.search(r"^\s*,\s*(?:Fischer|Lotka|Pearson)\b", tight_right):
                return False
        if self.neg_cue_re.search(tight_window):
            return False

        if not context_required:
            return True

        # Context-required tokens: require either geographic preposition+noun in ±95 chars,
        # OR title match with preposition/colon, OR corroboration by same country in doc.
        win_left = raw_text[max(0, start - 95) : start]
        win_right = raw_text[end : min(len(raw_text), end + 95)]
        window = f"{win_left} {win_right}"

        has_prep = bool(self.geo_prep_re.search(win_left[-35:])) or bool(
            re.search(r"^\s*[:,;\-\(]", win_right)
        )
        has_geo_noun = bool(self.geo_noun_re.search(window))

        if country_iso2 in other_countries_in_doc and (has_prep or has_geo_noun):
            return True
        if field == "title" and (has_prep or has_geo_noun):
            return True
        if has_prep and has_geo_noun:
            return True
        return False

    def parse_text(self, title: str, abstract: str) -> dict[str, Any]:
        """Extract empirical study countries, cities, scope, confidence, and evidence mentions."""
        title_raw = (title or "").strip()
        abstract_raw = (abstract or "").strip()
        full_raw = f"{title_raw}. {abstract_raw}".strip()

        title_clean = _clean_text_for_geoparse(title_raw, self.masked_phrase_re)
        abstract_clean = _clean_text_for_geoparse(abstract_raw, self.masked_phrase_re)

        # Pass 1: collect raw regex hits from title and abstract
        raw_hits: list[tuple[str, int, int, str, GazetteerEntry, str]] = []
        for field_name, raw_txt, clean_txt in (
            ("title", title_raw, title_clean),
            ("abstract", abstract_raw, abstract_clean),
        ):
            if not clean_txt:
                continue
            for m in self.master_re.finditer(clean_txt):
                surface = m.group(0)
                entry = self.alias_map.get(surface)
                if entry is None:
                    continue
                raw_hits.append((field_name, m.start(), m.end(), surface, entry, raw_txt))

        # Collect unambiguous countries found in document to help corroborate context-gated cities
        unambiguous_countries: set[str] = set()
        for _, _, _, _, entry, _ in raw_hits:
            if not entry.context_required and entry.homonym_key is None:
                unambiguous_countries.add(entry.country_iso2)

        # Pass 2: disambiguate homonyms and apply local context gate
        mentions: list[dict[str, Any]] = []
        study_countries: list[str] = []
        study_cities: list[str] = []
        country_seen: set[str] = set()
        city_seen: set[str] = set()

        title_match_count = 0
        high_conf_count = 0

        for field_name, start, end, surface, entry, raw_txt in raw_hits:
            resolved = self._resolve_homonym(entry, full_raw)
            if resolved is None:
                continue
            ent_type, ent_id, iso2 = resolved

            if not self._passes_local_context(
                raw_text=raw_txt,
                start=start,
                end=end,
                field=field_name,
                surface=surface,
                context_required=entry.context_required,
                other_countries_in_doc=unambiguous_countries,
                country_iso2=iso2,
            ):
                continue

            snip_start = max(0, start - 55)
            snip_end = min(len(raw_txt), end + 55)
            snippet = raw_txt[snip_start:snip_end].replace("\n", " ").strip()

            mentions.append(
                {
                    "entity_type": ent_type,
                    "entity_id": ent_id,
                    "country_iso2": iso2,
                    "surface": surface,
                    "field": field_name,
                    "snippet": snippet,
                }
            )
            if field_name == "title":
                title_match_count += 1
            if not entry.context_required:
                high_conf_count += 1

            if ent_type == "city" and ent_id not in city_seen:
                city_seen.add(ent_id)
                study_cities.append(ent_id)
            if iso2 not in country_seen:
                country_seen.add(iso2)
                study_countries.append(iso2)

        # Determine geographic scope
        is_global_cue = bool(GLOBAL_SCOPE_RE.search(full_raw))
        if len(study_countries) >= 6 or (is_global_cue and len(study_countries) == 0):
            geo_scope = "global"
        elif study_cities:
            geo_scope = "city" if len(study_countries) <= 2 else "multi_country"
        elif len(study_countries) == 1:
            geo_scope = "country"
        elif 2 <= len(study_countries) <= 5:
            geo_scope = "multi_country"
        else:
            geo_scope = "unspecified"

        # Determine confidence
        if not study_countries:
            geo_confidence = "none"
        elif title_match_count > 0 or len(mentions) >= 2 or high_conf_count >= 1:
            geo_confidence = "high" if (title_match_count > 0 or len(mentions) >= 2) else "medium"
        else:
            geo_confidence = "low"

        # Deduplicate mentions list to compact representative evidence (max 12 per paper)
        compact_mentions: list[dict[str, Any]] = []
        seen_m_keys: set[tuple[str, str, str]] = set()
        for m in mentions:
            k = (m["entity_type"], m["entity_id"], m["field"])
            if k not in seen_m_keys:
                seen_m_keys.add(k)
                compact_mentions.append(m)
                if len(compact_mentions) >= 12:
                    break

        return {
            "study_countries": study_countries,
            "study_cities": study_cities,
            "geo_scope": geo_scope,
            "geo_confidence": geo_confidence,
            "has_global_cue": is_global_cue,
            "mention_count": len(mentions),
            "mentions": compact_mentions,
        }

    def parse_work(self, work: dict[str, Any]) -> dict[str, Any]:
        """Parse an OpenAlex work dict (using strictly title + abstract)."""
        title = work.get("title") or ""
        abstract = reconstruct_abstract(work)
        parsed = self.parse_text(title, abstract)
        return {
            "id": work.get("id"),
            "has_abstract": bool(abstract),
            **parsed,
        }


def build_stratified_audit_sample(
    records: list[dict[str, Any]],
    sample_size: int = 100,
    seed: int = 42,
) -> list[dict[str, Any]]:
    """Build a deterministic stratified 100-paper audit sample for precision/recall verification."""
    rng = random.Random(seed)
    buckets: dict[str, list[dict[str, Any]]] = {
        "city_tagged": [],
        "country_only": [],
        "multi_or_low_conf": [],
        "untagged_or_global": [],
    }
    for rec in records:
        if rec["geo_scope"] in {"unspecified", "global"} and not rec["study_countries"]:
            buckets["untagged_or_global"].append(rec)
        elif rec["geo_confidence"] == "low" or len(rec["study_countries"]) >= 3:
            buckets["multi_or_low_conf"].append(rec)
        elif rec["study_cities"]:
            buckets["city_tagged"].append(rec)
        else:
            buckets["country_only"].append(rec)

    quotas = {
        "city_tagged": 35,
        "country_only": 35,
        "multi_or_low_conf": 15,
        "untagged_or_global": 15,
    }
    sampled: list[dict[str, Any]] = []
    used_ids: set[str] = set()

    for bname, quota in quotas.items():
        pool = list(buckets[bname])
        rng.shuffle(pool)
        take = pool[:quota]
        for item in take:
            used_ids.add(str(item["id"]))
            sampled.append({**item, "audit_stratum": bname})

    # Top up if any stratum had fewer items than its quota
    if len(sampled) < sample_size:
        remainder = [r for r in records if str(r["id"]) not in used_ids]
        rng.shuffle(remainder)
        for item in remainder[: sample_size - len(sampled)]:
            sampled.append({**item, "audit_stratum": "top_up"})

    return sampled[:sample_size]


def run_geoparsing_pipeline(
    input_path: Path,
    output_path: Path,
    geo_ref_dir: Path = GEO_REF_DIR,
    limit: int | None = None,
) -> dict[str, Any]:
    """Run geoparsing over works_raw.jsonl.gz and emit works_geoparsed.jsonl.gz + audit sample."""
    parser = GeoParser(geo_ref_dir=geo_ref_dir)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    total = 0
    with_abstract = 0
    scope_counts: Counter[str] = Counter()
    conf_counts: Counter[str] = Counter()
    country_counts: Counter[str] = Counter()
    city_counts: Counter[str] = Counter()

    # Keep lightweight audit candidates in memory (reservoir/list up to 50k is tiny)
    audit_pool: list[dict[str, Any]] = []

    opener_in = gzip.open if str(input_path).endswith(".gz") else open
    opener_out = gzip.open if str(output_path).endswith(".gz") else open

    with (
        opener_in(input_path, "rt", encoding="utf-8") as fin,
        opener_out(output_path, "wt", encoding="utf-8") as fout,
    ):
        for line in fin:
            line = line.strip()
            if not line:
                continue
            work = json.loads(line)
            res = parser.parse_work(work)
            fout.write(json.dumps(res, ensure_ascii=False) + "\n")

            total += 1
            if res["has_abstract"]:
                with_abstract += 1
            scope_counts[res["geo_scope"]] += 1
            conf_counts[res["geo_confidence"]] += 1
            for iso2 in res["study_countries"]:
                country_counts[iso2] += 1
            for cid in res["study_cities"]:
                city_counts[cid] += 1

            # Store lightweight summary for deterministic audit sampling
            audit_pool.append(
                {
                    "id": res["id"],
                    "title": (work.get("title") or "")[:220],
                    "publication_year": work.get("publication_year"),
                    "type": work.get("type"),
                    "has_abstract": res["has_abstract"],
                    "study_countries": res["study_countries"],
                    "study_cities": res["study_cities"],
                    "geo_scope": res["geo_scope"],
                    "geo_confidence": res["geo_confidence"],
                    "mentions": res["mentions"][:4],
                }
            )

            if total % 5000 == 0:
                logger.info("Geoparsed %d works...", total)
            if limit is not None and total >= limit:
                break

    # Export deterministic 100-paper stratified audit sample
    audit_sample = build_stratified_audit_sample(audit_pool, sample_size=100, seed=42)
    audit_json_path = output_path.parent / "geoparse_audit_sample_100.json"
    audit_csv_path = output_path.parent / "geoparse_audit_sample_100.csv"
    audit_json_path.write_text(json.dumps(audit_sample, ensure_ascii=False, indent=2), encoding="utf-8")

    with open(audit_csv_path, "w", encoding="utf-8", newline="") as cfh:
        writer = csv.writer(cfh)
        writer.writerow(
            [
                "id",
                "audit_stratum",
                "publication_year",
                "type",
                "title",
                "geo_scope",
                "geo_confidence",
                "study_countries",
                "study_cities",
                "evidence_snippets",
            ]
        )
        for row in audit_sample:
            snips = " | ".join(
                f"[{m['field']}:{m['surface']}->{m['entity_id']}] {m['snippet']}"
                for m in row.get("mentions", [])
            )
            writer.writerow(
                [
                    row["id"],
                    row["audit_stratum"],
                    row["publication_year"],
                    row["type"],
                    row["title"],
                    row["geo_scope"],
                    row["geo_confidence"],
                    ",".join(row["study_countries"]),
                    ",".join(row["study_cities"]),
                    snips,
                ]
            )

    summary = {
        "total_works": total,
        "with_abstract": with_abstract,
        "abstract_rate": round(with_abstract / total, 4) if total else 0.0,
        "geo_tagged_works": total - scope_counts["unspecified"],
        "geo_tagged_with_country": sum(1 for r in audit_pool if r["study_countries"]),
        "geo_tagged_with_city": sum(1 for r in audit_pool if r["study_cities"]),
        "distinct_countries": len(country_counts),
        "distinct_cities": len(city_counts),
        "scope_distribution": dict(scope_counts),
        "confidence_distribution": dict(conf_counts),
        "top_15_countries": country_counts.most_common(15),
        "top_15_cities": city_counts.most_common(15),
        "audit_sample_path": str(audit_json_path),
    }
    logger.info("Geoparsing complete: %s", json.dumps(summary, indent=2))
    return summary


def main() -> None:
    ap = argparse.ArgumentParser(description="Precision-first geoparsing of the Where Science Looks corpus.")
    ap.add_argument("--input", type=Path, default=DATA_DIR / "works_raw.jsonl.gz")
    ap.add_argument("--output", type=Path, default=DATA_DIR / "works_geoparsed.jsonl.gz")
    ap.add_argument("--geo-ref", type=Path, default=GEO_REF_DIR)
    ap.add_argument("--limit", type=int, default=None)
    args = ap.parse_args()
    run_geoparsing_pipeline(args.input, args.output, args.geo_ref, limit=args.limit)


if __name__ == "__main__":
    main()
