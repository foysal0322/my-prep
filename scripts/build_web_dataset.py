#!/usr/bin/env python3
"""
Build the static production dataset for `bcs-question-bank-web/public/`:
  1. Merges `predictions/enriched_questions.jsonl` + `data/exams_index.json` +
     `predictions/52nd_bcs_topic_forecast.json` + `scripts/enrichment_cache.sqlite`.
  2. Copies all 603 local diagram images from `data/images/` -> `public/images/`.
  3. Emits:
       - `public/data/meta.json` (49 exams, 14 subjects, 69 micro-topics, repeat clusters, stats)
       - `public/data/questions.json` (compact, fast-loading 6,149 question dataset)
"""

from __future__ import annotations

import argparse
import json
import shutil
import sqlite3
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

from subtopic_taxonomy import IndividualSubTopicClassifier, SUBTOPIC_SPECS

WEB_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = WEB_DIR.parent
ENRICHED_JSONL = ROOT_DIR / "predictions" / "enriched_questions.jsonl"
EXAMS_INDEX = ROOT_DIR / "data" / "exams_index.json"
FORECAST_52 = ROOT_DIR / "predictions" / "52nd_bcs_topic_forecast.json"
SRC_IMAGES = ROOT_DIR / "data" / "images"
CACHE_DB = Path(__file__).resolve().parent / "enrichment_cache.sqlite"
TOPIC_CACHE_DB = Path(__file__).resolve().parent / "topic_classification_cache.sqlite"

PUBLIC_DATA_DIR = WEB_DIR / "public" / "data"
PUBLIC_IMAGES_DIR = WEB_DIR / "public" / "images"

SUBJECT_META_ORDER = [
    ("BANGLA-LANGUAGE", "বাংলা ভাষা", "Bangla Language", 15, True),
    ("BANGLA-LITERATURE", "বাংলা সাহিত্য", "Bangla Literature", 20, True),
    ("ENGLISH-LANGUAGE", "English Language", "English Language", 20, True),
    ("ENGLISH-LITERATURE", "English Literature", "English Literature", 15, True),
    ("BANGLADESH-AFFAIRS", "বাংলাদেশ বিষয়াবলি", "Bangladesh Affairs", 30, True),
    ("INTERNATIONAL-AFFAIRS", "আন্তর্জাতিক বিষয়াবলি", "International Affairs", 20, True),
    ("GEOGRAPHY-ENVIRONMENT-AND-DIGESTER-MANAGEMENT", "ভূগোল, পরিবেশ ও দুর্যোগ ব্যবস্থাপনা", "Geography, Environment & Disaster", 10, True),
    ("GENERAL-SCIENCE", "সাধারণ বিজ্ঞান", "General Science", 15, True),
    ("COMPUTER-AND-INFORMATION-TECHNOLOGY", "কম্পিউটার ও তথ্য প্রযুক্তি", "Computer & ICT", 15, True),
    ("MATHEMATICAL-REASONING", "গাণিতিক যুক্তি", "Mathematical Reasoning", 15, True),
    ("MENTAL-ABILITY", "মানসিক দক্ষতা", "Mental Ability", 15, True),
    ("ETHICS-VALUES-GOOD-GOVERNANCE", "নৈতিকতা, মূল্যবোধ ও সুশাসন", "Ethics, Values & Governance", 10, True),
    ("MEDICAL-SCIENCE", "মেডিকেল সায়েন্স (বিশেষ বিসিএস)", "Medical Science (Special)", 100, False),
    ("DENTAL-SCIENCE", "ডেন্টাল সায়েন্স (বিশেষ বিসিএস)", "Dental Science (Special)", 100, False),
]


def q_uid(q: dict[str, Any]) -> str:
    return f"{q['exam_slug']}__q{int(q['question_number']):03d}"


def load_enrichment_map(db_path: Path) -> dict[str, tuple[str, dict[str, Any]]]:
    if not db_path.exists():
        return {}
    out: dict[str, tuple[str, dict[str, Any]]] = {}
    with sqlite3.connect(str(db_path), timeout=30.0) as conn:
        rows = conn.execute("SELECT uid, kind, payload_json FROM enrichments").fetchall()
        for uid, kind, pjson in rows:
            try:
                out[uid] = (kind, json.loads(pjson))
            except Exception:
                continue
    return out


def load_gemini_topic_map(db_path: Path) -> dict[str, tuple[str, str]]:
    if not db_path.exists():
        return {}
    out: dict[str, tuple[str, str]] = {}
    with sqlite3.connect(str(db_path), timeout=30.0) as conn:
        rows = conn.execute("SELECT uid, subject_slug, topic_id FROM topic_labels").fetchall()
        for uid, subj, tid in rows:
            out[uid] = (subj, tid)
    return out


