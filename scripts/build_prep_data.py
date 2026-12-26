#!/usr/bin/env python3
"""
Deterministic Data Pipeline for BCS Preparation Hub (`প্রস্তুতি`).

Compiles static lazy-loaded JSON bundles into `public/data/prep/`:
  1. `public/data/prep/constitution.json`   — All 143 official Bangladesh Constitution Articles
                                             enriched with canonical Parts, crisp Bangla summaries,
                                             high-yield BCS flags & exam notes.
  2. `public/data/prep/predicted_52nd.json` — All 200 explained 52nd BCS Predicted MCQs mapped
                                             strictly to the 151 atomic `topicId`s from `meta.json`.
  3. `public/data/prep/<subject_slug>.json` — 12 lazy per-subject `PrepSubjectBundle` chunks
                                             grounded with clean NCTB textbook excerpts (120-420 chars).
  4. `public/data/prep/index.json`          — Lightweight `PrepIndex` manifest with 50th+ Revised
                                             200-mark weights, Classic weights, topic stats, and
                                             global `vault[]` indexing every shortcut, mnemonic & trap.

CLI modes:
  - Default (strict): requires all 12 core subject files in `scripts/prep_content/` & all 151 topics.
  - `--static-only`:  compiles ONLY `constitution.json` and `predicted_52nd.json`.
  - `--partial`:      compiles whatever subject files exist alongside static bundles + `index.json`.
  - `--no-nctb`:      skips NCTB excerpt attachment (faster debug runs).
"""

from __future__ import annotations

import argparse
import gzip
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
WEB_DIR = SCRIPT_DIR.parent
ROOT_DIR = WEB_DIR.parent

if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from subtopic_taxonomy import IndividualSubTopicClassifier, SUBTOPIC_SPECS  # noqa: E402

META_PATH = WEB_DIR / "public" / "data" / "meta.json"
QUESTIONS_PATH = WEB_DIR / "public" / "data" / "questions.json"
DEFAULT_CONTENT_DIR = SCRIPT_DIR / "prep_content"
DEFAULT_OUT_DIR = WEB_DIR / "public" / "data" / "prep"

NCTB_CHUNKS_PATH = ROOT_DIR / "external_data" / "nctb_bcs_chunks.jsonl"
CONSTITUTION_OFFICIAL_PATH = ROOT_DIR / "external_data" / "bd_constitution_official.json"
CONSTITUTION_KB_PATH = ROOT_DIR / "external_data" / "nctb_constitution_kb.json"
PREDICTED_52_PATH = ROOT_DIR / "predictions" / "52nd_bcs_predicted_200q_exam.json"

# 50th+ Revised BPSC 200-Mark Preliminary Syllabus Weights
MARKS_50_PLUS: dict[str, int] = {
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

SYLLABUS_NOTE_BN = (
    "৫০তম+ বিসিএস সংশোধিত ২০০ নম্বরের সিলেবাস অনুযায়ী সাজানো "
    "(৩৫তম–৪৭তম ক্লাসিক নম্বর পাশাপাশি প্রদর্শিত)"
)

# Default curated book/channel fallbacks if omitted from an author JSON
DEFAULT_SUBJECT_REFS: dict[str, dict[str, list[str]]] = {
    "BANGLA-LANGUAGE": {
        "recommendedBooks": ["বাংলা ভাষার ব্যাকরণ (৯ম-১০ম, মুনীর চৌধুরী)", "বাংলা ভাষা ও সাহিত্য জিজ্ঞাসা — ড. সৌমিত্র শেখর", "MP3 / অগ্রদূত বাংলা"],
        "nctbBooks": ["বাংলা ব্যাকরণ ও নির্মিতি (৮ম শ্রেণি)", "বাংলা ভাষার ব্যাকরণ ও নির্মিতি (৯ম-১০ম শ্রেণি)"],
        "topChannels": ["Biddabari", "P2A", "10 Minute School", "Uttoron"],
    },
    "BANGLA-LITERATURE": {
        "recommendedBooks": ["লাল নীল দীপাবলি — হুমায়ুন আজাদ", "বাংলা ভাষা ও সাহিত্য জিজ্ঞাসা — ড. সৌমিত্র শেখর", "সাহিত্যপাঠ (একাদশ-দ্বাদশ)"],
        "nctbBooks": ["সাহিত্য-কণিকা (৮ম)", "বাংলা সাহিত্য ও সহপাঠ (৯ম-১০ম)", "সাহিত্যপাঠ (একাদশ-দ্বাদশ)"],
        "topChannels": ["Biddabari", "P2A", "Live MCQ", "10 Minute School"],
    },
    "ENGLISH-LANGUAGE": {
        "recommendedBooks": ["Master English — Jahangir Alam", "Cliffs TOEFL", "English Moja / Competitive Exam"],
        "nctbBooks": ["English Grammar and Composition (Class 8 & 9-10)", "English For Today (Class 8 & 9-10)"],
        "topChannels": ["English Moja", "P2A", "10 Minute School", "Biddabari"],
    },
    "ENGLISH-LITERATURE": {
        "recommendedBooks": ["A Handbook on English Literature — Sharif Hossain Ahmad Chowdhury", "Miracle / Oracle English Literature"],
        "nctbBooks": ["English For Today (HSC Selections)"],
        "topChannels": ["English Moja", "P2A", "Biddabari", "Live MCQ"],
    },
    "BANGLADESH-AFFAIRS": {
        "recommendedBooks": ["গণপ্রজাতন্ত্রী বাংলাদেশের সংবিধান (আরিফ খান / সরকারি সংস্করণ)", "MP3 / Oracle বাংলাদেশ বিষয়াবলি", "অর্থনৈতিক সমীক্ষা ও জাতীয় বাজেট"],
        "nctbBooks": ["বাংলাদেশ ও বিশ্বপরিচয় (৮ম ও ৯ম-১০ম)", "বাংলাদেশের ইতিহাস ও বিশ্বসভ্যতা (৯ম-১০ম)", "অর্থনীতি ও কৃষিশিক্ষা (৯ম-১০ম)"],
        "topChannels": ["P2A", "Biddabari", "Live MCQ", "Uttoron"],
    },
    "INTERNATIONAL-AFFAIRS": {
        "recommendedBooks": ["MP3 / Oracle আন্তর্জাতিক বিষয়াবলি", "নতুন বিশ্ব / আজকের বিশ্ব", "দৈনিক পত্রিকা ও সাম্প্রতিক ক্যাপসুল"],
        "nctbBooks": ["বাংলাদেশ ও বিশ্বপরিচয় (জাতিসংঘ অধ্যায়)", "বাংলাদেশের ইতিহাস ও বিশ্বসভ্যতা (বিশ্বসভ্যতা অধ্যায়)"],
        "topChannels": ["P2A", "Biddabari", "Live MCQ", "10 Minute School"],
    },
    "GEOGRAPHY-ENVIRONMENT-AND-DIGESTER-MANAGEMENT": {
        "recommendedBooks": ["ভূগোল ও পরিবেশ (৯ম-১০ম শ্রেণি, NCTB)", "MP3 / Oracle ভূগোল ও দুর্যোগ ব্যবস্থাপনা"],
        "nctbBooks": ["ভূগোল ও পরিবেশ (৯ম-১০ম শ্রেণি)"],
        "topChannels": ["Biddabari", "P2A", "10 Minute School"],
    },
    "GENERAL-SCIENCE": {
        "recommendedBooks": ["সাধারণ বিজ্ঞান (৮ম ও ৯ম-১০ম, NCTB)", "Oracle / MP3 সাধারণ বিজ্ঞান"],
        "nctbBooks": ["বিজ্ঞান (৮ম ও ৯ম-১০ম)", "পদার্থবিজ্ঞান, রসায়ন ও জীববিজ্ঞান (৯ম-১০ম)"],
        "topChannels": ["10 Minute School", "Biddabari", "Uttoron", "P2A"],
    },
    "COMPUTER-AND-INFORMATION-TECHNOLOGY": {
        "recommendedBooks": ["তথ্য ও যোগাযোগ প্রযুক্তি (একাদশ-দ্বাদশ — মাহবুবুর রহমান / মুজিবুর রহমান)", "Easy Computer & IT"],
        "nctbBooks": ["তথ্য ও যোগাযোগ প্রযুক্তি (৮ম ও ৯ম-১০ম শ্রেণি)", "তথ্য ও যোগাযোগ প্রযুক্তি (একাদশ-দ্বাদশ)"],
        "topChannels": ["10 Minute School", "Anisul Islam / ICT Care", "Biddabari", "P2A"],
    },
    "MATHEMATICAL-REASONING": {
        "recommendedBooks": ["Khairul's Basic Math", "অষ্টম ও নবম-দশম শ্রেণির গণিত (NCTB)", "Oracle / MP3 গাণিতিক যুক্তি"],
        "nctbBooks": ["গণিত (৮ম শ্রেণি)", "গণিত (৯ম-১০ম শ্রেণি)"],
        "topChannels": ["Khairul's Basic Math", "Mottasin Pahlovi BUETian", "Uttoron", "10 Minute School"],
    },
    "MENTAL-ABILITY": {
        "recommendedBooks": ["Khairul's Mental Ability", "MP3 / Oracle মানসিক দক্ষতা"],
        "nctbBooks": ["বিগত ১০ম–৫১তম বিসিএস প্রশ্নব্যাংক ও শর্টকাট"],
        "topChannels": ["Khairul's Basic Math", "P2A", "Biddabari", "Uttoron"],
    },
    "ETHICS-VALUES-GOOD-GOVERNANCE": {
        "recommendedBooks": ["পৌরনীতি ও সুশাসন ১ম পত্র (একাদশ-দ্বাদশ — প্রফেসর মোজাম্মেল হক)", "Oracle / MP3 নৈতিকতা, মূল্যবোধ ও সুশাসন"],
        "nctbBooks": ["পৌরনীতি ও নাগরিকতা (৯ম-১০ম শ্রেণি)", "পৌরনীতি ও সুশাসন ১ম পত্র (একাদশ-দ্বাদশ)"],
        "topChannels": ["P2A", "Biddabari", "Live MCQ", "Uttoron"],
    },
}

# =============================================================================
# 1. CONSTITUTION COMPILER DATA (ALL 143 OFFICIAL ARTICLES)
# =============================================================================

CANONICAL_PARTS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"^Part\s+IXA\b", re.IGNORECASE), "Part IXA: Emergency Provisions"),
    (re.compile(r"^Part\s+XI\b", re.IGNORECASE), "Part XI: Miscellaneous"),
    (re.compile(r"^Part\s+X\b", re.IGNORECASE), "Part X: Amendment of the Constitution"),
    (re.compile(r"^Part\s+IX\b", re.IGNORECASE), "Part IX: The Services of Bangladesh"),
    (re.compile(r"^Part\s+VIII\b", re.IGNORECASE), "Part VIII: The Comptroller and Auditor-General"),
    (re.compile(r"^Part\s+VII\b", re.IGNORECASE), "Part VII: Elections"),
    (re.compile(r"^Part\s+VI\b", re.IGNORECASE), "Part VI: The Judiciary"),
    (re.compile(r"^Part\s+V\b", re.IGNORECASE), "Part V: The Legislature"),
    (re.compile(r"^Part\s+IV\b", re.IGNORECASE), "Part IV: The Executive"),
    (re.compile(r"^Part\s+III\b", re.IGNORECASE), "Part III: Fundamental Rights"),
    (re.compile(r"^Part\s+II\b", re.IGNORECASE), "Part II: Fundamental Principles of State Policy"),
    (re.compile(r"^Part\s+I\b", re.IGNORECASE), "Part I: The Republic"),
]

# Supplemental active official articles omitted from the bdlaws scraper snapshot
# (ensures complete 1-153 + active lettered articles including 2A, 4A, 7A, 18A, 23A, 44, 70, 116A, 142, 145A, 150)
SUPPLEMENTAL_CONSTITUTION_ARTICLES: list[dict[str, str]] = [
    {
        "article_no": "2A",
        "part": "Part I: The Republic",
        "title": "The state religion",
        "text": "2A. The state religion of the Republic is Islam, but the State shall ensure equal status and equal right in the practice of the Hindu, Buddhist, Christian and other religions.",
    },
    {
        "article_no": "4A",
        "part": "Part I: The Republic",
        "title": "Portrait of the Father of the Nation",
        "text": "4A. The Portrait of the Father of the Nation, Bangabandhu Sheikh Mujibur Rahman shall be preserved and displayed at the offices of the President, the Prime Minister, the Speaker and the Chief Justice and in head and branch offices of all government and semi-government offices, autonomous bodies, statutory public authorities, government and non-government educational institutions, embassies and missions of Bangladesh abroad.",
    },
    {
        "article_no": "6",
        "part": "Part I: The Republic",
        "title": "Citizenship",
        "text": "6. (1) The citizenship of Bangladesh shall be determined and regulated by law. (2) The people of Bangladesh shall be known as Bangalees as a nation and the citizens of Bangladesh shall be known as Bangladeshis.",
    },
    {
        "article_no": "7A",
        "part": "Part I: The Republic",
        "title": "Offence of abrogation, suspension, etc. of the Constitution",
        "text": "7A. (1) If any person, by show of force or use of force or by any other un-constitutional means- (a) abrogates, repeals or suspends or attempts or conspires to abrogate, repeal or suspend this Constitution or any of its article; or (b) subverts or attempts or conspires to subvert the confidence, belief or reliance of the citizens to this Constitution or any of its article, his such act shall be sedition and such person shall be guilty of sedition. (2) If any person abets or instigates any act mentioned in clause (1) or approves, condones, supports or ratifies such act, his such act shall also be the same offence. (3) Any person alleged to have committed the offence mentioned in this article shall be sentenced with the highest punishment prescribed for other offences by the existing laws.",
    },
    {
        "article_no": "9",
        "part": "Part II: Fundamental Principles of State Policy",
        "title": "Nationalism",
        "text": "9. The unity and solidarity of the Bangalee nation, which, deriving its identity from its language and culture, attained sovereign and independent Bangladesh through a united and determined struggle in the war of independence, shall be the basis of Bangalee nationalism.",
    },
    {
        "article_no": "10",
        "part": "Part II: Fundamental Principles of State Policy",
        "title": "Socialism and freedom from exploitation",
        "text": "10. A socialist economic system shall be established with a view to ensuring the attainment of a just and egalitarian society, free from the exploitation of man by man.",
    },
    {
        "article_no": "12",
        "part": "Part II: Fundamental Principles of State Policy",
        "title": "Secularism and freedom of religion",
        "text": "12. The principle of secularism shall be realised by the elimination of- (a) communalism in all its forms; (b) the granting by the State of political status in favour of any religion; (c) the abuse of religion for political purposes; (d) any discrimination against, or persecution of, persons practicing a particular religion.",
    },
    {
        "article_no": "18A",
        "part": "Part II: Fundamental Principles of State Policy",
        "title": "Protection and improvement of environment and biodiversity",
        "text": "18A. The State shall endeavour to protect and improve the environment and to preserve and safeguard the natural resources, bio-diversity, wetlands, forests and wild life for the present and future citizens.",
    },
    {
        "article_no": "23A",
        "part": "Part II: Fundamental Principles of State Policy",
        "title": "The culture of tribes, minor races, ethnic sects and communities",
        "text": "23A. The State shall take steps to protect and develop the unique local culture and tradition of the tribes, minor races, ethnic sects and communities.",
    },
    {
        "article_no": "30",
        "part": "Part III: Fundamental Rights",
        "title": "Prohibition of foreign titles, etc.",
        "text": "30. No citizen shall, without the prior approval of the President, accept any title, honour, award or decoration from any foreign state.",
    },
    {
        "article_no": "33",
        "part": "Part III: Fundamental Rights",
        "title": "Safeguards as to arrest and detention",
        "text": "33. (1) No person who is arrested shall be detained in custody without being informed, as soon as may be, of the grounds for such arrest, nor shall he be denied the right to consult and be defended by a legal practitioner of his choice. (2) Every person who is arrested and detained in custody shall be produced before the nearest magistrate within a period of twenty four hours of such arrest, excluding the time necessary for the journey from the place of arrest to the Court of the magistrate, and no such person shall be detained in custody beyond the said period without the authority of a magistrate. (3) Nothing in clauses (1) and (2) shall apply to any person who for the time being is an enemy alien or who is arrested or detained under any law providing for preventive detention. (4) No law providing for preventive detention shall authorise the detention of a person for a period exceeding six months unless an Advisory Board has reported sufficient cause for such detention.",
    },
    {
        "article_no": "38",
        "part": "Part III: Fundamental Rights",
        "title": "Freedom of association",
        "text": "38. Every citizen shall have the right to form associations or unions, subject to any reasonable restrictions imposed by law in the interests of morality or public order: Provided that no person shall have the right to form, or be a member of the said association or union, if it is formed for the purposes of destroying the religious, social and communal harmony among the citizens, creating discrimination on the ground of religion, race, caste, sex, place of birth or language, organising terrorist acts or militant activities, or if its formation and objects are inconsistent with this Constitution.",
    },
    {
        "article_no": "44",
        "part": "Part III: Fundamental Rights",
        "title": "Enforcement of fundamental rights",
        "text": "44. (1) The right to move the High Court Division in accordance with clause (1) of article 102, for the enforcement of the rights conferred by this Part is guaranteed. (2) Without prejudice to the powers of the High Court Division under article 102, Parliament may by law empower any other court, within the local limits of its jurisdiction, to exercise all or any of those powers.",
    },
    {
        "article_no": "47A",
        "part": "Part III: Fundamental Rights",
        "title": "Inapplicability of certain articles",
        "text": "47A. (1) The rights guaranteed under article 31, clauses (1) and (3) of article 35 and article 44 shall not apply to any person to whom a law specified in clause (3) of article 47 applies. (2) Notwithstanding anything contained in this Constitution, no person to whom a law specified in clause (3) of article 47 applies shall have the right to move the Supreme Court for any of the remedies under this Constitution.",
    },
    {
        "article_no": "61",
        "part": "Part IV: The Executive",
        "title": "Supreme Command",
        "text": "61. The supreme command of the defence services of Bangladesh shall vest in the President and the exercise thereof shall be regulated by law.",
    },
    {
        "article_no": "70",
        "part": "Part V: The Legislature",
        "title": "Vacation of seat on resignation or voting against political party",
        "text": "70. A person elected as a member of Parliament at an election at which he was nominated as a candidate by a political party shall vacate his seat if he- (a) resigns from that party; or (b) votes in Parliament against that party; but shall not thereby be disqualified for subsequent election as a member of Parliament.",
    },
    {
        "article_no": "115",
        "part": "Part VI: The Judiciary",
        "title": "Appointments to subordinate courts",
        "text": "115. Appointments of persons to offices in the judicial service or as magistrates exercising judicial functions shall be made by the President in accordance with rules made by him in that behalf.",
    },
    {
        "article_no": "116",
        "part": "Part VI: The Judiciary",
        "title": "Control and discipline of subordinate courts",
        "text": "116. The control (including the power of posting, promotion and grant of leave) and discipline of persons employed in the judicial service and magistrates exercising judicial functions shall vest in the President and shall be exercised by him in consultation with the Supreme Court.",
    },
    {
        "article_no": "116A",
        "part": "Part VI: The Judiciary",
        "title": "Judicial officers to be independent in the exercise of their functions",
        "text": "116A. Subject to provisions of the Constitution, all persons employed in the judicial service and all magistrates shall be independent in the exercise of their judicial functions.",
    },
    {
        "article_no": "124",
        "part": "Part VII: Elections",
        "title": "Parliament may make provision as to elections",
        "text": "124. Subject to the provisions of this Constitution, Parliament may by law make provision with respect to all matters relating to or in connection with elections to Parliament, including the delimitation of constituencies, the preparation of electoral rolls, the holding of elections, and all other matters necessary for securing the due Constitution of Parliament.",
    },
    {
        "article_no": "142",
        "part": "Part X: Amendment of the Constitution",
        "title": "Power to amend any provision of the Constitution",
        "text": "142. Notwithstanding anything contained in this Constitution- (a) any provision thereof may be amended by way of addition, alteration, substitution or repeal by Act of Parliament: Provided that- (i) no Bill for such amendment shall be allowed to proceed unless the long title thereof expressly states that it will amend a provision of the Constitution; (ii) no such Bill shall be presented to the President for assent unless it is passed by the votes of not less than two thirds of the total number of members of Parliament; (b) when a Bill passed as aforesaid is presented to the President for his assent he shall, within the period of seven days after the Bill is presented to him assent to the Bill, and if he fails so to do he shall be deemed to have assented to it on the expiration of that period.",
    },
    {
        "article_no": "145A",
        "part": "Part XI: Miscellaneous",
        "title": "International treaties",
        "text": "145A. All treaties with foreign countries shall be submitted to the President, who shall cause them to be laid before Parliament: Provided that any such treaty connected with national security shall be laid in a secret session of Parliament.",
    },
    {
        "article_no": "150",
        "part": "Part XI: Miscellaneous",
        "title": "Transitional and temporary provisions",
        "text": "150. (1) The provisions set out in the Fourth Schedule of the Constitution at the time of the Commencement of this Constitution on the 16th day of December, 1972 shall have effect as transitional and temporary provisions notwithstanding anything contained in any other provisions of this Constitution. (2) In the period between the 7th day of March, 1971 and the date of commencement of this Constitution on the 16th day of December, 1972, the historical speech of the 7th March, 1971 (Fifth Schedule), the Declaration of Independence of the 26th March, 1971 (Sixth Schedule) and the Proclamation of Independence of the 10th April, 1971 (Seventh Schedule) are historical instruments deemed to be transitional and temporary provisions.",
    },
]

