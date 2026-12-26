#!/usr/bin/env python3
"""
Strict Quality Gate & Validator for BCS Preparation Hub (`প্রস্তুতি`) compiled bundles.

Validates:
  - `public/data/prep/constitution.json`   (143 articles, canonical Parts, Bangla summaries, >=40 high-yield)
  - `public/data/prep/predicted_52nd.json` (200 MCQs mapped to exact 151 atomic topicIds in meta.json)
  - `public/data/prep/<subject_slug>.json` (all 12 core subjects, 151/151 atomic topicIds, 0 missing/orphans)
  - `public/data/prep/index.json`          (50th+ 200-mark weights, counts parity, global vault[] completeness)

Enforces per-topic richness minimums, MCQ option/answer integrity, balanced KaTeX delimiters,
valid HTTPS URLs, valid UTF-8 JSON, and reports raw + gzipped bundle sizes.
Exits 0 on pass, non-zero (1) on any failure.
"""

from __future__ import annotations

import argparse
import gzip
import json
import re
import sys
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

SCRIPT_DIR = Path(__file__).resolve().parent
WEB_DIR = SCRIPT_DIR.parent
META_PATH = WEB_DIR / "public" / "data" / "meta.json"
DEFAULT_PREP_DIR = WEB_DIR / "public" / "data" / "prep"

EXPECTED_MARKS_50_PLUS: dict[str, int] = {
    "BANGLA-LANGUAGE": 15,
    "BANGLA-LITERATURE": 15,
    "ENGLISH-LANGUAGE": 15,
    "ENGLISH-LITERATURE": 15,
    "BANGLADESH-AFFAIRS": 25,
    "INTERNATIONAL-AFFAIRS": 25,
    "GEOGRAPHY-ENVIRONMENT-AND-DIGESTER-MANAGEMENT": 10,
    "GENERAL-SCIENCE": 15,
    "COMPUTER-AND-INFORMATION-TECHNOLOGY": 15,
    "MATHEMATICAL-REASONING": 20,
    "MENTAL-ABILITY": 15,
    "ETHICS-VALUES-GOOD-GOVERNANCE": 15,
}

VALID_RESOURCE_KINDS = {"nctb", "book", "youtube", "web"}
VALID_VAULT_KINDS = {"shortcut", "mnemonic", "trap"}
BANGLA_CHAR_RX = re.compile(r"[\u0980-\u09FF]")
STRAY_PART_SUFFIX_RX = re.compile(r"\s+[A-Z]$")


def check_balanced_braces_in_math(math_body: str) -> bool:
    depth = 0
    i = 0
    n = len(math_body)
    while i < n:
        ch = math_body[i]
        if ch == "\\" and i + 1 < n:
            i += 2  # Skip escaped char like \{ or \}
            continue
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth < 0:
                return False
        i += 1
    return depth == 0


def check_katex_string(text: str) -> list[str]:
    """Validate balanced \\(...\\), \\[...\\], $$...$$ and braces inside math spans."""
    issues: list[str] = []

    # 1. Check \( ... \) ordering & balance
    in_inline = False
    i = 0
    n = len(text)
    inline_start = -1
    while i < n - 1:
        pair = text[i : i + 2]
        if pair == r"\(":
            if in_inline:
                issues.append(r"nested or unclosed '\(' delimiter")
                break
            in_inline = True
            inline_start = i + 2
            i += 2
            continue
        if pair == r"\)":
            if not in_inline:
                issues.append(r"unmatched closing '\)' delimiter")
                break
            body = text[inline_start:i]
            if not check_balanced_braces_in_math(body):
                issues.append(f"unbalanced braces inside \\(...\\): {body[:40]!r}")
            in_inline = False
            i += 2
            continue
        i += 1
    if in_inline:
        issues.append(r"unclosed '\(' delimiter")

    # 2. Check \[ ... \] ordering & balance
    in_block = False
    i = 0
    block_start = -1
    while i < n - 1:
        pair = text[i : i + 2]
        if pair == r"\[":
            if in_block:
                issues.append(r"nested or unclosed '\[' delimiter")
                break
            in_block = True
            block_start = i + 2
            i += 2
            continue
        if pair == r"\]":
            if not in_block:
                issues.append(r"unmatched closing '\]' delimiter")
                break
            body = text[block_start:i]
            if not check_balanced_braces_in_math(body):
                issues.append(f"unbalanced braces inside \\[...\\]: {body[:40]!r}")
            in_block = False
            i += 2
            continue
        i += 1
    if in_block:
        issues.append(r"unclosed '\[' delimiter")

    # 3. Check $$ ... $$ pairs
    dollar_positions = [m.start() for m in re.finditer(r"(?<!\\)\$\$", text)]
    if len(dollar_positions) % 2 != 0:
        issues.append("unbalanced '$$' math delimiter")
    else:
        for k in range(0, len(dollar_positions), 2):
            body = text[dollar_positions[k] + 2 : dollar_positions[k + 1]]
            if not check_balanced_braces_in_math(body):
                issues.append(f"unbalanced braces inside $$...$$: {body[:40]!r}")

    return issues


