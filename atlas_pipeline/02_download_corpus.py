"""Step 2: Download real OpenAlex corpus (Stream A + Stream B), match groups locally,
link preprint<->journal duplicates, and generate atlas_pipeline/DOWNLOAD_REPORT.md.

Outputs:
  data/atlas/works_raw.jsonl.gz
  atlas_pipeline/DOWNLOAD_REPORT.md
"""

from __future__ import annotations

import gzip
import json
import re
import sys
import time
import unicodedata
from collections import Counter, defaultdict
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from atlas_pipeline import (
    CORE_TOPIC_IDS,
    RELEVANT_SUBFIELD_NAMES,
    RELEVANT_TITLE_KEYWORDS,
    OpenAlexBudgetExhausted,
    OpenAlexClient,
    ensure_data_dir,
    strip_openalex_prefix,
)

CORE_TOPIC_SET = set(CORE_TOPIC_IDS)

# Broad subfield filter for multidisciplinary PIs & institutes
STRICT_SPATIAL_SUBFIELDS = {
    "Urban Studies",
    "Geography, Planning and Development",
    "Transportation",
    "Demography",
    "Economics and Econometrics",
    "Development",
    "Nature and Landscape Conservation",
    "Architecture",
    "Global and Planetary Change",
    "Building and Construction",
}


def norm_title(title: str | None) -> str:
    if not title:
        return ""
    s = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"<[^>]+>", " ", s)
    s = re.sub(r"[^a-z0-9\s]", " ", s.lower())
    return re.sub(r"\s+", " ", s).strip()


def first_author_surname(work: dict[str, Any]) -> str:
    authorships = work.get("authorships") or []
    if not authorships:
        return ""
    name = (authorships[0].get("author") or {}).get("display_name") or ""
    tokens = norm_title(name).split()
    return tokens[-1] if tokens else ""


def is_spatially_relevant(work: dict[str, Any], core_source_ids: set[str]) -> bool:
    """Check whether a work belongs to Spatial Data Science, Urban Science, Demography, or Mobility."""
    pl = work.get("primary_location") or {}
    src = pl.get("source") or {}
    sid = strip_openalex_prefix(src.get("id"))
    if sid and sid in core_source_ids:
        return True

    # Check topics
    for t in [work.get("primary_topic")] + list(work.get("topics") or []):
        if not t:
            continue
        tid = strip_openalex_prefix(t.get("id"))
        if tid in CORE_TOPIC_SET:
            return True
        subf = (t.get("subfield") or {}).get("display_name")
        if subf in STRICT_SPATIAL_SUBFIELDS:
            return True

    # Check title keywords for multidisciplinary journals (Nature, Science, PNAS, arXiv, EPJ, etc.)
    title_l = (work.get("title") or "").lower()
    if any(kw in title_l for kw in RELEVANT_TITLE_KEYWORDS):
        pt_subf = ((work.get("primary_topic") or {}).get("subfield") or {}).get("display_name")
        if not pt_subf or pt_subf in RELEVANT_SUBFIELD_NAMES:
            return True

    return False


def compile_group_matchers(groups: list[dict[str, Any]]) -> list[dict[str, Any]]:
    compiled = []
    for g in groups:
        strong_res = [
            re.compile(re.escape(p), re.IGNORECASE)
            for p in g.get("strong_patterns", [])
            if p
        ]
        # Word-boundary regex for short acronyms/department names scoped to parent institution
        scoped_res = []
        for p in g.get("parent_scoped_patterns", []):
            if not p:
                continue
            if len(p) <= 6 and p.isalpha():
                scoped_res.append(re.compile(rf"\b{re.escape(p)}\b"))  # case-sensitive for short acronyms!
            else:
                scoped_res.append(re.compile(re.escape(p), re.IGNORECASE))

        inst_name_words = norm_title(g.get("institution_name", ""))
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
                "openalex_inst_id": g.get("openalex_inst_id"),
                "parent_inst_id": g.get("parent_inst_id"),
                "parent_inst_name_norm": inst_name_words,
                "strong_res": strong_res,
                "scoped_res": scoped_res,
                "pi_ids": pi_ids,
                "inst_verified_pi_ids": inst_verified_pi_ids,
            }
        )
    return compiled