def copy_images() -> int:
    if not SRC_IMAGES.exists():
        return 0
    copied = 0
    for src_file in SRC_IMAGES.rglob("*"):
        if not src_file.is_file():
            continue
        rel = src_file.relative_to(SRC_IMAGES)
        dst = PUBLIC_IMAGES_DIR / rel
        if not dst.exists() or dst.stat().st_size != src_file.stat().st_size:
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src_file, dst)
        copied += 1
    return copied


def main() -> None:
    parser = argparse.ArgumentParser(description="Build static web dataset for bcs-question-bank-web")
    parser.add_argument("--verify", action="store_true", help="Strict assertions on coverage & image integrity")
    parser.add_argument("--skip-images", action="store_true", help="Skip copying images if already copied")
    args = parser.parse_args()

    PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Copy local images
    img_count = 0 if args.skip_images else copy_images()
    if not args.skip_images:
        print(f"[Images] Verified/copied {img_count} local image assets -> {PUBLIC_IMAGES_DIR}")

    # 2. Load sources
    raw_qs = [
        json.loads(line)
        for line in ENRICHED_JSONL.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    exams_idx = json.loads(EXAMS_INDEX.read_text(encoding="utf-8"))
    fc52 = json.loads(FORECAST_52.read_text(encoding="utf-8")) if FORECAST_52.exists() else {"topics": []}
    fc52_map = {t["topic_id"]: t for t in fc52.get("topics", [])}
    enrich_map = load_enrichment_map(CACHE_DB)

    # Load Gemini precision (subject_slug, individual_topic_id) labels first, fallback to regex+dense
    gemini_topics = load_gemini_topic_map(TOPIC_CACHE_DB)
    spec_by_id = {s.sub_id: s for s in SUBTOPIC_SPECS}
    sub_clf = IndividualSubTopicClassifier()
    missing_for_fallback = [q for q in raw_qs if q_uid(q) not in gemini_topics]
    fallback_subtopic_map = sub_clf.classify_all(missing_for_fallback, enrich_map) if missing_for_fallback else {}
    print(
        f"[Individual Topics] Gemini precision labels={len(gemini_topics):,}/{len(raw_qs):,} "
        f"| fallback={len(fallback_subtopic_map):,}"
    )

    # Sort exams cleanly (newest BCS first: 51st -> 10th)
    exam_meta_map: dict[str, dict[str, Any]] = {}
    for ex in exams_idx.get("exams", []):
        exam_meta_map[ex["slug"]] = ex

    # Pre-group cluster members so every repeated question links directly to sibling BCS editions!
    cluster_members: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for q in raw_qs:
        cid = q.get("cluster_id")
        if cid and int(q.get("cluster_size") or 1) >= 2:
            cluster_members[cid].append(
                {
                    "uid": q_uid(q),
                    "examSlug": q["exam_slug"],
                    "examName": q["exam_name"],
                    "bcsNumber": int(q["bcs_number"]),
                    "qNum": int(q["question_number"]),
                }
            )
    for cid in cluster_members:
        cluster_members[cid].sort(key=lambda x: (-x["bcsNumber"], x["qNum"]))

    # 3. Build compact question array
    web_questions: list[dict[str, Any]] = []
    subj_counts: Counter[str] = Counter()
    topic_counts: Counter[str] = Counter()
    topic_meta_collector: dict[str, dict[str, Any]] = {}
    missing_images: list[str] = []
    stats_missing_exp = 0
    stats_math_shortcut = 0
    stats_ai_enriched = 0

    # Sort questions: newest BCS first, then question_number ascending
    raw_qs.sort(key=lambda q: (-int(q["bcs_number"]), q["exam_slug"], int(q["question_number"])))

    for q in raw_qs:
        uid = q_uid(q)
        macro_tid = q.get("topic_id") or ""
        g_pair = gemini_topics.get(uid)
        if g_pair and g_pair[1] in spec_by_id:
            sub_spec = spec_by_id[g_pair[1]]
            subj = sub_spec.subject_slug
            tid = sub_spec.sub_id
            chapter = sub_spec.name
        else:
            subj = q.get("subject_slug") or "BANGLADESH-AFFAIRS"
            sub_spec = fallback_subtopic_map.get(uid)
            tid = sub_spec.sub_id if sub_spec else macro_tid
            chapter = sub_spec.name if sub_spec else (q.get("chapter") or "")
        micro = q.get("chapter") or ""
        subj_counts[subj] += 1
        if tid:
            topic_counts[tid] += 1
            if tid not in topic_meta_collector:
                fc_info = fc52_map.get(macro_tid, {})
                tier_str = fc_info.get("priority_tier") or ""
                tier_num = 1 if "Tier 1" in tier_str else (2 if "Tier 2" in tier_str else 3)
                topic_meta_collector[tid] = {
                    "topicId": tid,
                    "subjectSlug": subj,
                    "chapter": chapter,
                    "microTopic": micro,
                    "predicted52Marks": round(float(fc_info.get("predicted_questions") or 0.0), 2),
                    "appearanceProb52": round(float(fc_info.get("appearance_probability") or 0.0), 3),
                    "tier52": tier_num,
                    "isDynamic": bool(fc_info.get("is_dynamic", False)),
                    "repeatRate": round(float(fc_info.get("repeat_rate") or 0.0), 3),
                }

        orig_exp = (q.get("explanation") or "").strip()
        enr = enrich_map.get(uid)
        explanation = orig_exp
        shortcut_technique = ""
        shortcut_formula = ""
        time_save_tip = ""
        ai_enriched = False

        if enr is not None:
            kind, payload = enr
            ai_enriched = True
            stats_ai_enriched += 1
            if kind == "math_shortcut":
                detailed_sol = (payload.get("detailed_solution") or "").strip()
                if detailed_sol:
                    explanation = detailed_sol
                shortcut_technique = (payload.get("shortcut_technique") or "").strip()
                shortcut_formula = (payload.get("shortcut_formula") or "").strip()
                time_save_tip = (payload.get("time_save_tip") or "").strip()
            elif kind == "explanation_fill":
                filled = (payload.get("detailed_explanation") or "").strip()
                if filled:
                    explanation = filled

        if not explanation:
            stats_missing_exp += 1
        if shortcut_technique:
            stats_math_shortcut += 1

        q_imgs = [im["local_path"] for im in (q.get("question_images") or []) if im.get("local_path")]
        e_imgs = [im["local_path"] for im in (q.get("explanation_images") or []) if im.get("local_path")]
        for lp in q_imgs + e_imgs:
            if not (PUBLIC_IMAGES_DIR.parent / lp).exists():
                missing_images.append(lp)

        opts = [
            {"label": str(o["label"]).upper(), "text": str(o.get("text") or "").strip()}
            for o in (q.get("options") or [])
        ]
        correct_opt = str(q.get("correct_option") or "").strip().upper()
        correct_opts = [str(c).strip().upper() for c in (q.get("correct_options") or ([correct_opt] if correct_opt else []))]

        cid = q.get("cluster_id")
        csize = int(q.get("cluster_size") or 1)
        siblings = [
            m for m in cluster_members.get(cid, []) if m["uid"] != uid
        ] if (cid and csize >= 2) else []

        fc_info = fc52_map.get(macro_tid, {})
        tier_str = fc_info.get("priority_tier") or ""
        tier52 = 1 if "Tier 1" in tier_str else (2 if "Tier 2" in tier_str else 3)

        q_text = (q.get("question") or "").strip()
        ans_text = (q.get("correct_answer_text") or "").strip()
        opts_joined = " ".join(o["text"] for o in opts)

        web_questions.append(
            {
                "uid": uid,
                "examSlug": q["exam_slug"],
                "examName": q["exam_name"],
                "bcsNumber": int(q["bcs_number"]),
                "examYear": q.get("exam_year"),
                "examDate": q.get("exam_date_normalized") or q.get("exam_date") or "",
                "regime": q.get("regime") or "general_35plus",
                "isSpecial": bool(q.get("is_special", False)),
                "isCancelled": bool(q.get("is_cancelled", False)),
                "qNum": int(q["question_number"]),
                "subjectSlug": subj,
                "topicId": tid,
                "chapter": chapter,
                "tier52": tier52,
                "predicted52Marks": round(float(fc_info.get("predicted_questions") or 0.0), 2),
                "question": q_text,
                "options": opts,
                "correctOption": correct_opt,
                "correctOptions": correct_opts,
                "correctAnswerText": ans_text,
                "explanation": explanation,
                "originalExplanation": orig_exp if (orig_exp and orig_exp != explanation) else "",
                "shortcutTechnique": shortcut_technique,
                "shortcutFormula": shortcut_formula,
                "timeSaveTip": time_save_tip,
                "aiEnriched": ai_enriched,
                "qImages": q_imgs,
                "eImages": e_imgs,
                "hasMath": bool("\\(" in q_text or "\\[" in q_text or "\\(" in explanation or "\\(" in shortcut_formula or subj == "MATHEMATICAL-REASONING"),
                "clusterId": cid if csize >= 2 else None,
                "clusterSize": csize,
                "repeatEditions": sorted({m["bcsNumber"] for m in cluster_members.get(cid, [])}) if csize >= 2 else [],
                "siblings": siblings[:8],
                "isCurrentAffairs": bool(q.get("is_current_affairs", False)),
                "search": f"{q_text} {opts_joined} {ans_text} {chapter} {q['exam_name']}".lower(),
            }
        )

    # 4. Build metadata catalog
    exams_out = []
    exam_q_counts = Counter(q["examSlug"] for q in web_questions)
    exam_regime_map = {q["examSlug"]: (q["regime"], q["isSpecial"], q["isCancelled"], q["examYear"]) for q in web_questions}
    for ex in sorted(exams_idx.get("exams", []), key=lambda x: (-int(x["bcs_number"]), x["slug"])):
        slug = ex["slug"]
        reg, is_sp, is_can, yr = exam_regime_map.get(slug, ("general_35plus", False, False, None))
        exams_out.append(
            {
                "slug": slug,
                "bcsNumber": int(ex["bcs_number"]),
                "name": ex["exam_name"],
                "group": ex.get("group", "General"),
                "regime": reg,
                "isSpecial": is_sp,
                "isCancelled": is_can,
                "examYear": yr,
                "examDate": ex.get("exam_date", ""),
                "totalMarks": ex.get("total_marks", exam_q_counts[slug]),
                "negativeMark": ex.get("negative_mark", 0.5),
                "questionCount": exam_q_counts[slug],
            }
        )

    # Preserve all 165 syllabus specs in logical order (keeping 0-count topics like ELIT_OLD_MID for prep hub parity)
    for spec in SUBTOPIC_SPECS:
        if spec.sub_id not in topic_meta_collector:
            topic_meta_collector[spec.sub_id] = {
                "topicId": spec.sub_id,
                "subjectSlug": spec.subject_slug,
                "chapter": spec.name,
                "microTopic": spec.name,
                "predicted52Marks": 0.0,
                "appearanceProb52": 0.0,
                "tier52": 3,
                "isDynamic": False,
                "repeatRate": 0.0,
            }
    spec_order = {s.sub_id: idx for idx, s in enumerate(SUBTOPIC_SPECS)}
    subjects_out = []
    for slug, name_bn, name_en, off_marks, is_core in SUBJECT_META_ORDER:
        s_topics = [
            {**t, "questionCount": topic_counts[t["topicId"]]}
            for t in topic_meta_collector.values()
            if t["subjectSlug"] == slug
        ]
        s_topics.sort(key=lambda x: spec_order.get(x["topicId"], 9999))
        subjects_out.append(
            {
                "slug": slug,
                "nameBn": name_bn,
                "nameEn": name_en,
                "officialMarks": off_marks,
                "isCore": is_core,
                "questionCount": subj_counts[slug],
                "topics": s_topics,
            }
        )

    meta_payload = {
        "generatedAt": "2026-12-21",
        "stats": {
            "totalQuestions": len(web_questions),
            "totalExams": len(exams_out),
            "totalSubjects": len(subjects_out),
            "totalTopics": len(topic_meta_collector),
            "mathShortcutCount": stats_math_shortcut,
            "aiEnrichedCount": stats_ai_enriched,
            "missingExplanationCount": stats_missing_exp,
            "repeatedQuestionsCount": sum(1 for q in web_questions if q["clusterSize"] >= 2),
            "withImagesCount": sum(1 for q in web_questions if q["qImages"] or q["eImages"]),
            "tier1QuestionsCount": sum(1 for q in web_questions if q["tier52"] == 1),
        },
        "exams": exams_out,
        "subjects": subjects_out,
    }

    meta_path = PUBLIC_DATA_DIR / "meta.json"
    qs_path = PUBLIC_DATA_DIR / "questions.json"
    meta_path.write_text(json.dumps(meta_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    qs_path.write_text(json.dumps(web_questions, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    q_mb = qs_path.stat().st_size / (1024 * 1024)
    print(
        f"[Dataset Built] {len(web_questions):,} Qs ({q_mb:.2f} MB) | "
        f"math_shortcuts={stats_math_shortcut}/805 | ai_enriched={stats_ai_enriched:,} | "
        f"missing_exp={stats_missing_exp} | missing_imgs={len(missing_images)}"
    )

    if args.verify:
        assert len(web_questions) == 6149, f"Expected 6149 Qs, got {len(web_questions)}"
        assert len(missing_images) == 0, f"Missing {len(missing_images)} images: {missing_images[:5]}"
        assert stats_missing_exp == 0, f"Still {stats_missing_exp} missing explanations!"
        assert stats_math_shortcut >= 795, f"Expected ~805 math/MA shortcuts, got {stats_math_shortcut}"
        print("[VERIFY PASSED] 100% dataset, image, explanation & math shortcut integrity confirmed!")


if __name__ == "__main__":
    main()
