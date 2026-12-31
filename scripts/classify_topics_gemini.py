#!/usr/bin/env python3
"""
Precision Gemini AI Classifier for ALL 6,149 BCS Preliminary Questions
into exact (subject_slug, individual_topic_id) from our 165-topic taxonomy.

Solves two systemic issues found in QA:
  1. Uttoron Academy merged Mental Ability questions (Calendar, Clock, Gears,
     Blood Relation, Coding, Number Series) into MATHEMATICAL-REASONING on
     exams like 49th/48th/51st/10th-34th BCS.
  2. Regex keyword rules misfired on nuanced phrasing (e.g., Sphere volume -> Circle,
     Pigeonhole ball-drawing -> Real/Prime numbers, P(A) -> Real/Prime numbers).

Checkpointed atomically in `topic_classification_cache.sqlite`.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sqlite3
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

from subtopic_taxonomy import SUBTOPIC_SPECS

WEB_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = WEB_DIR.parent
ENRICHED_JSONL = ROOT_DIR / "predictions" / "enriched_questions.jsonl"
CACHE_DB = Path(__file__).resolve().parent / "topic_classification_cache.sqlite"

FALLBACK_MODELS = [
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash",
]

SPEC_BY_ID = {s.sub_id: s for s in SUBTOPIC_SPECS}

# Build compact taxonomy reference strings once
def _build_taxonomy_text(subjects_filter: set[str] | None = None) -> str:
    by_s: dict[str, list[str]] = defaultdict(list)
    for s in SUBTOPIC_SPECS:
        if subjects_filter and s.subject_slug not in subjects_filter:
            continue
        by_s[s.subject_slug].append(f"{s.sub_id} ({s.name})")
    lines = []
    for slug, items in by_s.items():
        lines.append(f"- {slug}: " + ", ".join(items))
    return "\n".join(lines)


CORE_12_SLUGS = {
    "BANGLA-LANGUAGE",
    "BANGLA-LITERATURE",
    "ENGLISH-LANGUAGE",
    "ENGLISH-LITERATURE",
    "BANGLADESH-AFFAIRS",
    "INTERNATIONAL-AFFAIRS",
    "GEOGRAPHY-ENVIRONMENT-AND-DIGESTER-MANAGEMENT",
    "GENERAL-SCIENCE",
    "COMPUTER-AND-INFORMATION-TECHNOLOGY",
    "MATHEMATICAL-REASONING",
    "MENTAL-ABILITY",
    "ETHICS-VALUES-GOOD-GOVERNANCE",
}

TAXONOMY_CORE_12 = _build_taxonomy_text(CORE_12_SLUGS)
TAXONOMY_MEDICAL = _build_taxonomy_text({"MEDICAL-SCIENCE"})
TAXONOMY_DENTAL = _build_taxonomy_text({"DENTAL-SCIENCE"})


def q_uid(q: dict[str, Any]) -> str:
    return f"{q['exam_slug']}__q{int(q['question_number']):03d}"


def init_db(db_path: Path) -> None:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(str(db_path), timeout=60.0) as conn:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS topic_labels (
                uid TEXT PRIMARY KEY,
                subject_slug TEXT NOT NULL,
                topic_id TEXT NOT NULL,
                model TEXT NOT NULL,
                updated_at REAL NOT NULL
            )
            """
        )


def load_cached_uids(db_path: Path) -> set[str]:
    with sqlite3.connect(str(db_path), timeout=60.0) as conn:
        return {r[0] for r in conn.execute("SELECT uid FROM topic_labels").fetchall()}


def save_rows(db_path: Path, rows: list[tuple[str, str, str, str, float]]) -> None:
    if not rows:
        return
    with sqlite3.connect(str(db_path), timeout=60.0) as conn:
        conn.executemany(
            "INSERT OR REPLACE INTO topic_labels(uid, subject_slug, topic_id, model, updated_at) VALUES (?, ?, ?, ?, ?)",
            rows,
        )


def parse_json_array(raw_text: str) -> list[dict[str, Any]]:
    txt = (raw_text or "").strip()
    if txt.startswith("```"):
        txt = re.sub(r"^```(?:json)?\s*", "", txt)
        txt = re.sub(r"\s*```$", "", txt)
    try:
        parsed = json.loads(txt)
    except json.JSONDecodeError:
        m = re.search(r"\[.*\]", txt, flags=re.DOTALL)
        if not m:
            raise
        parsed = json.loads(m.group(0))
    if isinstance(parsed, list):
        return parsed
    if isinstance(parsed, dict):
        for v in parsed.values():
            if isinstance(v, list):
                return v
    return []