def match_work_to_groups(
    work: dict[str, Any],
    matchers: list[dict[str, Any]],
    relevant: bool,
) -> list[dict[str, Any]]:
    """Match a single work locally to all registered research groups."""
    authorships = work.get("authorships") or []
    if not authorships:
        return []

    # Pre-extract per-authorship structures for speed
    parsed_auth = []
    for a in authorships:
        aid = strip_openalex_prefix((a.get("author") or {}).get("id"))
        inst_ids = {
            strip_openalex_prefix(inst.get("id"))
            for inst in (a.get("institutions") or [])
            if inst.get("id")
        }
        raw_affs = [s for s in (a.get("raw_affiliation_strings") or []) if s]
        raw_joined = " | ".join(raw_affs)
        parsed_auth.append((aid, inst_ids, raw_joined))

    matched: list[dict[str, Any]] = []
    for m in matchers:
        methods: set[str] = set()
        oa_inst = m["openalex_inst_id"]
        parent_inst = m["parent_inst_id"]
        is_dedicated = m["entity_type"] == "standalone_institute" and m["standalone_filter_mode"] == "all_works"

        for aid, inst_ids, raw_joined in parsed_auth:
            # 1. Standalone institute ROR/OpenAlex ID match
            if oa_inst and oa_inst in inst_ids:
                if is_dedicated or relevant:
                    methods.add("standalone_inst")

            # 2. Strong affiliation pattern match — strictly scoped to parent institution for university_labs
            #    when OpenAlex provides institution IDs (prevents cross-university collisions like "Transport Planning").
            if raw_joined and (is_dedicated or relevant):
                is_univ = m["entity_type"] != "standalone_institute" and bool(parent_inst)
                parent_ok = (
                    (not is_univ)
                    or (parent_inst in inst_ids)
                    or (
                        len(inst_ids) == 0
                        and bool(m["parent_inst_name_norm"])
                        and m["parent_inst_name_norm"] in norm_title(raw_joined)
                    )
                )
                if parent_ok:
                    for rx in m["strong_res"]:
                        if rx.search(raw_joined):
                            methods.add("affiliation_strong")
                            break

            # 3. Parent-scoped affiliation pattern match
            if raw_joined and parent_inst and (parent_inst in inst_ids):
                for rx in m["scoped_res"]:
                    if rx.search(raw_joined):
                        if is_dedicated or relevant:
                            methods.add("affiliation_parent_scoped")
                        break

            # 4. Verified PI author match — strictly scoped to parent/standalone institution
            #    (or unattributed preprints with len(inst_ids) == 0) so mobile PIs never leak
            #    prior/external-university papers into an atlas group.
            if aid and aid in m["pi_ids"]:
                has_parent = (
                    (bool(parent_inst) and parent_inst in inst_ids)
                    or (bool(oa_inst) and oa_inst in inst_ids)
                    or (
                        bool(raw_joined)
                        and bool(m["parent_inst_name_norm"])
                        and m["parent_inst_name_norm"] in norm_title(raw_joined)
                    )
                )
                no_inst_listed = len(inst_ids) == 0
                if has_parent and (is_dedicated or relevant):
                    methods.add("verified_pi")
                elif no_inst_listed and relevant:
                    methods.add("verified_pi")

        if methods:
            matched.append(
                {
                    "group_id": m["group_id"],
                    "match_methods": sorted(methods),
                }
            )
    return matched


def chunked(items: list[str], size: int) -> list[list[str]]:
    return [items[i : i + size] for i in range(0, len(items), size)]