# Crisp, authoritative Bangla summaries for EVERY active official article (166 total)
CONSTITUTION_SUMMARY_BN: dict[str, str] = {
    "1": "প্রজাতন্ত্র: বাংলাদেশ একটি একক, স্বাধীন ও সার্বভৌম প্রজাতন্ত্র, যা 'গণপ্রজাতন্ত্রী বাংলাদেশ' নামে পরিচিত হবে।",
    "2": "প্রজাতন্ত্রের রাষ্ট্রীয় সীমানা: ১৯৭১ সালের ২৬ মার্চের পূর্ববর্তী পূর্ব পাকিস্তান এবং সংবিধানের ৩য় সংশোধনী (১৯৭৪) ও আইন দ্বারা অন্তর্ভুক্ত এলাকা।",
    "2A": "রাষ্ট্রধর্ম: প্রজাতন্ত্রের রাষ্ট্রধর্ম ইসলাম, তবে হিন্দু, বৌদ্ধ, খ্রিষ্টানসহ অন্যান্য ধর্ম পালনে রাষ্ট্র সমমর্যাদা ও সমঅধিকার নিশ্চিত করবে।",
    "3": "রাষ্ট্রভাষা: প্রজাতন্ত্রের রাষ্ট্রভাষা বাংলা।",
    "4": "জাতীয় সংগীত, পতাকা ও প্রতীক: 'আমার সোনার বাংলা'-র প্রথম দশ চরণ জাতীয় সংগীত; সবুজের বুকে লাল বৃত্ত জাতীয় পতাকা; পানিতে ভাসমান শাপলা ও উভয় পাশে ধানের শীষ, উপরে তিনটি পাটপাতা ও চারটি তারকা জাতীয় প্রতীক।",
    "4A": "জাতির পিতার প্রতিকৃতি: রাষ্ট্রপতি, প্রধানমন্ত্রী, স্পিকার ও প্রধান বিচারপতির কার্যালয়সহ সকল সরকারি-আধাসরকারি, স্বায়ত্তশাসিত প্রতিষ্ঠান, শিক্ষাপ্রতিষ্ঠান ও বিদেশি মিশনে জাতির পিতার প্রতিকৃতি সংরক্ষণ ও প্রদর্শন।",
    "5": "রাজধানী: প্রজাতন্ত্রের রাজধানী ঢাকা এবং এর সীমানা আইন দ্বারা নির্ধারিত হবে।",
    "6": "নাগরিকত্ব: বাংলাদেশের নাগরিকত্ব আইন দ্বারা নির্ধারিত ও নিয়ন্ত্রিত হবে; বাংলাদেশের জনগণ জাতি হিসেবে বাঙালি এবং নাগরিকগণ বাংলাদেশি বলে পরিচিত হবেন।",
    "7": "সংবিধানের প্রাধান্য: প্রজাতন্ত্রের সকল ক্ষমতার মালিক জনগণ; সংবিধান প্রজাতন্ত্রের সর্বোচ্চ আইন এবং এর সাথে অসামঞ্জস্যপূর্ণ যেকোনো আইন বাতিল হবে।",
    "7A": "সংবিধান বাতিল, স্থগিতকরণ ইত্যাদি অপরাধ: অসাংবিধানিক পন্থায় সংবিধান বা এর কোনো অনুচ্ছেদ বাতিল, রদ বা স্থগিত করা কিংবা ষড়যন্ত্র করা রাষ্ট্রদ্রোহিতার অপরাধ এবং সর্বোচ্চ শাস্তিযোগ্য।",
    "7B": "সংবিধানের মৌলিক বিধানাবলি সংশোধন অযোগ্য: প্রস্তাবনা, প্রথম, দ্বিতীয় ও তৃতীয় ভাগ (জরুরি অবস্থা সাপেক্ষে) এবং মৌলিক কাঠামো সংক্রান্ত অনুচ্ছেদ সংশোধনযোগ্য নয়।",
    "8": "মূলনীতিসমূহ: জাতীয়তাবাদ, সমাজতন্ত্র, গণতন্ত্র ও ধর্মনিরপেক্ষতা — এই ৪টি রাষ্ট্র পরিচালনার মূলনীতি; এগুলো আদালতের মাধ্যমে বলবৎযোগ্য নয়।",
    "9": "জাতীয়তাবাদ: ভাষা ও সংস্কৃতিগত একক সত্তাবিশিষ্ট বাঙালি জাতির ঐক্য ও সংহতিই বাঙালি জাতীয়তাবাদের ভিত্তি।",
    "10": "সমাজতন্ত্র ও শোষণমুক্তি: মানুষের ওপর মানুষের শোষণ থেকে মুক্ত ন্যায়ানুগ ও সাম্যবাদী সমাজ লাভ নিশ্চিত করতে সমাজতান্ত্রিক অর্থনৈতিক ব্যবস্থা প্রতিষ্ঠা।",
    "11": "গণতন্ত্র ও মানবাধিকার: প্রজাতন্ত্র হবে একটি গণতন্ত্র, যেখানে মৌলিক মানবাধিকার ও স্বাধীনতা নিশ্চিত এবং প্রশাসনের সকল পর্যায়ে নির্বাচিত প্রতিনিধিদের কার্যকর অংশগ্রহণ নিশ্চিত হবে।",
    "12": "ধর্মনিরপেক্ষতা ও ধর্মীয় স্বাধীনতা: সর্বপ্রকার সাম্প্রদায়িকতা, রাষ্ট্র কর্তৃক কোনো ধর্মকে রাজনৈতিক মর্যাদা দান, রাজনৈতিক উদ্দেশ্যে ধর্মের অপব্যবহার এবং ধর্মীয় বৈষম্য-নিপীড়ন বিলোপের মাধ্যমে ধর্মনিরপেক্ষতা বাস্তবায়ন।",
    "13": "মালিকানার নীতি: উৎপাদনযন্ত্র ও বণ্টন ব্যবস্থায় তিন প্রকার মালিকানা — রাষ্ট্রীয় মালিকানা, সমবায়ী মালিকানা ও ব্যক্তিগত মালিকানা।",
    "14": "কৃষক ও শ্রমিকের মুক্তি: মেহনতি মানুষ—কৃষক, শ্রমিক এবং অনগ্রসর জনগোষ্ঠীকে সকল প্রকার শোষণ থেকে মুক্তি দেওয়া রাষ্ট্রের মৌলিক দায়িত্ব।",
    "15": "মৌলিক প্রয়োজনের ব্যবস্থা: অন্ন, বস্ত্র, আশ্রয়, শিক্ষা ও চিকিৎসাসহ জীবনধারণের মৌলিক উপকরণ, কর্মের অধিকার, বিশ্রাম ও সামাজিক নিরাপত্তার ব্যবস্থা।",
    "16": "গ্রামীণ উন্নয়ন ও কৃষি বিপ্লব: নগর ও গ্রামাঞ্চলের জীবনযাত্রার মানের বৈষম্য দূর করতে কৃষি বিপ্লব, গ্রামীণ বৈদ্যুতিকরণ, কুটিরশিল্প ও যোগাযোগ ব্যবস্থার উন্নয়ন।",
    "17": "অবৈতনিক ও বাধ্যতামূলক শিক্ষা: একই পদ্ধতির গণমুখী ও সার্বজনীন শিক্ষাব্যবস্থা প্রতিষ্ঠা, অবৈতনিক ও বাধ্যতামূলক শিক্ষা এবং নিরক্ষরতা দূরীকরণ।",
    "18": "জনস্বাস্থ্য ও নৈতিকতা: পুষ্টির স্তর উন্নয়ন, জনস্বাস্থ্যের উন্নতি সাধন এবং মদ-মাদকদ্রব্য, গণিকাবৃত্তি ও জুয়াখেলা নিরোধে রাষ্ট্রের কার্যকর ব্যবস্থা।",
    "18A": "পরিবেশ ও জীব-বৈচিত্র্য সংরক্ষণ ও উন্নয়ন: বর্তমান ও ভবিষ্যৎ নাগরিকদের জন্য রাষ্ট্র পরিবেশ সংরক্ষণ ও উন্নয়ন এবং প্রাকৃতিক সম্পদ, জীববৈচিত্র্য, জলাভূমি, বন ও বন্যপ্রাণী সংরক্ষণ ও নিরাপত্তা বিধান করবে।",
    "19": "সুযোগের সমতা: সকল নাগরিকের জন্য সুযোগের সমতা, মানুষে-মানুষে সামাজিক ও অর্থনৈতিক অসাম্য বিলোপ এবং জাতীয় জীবনের সর্বস্তরে নারীর সমান অংশগ্রহণ নিশ্চিতকরণ।",
    "20": "অধিকার ও কর্তব্যরূপে কর্ম: কর্ম নাগরিকের অধিকার, কর্তব্য ও সম্মানের বিষয়; 'প্রত্যেকের নিকট হইতে যোগ্যতা অনুসারে ও প্রত্যেককে কর্ম অনুযায়ী' নীতিতে পারিশ্রমিক।",
    "21": "নাগরিক ও সরকারি কর্মচারীদের কর্তব্য: সংবিধান ও আইন মানা, শৃঙ্খলা রক্ষা, নাগরিক দায়িত্ব পালন ও জাতীয় সম্পত্তি রক্ষা এবং প্রজাতন্ত্রের কর্মে নিযুক্ত ব্যক্তিদের সর্বদা জনগণের সেবা করার চেষ্টা।",
    "22": "নির্বাহী বিভাগ হইতে বিচার বিভাগের পৃথকীকরণ: রাষ্ট্রের নির্বাহী অঙ্গসমূহ থেকে বিচার বিভাগের পৃথকীকরণ রাষ্ট্র নিশ্চিত করবে।",
    "23": "জাতীয় সংস্কৃতি: জনগণের সাংস্কৃতিক ঐতিহ্য ও উত্তরাধিকার সংরক্ষণ এবং জাতীয় ভাষা, সাহিত্য ও শিল্পকলার উৎকর্ষ সাধন।",
    "23A": "উপজাতি, ক্ষুদ্র জাতিসত্তা, নৃ-গোষ্ঠী ও সম্প্রদায়ের সংস্কৃতি: রাষ্ট্র বিভিন্ন উপজাতি, ক্ষুদ্র জাতিসত্তা, নৃগোষ্ঠী ও সম্প্রদায়ের অনন্য বৈশিষ্ট্যপূর্ণ আঞ্চলিক সংস্কৃতি এবং ঐতিহ্য সংরক্ষণ, উন্নয়ন ও বিকাশে ব্যবস্থা গ্রহণ করবে।",
    "24": "জাতীয় স্মৃতি নিদর্শন প্রভৃতি: বিশেষ শৈল্পিক বা ঐতিহাসিক গুরুত্বসম্পন্ন স্মৃতি নিদর্শন, বস্তু বা স্থানসমূহ বিকৃতি, বিনাশ বা অপসারণ থেকে সংরক্ষণ।",
    "25": "আন্তর্জাতিক শান্তি, নিরাপত্তা ও সংহতির উন্নয়ন: জাতীয় সার্বভৌমত্ব ও সমতার প্রতি শ্রদ্ধা, অভ্যন্তরীণ বিষয়ে হস্তক্ষেপ না করা, শান্তিপূর্ণ বিরোধ নিষ্পত্তি ও নিপীড়িত জনগণের ন্যায়সংগত সংগ্রামে সমর্থন।",
    "26": "মৌলিক অধিকারের সহিত অসামঞ্জস্য আইন বাতিল: সংবিধানের ৩য় ভাগের (মৌলিক অধিকার) সাথে অসামঞ্জস্যপূর্ণ প্রচলিত বা প্রণীত যেকোনো আইন যতখানি অসামঞ্জস্য, ততখানি বাতিল হবে।",
    "27": "আইনের দৃষ্টিতে সমতা: সকল নাগরিক আইনের দৃষ্টিতে সমান এবং আইনের সমান আশ্রয় লাভের অধিকারী।",
    "28": "ধর্ম প্রভৃতি কারণে বৈষম্য: কেবল ধর্ম, গোষ্ঠী, বর্ণ, নারী-পুরুষভেদ বা জন্মস্থানের কারণে কোনো নাগরিকের প্রতি রাষ্ট্র বৈষম্য করবে না; নারী, শিশু ও অনগ্রসর অংশের জন্য বিশেষ বিধান করা যাবে।",
    "29": "সরকারি নিয়োগ লাভে সুযোগের সমতা: প্রজাতন্ত্রের কর্মে নিয়োগ বা পদলাভে সকল নাগরিকের সমান সুযোগ থাকবে; তবে অনগ্রসর নাগরিক বা বিশেষ পদের জন্য আইন করা যাবে।",
    "30": "বিদেশি খেতাব প্রভৃতি গ্রহণ নিষিদ্ধকরণ: রাষ্ট্রপতির পূর্বানুমোদন ব্যতীত কোনো নাগরিক কোনো বিদেশি রাষ্ট্রের কাছ থেকে কোনো খেতাব, সম্মান, পুরস্কার বা ভূষণ গ্রহণ করবেন না।",
    "31": "আইনের আশ্রয় লাভের অধিকার: বাংলাদেশের অভ্যন্তরে অবস্থানরত প্রত্যেক নাগরিক ও ব্যক্তির আইনের আশ্রয় লাভ এবং আইনানুযায়ী ব্যবহার লাভের অবিচ্ছেদ্য অধিকার।",
    "32": "জীবন ও ব্যক্তি-স্বাধীনতার অধিকাররক্ষণ: আইনানুযায়ী ব্যতীত জীবন ও ব্যক্তি-স্বাধীনতা থেকে কোনো ব্যক্তিকে বঞ্চিত করা যাবে না।",
    "33": "গ্রেপ্তার ও আটক সম্পর্কে রক্ষাকবচ: গ্রেপ্তারকৃত ব্যক্তিকে কারণ না জানিয়ে আটক রাখা যাবে না, পছন্দমতো আইনজীবীর পরামর্শ নেওয়ার অধিকার থাকবে এবং গ্রেপ্তারের ২৪ ঘণ্টার মধ্যে নিকটতম ম্যাজিস্ট্রেটের আদালতে হাজির করতে হবে।",
    "34": "জবরদস্তি-শ্রম নিষিদ্ধকরণ: সকল প্রকার জবরদস্তি-শ্রম নিষিদ্ধ ও আইনত দণ্ডনীয় (ফৌজদারি দণ্ডভোগী বা জনউদ্দেশ্যে আবশ্যক কর্ম ব্যতীত)।",
    "35": "বিচার ও দণ্ড সম্পর্কে রক্ষণ: ভূতাপেক্ষ (ex post facto) শাস্তি নিষিদ্ধ, একই অপরাধে দুবার দণ্ড (double jeopardy) নিষিদ্ধ, দ্রুত প্রকাশ্য বিচার, নিজের বিরুদ্ধে সাক্ষ্য দিতে বাধ্য না করা ও নির্যাতন নিষিদ্ধ।",
    "36": "চলাফেরার স্বাধীনতা: জনস্বার্থে আইনের যুক্তিসংগত বাধানিষেধ সাপেক্ষে দেশের সর্বত্র অবাধ চলাফেরা, বসবাস এবং বাংলাদেশ ত্যাগ ও পুনঃপ্রবেশের অধিকার।",
    "37": "সমাবেশের স্বাধীনতা: জনশৃঙ্খলা ও জনস্বাস্থ্যের স্বার্থে আইনের যুক্তিসংগত বাধানিষেধ সাপেক্ষে শান্তিপূর্ণ ও নিরস্ত্রভাবে সমবেত হওয়া এবং জনসভা ও শোভাযাত্রায় যোগদানের অধিকার।",
    "38": "সংগঠনের স্বাধীনতা: জনশৃঙ্খলা ও নৈতিকতার স্বার্থে আইনের যুক্তিসংগত বাধানিষেধ সাপেক্ষে সমিতি বা সংঘ গঠনের অধিকার; তবে সাম্প্রদায়িক সম্প্রীতি নষ্টকারী বা জঙ্গি সংগঠন গঠন নিষিদ্ধ।",
    "39": "চিন্তা ও বিবেকের স্বাধীনতা এবং বাক্-স্বাধীনতা: চিন্তা ও বিবেকের স্বাধীনতার নিশ্চয়তা এবং যুক্তিসংগত বাধানিষেধ সাপেক্ষে প্রত্যেক নাগরিকের বাক্ ও ভাবপ্রকাশের স্বাধীনতা ও সংবাদক্ষেত্রের স্বাধীনতা।",
    "40": "পেশা বা বৃত্তির স্বাধীনতা: আইনের দ্বারা আরোপিত বাধানিষেধ সাপেক্ষে যেকোনো আইনসংগত পেশা বা বৃত্তি গ্রহণ এবং ব্যবসা বা বাণিজ্য পরিচালনার অধিকার।",
    "41": "ধর্মীয় স্বাধীনতা: প্রত্যেক নাগরিকের যেকোনো ধর্ম অবলম্বন, পালন বা প্রচারের অধিকার এবং ধর্মীয় প্রতিষ্ঠান স্থাপন ও রক্ষণাবেক্ষণের অধিকার; কোনো শিক্ষাপ্রতিষ্ঠানে ভিন্ন ধর্মের শিক্ষায় বাধ্য করা যাবে না।",
    "42": "সম্পত্তির অধিকার: আইনের বাধানিষেধ সাপেক্ষে সম্পত্তি অর্জন, ধারণ, হস্তান্তর ও বিলি-ব্যবস্থার অধিকার; আইনের কর্তৃত্ব ছাড়া সম্পত্তি বাধ্যতামূলক গ্রহণ বা বাজেয়াপ্ত করা যাবে না।",
    "43": "গৃহ ও যোগাযোগের রক্ষণ: গৃহের নিরাপত্তা, প্রবেশ-তল্লাশি থেকে সুরক্ষা এবং চিঠিপত্র ও যোগাযোগের অন্যান্য উপায়ের গোপনীয়তা রক্ষার অধিকার।",
    "44": "মৌলিক অধিকার বলবৎকরণ: সংবিধানের ৩য় ভাগে প্রদত্ত মৌলিক অধিকার বলবৎ করার জন্য অনুচ্ছেদ ১০২(১) অনুযায়ী হাইকোর্ট বিভাগে মামলা (রিট) দায়ের করার অধিকারের নিশ্চয়তা।",
    "45": "শৃঙ্খলামূলক আইনের ক্ষেত্রে অধিকারের পরিবর্তন: সশস্ত্র বাহিনী বা জনশৃঙ্খলা রক্ষাকারী বাহিনীর শৃঙ্খলা রক্ষার্থে প্রণীত আইনের ক্ষেত্রে মৌলিক অধিকারের সীমাবদ্ধতা।",
    "46": "দায়মুক্তি বিধানের ক্ষমতা: প্রজাতন্ত্রের কর্মে নিযুক্ত কোনো ব্যক্তি বা অন্যান্য ব্যক্তিকে শৃঙ্খলা রক্ষা বা পুনর্বহালের কাজের জন্য সংসদ আইন দ্বারা দায়মুক্তি দিতে পারবে।",
    "47": "কতিপয় আইনের হেফাজত: রাষ্ট্রীয় সম্পত্তি অধিগ্রহণ, যুদ্ধাপরাধ, মানবতাবিরোধী অপরাধ ও গণহত্যার বিচার সংক্রান্ত আইনসমূহ মৌলিক অধিকারের সাথে অসামঞ্জস্য হওয়ার কারণে বাতিল হবে না।",
    "47A": "কতিপয় অনুচ্ছেদের অপ্রযোজ্যতা: অনুচ্ছেদ ৪৭(৩)-এ উল্লিখিত যুদ্ধাপরাধ বা গণহত্যার বিচারসংক্রান্ত আইনের আওতাধীন ব্যক্তির ক্ষেত্রে অনুচ্ছেদ ৩১, ৩৫(১)(৩) ও ৪৪ প্রযোজ্য হবে না।",
    "48": "রাষ্ট্রপতি: বাংলাদেশের একজন রাষ্ট্রপতি থাকবেন, যিনি সংসদ-সদস্যদের ভোটে নির্বাচিত হবেন এবং রাষ্ট্রের প্রধান হিসেবে সবার ঊর্ধ্বে স্থান লাভ করবেন; প্রধানমন্ত্রী ও প্রধান বিচারপতি নিয়োগ ছাড়া সব কাজে প্রধানমন্ত্রীর পরামর্শে কাজ করবেন।",
    "49": "ক্ষমা প্রদর্শনের অধিকার: যেকোনো আদালত বা ট্রাইব্যুনালের দেওয়া দণ্ডের মার্জনা, বিলম্বন, বিরাম মঞ্জুর এবং দণ্ড মওকুফ, স্থগিত বা হ্রাস করার ক্ষমতা রাষ্ট্রপতির থাকবে।",
    "50": "রাষ্ট্রপতি-পদের মেয়াদ: রাষ্ট্রপতির কার্যকাল ৫ বছর; কোনো ব্যক্তি একাদিক্রমে বা অন্যভাবে দুই মেয়াদের অধিক রাষ্ট্রপতি পদে অধিষ্ঠিত থাকতে পারবেন না।",
    "51": "রাষ্ট্রপতির দায়মুক্তি: দায়িত্ব পালনের জন্য কোনো আদালতে রাষ্ট্রপতির বিরুদ্ধে জবাবদিহি বা মেয়াদকালে ফৌজদারি কার্যধারা বা গ্রেপ্তারি পরোয়ানা জারি করা যাবে না।",
    "52": "রাষ্ট্রপতির অভিশংসন: সংবিধান লঙ্ঘন বা গুরুতর অসদাচরণের অভিযোগে মোট সংসদ-সদস্যের সংখ্যাগরিষ্ঠের স্বাক্ষরে নোটিশ ও দুই-তৃতীয়াংশ ভোটে রাষ্ট্রপতি অভিশংসিত হতে পারেন।",
    "53": "অসামর্থ্যের কারণে রাষ্ট্রপতির অপসারণ: শারীরিক বা মানসিক অসামর্থ্যের কারণে মেডিকেল পর্ষদের তদন্ত শেষে সংসদের দুই-তৃতীয়াংশ ভোটে রাষ্ট্রপতিকে অপসারণ করা যায়।",
    "54": "অনুপস্থিতি প্রভৃতির কালে রাষ্ট্রপতি-পদে স্পিকার: রাষ্ট্রপতির পদ শূন্য হলে বা অনুপস্থিতি/অসুস্থতার কারণে দায়িত্ব পালনে অসমর্থ হলে স্পিকার অস্থায়ী রাষ্ট্রপতির দায়িত্ব পালন করবেন।",
    "55": "মন্ত্রিসভা: প্রধানমন্ত্রীর নেতৃত্বে একটি মন্ত্রিসভা থাকবে; প্রজাতন্ত্রের নির্বাহী ক্ষমতা প্রধানমন্ত্রীর কর্তৃত্বে প্রযুক্ত হবে এবং মন্ত্রিসভা যৌথভাবে সংসদের নিকট দায়ী থাকবে।",
    "56": "মন্ত্রীগণ: সংসদ-সদস্যদের সংখ্যাগরিষ্ঠের আস্থাভাজন ব্যক্তিকে রাষ্ট্রপতি প্রধানমন্ত্রী নিয়োগ করবেন; অন্যান্য মন্ত্রীর অনূর্ধ্ব এক-দশমাংশ (টেকনোক্র্যাট) সংসদের বাইরে থেকে নিয়োগ করা যাবে।",
    "57": "প্রধানমন্ত্রীর পদের মেয়াদ: পদত্যাগ, সংসদ-সদস্য না থাকা বা সংসদের সংখ্যাগরিষ্ঠের সমর্থন হারালে প্রধানমন্ত্রীর পদ শূন্য হয়; তবে উত্তরাধিকারী কার্যভার না নেওয়া পর্যন্ত তিনি পদে থাকবেন।",
    "58": "অন্যান্য মন্ত্রীর পদের মেয়াদ: পদত্যাগ, প্রধানমন্ত্রী কর্তৃক অব্যাহতির অনুরোধ বা প্রধানমন্ত্রীর পদ শূন্য হওয়ার সাথে সাথে অন্যান্য মন্ত্রীর পদ শূন্য হয়।",
    "59": "স্থানীয় শাসন: আইনানুযায়ী নির্বাচিত ব্যক্তিদের সমন্বয়ে গঠিত প্রতিষ্ঠানসমূহের ওপর প্রজাতন্ত্রের প্রত্যেক প্রশাসনিক একাংশের স্থানীয় শাসনের ভার প্রদান।",
    "60": "স্থানীয় শাসন-সংক্রান্ত প্রতিষ্ঠানের ক্ষমতা: স্থানীয় প্রয়োজনে কর আরোপ, বাজেট প্রস্তুতকরণ ও নিজস্ব তহবিল রক্ষণাবেক্ষণের ক্ষমতা আইন দ্বারা স্থানীয় সরকার প্রতিষ্ঠানকে প্রদান।",
    "61": "সর্বাধিনায়কতা: বাংলাদেশের প্রতিরক্ষা কর্মবিভাগসমূহের সর্বাধিনায়কতা রাষ্ট্রপতির ওপর ন্যস্ত থাকবে এবং আইনের দ্বারা এর প্রয়োগ নিয়ন্ত্রিত হবে।",
    "62": "প্রতিরক্ষা কর্মবিভাগসমূহে ভর্তি প্রভৃতি: বাংলাদেশের প্রতিরক্ষা কর্মবিভাগসমূহ এবং এর সংরক্ষিত অংশসমূহ গঠন, রক্ষণাবেক্ষণ, কমিশন মঞ্জুরি ও সর্বাধিনায়কতা আইন দ্বারা নিয়ন্ত্রিত হবে।",
    "63": "যুদ্ধ: সংসদের সম্মতি ছাড়া যুদ্ধ ঘোষণা করা যাবে না কিংবা প্রজাতন্ত্র কোনো যুদ্ধে অংশগ্রহণ করবে না।",
    "64": "অ্যাটর্নি-জেনারেল: সুপ্রিম কোর্টের বিচারক হওয়ার যোগ্যতাসম্পন্ন ব্যক্তিকে রাষ্ট্রপতি বাংলাদেশের অ্যাটর্নি-জেনারেল নিয়োগ করবেন; তিনি রাষ্ট্রপতির সন্তোষানুযায়ী পদে বহাল থাকবেন এবং দেশের সব আদালতে বক্তব্য রাখার অধিকারী।",
    "65": "সংসদ প্রতিষ্ঠা: 'জাতীয় সংসদ' নামে বাংলাদেশের একটি এককক্ষবিশিষ্ট আইনসভা থাকবে; ৩০০টি একক আঞ্চলিক নির্বাচনী এলাকা থেকে প্রত্যক্ষ ভোটে নির্বাচিত সদস্য এবং ৫০টি সংরক্ষিত নারী আসন থাকবে।",
    "66": "সংসদে নির্বাচিত হওয়ার যোগ্যতা ও অযোগ্যতা: বাংলাদেশের নাগরিক ও ন্যূনতম ২৫ বছর বয়স হলে সংসদ-সদস্য হওয়ার যোগ্য; অপ্রকৃতিস্থ, দেউলিয়া, বিদেশি নাগরিকত্ব বা নৈতিক স্খলনজনিত ২+ বছরের দণ্ডে দণ্ডিত হলে অযোগ্য।",
    "67": "সদস্যদের আসন শূন্য হওয়া: শপথ না নেওয়া, সংসদের অনুমতি ছাড়া একাদিক্রমে ৯০ বৈঠক-দিবস অনুপস্থিত থাকা, সংসদ ভেঙে যাওয়া বা পদত্যাগে আসন শূন্য হয়।",
    "68": "সংসদ-সদস্যদের পারিশ্রমিক প্রভৃতি: সংসদ-সদস্যরা আইন দ্বারা নির্ধারিত পারিশ্রমিক, ভাতা ও বিশেষ অধিকার লাভ করবেন।",
    "69": "শপথ গ্রহণের পূর্বে আসন গ্রহণ বা ভোটদান করিলে সদস্যের অর্থদণ্ড: শপথ না নিয়ে বা অযোগ্য অবস্থায় সংসদে বসলে বা ভোট দিলে প্রতিদিন এক হাজার টাকা অর্থদণ্ড।",
    "70": "রাজনৈতিক দল হইতে পদত্যাগ বা দলের বিপক্ষে ভোটদানের কারণে আসন শূন্য হওয়া: কোনো রাজনৈতিক দলের মনোনয়নে নির্বাচিত সংসদ-সদস্য উক্ত দল থেকে পদত্যাগ করলে বা সংসদে দলের বিপক্ষে ভোট দিলে তাঁর আসন শূন্য হবে (ফ্লোর ক্রসিং বিরোধী বিধান)।",
    "71": "দ্বৈত সদস্যতায় বাধা: কোনো ব্যক্তি একই সময়ে দুই বা ততোধিক নির্বাচনী এলাকার সংসদ-সদস্য হতে পারবেন না; একাধিক আসনে জিতলে ৩০ দিনের মধ্যে একটি রেখে বাকিগুলো ছাড়তে হবে।",
    "72": "সংসদের অধিবেশন: রাষ্ট্রপতি সংসদের অধিবেশন আহ্বান, স্থগিত ও ভঙ্গ করবেন; একটি অধিবেশন সমাপ্তি ও পরবর্তী অধিবেশনের প্রথম বৈঠকের মধ্যে ৬০ দিনের বেশি বিরতি থাকবে না; সংসদের মেয়াদ ৫ বছর।",
    "73": "সংসদে রাষ্ট্রপতির ভাষণ ও বাণী: সাধারণ নির্বাচনের পর প্রথম অধিবেশন এবং প্রতি বছরের প্রথম অধিবেশনের সূচনায় রাষ্ট্রপতি সংসদে ভাষণ দেবেন।",
    "74": "স্পিকার ও ডেপুটি স্পিকার: নির্বাচনের পর সংসদের প্রথম বৈঠকেই সদস্যদের মধ্য থেকে একজন স্পিকার ও একজন ডেপুটি স্পিকার নির্বাচিত হবেন।",
    "75": "কার্যপ্রণালী-বিধি, কোরাম প্রভৃতি: সংসদের বৈঠকে কোরামের জন্য ন্যূনতম ৬০ জন সদস্যের উপস্থিতি প্রয়োজন; সিদ্ধান্ত গৃহীত হয় উপস্থিত ও ভোটদানকারী সদস্যদের সংখ্যাগরিষ্ঠ ভোটে।",
    "76": "সংসদের স্থায়ী কমিটিসমূহ: সংসদ সরকারি হিসাব কমিটি, বিশেষ অধিকার কমিটি এবং মন্ত্রণালয়-সম্পর্কিত অন্যান্য স্থায়ী কমিটি নিয়োগ করবে।",
    "77": "ন্যায়পাল: সংসদ আইনের দ্বারা ন্যায়পালের পদ প্রতিষ্ঠার বিধান করতে পারবে, যিনি মন্ত্রণালয়, সরকারি কর্মচারী বা সংবিধিবদ্ধ কর্তৃপক্ষের যেকোনো কার্য সম্পর্কে তদন্তের ক্ষমতা রাখবেন।",
    "78": "সংসদ ও সদস্যদের বিশেষ অধিকার ও দায়মুক্তি: সংসদের কার্যধারার বৈধতা সম্পর্কে আদালতে প্রশ্ন তোলা যাবে না এবং সংসদে প্রদত্ত বক্তব্য বা ভোটের জন্য কোনো সদস্যের বিরুদ্ধে আদালতে মামলা করা যাবে না।",
    "79": "সংসদ সচিবালয়: জাতীয় সংসদের নিজস্ব সচিবালয় থাকবে এবং এর কর্মচারীদের নিয়োগ ও চাকরির শর্ত সংসদ আইন দ্বারা নির্ধারণ করবে।",
    "80": "আইন-প্রণয়ন পদ্ধতি: সংসদে পাস হওয়া প্রতিটি বিল সম্মতির জন্য রাষ্ট্রপতির কাছে পেশ করা হবে; ১৫ দিনের মধ্যে সম্মতি না দিলে পুনর্বিবেচনার জন্য ফেরত পাঠানো যায় এবং পুনরায় পাস হলে ৭ দিনের মধ্যে সম্মতি দিতে হয়।",
    "81": "অর্থবিল: কর আরোপ-বিলোপ, সরকারি ঋণ, সংযুক্ত তহবিল ও সরকারি হিসাব সম্পর্কিত বিলই অর্থবিল; কোনো বিল অর্থবিল কি না সে বিষয়ে স্পিকারের সার্টিফিকেট চূড়ান্ত।",
    "82": "আর্থিক ব্যবস্থাবলির সুপারিশ: রাষ্ট্রপতির পূর্বানুমোদন (সুপারিশ) ছাড়া কোনো অর্থবিল বা সরকারি অর্থ ব্যয়ের বিল সংসদে উত্থাপন করা যাবে না।",
    "83": "সংসদের আইন ব্যতীত করারোপে বাধা: সংসদের আইনের কর্তৃত্ব ছাড়া কোনো কর আরোপ বা সংগ্রহ করা যাবে না।",
    "84": "সংযুক্ত তহবিল ও প্রজাতন্ত্রের সরকারি হিসাব: সরকারের প্রাপ্ত সকল রাজস্ব, ঋণ ও ঋণ পরিশোধজনিত অর্থ 'সংযুক্ত তহবিলে' এবং অন্যান্য সরকারি অর্থ 'প্রজাতন্ত্রের সরকারি হিসাবে' জমা হবে।",
    "85": "সরকারি অর্থের নিয়ন্ত্রণ: সংযুক্ত তহবিল ও সরকারি হিসাবে অর্থ জমা, রক্ষণ ও প্রত্যাহার সংসদের আইন বা রাষ্ট্রপতির বিধি দ্বারা নিয়ন্ত্রিত হবে।",
    "86": "প্রজাতন্ত্রের সরকারি হিসাবে প্রদেয় অর্থ: সরকারি কর্মচারীদের কাছে জমা বা আদালতের অধীনে জমা অন্যান্য অর্থ প্রজাতন্ত্রের সরকারি হিসাবে জমা হবে।",
    "87": "বার্ষিক আর্থিক বিবৃতি: প্রত্যেক অর্থবছরের জন্য সরকারের অনুমিত আয় ও ব্যয়ের 'বার্ষিক আর্থিক বিবৃতি' (জাতীয় বাজেট) সংসদে উপস্থাপন করতে হবে।",
    "88": "সংযুক্ত তহবিলের ওপর দায়: রাষ্ট্রপতি, স্পিকার, সুপ্রিম কোর্টের বিচারক, সিএজি, নির্বাচন কমিশনার ও পিএসসি সদস্যদের পারিশ্রমিক ও সরকারি ঋণ সংযুক্ত তহবিলের ওপর দায়যুক্ত ব্যয়।",
    "89": "বার্ষিক আর্থিক বিবৃতি সম্পর্কিত পদ্ধতি: সংযুক্ত তহবিলের ওপর দায়যুক্ত ব্যয়ে সংসদে আলোচনা চললেও ভোট হবে না; অন্যান্য ব্যয়ের জন্য মঞ্জুরি দাবি ভোটে পাস করতে হয়।",
    "90": "নির্দিষ্টকরণ আইন: মঞ্জুরি দাবি পাসের পর সংযুক্ত তহবিল থেকে অর্থ উত্তোলনের অনুমোদনের জন্য সংসদে নির্দিষ্টকরণ বিল (Appropriation Bill) পাস করতে হয়।",
    "91": "সম্পূরক ও অতিরিক্ত মঞ্জুরি: কোনো অর্থবছরে বরাদ্দকৃত অর্থ অপর্যাপ্ত হলে বা নতুন খাতে ব্যয়ের প্রয়োজন হলে সংসদে সম্পূরক বা অতিরিক্ত বাজেট পেশ করা যায়।",
    "92": "হিসাব, ঋণ প্রভৃতির ওপর ভোট: অর্থবছর শুরুর আগে বাজেট পাস সম্ভব না হলে সংসদ আগাম মঞ্জুরি (Vote on Account) বা অপ্রত্যাশিত ব্যয়ের মঞ্জুরি দিতে পারে।",
    "92A": "বিলুপ্ত অনুচ্ছেদ (৯২ক): সংবিধানের দ্বাদশ সংশোধনী আইন, ১৯৯১-এর মাধ্যমে বিলুপ্ত।",
    "93": "অধ্যাদেশ প্রণয়ন-ক্ষমতা: সংসদ ভেঙে যাওয়া অবস্থায় বা অধিবেশন চালু না থাকলে জরুরি পরিস্থিতি মোকাবিলায় রাষ্ট্রপতি অধ্যাদেশ (Ordinance) জারি করতে পারেন, যা পরবর্তী অধিবেশনে ৩০ দিনের মধ্যে সংসদে পাস না হলে বাতিল হয়।",
    "94": "সুপ্রিম কোর্ট প্রতিষ্ঠা: আপিল বিভাগ ও হাইকোর্ট বিভাগ নিয়ে 'বাংলাদেশ সুপ্রিম কোর্ট' গঠিত হবে; প্রধান বিচারপতি ও বিচারকগণ বিচারকাজে স্বাধীন থাকবেন।",
    "95": "বিচারক নিয়োগ: রাষ্ট্রপতি প্রধান বিচারপতিকে এবং প্রধান বিচারপতির সাথে পরামর্শক্রমে অন্যান্য বিচারককে নিয়োগ দান করবেন; বিচারক হওয়ার যোগ্যতায় ১০ বছর সুপ্রিম কোর্টে অ্যাডভোকেট বা বিচার বিভাগীয় পদে কর্মের অভিজ্ঞতা।",
    "96": "বিচারকদের পদের মেয়াদ: সুপ্রিম কোর্টের বিচারকগণ ৬৭ বছর বয়স পূর্ণ হওয়া পর্যন্ত স্বীয় পদে বহাল থাকবেন এবং সুপ্রিম জুডিশিয়াল কাউন্সিল বা সাংবিধানিক প্রক্রিয়া ছাড়া অপসারিত হবেন না।",
    "97": "অস্থায়ী প্রধান বিচারপতি নিয়োগ: প্রধান বিচারপতির পদ শূন্য হলে বা তিনি দায়িত্ব পালনে অসমর্থ হলে আপিল বিভাগের কর্মে প্রবীণতম বিচারক অস্থায়ী প্রধান বিচারপতির দায়িত্ব পালন করবেন।",
    "98": "সুপ্রিম কোর্টের অতিরিক্ত বিচারকগণ: সাময়িকভাবে বিচারকের সংখ্যা বৃদ্ধির প্রয়োজনে রাষ্ট্রপতি অনধিক ২ বছরের জন্য অতিরিক্ত বিচারক নিয়োগ করতে পারবেন।",
    "99": "অবসর গ্রহণের পর বিচারকদের অক্ষমতা: অবসরপ্রাপ্ত সুপ্রিম কোর্টের বিচারক প্রজাতন্ত্রের কোনো লাভজনক পদে নিয়োগলাভের অযোগ্য হবেন (বিচারিক/আধা-বিচারিক বা প্রধান উপদেষ্টা ব্যতীত)।",
    "100": "সুপ্রিম কোর্টের আসন: রাজধানী ঢাকায় সুপ্রিম কোর্টের স্থায়ী আসন থাকবে; তবে প্রধান বিচারপতি রাষ্ট্রপতির অনুমোদনে অন্য স্থানে হাইকোর্টের অস্থায়ী অধিবেশন বসাতে পারেন।",
    "101": "হাইকোর্ট বিভাগের এখতিয়ার: সংবিধান ও অন্যান্য আইন দ্বারা প্রদত্ত আদি, আপিল ও অন্যান্য এখতিয়ার ও ক্ষমতা হাইকোর্ট বিভাগের থাকবে।",
    "102": "কতিপয় আদেশ ও নির্দেশ প্রভৃতি দানের ক্ষেত্রে হাইকোর্ট বিভাগের ক্ষমতা: মৌলিক অধিকার বলবৎকরণ এবং পাঁচ প্রকার রিট (হেবিয়াস কর্পাস, ম্যান্ডামাস, প্রহিবিশন, সার্টিওরারি ও কো-ওয়ারান্টো) জারির এখতিয়ার।",
    "103": "আপিল বিভাগের এখতিয়ার: হাইকোর্ট বিভাগের রায়, ডিক্রি, আদেশ বা দণ্ডাদেশের বিরুদ্ধে আপিল শুনানি ও নিষ্পত্তির এখতিয়ার আপিল বিভাগের থাকবে।",
    "104": "আপিল বিভাগের পরোয়ানা জারি ও নির্বাহ: সম্পূর্ণ ন্যায়বিচারের স্বার্থে যেকোনো ব্যক্তিকে হাজির বা দলিল দাখিলের আদেশ ও পরোয়ানা জারির ক্ষমতা।",
    "105": "আপিল বিভাগ কর্তৃক রায় বা আদেশ পুনর্বিবেচনা: সংসদের আইন ও সুপ্রিম কোর্টের বিধি সাপেক্ষে আপিল বিভাগ নিজের ঘোষিত রায় বা আদেশ রিভিউ (পুনর্বিবেচনা) করতে পারবে।",
    "106": "সুপ্রিম কোর্টের উপদেষ্টামূলক এখতিয়ার: জনগুরুত্বসম্পন্ন কোনো আইনের প্রশ্নে রাষ্ট্রপতি সুপ্রিম কোর্টের আপিল বিভাগের মতামত চাইতে পারেন।",
    "107": "সুপ্রিম কোর্টের বিধি প্রণয়ন-ক্ষমতা: রাষ্ট্রপতির অনুমোদনক্রমে সুপ্রিম কোর্ট নিজের ও অধস্তন আদালতের কার্যপ্রণালী ও রীতি নিয়ন্ত্রণের বিধি প্রণয়ন করতে পারবে।",
    "108": "কোর্ট অব রেকর্ডরূপে সুপ্রিম কোর্ট: সুপ্রিম কোর্ট একটি কোর্ট অব রেকর্ড হবে এবং আদালত অবমাননার তদন্ত ও দণ্ড প্রদানের ক্ষমতা রাখবে।",
    "109": "আদালতসমূহের ওপর তত্ত্বাবধান ও নিয়ন্ত্রণ: অধস্তন সকল আদালত ও ট্রাইব্যুনালের ওপর হাইকোর্ট বিভাগের তত্ত্বাবধান ও নিয়ন্ত্রণ ক্ষমতা থাকবে।",
    "110": "অধস্তন আদালত হইতে হাইকোর্ট বিভাগে মামলা স্থানান্তর: সংবিধানের ব্যাখ্যা সংক্রান্ত গুরুত্বপূর্ণ আইনের প্রশ্ন জড়িত থাকলে হাইকোর্ট অধস্তন আদালত থেকে মামলা নিজের কাছে স্থানান্তর করতে পারবে।",
    "111": "সুপ্রিম কোর্টের রায়ের বাধ্যতামূলক কার্যকরতা: আপিল বিভাগের ঘোষিত আইন হাইকোর্ট ও সব অধস্তন আদালতের জন্য এবং হাইকোর্টের ঘোষিত আইন সব অধস্তন আদালতের জন্য অবশ্যপালনীয়।",
    "112": "সুপ্রিম কোর্টের সহায়তায় কাজ: প্রজাতন্ত্রের রাষ্ট্রীয় সীমানার মধ্যে সকল নির্বাহী ও বিচার বিভাগীয় কর্তৃপক্ষ সুপ্রিম কোর্টের সহায়তায় কাজ করবে।",
    "113": "সুপ্রিম কোর্টের কর্মচারীগণ: প্রধান বিচারপতি বা তাঁর নির্দেশিত বিচারক বা কর্মকর্তা সুপ্রিম কোর্টের কর্মচারী নিয়োগ করবেন।",
    "114": "অধস্তন আদালতসমূহ প্রতিষ্ঠা: সুপ্রিম কোর্ট ছাড়াও আইনের দ্বারা প্রতিষ্ঠিত অন্যান্য অধস্তন আদালত থাকবে।",
    "115": "অধস্তন আদালতে নিয়োগ: বিচার-কর্মবিভাগে বা বিচার বিভাগীয় দায়িত্ব পালনকারী ম্যাজিস্ট্রেট পদে রাষ্ট্রপতি কর্তৃক প্রণীত বিধিমালা অনুযায়ী রাষ্ট্রপতি নিয়োগ দান করবেন।",
    "116": "অধস্তন আদালতসমূহের নিয়ন্ত্রণ ও শৃঙ্খলা: বিচার-কর্মবিভাগে নিযুক্ত ব্যক্তিদের ও বিচার বিভাগীয় ম্যাজিস্ট্রেটদের নিয়ন্ত্রণ (কর্মস্থল নির্ধারণ, পদোন্নতি ও ছুটি মঞ্জুরি) ও শৃঙ্খলাবিধান রাষ্ট্রপতির ওপর ন্যস্ত থাকবে এবং সুপ্রিম কোর্টের পরামর্শক্রমে তা প্রযুক্ত হবে।",
    "116A": "বিচার বিভাগীয় কর্মচারীগণ বিচারকার্য পালনের ক্ষেত্রে স্বাধীন: সংবিধানের বিধানাবলি সাপেক্ষে বিচার-কর্মবিভাগে নিযুক্ত সকল ব্যক্তি এবং সকল ম্যাজিস্ট্রেট বিচারকার্য পালনের ক্ষেত্রে স্বাধীন থাকবেন।",
    "117": "প্রশাসনিক ট্রাইব্যুনালসমূহ: প্রজাতন্ত্রের কর্মচারীদের চাকরির শর্তাবলি ও সংবিধিবদ্ধ সরকারি কর্তৃপক্ষের বিষয়ে এখতিয়ার প্রয়োগের জন্য সংসদ আইন দ্বারা প্রশাসনিক ট্রাইব্যুনাল প্রতিষ্ঠা করতে পারবে।",
    "118": "নির্বাচন কমিশন প্রতিষ্ঠা: প্রধান নির্বাচন কমিশনার ও অনধিক ৪ জন নির্বাচন কমিশনারকে নিয়ে স্বাধীন নির্বাচন কমিশন গঠিত হবে; রাষ্ট্রপতি তাঁদের ৫ বছর মেয়াদে নিয়োগ দেবেন।",
    "119": "নির্বাচন কমিশনের দায়িত্ব: রাষ্ট্রপতি ও সংসদ নির্বাচনের ভোটার তালিকা প্রস্তুত, নির্বাচনী এলাকার সীমানা নির্ধারণ এবং নির্বাচন তত্ত্বাবধান, নির্দেশ ও নিয়ন্ত্রণ।",
    "120": "নির্বাচন কমিশনের কর্মচারীগণ: নির্বাচন কমিশনের অনুরোধে রাষ্ট্রপতি কমিশনের দায়িত্ব পালনের জন্য প্রয়োজনীয় কর্মচারী প্রদান করবেন।",
    "121": "প্রতি এলাকার জন্য একটিমাত্র ভোটার তালিকা: সংসদ নির্বাচনের প্রতিটি নির্বাচনী এলাকার জন্য একটি মাত্র ভোটার তালিকা থাকবে; ধর্ম, বর্ণ বা লিঙ্গভেদে পৃথক তালিকা হবে না।",
    "122": "ভোটার তালিকায় নামভুক্তির যোগ্যতা: বাংলাদেশের নাগরিক, ন্যূনতম ১৮ বছর বয়সী, অপ্রকৃতিস্থ নন এবং সংশ্লিষ্ট এলাকার অধিবাসী হলে ভোটার হওয়ার যোগ্য।",
    "123": "নির্বাচন অনুষ্ঠানের সময়: মেয়াদ অবসানের কারণে হলে মেয়াদ শেষের পূর্ববর্তী ৯০ দিনের মধ্যে এবং অন্য কারণে সংসদ ভেঙে গেলে ৯০ দিনের মধ্যে সাধারণ নির্বাচন অনুষ্ঠান।",
    "124": "নির্বাচন সম্পর্কে সংসদের বিধান প্রণয়নের ক্ষমতা: সংবিধান সাপেক্ষে নির্বাচনী এলাকার সীমানা নির্ধারণ, ভোটার তালিকা প্রস্তুতকরণ ও নির্বাচন পরিচালনাসহ সংসদ-নির্বাচন সংক্রান্ত সব বিষয়ে সংসদ আইন প্রণয়ন করতে পারবে।",
    "125": "নির্বাচনী আইন ও নির্বাচনের বৈধতা: নির্বাচনী এলাকার সীমানা নির্ধারণ বা আসন বণ্টন আইনের বৈধতা সম্পর্কে কোনো আদালতে প্রশ্ন তোলা যাবে না; নির্বাচনী বিরোধ কেবল নির্বাচনী দরখাস্তের মাধ্যমে নিষ্পত্তিযোগ্য।",
    "126": "নির্বাচন কমিশনকে নির্বাহী কর্তৃপক্ষের সহায়তাদান: নির্বাচন কমিশনের দায়িত্ব পালনে সহায়তা করা সকল নির্বাহী কর্তৃপক্ষের কর্তব্য হবে।",
    "127": "মহা হিসাব-নিরীক্ষক পদের প্রতিষ্ঠা: বাংলাদেশের একজন মহা হিসাব-নিরীক্ষক ও নিয়ন্ত্রক (CAG) থাকবেন, যাঁকে রাষ্ট্রপতি নিয়োগ করবেন।",
    "128": "মহা হিসাব-নিরীক্ষকের দায়িত্ব: প্রজাতন্ত্রের সরকারি হিসাব এবং সকল আদালত, সরকারি কর্তৃপক্ষ ও কর্মকর্তার হিসাব নিরীক্ষা ও রিপোর্ট প্রদান; দায়িত্ব পালনে তিনি অন্য কোনো কর্তৃপক্ষের নিয়ন্ত্রণাধীন নন।",
    "129": "মহা হিসাব-নিরীক্ষকের কর্মের মেয়াদ: নিয়োগের তারিখ থেকে ৫ বছর অথবা ৬৫ বছর বয়স পূর্ণ হওয়া—যাহা আগে ঘটে, ততদিন পদে বহাল থাকবেন।",
    "130": "অস্থায়ী মহা হিসাব-নিরীক্ষক: মহা হিসাব-নিরীক্ষকের পদ শূন্য হলে বা অসমর্থ হলে রাষ্ট্রপতি অস্থায়ী মহা হিসাব-নিরীক্ষক নিয়োগ করতে পারবেন।",
    "131": "প্রজাতন্ত্রের হিসাব-রক্ষণের আকার ও পদ্ধতি: রাষ্ট্রপতির অনুমোদনক্রমে মহা হিসাব-নিরীক্ষকের নির্ধারিত আকার ও পদ্ধতিতে প্রজাতন্ত্রের সরকারি হিসাব সংরক্ষিত হবে।",
    "132": "সংসদে মহা হিসাব-নিরীক্ষকের রিপোর্ট উপস্থাপন: মহা হিসাব-নিরীক্ষকের রিপোর্ট রাষ্ট্রপতির কাছে পেশ করা হবে এবং রাষ্ট্রপতি তা সংসদে উপস্থাপনের ব্যবস্থা করবেন।",
    "133": "নিয়োগ ও কর্মের শর্তাবলি: সংসদ আইনের দ্বারা প্রজাতন্ত্রের কর্মে কর্মচারীদের নিয়োগ ও কর্মের শর্তাবলি নিয়ন্ত্রণ করতে পারবে।",
    "134": "কর্মের মেয়াদ: সংবিধানে ভিন্ন বিধান না থাকলে প্রজাতন্ত্রের কর্মে নিযুক্ত প্রত্যেক ব্যক্তি রাষ্ট্রপতির সন্তোষানুযায়ী সময়কাল পর্যন্ত স্বীয় পদে বহাল থাকবেন।",
    "135": "অসামরিক সরকারি কর্মচারীদের বরখাস্ত প্রভৃতি: নিয়োগকারী কর্তৃপক্ষের অধস্তন কারও দ্বারা বরখাস্ত বা পদাবনতি করা যাবে না এবং আত্মপক্ষ সমর্থনের যুক্তিসংগত সুযোগ দিতে হবে।",
    "136": "কর্মবিভাগ পুনর্গঠন: আইন দ্বারা সংসদ প্রজাতন্ত্রের কর্মবিভাগ পুনর্গঠন বা একীভূত করার বিধান করতে পারবে।",
    "137": "কমিশন প্রতিষ্ঠা: আইনের দ্বারা বাংলাদেশের জন্য এক বা একাধিক সরকারি কর্ম কমিশন (PSC) প্রতিষ্ঠার বিধান করা যাবে।",
    "138": "সদস্য নিয়োগ: প্রত্যেক সরকারি কর্ম কমিশনের সভাপতি ও সদস্যগণ রাষ্ট্রপতি কর্তৃক নিযুক্ত হবেন এবং অন্যূন অর্ধেক সদস্য ২০ বছর বা ততোধিককাল সরকারি কর্মে অধিষ্ঠিত ব্যক্তিদের মধ্য থেকে নিযুক্ত হবেন।",
    "139": "পদের মেয়াদ: পিএসসি-র সভাপতি ও সদস্যগণ দায়িত্ব গ্রহণের তারিখ থেকে ৫ বছর অথবা ৬৫ বছর বয়স পূর্ণ হওয়া—যাহা আগে ঘটে, ততদিন পদে বহাল থাকবেন।",
    "140": "কমিশনের দায়িত্ব: প্রজাতন্ত্রের কর্মে নিয়োগের জন্য উপযুক্ত ব্যক্তি মনোনয়নের পরীক্ষা পরিচালনা, নিয়োগ-পদোন্নতি-বদলি ও শৃঙ্খলা বিষয়ে রাষ্ট্রপতিকে পরামর্শ দান।",
    "141": "বার্ষিক রিপোর্ট: প্রতি বছর ১ মার্চের মধ্যে সরকারি কর্ম কমিশন পূর্ববর্তী বছরের কার্যাবলির বার্ষিক রিপোর্ট রাষ্ট্রপতির কাছে পেশ করবে।",
    "141A": "জরুরি অবস্থা ঘোষণা: যুদ্ধ, বহিরাক্রমণ বা অভ্যন্তরীণ গোলযোগে বাংলাদেশের নিরাপত্তা বা অর্থনৈতিক জীবন বিপন্ন হলে রাষ্ট্রপতি প্রধানমন্ত্রীর প্রতিস্বাক্ষরসহ জরুরি অবস্থা ঘোষণা করতে পারেন; সংসদের অনুমোদন ছাড়া ১২০ দিন পর্যন্ত বলবৎ থাকে।",
    "141B": "জরুরি অবস্থার সময় কতিপয় অনুচ্ছেদের বিধান স্থগিতকরণ: জরুরি অবস্থা চলাকালে সংবিধানের ৩৬, ৩৭, ৩৮, ৩৯, ৪০ ও ৪২ অনুচ্ছেদের মৌলিক অধিকারের সীমাবদ্ধতা ছাড়াই রাষ্ট্র আইন প্রণয়ন ও নির্বাহী ব্যবস্থা নিতে পারে।",
    "141C": "জরুরি অবস্থার সময় মৌলিক অধিকারসমূহ বলবৎকরণ স্থগিতকরণ: জরুরি অবস্থা চলাকালে রাষ্ট্রপতি আদেশ দ্বারা নির্দিষ্ট মৌলিক অধিকার বলবৎ করার জন্য আদালতে যাওয়ার অধিকার স্থগিত করতে পারেন।",
    "142": "সংবিধানের বিধান সংশোধনের ক্ষমতা: মোট সংসদ-সদস্যের অন্যূন দুই-তৃতীয়াংশ (২/৩) ভোটে পাসকৃত বিল এবং ৭ দিনের মধ্যে রাষ্ট্রপতির সম্মতির মাধ্যমে সংবিধানের কোনো বিধান সংযোজন, পরিবর্তন, প্রতিস্থাপন বা রহিত করা যায়।",
    "143": "প্রজাতন্ত্রের সম্পত্তি: বাংলাদেশের রাষ্ট্রীয় সীমানার অন্তর্গত সকল খনিজ সম্পদ, মহীসোপান ও মহাসাগরীয় অর্থনৈতিক অঞ্চলের সম্পদ এবং মালিকানাবিহীন সম্পত্তি প্রজাতন্ত্রের ওপর ন্যস্ত।",
    "144": "সম্পত্তি ও কারবার প্রভৃতি প্রসঙ্গে নির্বাহী কর্তৃত্ব: প্রজাতন্ত্রের নির্বাহী কর্তৃত্বে সম্পত্তি গ্রহণ, ধারণ, হস্তান্তর এবং যেকোনো ব্যবসা বা কারবার পরিচালনা ও চুক্তি সম্পাদন করা যাবে।",
    "145": "চুক্তি ও দলিল: প্রজাতন্ত্রের নির্বাহী কর্তৃত্বের অধীনে সম্পাদিত সকল চুক্তি ও দলিল রাষ্ট্রপতির নামে প্রণীত হবে।",
    "145A": "আন্তর্জাতিক চুক্তি: বিদেশের সাথে সম্পাদিত সকল চুক্তি রাষ্ট্রপতির নিকট পেশ করতে হবে এবং রাষ্ট্রপতি তা সংসদে পেশ করার ব্যবস্থা করবেন (জাতীয় নিরাপত্তা সংক্রান্ত চুক্তি সংসদের গোপন বৈঠকে পেশ করতে হয়)।",
    "146": "বাংলাদেশের নামে মামলা: বাংলাদেশ সরকার বাংলাদেশের নামে মামলা দায়ের করতে পারবে এবং একই নামে সরকারের বিরুদ্ধেও মামলা দায়ের করা যাবে।",
    "147": "কতিপয় পদাধিকারীর পারিশ্রমিক প্রভৃতি: রাষ্ট্রপতি, প্রধানমন্ত্রী, স্পিকার, সুপ্রিম কোর্টের বিচারক, সিএজি, নির্বাচন কমিশনার ও পিএসসি সদস্যদের পারিশ্রমিক ও সুবিধাদি কার্যকালে ক্ষতিকরভাবে পরিবর্তন করা যাবে না।",
    "148": "পদের শপথ: তৃতীয় তফসিলে উল্লিখিত পদাধিকারীগণ দায়িত্ব গ্রহণের পূর্বে নির্ধারিত শপথ বা ঘোষণা পাঠ ও স্বাক্ষর করবেন।",
    "149": "প্রচলিত আইনের হেফাজত: সংবিধানের সাথে সামঞ্জস্যপূর্ণ সকল প্রচলিত আইন কার্যকর থাকবে।",
    "150": "ক্রান্তিকালীন ও অস্থায়ী বিধানাবলি: ৪র্থ তফসিল এবং ১৯৭১ সালের ৭ মার্চের ভাষণ (৫ম তফসিল), ২৬ মার্চের স্বাধীনতার ঘোষণা (৬ষ্ঠ তফসিল) ও ১০ এপ্রিলের স্বাধীনতার ঘোষণাপত্র (৭ম তফসিল) সংক্রান্ত বিধান।",
    "151": "রহিতকরণ: রাষ্ট্রপতির কতিপয় পূর্ববর্তী আদেশ (যেমন বাংলাদেশ গণপরিষদ আদেশ, ১৯৭২) রহিতকরণ।",
    "152": "ব্যাখ্যা: সংবিধানে ব্যবহৃত বিভিন্ন সাংবিধানিক শব্দ ও পদগুচ্ছের (যেমন 'নাগরিক', 'আইন', 'সংসদ', 'প্রজাতন্ত্রের কর্ম') আইনি সংজ্ঞা।",
    "153": "প্রবর্তন, উল্লেখ ও নির্ভরযোগ্য পাঠ: সংবিধানটি ১৬ ডিসেম্বর ১৯৭২ থেকে কার্যকর; বাংলা ও ইংরেজি পাঠে বিরোধ দেখা দিলে বাংলা পাঠ প্রাধান্য পাবে।",
}

