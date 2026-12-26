#!/usr/bin/env python3
"""
Checkpointed Gemini AI Batch Enricher for the Interactive BCS Preliminary Question Bank.

Enriches TWO essential target groups from `predictions/enriched_questions.jsonl`:
  1. ALL Mathematical Reasoning (593) + Mental Ability (212) = 805 questions:
     Generates structured:
       - `detailed_solution`: Step-by-step Bangla solution (KaTeX-safe LaTeX in \\(...\\))
       - `shortcut_technique`: Fast 15-20s exam-hall shortcut technique in Bangla
       - `shortcut_formula`: Key formula / trick expression
       - `time_save_tip`: Option-elimination or mental-math tip
  2. ALL remaining questions with missing (empty) or thin (<60 chars) explanations (~820 Qs):
     Generates crisp, accurate, BCS-authentic Bangla/English explanations grounded in
     the verified correct answer.

Stores every enriched item atomically in SQLite WAL cache (`enrichment_cache.sqlite`),
so interruptions or rate limits never lose progress.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sqlite3
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
ENRICHED_JSONL = ROOT_DIR / "predictions" / "enriched_questions.jsonl"
CACHE_DB = Path(__file__).resolve().parent / "enrichment_cache.sqlite"

MATH_SUBJECTS = {"MATHEMATICAL-REASONING", "MENTAL-ABILITY"}
ENGLISH_SUBJECTS = {"ENGLISH-LANGUAGE", "ENGLISH-LITERATURE"}

FALLBACK_MODELS = [
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash",
]


def q_uid(q: dict[str, Any]) -> str:
    return f"{q['exam_slug']}__q{int(q['question_number']):03d}"


def init_db(db_path: Path) -> None:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(str(db_path), timeout=60.0) as conn:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS enrichments (
                uid TEXT PRIMARY KEY,
                kind TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                model TEXT NOT NULL,
                updated_at REAL NOT NULL
            )
            """
        )


def load_cached_uids(db_path: Path) -> dict[str, str]:
    with sqlite3.connect(str(db_path), timeout=60.0) as conn:
        rows = conn.execute("SELECT uid, kind FROM enrichments").fetchall()
        return {r[0]: r[1] for r in rows}


def save_enrichments(db_path: Path, rows: list[tuple[str, str, str, str, float]]) -> None:
    if not rows:
        return
    with sqlite3.connect(str(db_path), timeout=60.0) as conn:
        conn.executemany(
            "INSERT OR REPLACE INTO enrichments(uid, kind, payload_json, model, updated_at) VALUES (?, ?, ?, ?, ?)",
            rows,
        )


def extract_json_array(raw_text: str) -> list[dict[str, Any]]:
    txt = (raw_text or "").strip()
    if txt.startswith("```"):
        txt = re.sub(r"^```(?:json)?\s*", "", txt)
        txt = re.sub(r"\s*```$", "", txt)
    # Fix invalid single-backslash escapes inside JSON strings (common with LaTeX like \frac, \sqrt)
    # First try strict parse; if it fails, double-escape lone LaTeX backslashes
    try:
        parsed = json.loads(txt)
    except json.JSONDecodeError:
        # Protect valid JSON escapes (\", \\, \/, \b, \f, \n, \r, \t, \uXXXX) while escaping other backslashes
        # Note: in LaTeX \frac starts with \f, \theta starts with \t, \beta starts with \b, \rightarrow starts with \r!
        repaired = re.sub(r'\\(?!["\\/u])', r"\\\\", txt)
        try:
            parsed = json.loads(repaired)
        except json.JSONDecodeError:
            # Try slicing outermost [ ... ]
            m = re.search(r"\[.*\]", repaired, flags=re.DOTALL)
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