def link_preprints_and_journals(works_by_id: dict[str, dict[str, Any]]) -> dict[str, int]:
    """Link preprint<->journal duplicates using normalized title + first author surname."""
    # Group works by normalized title
    by_norm_title: dict[str, list[str]] = defaultdict(list)
    for wid, w in works_by_id.items():
        nt = norm_title(w.get("title"))
        if len(nt) >= 18:  # skip ultra-short generic titles like "editorial" / "erratum"
            by_norm_title[nt].append(wid)

    linked_pairs = 0
    superseded_preprints = 0

    for _wid, w in works_by_id.items():
        pl_source = (w.get("primary_location") or {}).get("source") or {}
        src_type = (pl_source.get("type") or "").lower()
        src_name = (pl_source.get("display_name") or "").lower()
        is_peer_reviewed_repo = ("doaj" in src_name) or ("drops" in src_name)
        w["is_preprint"] = (w.get("type") == "preprint") or (
            src_type == "repository" and not is_peer_reviewed_repo
        )
        w["linked_journal_work_id"] = None
        w["linked_preprint_work_ids"] = []
        w["canonical_dedup_keep"] = True

    for nt, wids in by_norm_title.items():
        if len(wids) < 2:
            continue
        # Sub-cluster by first author surname (or allow exact long title >= 6 words when author list missing)
        word_count = len(nt.split())
        subclusters: dict[str, list[str]] = defaultdict(list)
        for wid in wids:
            fa = first_author_surname(works_by_id[wid])
            key = fa if fa else ("__long__" if word_count >= 6 else wid)
            subclusters[key].append(wid)

        for _, cluster_wids in subclusters.items():
            if len(cluster_wids) < 2:
                continue
            preprints = [wid for wid in cluster_wids if works_by_id[wid]["is_preprint"]]
            published = [wid for wid in cluster_wids if not works_by_id[wid]["is_preprint"]]
            if not preprints or not published:
                continue
            # Pick best published version (highest cited_by_count, then earliest with DOI)
            published.sort(
                key=lambda wid: (
                    bool(works_by_id[wid].get("doi")),
                    int(works_by_id[wid].get("cited_by_count") or 0),
                ),
                reverse=True,
            )
            best_pub = published[0]
            works_by_id[best_pub]["linked_preprint_work_ids"] = sorted(preprints)
            for pid in preprints:
                works_by_id[pid]["linked_journal_work_id"] = best_pub
                works_by_id[pid]["canonical_dedup_keep"] = False
                linked_pairs += 1
                superseded_preprints += 1

    return {
        "linked_preprint_journal_pairs": linked_pairs,
        "superseded_preprints": superseded_preprints,
    }