# ~52 Highest-Yield BCS Constitution Articles with crisp exam-focused notes
HIGH_YIELD_BCS_NOTES: dict[str, str] = {
    "1": "বিসিএস ফেভারিট: বাংলাদেশ একটি 'একক, স্বাধীন ও সার্বভৌম প্রজাতন্ত্র' (Unitary Republic)।",
    "2": "৩য় সংশোধনী (১৯৭৪ — ইন্দিরা-মুজিব চুক্তি) এর মাধ্যমে ছিটমহল ও সীমানা সংযুক্তি অনুচ্ছেদ ২-এ অন্তর্ভুক্ত হয়।",
    "2A": "৮ম সংশোধনীতে (১৯৮৮) যুক্ত ও ১৫শ সংশোধনীতে (২০১১) সংশোধিত — রাষ্ট্রধর্ম ইসলাম ও অন্যান্য ধর্মের সমমর্যাদা।",
    "3": "রাষ্ট্রভাষা বাংলা; ৮ম সংশোধনীতে (১৯৮৮) 'Bengali'-র বদলে 'Bangla' শব্দটি বসানো হয়।",
    "4": "জাতীয় সংগীত প্রথম ১০ চরণ (গীত হয় ৪ চরণ রাষ্ট্রীয় অনুষ্ঠানে); শাপলার পাশে ২টি ধানের শীষ, ৩টি পাটপাতা ও ৪টি তারকা।",
    "4A": "১৫শ সংশোধনী (২০১১) দ্বারা সংযোজিত — সরকারি-আধাসরকারি প্রতিষ্ঠান ও বিদেশি মিশনে জাতির পিতার প্রতিকৃতি প্রদর্শন।",
    "5": "৮ম সংশোধনীতে (১৯৮৮) 'Dacca' বানান পরিবর্তন করে 'Dhaka' করা হয়।",
    "6": "খুবই গুরুত্বপূর্ণ ট্র্যাপ! ৬(২) অনুযায়ী জাতি হিসেবে 'বাঙালি' এবং নাগরিক হিসেবে 'বাংলাদেশি' (১৫শ সংশোধনী)।",
    "7": "সর্বাধিক রিপিট! জনগণ সকল ক্ষমতার মালিক (৭/১) এবং সংবিধান সর্বোচ্চ আইন (৭/২)।",
    "7A": "১৫শ সংশোধনী (২০১১) দ্বারা যুক্ত — অসাংবিধানিক উপায়ে সংবিধান বাতিল বা স্থগিতকরণ রাষ্ট্রদ্রোহিতার অপরাধ ও সর্বোচ্চ শাস্তিযোগ্য।",
    "7B": "পঞ্চদশ সংশোধনী (২০১১) দ্বারা সংযোজিত — প্রস্তাবনা এবং ১ম, ২য়, ৩য় ভাগ (জরুরি অবস্থা সাপেক্ষে) সংশোধন অযোগ্য।",
    "8": "মনে রাখার ছন্দ: 'জা-স-গ-ধ' (জাতীয়তাবাদ, সমাজতন্ত্র, গণতন্ত্র, ধর্মনিরপেক্ষতা)। মূলনীতি আদালতে বলবৎযোগ্য নয় (৮/২)।",
    "9": "অনুচ্ছেদ ৯: জাতীয়তাবাদ (আগে ৯-এ স্থানীয় সরকার ছিল; ১৫শ সংশোধনীতে ১৯৭২-এর মূল বাঙালি জাতীয়তাবাদ পুনঃস্থাপিত হয়)।",
    "10": "অনুচ্ছেদ ১০: সমাজতন্ত্র ও শোষণমুক্তি — সাম্যবাদী ও শোষণমুক্ত সমাজব্যবস্থার মূলনীতি।",
    "11": "গণতন্ত্র ও মানবাধিকার — প্রশাসনের সব পর্যায়ে নির্বাচিত প্রতিনিধিদের অংশগ্রহণের কথা বলা হয়েছে (দ্বাদশ সংশোধনীতে পুনঃস্থাপিত)।",
    "12": "অনুচ্ছেদ ১২: ধর্মনিরপেক্ষতা ও ধর্মীয় স্বাধীনতা (১৫শ সংশোধনীতে ১৯৭২-এর মূল অনুচ্ছেদ ১২ পুনঃস্থাপিত হয়)।",
    "13": "তিন ধরনের মালিকানা: ১. রাষ্ট্রীয় ২. সমবায়ী ৩. ব্যক্তিগত।",
    "14": "কৃষক, শ্রমিক ও অনগ্রসর জনগোষ্ঠীকে সকল শোষণ থেকে মুক্তির অঙ্গীকার।",
    "15": "৫টি মৌলিক চাহিদা (অন্ন, বস্ত্র, আশ্রয়, শিক্ষা, চিকিৎসা) + সামাজিক নিরাপত্তা — তবে এগুলো মৌলিক অধিকার নয়, রাষ্ট্রপরিচালনার মূলনীতি!",
    "16": "নগর ও গ্রামের বৈষম্য দূরীকরণ, গ্রামীণ বৈদ্যুতিকরণ ও কৃষি বিপ্লব।",
    "17": "অবৈতনিক ও বাধ্যতামূলক শিক্ষা — প্রাথমিক শিক্ষাকে সংবিধানের ১৭ অনুচ্ছেদ অনুযায়ী বাধ্যতামূলক করা হয়েছে।",
    "18": "জনস্বাস্থ্য ও নৈতিকতা: মদ, মাদক, জুয়া ও গণিকাবৃত্তি নিরোধের সাংবিধানিক নির্দেশনা।",
    "18A": "বিসিএস ফেভারিট (১৫শ সংশোধনী, ২০১১)! পরিবেশ, জলাভূমি, বন, বন্যপ্রাণী ও জীববৈচিত্র্য সংরক্ষণ — ভূগোল ও বাংলাদেশ উভয়েই আসে!",
    "19": "সুযোগের সমতা; ১৫শ সংশোধনীতে ১৯(৩) যুক্ত করে জাতীয় জীবনের সর্বস্তরে নারীর সমান অংশগ্রহণ যোগ করা হয়।",
    "20": "কর্ম অধিকার ও কর্তব্য; মার্কসীয় নীতি 'যোগ্যতা অনুসারে কর্ম, কর্ম অনুযায়ী পারিশ্রমিক'।",
    "21": "২১(১) নাগরিকের কর্তব্য, ২১(২) সরকারি কর্মচারীদের জনসেবার কর্তব্য — বিসিএস নৈতিকতা ও বাংলাদেশ দুই জায়গাতেই আসে!",
    "22": "অতি গুরুত্বপূর্ণ! নির্বাহী বিভাগ থেকে বিচার বিভাগ পৃথকীকরণ (১ নভেম্বর ২০০৭ কার্যকর হয়)।",
    "23": "জাতীয় সংস্কৃতি, ভাষা ও সাহিত্য সংরক্ষণ।",
    "23A": "১৫শ সংশোধনী (২০১১) দ্বারা যুক্ত — উপজাতি, ক্ষুদ্র জাতিসত্তা, নৃগোষ্ঠী ও সম্প্রদায়ের নিজস্ব সংস্কৃতি ও ঐতিহ্য সংরক্ষণ।",
    "25": "বাংলাদেশের পররাষ্ট্রনীতির সাংবিধানিক ভিত্তি: 'সবার সাথে বন্ধুত্ব, কারো সাথে বৈরিতা নয়' দর্শনের প্রতিফলন।",
    "26": "মৌলিক অধিকারের রক্ষাকবচ — ৩য় ভাগের (অনুচ্ছেদ ২৬–৪৭ক) বিপরীতে কোনো আইন করা যাবে না।",
    "27": "সর্বাধিক রিপিট! আইনের দৃষ্টিতে সমতা (Equality before law)।",
    "28": "২৮(১) ধর্ম-বর্ণ-লিঙ্গ বৈষম্য নিষিদ্ধ; ২৮(২) রাষ্ট্র ও গণজীবনের সর্বস্তরে নারী-পুরুষের সমান অধিকার; ২৮(৪) নারী-শিশু-অনগ্রসরদের বিশেষ বিধান।",
    "29": "সরকারি চাকরিতে সুযোগের সমতা — বিসিএস/সরকারি নিয়োগ ও কোটা সংক্রান্ত সাংবিধানিক অনুচ্ছেদ।",
    "31": "আইনের আশ্রয় লাভের অধিকার — বাংলাদেশের নাগরিক ও অবস্থানরত যেকোনো ব্যক্তির জন্য প্রযোজ্য।",
    "32": "জীবন ও ব্যক্তি-স্বাধীনতার অধিকার (Right to life & personal liberty)।",
    "33": "বিসিএস সুপার ফেভারিট! গ্রেপ্তারের ২৪ ঘণ্টার মধ্যে নিকটতম ম্যাজিস্ট্রেটের সামনে হাজির করা বাধ্যতামূলক (৩৩/২); নিবর্তনমূলক আটক সর্বোচ্চ ৬ মাস (৩৩/৪)।",
    "34": "জবরদস্তি-শ্রম (Forced Labour) নিষিদ্ধ।",
    "35": "ফৌজদারি বিচারের সুরক্ষা: এক অপরাধে দুবার দণ্ড নয় (Double Jeopardy) ও নির্যাতন নিষিদ্ধ।",
    "36": "চলাফেরার স্বাধীনতা (Freedom of movement) — ৩৬–৪০ ধারাবাহিকভাবে ছন্দে মুখস্থ রাখুন।",
    "37": "সমাবেশের স্বাধীনতা (শান্তিপূর্ণ ও নিরস্ত্রভাবে)।",
    "38": "সংগঠন ও সমিতি গঠনের স্বাধীনতা (Freedom of Association) — সাম্প্রদায়িক ও জঙ্গি সংগঠন নিষিদ্ধ।",
    "39": "অতি গুরুত্বপূর্ণ! ৩৯(১) চিন্তা ও বিবেকের স্বাধীনতা; ৩৯(২) বাক্-স্বাধীনতা ও সংবাদক্ষেত্রের স্বাধীনতা।",
    "40": "পেশা বা বৃত্তির স্বাধীনতা।",
    "41": "ধর্মীয় স্বাধীনতা (ধর্ম অবলম্বন, পালন ও প্রচারের অধিকার)।",
    "42": "সম্পত্তির অধিকার (মৌলিক অধিকার হিসেবে স্বীকৃত)।",
    "43": "গৃহ ও যোগাযোগের গোপনীয়তার অধিকার (Privacy of home & correspondence)।",
    "44": "অতি গুরুত্বপূর্ণ! মৌলিক অধিকার বলবৎ করার অধিকার নিজেই একটি মৌলিক অধিকার — অনুচ্ছেদ ৪৪(১) অনুযায়ী হাইকোর্টে (অনুচ্ছেদ ১০২) রিট করা যায়।",
    "48": "রাষ্ট্রপতি রাষ্ট্রের প্রধান; ৪৮(৩) অনুযায়ী কেবল প্রধানমন্ত্রী ও প্রধান বিচারপতি নিয়োগ ছাড়া সব কাজে প্রধানমন্ত্রীর পরামর্শে কাজ করেন।",
    "49": "রাষ্ট্রপতির ক্ষমা প্রদর্শনের বিশেষাধিকার (Prerogative of mercy)।",
    "55": "মন্ত্রিসভা যৌথভাবে সংসদের নিকট দায়ী (৫৫/৩); প্রজাতন্ত্রের নির্বাহী ক্ষমতা প্রধানমন্ত্রীর কর্তৃত্বে প্রযুক্ত।",
    "56": "টেকনোক্র্যাট মন্ত্রী কোটা: মোট মন্ত্রীর সর্বোচ্চ ১/১০ অংশ সংসদের বাইরে থেকে নিয়োগ করা যাবে।",
    "59": "স্থানীয় শাসন — প্রশাসনিক একাংশে নির্বাচিত প্রতিনিধিদের মাধ্যমে স্থানীয় সরকার পরিচালিত হবে।",
    "61": "প্রতিরক্ষা কর্মবিভাগসমূহের সর্বাধিনায়কতা রাষ্ট্রপতির ওপর ন্যস্ত।",
    "64": "অ্যাটর্নি-জেনারেল রাষ্ট্রের প্রধান আইন কর্মকর্তা; রাষ্ট্রপতি নিয়োগ দেন (৬৪ অনুচ্ছেদ)।",
    "65": "এককক্ষবিশিষ্ট জাতীয় সংসদ: ৩০০ সাধারণ + ৫০ সংরক্ষিত নারী আসন (সপ্তদশ সংশোধনীতে নারী আসন আরও ২৫ বছর বাড়ানো হয়)।",
    "70": "সর্বাধিক রিপিট! ফ্লোর ক্রসিং (Floor Crossing) বিরোধী বিধান — দল থেকে পদত্যাগ বা সংসদে নিজ দলের বিপক্ষে ভোট দিলে সংসদ-সদস্যপদ শূন্য হয়!",
    "72": "সংসদের দুই অধিবেশনের মাঝে সর্বোচ্চ বিরতি ৬০ দিন; মেয়াদ প্রথম বৈঠক থেকে ৫ বছর।",
    "74": "স্পিকার ও ডেপুটি স্পিকার নির্বাচন — ট্র্যাপ: রাষ্ট্রপতি অনুপস্থিত থাকলে স্পিকার দায়িত্ব নেন (অনুচ্ছেদ ৫৪)।",
    "77": "বিসিএস সুপার ফেভারিট! ন্যায়পাল (Ombudsman) পদ প্রতিষ্ঠার বিধান; ন্যায়পাল আইন পাস হয় ১৯৮০ সালে।",
    "81": "অর্থবিল (Money Bill) — কোনো বিল অর্থবিল কি না তা চূড়ান্ত করেন স্পিকার (৮১/৩)।",
    "87": "সংবিধানে 'বাজেট' শব্দটি নেই; এর পরিবর্তে ৮৭ অনুচ্ছেদে 'বার্ষিক আর্থিক বিবৃতি' (Annual Financial Statement) বলা হয়েছে!",
    "93": "রাষ্ট্রপতির অধ্যাদেশ (Ordinance) প্রণয়ন ক্ষমতা — পরবর্তী অধিবেশনের প্রথম বৈঠকের ৩০ দিনের মধ্যে অনুমোদিত না হলে বাতিল।",
    "94": "সুপ্রিম কোর্ট = আপিল বিভাগ + হাইকোর্ট বিভাগ (৯৪/১); বিচারকদের স্বাধীনতা (৯৪/৪)।",
    "102": "সর্বাধিক গুরুত্বপূর্ণ! মৌলিক অধিকার রক্ষায় হাইকোর্ট বিভাগের রিট (Writ) এখতিয়ার।",
    "116A": "অধস্তন বিচার বিভাগীয় কর্মকর্তা ও ম্যাজিস্ট্রেটদের বিচারকার্যে স্বাধীনতার সাংবিধানিক নিশ্চয়তা (অনুচ্ছেদ ২২-এর সাথে মিলিয়ে পড়ুন)।",
    "117": "প্রশাসনিক ট্রাইব্যুনাল (Administrative Tribunals) — সরকারি কর্মচারীদের চাকরি সংক্রান্ত বিরোধ নিষ্পত্তি।",
    "118": "নির্বাচন কমিশন (EC) প্রতিষ্ঠা: সিইসি + অনধিক ৪ জন কমিশনার; মেয়াদ ৫ বছর।",
    "119": "নির্বাচন কমিশনের দায়িত্ব — ভোটার তালিকা, আসন সীমানা নির্ধারণ ও নির্বাচন পরিচালনা।",
    "127": "মহা হিসাব-নিরীক্ষক ও নিয়ন্ত্রক (CAG) পদের প্রতিষ্ঠা — রাষ্ট্রপতি নিয়োগ করেন।",
    "137": "বিসিএস পরীক্ষার্থীর অবশ্যপাঠ্য! সরকারি কর্ম কমিশন (PSC) প্রতিষ্ঠা অনুচ্ছেদ ১৩৭ (গঠন ও মেয়াদ ১৩৮–১৪০)।",
    "141A": "জরুরি অবস্থা ঘোষণা (২য় সংশোধনী, ১৯৭৩ দ্বারা যুক্ত); সংসদের অনুমোদন ছাড়া সর্বোচ্চ ১২০ দিন কার্যকর থাকে।",
    "142": "সংবিধানের ১০ম ভাগের একমাত্র অনুচ্ছেদ! সংবিধান সংশোধনে মোট সংসদ-সদস্যের ২/৩ (দুই-তৃতীয়াংশ) ভোট এবং ৭ দিনের মধ্যে রাষ্ট্রপতির সম্মতি প্রয়োজন।",
    "145A": "আন্তর্জাতিক চুক্তি সংসদে পেশ করার সাংবিধানিক বিধান (জাতীয় নিরাপত্তাসংশ্লিষ্ট চুক্তি গোপন বৈঠকে পেশ হয়)।",
    "148": "সাংবিধানিক পদাধিকারীদের শপথ ও তৃতীয় তফসিল (রাষ্ট্রপতিকে শপথ পড়ান স্পিকার; প্রধানমন্ত্রীকে রাষ্ট্রপতি)।",
    "150": "১৫শ সংশোধনীতে যুক্ত ৫ম (৭ মার্চের ভাষণ), ৬ষ্ঠ (২৬ মার্চের স্বাধীনতার ঘোষণা) ও ৭ম তফসিল (১০ এপ্রিলের স্বাধীনতার ঘোষণাপত্র) সংক্রান্ত অনুচ্ছেদ।",
}


