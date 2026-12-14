"""Step 2: Download real OpenAlex corpus (Stream A + Stream B), match groups locally,
link preprint<->journal duplicates, and generate atlas_pipeline/DOWNLOAD_REPORT.md.

Supports:
  - Full download (default): downloads Stream A + B1 + B2 + B3 + B4 from scratch.
  - `--incremental`: reuses locally cached Stream A, Stream B4, and still-valid cached
    Stream B standalone/PI works while purging removed/wrong PI noise and downloading
    ONLY newly added standalone institutes and new/fixed verified PIs.
  - `--rematch-only`: reloads existing `works_raw.jsonl.gz`, applies relevance + matching
    + deduplication locally, and regenerates `DOWNLOAD_REPORT.md` (0 API calls).

Outputs:
  data/atlas/works_raw.jsonl.gz
  atlas_pipeline/DOWNLOAD_REPORT.md
"""

from __future__ import annotations

import gzip
import json
import sys
import time
from collections import Counter, defaultdict
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from atlas_pipeline import (
    CORE_TOPIC_IDS,
    RELEVANT_SUBFIELD_NAMES,
    SPATIAL_TITLE_RE,
    STRICT_SPATIAL_SUBFIELDS,
    OpenAlexBudgetExhausted,
    OpenAlexClient,
    classify_work_kind,
    compile_group_matchers,
    ensure_data_dir,
    extract_author_surnames,
    extract_work_arxiv_id,
    match_authorship_to_group,
    normalize_title_text,
    strip_openalex_prefix,
)

CORE_TOPIC_SET = set(CORE_TOPIC_IDS)


def is_spatially_relevant(work: dict[str, Any], core_source_ids: set[str]) -> bool:
    """Check whether a work belongs to Spatial Data Science, Urban Science, Demography, or Mobility."""
    pl = work.get("primary_location") or {}
    src = pl.get("source") or {}
    sid = strip_openalex_prefix(src.get("id"))
    if sid and sid in core_source_ids:
        return True

    # Check OpenAlex core topics and strict spatial/urban/mobility/demography subfields
    for t in [work.get("primary_topic")] + list(work.get("topics") or []):
        if not t:
            continue
        tid = strip_openalex_prefix(t.get("id"))
        if tid in CORE_TOPIC_SET:
            return True
        subf = (t.get("subfield") or {}).get("display_name")
        if subf in STRICT_SPATIAL_SUBFIELDS:
            return True

    # Check word-boundary spatial title keywords for multidisciplinary journals & economics/climate/health venues
    title = work.get("title") or ""
    if title and SPATIAL_TITLE_RE.search(title):
        pt_subf = ((work.get("primary_topic") or {}).get("subfield") or {}).get("display_name")
        if not pt_subf or pt_subf in RELEVANT_SUBFIELD_NAMES:
            return True

    return False