def write_download_report(
    report_path: Path,
    registry: dict[str, Any],
    works_by_id: dict[str, dict[str, Any]],
    stream_counts: dict[str, int],
    dedup_stats: dict[str, int],
    client: OpenAlexClient,
    elapsed_sec: float,
) -> None:
    works = list(works_by_id.values())
    n_total = len(works)
    n_articles = sum(1 for w in works if not w["is_preprint"])
    n_preprints = sum(1 for w in works if w["is_preprint"])
    n_canonical = sum(1 for w in works if w["canonical_dedup_keep"])
    n_with_abstract = sum(1 for w in works if w.get("abstract_inverted_index"))
    n_with_fwci = sum(1 for w in works if w.get("fwci") is not None)
    n_with_doi = sum(1 for w in works if w.get("doi"))
    n_oa = sum(1 for w in works if (w.get("open_access") or {}).get("is_oa"))

    year_counts = Counter(w.get("publication_year") for w in works)
    journal_counts = Counter()
    for w in works:
        sid = strip_openalex_prefix(((w.get("primary_location") or {}).get("source") or {}).get("id"))
        if sid:
            journal_counts[sid] += 1

    # Per-group stats
    group_work_counts: Counter[str] = Counter()
    group_method_counts: dict[str, Counter[str]] = defaultdict(Counter)
    group_preprint_counts: Counter[str] = Counter()
    for w in works:
        for mg in w.get("matched_groups") or []:
            gid = mg["group_id"]
            group_work_counts[gid] += 1
            if w["is_preprint"]:
                group_preprint_counts[gid] += 1
            for meth in mg["match_methods"]:
                group_method_counts[gid][meth] += 1

    # Discover top UNREGISTERED emerging institutions in Stream A
    registered_parent_ids = {g["parent_inst_id"] for g in registry["groups"] if g.get("parent_inst_id")}
    registered_standalone_ids = {g["openalex_inst_id"] for g in registry["groups"] if g.get("openalex_inst_id")}
    all_reg_insts = registered_parent_ids | registered_standalone_ids

    unreg_inst_works: Counter[str] = Counter()
    unreg_inst_recent: Counter[str] = Counter()
    unreg_inst_meta: dict[str, dict[str, Any]] = {}
    for w in works:
        if "stream_a_core_journals" not in (w.get("streams") or []):
            continue
        seen_in_work: set[str] = set()
        yr = w.get("publication_year") or 0
        for a in w.get("authorships") or []:
            for inst in a.get("institutions") or []:
                iid = strip_openalex_prefix(inst.get("id"))
                if not iid or iid in all_reg_insts or iid in seen_in_work:
                    continue
                seen_in_work.add(iid)
                unreg_inst_works[iid] += 1
                if yr >= 2023:
                    unreg_inst_recent[iid] += 1
                if iid not in unreg_inst_meta:
                    unreg_inst_meta[iid] = {
                        "name": inst.get("display_name") or iid,
                        "country": inst.get("country_code") or "?",
                        "type": inst.get("type") or "?",
                    }

    lines: list[str] = []
    lines.append("# Spatial Science Atlas — Corpus Download & Registry Verification Report")
    lines.append("")
    lines.append(f"- **Generated:** {datetime.now(UTC).strftime('%Y-%m-%d %H:%M UTC')}")
    lines.append(f"- **Download runtime:** {elapsed_sec:.1f}s ({client.request_count:,} OpenAlex API calls, {client.credits_used:,} credits used)")
    lines.append("- **Output files:** `data/atlas/registry_verified.json`, `data/atlas/works_raw.jsonl.gz`")
    lines.append("")

    # Section 1: Registry summary
    s = registry["summary"]
    lines.append("## 1. Verified Global Research Groups Registry")
    lines.append("")
    lines.append(f"- **Total research groups verified:** **{s['n_groups']}**")
    lines.append(f"  - Standalone institutes (verified OpenAlex Institution ID + ROR): **{s['n_standalone_institutes']}**")
    lines.append(f"  - University-embedded labs (parent OpenAlex ID + affiliation patterns + verified PIs): **{s['n_university_labs']}**")
    lines.append(f"- **Total verified flagship PIs:** **{s['total_verified_authors']}** ({s['total_inst_verified_authors']} verified directly against institution affiliations)")
    lines.append("- **Regional breakdown:** " + ", ".join(f"{k}: {v}" for k, v in s["regions"].items()))
    lines.append(f"- **Curated core journals verified:** **{s['n_journals']}**")
    lines.append("")

    # Section 2: Corpus overview
    lines.append("## 2. Downloaded OpenAlex Corpus Summary (2018–2026)")
    lines.append("")
    lines.append("| Metric | Value |")
    lines.append("|---|---:|")
    lines.append(f"| Total unique works (`works_raw.jsonl.gz`) | **{n_total:,}** |")
    lines.append(f"| Journal articles & reviews | {n_articles:,} ({100*n_articles/max(n_total,1):.1f}%) |")
    lines.append(f"| Preprints (arXiv, SocArXiv, OSF, SSRN, etc.) | {n_preprints:,} ({100*n_preprints/max(n_total,1):.1f}%) |")
    lines.append(f"| Linked preprint ↔ published journal pairs | {dedup_stats['linked_preprint_journal_pairs']:,} |")
    lines.append(f"| Canonical deduplicated works (`canonical_dedup_keep=True`) | **{n_canonical:,}** |")
    lines.append(f"| Abstract coverage (`abstract_inverted_index` present) | {n_with_abstract:,} ({100*n_with_abstract/max(n_total,1):.1f}%) |")
    lines.append(f"| FWCI coverage (`fwci` non-null) | {n_with_fwci:,} ({100*n_with_fwci/max(n_total,1):.1f}%) |")
    lines.append(f"| DOI coverage | {n_with_doi:,} ({100*n_with_doi/max(n_total,1):.1f}%) |")
    lines.append(f"| Open Access works | {n_oa:,} ({100*n_oa/max(n_total,1):.1f}%) |")
    lines.append("")

    lines.append("### Stream Breakdown (with overlap before deduplication)")
    lines.append("")
    lines.append("| Stream | Description | Fetched Works |")
    lines.append("|---|---|---:|")
    lines.append(f"| `stream_a_core_journals` | 100% complete harvest of all 25 core journals (2018–2026, zero sampling) | {stream_counts.get('stream_a_core_journals', 0):,} |")
    lines.append(f"| `stream_b_standalone` | Standalone institutes in registry (2018–2026, articles + preprints) | {stream_counts.get('stream_b_standalone', 0):,} |")
    lines.append(f"| `stream_b_pi_backfill` | Verified flagship PIs across all 65 groups (2018–2026, articles + preprints, relevance-filtered) | {stream_counts.get('stream_b_pi_backfill', 0):,} |")
    lines.append(f"| `stream_b_preprints` | Recent 2024–2026 preprints across 7 core spatial/urban/mobility/demography topics | {stream_counts.get('stream_b_preprints', 0):,} |")
    lines.append("")

    lines.append("### Publication Year Distribution")
    lines.append("")
    lines.append("| Year | Works |")
    lines.append("|---:|---:|")
    for yr in sorted(y for y in year_counts if y is not None):
        lines.append(f"| {yr} | {year_counts[yr]:,} |")
    lines.append("")

    lines.append("### Core Journal Coverage (Stream A — Complete 2018–2026 Harvest)")
    lines.append("")
    lines.append("| Source ID | Journal | Pillar | Expected (2018–26) | Downloaded |")
    lines.append("|---|---|---|---:|---:|")
    for j in registry["core_journals"]:
        sid = j["source_id"]
        lines.append(
            f"| `{sid}` | {j['display_name']} | `{j['pillar']}` | {j['works_2018_2026_count']:,} | {journal_counts[sid]:,} |"
        )
    lines.append("")

    # Section 3: Per-group matches
    lines.append("## 3. Works Matched per Registered Research Group")
    lines.append("")
    matched_groups_sorted = sorted(
        registry["groups"],
        key=lambda g: group_work_counts[g["group_id"]],
        reverse=True,
    )
    low_match_groups = [g for g in matched_groups_sorted if group_work_counts[g["group_id"]] < 25]
    lines.append(f"- **Groups with ≥ 25 matched works:** {len(matched_groups_sorted) - len(low_match_groups)} / {len(matched_groups_sorted)}")
    if low_match_groups:
        lines.append(
            "- **Groups flagged with < 25 matched works:** "
            + ", ".join(f"`{g['group_id']}` ({group_work_counts[g['group_id']]})" for g in low_match_groups)
        )
    else:
        lines.append("- **Groups flagged with < 25 matched works:** None! All groups have strong coverage.")
    lines.append("")

    lines.append("| # | Group ID | Name | Region | Type | PIs | Total Works | Preprints | Match Breakdown |")
    lines.append("|---:|---|---|---|---|---:|---:|---:|---|")
    for idx, g in enumerate(matched_groups_sorted, 1):
        gid = g["group_id"]
        cnt = group_work_counts[gid]
        pp = group_preprint_counts[gid]
        meth_str = ", ".join(f"{k}:{v}" for k, v in group_method_counts[gid].most_common()) or "none"
        lines.append(
            f"| {idx} | `{gid}` | {g['short_name']} | {g['region']} | `{g['entity_type']}` | "
            f"{len(g['verified_authors'])} | **{cnt:,}** | {pp:,} | {meth_str} |"
        )
    lines.append("")

    # Section 4: Top unregistered emerging institutions
    lines.append("## 4. Top 30 Unregistered Institutions Discovered Automatically in Core Journals (Stream A)")
    lines.append("")
    lines.append("Institutions publishing the highest volume of papers across our 25 core spatial/urban/mobility/demography journals (2018–2026) that are not yet registered in the 65-group catalog:")
    lines.append("")
    lines.append("| Rank | OpenAlex Inst ID | Institution | Country | Core Journal Works (2018–26) | Recent (2023–26) |")
    lines.append("|---:|---|---|---|---:|---:|")
    for rank, (iid, cnt) in enumerate(unreg_inst_works.most_common(30), 1):
        meta = unreg_inst_meta[iid]
        lines.append(
            f"| {rank} | `{iid}` | {meta['name']} | {meta['country']} | **{cnt:,}** | {unreg_inst_recent[iid]:,} |"
        )
    lines.append("")

    report_path.write_text("\n".join(lines), encoding="utf-8")