def normalize_nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text or "")


def normalize_constitution_part(raw_part: str, article_no: str) -> str:
    cleaned = re.sub(r"\s+", " ", (raw_part or "").strip())
    for rx, canonical in CANONICAL_PARTS:
        if rx.search(cleaned):
            return canonical
    # Safe numeric fallback
    num = int("".join(ch for ch in article_no if ch.isdigit()) or "0")
    if num <= 7:
        return "Part I: The Republic"
    if num <= 25:
        return "Part II: Fundamental Principles of State Policy"
    if num <= 47:
        return "Part III: Fundamental Rights"
    if num <= 64:
        return "Part IV: The Executive"
    if num <= 93:
        return "Part V: The Legislature"
    if num <= 117:
        return "Part VI: The Judiciary"
    if num <= 126:
        return "Part VII: Elections"
    if num <= 132:
        return "Part VIII: The Comptroller and Auditor-General"
    if num <= 141 and not article_no.upper().startswith("141"):
        return "Part IX: The Services of Bangladesh"
    if article_no.upper().startswith("141"):
        return "Part IXA: Emergency Provisions"
    if num == 142:
        return "Part X: Amendment of the Constitution"
    return "Part XI: Miscellaneous"


def article_sort_key(art_no: str) -> tuple[int, str]:
    m = re.match(r"^(\d+)([A-Za-z]*)$", art_no.strip())
    if not m:
        return (9999, art_no)
    return (int(m.group(1)), m.group(2).upper())