def walk_strings_for_katex(obj: Any, path_prefix: str, errors: list[str]) -> None:
    if isinstance(obj, str):
        if "\\" in obj or "$$" in obj:
            for issue in check_katex_string(obj):
                errors.append(f"{path_prefix}: KaTeX error ({issue})")
    elif isinstance(obj, list):
        for idx, item in enumerate(obj):
            walk_strings_for_katex(item, f"{path_prefix}[{idx}]", errors)
    elif isinstance(obj, dict):
        for k, v in obj.items():
            if k in ("url", "uid", "topicId", "subjectSlug", "id"):
                continue
            walk_strings_for_katex(v, f"{path_prefix}.{k}", errors)


def is_valid_https_url(url: str) -> bool:
    if not url or any(ch.isspace() for ch in url):
        return False
    parsed = urlparse(url)
    return parsed.scheme == "https" and bool(parsed.netloc) and "." in parsed.netloc


def validate_mcq(
    mcq: dict[str, Any],
    context: str,
    valid_topics_by_subject: dict[str, set[str]],
    seen_uids: set[str],
    errors: list[str],
    expected_subject: str | None = None,
    expected_topic: str | None = None,
) -> None:
    uid = str(mcq.get("uid") or "").strip()
    if not uid:
        errors.append(f"{context}: missing uid")
    elif uid in seen_uids:
        errors.append(f"{context}: duplicate MCQ uid '{uid}'")
    else:
        seen_uids.add(uid)

    subj = str(mcq.get("subjectSlug") or "").strip()
    tid = str(mcq.get("topicId") or "").strip()
    if expected_subject and subj != expected_subject:
        errors.append(f"{context} ({uid}): subjectSlug '{subj}' != expected '{expected_subject}'")
    if expected_topic and tid != expected_topic:
        errors.append(f"{context} ({uid}): topicId '{tid}' != expected '{expected_topic}'")
    if subj not in valid_topics_by_subject:
        errors.append(f"{context} ({uid}): invalid subjectSlug '{subj}'")
    elif tid not in valid_topics_by_subject[subj]:
        errors.append(f"{context} ({uid}): topicId '{tid}' not in meta.json subject '{subj}'")

    question = str(mcq.get("question") or "").strip()
    if len(question) < 6:
        errors.append(f"{context} ({uid}): question text too short or empty")

    opts = mcq.get("options")
    if not isinstance(opts, list) or len(opts) != 4:
        errors.append(f"{context} ({uid}): must have exactly 4 options (got {len(opts) if isinstance(opts, list) else type(opts).__name__})")
        return

    labels: list[str] = []
    for idx, opt in enumerate(opts):
        if not isinstance(opt, dict):
            errors.append(f"{context} ({uid}): option[{idx}] is not an object")
            continue
        lbl = str(opt.get("label") or "").strip()
        txt = str(opt.get("text") or "").strip()
        if not lbl:
            errors.append(f"{context} ({uid}): option[{idx}] missing label")
        if not txt:
            errors.append(f"{context} ({uid}): option[{idx}] missing text")
        labels.append(lbl)

    if len(set(labels)) != 4:
        errors.append(f"{context} ({uid}): option labels are not 4 unique values: {labels}")

    corr = str(mcq.get("correctOption") or "").strip()
    if corr not in labels:
        errors.append(f"{context} ({uid}): correctOption '{corr}' not in option labels {labels}")

    exp = str(mcq.get("explanation") or "").strip()
    if len(exp) < 10:
        errors.append(f"{context} ({uid}): explanation is missing or too short (< 10 chars)")

    walk_strings_for_katex(mcq, f"{context}({uid})", errors)