def match_work_to_groups(
    work: dict[str, Any],
    matchers: list[dict[str, Any]],
    relevant: bool,
) -> list[dict[str, Any]]:
    """Match a single work locally to all registered research groups using shared matcher."""
    authorships = work.get("authorships") or []
    if not authorships:
        return []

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
        for aid, inst_ids, raw_joined in parsed_auth:
            methods.update(match_authorship_to_group(aid, inst_ids, raw_joined, m, relevant=relevant))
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
    """Link preprint<->journal duplicates using arXiv ID + normalized title + overlapping author surnames.

    Aligned identically with Step 4 (`04_metrics_and_export.py`) so report counts never diverge.
    """
    articles_by_title: dict[str, list[str]] = defaultdict(list)
    articles_by_arxiv: dict[str, str] = {}
    preprint_ids: list[str] = []

    for wid, w in works_by_id.items():
        kind = classify_work_kind(w)
        w["is_preprint"] = kind == "preprint"
        w["linked_journal_work_id"] = None
        w["linked_preprint_work_ids"] = []
        w["canonical_dedup_keep"] = True

        if kind == "article":
            nt = normalize_title_text(w.get("title"))
            if len(nt) >= 18:
                articles_by_title[nt].append(wid)
            ax = extract_work_arxiv_id(w)
            if ax and ax not in articles_by_arxiv:
                articles_by_arxiv[ax] = wid
        elif kind == "preprint":
            preprint_ids.append(wid)

    # Sort candidate articles per title so highest-citation / DOI-bearing record is canonical
    for nt, wids in articles_by_title.items():
        if len(wids) > 1:
            wids.sort(
                key=lambda x: (
                    bool(works_by_id[x].get("doi")),
                    int(works_by_id[x].get("cited_by_count") or 0),
                ),
                reverse=True,
            )

    linked_pairs = 0
    superseded_preprints = 0
    for pid in preprint_ids:
        pw = works_by_id[pid]
        matched_aid: str | None = None
        pax = extract_work_arxiv_id(pw)
        if pax and pax in articles_by_arxiv:
            matched_aid = articles_by_arxiv[pax]
        else:
            nt = normalize_title_text(pw.get("title"))
            if len(nt) >= 18 and nt in articles_by_title:
                p_surnames = extract_author_surnames(pw)
                for cand_id in articles_by_title[nt]:
                    c_surnames = extract_author_surnames(works_by_id[cand_id])
                    if (not p_surnames or not c_surnames) or (p_surnames & c_surnames):
                        matched_aid = cand_id
                        break

        if matched_aid is not None:
            pw["linked_journal_work_id"] = matched_aid
            pw["canonical_dedup_keep"] = False
            works_by_id[matched_aid]["linked_preprint_work_ids"].append(pid)
            linked_pairs += 1
            superseded_preprints += 1

    # Also mark rare duplicate records sharing exact same DOI (preferring articles over preprints)
    seen_dois: set[str] = set()
    dup_doi_count = 0
    ordered_ids = sorted(
        works_by_id.keys(),
        key=lambda x: (
            works_by_id[x]["is_preprint"],
            -int(works_by_id[x].get("cited_by_count") or 0),
        ),
    )
    for wid in ordered_ids:
        w = works_by_id[wid]
        if not w["canonical_dedup_keep"]:
            continue
        doi = (w.get("doi") or "").strip().lower()
        if doi and doi in seen_dois:
            w["canonical_dedup_keep"] = False
            dup_doi_count += 1
        elif doi:
            seen_dois.add(doi)

    for w in works_by_id.values():
        if w["linked_preprint_work_ids"]:
            w["linked_preprint_work_ids"] = sorted(set(w["linked_preprint_work_ids"]))

    return {
        "linked_preprint_journal_pairs": linked_pairs,
        "superseded_preprints": superseded_preprints,
        "deduplicated_same_doi": dup_doi_count,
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
    n_groups = len(registry["groups"])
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
    all_reg_insts: set[str] = set()
    for g in registry["groups"]:
        if g.get("parent_inst_id"):
            all_reg_insts.add(g["parent_inst_id"])
        if g.get("openalex_inst_id"):
            all_reg_insts.add(g["openalex_inst_id"])
        for eid in g.get("extra_inst_ids") or []:
            all_reg_insts.add(eid)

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
    lines.append(f"| Preprints & repository deposits | {n_preprints:,} ({100*n_preprints/max(n_total,1):.1f}%) |")
    lines.append(f"| Linked preprint ↔ published journal pairs | {dedup_stats['linked_preprint_journal_pairs']:,} |")
    lines.append(f"| Deduplicated exact-DOI duplicates | {dedup_stats.get('deduplicated_same_doi', 0):,} |")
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
    lines.append(f"| `stream_b_pi_backfill` | Verified flagship PIs across all {n_groups} groups (2018–2026, articles + preprints, relevance-filtered) | {stream_counts.get('stream_b_pi_backfill', 0):,} |")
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
    lines.append(
        f"Institutions publishing the highest volume of papers across our 25 core spatial/urban/mobility/demography "
        f"journals (2018–2026) that are not yet registered in the {n_groups}-group catalog:"
    )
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
    out_gz = data_dir / "works_raw.jsonl.gz"
    if not registry_path.exists():
        raise FileNotFoundError(f"Registry not found at {registry_path}. Run 01_build_registry.py first.")

    registry = json.loads(registry_path.read_text(encoding="utf-8"))
    n_groups = len(registry["groups"])
    core_source_ids = {j["source_id"] for j in registry["core_journals"]}

    dedicated_insts = sorted(
        {
            g["openalex_inst_id"]
            for g in registry["groups"]
            if g["entity_type"] == "standalone_institute"
            and g.get("standalone_filter_mode") == "all_works"
            and g.get("openalex_inst_id")
        }
    )
    dedicated_inst_set = set(dedicated_insts)
    topic_insts = sorted(
        {
            g["openalex_inst_id"]
            for g in registry["groups"]
            if g["entity_type"] == "standalone_institute"
            and g.get("standalone_filter_mode") == "topic_filtered"
            and g.get("openalex_inst_id")
        }
    )
    all_pi_ids = sorted(
        {
            a["author_id"]
            for g in registry["groups"]
            for a in g.get("verified_authors", [])
            if a.get("author_id")
        }
    )
    all_pi_set = set(all_pi_ids)

    rematch_only = "--rematch-only" in sys.argv
    incremental = "--incremental" in sys.argv

    if rematch_only:
        print(f"[Rematch-only] Reloading {out_gz} and re-running group attribution across {n_groups} groups...", flush=True)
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

    client = OpenAlexClient(min_interval=0.14)
    print(
        f"Starting OpenAlex corpus download (mode={'INCREMENTAL' if incremental else 'FULL'}, "
        f"groups={n_groups}, api_key={'SET' if client.api_key else 'NONE'})...",
        flush=True,
    )

    works_by_id = {}
    stream_counts = defaultdict(int)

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

    already_cached_b1: set[str] = set()
    already_cached_b2: set[str] = set()
    already_cached_pis: set[str] = set()

    if incremental and out_gz.exists():
        print(f"\n[Incremental] Loading cached corpus from {out_gz}...", flush=True)
        # Identify previously downloaded standalone institutes & valid PIs from cached works
        cached_standalone_hits: Counter[str] = Counter()
        cached_pi_hits: Counter[str] = Counter()
        purged_noise = 0
        kept_cached = 0
        with gzip.open(out_gz, "rt", encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                w = json.loads(line)
                wid = w.get("work_id") or strip_openalex_prefix(w.get("id"))
                if not wid:
                    continue
                streams = list(w.get("streams") or [])
                in_a = "stream_a_core_journals" in streams
                in_b4 = "stream_b_preprints" in streams
                in_b_st = "stream_b_standalone" in streams
                in_b_pi = "stream_b_pi_backfill" in streams

                # Extract author & institution IDs present on this cached work
                work_insts = {
                    strip_openalex_prefix(inst.get("id"))
                    for a in (w.get("authorships") or [])
                    for inst in (a.get("institutions") or [])
                    if inst.get("id")
                }
                work_aids = {
                    strip_openalex_prefix((a.get("author") or {}).get("id"))
                    for a in (w.get("authorships") or [])
                    if (a.get("author") or {}).get("id")
                }

                # Track which standalone insts and PIs were ALREADY downloaded in prior runs
                if in_b_st:
                    for iid in work_insts:
                        if iid:
                            cached_standalone_hits[iid] += 1
                if in_b_pi:
                    for aid in work_aids:
                        if aid and aid in all_pi_set:
                            cached_pi_hits[aid] += 1

                # Apply strict relevance & purge works that ONLY came from removed/wrong PIs
                rel = is_spatially_relevant(w, core_source_ids)
                is_ded_hit = bool(work_insts & dedicated_inst_set)
                keep = False
                new_streams: list[str] = []
                if in_a:
                    keep = True
                    new_streams.append("stream_a_core_journals")
                if in_b4:
                    keep = True
                    new_streams.append("stream_b_preprints")
                if in_b_st and (is_ded_hit or rel):
                    keep = True
                    new_streams.append("stream_b_standalone")
                if in_b_pi and rel and bool(work_aids & all_pi_set):
                    keep = True
                    new_streams.append("stream_b_pi_backfill")

                if keep:
                    w["work_id"] = wid
                    w["streams"] = new_streams
                    works_by_id[wid] = w
                    for st in new_streams:
                        stream_counts[st] += 1
                    kept_cached += 1
                else:
                    purged_noise += 1

        # An institute/PI is considered already fetched if it had >= 5 works in its cached stream
        # (protects against co-authored stray works from an unfetched new institute/PI!)
        # For complete precision, inspect an explicit manifest file if present, else use prior 65-group set.
        manifest_path = data_dir / "download_manifest.json"
        if manifest_path.exists():
            man = json.loads(manifest_path.read_text(encoding="utf-8"))
            already_cached_b1 = set(man.get("fetched_b1_insts") or [])
            already_cached_b2 = set(man.get("fetched_b2_insts") or [])
            already_cached_pis = set(man.get("fetched_pi_ids") or [])
        else:
            # Known exact original 13 standalone insts from the 65-group initial harvest
            already_cached_b1 = {"I4210118987", "I4210154073", "I4210162796", "I4210150076", "I4387153571"}
            already_cached_b2 = {
                "I4210134157", "I4210128584", "I125680101", "I134161618",
                "I4210152333", "I4210120751", "I1317774081", "I1308548392",
            }
            # Only treat a PI as already fetched if it appeared in cached stream_b_pi_backfill >= 3 times
            # AND was in the original 65-group registry (checked via backup or high-confidence threshold >= 8
            # OR explicit check against cached non-Stream-A backfill count).
            # Actually, check non-Stream-A stream_b_pi_backfill works per PI!
            pi_backfill_only: Counter[str] = Counter()
            for w in works_by_id.values():
                if "stream_b_pi_backfill" in w["streams"] and "stream_a_core_journals" not in w["streams"]:
                    for a in (w.get("authorships") or []):
                        aid = strip_openalex_prefix((a.get("author") or {}).get("id"))
                        if aid and aid in all_pi_set:
                            pi_backfill_only[aid] += 1
            # Any PI with >= 5 non-Stream-A backfill works was unambiguously in the original B3 download
            already_cached_pis = {aid for aid, cnt in pi_backfill_only.items() if cnt >= 5}

        print(
            f"  => Kept {kept_cached:,} cached works, purged {purged_noise:,} off-topic/wrong-PI works.",
            flush=True,
        )
        print(
            f"  => Skipping already-cached: Stream A, Stream B4, {len(already_cached_b1)} B1 insts, "
            f"{len(already_cached_b2)} B2 insts, {len(already_cached_pis)} B3 PIs.",
            flush=True,
        )

    # ------------------------------------------------------------------
    # STREAM A: 100% Complete Harvest of 25 Core Journals (2018-2026)
    # ------------------------------------------------------------------
    if not incremental or stream_counts.get("stream_a_core_journals", 0) < 25000:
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

    fetched_b1 = set(already_cached_b1)
    fetched_b2 = set(already_cached_b2)
    fetched_pis = set(already_cached_pis)
    budget_hit = False

    try:
        # ------------------------------------------------------------------
        # STREAM B1: Dedicated Standalone Institutes (CHUNKED in batches of 20)
        # ------------------------------------------------------------------
        b1_to_fetch = [i for i in dedicated_insts if i not in already_cached_b1]
        print(
            f"\n[Stream B1] Downloading dedicated standalone institutes ({len(b1_to_fetch)} to fetch / {len(dedicated_insts)} total, chunked=6)...",
            flush=True,
        )
        for b_idx, batch in enumerate(chunked(b1_to_fetch, 6), 1):
            filt = f"authorships.institutions.id:{'|'.join(batch)},publication_year:2018-2026,type:article|review|preprint"
            n_b1 = 0
            for w in client.iter_works(filt, per_page=200):
                ingest_work(w, "stream_b_standalone", require_relevance=False)
                n_b1 += 1
            fetched_b1.update(batch)
            print(
                f"  [Stream B1 batch {b_idx}] DONE: {n_b1:,} works "
                f"(unique={len(works_by_id):,}, credits={client.credits_used}, rem={client.credits_remaining})",
                flush=True,
            )

        # ------------------------------------------------------------------
        # STREAM B2: Multidisciplinary Standalone Institutes (CHUNKED in batches of 20)
        # ------------------------------------------------------------------
        b2_to_fetch = [i for i in topic_insts if i not in already_cached_b2]
        print(
            f"\n[Stream B2] Downloading topic-filtered standalone institutes ({len(b2_to_fetch)} to fetch / {len(topic_insts)} total, chunked=8)...",
            flush=True,
        )
        for b_idx, batch in enumerate(chunked(b2_to_fetch, 8), 1):
            filt = (
                f"authorships.institutions.id:{'|'.join(batch)},"
                f"primary_topic.id:{'|'.join(CORE_TOPIC_IDS)},"
                f"publication_year:2018-2026,type:article|review|preprint"
            )
            n_b2 = 0
            for w in client.iter_works(filt, per_page=200):
                ingest_work(w, "stream_b_standalone", require_relevance=True)
                n_b2 += 1
            fetched_b2.update(batch)
            print(
                f"  [Stream B2 batch {b_idx}] DONE: {n_b2:,} works "
                f"(unique={len(works_by_id):,}, credits={client.credits_used}, rem={client.credits_remaining})",
                flush=True,
            )

        # ------------------------------------------------------------------
        # STREAM B3: Verified Flagship PIs across ALL registered groups (batches of 25)
        # ------------------------------------------------------------------
        pis_to_fetch = [pid for pid in all_pi_ids if pid not in already_cached_pis]
        print(
            f"\n[Stream B3] Downloading verified flagship PIs ({len(pis_to_fetch)} to fetch / {len(all_pi_ids)} unique PIs in batches of 25)...",
            flush=True,
        )
        pi_batches = chunked(pis_to_fetch, 25)
        for idx, batch in enumerate(pi_batches, 1):
            filt = f"authorships.author.id:{'|'.join(batch)},publication_year:2018-2026,type:article|review|preprint"
            n_raw = 0
            before_cnt = stream_counts["stream_b_pi_backfill"]
            for w in client.iter_works(filt, per_page=200):
                n_raw += 1
                ingest_work(w, "stream_b_pi_backfill", require_relevance=True)
            fetched_pis.update(batch)
            kept = stream_counts["stream_b_pi_backfill"] - before_cnt
            print(
                f"  [Stream B3 batch {idx:02d}/{len(pi_batches)}] scanned={n_raw:5d} kept={kept:5d} "
                f"(unique={len(works_by_id):,}, credits={client.credits_used}, rem={client.credits_remaining})",
                flush=True,
            )

        # ------------------------------------------------------------------
        # STREAM B4: Recent 2024-2026 Preprints across 7 Core Spatial Topics
        # ------------------------------------------------------------------
        if not incremental or stream_counts.get("stream_b_preprints", 0) < 1000:
            print("\n[Stream B4] Downloading 2024-2026 preprints in 7 core topics...", flush=True)
            filt_pp = f"type:preprint,publication_year:2024-2026,primary_topic.id:{'|'.join(CORE_TOPIC_IDS)}"
            n_pp = 0
            for w in client.iter_works(filt_pp, per_page=200, max_works=12000, sort="publication_date:desc"):
                ingest_work(w, "stream_b_preprints", require_relevance=False)
                n_pp += 1
            print(
                f"  [Stream B4] DONE: {n_pp:,} preprints (unique={len(works_by_id):,}, credits={client.credits_used})",
                flush=True,
            )
    except OpenAlexBudgetExhausted as exc:
        budget_hit = True
        print(f"\n[WARNING] {exc} — saving progress and manifest cleanly!", flush=True)

    # Save manifest of what has been completely fetched so incremental re-runs resume seamlessly
    manifest_path = data_dir / "download_manifest.json"
    manifest_path.write_text(
        json.dumps(
            {
                "updated_at": datetime.now(UTC).isoformat(),
                "fetched_b1_insts": sorted(fetched_b1),
                "fetched_b2_insts": sorted(fetched_b2),
                "fetched_pi_ids": sorted(fetched_pis),
                "budget_exhausted": budget_hit,
            },
            indent=2,
        ),
        encoding="utf-8",
    )

    # ------------------------------------------------------------------
    # Local Group Matching & Preprint <-> Journal Deduplication
    # ------------------------------------------------------------------
    print(f"\n[Post-processing] Matching works locally to {n_groups} registered groups...", flush=True)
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
    print(f"[Post-processing] Writing {out_gz}...", flush=True)
    with gzip.open(out_gz, "wt", encoding="utf-8") as fh:
        for wid in sorted(works_by_id.keys()):
            fh.write(json.dumps(works_by_id[wid], ensure_ascii=False) + "\n")

    # Generate markdown report
    report_path = Path(__file__).resolve().parent / "DOWNLOAD_REPORT.md"
    elapsed = time.monotonic() - t0
    write_download_report(
        report_path=report_path,
        registry=registry,
        works_by_id=works_by_id,
        stream_counts=stream_counts,
        dedup_stats=dedup_stats,
        client=client,
        elapsed_sec=elapsed,
    )
    print(
        f"\nCOMPLETE in {elapsed:.1f}s! Works={len(works_by_id):,}, "
        f"OA calls={client.request_count:,}, OA credits={client.credits_used:,} "
        f"(remaining={client.credits_remaining}). Report -> {report_path}",
        flush=True,
    )
    if budget_hit:
        sys.exit(2)


if __name__ == "__main__":
    main()