def main() -> None:
    t0 = time.monotonic()
    data_dir = ensure_data_dir()
    registry_path = data_dir / "registry_verified.json"
    if not registry_path.exists():
        raise FileNotFoundError(f"Registry not found at {registry_path}. Run 01_build_registry.py first.")

    registry = json.loads(registry_path.read_text(encoding="utf-8"))
    core_source_ids = {j["source_id"] for j in registry["core_journals"]}

    if "--rematch-only" in sys.argv:
        out_gz = data_dir / "works_raw.jsonl.gz"
        print(f"[Rematch-only] Reloading {out_gz} and re-running strict parent-scoped group attribution...", flush=True)
        works_by_id: dict[str, dict[str, Any]] = {}
        stream_counts: dict[str, int] = defaultdict(int)
        with gzip.open(out_gz, "rt", encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                w = json.loads(line)
                wid = w.get("work_id") or strip_openalex_prefix(w.get("id"))
                if not wid:
                    continue
                works_by_id[wid] = w
                for st in w.get("streams") or []:
                    stream_counts[st] += 1
        matchers = compile_group_matchers(registry["groups"])
        n_matched_works = 0
        for _wid, w in works_by_id.items():
            rel = is_spatially_relevant(w, core_source_ids)
            mg = match_work_to_groups(w, matchers, relevant=rel)
            w["matched_groups"] = mg
            if mg:
                n_matched_works += 1
        print(f"  => {n_matched_works:,} / {len(works_by_id):,} unique works matched >= 1 registered group.", flush=True)
        dedup_stats = link_preprints_and_journals(works_by_id)
        with gzip.open(out_gz, "wt", encoding="utf-8") as fh:
            for wid in sorted(works_by_id.keys()):
                fh.write(json.dumps(works_by_id[wid], ensure_ascii=False) + "\n")
        client = OpenAlexClient(min_interval=0.18)
        report_path = Path(__file__).resolve().parent / "DOWNLOAD_REPORT.md"
        write_download_report(
            report_path=report_path,
            registry=registry,
            works_by_id=works_by_id,
            stream_counts=stream_counts,
            dedup_stats=dedup_stats,
            client=client,
            elapsed_sec=time.monotonic() - t0,
        )
        print(f"[Rematch-only] Done in {time.monotonic() - t0:.1f}s.", flush=True)
        return

    client = OpenAlexClient(min_interval=0.18)
    print(
        f"Starting OpenAlex corpus download (api_key={'SET' if client.api_key else 'NONE'})...",
        flush=True,
    )

    works_by_id: dict[str, dict[str, Any]] = {}
    stream_counts: dict[str, int] = defaultdict(int)

    def ingest_work(raw_work: dict[str, Any], stream_tag: str, require_relevance: bool = False) -> None:
        wid = strip_openalex_prefix(raw_work.get("id"))
        if not wid:
            return
        if require_relevance and not is_spatially_relevant(raw_work, core_source_ids):
            return
        stream_counts[stream_tag] += 1
        existing = works_by_id.get(wid)
        if existing is None:
            raw_work["work_id"] = wid
            raw_work["streams"] = [stream_tag]
            works_by_id[wid] = raw_work
        else:
            if stream_tag not in existing["streams"]:
                existing["streams"].append(stream_tag)

    # ------------------------------------------------------------------
    # STREAM A: 100% Complete Harvest of 25 Core Journals (2018-2026)
    # ------------------------------------------------------------------
    print("\n[Stream A] Downloading all 2018-2026 articles/reviews from 25 core journals...", flush=True)
    source_id_list = [j["source_id"] for j in registry["core_journals"]]
    for b_idx, batch in enumerate(chunked(source_id_list, 13), 1):
        filt = f"primary_location.source.id:{'|'.join(batch)},publication_year:2018-2026,type:article|review"
        n_batch = 0
        for w in client.iter_works(filt, per_page=200):
            ingest_work(w, "stream_a_core_journals", require_relevance=False)
            n_batch += 1
            if n_batch % 4000 == 0:
                print(
                    f"  [Stream A batch {b_idx}] {n_batch:,} fetched (unique={len(works_by_id):,}, credits={client.credits_used})",
                    flush=True,
                )
        print(
            f"  [Stream A batch {b_idx}] DONE: {n_batch:,} works (unique={len(works_by_id):,}, credits={client.credits_used})",
            flush=True,
        )

    # ------------------------------------------------------------------
    # STREAM B1: Dedicated Standalone Institutes (2018-2026, articles + preprints)
    # ------------------------------------------------------------------
    dedicated_insts = [
        g["openalex_inst_id"]
        for g in registry["groups"]
        if g["entity_type"] == "standalone_institute"
        and g.get("standalone_filter_mode") == "all_works"
        and g.get("openalex_inst_id")
    ]
    print(f"\n[Stream B1] Downloading dedicated standalone institutes ({len(dedicated_insts)} insts, 2018-2026)...", flush=True)
    if dedicated_insts:
        filt = f"authorships.institutions.id:{'|'.join(dedicated_insts)},publication_year:2018-2026,type:article|review|preprint"
        n_b1 = 0
        for w in client.iter_works(filt, per_page=200):
            ingest_work(w, "stream_b_standalone", require_relevance=False)
            n_b1 += 1
        print(f"  [Stream B1] DONE: {n_b1:,} works (unique={len(works_by_id):,}, credits={client.credits_used})", flush=True)

    # ------------------------------------------------------------------
    # STREAM B2: Multidisciplinary Standalone Institutes (core topics, 2018-2026)
    # ------------------------------------------------------------------
    topic_insts = [
        g["openalex_inst_id"]
        for g in registry["groups"]
        if g["entity_type"] == "standalone_institute"
        and g.get("standalone_filter_mode") == "topic_filtered"
        and g.get("openalex_inst_id")
    ]
    print(f"\n[Stream B2] Downloading topic-filtered standalone institutes ({len(topic_insts)} insts, 2018-2026)...", flush=True)
    if topic_insts:
        filt = (
            f"authorships.institutions.id:{'|'.join(topic_insts)},"
            f"primary_topic.id:{'|'.join(CORE_TOPIC_IDS)},"
            f"publication_year:2018-2026,type:article|review|preprint"
        )
        n_b2 = 0
        for w in client.iter_works(filt, per_page=200):
            ingest_work(w, "stream_b_standalone", require_relevance=True)
            n_b2 += 1
        print(f"  [Stream B2] DONE: {n_b2:,} works (unique={len(works_by_id):,}, credits={client.credits_used})", flush=True)

    # ------------------------------------------------------------------
    # STREAM B3: Verified Flagship PIs across ALL 65 groups (2018-2026, articles + preprints)
    # ------------------------------------------------------------------
    all_pi_ids = sorted(
        {
            a["author_id"]
            for g in registry["groups"]
            for a in g.get("verified_authors", [])
            if a.get("author_id")
        }
    )
    print(f"\n[Stream B3] Downloading verified flagship PIs ({len(all_pi_ids)} unique PIs in batches of 25, 2018-2026)...", flush=True)
    pi_batches = chunked(all_pi_ids, 25)
    for idx, batch in enumerate(pi_batches, 1):
        filt = f"authorships.author.id:{'|'.join(batch)},publication_year:2018-2026,type:article|review|preprint"
        n_raw = 0
        before_cnt = stream_counts["stream_b_pi_backfill"]
        for w in client.iter_works(filt, per_page=200):
            n_raw += 1
            ingest_work(w, "stream_b_pi_backfill", require_relevance=True)
        kept = stream_counts["stream_b_pi_backfill"] - before_cnt
        print(
            f"  [Stream B3 batch {idx:02d}/{len(pi_batches)}] scanned={n_raw:5d} kept={kept:5d} "
            f"(unique={len(works_by_id):,}, credits={client.credits_used})",
            flush=True,
        )

    # ------------------------------------------------------------------
    # STREAM B4: Recent 2024-2026 Preprints across 7 Core Spatial/Urban/Mobility/Demography Topics
    # ------------------------------------------------------------------
    print("\n[Stream B4] Downloading 2024-2026 preprints in 7 core topics...", flush=True)
    filt_pp = f"type:preprint,publication_year:2024-2026,primary_topic.id:{'|'.join(CORE_TOPIC_IDS)}"
    n_pp = 0
    for w in client.iter_works(filt_pp, per_page=200, max_works=12000, sort="publication_date:desc"):
        ingest_work(w, "stream_b_preprints", require_relevance=False)
        n_pp += 1
    print(f"  [Stream B4] DONE: {n_pp:,} preprints (unique={len(works_by_id):,}, credits={client.credits_used})", flush=True)

    # ------------------------------------------------------------------
    # Local Group Matching & Preprint <-> Journal Deduplication
    # ------------------------------------------------------------------
    print("\n[Post-processing] Matching works locally to 65 registered groups...", flush=True)
    matchers = compile_group_matchers(registry["groups"])
    n_matched_works = 0
    for _wid, w in works_by_id.items():
        rel = is_spatially_relevant(w, core_source_ids)
        mg = match_work_to_groups(w, matchers, relevant=rel)
        w["matched_groups"] = mg
        if mg:
            n_matched_works += 1
    print(f"  => {n_matched_works:,} / {len(works_by_id):,} unique works matched >= 1 registered group.", flush=True)

    print("[Post-processing] Linking preprint <-> published journal duplicates...", flush=True)
    dedup_stats = link_preprints_and_journals(works_by_id)
    print(f"  => {dedup_stats}", flush=True)

    # Save works_raw.jsonl.gz
    out_gz = data_dir / "works_raw.jsonl.gz"
    print(f"\nWriting {len(works_by_id):,} deduplicated works to {out_gz}...", flush=True)
    with gzip.open(out_gz, "wt", encoding="utf-8") as fh:
        for wid in sorted(works_by_id.keys()):
            fh.write(json.dumps(works_by_id[wid], ensure_ascii=False) + "\n")

    elapsed = time.monotonic() - t0
    report_path = Path(__file__).resolve().parent / "DOWNLOAD_REPORT.md"
    write_download_report(
        report_path=report_path,
        registry=registry,
        works_by_id=works_by_id,
        stream_counts=stream_counts,
        dedup_stats=dedup_stats,
        client=client,
        elapsed_sec=elapsed,
    )
    print(f"Wrote report to {report_path}. Total elapsed: {elapsed:.1f}s.", flush=True)


if __name__ == "__main__":
    try:
        main()
    except OpenAlexBudgetExhausted as exc:
        print(f"\n[BLOCKED] {exc}", file=sys.stderr, flush=True)
        print(
            "Set OPENALEX_API_KEY in environment or .env (free key at https://openalex.org/settings/api gives $1/day = 10,000 credits) and re-run.",
            file=sys.stderr,
            flush=True,
        )
        sys.exit(2)