def validate_constitution(prep_dir: Path, errors: list[str]) -> tuple[Path | None, dict[str, Any]]:
    path = prep_dir / "constitution.json"
    stats: dict[str, Any] = {"count": 0, "high_yield": 0, "parts": 0}
    if not path.exists():
        errors.append(f"Missing required file: {path}")
        return None, stats

    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        errors.append(f"constitution.json: invalid UTF-8 JSON ({exc})")
        return path, stats

    if not isinstance(data, list):
        errors.append("constitution.json: root must be a JSON array")
        return path, stats

    stats["count"] = len(data)
    if len(data) != 166:
        errors.append(f"constitution.json: expected 166 active official articles, got {len(data)}")

    seen_art_nos: set[str] = set()
    parts: set[str] = set()
    high_yield_cnt = 0

    for idx, art in enumerate(data):
        ctx = f"constitution.json[{idx}]"
        if not isinstance(art, dict):
            errors.append(f"{ctx}: article must be an object")
            continue
        art_no = str(art.get("articleNo") or "").strip()
        part = str(art.get("part") or "").strip()
        title = str(art.get("title") or "").strip()
        text_en = str(art.get("textEn") or "").strip()
        summary_bn = str(art.get("summaryBn") or "").strip()
        is_hy = art.get("isHighYield")

        if not art_no:
            errors.append(f"{ctx}: missing articleNo")
        elif art_no in seen_art_nos:
            errors.append(f"{ctx}: duplicate articleNo '{art_no}'")
        else:
            seen_art_nos.add(art_no)

        if not part:
            errors.append(f"{ctx} (Art {art_no}): missing part")
        else:
            parts.add(part)
            if STRAY_PART_SUFFIX_RX.search(part):
                errors.append(f"{ctx} (Art {art_no}): uncleaned trailing letter in part '{part}'")

        if not title:
            errors.append(f"{ctx} (Art {art_no}): missing title")
        if not text_en:
            errors.append(f"{ctx} (Art {art_no}): missing textEn")
        if len(summary_bn) < 15 or not BANGLA_CHAR_RX.search(summary_bn):
            errors.append(f"{ctx} (Art {art_no}): summaryBn must be crisp Bangla text (>=15 chars)")
        if not isinstance(is_hy, bool):
            errors.append(f"{ctx} (Art {art_no}): isHighYield must be boolean")
        elif is_hy:
            high_yield_cnt += 1
            if not str(art.get("bcsNotes") or "").strip():
                errors.append(f"{ctx} (Art {art_no}): high-yield article missing bcsNotes")

    stats["high_yield"] = high_yield_cnt
    stats["parts"] = len(parts)
    if high_yield_cnt < 50:
        errors.append(f"constitution.json: expected >= 50 high-yield articles, got {high_yield_cnt}")

    required_landmark_articles = {
        "1", "2", "2A", "3", "4", "4A", "6", "7", "7A", "7B", "8", "9", "10", "11", "12",
        "18A", "22", "23A", "27", "28", "30", "33", "38", "39", "44", "47A", "48", "55",
        "61", "65", "70", "77", "81", "93", "94", "102", "115", "116", "116A", "117",
        "118", "124", "127", "137", "141A", "142", "145A", "150", "153",
    }
    missing_landmarks = sorted(required_landmark_articles - seen_art_nos)
    if missing_landmarks:
        errors.append(f"constitution.json: missing required landmark article(s): {missing_landmarks}")
    if "Part X: Amendment of the Constitution" not in parts:
        errors.append("constitution.json: missing Part X (Amendment of the Constitution)")

    return path, stats