def build_prompt(batch: list[dict[str, Any]], group: str) -> str:
    if group == "medical":
        tax = TAXONOMY_MEDICAL
        scope_rule = "Every question belongs to MEDICAL-SCIENCE. Pick the single most accurate topic_id from the Medical Science list below."
    elif group == "dental":
        tax = TAXONOMY_DENTAL
        scope_rule = "Every question belongs to DENTAL-SCIENCE. Pick the single most accurate topic_id from the Dental Science list below."
    else:
        tax = TAXONOMY_CORE_12
        scope_rule = (
            "Choose the SINGLE most accurate `topic_id` from the 12-subject taxonomy below (the topic_id uniquely determines the subject).\n"
            "IMPORTANT SUBJECT-FIX RULES:\n"
            "- `hint_subject` comes from the raw source and is usually right, BUT fix it whenever clearly mis-grouped:\n"
            "  * Calendar/Day-of-week ('গতকাল শুক্রবার... কি বার'), Clock angle, Mirror/Water image, Blood relation, Direction sense, Coding-Decoding, Mechanical gears/pulleys/levers, Spatial figure counting, Logical puzzles/Pigeonhole worst-case ball puzzles -> MENTAL-ABILITY (MA_CALENDAR, MA_CLOCK, MA_MIRROR_WATER, MA_BLOOD_REL, MA_DIRECTION, MA_CODING_ALPHA, MA_SPATIAL_MECH, MA_LOGIC_PUZZLE, MA_NUM_SERIES, MA_VERBAL_SPELL)!\n"
            "  * Pure math problems (Probability P(A), Permutations/Combinations, Sets A={x:...}, Ratios x:y, Algebra formulas, Equations, Inequalities, Triangles, Circles, 3D Spheres/Cubes Mensuration -> M_MENSUR_TRIG, NOT M_CIRCLE!) -> MATHEMATICAL-REASONING!\n"
            "  * Bangla grammar vs Bangla literature -> separate cleanly into BANGLA-LANGUAGE vs BANGLA-LITERATURE.\n"
            "  * English grammar vs English literature -> separate cleanly into ENGLISH-LANGUAGE vs ENGLISH-LITERATURE.\n"
            "  * Rivers/Hills/Climate/Earthquakes/Cyclones -> GEOGRAPHY-ENVIRONMENT-AND-DIGESTER-MANAGEMENT when purely geographical/environmental."
        )

    compact = [
        {
            "uid": q_uid(q),
            "hint_subject": q.get("subject_slug") or "",
            "q": (q.get("question") or "")[:240],
            "ans": (q.get("correct_answer_text") or "")[:90],
        }
        for q in batch
    ]

    return (
        "You are an expert Bangladesh BPSC BCS Preliminary syllabus classifier.\n"
        f"{scope_rule}\n\n"
        f"ALLOWED TAXONOMY (use ONLY exact `topic_id` codes shown before parentheses):\n{tax}\n\n"
        f"Classify ALL {len(compact)} questions below. Return ONLY a strict JSON array of objects with exact keys `uid` and `topic_id`.\n\n"
        f"QUESTIONS:\n{json.dumps(compact, ensure_ascii=False)}"
    )


def classify_batch(
    client: Any,
    batch: list[dict[str, Any]],
    group: str,
    primary_model: str,
    allowed_ids: set[str],
    max_retries: int = 6,
) -> tuple[list[tuple[str, str, str]], str]:
    prompt = build_prompt(batch, group)
    expected_uids = {q_uid(q) for q in batch}
    models = list(dict.fromkeys([primary_model] + FALLBACK_MODELS))
    backoff = 3.0

    for attempt in range(max_retries):
        model_name = models[attempt % len(models)]
        try:
            resp = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config={
                    "response_mime_type": "application/json",
                    "temperature": 0.1,
                },
            )
            items = parse_json_array(resp.text or "[]")
            valid: list[tuple[str, str, str]] = []
            seen: set[str] = set()
            for it in items:
                if not isinstance(it, dict):
                    continue
                uid = str(it.get("uid") or "").strip()
                tid = str(it.get("topic_id") or "").strip()
                if uid not in expected_uids or uid in seen or tid not in allowed_ids:
                    continue
                spec = SPEC_BY_ID[tid]
                valid.append((uid, spec.subject_slug, tid))
                seen.add(uid)
            if valid:
                return valid, model_name
        except Exception as exc:
            msg = str(exc)
            sleep_s = min(35.0, backoff * 1.6)
            print(
                f"      [Classify/{group}] ({model_name}) retry {attempt + 1}/{max_retries} in {sleep_s:.1f}s ({msg[:95]})",
                flush=True,
            )
            time.sleep(sleep_s)
            backoff = sleep_s
    return [], primary_model