def build_math_prompt(batch: list[dict[str, Any]]) -> str:
    compact = []
    for q in batch:
        opts = {o["label"]: o["text"] for o in q.get("options", [])}
        compact.append(
            {
                "uid": q_uid(q),
                "subject": q.get("subject_slug"),
                "chapter": q.get("chapter", ""),
                "question": q.get("question", ""),
                "options": opts,
                "correct_option": q.get("correct_option"),
                "correct_answer": q.get("correct_answer_text") or "",
                "existing_explanation": (q.get("explanation") or "")[:350],
            }
        )
    return (
        "You are an expert Bangladesh BCS Preliminary Mathematics & Mental Ability tutor.\n"
        f"For EVERY question in the JSON list below ({len(compact)} items), write a crystal-clear, verified Bangla solution AND an exam-hall shortcut technique.\n\n"
        "STRICT RULES:\n"
        "1. Verify the math against the provided `correct_option` & `correct_answer`.\n"
        "2. Write clean Bangla prose. For math expressions/formulas, wrap inline LaTeX in `\\(...\\)` (remember to JSON-escape backslashes as `\\\\(` and `\\\\)` and `\\\\frac{a}{b}`!).\n"
        "3. `detailed_solution`: Step-by-step full explanation (2-5 clear steps separated by newlines).\n"
        "4. `shortcut_technique`: Fast 15-second exam-hall shortcut method / mental-math trick / direct substitution.\n"
        "5. `shortcut_formula`: The core formula or pattern rule (concise, 1 line; use `\\(...\\)` if algebraic).\n"
        "6. `time_save_tip`: Quick option-elimination, unit-digit, or sanity-check tip (1 short sentence).\n"
        "7. Return ONLY a valid JSON array with exact keys: `uid`, `detailed_solution`, `shortcut_technique`, `shortcut_formula`, `time_save_tip`.\n\n"
        f"QUESTIONS:\n{json.dumps(compact, ensure_ascii=False)}"
    )


def build_explanation_prompt(batch: list[dict[str, Any]]) -> str:
    compact = []
    for q in batch:
        opts = {o["label"]: o["text"] for o in q.get("options", [])}
        lang = "English" if q.get("subject_slug") in ENGLISH_SUBJECTS else "Bangla"
        compact.append(
            {
                "uid": q_uid(q),
                "subject": q.get("subject_slug"),
                "chapter": q.get("chapter", ""),
                "language": lang,
                "question": q.get("question", ""),
                "options": opts,
                "correct_option": q.get("correct_option"),
                "correct_answer": q.get("correct_answer_text") or "",
                "existing_note": (q.get("explanation") or "")[:120],
            }
        )
    return (
        "You are a senior Bangladesh BCS Preliminary academic editor.\n"
        f"For EVERY question below ({len(compact)} items), write a thorough, factually accurate, exam-useful explanation.\n\n"
        "STRICT RULES:\n"
        "1. Respect each item's `language` field (`Bangla` for Bangla/GK/Science/ICT/Medical/Dental/Ethics/Geography; `English` for English Language & Literature).\n"
        "2. Explain clearly WHY the `correct_answer` is right, and add 1-2 closely related high-yield BCS facts or rules (e.g., grammar rule, author's other famous works, related Constitution article, date/location, or why close distractors are wrong).\n"
        "3. Keep each explanation crisp and information-dense (2-4 sentences, ~150-400 characters).\n"
        "4. Return ONLY a valid JSON array with exact keys: `uid`, `detailed_explanation`.\n\n"
        f"QUESTIONS:\n{json.dumps(compact, ensure_ascii=False)}"
    )


def call_gemini_batch(
    client: Any,
    prompt: str,
    expected_uids: set[str],
    kind: str,
    primary_model: str,
    max_retries: int = 6,
) -> tuple[list[dict[str, Any]], str]:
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
                    "temperature": 0.25,
                },
            )
            items = extract_json_array(resp.text or "[]")
            valid: list[dict[str, Any]] = []
            seen: set[str] = set()
            for it in items:
                if not isinstance(it, dict):
                    continue
                uid = str(it.get("uid") or "").strip()
                if uid not in expected_uids or uid in seen:
                    continue
                if kind == "math_shortcut":
                    sol = str(it.get("detailed_solution") or "").strip()
                    sh = str(it.get("shortcut_technique") or "").strip()
                    if not sol or not sh:
                        continue
                    valid.append(
                        {
                            "uid": uid,
                            "detailed_solution": sol,
                            "shortcut_technique": sh,
                            "shortcut_formula": str(it.get("shortcut_formula") or "").strip(),
                            "time_save_tip": str(it.get("time_save_tip") or "").strip(),
                        }
                    )
                    seen.add(uid)
                else:
                    exp = str(it.get("detailed_explanation") or "").strip()
                    if len(exp) < 25:
                        continue
                    valid.append({"uid": uid, "detailed_explanation": exp})
                    seen.add(uid)
            if valid:
                return valid, model_name
        except Exception as exc:
            msg = str(exc)
            sleep_s = min(35.0, backoff * 1.6)
            print(
                f"      [Enrich/{kind}] ({model_name}) retry {attempt + 1}/{max_retries} in {sleep_s:.1f}s ({msg[:100]})",
                flush=True,
            )
            time.sleep(sleep_s)
            backoff = sleep_s
    return [], primary_model