def validate_predicted_52nd(
    prep_dir: Path,
    valid_topics_by_subject: dict[str, set[str]],
    errors: list[str],
) -> tuple[Path | None, dict[str, Any]]:
    path = prep_dir / "predicted_52nd.json"
    stats: dict[str, Any] = {"count": 0, "unique_topics": 0, "subjects": 0}
    if not path.exists():
        errors.append(f"Missing required file: {path}")
        return None, stats

    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        errors.append(f"predicted_52nd.json: invalid UTF-8 JSON ({exc})")
        return path, stats

    if not isinstance(data, list):
        errors.append("predicted_52nd.json: root must be a JSON array")
        return path, stats

    stats["count"] = len(data)
    if len(data) != 200:
        errors.append(f"predicted_52nd.json: expected 200 MCQs, got {len(data)}")

    seen_uids: set[str] = set()
    mapped_topics: set[str] = set()
    mapped_subjects: set[str] = set()

    for idx, mcq in enumerate(data):
        ctx = f"predicted_52nd.json[{idx}]"
        if not isinstance(mcq, dict):
            errors.append(f"{ctx}: item must be an object")
            continue
        uid = str(mcq.get("uid") or "")
        if not uid.startswith("PRED52_"):
            errors.append(f"{ctx}: uid '{uid}' must start with 'PRED52_'")
        src_lbl = str(mcq.get("sourceLabel") or "")
        if src_lbl != "৫২তম বিসিএস প্রেডিক্টেড":
            errors.append(f"{ctx} ({uid}): sourceLabel '{src_lbl}' != '৫২তম বিসিএস প্রেডিক্টেড'")

        validate_mcq(mcq, ctx, valid_topics_by_subject, seen_uids, errors)
        if mcq.get("topicId"):
            mapped_topics.add(mcq["topicId"])
        if mcq.get("subjectSlug"):
            mapped_subjects.add(mcq["subjectSlug"])

    stats["unique_topics"] = len(mapped_topics)
    stats["subjects"] = len(mapped_subjects)
    return path, stats