def run_group(
    client: Any,
    items: list[dict[str, Any]],
    group: str,
    allowed_ids: set[str],
    batch_size: int,
    workers: int,
    primary_model: str,
) -> int:
    if not items:
        return 0
    batches = [items[i : i + batch_size] for i in range(0, len(items), batch_size)]
    t0 = time.time()
    saved = 0
    done = 0
    print(f"[{group}] Classifying {len(items):,} Qs in {len(batches)} batches (batch={batch_size}, workers={workers})...", flush=True)

    with ThreadPoolExecutor(max_workers=workers) as pool:
        futs = [
            pool.submit(classify_batch, client, b, group, primary_model, allowed_ids)
            for b in batches
        ]
        for fut in as_completed(futs):
            valid, model_used = fut.result()
            now = time.time()
            db_rows = [(u, s, t, model_used, now) for u, s, t in valid]
            save_rows(CACHE_DB, db_rows)
            saved += len(db_rows)
            done += 1
            if done % 6 == 0 or done == len(batches):
                dt = max(time.time() - t0, 0.1)
                print(
                    f"  [{group}] batch {done}/{len(batches)} | saved={saved:,}/{len(items):,} | {saved / dt:.1f} Qs/s | {dt:.1f}s",
                    flush=True,
                )
    return saved


def main() -> None:
    parser = argparse.ArgumentParser(description="Precision Gemini topic+subject classifier for all 6,149 BCS Qs")
    parser.add_argument("--model", type=str, default="gemini-3.1-flash-lite")
    parser.add_argument("--batch-size", type=int, default=40)
    parser.add_argument("--workers", type=int, default=3)
    args = parser.parse_args()

    api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not set.")

    from google import genai  # type: ignore
    from google.genai import types  # type: ignore

    client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=90_000))
    init_db(CACHE_DB)

    all_qs = [
        json.loads(line)
        for line in ENRICHED_JSONL.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    cached = load_cached_uids(CACHE_DB)
    print(f"Loaded {len(all_qs):,} BCS Qs | already classified: {len(cached):,}", flush=True)

    core_allowed = {s.sub_id for s in SUBTOPIC_SPECS if s.subject_slug in CORE_12_SLUGS}
    med_allowed = {s.sub_id for s in SUBTOPIC_SPECS if s.subject_slug == "MEDICAL-SCIENCE"}
    den_allowed = {s.sub_id for s in SUBTOPIC_SPECS if s.subject_slug == "DENTAL-SCIENCE"}

    for pass_num in (1, 2):
        cached = load_cached_uids(CACHE_DB)
        core_todo = [q for q in all_qs if q.get("subject_slug") in CORE_12_SLUGS and q_uid(q) not in cached]
        med_todo = [q for q in all_qs if q.get("subject_slug") == "MEDICAL-SCIENCE" and q_uid(q) not in cached]
        den_todo = [q for q in all_qs if q.get("subject_slug") == "DENTAL-SCIENCE" and q_uid(q) not in cached]
        if not (core_todo or med_todo or den_todo):
            break
        bs = args.batch_size if pass_num == 1 else 15
        wk = args.workers if pass_num == 1 else 2
        if pass_num == 2:
            print(f"[Cleanup Pass] Remaining: core={len(core_todo)}, med={len(med_todo)}, den={len(den_todo)}", flush=True)
        run_group(client, core_todo, "core12", core_allowed, bs, wk, args.model)
        run_group(client, med_todo, "medical", med_allowed, bs, wk, args.model)
        run_group(client, den_todo, "dental", den_allowed, bs, wk, args.model)

    final_cached = load_cached_uids(CACHE_DB)
    print(f"\nTOPIC CLASSIFICATION COMPLETE | classified={len(final_cached):,}/{len(all_qs):,}", flush=True)


if __name__ == "__main__":
    main()