def process_batches(
    client: Any,
    items: list[dict[str, Any]],
    kind: str,
    batch_size: int,
    workers: int,
    primary_model: str,
    db_path: Path,
) -> int:
    if not items:
        return 0
    batches = [items[i : i + batch_size] for i in range(0, len(items), batch_size)]
    t0 = time.time()
    saved_total = 0
    done_batches = 0

    def _work(b: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], str]:
        prompt = build_math_prompt(b) if kind == "math_shortcut" else build_explanation_prompt(b)
        exp_uids = {q_uid(q) for q in b}
        return call_gemini_batch(client, prompt, exp_uids, kind, primary_model)

    print(
        f"[{kind}] Starting {len(items)} questions in {len(batches)} batches "
        f"(batch={batch_size}, workers={workers}, model={primary_model})...",
        flush=True,
    )
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futs = [pool.submit(_work, b) for b in batches]
        for fut in as_completed(futs):
            valid, model_used = fut.result()
            now = time.time()
            db_rows = [
                (v["uid"], kind, json.dumps(v, ensure_ascii=False), model_used, now)
                for v in valid
            ]
            save_enrichments(db_path, db_rows)
            saved_total += len(db_rows)
            done_batches += 1
            if done_batches % 4 == 0 or done_batches == len(batches):
                dt = max(time.time() - t0, 0.1)
                rate = saved_total / dt
                print(
                    f"  [{kind}] batch {done_batches}/{len(batches)} | saved={saved_total}/{len(items)} "
                    f"| {rate:.1f} Qs/s | {dt:.1f}s",
                    flush=True,
                )
    return saved_total


def main() -> None:
    parser = argparse.ArgumentParser(description="Enrich BCS questions with Math Shortcuts & Detailed Explanations")
    parser.add_argument("--model", type=str, default="gemini-3.1-flash-lite")
    parser.add_argument("--math-batch", type=int, default=12)
    parser.add_argument("--exp-batch", type=int, default=18)
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--passes", nargs="+", default=["math", "explanations"], choices=["math", "explanations"])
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
    print(f"Loaded {len(all_qs):,} BCS questions | existing cached enrichments: {len(cached):,}", flush=True)

    # Pass 1: ALL Math (593) + Mental Ability (212) = 805 questions
    if "math" in args.passes:
        math_targets = [
            q for q in all_qs
            if q.get("subject_slug") in MATH_SUBJECTS and cached.get(q_uid(q)) != "math_shortcut"
        ]
        process_batches(
            client, math_targets, "math_shortcut", args.math_batch, args.workers, args.model, CACHE_DB
        )
        # Retry any stragglers that a batch dropped (1 quick cleanup pass)
        cached = load_cached_uids(CACHE_DB)
        math_retry = [
            q for q in all_qs
            if q.get("subject_slug") in MATH_SUBJECTS and cached.get(q_uid(q)) != "math_shortcut"
        ]
        if math_retry:
            print(f"[math_shortcut] Cleanup pass for {len(math_retry)} remaining items...", flush=True)
            process_batches(client, math_retry, "math_shortcut", 8, 2, args.model, CACHE_DB)

    # Pass 2: ALL remaining non-math questions with missing or thin (<60 chars) explanations
    if "explanations" in args.passes:
        cached = load_cached_uids(CACHE_DB)
        exp_targets = [
            q for q in all_qs
            if q.get("subject_slug") not in MATH_SUBJECTS
            and len((q.get("explanation") or "").strip()) < 60
            and q_uid(q) not in cached
        ]
        process_batches(
            client, exp_targets, "explanation_fill", args.exp_batch, args.workers, args.model, CACHE_DB
        )
        cached = load_cached_uids(CACHE_DB)
        exp_retry = [
            q for q in all_qs
            if q.get("subject_slug") not in MATH_SUBJECTS
            and len((q.get("explanation") or "").strip()) < 60
            and q_uid(q) not in cached
        ]
        if exp_retry:
            print(f"[explanation_fill] Cleanup pass for {len(exp_retry)} remaining items...", flush=True)
            process_batches(client, exp_retry, "explanation_fill", 10, 2, args.model, CACHE_DB)

    cached_final = load_cached_uids(CACHE_DB)
    math_done = sum(1 for v in cached_final.values() if v == "math_shortcut")
    exp_done = sum(1 for v in cached_final.values() if v == "explanation_fill")
    print(
        f"\nENRICHMENT COMPLETE | math_shortcut={math_done}/805 | explanation_fill={exp_done} | total_cached={len(cached_final):,}",
        flush=True,
    )


if __name__ == "__main__":
    main()