def validate_topic_lesson(
    lesson: dict[str, Any],
    subject_slug: str,
    topic_id: str,
    past_q_count: int,
    valid_topics_by_subject: dict[str, set[str]],
    seen_mcq_uids: set[str],
    errors: list[str],
) -> None:
    ctx = f"{subject_slug}/{topic_id}"

    if str(lesson.get("topicId") or "") != topic_id:
        errors.append(f"{ctx}: lesson.topicId mismatch")
    if str(lesson.get("subjectSlug") or "") != subject_slug:
        errors.append(f"{ctx}: lesson.subjectSlug mismatch")
    if not str(lesson.get("titleBn") or "").strip():
        errors.append(f"{ctx}: missing titleBn")
    if not str(lesson.get("syllabusUnit") or "").strip():
        errors.append(f"{ctx}: missing syllabusUnit")
    est = lesson.get("estimatedMinutes")
    if not isinstance(est, int) or est < 3:
        errors.append(f"{ctx}: estimatedMinutes must be int >= 3 (got {est!r})")

    overview = str(lesson.get("overview") or "").strip()
    if len(overview) < 40:
        errors.append(f"{ctx}: overview length {len(overview)} < 40 chars")

    hyp = lesson.get("highYieldPoints")
    if not isinstance(hyp, list) or len([x for x in hyp if str(x).strip()]) < 3:
        errors.append(f"{ctx}: highYieldPoints must have >= 3 non-empty items")

    concepts = lesson.get("concepts")
    if not isinstance(concepts, list) or len(concepts) < 3:
        errors.append(f"{ctx}: concepts count {len(concepts) if isinstance(concepts, list) else 0} < 3")
    else:
        for ci, c in enumerate(concepts):
            c_ctx = f"{ctx}.concepts[{ci}]"
            if not str(c.get("id") or "").strip():
                errors.append(f"{c_ctx}: missing id")
            if not str(c.get("title") or "").strip():
                errors.append(f"{c_ctx}: missing title")
            if not str(c.get("summary") or "").strip():
                errors.append(f"{c_ctx}: missing summary")
            bullets = c.get("bullets")
            if not isinstance(bullets, list) or len([b for b in bullets if str(b).strip()]) < 2:
                errors.append(f"{c_ctx}: must have >= 2 non-empty bullets")

    tables = lesson.get("tables")
    timelines = lesson.get("timelines")
    t_cnt = len(tables) if isinstance(tables, list) else 0
    tl_cnt = len(timelines) if isinstance(timelines, list) else 0
    if t_cnt + tl_cnt < 1:
        errors.append(f"{ctx}: len(tables) + len(timelines) must be >= 1")
    if isinstance(tables, list):
        for ti, tbl in enumerate(tables):
            hdrs = tbl.get("headers") or []
            rows = tbl.get("rows") or []
            if not str(tbl.get("title") or "").strip():
                errors.append(f"{ctx}.tables[{ti}]: missing title")
            if len(hdrs) < 2:
                errors.append(f"{ctx}.tables[{ti}]: must have >= 2 headers")
            if len(rows) < 1:
                errors.append(f"{ctx}.tables[{ti}]: must have >= 1 row")
            for ri, row in enumerate(rows):
                if not isinstance(row, list) or len(row) != len(hdrs):
                    errors.append(f"{ctx}.tables[{ti}].rows[{ri}]: column count {len(row) if isinstance(row, list) else '?'} != headers {len(hdrs)}")
    if isinstance(timelines, list):
        for tli, item in enumerate(timelines):
            for field in ("period", "title", "detail"):
                if not str(item.get(field) or "").strip():
                    errors.append(f"{ctx}.timelines[{tli}]: missing {field}")

    shortcuts = lesson.get("shortcuts")
    if not isinstance(shortcuts, list) or len(shortcuts) < 2:
        errors.append(f"{ctx}: shortcuts count {len(shortcuts) if isinstance(shortcuts, list) else 0} < 2")
    else:
        for si, sc in enumerate(shortcuts):
            for field in ("id", "title", "technique"):
                if not str(sc.get(field) or "").strip():
                    errors.append(f"{ctx}.shortcuts[{si}]: missing {field}")

    mnemonics = lesson.get("mnemonics")
    if not isinstance(mnemonics, list) or len(mnemonics) < 1:
        errors.append(f"{ctx}: mnemonics count {len(mnemonics) if isinstance(mnemonics, list) else 0} < 1")
    else:
        for mi, mn in enumerate(mnemonics):
            for field in ("id", "title", "cue"):
                if not str(mn.get(field) or "").strip():
                    errors.append(f"{ctx}.mnemonics[{mi}]: missing {field}")
            dec = mn.get("decoding")
            if not isinstance(dec, list) or len([d for d in dec if str(d).strip()]) < 2:
                errors.append(f"{ctx}.mnemonics[{mi}]: decoding must have >= 2 items")

    traps = lesson.get("traps")
    if not isinstance(traps, list) or len(traps) < 2:
        errors.append(f"{ctx}: traps count {len(traps) if isinstance(traps, list) else 0} < 2")
    else:
        for tri, tr in enumerate(traps):
            for field in ("id", "title", "commonMistake", "correctFact", "whyTricky"):
                if not str(tr.get(field) or "").strip():
                    errors.append(f"{ctx}.traps[{tri}]: missing {field}")

    flashcards = lesson.get("flashcards")
    if not isinstance(flashcards, list) or len(flashcards) < 5:
        errors.append(f"{ctx}: flashcards count {len(flashcards) if isinstance(flashcards, list) else 0} < 5")
    else:
        fc_ids: set[str] = set()
        for fi, fc in enumerate(flashcards):
            fid = str(fc.get("id") or "").strip()
            if not fid:
                errors.append(f"{ctx}.flashcards[{fi}]: missing id")
            elif fid in fc_ids:
                errors.append(f"{ctx}.flashcards[{fi}]: duplicate flashcard id '{fid}'")
            fc_ids.add(fid)
            if not str(fc.get("front") or "").strip() or not str(fc.get("back") or "").strip():
                errors.append(f"{ctx}.flashcards[{fi}]: front/back must be non-empty")

    mcqs = lesson.get("conceptMcqs")
    min_mcqs = 6 if past_q_count < 10 else 4
    if not isinstance(mcqs, list) or len(mcqs) < min_mcqs:
        errors.append(
            f"{ctx}: conceptMcqs count {len(mcqs) if isinstance(mcqs, list) else 0} < {min_mcqs}"
            + (" (thin topic < 10 past BCS Qs)" if min_mcqs == 6 else "")
        )
    else:
        for qi, mcq in enumerate(mcqs):
            validate_mcq(
                mcq,
                f"{ctx}.conceptMcqs[{qi}]",
                valid_topics_by_subject,
                seen_mcq_uids,
                errors,
                expected_subject=subject_slug,
                expected_topic=topic_id,
            )

    resources = lesson.get("resources")
    if not isinstance(resources, list) or len(resources) < 3:
        errors.append(f"{ctx}: resources count {len(resources) if isinstance(resources, list) else 0} < 3")
    else:
        for ri, res in enumerate(resources):
            kind = str(res.get("kind") or "").strip()
            if kind not in VALID_RESOURCE_KINDS:
                errors.append(f"{ctx}.resources[{ri}]: invalid kind '{kind}'")
            if not str(res.get("title") or "").strip() or not str(res.get("subtitle") or "").strip():
                errors.append(f"{ctx}.resources[{ri}]: missing title or subtitle")
            url = res.get("url")
            if url is not None and str(url).strip() != "":
                if not is_valid_https_url(str(url).strip()):
                    errors.append(f"{ctx}.resources[{ri}]: invalid https URL {url!r}")

    nctb = lesson.get("nctbExcerpts")
    if not isinstance(nctb, list):
        errors.append(f"{ctx}: nctbExcerpts must be a list")
    else:
        for ni, ex in enumerate(nctb):
            for field in ("bookTitle", "grade", "chapter", "pageRange", "excerpt"):
                if not str(ex.get(field) or "").strip():
                    errors.append(f"{ctx}.nctbExcerpts[{ni}]: missing {field}")

    # Recursive KaTeX check across the entire topic lesson
    walk_strings_for_katex(lesson, ctx, errors)