def compile_constitution(out_dir: Path) -> list[dict[str, Any]]:
    raw_official = json.loads(CONSTITUTION_OFFICIAL_PATH.read_text(encoding="utf-8"))
    kb_by_art: dict[str, dict[str, Any]] = {}
    if CONSTITUTION_KB_PATH.exists():
        kb_data = json.loads(CONSTITUTION_KB_PATH.read_text(encoding="utf-8"))
        for fact in kb_data.get("facts", []):
            art_no = str(fact.get("article_no") or "").strip()
            if art_no:
                kb_by_art[art_no] = fact

    merged_raw: dict[str, dict[str, Any]] = {}
    for raw in raw_official.get("articles", []):
        art_no = str(raw["article_no"]).strip()
        merged_raw[art_no] = raw

    for supp in SUPPLEMENTAL_CONSTITUTION_ARTICLES:
        art_no = supp["article_no"].strip()
        if art_no not in merged_raw:
            merged_raw[art_no] = supp

    articles_out: list[dict[str, Any]] = []
    for art_no in sorted(merged_raw.keys(), key=article_sort_key):
        raw = merged_raw[art_no]
        part = normalize_constitution_part(raw.get("part", ""), art_no)
        title = re.sub(r"\s+", " ", (raw.get("title") or "").strip())
        text_en = re.sub(r"\s+", " ", (raw.get("text") or "").strip())
        if not text_en and art_no in kb_by_art:
            text_en = re.sub(r"\s+", " ", (kb_by_art[art_no].get("fact") or "").strip())

        summary_bn = CONSTITUTION_SUMMARY_BN.get(art_no)
        if not summary_bn:
            # Safe Bangla fallback if an unexpected article ever appears
            summary_bn = f"বাংলাদেশের সংবিধানের {art_no} নং অনুচ্ছেদ ({title}): সাংবিধানিক বিধানাবলি।"

        is_high_yield = art_no in HIGH_YIELD_BCS_NOTES
        entry: dict[str, Any] = {
            "articleNo": art_no,
            "part": part,
            "title": title,
            "textEn": text_en,
            "summaryBn": summary_bn,
            "isHighYield": is_high_yield,
        }
        if is_high_yield:
            entry["bcsNotes"] = HIGH_YIELD_BCS_NOTES[art_no]
        articles_out.append(entry)

    out_path = out_dir / "constitution.json"
    out_path.write_text(
        json.dumps(articles_out, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return articles_out


# =============================================================================
# 2. 52ND BCS PREDICTED MCQS COMPILER (200 MCQS -> EXACT 151 ATOMIC TOPIC IDS)
# =============================================================================

# Supplemental high-precision patterns (NFC-normalized) to catch edge-case phrasing
EXTRA_TOPIC_PATTERNS: dict[str, tuple[str, ...]] = {
    "BL_BACHYO_UKTI": (r"বাংলা\s*ভাষার\s*প্রধান\s*দুটি\s*রূপ", r"সাধু\s*রীতি", r"চলিত\s*রীতি", r"লেখ্য\s*ও\s*কথ্য"),
    "BLIT_PRACHIN": (r"অন্ধকার\s*যুগ", r"তুর্কি\s*শাসন", r"১২০১\s*[-–]\s*১৩৫০"),
    "BLIT_MANGAL_ROMANTIC": (r"প্রথম\s*নারীকবি", r"চন্দ্রাবতী"),
    "BLIT_LIBERATION_LIT": (r"আমার\s*ভাইয়ের\s*রক্তে\s*রাঙানো", r"একুশে\s*ফেব্রুয়ারি", r"আলতাফ\s*মাহমুদ", r"আবদুল\s*গাফ্ফার"),
    "EL_CORRECTION": (r"correct\s+expression", r"translation\s+of", r"appropriate\s+english\s+translation"),
    "EL_TENSE_SVA": (r"complete\s+the\s+sentence", r"is\s+properly"),
    "BD_HIST_ANCIENT": (r"হলুদ\s*বিহার", r"বৌদ্ধ\s*বিহার", r"সালবন\s*বিহার", r"কান্তজিউ"),
    "BD_CULTURE_SPORT": (r"ঝরনা", r"জলপ্রপাত", r"শুভলং", r"মাধবকুণ্ড", r"জাতীয়\s*উদ্যান"),
    "BD_GOVT_PARL": (r"জুলাই.*শহিদ", r"অন্তর্বর্তীকালীন\s*সরকার", r"সংস্কার\s*কমিশন"),
    "INT_UN": (r"\bICAO\b", r"\bIMO\b", r"\bWMO\b", r"\bWIPO\b", r"\bUPU\b", r"\bITU\b", r"\bUNIDO\b", r"\bUNWTO\b"),
    "INT_TREATIES": (r"পরমাণু\s*অস্ত্রধারী", r"পারমাণবিক\s*শক্তিধর"),
    "INT_CAPITAL_CURRENCY": (r"হাজার\s*হ্রদের\s*দেশ", r"অ্যাডামস\s*পিক", r"নিশীথ\s*সূর্যের\s*দেশ", r"সোনালী\s*প্যাগোডার"),
    "GEO_ATMOS_CLIMATE": (r"\bIPCC\b", r"\bCOP\b", r"তাপমাত্রা\s*বৃদ্ধি", r"জলবায়ু\s*সম্মেলন"),
    "SCI_CHEM_ACID": (r"অম্লীকরণ", r"acidification", r"কার্বনিক"),
    "ICT_CPU_MEM": (r"প্রসেসর", r"ক্লক", r"হার্জ", r"গিগাহার্জ", r"\bGHz\b", r"\bMHz\b"),
    "ICT_NET_TOP": (r"তথ্য\s*আদান[-\s]*প্রদান", r"ডেটা\s*কমিউনিকেশন", r"নেটওয়ার্কিং"),
    "MA_VERBAL_SPELL": (r"::", r"অন্যদের\s*চেয়ে\s*আলাদা", r"ভিন্নটি\s*কোনটি", r"কোনটি\s*আলাদা"),
    "MA_CODING_ALPHA": (r"'[A-Z]{3,}'.*'[A-Z]{3,}'", r"কে\s*'[A-Z]+'\s*লেখা\s*হয়"),
    "MA_LOGIC_PUZZLE": (r"আয়তক্ষেত্রের\s*দৈর্ঘ্য.*বৃদ্ধি", r"শতকরা.*হ্রাস"),
}

# Exact fallback mapping from the 67 macro topic_ids in 52nd_bcs_predicted_200q_exam.json
# to valid atomic topicIds in meta.json
MACRO_TO_ATOMIC_FALLBACK: dict[str, str] = {
    "BLANG_PAD_KARAK": "BL_PAD",
    "BLANG_PHONETICS": "BL_DHWANI_BORNO",
    "BLANG_PRATYAY_UPASARGA": "BL_PRATYAY",
    "BLANG_SAMAS": "BL_SAMAS",
    "BLANG_SANDHI": "BL_SANDHI",
    "BLANG_SPELLING": "BL_BANAN",
    "BLANG_SYNTAX_VOICE": "BL_BAKKA_PROKORON",
    "BLANG_VOCAB_IDIOM": "BL_BAGDHARA",
    "BLANG_WORD_ORIGIN": "BL_SHABDO_UTSO",
    "BLIT_ANCIENT": "BLIT_PRACHIN",
    "BLIT_JOURNALS_QUOTES": "BLIT_CHODDONAM_QUOTES",
    "BLIT_MEDIEVAL": "BLIT_MANGAL_ROMANTIC",
    "BLIT_MODERN_AUTHORS": "BLIT_BD_AUTHORS",
    "BLIT_NAZRUL": "BLIT_NAZRUL",
    "BLIT_RABINDRANATH": "BLIT_RABINDRA",
    "BLIT_RENAISSANCE_19C": "BLIT_MADHU_BANKIM_MIR",
    "BD_AGRICULTURE_RESOURCES": "BD_AGRI",
    "BD_ANCIENT_MEDIEVAL_HISTORY": "BD_HIST_ANCIENT",
    "BD_CONSTITUTION": "BD_CONSTITUTION_T",
    "BD_DEMOGRAPHY_ETHNIC_CULTURE": "BD_CULTURE_SPORT",
    "BD_ECONOMY_BUDGET": "BD_BUDGET_ECON",
    "BD_LANGUAGE_MOVEMENT_1952_1970": "BD_HIST_52_70",
    "BD_LIBERATION_WAR_1971": "BD_LIBERATION_71",
    "BD_POLITICAL_ADMIN": "BD_GOVT_PARL",
    "ICT_HARDWARE_ARCH": "ICT_CPU_MEM",
    "ICT_NETWORK_INTERNET": "ICT_NET_TOP",
    "ICT_NUMBER_LOGIC": "ICT_NUM_SYS",
    "ICT_SECURITY_CLOUD_AI": "ICT_SEC_CLOUD_AI",
    "ICT_SOFTWARE_OS_DB": "ICT_OS_SW",
    "ELANG_CLAUSES_SYNTAX": "EL_CLAUSES_TRANS",
    "ELANG_IDIOMS_PHRASES": "EL_IDIOMS",
    "ELANG_PARTS_OF_SPEECH": "EL_NOUN_DET",
    "ELANG_PREPOSITION": "EL_PREPOSITION",
    "ELANG_TENSE_RIGHT_FORM": "EL_TENSE_SVA",
    "ELANG_VOCABULARY": "EL_SYNONYM",
    "ELANG_VOICE_NARRATION": "EL_VOICE",
    "ELIT_LITERARY_TERMS": "ELIT_TERMS",
    "ELIT_MODERN_POSTMODERN": "ELIT_MODERN_P",
    "ELIT_NEOCLASSICAL": "ELIT_NEOCLASS",
    "ELIT_OLD_MIDDLE_RENAISSANCE": "ELIT_RENAISS",
    "ELIT_ROMANTIC": "ELIT_ROMANTIC_P",
    "ELIT_SHAKESPEARE": "ELIT_SHAKES",
    "ELIT_VICTORIAN": "ELIT_VICTORIAN_P",
    "ETH_CONCEPTS_THEORY": "ETH_VALUES",
    "ETH_GOOD_GOVERNANCE": "ETH_GOVERNANCE",
    "ETH_PUBLIC_ADMIN_RIGHTS": "ETH_ADMIN_RIGHTS",
    "SCI_BIOLOGY_HUMAN": "SCI_BIO_HUMAN",
    "SCI_CHEMISTRY": "SCI_CHEM_ELEM",
    "SCI_PHYSICS": "SCI_MECH_MEAS",
    "GEO_BD_PHYSICAL": "GEO_BD_LOC",
    "GEO_ENVIRONMENT_DISASTER": "GEO_DISASTER",
    "GEO_WORLD_PHYSICAL": "GEO_WORLD",
    "INT_CURRENT_AWARDS_SPORTS": "INT_CURRENT",
    "INT_HISTORY_GEOPOLITICS": "INT_GEOPOLITICS",
    "INT_REGIONAL_ORGS": "INT_REGIONAL",
    "INT_TREATIES_DIPLOMACY": "INT_TREATIES",
    "INT_UN_SYSTEM": "INT_UN",
    "MATH_ALGEBRA_EQUATION": "M_EQUATION",
    "MATH_ARITHMETIC_NUMBER": "M_REAL_PRIME",
    "MATH_GEOMETRY_TRIG": "M_TRIANGLE",
    "MATH_INDICES_LOG_SERIES": "M_SERIES",
    "MATH_PERCENT_PROFIT_INTEREST": "M_PERCENT",
    "MATH_SET_PERM_PROB": "M_SET_FUNC",
    "MA_CLOCK_CALENDAR_DIRECTION": "MA_CLOCK",
    "MA_SERIES_CODING_LOGIC": "MA_LOGIC_PUZZLE",
    "MA_VERBAL_ANALOGY_SPELL": "MA_VERBAL_SPELL",
    "MA_VISUAL_SPATIAL_MECHANICAL": "MA_SPATIAL_MECH",
}

MATH_DETECTION_RX = re.compile(
    r"(\\\(|\\\[|\$\$|\\frac|\\sqrt|\\log|\\sin|\\cos|\\tan|[≤≥≠×÷√π°]|\^[0-9{])"
)


def compile_predicted_52nd(
    out_dir: Path,
    valid_topics_by_subject: dict[str, list[str]],
    clf: IndividualSubTopicClassifier,
) -> list[dict[str, Any]]:
    raw_pred = json.loads(PREDICTED_52_PATH.read_text(encoding="utf-8"))
    extra_compiled: dict[str, list[re.Pattern[str]]] = {
        tid: [re.compile(normalize_nfc(p), flags=re.IGNORECASE) for p in pats]
        for tid, pats in EXTRA_TOPIC_PATTERNS.items()
    }
    nfc_compiled: dict[str, list[re.Pattern[str]]] = {
        spec.sub_id: [re.compile(normalize_nfc(p), flags=re.IGNORECASE) for p in spec.patterns]
        for spec in SUBTOPIC_SPECS
    }

    out_mcqs: list[dict[str, Any]] = []
    method_counts: Counter[str] = Counter()

    for q in raw_pred.get("questions", []):
        q_num = int(q["question_number"])
        subj = str(q["subject_slug"]).strip()
        valid_tids = valid_topics_by_subject.get(subj, [])
        if not valid_tids:
            raise ValueError(f"Unknown subject_slug in 52nd predicted Q#{q_num}: {subj}")
        valid_tid_set = set(valid_tids)

        q_txt = normalize_nfc(str(q.get("question") or "").strip())
        ans_txt = normalize_nfc(str(q.get("correct_answer_text") or "").strip())
        exp_txt = normalize_nfc(str(q.get("explanation") or "").strip())

        # Layer 1: High-precision NFC Regex classification within subject_slug
        best_tid: str | None = None
        best_score = 0.0
        for tid in valid_tids:
            sc = 0.0
            for rx in nfc_compiled.get(tid, []):
                if rx.search(q_txt):
                    sc += 3.0
                if ans_txt and rx.search(ans_txt):
                    sc += 1.5
                if exp_txt and rx.search(exp_txt[:600]):
                    sc += 1.0
            for rx in extra_compiled.get(tid, []):
                if rx.search(q_txt):
                    sc += 3.5
                if ans_txt and rx.search(ans_txt):
                    sc += 1.5
                if exp_txt and rx.search(exp_txt[:400]):
                    sc += 1.0
            if sc > best_score:
                best_score = sc
                best_tid = tid

        if best_tid is not None and best_score >= 1.5:
            mapped_tid = best_tid
            method_counts["regex"] += 1
        else:
            # Layer 2: Verified Macro-to-Atomic fallback map
            macro_tid = str(q.get("topic_id") or "").strip()
            candidate = MACRO_TO_ATOMIC_FALLBACK.get(macro_tid)
            if candidate and candidate in valid_tid_set:
                mapped_tid = candidate
                method_counts["macro_fallback"] += 1
            else:
                # Layer 3: Safe subject default (first topic in meta.json)
                mapped_tid = valid_tids[0]
                method_counts["subject_default"] += 1

        # Normalize options dict -> [{ label, text }, ...]
        raw_opts = q.get("options")
        options_list: list[dict[str, str]] = []
        if isinstance(raw_opts, dict):
            ordered_keys = [k for k in ("A", "B", "C", "D") if k in raw_opts]
            for k in raw_opts:
                if k not in ordered_keys:
                    ordered_keys.append(k)
            for k in ordered_keys:
                options_list.append({"label": str(k).strip(), "text": str(raw_opts[k]).strip()})
        elif isinstance(raw_opts, list):
            for o in raw_opts:
                options_list.append({"label": str(o["label"]).strip(), "text": str(o["text"]).strip()})

        correct_opt = str(q.get("correct_option") or "").strip()
        opt_labels = {o["label"] for o in options_list}
        if correct_opt not in opt_labels:
            # Try case-insensitive match
            for lbl in opt_labels:
                if lbl.upper() == correct_opt.upper():
                    correct_opt = lbl
                    break

        has_math = bool(
            subj == "MATHEMATICAL-REASONING"
            or MATH_DETECTION_RX.search(q_txt)
            or MATH_DETECTION_RX.search(exp_txt)
        )

        mcq_obj: dict[str, Any] = {
            "uid": f"PRED52_{q_num:03d}",
            "topicId": mapped_tid,
            "subjectSlug": subj,
            "sourceLabel": "৫২তম বিসিএস প্রেডিক্টেড",
            "question": q_txt,
            "options": options_list,
            "correctOption": correct_opt,
            "explanation": exp_txt,
        }
        if has_math:
            mcq_obj["hasMath"] = True
        out_mcqs.append(mcq_obj)

    out_path = out_dir / "predicted_52nd.json"
    out_path.write_text(
        json.dumps(out_mcqs, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(
        f"[Predicted 52nd] Compiled {len(out_mcqs)} MCQs -> {out_path.name} "
        f"(regex={method_counts['regex']}, macro_fallback={method_counts['macro_fallback']}, "
        f"subject_default={method_counts['subject_default']})"
    )
    return out_mcqs


# =============================================================================
# 3. NCTB DIRECT-HIT EXCERPT GROUNDING ENGINE (15,529 CHUNKS -> TOP 2-3 / TOPIC)
# =============================================================================

ALLOWED_ACRONYMS: set[str] = {
    "DNA", "RNA", "ATP", "RBC", "WBC", "GDP", "GNP", "SDG", "MDG", "LDC", "VAT", "NBR", "ADP",
    "EPZ", "BEZA", "BSEC", "DSE", "BDT", "USD", "UN", "UNO", "UNESCO", "UNICEF", "WHO", "UNHCR",
    "UNDP", "UNEP", "FAO", "ILO", "IAEA", "ICJ", "WTO", "IMF", "WB", "ADB", "AIIB", "IDB", "IBRD",
    "IDA", "IFC", "SAARC", "BIMSTEC", "ASEAN", "OIC", "EU", "NATO", "BRICS", "OPEC", "NAM", "QUAD",
    "AUKUS", "COP", "IPCC", "UNFCCC", "NPT", "CTBT", "START", "UNCLOS", "CEDAW", "HDI", "CPI",
    "CPU", "ALU", "RAM", "ROM", "EPROM", "EEPROM", "SSD", "HDD", "BIOS", "OS", "DOS", "GUI", "CLI",
    "USB", "LED", "LCD", "CRT", "OMR", "OCR", "MICR", "ASCII", "BCD", "EBCDIC", "UTF", "URL", "WWW",
    "HTTP", "HTTPS", "FTP", "SMTP", "POP", "IMAP", "DNS", "TCP", "UDP", "IP", "MAC", "OSI", "LAN",
    "MAN", "WAN", "PAN", "NIC", "ISP", "GSM", "CDMA", "SIM", "SMS", "GPS", "GIS", "VPN", "SQL",
    "DBMS", "RDBMS", "DDL", "DML", "DCL", "HTML", "CSS", "XML", "PHP", "API", "AI", "ML", "VR",
    "AR", "IOT", "SAAS", "PAAS", "IAAS", "VLSI", "ULSI", "NAND", "NOR", "XOR", "XNOR", "AND", "OR",
    "NOT", "HIV", "AIDS", "BCG", "ORS", "DPT", "ECG", "MRI", "CT", "PH", "SI", "CGS", "MKS", "FPS",
    "CNG", "LPG", "CFC", "DDT", "PVC", "PET", "CO", "NO", "SO", "HCL", "NACL", "NAOH", "BRRI",
    "BARI", "BINA", "BADC", "SPARRSO", "BPSC", "BCS", "NCTB", "HSC", "SSC", "GMT", "UTC", "NGO",
    "BJS", "NIS", "ACC", "CAG", "PSC", "EC", "MP", "PM",
}

JUNK_CHUNK_RX = re.compile(
    r"(সূচিপত্র|ফর্মা-\s*[০-৯0-9]|বহুনির্বাচনি\s*প্রশ্ন|সৃজনশীল\s*প্রশ্ন|নমুনা\s*প্রশ্ন|"
    r"কর্ম-?অনুশীলন|অনুশীলনী|একক\s*কাজ|দলীয়\s*কাজ|বাড়ির\s*কাজ|জোড়ায়\s*কাজ|"
    r"পাঠের\s*উদ্দেশ্য|এ\s*অধ্যায়\s*শেষে|অধ্যায়\s*শেষে\s*শিক্ষার্থীরা|শিখনফল|"
    r"ব্যাখ্যা\s*করতে\s*পারবে|নির্ণয়\s*করতে\s*পারবে|বিশ্লেষণ\s*করতে\s*পারবে|বর্ণনা\s*করতে\s*পারবে|"
    r"তোমার\s*পছন্দমতো|উদ্ধৃতাংশে|মোটা\s*দাগ\s*দেয়া|বাক্য\s*লেখো|শব্দ\s*বের\s*করো|তালিকা\s*তৈরি\s*করো|"
    r"after\s+we\s+have\s+studied|pair\s+work|group\s+work|tick\s+the\s+correct|"
    r"fill\s+in\s+the\s+blanks|match\s+the\s+column|choose\s+the\s+best\s+answer|"
    r"read\s+the\s+following|try\s+and\s+make\s+sentences|rewrite\s+the|complete\s+the\s+sentences|"
    r"learning\s+outcomes|activity\s+\d|exercise\s+\d|now\s+discuss\s+in\s+pairs|"
    r"নিচের\s*কোনটি\s*ঠিক|নিচের\s*কোনটি\s*সঠিক|উদ্দীপকটি\s*পড়)",
    re.IGNORECASE,
)

# Topic-specific NCTB override patterns where a generic subtopic_taxonomy pattern can false-match
NCTB_TOPIC_PATTERNS_OVERRIDE: dict[str, tuple[str, ...]] = {
    "ICT_ARCH_GEN": (
        r"কম্পিউটারের\s*প্রজন্ম", r"প্রথম\s*প্রজন্ম", r"দ্বিতীয়\s*প্রজন্ম", r"তৃতীয়\s*প্রজন্ম",
        r"চতুর্থ\s*প্রজন্ম", r"পঞ্চম\s*প্রজন্ম", r"অ্যাবাকাস", r"চার্লস\s*ব্যাবেজ", r"ব্যাবেজ",
        r"অ্যাডা\s*লাভলেস", r"ভন\s*নিউম্যান", r"সুপার\s*কম্পিউটার", r"মেইনফ্রেম",
        r"মাইক্রোকম্পিউটার", r"ভ্যাকুয়াম\s*টিউব", r"ট্রানজিস্টর", r"মাইক্রোপ্রসেসর",
    ),
}

TOC_DENSITY_RX = re.compile(r"[০-৯0-9]{1,3}\s*[-–]\s*[০-৯0-9]{1,3}")
TOC_ITEM_RX = re.compile(r"(?:^|\s)[০-৯0-9]+\.[০-৯0-9]+\s+")
STRAY_LATIN_TOKEN_RX = re.compile(r"\b[A-Za-z]{2,}\b")
RUNNING_HEADER_RX = re.compile(
    r"(?:ফর্মা-\s*[০-৯0-9]+,\s*[^\s]+,\s*শ্রেণি-\s*[^\s]+|শ্রেণি\s*[-–:]\s*[৮৯১০]+|"
    r"বাংলাদেশ\s*ও\s*বিশ্বপরিচয়\s*[০-৯0-9]+|তথ্য\s*ও\s*যোগাযোগ\s*প্রযুক্তি\s*[০-৯0-9]+)",
    re.IGNORECASE,
)

INFORMATIVE_BN_RX = re.compile(
    r"(বলে|বলা\s*হয়|হলো|হয়েছে|সালের?|অধ্যায়|নিয়ম|সূত্র|উদাহরণ|বিশিষ্ট|প্রকার|গঠিত|অবস্থিত|প্রধান|"
    r"সংজ্ঞা|পদ্ধতি|বৈশিষ্ট্য|উপাদান|প্রতীক|একক|বিভক্ত|অন্তর্গত|ব্যবহৃত)"
)
INFORMATIVE_EN_RX = re.compile(
    r"\b(is called|is used|refers to|means|consists of|example|rule|clause|tense|verb|noun|"
    r"pronoun|adjective|adverb|preposition|passive|active|conditional|sentence|voice|narration|"
    r"gerund|participle|infinitive|singular|plural|article|determiner)\b",
    re.IGNORECASE,
)

# Books eligible for high-confidence cross-subject NCTB hits for INTERNATIONAL-AFFAIRS
INTL_CROSS_BOOKS: set[str] = {
    "বাংলাদেশ ও বিশ্বপরিচয়",
    "বাংলাদেশের ইতিহাস ও বিশ্বসভ্যতা",
    "পৌরনীতি ও নাগরিকতা",
    "ভূগোল ও পরিবেশ",
}


def to_bn_digits(val: int | str) -> str:
    return str(val).translate(str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯"))


def clean_nctb_text(raw: str, is_english_book: bool) -> str:
    txt = normalize_nfc(raw)
    txt = RUNNING_HEADER_RX.sub(" ", txt)
    if not is_english_book:
        # In Bangla OCR, pipe `|` is very commonly misread dari `।`
        txt = re.sub(r"(?<=[\u0980-\u09FF])\s*\|\s*", "। ", txt)
        txt = txt.replace("৷", "।")
    txt = re.sub(r"[_~`^]+", " ", txt)
    txt = re.sub(r"\s+([।,?!;:])", r"\1", txt)
    txt = re.sub(r"\s+", " ", txt).strip()
    return txt


def compute_cleanliness_score(txt: str, is_english_book: bool) -> float:
    if len(txt) < 110:
        return 0.0
    if JUNK_CHUNK_RX.search(txt):
        return 0.0
    if len(TOC_DENSITY_RX.findall(txt)) >= 2 or len(TOC_ITEM_RX.findall(txt)) >= 3:
        return 0.0
    # Reject MCQ option clusters inside prose
    if len(re.findall(r"(?:^|\s)[কখগঘ]\.\s", txt)) >= 2:
        return 0.0
    if len(re.findall(r"\b[abcd]\)\s", txt, re.IGNORECASE)) >= 2:
        return 0.0

    total_non_space = sum(1 for ch in txt if not ch.isspace())
    if total_non_space == 0:
        return 0.0

    bad_symbols = sum(1 for ch in txt if ch in "[]{}<>\\|@#*$€£¥©®™•▪▫■□◆◇★☆")
    if bad_symbols / total_non_space > 0.025:
        return 0.0

    if is_english_book:
        if "|" in txt or "8/" in txt or "7/" in txt:
            return 0.0
        bn_chars = sum(1 for ch in txt if "\u0980" <= ch <= "\u09FF")
        if bn_chars > 0:
            return 0.0  # Reject any Bangla OCR bleed in English books
        en_chars = sum(1 for ch in txt if ("a" <= ch.lower() <= "z"))
        ratio = en_chars / total_non_space
        if ratio < 0.74:
            return 0.0
        # Penalize excessive tiny 1-2 char nonsense tokens
        words = txt.split()
        weird_words = sum(
            1 for w in words
            if len(w) == 1 and w.lower() not in {"a", "i", "&"} and w.isalpha()
        )
        if words and weird_words / len(words) > 0.04:
            return 0.0
        score = min(1.0, ratio + 0.15) - (bad_symbols / total_non_space) * 5.0
        return max(0.0, score)

    # Bangla textbook cleanliness scoring
    if ">" in txt or "<" in txt:
        return 0.0
    bn_chars = sum(1 for ch in txt if "\u0980" <= ch <= "\u09FF")
    bn_ratio = bn_chars / total_non_space
    if bn_ratio < 0.76:
        return 0.0

    # Detect OCR gibberish Latin tokens inside Bangla prose (strict: zero non-acronym OCR noise!)
    latin_tokens = STRAY_LATIN_TOKEN_RX.findall(txt)
    bad_latin = 0.0
    for tok in latin_tokens:
        if tok.upper() in ALLOWED_ACRONYMS:
            continue
        # Reject ALL-CAPS non-acronyms (like FRG, ACF, DIT, CATR, AST, AAA, AT, GAS) & weird short lowercase OCR noise (aa, ven, ye)
        if tok.isupper() and len(tok) <= 6:
            bad_latin += 2.0
        elif len(tok) <= 4:
            bad_latin += 1.5
        else:
            bad_latin += 0.6
    if bad_latin >= 1.2:
        return 0.0

    # Isolated single Latin characters inside Bangla text (e.g. "a", "y", "e")
    single_latin = len(re.findall(r"(?:^|\s)[A-Za-z](?:\s|$|[.,])", txt))
    if single_latin >= 1:
        return 0.0

    # Excessive digit clutter (tables/TOC/indices)
    digits = sum(1 for ch in txt if ch.isdigit() or "\u09E6" <= ch <= "\u09EF")
    if digits / total_non_space > 0.16:
        return 0.0

    score = min(1.0, bn_ratio + 0.10) - bad_latin * 0.12 - (bad_symbols / total_non_space) * 6.0
    return max(0.0, score)


def extract_clean_excerpt(
    txt: str,
    topic_regexes: list[re.Pattern[str]],
    is_english_book: bool,
    min_len: int = 120,
    max_len: int = 420,
) -> str | None:
    """Extract the cleanest contiguous 1-3 complete sentences (120-420 chars) around top topic hits."""
    if is_english_book:
        raw_sents = re.split(r"(?<=[.!?])\s+", txt)
        valid_end = (".", "!", "?")
    else:
        raw_sents = re.split(r"(?<=[।?!])\s+", txt)
        valid_end = ("।", "?", "!")

    # Keep well-formed sentences (drop partial leading fragment if there are >= 2 sentences)
    sents = [s.strip() for s in raw_sents if len(s.strip()) >= 22]
    if len(sents) >= 3:
        # First chunk sentence often starts mid-sentence in sliding-window OCR; drop if clearly fragmented
        first = sents[0]
        if is_english_book and first and first[0].islower():
            sents = sents[1:]
        elif not is_english_book and not first.endswith(valid_end):
            sents = sents[1:]

    # Filter to sentences that end cleanly
    complete_sents = [s for s in sents if s.endswith(valid_end)]
    if not complete_sents:
        complete_sents = sents
    if not complete_sents:
        return None

    # Score each sentence for topic relevance
    sent_scores: list[float] = []
    for s in complete_sents:
        sc = 0.0
        for rx in topic_regexes:
            if rx.search(s):
                sc += 2.0
        if is_english_book:
            if INFORMATIVE_EN_RX.search(s):
                sc += 0.8
        else:
            if INFORMATIVE_BN_RX.search(s):
                sc += 0.8
        sent_scores.append(sc)

    # Find best contiguous window of sentences within [min_len, max_len]
    best_win: str | None = None
    best_win_score = -1.0
    n = len(complete_sents)
    for i in range(n):
        acc = ""
        acc_sc = 0.0
        for j in range(i, min(n, i + 4)):
            candidate = (acc + " " + complete_sents[j]).strip() if acc else complete_sents[j]
            acc_sc += sent_scores[j]
            if len(candidate) > max_len:
                break
            acc = candidate
            if len(acc) >= min_len:
                # Prefer target length ~180-340 chars
                len_bonus = 0.4 if 170 <= len(acc) <= 350 else 0.1
                # Slight bonus if starts cleanly (not mid-quote)
                total = acc_sc + len_bonus
                if total > best_win_score:
                    best_win_score = total
                    best_win = acc

    if best_win is None:
        # Fallback: take highest-scoring single sentence or prefix trimmed at clause boundary
        best_idx = max(range(n), key=lambda idx: sent_scores[idx])
        cand = complete_sents[best_idx]
        if len(cand) > max_len:
            cut = cand[: max_len - 1]
            for sep in ("।", ";", ",", "—", " "):
                pos = cut.rfind(sep)
                if pos >= min_len:
                    cand = cut[:pos].rstrip(" ,;—-") + ("।" if not is_english_book and sep == "।" else "…")
                    break
        if min_len <= len(cand) <= max_len:
            best_win = cand

    if best_win is None:
        return None

    # Final sanity check on extracted excerpt
    if compute_cleanliness_score(best_win, is_english_book) < 0.72:
        return None
    if not (min_len <= len(best_win) <= max_len):
        return None
    return best_win


def token_set(text: str) -> set[str]:
    return {w for w in re.findall(r"[\u0980-\u09FF]{2,}|[A-Za-z]{3,}", text.lower())}


def jaccard_sim(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    inter = len(a & b)
    union = len(a | b)
    return inter / union if union else 0.0


class NctbGrounder:
    """Indexes clean NCTB textbook chunks and selects top 2-3 verbatim excerpts per atomic topic."""

    def __init__(self, chunks_path: Path, clf: IndividualSubTopicClassifier) -> None:
        self.clf = clf
        self.nfc_compiled: dict[str, list[re.Pattern[str]]] = {
            spec.sub_id: [
                re.compile(normalize_nfc(p), flags=re.IGNORECASE)
                for p in NCTB_TOPIC_PATTERNS_OVERRIDE.get(spec.sub_id, spec.patterns)
            ]
            for spec in SUBTOPIC_SPECS
        }
        self.extra_compiled: dict[str, list[re.Pattern[str]]] = {
            tid: [re.compile(normalize_nfc(p), flags=re.IGNORECASE) for p in pats]
            for tid, pats in EXTRA_TOPIC_PATTERNS.items()
        }
        self.chunks_by_subject: dict[str, list[dict[str, Any]]] = defaultdict(list)
        self.intl_cross_pool: list[dict[str, Any]] = []
        self.used_chunk_ids: set[str] = set()
        self.used_token_sets: list[set[str]] = []

        if not chunks_path.exists():
            print(f"[NCTB] Warning: {chunks_path} not found; skipping NCTB grounding.")
            return

        total = 0
        kept = 0
        with chunks_path.open("r", encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                total += 1
                row = json.loads(line)
                page_start = int(row.get("page_start") or 0)
                if page_start < 6:
                    continue  # Skip cover/preface/table-of-contents pages
                subj = row.get("subject_slug") or ""
                book_title = normalize_nfc(str(row.get("book_title") or "").strip())
                is_en = subj == "ENGLISH-LANGUAGE" or book_title.lower().startswith("english")
                cleaned = clean_nctb_text(str(row.get("text") or ""), is_en)
                clean_sc = compute_cleanliness_score(cleaned, is_en)
                if clean_sc < 0.74:
                    continue

                # Slight boost for Grammar & Composition over EFT dialogues
                book_bonus = 0.0
                if subj == "ENGLISH-LANGUAGE":
                    if "grammar" in book_title.lower():
                        book_bonus = 1.2
                    else:
                        book_bonus = -0.3

                rec = {
                    "chunk_id": str(row.get("chunk_id") or ""),
                    "subject_slug": subj,
                    "grade": str(row.get("grade") or "").strip(),
                    "book_title": book_title,
                    "chapter": normalize_nfc(str(row.get("book_chapter") or row.get("syllabus_chapter") or "").strip()),
                    "page_start": page_start,
                    "page_end": int(row.get("page_end") or page_start),
                    "is_en": is_en,
                    "text": cleaned,
                    "clean_sc": clean_sc,
                    "book_bonus": book_bonus,
                }
                self.chunks_by_subject[subj].append(rec)
                if book_title in INTL_CROSS_BOOKS:
                    self.intl_cross_pool.append(rec)
                kept += 1

        print(f"[NCTB] Loaded {kept:,}/{total:,} clean textbook chunks across {len(self.chunks_by_subject)} subjects.")

    def select_for_topic(
        self,
        subject_slug: str,
        topic_id: str,
        topic_title_bn: str,
        existing_excerpts: list[dict[str, Any]],
        max_excerpts: int = 3,
    ) -> list[dict[str, Any]]:
        result = list(existing_excerpts or [])
        if len(result) >= max_excerpts:
            return result

        regexes = list(self.nfc_compiled.get(topic_id, [])) + list(self.extra_compiled.get(topic_id, []))
        if not regexes:
            return result

        is_cross = False
        pool = self.chunks_by_subject.get(subject_slug, [])
        if not pool and subject_slug == "INTERNATIONAL-AFFAIRS":
            pool = self.intl_cross_pool
            is_cross = True
        if not pool:
            return result

        title_tokens = token_set(normalize_nfc(topic_title_bn))
        min_regex_hits = 2 if is_cross else 1
        sibling_specs = [s for s in self.clf.by_subject.get(subject_slug, []) if s.sub_id != topic_id]

        # Score candidate chunks
        scored: list[tuple[float, dict[str, Any]]] = []
        for ch in pool:
            if ch["chunk_id"] in self.used_chunk_ids:
                continue
            txt = ch["text"]
            chap = ch["chapter"]

            distinct_hits = 0
            total_matches = 0
            for rx in regexes:
                m = rx.findall(txt)
                if m:
                    distinct_hits += 1
                    total_matches += min(len(m), 3)
                if chap and rx.search(chap):
                    distinct_hits += 1
                    total_matches += 1

            if distinct_hits < min_regex_hits:
                continue

            # Keyword overlap with topic title
            txt_tokens = token_set(txt)
            title_overlap = len(title_tokens & txt_tokens)

            # Informative prose indicator
            info_bonus = 0.0
            if ch["is_en"]:
                if INFORMATIVE_EN_RX.search(txt):
                    info_bonus = 0.8
            else:
                if INFORMATIVE_BN_RX.search(txt):
                    info_bonus = 0.8

            raw_score = (
                distinct_hits * 2.6
                + total_matches * 0.9
                + title_overlap * 0.7
                + ch["clean_sc"] * 2.0
                + ch["book_bonus"]
                + info_bonus
            )
            scored.append((raw_score, ch))

        if not scored:
            return result

        # Sort top 40 candidates and apply specificity bonus (prefer chunks uniquely best for this topic!)
        scored.sort(key=lambda x: -x[0])
        top_candidates = scored[:40]
        reranked: list[tuple[float, dict[str, Any]]] = []
        for base_sc, ch in top_candidates:
            txt = ch["text"]
            # Check if another sibling topic in the same subject dominates this chunk
            sibling_max = 0
            if not is_cross:
                for sib in sibling_specs:
                    sib_hits = sum(1 for rx in self.nfc_compiled.get(sib.sub_id, []) if rx.search(txt))
                    if sib_hits > sibling_max:
                        sibling_max = sib_hits
            own_hits = sum(1 for rx in regexes if rx.search(txt))
            spec_bonus = 1.8 if own_hits > sibling_max else (-1.2 if sibling_max > own_hits + 1 else 0.0)
            reranked.append((base_sc + spec_bonus, ch))

        reranked.sort(key=lambda x: -x[0])

        seen_pages: set[tuple[str, str, int]] = set()
        local_token_sets: list[set[str]] = [token_set(str(e.get("excerpt") or "")) for e in result]

        for sc, ch in reranked:
            if len(result) >= max_excerpts:
                break
            if is_cross and sc < 7.5:
                continue

            page_key = (ch["book_title"], ch["grade"], ch["page_start"])
            if page_key in seen_pages:
                continue

            excerpt = extract_clean_excerpt(ch["text"], regexes, ch["is_en"], min_len=120, max_len=420)
            if not excerpt:
                continue

            ex_tokens = token_set(excerpt)
            # Deduplicate within topic and across all topics
            if any(jaccard_sim(ex_tokens, prev) > 0.50 for prev in local_token_sets):
                continue
            if any(jaccard_sim(ex_tokens, prev) > 0.62 for prev in self.used_token_sets):
                continue

            p_start, p_end = ch["page_start"], ch["page_end"]
            if ch["is_en"]:
                page_range = f"p. {p_start}" if p_start == p_end else f"pp. {p_start}-{p_end}"
            else:
                page_range = (
                    f"পৃ. {to_bn_digits(p_start)}"
                    if p_start == p_end
                    else f"পৃ. {to_bn_digits(p_start)}–{to_bn_digits(p_end)}"
                )

            result.append(
                {
                    "bookTitle": ch["book_title"],
                    "grade": ch["grade"],
                    "chapter": ch["chapter"] or topic_title_bn,
                    "pageRange": page_range,
                    "excerpt": excerpt,
                }
            )
            seen_pages.add(page_key)
            local_token_sets.append(ex_tokens)
            self.used_chunk_ids.add(ch["chunk_id"])
            self.used_token_sets.append(ex_tokens)

        return result


# =============================================================================
# 4. SUBJECT BUNDLES & PREP INDEX COMPILER
# =============================================================================

MATH_SPAN_RX = re.compile(r"(\\\(.*?\\\)|\\\[.*?\\\]|\$\$.*?\$\$)", re.DOTALL)


def strip_katex_for_search(text: str) -> str:
    """Convert KaTeX markup into clean plain searchable text with zero LaTeX delimiters."""
    s = text or ""
    s = s.replace(r"\(", " ").replace(r"\)", " ")
    s = s.replace(r"\[", " ").replace(r"\]", " ")
    s = s.replace("$$", " ")
    s = re.sub(r"\\(?:text|mathrm|mathbf|textbf|mathit|overline|sqrt)\{([^{}]*)\}", r"\1", s)
    s = re.sub(r"\\frac\{([^{}]*)\}\{([^{}]*)\}", r"\1/\2", s)
    s = re.sub(r"\\(?:times|cdot)", " ", s)
    s = re.sub(r"\\[A-Za-z]+", " ", s)
    s = s.replace("{", "").replace("}", "").replace("\\", "")
    return re.sub(r"\s+", " ", s).strip()


def truncate_katex_safe(text: str, max_chars: int = 180) -> str:
    """Truncate display text without ever slicing inside \\(...\\), \\[...\\], or $$...$$ spans."""
    clean = re.sub(r"\s+", " ", (text or "").strip())
    if len(clean) <= max_chars:
        return clean

    parts = MATH_SPAN_RX.split(clean)
    out = ""
    truncated = False

    for idx, seg in enumerate(parts):
        if not seg:
            continue
        is_math = (idx % 2 == 1)
        if is_math:
            if len(out) + len(seg) <= max_chars:
                out += seg
            elif len(out) < 70 and len(out) + len(seg) <= max_chars + 70:
                out += seg
                if any(p.strip() for p in parts[idx + 1 :]):
                    truncated = True
                break
            else:
                truncated = True
                break
        else:
            if len(out) + len(seg) <= max_chars:
                out += seg
            else:
                remaining = max_chars - len(out)
                if remaining > 12:
                    piece = seg[:remaining]
                    if " " in piece:
                        piece = piece.rsplit(" ", 1)[0]
                    out += piece
                truncated = True
                break

    result = out.rstrip(" ,;—:-")
    if truncated and result:
        result += "…"

    # Final defensive guard: never emit unbalanced KaTeX delimiters
    if (
        result.count(r"\(") != result.count(r"\)")
        or result.count(r"\[") != result.count(r"\]")
        or result.count("$$") % 2 != 0
    ):
        plain = strip_katex_for_search(clean)
        if len(plain) > max_chars:
            plain = plain[:max_chars].rsplit(" ", 1)[0].rstrip(" ,;—:-") + "…"
        return plain
    return result


def build_search_text(*parts: str, max_chars: int = 200) -> str:
    joined = " ".join(strip_katex_for_search(p) for p in parts if p and p.strip())
    joined = re.sub(r"\s+", " ", joined).strip().lower()
    if len(joined) > max_chars:
        joined = joined[:max_chars].rsplit(" ", 1)[0]
    return joined


def normalize_topic_lesson(
    raw_topic: dict[str, Any],
    subject_slug: str,
    meta_topic: dict[str, Any],
    grounder: NctbGrounder | None,
) -> dict[str, Any]:
    tid = str(raw_topic["topicId"]).strip()
    title_bn = str(raw_topic.get("titleBn") or meta_topic["chapter"]).strip()
    title_en = str(raw_topic.get("titleEn") or "").strip()
    syllabus_unit = str(raw_topic.get("syllabusUnit") or meta_topic.get("microTopic") or title_bn).strip()
    est_min = int(raw_topic.get("estimatedMinutes") or 12)
    est_min = max(5, min(60, est_min))

    # Normalize conceptMcqs (ensure subjectSlug & topicId stamped, options clean)
    norm_mcqs: list[dict[str, Any]] = []
    for idx, mcq in enumerate(raw_topic.get("conceptMcqs") or [], start=1):
        raw_opts = mcq.get("options") or []
        norm_opts: list[dict[str, str]] = []
        if isinstance(raw_opts, dict):
            for k, v in raw_opts.items():
                norm_opts.append({"label": str(k).strip(), "text": str(v).strip()})
        else:
            for o in raw_opts:
                norm_opts.append({"label": str(o["label"]).strip(), "text": str(o["text"]).strip()})

        m_item: dict[str, Any] = {
            "uid": str(mcq.get("uid") or f"PREP_{tid}_{idx:02d}").strip(),
            "topicId": tid,
            "subjectSlug": subject_slug,
            "sourceLabel": str(mcq.get("sourceLabel") or "কনসেপ্ট চেক").strip(),
            "question": str(mcq.get("question") or "").strip(),
            "options": norm_opts,
            "correctOption": str(mcq.get("correctOption") or "").strip(),
            "explanation": str(mcq.get("explanation") or "").strip(),
        }
        if mcq.get("shortcutTechnique"):
            m_item["shortcutTechnique"] = str(mcq["shortcutTechnique"]).strip()
        if mcq.get("shortcutFormula"):
            m_item["shortcutFormula"] = str(mcq["shortcutFormula"]).strip()
        if mcq.get("hasMath") or subject_slug == "MATHEMATICAL-REASONING":
            if mcq.get("hasMath") is not False:
                m_item["hasMath"] = True
        norm_mcqs.append(m_item)

    # Preserve manually authored nctbExcerpts, then enrich up to 3 via NCTB Direct-Hit Grounder
    existing_nctb = list(raw_topic.get("nctbExcerpts") or [])
    if grounder is not None:
        nctb_excerpts = grounder.select_for_topic(
            subject_slug=subject_slug,
            topic_id=tid,
            topic_title_bn=title_bn,
            existing_excerpts=existing_nctb,
            max_excerpts=3,
        )
    else:
        nctb_excerpts = existing_nctb

    lesson: dict[str, Any] = {
        "topicId": tid,
        "subjectSlug": subject_slug,
        "titleBn": title_bn,
        "syllabusUnit": syllabus_unit,
        "estimatedMinutes": est_min,
        "overview": str(raw_topic.get("overview") or "").strip(),
        "highYieldPoints": [str(x).strip() for x in (raw_topic.get("highYieldPoints") or []) if str(x).strip()],
        "concepts": list(raw_topic.get("concepts") or []),
        "tables": list(raw_topic.get("tables") or []),
        "timelines": list(raw_topic.get("timelines") or []),
        "shortcuts": list(raw_topic.get("shortcuts") or []),
        "mnemonics": list(raw_topic.get("mnemonics") or []),
        "traps": list(raw_topic.get("traps") or []),
        "nctbExcerpts": nctb_excerpts,
        "flashcards": list(raw_topic.get("flashcards") or []),
        "conceptMcqs": norm_mcqs,
        "resources": list(raw_topic.get("resources") or []),
    }
    if title_en:
        lesson["titleEn"] = title_en
    return lesson


def format_size_line(path: Path) -> str:
    raw_bytes = path.read_bytes()
    gz_bytes = gzip.compress(raw_bytes, compresslevel=9)
    return f"{path.name:<52} {len(raw_bytes)/1024:7.1f} KB raw | {len(gz_bytes)/1024:6.1f} KB gzip"


def main() -> None:
    parser = argparse.ArgumentParser(description="Compile BCS Preparation Hub static data bundles.")
    parser.add_argument(
        "--static-only",
        action="store_true",
        help="Compile ONLY constitution.json and predicted_52nd.json (no author files required).",
    )
    parser.add_argument(
        "--partial",
        action="store_true",
        help="Graceful mode: compile available subject JSONs without failing on missing subjects.",
    )
    parser.add_argument(
        "--no-nctb",
        action="store_true",
        help="Skip NCTB chunk grounding (preserves any authored nctbExcerpts only).",
    )
    parser.add_argument(
        "--content-dir",
        type=Path,
        default=DEFAULT_CONTENT_DIR,
        help="Directory containing authored <subject_slug>.json files.",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=DEFAULT_OUT_DIR,
        help="Output directory for compiled bundles (default: public/data/prep).",
    )
    args = parser.parse_args()

    out_dir: Path = args.out_dir
    out_dir.mkdir(parents=True, exist_ok=True)

    meta = json.loads(META_PATH.read_text(encoding="utf-8"))
    core_subjects = [s for s in meta["subjects"] if s.get("isCore")]
    valid_topics_by_subject: dict[str, list[str]] = {
        s["slug"]: [t["topicId"] for t in s["topics"]] for s in core_subjects
    }

    clf = IndividualSubTopicClassifier()
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    emitted_files: list[Path] = []

    # Step 1: Compile Constitution (143 official articles)
    const_articles = compile_constitution(out_dir)
    hy_count = sum(1 for a in const_articles if a["isHighYield"])
    parts_count = len({a["part"] for a in const_articles})
    print(
        f"[Constitution] Compiled {len(const_articles)} official articles "
        f"({hy_count} high-yield, {parts_count} canonical Parts) -> constitution.json"
    )
    emitted_files.append(out_dir / "constitution.json")

    # Step 2: Compile 52nd BCS Predicted MCQs (200 MCQs mapped to 151 atomic topicIds)
    pred_mcqs = compile_predicted_52nd(out_dir, valid_topics_by_subject, clf)
    unique_pred_topics = len({m["topicId"] for m in pred_mcqs})
    print(f"[Predicted 52nd] Mapped across {unique_pred_topics}/151 atomic topics -> predicted_52nd.json")
    emitted_files.append(out_dir / "predicted_52nd.json")

    if args.static_only:
        print("\n=== Emitted Static Bundles ===")
        for f in emitted_files:
            print(" ", format_size_line(f))
        return

    # Cross-check past BCS question counts from public/data/questions.json (if present)
    past_q_counts_by_topic: Counter[str] = Counter()
    if QUESTIONS_PATH.exists():
        all_qs = json.loads(QUESTIONS_PATH.read_text(encoding="utf-8"))
        for q in all_qs:
            tid = q.get("topicId")
            if tid:
                past_q_counts_by_topic[tid] += 1

    # Load NCTB Grounder once
    grounder = None if args.no_nctb else NctbGrounder(NCTB_CHUNKS_PATH, clf)

    # Step 3: Compile Subject Bundles + PrepIndex + Global Vault
    content_dir: Path = args.content_dir
    subjects_index: list[dict[str, Any]] = []
    vault_entries: list[dict[str, Any]] = []
    seen_vault_ids: set[str] = set()
    missing_subjects: list[str] = []
    missing_topics_errors: list[str] = []
    nctb_topics_hit = 0
    nctb_total_excerpts = 0

    for subj_meta in core_subjects:
        slug = subj_meta["slug"]
        src_file = content_dir / f"{slug}.json"
        if not src_file.exists():
            missing_subjects.append(slug)
            if not args.partial:
                continue
            print(f"[Partial] Skipping missing subject file: {src_file.name}")
            continue

        raw_subj = json.loads(src_file.read_text(encoding="utf-8"))
        raw_topics_field = raw_subj.get("topics")
        raw_topics_map: dict[str, dict[str, Any]] = {}
        if isinstance(raw_topics_field, list):
            for t in raw_topics_field:
                tid = str(t.get("topicId") or "").strip()
                if tid:
                    raw_topics_map[tid] = t
        elif isinstance(raw_topics_field, dict):
            for tid, t in raw_topics_field.items():
                t_copy = dict(t)
                t_copy.setdefault("topicId", tid)
                raw_topics_map[str(tid).strip()] = t_copy
        else:
            raise ValueError(f"{src_file.name}: 'topics' must be a list or dict")

        meta_topics = subj_meta["topics"]
        meta_tid_set = {t["topicId"] for t in meta_topics}
        extra_tids = sorted(set(raw_topics_map.keys()) - meta_tid_set)
        if extra_tids:
            missing_topics_errors.append(f"{slug}: orphan topicIds not in meta.json: {extra_tids}")

        compiled_topics: dict[str, dict[str, Any]] = {}
        topic_index_items: list[dict[str, Any]] = []
        subj_est_minutes = 0

        for meta_t in meta_topics:
            tid = meta_t["topicId"]
            if tid not in raw_topics_map:
                missing_topics_errors.append(f"{slug}: missing topicId '{tid}'")
                if not args.partial:
                    continue
                continue

            lesson = normalize_topic_lesson(raw_topics_map[tid], slug, meta_t, grounder)
            compiled_topics[tid] = lesson
            subj_est_minutes += lesson["estimatedMinutes"]

            nctb_cnt = len(lesson["nctbExcerpts"])
            if nctb_cnt > 0:
                nctb_topics_hit += 1
                nctb_total_excerpts += nctb_cnt

            past_cnt = int(meta_t["questionCount"])
            if past_q_counts_by_topic and tid in past_q_counts_by_topic:
                past_cnt = int(past_q_counts_by_topic[tid])

            topic_index_items.append(
                {
                    "topicId": tid,
                    "subjectSlug": slug,
                    "titleBn": lesson["titleBn"],
                    "syllabusUnit": lesson["syllabusUnit"],
                    "estimatedMinutes": lesson["estimatedMinutes"],
                    "tier52": int(meta_t["tier52"]),
                    "predicted52Marks": float(meta_t["predicted52Marks"]),
                    "repeatRate": float(meta_t["repeatRate"]),
                    "pastQuestionCount": past_cnt,
                    "flashcardCount": len(lesson["flashcards"]),
                    "shortcutCount": len(lesson["shortcuts"]),
                    "mnemonicCount": len(lesson["mnemonics"]),
                    "trapCount": len(lesson["traps"]),
                    "conceptMcqCount": len(lesson["conceptMcqs"]),
                    "nctbCount": nctb_cnt,
                }
            )

            # Index EVERY shortcut, mnemonic & trap into global vault[]
            def unique_vault_id(raw_id: str, prefix: str, idx: int) -> str:
                cand = (raw_id or f"{tid}_{prefix}{idx}").strip()
                if cand in seen_vault_ids:
                    cand = f"{tid}__{cand}_{idx}"
                while cand in seen_vault_ids:
                    cand = f"{cand}_x"
                seen_vault_ids.add(cand)
                return cand

            for idx, sc in enumerate(lesson["shortcuts"], start=1):
                vid = unique_vault_id(str(sc.get("id") or ""), "S", idx)
                title = str(sc.get("title") or "").strip()
                tech = str(sc.get("technique") or "").strip()
                formula = str(sc.get("formula") or "").strip()
                entry: dict[str, Any] = {
                    "id": vid,
                    "kind": "shortcut",
                    "subjectSlug": slug,
                    "topicId": tid,
                    "topicTitle": lesson["titleBn"],
                    "title": title,
                    "preview": truncate_katex_safe(tech, 180),
                    "searchText": build_search_text(lesson["titleBn"], title, formula, tech),
                }
                if formula:
                    entry["formula"] = formula
                vault_entries.append(entry)

            for idx, mn in enumerate(lesson["mnemonics"], start=1):
                vid = unique_vault_id(str(mn.get("id") or ""), "M", idx)
                title = str(mn.get("title") or "").strip()
                cue = str(mn.get("cue") or "").strip()
                dec = [str(d).strip() for d in (mn.get("decoding") or []) if str(d).strip()]
                preview = f"{cue} — {dec[0]}" if dec else cue
                entry = {
                    "id": vid,
                    "kind": "mnemonic",
                    "subjectSlug": slug,
                    "topicId": tid,
                    "topicTitle": lesson["titleBn"],
                    "title": title,
                    "preview": truncate_katex_safe(preview, 180),
                    "searchText": build_search_text(lesson["titleBn"], title, cue, " ".join(dec[:4])),
                }
                vault_entries.append(entry)

            for idx, tr in enumerate(lesson["traps"], start=1):
                vid = unique_vault_id(str(tr.get("id") or ""), "T", idx)
                title = str(tr.get("title") or "").strip()
                wrong = str(tr.get("commonMistake") or "").strip()
                right = str(tr.get("correctFact") or "").strip()
                preview = f"{wrong} → {right}" if wrong and right else (right or wrong)
                entry = {
                    "id": vid,
                    "kind": "trap",
                    "subjectSlug": slug,
                    "topicId": tid,
                    "topicTitle": lesson["titleBn"],
                    "title": title,
                    "preview": truncate_katex_safe(preview, 180),
                    "searchText": build_search_text(lesson["titleBn"], title, wrong, right),
                }
                vault_entries.append(entry)

        bundle = {
            "subjectSlug": slug,
            "generatedAt": generated_at,
            "topics": compiled_topics,
        }
        bundle_path = out_dir / f"{slug}.json"
        bundle_path.write_text(
            json.dumps(bundle, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        emitted_files.append(bundle_path)

        defaults = DEFAULT_SUBJECT_REFS.get(slug, {})
        subjects_index.append(
            {
                "slug": slug,
                "nameBn": subj_meta["nameBn"],
                "nameEn": subj_meta["nameEn"],
                "marks50Plus": MARKS_50_PLUS[slug],
                "marksClassic": int(subj_meta["officialMarks"]),
                "topicCount": len(topic_index_items),
                "pastQuestionCount": int(subj_meta["questionCount"]),
                "totalEstimatedMinutes": subj_est_minutes,
                "recommendedBooks": list(raw_subj.get("recommendedBooks") or defaults.get("recommendedBooks", [])),
                "nctbBooks": list(raw_subj.get("nctbBooks") or defaults.get("nctbBooks", [])),
                "topChannels": list(raw_subj.get("topChannels") or defaults.get("topChannels", [])),
                "topics": topic_index_items,
            }
        )

    if not args.partial and (missing_subjects or missing_topics_errors):
        print("\n[ERROR] Strict compile failed:", file=sys.stderr)
        if missing_subjects:
            print(f"  Missing subject files ({len(missing_subjects)}): {missing_subjects}", file=sys.stderr)
        for err in missing_topics_errors:
            print(f"  {err}", file=sys.stderr)
        sys.exit(1)

    total_topics = sum(s["topicCount"] for s in subjects_index)
    total_marks_50plus = sum(s["marks50Plus"] for s in subjects_index)
    prep_index = {
        "version": "1.0.0",
        "generatedAt": generated_at,
        "syllabusNote": SYLLABUS_NOTE_BN,
        "totalSubjects": len(subjects_index),
        "totalTopics": total_topics,
        "totalMarks50Plus": total_marks_50plus,
        "subjects": subjects_index,
        "vault": vault_entries,
    }
    index_path = out_dir / "index.json"
    index_path.write_text(
        json.dumps(prep_index, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    emitted_files.append(index_path)

    print(
        f"[Prep Index] {len(subjects_index)} subjects, {total_topics} topics, "
        f"{total_marks_50plus} marks (50th+), {len(vault_entries)} vault entries, "
        f"{nctb_total_excerpts} NCTB excerpts across {nctb_topics_hit} topics."
    )
    print("\n=== Emitted Prep Bundles (Raw vs Gzip) ===")
    total_raw = 0
    total_gz = 0
    for f in emitted_files:
        raw_b = f.read_bytes()
        gz_b = gzip.compress(raw_b, compresslevel=9)
        total_raw += len(raw_b)
        total_gz += len(gz_b)
        print(" ", format_size_line(f))
    print(f"  {'TOTAL':<52} {total_raw/1024:7.1f} KB raw | {total_gz/1024:6.1f} KB gzip")


if __name__ == "__main__":
    main()