def print_size_report(files: list[Path]) -> None:
    print("\n=== Bundle Size Report (Raw vs Gzip) ===")
    total_raw = 0
    total_gz = 0
    for f in files:
        if not f.exists():
            continue
        raw_b = f.read_bytes()
        gz_b = gzip.compress(raw_b, compresslevel=9)
        total_raw += len(raw_b)
        total_gz += len(gz_b)
        print(f"  {f.name:<52} {len(raw_b)/1024:7.1f} KB raw | {len(gz_b)/1024:6.1f} KB gzip")
    print(f"  {'-'*77}")
    print(f"  {'TOTAL':<52} {total_raw/1024:7.1f} KB raw | {total_gz/1024:6.1f} KB gzip")


def main() -> None:
    parser = argparse.ArgumentParser(description="Validate compiled BCS Preparation Hub data bundles.")
    parser.add_argument(
        "--static-only",
        action="store_true",
        help="Validate ONLY constitution.json and predicted_52nd.json.",
    )
    parser.add_argument(
        "--partial",
        action="store_true",
        help="Allow missing subject bundles (validates all present bundles + index.json + static).",
    )
    parser.add_argument(
        "--prep-dir",
        type=Path,
        default=DEFAULT_PREP_DIR,
        help="Directory containing compiled prep bundles (default: public/data/prep).",
    )
    args = parser.parse_args()

    prep_dir: Path = args.prep_dir
    meta = json.loads(META_PATH.read_text(encoding="utf-8"))
    core_subjects = [s for s in meta["subjects"] if s.get("isCore")]
    core_slugs = [s["slug"] for s in core_subjects]
    core_slug_set = set(core_slugs)

    valid_topics_by_subject: dict[str, set[str]] = {
        s["slug"]: {t["topicId"] for t in s["topics"]} for s in core_subjects
    }
    meta_topic_qcounts: dict[str, int] = {
        t["topicId"]: int(t["questionCount"])
        for s in core_subjects
        for t in s["topics"]
    }

    errors: list[str] = []
    checked_files: list[Path] = []

    # 1. Validate Constitution
    const_path, const_stats = validate_constitution(prep_dir, errors)
    if const_path:
        checked_files.append(const_path)

    # 2. Validate 52nd BCS Predicted MCQs
    pred_path, pred_stats = validate_predicted_52nd(prep_dir, valid_topics_by_subject, errors)
    if pred_path:
        checked_files.append(pred_path)

    if args.static_only:
        print(
            f"[Static Check] constitution.json: {const_stats['count']} articles "
            f"({const_stats['high_yield']} high-yield, {const_stats['parts']} Parts)"
        )
        print(
            f"[Static Check] predicted_52nd.json: {pred_stats['count']} MCQs "
            f"across {pred_stats['unique_topics']}/151 atomic topics ({pred_stats['subjects']}/12 subjects)"
        )
        print_size_report(checked_files)
        if errors:
            print(f"\n[FAIL] {len(errors)} validation error(s):", file=sys.stderr)
            for err in errors[:100]:
                print(f"  - {err}", file=sys.stderr)
            if len(errors) > 100:
                print(f"  ... and {len(errors) - 100} more.", file=sys.stderr)
            sys.exit(1)
        print("\n[PASS] Static prep bundles passed all validation checks!")
        sys.exit(0)

    # 3. Validate all 12 subject bundles & index.json
    index_path = prep_dir / "index.json"
    if not index_path.exists():
        errors.append(f"Missing required file: {index_path}")
        index_data = None
    else:
        checked_files.append(index_path)
        try:
            index_data = json.loads(index_path.read_text(encoding="utf-8"))
        except Exception as exc:
            errors.append(f"index.json: invalid UTF-8 JSON ({exc})")
            index_data = None

    seen_mcq_uids: set[str] = set()
    validated_bundles: dict[str, dict[str, Any]] = {}
    expected_vault_total = 0
    total_validated_topics = 0
    total_flashcards = 0
    total_concept_mcqs = 0
    total_nctb = 0

    for subj_meta in core_subjects:
        slug = subj_meta["slug"]
        b_path = prep_dir / f"{slug}.json"
        if not b_path.exists():
            if not args.partial:
                errors.append(f"Missing subject bundle: {b_path.name}")
            continue

        checked_files.append(b_path)
        try:
            bundle = json.loads(b_path.read_text(encoding="utf-8"))
        except Exception as exc:
            errors.append(f"{b_path.name}: invalid UTF-8 JSON ({exc})")
            continue

        validated_bundles[slug] = bundle
        if bundle.get("subjectSlug") != slug:
            errors.append(f"{b_path.name}: subjectSlug '{bundle.get('subjectSlug')}' != '{slug}'")

        topics_dict = bundle.get("topics")
        if not isinstance(topics_dict, dict):
            errors.append(f"{b_path.name}: 'topics' must be an object keyed by topicId")
            continue

        expected_tids = valid_topics_by_subject[slug]
        actual_tids = set(topics_dict.keys())
        missing_tids = sorted(expected_tids - actual_tids)
        orphan_tids = sorted(actual_tids - expected_tids)
        if missing_tids and not args.partial:
            errors.append(f"{b_path.name}: missing {len(missing_tids)} topicId(s): {missing_tids}")
        if orphan_tids:
            errors.append(f"{b_path.name}: orphan topicId(s) not in meta.json: {orphan_tids}")

        for tid in sorted(actual_tids & expected_tids):
            lesson = topics_dict[tid]
            validate_topic_lesson(
                lesson=lesson,
                subject_slug=slug,
                topic_id=tid,
                past_q_count=meta_topic_qcounts[tid],
                valid_topics_by_subject=valid_topics_by_subject,
                seen_mcq_uids=seen_mcq_uids,
                errors=errors,
            )
            total_validated_topics += 1
            total_flashcards += len(lesson.get("flashcards") or [])
            total_concept_mcqs += len(lesson.get("conceptMcqs") or [])
            total_nctb += len(lesson.get("nctbExcerpts") or [])
            expected_vault_total += (
                len(lesson.get("shortcuts") or [])
                + len(lesson.get("mnemonics") or [])
                + len(lesson.get("traps") or [])
            )

    # Check for orphan subject JSON files in prep_dir
    known_files = {"index.json", "constitution.json", "predicted_52nd.json"} | {f"{s}.json" for s in core_slugs}
    if prep_dir.exists():
        for extra_file in prep_dir.glob("*.json"):
            if extra_file.name not in known_files:
                errors.append(f"Orphan JSON file in prep dir: {extra_file.name}")

    # 4. Validate index.json structure & parity with bundles
    if isinstance(index_data, dict):
        idx_subjects = index_data.get("subjects")
        idx_vault = index_data.get("vault")

        if not isinstance(idx_subjects, list):
            errors.append("index.json: 'subjects' must be a list")
        else:
            idx_slugs = [s.get("slug") for s in idx_subjects]
            if not args.partial:
                if len(idx_subjects) != 12 or set(idx_slugs) != core_slug_set:
                    errors.append(f"index.json: expected exact 12 core subjects, got {len(idx_subjects)}")
                if index_data.get("totalSubjects") != 12:
                    errors.append(f"index.json: totalSubjects={index_data.get('totalSubjects')} != 12")
                if index_data.get("totalTopics") != 151:
                    errors.append(f"index.json: totalTopics={index_data.get('totalTopics')} != 151")
                if index_data.get("totalMarks50Plus") != 200:
                    errors.append(f"index.json: totalMarks50Plus={index_data.get('totalMarks50Plus')} != 200")
                sum_50 = sum(int(s.get("marks50Plus") or 0) for s in idx_subjects)
                sum_cl = sum(int(s.get("marksClassic") or 0) for s in idx_subjects)
                if sum_50 != 200:
                    errors.append(f"index.json: sum(marks50Plus)={sum_50} != 200")
                if sum_cl != 200:
                    errors.append(f"index.json: sum(marksClassic)={sum_cl} != 200")

            for s_item in idx_subjects:
                slug = s_item.get("slug")
                if slug not in core_slug_set:
                    errors.append(f"index.json: unknown subject slug '{slug}'")
                    continue
                if s_item.get("marks50Plus") != EXPECTED_MARKS_50_PLUS[slug]:
                    errors.append(
                        f"index.json ({slug}): marks50Plus={s_item.get('marks50Plus')} != {EXPECTED_MARKS_50_PLUS[slug]}"
                    )
                bundle = validated_bundles.get(slug)
                if bundle and isinstance(bundle.get("topics"), dict):
                    for t_item in s_item.get("topics") or []:
                        tid = t_item.get("topicId")
                        lesson = bundle["topics"].get(tid)
                        if not lesson:
                            errors.append(f"index.json ({slug}): topicId '{tid}' missing from {slug}.json")
                            continue
                        checks = [
                            ("flashcardCount", len(lesson.get("flashcards") or [])),
                            ("shortcutCount", len(lesson.get("shortcuts") or [])),
                            ("mnemonicCount", len(lesson.get("mnemonics") or [])),
                            ("trapCount", len(lesson.get("traps") or [])),
                            ("conceptMcqCount", len(lesson.get("conceptMcqs") or [])),
                            ("nctbCount", len(lesson.get("nctbExcerpts") or [])),
                        ]
                        for k, actual in checks:
                            if t_item.get(k) != actual:
                                errors.append(f"index.json ({slug}/{tid}): {k}={t_item.get(k)} != bundle {actual}")

        if not isinstance(idx_vault, list):
            errors.append("index.json: 'vault' must be a list")
        else:
            if len(idx_vault) != expected_vault_total:
                errors.append(
                    f"index.json: vault length {len(idx_vault)} != total shortcuts+mnemonics+traps ({expected_vault_total})"
                )
            seen_vids: set[str] = set()
            for vi, ve in enumerate(idx_vault):
                vid = str(ve.get("id") or "").strip()
                if not vid or vid in seen_vids:
                    errors.append(f"index.json.vault[{vi}]: missing or duplicate id '{vid}'")
                seen_vids.add(vid)
                if ve.get("kind") not in VALID_VAULT_KINDS:
                    errors.append(f"index.json.vault[{vi}]: invalid kind '{ve.get('kind')}'")
                vsubj = ve.get("subjectSlug")
                vtid = ve.get("topicId")
                if vsubj not in valid_topics_by_subject or vtid not in valid_topics_by_subject[vsubj]:
                    errors.append(f"index.json.vault[{vi}]: invalid subjectSlug/topicId ({vsubj}/{vtid})")
            walk_strings_for_katex(idx_vault, "index.json.vault", errors)

    # Print summary
    print("=== Validation Summary ===")
    print(f"  Subjects validated : {len(validated_bundles)}/12")
    print(f"  Topics validated   : {total_validated_topics}/151")
    print(f"  Flashcards         : {total_flashcards}")
    print(f"  Concept MCQs       : {total_concept_mcqs}")
    print(f"  NCTB Excerpts      : {total_nctb}")
    print(f"  Vault Entries      : {len(index_data.get('vault', [])) if isinstance(index_data, dict) else 0}")
    print(f"  Constitution Arts  : {const_stats['count']}/166 ({const_stats['high_yield']} high-yield, {const_stats['parts']} Parts)")
    print(f"  52nd Predicted MCQs: {pred_stats['count']}/200 ({pred_stats['unique_topics']} atomic topics)")

    print_size_report(checked_files)

    if errors:
        print(f"\n[FAIL] {len(errors)} validation error(s):", file=sys.stderr)
        for err in errors[:150]:
            print(f"  - {err}", file=sys.stderr)
        if len(errors) > 150:
            print(f"  ... and {len(errors) - 150} more.", file=sys.stderr)
        sys.exit(1)

    print("\n[PASS] All BCS Preparation Hub bundles passed strict validation!")
    sys.exit(0)


if __name__ == "__main__":
    main()
