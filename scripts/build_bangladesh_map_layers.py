#!/usr/bin/env python3
"""Build public/data/map/bd-layers.json with 20 BCS-verified thematic map layers,
5 categories, 6 historical eras, 14 real river polylines, 3 border segments,
port/megaproject markers, 11 Liberation War sectors, and 50 Tap-to-Find quiz questions.

Reads public/data/map/bd-geometry.json to derive exact choropleth layers (census,
upazilas, seats, literacy, density) and validates that every districtId and coordinate
is valid against the 64 districts and Bangladesh bounding box.

Usage:
  python scripts/build_bangladesh_map_layers.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def make_datum(
    value_label: str,
    group_id: str,
    color: str,
    dark_color: str,
    note_bn: str,
    numeric_value: float | int | None = None,
) -> dict[str, Any]:
    d: dict[str, Any] = {
        "valueLabelBn": value_label,
        "groupId": group_id,
        "color": color,
        "darkColor": dark_color,
        "noteBn": note_bn,
    }
    if numeric_value is not None:
        d["numericValue"] = numeric_value
    return d


def bn_num(val: int | float) -> str:
    trans = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")
    if isinstance(val, float):
        return f"{val:.1f}".translate(trans)
    return f"{val:,}".translate(trans)


def assign_groups(
    all_ids: list[str],
    group_defs: dict[str, tuple[str, str, str, str]],
    mapping: dict[str, list[str]],
    default_group: str,
    district_notes: dict[str, str] | None = None,
) -> dict[str, dict[str, Any]]:
    """Assign categorical group datum to all 64 districts."""
    rev: dict[str, str] = {}
    for gid, dlist in mapping.items():
        for did in dlist:
            rev[did] = gid
    out: dict[str, dict[str, Any]] = {}
    notes = district_notes or {}
    for did in all_ids:
        gid = rev.get(did, default_group)
        label, color, dark_color, default_note = group_defs[gid]
        out[did] = make_datum(label, gid, color, dark_color, notes.get(did, default_note))
    return out


# ---------------------------------------------------------------------------
# Geographic Overlays: Rivers, Borders, Ports, 1971 Sectors
# ---------------------------------------------------------------------------

RIVERS: list[dict[str, Any]] = [
    {
        "id": "padma",
        "nameBn": "পদ্মা (গঙ্গা)",
        "nameEn": "Padma (Ganges)",
        "points": [
            [88.12, 24.64], [88.38, 24.44], [88.62, 24.35], [88.90, 24.12],
            [89.03, 24.06], [89.26, 23.95], [89.55, 23.86], [89.78, 23.79],
            [90.02, 23.62], [90.26, 23.46], [90.48, 23.36], [90.63, 23.24],
        ],
        "strokeWidth": 3.4,
        "originBn": "হিমালয়ের গঙ্গোত্রী হিমবাহ (ভারত); চাঁপাইনবাবগঞ্জের শিবগঞ্জ দিয়ে বাংলাদেশে প্রবেশ",
        "confluenceBn": "গোয়ালন্দে যমুনার সাথে এবং চাঁদপুরে মেঘনার সাথে মিলিত",
        "lengthKm": 366,
        "examNoteBn": "পদ্মা বাংলাদেশের দীর্ঘতম নদী (যৌথভাবে গঙ্গা-পদ্মা ৩৬৬ কিমি); গোয়ালন্দে যমুনা ও চাঁদপুরে মেঘনার সাথে মেশে।",
        "keywords": ["পদ্মা", "গঙ্গা", "গোয়ালন্দ", "চাঁদপুর", "হার্ডিঞ্জ ব্রিজ", "পদ্মা সেতু"],
    },
    {
        "id": "jamuna",
        "nameBn": "যমুনা (ব্রহ্মপুত্র)",
        "nameEn": "Jamuna (Brahmaputra)",
        "points": [
            [89.84, 25.92], [89.76, 25.68], [89.72, 25.44], [89.70, 25.18],
            [89.72, 24.88], [89.76, 24.58], [89.78, 24.39], [89.74, 24.14],
            [89.75, 23.92], [89.78, 23.79],
        ],
        "strokeWidth": 3.6,
        "originBn": "তিব্বতের মানস সরোবরের কাছে কৈলাস শৃঙ্গ; কুড়িগ্রাম দিয়ে বাংলাদেশে প্রবেশ",
        "confluenceBn": "রাজবাড়ীর গোয়ালন্দে পদ্মার সাথে মিলিত",
        "lengthKm": 240,
        "examNoteBn": "বাংলাদেশের প্রশস্ততম নদী যমুনা; জামালপুরের দেওয়ানগঞ্জে ব্রহ্মপুত্র দুই ধারায় (যমুনা ও পুরাতন ব্রহ্মপুত্র) বিভক্ত হয়।",
        "keywords": ["যমুনা", "ব্রহ্মপুত্র", "কুড়িগ্রাম", "দেওয়ানগঞ্জ", "গোয়ালন্দ", "যমুনা সেতু"],
    },
    {
        "id": "old_brahmaputra",
        "nameBn": "পুরাতন ব্রহ্মপুত্র",
        "nameEn": "Old Brahmaputra",
        "points": [
            [89.72, 25.18], [89.94, 24.92], [90.22, 24.82], [90.41, 24.75],
            [90.62, 24.52], [90.82, 24.25], [90.98, 24.04],
        ],
        "strokeWidth": 2.0,
        "originBn": "জামালপুরের দেওয়ানগঞ্জে ব্রহ্মপুত্র থেকে বিভক্ত মূল প্রাচীন ধারা",
        "confluenceBn": "কিশোরগঞ্জের ভৈরব বাজারে মেঘনার সাথে মিলিত",
        "lengthKm": 276,
        "examNoteBn": "১৭৮৭ সালের ভূমিকম্প ও বন্যায় ব্রহ্মপুত্রের মূল প্রবাহ যমুনায় সরে যায়; ময়মনসিংহ শহর পুরাতন ব্রহ্মপুত্রের তীরে।",
        "keywords": ["পুরাতন ব্রহ্মপুত্র", "ময়মনসিংহ", "ভৈরব", "১৭৮৭"],
    },
    {
        "id": "meghna",
        "nameBn": "মেঘনা",
        "nameEn": "Meghna",
        "points": [
            [91.22, 24.54], [91.08, 24.30], [90.98, 24.04], [90.82, 23.78],
            [90.68, 23.52], [90.63, 23.24], [90.64, 22.92], [90.76, 22.55],
            [90.92, 22.15],
        ],
        "strokeWidth": 3.5,
        "originBn": "আসামের লুসাই পাহাড় (বরাক নদী) থেকে সুরমা ও কুশিয়ারার মিলনে আজমিরীগঞ্জে উৎপত্তি",
        "confluenceBn": "চাঁদপুরে পদ্মার সাথে মিলিত হয়ে বঙ্গোপসাগরে পতিত",
        "lengthKm": 330,
        "examNoteBn": "বাংলাদেশের গভীরতম ও দীর্ঘতম অভ্যন্তরীণ নদীব্যবস্থা; সুরমা ও কুশিয়ারা আজমিরীগঞ্জ/মারকুলিতে মিলিত হয়ে কালনী-মেঘনা নাম নেয়।",
        "keywords": ["মেঘনা", "বরাক", "আজমিরীগঞ্জ", "ভৈরব", "চাঁদপুর", "গভীরতম নদী"],
    },
    {
        "id": "surma",
        "nameBn": "সুরমা",
        "nameEn": "Surma",
        "points": [
            [92.48, 24.88], [92.18, 24.90], [91.87, 24.89], [91.58, 25.04],
            [91.38, 25.06], [91.26, 24.82], [91.22, 24.54],
        ],
        "strokeWidth": 2.3,
        "originBn": "ভারতের বরাক নদী সিলেটের জকিগঞ্জের অমলশিদে সুরমা ও কুশিয়ারায় বিভক্ত",
        "confluenceBn": "সুনামগঞ্জ হয়ে আজমিরীগঞ্জে কুশিয়ারার সাথে মিলিত হয়ে মেঘনা",
        "lengthKm": 399,
        "examNoteBn": "সিলেট ও সুনামগঞ্জ শহর সুরমা নদীর তীরে অবস্থিত; বাংলাদেশের অন্যতম দীর্ঘ নদী।",
        "keywords": ["সুরমা", "বরাক", "অমলশিদ", "সিলেট", "সুনামগঞ্জ"],
    },
    {
        "id": "kushiyara",
        "nameBn": "কুশিয়ারা",
        "nameEn": "Kushiyara",
        "points": [
            [92.48, 24.88], [92.22, 24.75], [91.95, 24.68], [91.68, 24.62],
            [91.42, 24.58], [91.22, 24.54],
        ],
        "strokeWidth": 2.0,
        "originBn": "বরাক নদীর দক্ষিণ শাখা (জকিগঞ্জ, সিলেট)",
        "confluenceBn": "আজমিরীগঞ্জে সুরমার সাথে মিলিত হয়ে মেঘনা গঠন করে",
        "lengthKm": 228,
        "examNoteBn": "২০২২ সালে বাংলাদেশ-ভারতের মধ্যে কুশিয়ারা নদীর পানি বণ্টন সমঝোতা স্মারক স্বাক্ষরিত হয়।",
        "keywords": ["কুশিয়ারা", "বরাক", "জকিগঞ্জ", "পানি বণ্টন"],
    },
    {
        "id": "teesta",
        "nameBn": "তিস্তা",
        "nameEn": "Teesta",
        "points": [
            [88.95, 26.25], [89.08, 26.15], [89.24, 25.98], [89.42, 25.82],
            [89.56, 25.64], [89.68, 25.50], [89.73, 25.44],
        ],
        "strokeWidth": 2.2,
        "originBn": "সিকিমের পার্বত্য অঞ্চল; নীলফামারী দিয়ে বাংলাদেশে প্রবেশ",
        "confluenceBn": "গাইবান্ধা-কুড়িগ্রামের চিলমারী/সুন্দরগঞ্জের কাছে যমুনায় পতিত",
        "lengthKm": 177,
        "examNoteBn": "তিস্তা ব্যারাজ (ডালিয়া, নীলফামারী-লালমনিরহাট) দেশের বৃহত্তম সেচ প্রকল্প; তিস্তা পানিচুক্তি দীর্ঘদিনের দ্বিপাক্ষিক ইস্যু।",
        "keywords": ["তিস্তা", "তিস্তা ব্যারাজ", "ডালিয়া", "সিকিম", "রংপুর"],
    },
    {
        "id": "karnaphuli",
        "nameBn": "কর্ণফুলী",
        "nameEn": "Karnaphuli",
        "points": [
            [92.42, 22.84], [92.34, 22.70], [92.22, 22.50], [92.12, 22.40],
            [91.96, 22.36], [91.84, 22.32], [91.78, 22.22],
        ],
        "strokeWidth": 2.3,
        "originBn": "ভারতের মিজোরামের লুসাই পাহাড়; রাঙামাটির বরকল দিয়ে বাংলাদেশে প্রবেশ",
        "confluenceBn": "চট্টগ্রামের পতেঙ্গায় বঙ্গোপসাগরে পতিত",
        "lengthKm": 270,
        "examNoteBn": "দেশের একমাত্র জলবিদ্যুৎ কেন্দ্র (কাপ্তাই), চট্টগ্রাম বন্দর ও দক্ষিণ এশিয়ার প্রথম কর্ণফুলী টানেল এ নদীতে।",
        "keywords": ["কর্ণফুলী", "লুসাই পাহাড়", "কাপ্তাই", "চট্টগ্রাম বন্দর", "টানেল"],
    },
    {
        "id": "gorai_madhumati",
        "nameBn": "গড়াই–মধুমতি–বলেশ্বর",
        "nameEn": "Gorai-Madhumati",
        "points": [
            [89.14, 23.92], [89.30, 23.75], [89.48, 23.54], [89.62, 23.28],
            [89.76, 23.02], [89.88, 22.72], [89.94, 22.35], [89.96, 21.95],
        ],
        "strokeWidth": 1.9,
        "originBn": "কুষ্টিয়ার কাছে পদ্মার প্রধান শাখানদী গড়াই",
        "confluenceBn": "পিরোজপুর-বরগুনার বলেশ্বর হয়ে বঙ্গোপসাগরে পতিত",
        "lengthKm": 310,
        "examNoteBn": "পদ্মার প্রধান শাখানদী গড়াই দক্ষিণে মধুমতি ও পরে বলেশ্বর নামে প্রবাহিত হয়ে সুন্দরবনের পূর্ব সীমানা তৈরি করে।",
        "keywords": ["গড়াই", "মধুমতি", "বলেশ্বর", "কুষ্টিয়া", "গোপালগঞ্জ"],
    },
    {
        "id": "rupsha_passur",
        "nameBn": "রূপসা–পশুর",
        "nameEn": "Rupsha-Passur",
        "points": [
            [89.56, 22.84], [89.58, 22.64], [89.60, 22.46], [89.56, 22.22],
            [89.52, 21.94], [89.48, 21.74],
        ],
        "strokeWidth": 2.0,
        "originBn": "খুলনার ভৈরব-আতাই মিলিত হয়ে রূপসা, দক্ষিণে কাজীবাছা হয়ে পশুর",
        "confluenceBn": "সুন্দরবনের হিরণ পয়েন্ট হয়ে বঙ্গোপসাগরে পতিত",
        "lengthKm": 142,
        "examNoteBn": "দেশের দ্বিতীয় বৃহত্তম সমুদ্রবন্দর 'মোংলা' পশুর নদীর তীরে অবস্থিত।",
        "keywords": ["পশুর", "রূপসা", "মোংলা", "খুলনা", "সুন্দরবন"],
    },
    {
        "id": "arial_khan",
        "nameBn": "আড়িয়াল খাঁ–কীর্তনখোলা",
        "nameEn": "Arial Khan-Kirtonkhola",
        "points": [
            [90.10, 23.46], [90.16, 23.24], [90.24, 22.96], [90.36, 22.70],
            [90.34, 22.40], [90.32, 22.02],
        ],
        "strokeWidth": 1.8,
        "originBn": "পদ্মার শাখানদী আড়িয়াল খাঁ (ফরিদপুর-মাদারীপুর)",
        "confluenceBn": "বরিশাল-পটুয়াখালী হয়ে তেঁতুলিয়া-পায়রা চ্যানেলে বঙ্গোপসাগরে",
        "lengthKm": 160,
        "examNoteBn": "বরিশাল শহর কীর্তনখোলা নদীর তীরে অবস্থিত; আড়িয়াল খাঁ মাদারীপুর-বরিশালের প্রধান নদ।",
        "keywords": ["কীর্তনখোলা", "আড়িয়াল খাঁ", "বরিশাল", "মাদারীপুর"],
    },
    {
        "id": "korotoa",
        "nameBn": "করতোয়া–আত্রাই",
        "nameEn": "Korotoa-Atrai",
        "points": [
            [88.62, 26.35], [88.90, 25.95], [89.18, 25.55], [89.32, 25.18],
            [89.37, 24.96], [89.42, 24.64], [89.56, 24.30],
        ],
        "strokeWidth": 1.6,
        "originBn": "দার্জিলিং-জলপাইগুড়ি হয়ে পঞ্চগড় দিয়ে বাংলাদেশে প্রবেশ",
        "confluenceBn": "বগুড়া (মহাস্থানগড়) হয়ে সিরাজগঞ্জে যমুনা-হুরাসাগর প্রণালীতে",
        "lengthKm": 215,
        "examNoteBn": "প্রাচীন বাংলার নগরী মহাস্থানগড় (পুণ্ড্রনগর) করতোয়া নদীর তীরে গড়ে উঠেছিল।",
        "keywords": ["করতোয়া", "মহাস্থানগড়", "বগুড়া", "আত্রাই"],
    },
    {
        "id": "sangu",
        "nameBn": "সাঙ্গু (শঙ্খ)",
        "nameEn": "Sangu",
        "points": [
            [92.54, 21.52], [92.44, 21.82], [92.34, 22.05], [92.22, 22.20],
            [92.04, 22.18], [91.85, 22.14],
        ],
        "strokeWidth": 1.7,
        "originBn": "মিয়ানমার-বান্দরবান সীমান্তের আরাকান পাহাড়",
        "confluenceBn": "বান্দরবান ও চট্টগ্রামের আনোয়ারা হয়ে বঙ্গোপসাগরে পতিত",
        "lengthKm": 173,
        "examNoteBn": "দক্ষিণ থেকে উত্তরে প্রবাহিত ব্যতিক্রমী পার্বত্য নদী; এর নামেই বঙ্গোপসাগরের 'সাঙ্গু গ্যাসক্ষেত্র'।",
        "keywords": ["সাঙ্গু", "শঙ্খ", "বান্দরবান", "সাঙ্গু গ্যাসক্ষেত্র"],
    },
    {
        "id": "naf",
        "nameBn": "নাফ নদী",
        "nameEn": "Naf River",
        "points": [
            [92.22, 21.22], [92.26, 21.02], [92.30, 20.86], [92.32, 20.73],
        ],
        "strokeWidth": 1.8,
        "originBn": "মিয়ানমারের আরাকান পাহাড়",
        "confluenceBn": "টেকনাফের শাহপরীর দ্বীপের কাছে বঙ্গোপসাগরে পতিত",
        "lengthKm": 63,
        "examNoteBn": "বাংলাদেশ ও মিয়ানমারকে বিভক্তকারী সীমান্ত নদী (দৈর্ঘ্য প্রায় ৫৬–৬৩ কিমি)।",
        "keywords": ["নাফ নদী", "টেকনাফ", "মিয়ানমার", "সীমান্ত নদী"],
    },
]

INDIA_BORDER_DISTRICTS = [
    # Rangpur (6)
    "panchagarh", "thakurgaon", "dinajpur", "nilphamari", "lalmonirhat", "kurigram",
    # Rajshahi (4)
    "joypurhat", "naogaon", "chapainawabganj", "rajshahi",
    # Khulna (6)
    "kushtia", "meherpur", "chuadanga", "jhenaidah", "jashore", "satkhira",
    # Mymensingh (4)
    "jamalpur", "sherpur", "mymensingh", "netrakona",
    # Sylhet (4)
    "sunamganj", "sylhet", "moulvibazar", "habiganj",
    # Chattogram (6)
    "brahmanbaria", "cumilla", "feni", "chattogram", "khagrachhari", "rangamati",
]

MYANMAR_BORDER_DISTRICTS = ["rangamati", "bandarban", "coxs_bazar"]

COASTAL_DIRECT_DISTRICTS = [
    "satkhira", "khulna", "bagerhat", "pirojpur", "barguna", "patuakhali",
    "bhola", "lakshmipur", "noakhali", "feni", "chattogram", "coxs_bazar",
]

BORDERS: list[dict[str, Any]] = [
    {
        "id": "india",
        "labelBn": "বাংলাদেশ–ভারত সীমান্ত (৪,১৫৬ কিমি · ৩০ জেলা)",
        "country": "india",
        "lengthKm": 4156,
        "districtIds": INDIA_BORDER_DISTRICTS,
        "color": "#10B981",
        "noteBn": "বিশ্বের ৫ম দীর্ঘতম স্থলসীমান্ত (৪,১৫৬ কিমি); ভারতের ৫টি রাজ্য (পশ্চিমবঙ্গ, আসাম, মেঘালয়, ত্রিপুরা, মিজোরাম) সংলগ্ন।",
    },
    {
        "id": "myanmar",
        "labelBn": "বাংলাদেশ–মিয়ানমার সীমান্ত (২৭১ কিমি · ৩ জেলা)",
        "country": "myanmar",
        "lengthKm": 271,
        "districtIds": MYANMAR_BORDER_DISTRICTS,
        "color": "#F97316",
        "noteBn": "রাঙামাটি, বান্দরবান ও কক্সবাজার — এই ৩ জেলা মিয়ানমার সংলগ্ন; নাফ নদী সীমান্ত বিভক্তকারী নদী।",
    },
    {
        "id": "bay_of_bengal",
        "labelBn": "বঙ্গোপসাগর উপকূলরেখা (৭১১ কিমি · ১২ সরাসরি উপকূলীয় জেলা)",
        "country": "bay_of_bengal",
        "lengthKm": 711,
        "districtIds": COASTAL_DIRECT_DISTRICTS,
        "color": "#0284C7",
        "noteBn": "মোট সমুদ্রসীমা বিজয়ের পর বাংলাদেশের সমুদ্র অঞ্চল ১,১৮,৮১৩ বর্গকিমি (মিয়ানমার ২০১২, ভারত ২০১৪)।",
    },
]

PORT_MARKERS: list[dict[str, Any]] = [
    {
        "id": "port_ctg",
        "titleBn": "চট্টগ্রাম সমুদ্রবন্দর",
        "titleEn": "Chattogram Port",
        "subtitleBn": "দেশের প্রধান সমুদ্রবন্দর · কর্ণফুলী মোহনা",
        "categoryBn": "সমুদ্রবন্দর",
        "lon": 91.81, "lat": 22.31, "districtId": "chattogram",
        "color": "#0284C7", "icon": "port",
        "examNoteBn": "দেশের ৯০%+ সমুদ্রবাণিজ্য পরিচালিত হয়; ১৮৮৭ সালে পোর্ট কমিশনার্স অ্যাক্টের মাধ্যমে আনুষ্ঠানিক যাত্রা।",
        "keywords": ["চট্টগ্রাম বন্দর", "কর্ণফুলী", "সমুদ্রবন্দর"],
    },
    {
        "id": "port_mongla",
        "titleBn": "মোংলা সমুদ্রবন্দর",
        "titleEn": "Mongla Port",
        "subtitleBn": "২য় বৃহত্তম সমুদ্রবন্দর · পশুর নদী",
        "categoryBn": "সমুদ্রবন্দর",
        "lon": 89.60, "lat": 22.47, "districtId": "bagerhat",
        "color": "#0284C7", "icon": "port",
        "examNoteBn": "বাগেরহাটের মোংলায় পশুর নদীর তীরে অবস্থিত; ১৯৫০ সালে 'চালনা বন্দর' নামে যাত্রা শুরু।",
        "keywords": ["মোংলা", "পশুর", "চালনা", "বাগেরহাট"],
    },
    {
        "id": "port_payra",
        "titleBn": "পায়রা সমুদ্রবন্দর",
        "titleEn": "Payra Port",
        "subtitleBn": "৩য় সমুদ্রবন্দর · কলাপাড়া, পটুয়াখালী",
        "categoryBn": "সমুদ্রবন্দর",
        "lon": 90.28, "lat": 21.96, "districtId": "patuakhali",
        "color": "#0284C7", "icon": "port",
        "examNoteBn": "রাবনাবাদ চ্যানেলে অবস্থিত; ২০১৩ সালে ভিত্তিপ্রস্তর স্থাপন ও ২০১৬ সালে অপারেশনাল কার্যক্রম শুরু।",
        "keywords": ["পায়রা বন্দর", "পটুয়াখালী", "কলাপাড়া", "রাবনাবাদ"],
    },
    {
        "id": "port_matarbari",
        "titleBn": "মাতারবাড়ী গভীর সমুদ্রবন্দর",
        "titleEn": "Matarbari Deep Sea Port",
        "subtitleBn": "দেশের প্রথম গভীর সমুদ্রবন্দর · মহেশখালী",
        "categoryBn": "গভীর সমুদ্রবন্দর",
        "lon": 91.87, "lat": 21.70, "districtId": "coxs_bazar",
        "color": "#0369A1", "icon": "port",
        "examNoteBn": "কক্সবাজারের মহেশখালীতে জাইকা (JICA)-এর অর্থায়নে নির্মিত দেশের প্রথম গভীর সমুদ্রবন্দর ও ১২০০ মেগাওয়াট বিদ্যুৎকেন্দ্র।",
        "keywords": ["মাতারবাড়ী", "গভীর সমুদ্রবন্দর", "মহেশখালী", "জাইকা"],
    },
    {
        "id": "lp_benapole",
        "titleBn": "বেনাপোল স্থলবন্দর",
        "titleEn": "Benapole Land Port",
        "subtitleBn": "দেশের বৃহত্তম স্থলবন্দর · শার্শা, যশোর",
        "categoryBn": "স্থলবন্দর",
        "lon": 88.90, "lat": 23.04, "districtId": "jashore",
        "color": "#0D9488", "icon": "border",
        "examNoteBn": "বাংলাদেশ-ভারত স্থলবাণিজ্যের প্রায় ৮০% বেনাপোল-পেট্রাপোল স্থলবন্দর দিয়ে সম্পন্ন হয়।",
        "keywords": ["বেনাপোল", "পেট্রাপোল", "যশোর", "স্থলবন্দর"],
    },
    {
        "id": "lp_banglabandha",
        "titleBn": "বাংলাবান্ধা স্থলবন্দর",
        "titleEn": "Banglabandha Land Port",
        "subtitleBn": "চতুর্রাষ্ট্রীয় বন্দর · তেঁতুলিয়া, পঞ্চগড়",
        "categoryBn": "স্থলবন্দর",
        "lon": 88.41, "lat": 26.62, "districtId": "panchagarh",
        "color": "#0D9488", "icon": "border",
        "examNoteBn": "বাংলাদেশ-ভারত-নেপাল-ভুটান (BBIN) চার দেশের সাথে যুক্ত একমাত্র স্থলবন্দর।",
        "keywords": ["বাংলাবান্ধা", "তেঁতুলিয়া", "পঞ্চগড়", "নেপাল"],
    },
    {
        "id": "lp_burimari",
        "titleBn": "বুড়িমারী স্থলবন্দর",
        "titleEn": "Burimari Land Port",
        "subtitleBn": "পাটগ্রাম, লালমনিরহাট (ভারত-ভুটান রুট)",
        "categoryBn": "স্থলবন্দর",
        "lon": 88.93, "lat": 26.41, "districtId": "lalmonirhat",
        "color": "#0D9488", "icon": "border",
        "examNoteBn": "ভুটান ও উত্তর-পূর্ব ভারতের সাথে পাথর ও পণ্য আমদানির অন্যতম প্রধান স্থলবন্দর।",
        "keywords": ["বুড়িমারী", "লালমনিরহাট", "ভুটান"],
    },
    {
        "id": "lp_hili",
        "titleBn": "হিলি স্থলবন্দর",
        "titleEn": "Hili Land Port",
        "subtitleBn": "হাকিমপুর, দিনাজপুর",
        "categoryBn": "স্থলবন্দর",
        "lon": 89.01, "lat": 25.28, "districtId": "dinajpur",
        "color": "#0D9488", "icon": "border",
        "examNoteBn": "দেশের ২য় বৃহত্তম স্থলবন্দরগুলোর একটি; হিলি রেললাইনটি সীমান্ত ঘেঁষে গেছে।",
        "keywords": ["হিলি", "দিনাজপুর", "হাকিমপুর"],
    },
    {
        "id": "lp_sonamasjid",
        "titleBn": "সোনামসজিদ স্থলবন্দর",
        "titleEn": "Sonamasjid Land Port",
        "subtitleBn": "শিবগঞ্জ, চাঁপাইনবাবগঞ্জ",
        "categoryBn": "স্থলবন্দর",
        "lon": 88.13, "lat": 24.83, "districtId": "chapainawabganj",
        "color": "#0D9488", "icon": "border",
        "examNoteBn": "পশ্চিমবঙ্গের মাহাদীপুর সীমান্ত সংলগ্ন ব্যস্ত স্থলবন্দর।",
        "keywords": ["সোনামসজিদ", "চাঁপাইনবাবগঞ্জ"],
    },
    {
        "id": "lp_bhomra",
        "titleBn": "ভোমরা স্থলবন্দর",
        "titleEn": "Bhomra Land Port",
        "subtitleBn": "সাতক্ষীরা সদর (কলকাতার নিকটতম)",
        "categoryBn": "স্থলবন্দর",
        "lon": 88.95, "lat": 22.68, "districtId": "satkhira",
        "color": "#0D9488", "icon": "border",
        "examNoteBn": "কলকাতা থেকে সবচেয়ে কম দূরত্বের স্থলবন্দর ভোমরা (ঘোজাডাঙ্গা সীমান্ত)।",
        "keywords": ["ভোমরা", "সাতক্ষীরা"],
    },
    {
        "id": "lp_akhaura",
        "titleBn": "আখাউড়া স্থলবন্দর",
        "titleEn": "Akhaura Land Port",
        "subtitleBn": "ব্রাহ্মণবাড়িয়া–আগরতলা রেল ও স্থল রুট",
        "categoryBn": "স্থলবন্দর",
        "lon": 91.22, "lat": 23.86, "districtId": "brahmanbaria",
        "color": "#0D9488", "icon": "border",
        "examNoteBn": "ভারতের ত্রিপুরা (আগরতলা)-এর সাথে সরাসরি রেল ও বাণিজ্য সংযোগের প্রধান দ্বার।",
        "keywords": ["আখাউড়া", "আগরতলা", "ব্রাহ্মণবাড়িয়া"],
    },
    {
        "id": "lp_tamabil",
        "titleBn": "তামাবিল স্থলবন্দর",
        "titleEn": "Tamabil Land Port",
        "subtitleBn": "গোয়াইনঘাট, সিলেট (মেঘালয় রুট)",
        "categoryBn": "স্থলবন্দর",
        "lon": 92.04, "lat": 25.17, "districtId": "sylhet",
        "color": "#0D9488", "icon": "border",
        "examNoteBn": "ভারতের মেঘালয় (ডাউকি) থেকে কয়লা ও চুনাপাথর আমদানির প্রধান স্থলবন্দর।",
        "keywords": ["তামাবিল", "ডাউকি", "সিলেট"],
    },
    {
        "id": "lp_teknaf",
        "titleBn": "টেকনাফ স্থলবন্দর",
        "titleEn": "Teknaf Land Port",
        "subtitleBn": "কক্সবাজার · মিয়ানমার সীমান্তের একমাত্র স্থলবন্দর",
        "categoryBn": "স্থলবন্দর",
        "lon": 92.28, "lat": 20.87, "districtId": "coxs_bazar",
        "color": "#EA580C", "icon": "border",
        "examNoteBn": "বাংলাদেশ-মিয়ানমার বাণিজ্যের একমাত্র স্থলবন্দর (নাফ নদীর তীরে)।",
        "keywords": ["টেকনাফ", "মিয়ানমার", "কক্সবাজার"],
    },
    {
        "id": "mega_padma_bridge",
        "titleBn": "পদ্মা বহুমুখী সেতু",
        "titleEn": "Padma Multipurpose Bridge",
        "subtitleBn": "৬.১৫ কিমি · মাওয়া (মুন্সীগঞ্জ)–জাজিরা (শরীয়তপুর)",
        "categoryBn": "মেগা প্রকল্প",
        "lon": 90.26, "lat": 23.45, "districtId": "munshiganj",
        "color": "#7C3AED", "icon": "energy",
        "examNoteBn": "নিজস্ব অর্থায়নে নির্মিত দেশের দীর্ঘতম সেতু (৬.১৫ কিমি, ৪১ স্প্যান, ৪২ পিলার); উদ্বোধন ২৫ জুন ২০২২।",
        "keywords": ["পদ্মা সেতু", "মাওয়া", "জাজিরা", "৬.১৫"],
    },
    {
        "id": "mega_karnaphuli_tunnel",
        "titleBn": "কর্ণফুলী টানেল",
        "titleEn": "Karnaphuli Tunnel",
        "subtitleBn": "৩.৩২ কিমি · পতেঙ্গা–আনোয়ারা, চট্টগ্রাম",
        "categoryBn": "মেগা প্রকল্প",
        "lon": 91.81, "lat": 22.24, "districtId": "chattogram",
        "color": "#7C3AED", "icon": "energy",
        "examNoteBn": "দক্ষিণ এশিয়ার প্রথম নদীর তলদেশের সড়ক টানেল (মূল টানেল ৩.৩২ কিমি); উদ্বোধন ২৮ অক্টোবর ২০২৩।",
        "keywords": ["কর্ণফুলী টানেল", "চট্টগ্রাম", "আনোয়ারা"],
    },
    {
        "id": "mega_rooppur",
        "titleBn": "রূপপুর পারমাণবিক বিদ্যুৎকেন্দ্র",
        "titleEn": "Rooppur Nuclear Power Plant",
        "subtitleBn": "২,৪০০ মেগাওয়াট · ঈশ্বরদী, পাবনা",
        "categoryBn": "মেগা প্রকল্প",
        "lon": 89.05, "lat": 24.07, "districtId": "pabna",
        "color": "#DC2626", "icon": "energy",
        "examNoteBn": "রাশিয়ার রোসাটমের সহায়তায় নির্মিত দেশের প্রথম পারমাণবিক বিদ্যুৎকেন্দ্র (২×১২০০ মেগাওয়াট); বাংলাদেশ ৩৩তম পারমাণবিক শক্তি ক্লাবে।",
        "keywords": ["রূপপুর", "পারমাণবিক", "পাবনা", "ঈশ্বরদী", "রোসাটম"],
    },
    {
        "id": "mega_jamuna_bridge",
        "titleBn": "যমুনা সেতু ও রেলসেতু",
        "titleEn": "Jamuna Bridge & Rail Bridge",
        "subtitleBn": "৪.৮ কিমি · সিরাজগঞ্জ–টাঙ্গাইল",
        "categoryBn": "মেগা প্রকল্প",
        "lon": 89.78, "lat": 24.40, "districtId": "sirajganj",
        "color": "#7C3AED", "icon": "energy",
        "examNoteBn": "যমুনা বহুমুখী সেতু (১৯৯৮, দৈর্ঘ্য ৪.৮ কিমি) ও পাশে ডুয়েল গেজ ডাবল ট্র্যাক যমুনা রেলসেতু (৪.৮ কিমি)।",
        "keywords": ["যমুনা সেতু", "সিরাজগঞ্জ", "টাঙ্গাইল"],
    },
    {
        "id": "mega_dhaka_metro",
        "titleBn": "ঢাকা মেট্রোরেল (MRT-6)",
        "titleEn": "Dhaka Metro Rail",
        "subtitleBn": "উত্তরা–মতিঝিল (২০.১ কিমি) · প্রথম বিদ্যুৎচালিত রেল",
        "categoryBn": "মেগা প্রকল্প",
        "lon": 90.39, "lat": 23.79, "districtId": "dhaka",
        "color": "#7C3AED", "icon": "city",
        "examNoteBn": "২৮ ডিসেম্বর ২০২২ বাংলাদেশের প্রথম মেট্রোরেল (MRT Line-6) উদ্বোধন হয় (জাইকা অর্থায়ন)।",
        "keywords": ["মেট্রোরেল", "ঢাকা", "এমআরটি"],
    },
]

SECTOR_MARKERS: list[dict[str, Any]] = [
    {
        "id": "sec_1", "titleBn": "সেক্টর ১ (চট্টগ্রাম–পার্বত্য চট্টগ্রাম)", "titleEn": "Sector 1",
        "subtitleBn": "কমান্ডার: মেজর জিয়াউর রহমান ও মেজর রফিকুল ইসলাম", "categoryBn": "মুক্তিযুদ্ধ সেক্টর",
        "lon": 92.05, "lat": 22.58, "districtId": "chattogram", "color": "#DC2626", "icon": "sector",
        "examNoteBn": "চট্টগ্রাম, পার্বত্য চট্টগ্রাম ও ফেনী নদীর পূর্বাঞ্চল; সদর দপ্তর: হরিণা (ভারত)।",
        "keywords": ["সেক্টর ১", "জিয়াউর রহমান", "রফিকুল ইসলাম", "হরিণা"],
    },
    {
        "id": "sec_2", "titleBn": "সেক্টর ২ (ঢাকা–কুমিল্লা–নোয়াখালী)", "titleEn": "Sector 2",
        "subtitleBn": "কমান্ডার: মেজর খালেদ মোশাররফ ও মেজর এ টি এম হায়দার", "categoryBn": "মুক্তিযুদ্ধ সেক্টর",
        "lon": 90.95, "lat": 23.45, "districtId": "cumilla", "color": "#E11D48", "icon": "sector",
        "examNoteBn": "ঢাকা, কুমিল্লা, নোয়াখালী ও ফরিদপুরের অংশ; বিখ্যাত 'ক্র্যাক প্লাটুন' এই সেক্টরের অধীনে ছিল; সদর দপ্তর: মেলাঘর।",
        "keywords": ["সেক্টর ২", "খালেদ মোশাররফ", "ক্র্যাক প্লাটুন", "মেলাঘর"],
    },
    {
        "id": "sec_3", "titleBn": "সেক্টর ৩ (হবিগঞ্জ–ব্রাহ্মণবাড়িয়া–কিশোরগঞ্জ–গাজীপুর)", "titleEn": "Sector 3",
        "subtitleBn": "কমান্ডার: মেজর কে এম সফিউল্লাহ ও মেজর এ এন এম নূরুজ্জামান", "categoryBn": "মুক্তিযুদ্ধ সেক্টর",
        "lon": 91.18, "lat": 24.18, "districtId": "habiganj", "color": "#EA580C", "icon": "sector",
        "examNoteBn": "হবিগঞ্জ, ব্রাহ্মণবাড়িয়া (উত্তর), কিশোরগঞ্জ, নরসিংদী ও গাজীপুর; সদর দপ্তর: হেজামারা/সিমনা।",
        "keywords": ["সেক্টর ৩", "কে এম সফিউল্লাহ", "তেলিয়াপাড়া"],
    },
    {
        "id": "sec_4", "titleBn": "সেক্টর ৪ (সিলেট পূর্ব ও মৌলভীবাজার)", "titleEn": "Sector 4",
        "subtitleBn": "কমান্ডার: মেজর চিত্তরঞ্জন (সি আর) দত্ত", "categoryBn": "মুক্তিযুদ্ধ সেক্টর",
        "lon": 92.02, "lat": 24.55, "districtId": "moulvibazar", "color": "#D97706", "icon": "sector",
        "examNoteBn": "সিলেটের পূর্বাঞ্চল ও মৌলভীবাজার (খোয়াই-শায়েস্তাগঞ্জ রেললাইন পূর্ব); সদর দপ্তর: করিমগঞ্জ/মাসিমপুর।",
        "keywords": ["সেক্টর ৪", "সি আর দত্ত", "মৌলভীবাজার"],
    },
    {
        "id": "sec_5", "titleBn": "সেক্টর ৫ (সিলেট পশ্চিম ও সুনামগঞ্জ)", "titleEn": "Sector 5",
        "subtitleBn": "কমান্ডার: মেজর মীর শওকত আলী", "categoryBn": "মুক্তিযুদ্ধ সেক্টর",
        "lon": 91.50, "lat": 25.02, "districtId": "sunamganj", "color": "#CA8A04", "icon": "sector",
        "examNoteBn": "সিলেটের পশ্চিমাঞ্চল ও সুনামগঞ্জ (দুর্গাপুর থেকে ডাউকি পর্যন্ত); সদর দপ্তর: বাঁশতলা।",
        "keywords": ["সেক্টর ৫", "মীর শওকত আলী", "বাঁশতলা", "সুনামগঞ্জ"],
    },
    {
        "id": "sec_6", "titleBn": "সেক্টর ৬ (রংপুর ও দিনাজপুর উত্তর)", "titleEn": "Sector 6",
        "subtitleBn": "কমান্ডার: উইং কমান্ডার এম কে বাশার", "categoryBn": "মুক্তিযুদ্ধ সেক্টর",
        "lon": 89.10, "lat": 25.92, "districtId": "lalmonirhat", "color": "#16A34A", "icon": "sector",
        "examNoteBn": "একমাত্র সেক্টর যার সদর দপ্তর বাংলাদেশের অভ্যন্তরে ছিল (বুড়িমারী, পাটগ্রাম, লালমনিরহাট)! অত্যন্ত জনপ্রিয় বিসিএস প্রশ্ন।",
        "keywords": ["সেক্টর ৬", "এম কে বাশার", "বুড়িমারী", "পাটগ্রাম"],
    },
    {
        "id": "sec_7", "titleBn": "সেক্টর ৭ (রাজশাহী–বগুড়া–পাবনা–দিনাজপুর দক্ষিণ)", "titleEn": "Sector 7",
        "subtitleBn": "কমান্ডার: মেজর নাজমুল হক ও মেজর কাজী নুরুজ্জামান", "categoryBn": "মুক্তিযুদ্ধ সেক্টর",
        "lon": 88.95, "lat": 24.75, "districtId": "naogaon", "color": "#0D9488", "icon": "sector",
        "examNoteBn": "রাজশাহী, পাবনা, বগুড়া ও দিনাজপুরের দক্ষিণাঞ্চল; সদর দপ্তর: তরঙ্গপুর (পশ্চিমবঙ্গ)।",
        "keywords": ["সেক্টর ৭", "কাজী নুরুজ্জামান", "নাজমুল হক", "তরঙ্গপুর"],
    },
    {
        "id": "sec_8", "titleBn": "সেক্টর ৮ (কুষ্টিয়া–যশোর–খুলনা–ফরিদপুর)", "titleEn": "Sector 8",
        "subtitleBn": "কমান্ডার: মেজর আবু ওসমান চৌধুরী ও মেজর এম এ মঞ্জুর", "categoryBn": "মুক্তিযুদ্ধ সেক্টর",
        "lon": 89.12, "lat": 23.42, "districtId": "jhenaidah", "color": "#0284C7", "icon": "sector",
        "examNoteBn": "কুষ্টিয়া, মেহেরপুর (মুজিবনগর), যশোর, খুলনার একাংশ ও ফরিদপুরের পশ্চিম; সদর দপ্তর: বেনাপোল/কল্যাণী।",
        "keywords": ["সেক্টর ৮", "আবু ওসমান চৌধুরী", "এম এ মঞ্জুর", "মুজিবনগর"],
    },
    {
        "id": "sec_9", "titleBn": "সেক্টর ৯ (বরিশাল–পটুয়াখালী–খুলনা দক্ষিণ)", "titleEn": "Sector 9",
        "subtitleBn": "কমান্ডার: মেজর এম এ জলিল ও মেজর জয়নুল আবেদিন", "categoryBn": "মুক্তিযুদ্ধ সেক্টর",
        "lon": 90.15, "lat": 22.52, "districtId": "barishal", "color": "#2563EB", "icon": "sector",
        "examNoteBn": "বরিশাল, পটুয়াখালী, সুন্দরবন ও খুলনা-সাতক্ষীরা দক্ষিণাঞ্চল; সদর দপ্তর: হাসনাবাদ (পশ্চিমবঙ্গ)।",
        "keywords": ["সেক্টর ৯", "এম এ জলিল", "হাসনাবাদ", "বরিশাল"],
    },
    {
        "id": "sec_10", "titleBn": "সেক্টর ১০ (নৌ কমান্ডো · অপারেশন জ্যাকপট)", "titleEn": "Sector 10 (Naval)",
        "subtitleBn": "কোনো নিয়মিত সেক্টর কমান্ডার ছিল না · নৌপথ ও সমুদ্রবন্দর", "categoryBn": "মুক্তিযুদ্ধ সেক্টর",
        "lon": 90.78, "lat": 21.82, "districtId": "bhola", "color": "#1D4ED8", "icon": "sector",
        "examNoteBn": "একমাত্র ব্যতিক্রমী সেক্টর — কোনো নির্দিষ্ট স্থলসীমানা ও নিয়মিত কমান্ডার ছিল না; ১৫ আগস্ট ১৯৭১ 'অপারেশন জ্যাকপট' পরিচালিত হয়।",
        "keywords": ["সেক্টর ১০", "নৌ কমান্ডো", "অপারেশন জ্যাকপট"],
    },
    {
        "id": "sec_11", "titleBn": "সেক্টর ১১ (ময়মনসিংহ–টাঙ্গাইল–জামালপুর)", "titleEn": "Sector 11",
        "subtitleBn": "কমান্ডার: মেজর আবু তাহের ও স্কো. লি. হামিদুল্লাহ খান", "categoryBn": "মুক্তিযুদ্ধ সেক্টর",
        "lon": 90.15, "lat": 24.85, "districtId": "mymensingh", "color": "#7C3AED", "icon": "sector",
        "examNoteBn": "কিশোরগঞ্জ ব্যতীত ময়মনসিংহ, জামালপুর, শেরপুর, নেত্রকোণা ও টাঙ্গাইল; সদর দপ্তর: মহেন্দ্রগঞ্জ; কামালপুর রণাঙ্গন বিখ্যাত।",
        "keywords": ["সেক্টর ১১", "আবু তাহের", "হামিদুল্লাহ খান", "মহেন্দ্রগঞ্জ", "কামালপুর"],
    },
]


# ---------------------------------------------------------------------------
# Categories
# ---------------------------------------------------------------------------

CATEGORIES: list[dict[str, Any]] = [
    {
        "id": "administration",
        "labelBn": "প্রশাসন ও কাঠামো",
        "shortLabelBn": "প্রশাসন",
        "accentColor": "#2563EB",
        "layerIds": ["divisions", "districts", "upazila_thana", "administration"],
    },
    {
        "id": "history",
        "labelBn": "ইতিহাস ও ঐতিহ্য",
        "shortLabelBn": "ইতিহাস",
        "accentColor": "#D97706",
        "layerIds": ["janapada", "empires", "liberation_1971", "history_tradition"],
    },
    {
        "id": "geography",
        "labelBn": "ভূগোল ও প্রকৃতি",
        "shortLabelBn": "ভূগোল",
        "accentColor": "#059669",
        "layerIds": ["geography", "rivers", "forests", "weather", "disaster"],
    },
    {
        "id": "economy",
        "labelBn": "অর্থনীতি ও যোগাযোগ",
        "shortLabelBn": "অর্থনীতি",
        "accentColor": "#0284C7",
        "layerIds": ["borders", "ports_trade", "economics"],
    },
    {
        "id": "society",
        "labelBn": "সমাজ ও মানুষ",
        "shortLabelBn": "সমাজ",
        "accentColor": "#9333EA",
        "layerIds": ["old_population", "population_life", "education", "social_life"],
    },
]


# ---------------------------------------------------------------------------
# Build All 20 Layers
# ---------------------------------------------------------------------------

def build_layers(geo: dict[str, Any]) -> list[dict[str, Any]]:
    divisions = {d["id"]: d for d in geo["divisions"]}
    districts = {d["id"]: d for d in geo["districts"]}
    all_ids = sorted(districts.keys())

    layers: list[dict[str, Any]] = []

    # =========================================================================
    # CATEGORY 1: ADMINISTRATION (4 layers)
    # =========================================================================

    # 1. divisions
    div_vals = {}
    for did in all_ids:
        dist = districts[did]
        div = divisions[dist["divisionId"]]
        div_vals[did] = make_datum(
            div["nameBn"],
            div["id"],
            div["color"],
            div["darkColor"],
            f"{dist['nameBn']} জেলা {div['nameBn']}-এর অন্তর্ভুক্ত (প্রতিষ্ঠা {bn_num(div['establishedYear'])} সাল, মোট জেলা {bn_num(div['districtCount'])}টি, উপজেলা {bn_num(div['upazilaCount'])}টি)।",
            div["districtCount"],
        )

    div_hq_coords = {
        "dhaka": (90.41, 23.75), "chattogram": (91.83, 22.36), "rajshahi": (88.60, 24.37),
        "khulna": (89.55, 22.82), "barishal": (90.37, 22.70), "sylhet": (91.87, 24.90),
        "rangpur": (89.25, 25.75), "mymensingh": (90.40, 24.75),
    }
    div_markers = [
        {
            "id": f"div_hq_{div_id}",
            "titleBn": f"{divisions[div_id]['nameBn']} সদর",
            "titleEn": f"{divisions[div_id]['nameEn']} Division HQ",
            "subtitleBn": f"প্রতিষ্ঠা {bn_num(divisions[div_id]['establishedYear'])} · জেলা {bn_num(divisions[div_id]['districtCount'])} · উপজেলা {bn_num(divisions[div_id]['upazilaCount'])}",
            "categoryBn": "বিভাগীয় সদর",
            "lon": lon, "lat": lat, "districtId": div_id,
            "color": divisions[div_id]["color"], "icon": "capital",
            "examNoteBn": divisions[div_id]["examHighlights"][0],
            "keywords": [divisions[div_id]["nameBn"], divisions[div_id]["headquartersBn"], "বিভাগ"],
        }
        for div_id, (lon, lat) in div_hq_coords.items()
    ]

    layers.append({
        "id": "divisions",
        "categoryId": "administration",
        "titleBn": "বাংলাদেশের ৮টি বিভাগ",
        "shortTitleBn": "বিভাগ (৮টি)",
        "titleEn": "8 Divisions of Bangladesh",
        "summaryBn": "প্রশাসনিক কাঠামোর শীর্ষ স্তর: ৮টি বিভাগ, প্রতিষ্ঠাকাল, আয়তন, জনসংখ্যা ও জেলা-উপজেলা বণ্টন।",
        "visualType": "categorical",
        "legend": [
            {"id": d["id"], "labelBn": f"{d['nameBn']} ({bn_num(d['districtCount'])} জেলা)", "color": d["color"], "darkColor": d["darkColor"]}
            for d in geo["divisions"]
        ],
        "districtValues": div_vals,
        "markers": div_markers,
        "defaultOverlays": ["labels"],
        "examBrief": {
            "highYieldFacts": [
                "আয়তনে বৃহত্তম বিভাগ: চট্টগ্রাম (৩৩,৯০৯ বর্গকিমি); ক্ষুদ্রতম বিভাগ: ময়মনসিংহ (১০,৫৮৪ বর্গকিমি)।",
                "জনসংখ্যায় বৃহত্তম বিভাগ: ঢাকা (৪.৪২ কোটি, ২০২২); ক্ষুদ্রতম বিভাগ: বরিশাল (৯১ লাখ)।",
                "সর্বাধিক জেলা ঢাকায় (১৩টি), সর্বাধিক উপজেলা চট্টগ্রামে (১০৪টি); সর্বনিম্ন জেলা সিলেট ও ময়মনসিংহে (৪টি করে)।",
                "প্রতিষ্ঠাক্রম: ঢাকা-চট্টগ্রাম-রাজশাহী (১৮২৯) → খুলনা (১৯৬০) → বরিশাল (১৯৯৩) → সিলেট (১৯৯৫) → রংপুর (২০১০) → ময়মনসিংহ (২০১৫)।",
            ],
            "mnemonics": [
                "নতুন ৪ বিভাগের ক্রম — 'ব সি র ম' (বরিশাল ১৯৯৩, সিলেট ১৯৯৫, রংপুর ২০১০, ময়মনসিংহ ২০১৫)।",
                "২০১৮ সালে ইংরেজি বানান বদল ৫ জেলা — 'চ কু ব য ব' (Chattogram, Cumilla, Barishal, Jashore, Bogura)।",
            ],
            "commonTraps": [
                "আয়তনে ক্ষুদ্রতম বিভাগ ময়মনসিংহ, কিন্তু জনসংখ্যায় ক্ষুদ্রতম বিভাগ বরিশাল — পরীক্ষায় উল্টে যায়!",
                "জেলা সংখ্যায় ঢাকা (১৩) শীর্ষে, কিন্তু উপজেলা সংখ্যায় চট্টগ্রাম (১০৪) শীর্ষে।",
            ],
            "pyqKeywords": ["বিভাগ", "ময়মনসিংহ বিভাগ", "রংপুর বিভাগ", "চট্টগ্রাম বিভাগ", "বরিশাল বিভাগ", "আয়তনে ক্ষুদ্রতম"],
        },
    })

    # 2. districts (choropleth by areaSqKm)
    area_bins = [
        ("xl", "বৃহত্তম (> ৩,৫০০ বর্গকিমি)", "#0F766E", "#14B8A6"),
        ("lg", "বড় (২,৫০০ – ৩,৫০০)", "#0D9488", "#0D9488"),
        ("md", "মাঝারি (১,৫০০ – ২,৫০০)", "#2DD4BF", "#0F766E"),
        ("sm", "ছোট (১,০০০ – ১,৫০০)", "#99F6E4", "#115E59"),
        ("xs", "ক্ষুদ্রতম (< ১,০০০ বর্গকিমি)", "#CCFBF1", "#134E4A"),
    ]
    dist_area_vals = {}
    for did in all_ids:
        dist = districts[did]
        a = dist["areaSqKm"]
        if a > 3500:
            gid, lbl, c, dc = area_bins[0]
        elif a >= 2500:
            gid, lbl, c, dc = area_bins[1]
        elif a >= 1500:
            gid, lbl, c, dc = area_bins[2]
        elif a >= 1000:
            gid, lbl, c, dc = area_bins[3]
        else:
            gid, lbl, c, dc = area_bins[4]
        extra = ""
        if did == "rangamati":
            extra = " — আয়তনে বাংলাদেশের বৃহত্তম জেলা!"
        elif did == "narayanganj":
            extra = " — আয়তনে বাংলাদেশের ক্ষুদ্রতম জেলা (BBS)!"
        elif did == "meherpur":
            extra = " — খুলনা বিভাগের ক্ষুদ্রতম জেলা।"
        dist_area_vals[did] = make_datum(
            f"{bn_num(a)} বর্গকিমি",
            gid, c, dc,
            f"{dist['nameBn']} জেলার আয়তন {bn_num(a)} বর্গকিমি{extra} বিখ্যাত: {dist['famousForBn']}।",
            a,
        )

    layers.append({
        "id": "districts",
        "categoryId": "administration",
        "titleBn": "৬৪টি জেলা ও আয়তন মানচিত্র",
        "shortTitleBn": "জেলা (৬৪টি)",
        "titleEn": "64 Districts by Area",
        "summaryBn": "দেশের ৬৪ জেলার আয়তন তুলনা, চার প্রান্তের সীমান্ত জেলা ও যেকোনো জেলায় ট্যাপ করে পূর্ণ পরিচিতি।",
        "visualType": "choropleth",
        "legend": [{"id": b[0], "labelBn": b[1], "color": b[2], "darkColor": b[3]} for b in area_bins],
        "districtValues": dist_area_vals,
        "markers": [
            {
                "id": "ext_north", "titleBn": "সর্বউত্তরের স্থান: বাংলাবান্ধা (জায়গীরজোত)",
                "subtitleBn": "তেঁতুলিয়া, পঞ্চগড়", "categoryBn": "ভৌগোলিক প্রান্ত",
                "lon": 88.41, "lat": 26.63, "districtId": "panchagarh", "color": "#0F766E", "icon": "border",
                "examNoteBn": "বাংলাদেশের সর্বউত্তরের জেলা পঞ্চগড়, উপজেলা তেঁতুলিয়া, স্থান বাংলাবান্ধা (জায়গীরজোত)।",
                "keywords": ["বাংলাবান্ধা", "তেঁতুলিয়া", "পঞ্চগড়", "সর্বউত্তরের"],
            },
            {
                "id": "ext_south", "titleBn": "সর্বদক্ষিণের স্থান: ছেঁড়াদ্বীপ (সেন্টমার্টিন)",
                "subtitleBn": "টেকনাফ, কক্সবাজার", "categoryBn": "ভৌগোলিক প্রান্ত",
                "lon": 92.33, "lat": 20.59, "districtId": "coxs_bazar", "color": "#0F766E", "icon": "border",
                "examNoteBn": "সর্বদক্ষিণের জেলা কক্সবাজার, উপজেলা টেকনাফ, স্থান ছেঁড়াদ্বীপ (সেন্টমার্টিনের দক্ষিণে)।",
                "keywords": ["ছেঁড়াদ্বীপ", "সেন্টমার্টিন", "টেকনাফ", "সর্বদক্ষিণের"],
            },
            {
                "id": "ext_east", "titleBn": "সর্বপূর্বের স্থান: আখাইনঠং (থানচি)",
                "subtitleBn": "থানচি, বান্দরবান", "categoryBn": "ভৌগোলিক প্রান্ত",
                "lon": 92.64, "lat": 21.62, "districtId": "bandarban", "color": "#0F766E", "icon": "border",
                "examNoteBn": "সর্বপূর্বের জেলা বান্দরবান, উপজেলা থানচি, স্থান আখাইনঠং।",
                "keywords": ["থানচি", "আখাইনঠং", "বান্দরবান", "সর্বপূর্বের"],
            },
            {
                "id": "ext_west", "titleBn": "সর্বপশ্চিমের স্থান: মনাকষা",
                "subtitleBn": "শিবগঞ্জ, চাঁপাইনবাবগঞ্জ", "categoryBn": "ভৌগোলিক প্রান্ত",
                "lon": 88.08, "lat": 24.67, "districtId": "chapainawabganj", "color": "#0F766E", "icon": "border",
                "examNoteBn": "সর্বপশ্চিমের জেলা চাঁপাইনবাবগঞ্জ, উপজেলা শিবগঞ্জ, স্থান মনাকষা।",
                "keywords": ["মনাকষা", "শিবগঞ্জ", "চাঁপাইনবাবগঞ্জ", "সর্বপশ্চিমের"],
            },
            {
                "id": "dist_largest", "titleBn": "বৃহত্তম জেলা: রাঙামাটি",
                "subtitleBn": "৬,১১৬ বর্গকিমি", "categoryBn": "শীর্ষ রেকর্ড",
                "lon": 92.22, "lat": 22.85, "districtId": "rangamati", "color": "#059669", "icon": "city",
                "examNoteBn": "রাঙামাটি আয়তনে দেশের বৃহত্তম জেলা (৬,১১৬ বর্গকিমি) এবং এর বাঘাইছড়ি দেশের বৃহত্তম উপজেলা।",
                "keywords": ["রাঙামাটি", "বৃহত্তম জেলা", "বাঘাইছড়ি"],
            },
            {
                "id": "dist_smallest", "titleBn": "ক্ষুদ্রতম জেলা: নারায়ণগঞ্জ",
                "subtitleBn": "৬৮৪ বর্গকিমি (বিবিএস)", "categoryBn": "শীর্ষ রেকর্ড",
                "lon": 90.51, "lat": 23.63, "districtId": "narayanganj", "color": "#D97706", "icon": "city",
                "examNoteBn": "বিবিএস অনুযায়ী আয়তনে ক্ষুদ্রতম জেলা নারায়ণগঞ্জ (৬৮৪ বর্গকিমি); ২য় ক্ষুদ্রতম ঝালকাঠি (৭০৭) ও ৩য় মেহেরপুর (৭১৬)।",
                "keywords": ["নারায়ণগঞ্জ", "ক্ষুদ্রতম জেলা", "মেহেরপুর"],
            },
        ],
        "defaultOverlays": ["labels"],
        "examBrief": {
            "highYieldFacts": [
                "১৯৮৪ সালে মহকুমাগুলোকে উন্নীত করে বাংলাদেশে ৬৪টি জেলা গঠন করা হয় (স্বাধীনতার সময় ছিল ১৯টি জেলা)।",
                "চার প্রান্ত: উত্তর—তেঁতুলিয়া (পঞ্চগড়), দক্ষিণ—টেকনাফ/ছেঁড়াদ্বীপ (কক্সবাজার), পূর্ব—থানচি/আখাইনঠং (বান্দরবান), পশ্চিম—শিবগঞ্জ/মনাকষা (চাঁপাইনবাবগঞ্জ)।",
                "আয়তনে বৃহত্তম জেলা রাঙামাটি (৬,১১৬ বর্গকিমি), ক্ষুদ্রতম জেলা নারায়ণগঞ্জ (৬৮৪ বর্গকিমি)।",
                "জনসংখ্যায় বৃহত্তম জেলা ঢাকা (~১.৪৭ কোটি), ক্ষুদ্রতম জেলা বান্দরবান (~৪.৮১ লাখ)।",
            ],
            "mnemonics": [
                "চার প্রান্তের জেলা — 'প ক বা চাঁ' (পঞ্চগড়-উত্তর, কক্সবাজার-দক্ষিণ, বান্দরবান-পূর্ব, চাঁপাইনবাবগঞ্জ-পশ্চিম)।",
            ],
            "commonTraps": [
                "পুরোনো বইয়ে মেহেরপুরকে ক্ষুদ্রতম জেলা বলা হলেও বিবিএসের হালনাগাদ তথ্যে নারায়ণগঞ্জ (৬৮৪ বর্গকিমি) ক্ষুদ্রতম।",
                "বাংলাদেশের একমাত্র দ্বীপ জেলা ভোলা, আর একমাত্র পাহাড়ি দ্বীপ মহেশখালী (কক্সবাজার)।",
            ],
            "pyqKeywords": ["বৃহত্তম জেলা", "ক্ষুদ্রতম জেলা", "সর্বউত্তরের", "সর্বদক্ষিণের", "দ্বীপ জেলা", "৬৪ জেলা"],
        },
    })

    # 3. upazila_thana (choropleth by upazila count)
    upz_bins = [
        ("u_xl", "সর্বাধিক (১২ – ১৭টি উপজেলা)", "#7C2D12", "#EA580C"),
        ("u_lg", "বেশি (৯ – ১১টি উপজেলা)", "#C2410C", "#C2410C"),
        ("u_md", "মাঝারি (৬ – ৮টি উপজেলা)", "#FB923C", "#9A3412"),
        ("u_sm", "কম (৪ – ৫টি উপজেলা)", "#FDBA74", "#7C2D12"),
        ("u_xs", "সর্বনিম্ন (৩টি উপজেলা)", "#FFEDD5", "#431407"),
    ]
    upz_vals = {}
    for did in all_ids:
        dist = districts[did]
        cnt = len(dist["upazilasBn"])
        if cnt >= 12:
            gid, lbl, c, dc = upz_bins[0]
        elif cnt >= 9:
            gid, lbl, c, dc = upz_bins[1]
        elif cnt >= 6:
            gid, lbl, c, dc = upz_bins[2]
        elif cnt >= 4:
            gid, lbl, c, dc = upz_bins[3]
        else:
            gid, lbl, c, dc = upz_bins[4]
        tag = ""
        if did == "cumilla":
            tag = " (দেশে সর্বাধিক!)"
        elif did in ("meherpur", "narail"):
            tag = " (দেশে সর্বনিম্ন!)"
        elif did in ("coxs_bazar", "madaripur", "sunamganj"):
            tag = " (২০২১ সালের সর্বশেষ নতুন উপজেলা অন্তর্ভুক্ত)"
        upz_vals[did] = make_datum(
            f"{bn_num(cnt)}টি উপজেলা",
            gid, c, dc,
            f"{dist['nameBn']} জেলায় মোট {bn_num(cnt)}টি উপজেলা রয়েছে{tag}: {', '.join(dist['upazilasBn'][:6])}{'...' if cnt > 6 else ''}।",
            cnt,
        )

    layers.append({
        "id": "upazila_thana",
        "categoryId": "administration",
        "titleBn": "উপজেলা ও থানা মানচিত্র (৪৯৫টি)",
        "shortTitleBn": "উপজেলা/থানা",
        "titleEn": "495 Upazilas & Thanas",
        "summaryBn": "দেশের ৪৯৫টি উপজেলার জেলাভিত্তিক ঘনত্ব, সর্বশেষ ৩টি উপজেলা ও প্রতিটি জেলার পূর্ণ উপজেলা তালিকা।",
        "visualType": "choropleth",
        "legend": [{"id": b[0], "labelBn": b[1], "color": b[2], "darkColor": b[3]} for b in upz_bins],
        "districtValues": upz_vals,
        "markers": [
            {
                "id": "upz_cumilla", "titleBn": "সর্বাধিক উপজেলা: কুমিল্লা (১৭টি)",
                "subtitleBn": "লালমাই (২০১৭) সহ মোট ১৭টি", "categoryBn": "উপজেলা রেকর্ড",
                "lon": 91.18, "lat": 23.46, "districtId": "cumilla", "color": "#C2410C", "icon": "city",
                "examNoteBn": "কুমিল্লায় সর্বাধিক ১৭টি উপজেলা; ২য় অবস্থানে চট্টগ্রাম (১৫টি)।",
                "keywords": ["কুমিল্লা", "১৭টি উপজেলা", "লালমাই"],
            },
            {
                "id": "upz_baghaichhari", "titleBn": "আয়তনে বৃহত্তম উপজেলা: বাঘাইছড়ি",
                "subtitleBn": "রাঙামাটি · ১,৯৩১ বর্গকিমি", "categoryBn": "উপজেলা রেকর্ড",
                "lon": 92.22, "lat": 23.22, "districtId": "rangamati", "color": "#059669", "icon": "city",
                "examNoteBn": "বাঘাইছড়ি (রাঙামাটি) আয়তনে বৃহত্তম উপজেলা; ক্ষুদ্রতম উপজেলা নারায়ণগঞ্জের বন্দর (৫৪ বর্গকিমি)।",
                "keywords": ["বাঘাইছড়ি", "বৃহত্তম উপজেলা", "রাঙামাটি"],
            },
            {
                "id": "upz_eidgaon", "titleBn": "নতুন উপজেলা (২০২১): ঈদগাঁও",
                "subtitleBn": "কক্সবাজার সদর ভেঙে গঠিত (৪৯৩–৪৯৫তম)", "categoryBn": "সর্বশেষ উপজেলা",
                "lon": 92.04, "lat": 21.56, "districtId": "coxs_bazar", "color": "#EA580C", "icon": "city",
                "examNoteBn": "২৬ জুলাই ২০২১ নিকার বৈঠকে সর্বশেষ ৩টি উপজেলা অনুমোদিত হয়: ঈদগাঁও (কক্সবাজার), ডাসার (মাদারীপুর), মধ্যনগর (সুনামগঞ্জ)।",
                "keywords": ["ঈদগাঁও", "ডাসার", "মধ্যনগর", "৪৯৫"],
            },
            {
                "id": "upz_dasar", "titleBn": "নতুন উপজেলা (২০২১): ডাসার",
                "subtitleBn": "মাদারীপুর (কালকিনি ভেঙে)", "categoryBn": "সর্বশেষ উপজেলা",
                "lon": 90.16, "lat": 23.09, "districtId": "madaripur", "color": "#EA580C", "icon": "city",
                "examNoteBn": "মাদারীপুরের কালকিনি ভেঙে ডাসার উপজেলা গঠিত হয় (২০২১)।",
                "keywords": ["ডাসার", "মাদারীপুর", "৪৯৫"],
            },
            {
                "id": "upz_madhyanagar", "titleBn": "নতুন উপজেলা (২০২১): মধ্যনগর",
                "subtitleBn": "সুনামগঞ্জ (ধর্মপাশা ভেঙে)", "categoryBn": "সর্বশেষ উপজেলা",
                "lon": 91.05, "lat": 25.12, "districtId": "sunamganj", "color": "#EA580C", "icon": "city",
                "examNoteBn": "সুনামগঞ্জের ধর্মপাশা ভেঙে মধ্যনগর উপজেলা গঠিত হয় (২০২১)।",
                "keywords": ["মধ্যনগর", "সুনামগঞ্জ", "৪৯৫"],
            },
            {
                "id": "upz_savar", "titleBn": "জনসংখ্যায় বৃহত্তম উপজেলা: সাভার",
                "subtitleBn": "ঢাকা জেলা · ২৩ লাখ+", "categoryBn": "উপজেলা রেকর্ড",
                "lon": 90.26, "lat": 23.86, "districtId": "dhaka", "color": "#2563EB", "icon": "city",
                "examNoteBn": "জনসংখ্যায় বৃহত্তম উপজেলা সাভার (ঢাকা); ক্ষুদ্রতম উপজেলা থানচি (বান্দরবান)।",
                "keywords": ["সাভার", "থানচি", "উপজেলা"],
            },
        ],
        "examBrief": {
            "highYieldFacts": [
                "বাংলাদেশে মোট উপজেলা ৪৯৫টি, থানা ৬৫৭টি (প্রায়), পৌরসভা ৩৩০টি এবং ইউনিয়ন ৪,৫৭৮টি।",
                "সর্বশেষ ৩টি উপজেলা (২৬ জুলাই ২০২১, নিকার ১১৭তম বৈঠক): ঈদগাঁও (কক্সবাজার), ডাসার (মাদারীপুর), মধ্যনগর (সুনামগঞ্জ)।",
                "সর্বাধিক উপজেলা কুমিল্লায় (১৭টি); সর্বনিম্ন মেহেরপুর ও নড়াইলে (৩টি করে)।",
                "আয়তনে বৃহত্তম উপজেলা: বাঘাইছড়ি (রাঙামাটি), ক্ষুদ্রতম: বন্দর (নারায়ণগঞ্জ); জনসংখ্যায় বৃহত্তম: সাভার, ক্ষুদ্রতম: থানচি।",
            ],
            "mnemonics": [
                "২০২১ সালের সর্বশেষ ৩ উপজেলা — 'ঈ ডা ম' (ঈদগাঁও-কক্সবাজার, ডাসার-মাদারীপুর, মধ্যনগর-সুনামগঞ্জ)।",
            ],
            "commonTraps": [
                "উপজেলা ব্যবস্থা প্রবর্তিত হয় ১৯৮২ সালে (প্রথম নির্বাচন ১৯৮৫, বাতিল ১৯৯১, পুনরায় চালু ২০০৯)।",
                "ঢাকা মহানগরীর ৫০টি থানা উপজেলা নয়; ঢাকা জেলায় উপজেলা মাত্র ৫টি (সাভার, ধামরাই, কেরাণীগঞ্জ, নবাবগঞ্জ, দোহার)।",
            ],
            "pyqKeywords": ["উপজেলা", "৪৯৫", "নিকার", "ঈদগাঁও", "ডাসার", "মধ্যনগর", "বাঘাইছড়ি", "থানা"],
        },
    })

    # 4. administration (parliament seats & city corporations)
    seat_bins = [
        ("s_xl", "সর্বাধিক আসন (১১ – ২০টি)", "#1E3A8A", "#3B82F6"),
        ("s_lg", "অধিক আসন (৬ – ১০টি)", "#2563EB", "#2563EB"),
        ("s_md", "মাঝারি আসন (৪ – ৫টি)", "#60A5FA", "#1D4ED8"),
        ("s_sm", "কম আসন (২ – ৩টি)", "#93C5FD", "#1E40AF"),
        ("s_xs", "সর্বনিম্ন আসন (১টি · পার্বত্য)", "#DBEAFE", "#172554"),
    ]
    city_corps = {
        "dhaka": "ঢাকা উত্তর ও ঢাকা দক্ষিণ সিটি কর্পোরেশন",
        "chattogram": "চট্টগ্রাম সিটি কর্পোরেশন",
        "khulna": "খুলনা সিটি কর্পোরেশন",
        "rajshahi": "রাজশাহী সিটি কর্পোরেশন",
        "barishal": "বরিশাল সিটি কর্পোরেশন",
        "sylhet": "সিলেট সিটি কর্পোরেশন",
        "narayanganj": "নারায়ণগঞ্জ সিটি কর্পোরেশন",
        "cumilla": "কুমিল্লা সিটি কর্পোরেশন",
        "rangpur": "রংপুর সিটি কর্পোরেশন",
        "gazipur": "গাজীপুর সিটি কর্পোরেশন (আয়তনে বৃহত্তম)",
        "mymensingh": "ময়মনসিংহ সিটি কর্পোরেশন (সর্বশেষ ১২তম, ২০১৮)",
    }
    seat_vals = {}
    for did in all_ids:
        dist = districts[did]
        s = dist["parliamentSeats"]
        if s >= 11:
            gid, lbl, c, dc = seat_bins[0]
        elif s >= 6:
            gid, lbl, c, dc = seat_bins[1]
        elif s >= 4:
            gid, lbl, c, dc = seat_bins[2]
        elif s >= 2:
            gid, lbl, c, dc = seat_bins[3]
        else:
            gid, lbl, c, dc = seat_bins[4]
        cc_note = f" সিটি কর্পোরেশন: {city_corps[did]}।" if did in city_corps else ""
        seat_vals[did] = make_datum(
            f"{bn_num(s)}টি সংসদীয় আসন",
            gid, c, dc,
            f"{dist['nameBn']} জেলায় জাতীয় সংসদের সরাসরি নির্বাচিত আসন {bn_num(s)}টি।{cc_note}",
            s,
        )

    layers.append({
        "id": "administration",
        "categoryId": "administration",
        "titleBn": "প্রশাসন, সিটি কর্পোরেশন ও সংসদীয় আসন",
        "shortTitleBn": "প্রশাসন ও আসন",
        "titleEn": "Parliamentary Seats & City Corporations",
        "summaryBn": "জাতীয় সংসদের ৩০০ আসনের জেলাভিত্তিক বিন্যাস ও বাংলাদেশের ১২টি সিটি কর্পোরেশন।",
        "visualType": "choropleth",
        "legend": [{"id": b[0], "labelBn": b[1], "color": b[2], "darkColor": b[3]} for b in seat_bins],
        "districtValues": seat_vals,
        "markers": [
            {
                "id": "cc_dhaka", "titleBn": "ঢাকা উত্তর ও দক্ষিণ সিটি (সংসদ আসন ২০)",
                "subtitleBn": "সংসদ ভবন, শেরেবাংলা নগর", "categoryBn": "সিটি কর্পোরেশন",
                "lon": 90.38, "lat": 23.76, "districtId": "dhaka", "color": "#1E3A8A", "icon": "capital",
                "examNoteBn": "ঢাকা জেলায় সর্বাধিক ২০টি সংসদীয় আসন; ২০১১ সালে ঢাকা সিটি উত্তর ও দক্ষিণে বিভক্ত হয়।",
                "keywords": ["জাতীয় সংসদ", "সিটি কর্পোরেশন", "ঢাকা উত্তর", "ঢাকা দক্ষিণ"],
            },
            {
                "id": "cc_gazipur", "titleBn": "গাজীপুর সিটি কর্পোরেশন (আয়তনে বৃহত্তম)",
                "subtitleBn": "৩২৯.৫৩ বর্গকিমি · ১১তম সিটি", "categoryBn": "সিটি কর্পোরেশন",
                "lon": 90.42, "lat": 24.00, "districtId": "gazipur", "color": "#2563EB", "icon": "city",
                "examNoteBn": "গাজীপুর বাংলাদেশের আয়তনে বৃহত্তম সিটি কর্পোরেশন (প্রতিষ্ঠিত ২০১৩)।",
                "keywords": ["গাজীপুর সিটি", "বৃহত্তম সিটি কর্পোরেশন"],
            },
            {
                "id": "cc_mymensingh", "titleBn": "ময়মনসিংহ সিটি কর্পোরেশন (১২তম)",
                "subtitleBn": "দেশের সর্বশেষ সিটি কর্পোরেশন (২০১৮)", "categoryBn": "সিটি কর্পোরেশন",
                "lon": 90.40, "lat": 24.75, "districtId": "mymensingh", "color": "#7C3AED", "icon": "city",
                "examNoteBn": "১৪ অক্টোবর ২০১৮ ময়মনসিংহ বাংলাদেশের ১২তম ও সর্বশেষ সিটি কর্পোরেশন হিসেবে ঘোষিত হয়।",
                "keywords": ["ময়মনসিংহ সিটি", "১২তম সিটি কর্পোরেশন"],
            },
            {
                "id": "seat_1", "titleBn": "জাতীয় সংসদ আসন-১: পঞ্চগড়-১",
                "subtitleBn": "৩০০ আসনের প্রথম নির্বাচনী এলাকা", "categoryBn": "সংসদীয় আসন",
                "lon": 88.55, "lat": 26.35, "districtId": "panchagarh", "color": "#059669", "icon": "capital",
                "examNoteBn": "জাতীয় সংসদের ১নং আসন পঞ্চগড়-১ এবং সর্বশেষ ৩০০নং আসন বান্দরবান।",
                "keywords": ["আসন-১", "পঞ্চগড়-১", "৩০০ আসন"],
            },
            {
                "id": "seat_300", "titleBn": "জাতীয় সংসদ আসন-৩০০: বান্দরবান",
                "subtitleBn": "৩ পার্বত্য জেলায় ১টি করে আসন", "categoryBn": "সংসদীয় আসন",
                "lon": 92.24, "lat": 22.05, "districtId": "bandarban", "color": "#DC2626", "icon": "capital",
                "examNoteBn": "আসন ২৯৮ খাগড়াছড়ি, আসন ২৯৯ রাঙামাটি এবং আসন ৩০০ বান্দরবান — তিন পার্বত্য জেলায় ১টি করে আসন।",
                "keywords": ["আসন-৩০০", "বান্দরবান", "পার্বত্য জেলা"],
            },
        ],
        "examBrief": {
            "highYieldFacts": [
                "জাতীয় সংসদের মোট আসন ৩৫০টি (৩০০টি সরাসরি নির্বাচিত + ৫০টি সংরক্ষিত মহিলা আসন — অনুচ্ছেদ ৬৫)।",
                "সর্বাধিক আসন ঢাকা জেলায় (২০টি), ২য় চট্টগ্রাম (১৬টি), ৩য় কুমিল্লা ও ময়মনসিংহ (১১টি করে)।",
                "সর্বনিম্ন আসন (১টি করে): খাগড়াছড়ি (২৯৮), রাঙামাটি (২৯৯) ও বান্দরবান (৩০০)।",
                "বাংলাদেশে সিটি কর্পোরেশন ১২টি; সর্বশেষ ১২তম ময়মনসিংহ (২০১৮), আয়তনে বৃহত্তম গাজীপুর, ক্ষুদ্রতম সিলেট/বরিশাল।",
            ],
            "mnemonics": [
                "১ থেকে ৩০০ ক্রম — 'পঞ্চগড় থেকে বান্দরবান' (আসন-১ পঞ্চগড়-১, আসন-৩০০ বান্দরবান)।",
            ],
            "commonTraps": [
                "সংরক্ষিত মহিলা আসন ৪৫ থেকে ৫০ করা হয় পঞ্চদশ সংশোধনীতে (২০১১)।",
                "বাংলাদেশের প্রাচীনতম পৌরসভা নাসিরাবাদ/ময়মনসিংহ বা যশোর (১৮৬৪) — ঢাকা মিউনিসিপ্যালিটি ১৮৬৪।",
            ],
            "pyqKeywords": ["সিটি কর্পোরেশন", "জাতীয় সংসদ", "সংসদীয় আসন", "৩০০ আসন", "ময়মনসিংহ সিটি", "গাজীপুর সিটি"],
        },
    })

    # =========================================================================
    # CATEGORY 2: HISTORY & HERITAGE (4 layers)
    # =========================================================================

    # 5. janapada
    jana_groups = {
        "pundra": ("পুণ্ড্র / বরেন্দ্র (মহাস্থানগড়)", "#D97706", "#B45309", "প্রাচীনতম ও সমৃদ্ধ জনপদ পুণ্ড্র (রাজধানী পুণ্ড্রনগর/মহাস্থানগড়); উত্তরবঙ্গের বগুড়া-রাজশাহী-রংপুর-দিনাজপুর অঞ্চল।"),
        "gaur": ("গৌড় (কর্ণসুবর্ণ–লক্ষ্মণাবতী)", "#DC2626", "#B91C1C", "শশাঙ্কের স্বাধীন গৌড় রাজ্য (৭ম শতক) ও সুলতানি বাংলার রাজধানী; চাঁপাইনবাবগঞ্জ, মালদহ ও মুর্শিদাবাদ।"),
        "banga": ("বঙ্গ (বিক্রমপুর–ঢাকা–ফরিদপুর–খুলনা)", "#2563EB", "#1D4ED8", "অতি প্রাচীন ও শক্তিশালী জনপদ 'বঙ্গ'; পূর্ব ও দক্ষিণবঙ্গ (ঢাকা, ময়মনসিংহ, ফরিদপুর, কুষ্টিয়া, যশোর, খুলনা)।"),
        "samatata": ("সমতট (বড়কামতা–ময়নামতি)", "#059669", "#047857", "আর্দ্র নিম্নভূমি 'সমতট'; বৃহত্তর কুমিল্লা ও নোয়াখালী অঞ্চল, রাজধানী বড়কামতা (কুমিল্লা)।"),
        "harikela": ("হরিকেল (সিলেট ও চট্টগ্রাম)", "#7C3AED", "#6D28D9", "বাংলার পূর্ব প্রান্তের জনপদ 'হরিকেল'; প্রাচীন সিলেট, চট্টগ্রাম ও পার্বত্য চট্টগ্রাম অঞ্চল।"),
        "chandradwip": ("চন্দ্রদ্বীপ (বাকলা–বরিশাল)", "#0891B2", "#0E7490", "বালেশ্বর ও মেঘনার মধ্যবর্তী ক্ষুদ্র কিন্তু বিখ্যাত জনপদ 'চন্দ্রদ্বীপ'; বর্তমান বরিশাল বিভাগ।"),
    }
    jana_map = {
        "pundra": ["bogura", "rajshahi", "naogaon", "natore", "pabna", "sirajganj", "joypurhat", "rangpur", "dinajpur", "panchagarh", "thakurgaon", "nilphamari", "lalmonirhat", "kurigram", "gaibandha"],
        "gaur": ["chapainawabganj"],
        "banga": ["dhaka", "gazipur", "narayanganj", "munshiganj", "manikganj", "narsingdi", "tangail", "kishoreganj", "faridpur", "gopalganj", "madaripur", "shariatpur", "rajbari", "mymensingh", "jamalpur", "netrakona", "sherpur", "kushtia", "meherpur", "chuadanga", "jhenaidah", "magura", "narail", "jashore", "khulna", "bagerhat", "satkhira"],
        "samatata": ["cumilla", "brahmanbaria", "chandpur", "noakhali", "feni", "lakshmipur"],
        "harikela": ["sylhet", "moulvibazar", "sunamganj", "habiganj", "chattogram", "coxs_bazar", "rangamati", "bandarban", "khagrachhari"],
        "chandradwip": ["barishal", "bhola", "patuakhali", "pirojpur", "jhalokati", "barguna"],
    }
    jana_notes = {
        "bogura": "পুণ্ড্র জনপদের রাজধানী ছিল পুণ্ড্রনগর (বর্তমান মহাস্থানগড়, বগুড়া) — বাংলার প্রাচীনতম নগরী!",
        "chapainawabganj": "গৌড় জনপদের বাংলাদেশ অংশ (ছোট সোনা মসজিদ ও প্রাচীন লক্ষ্মণাবতী/গৌড় নগরী)।",
        "cumilla": "সমতট জনপদের রাজধানী ছিল কুমিল্লার 'বড়কামতা'; ময়নামতি-শালবন বিহার এ জনপদের কীর্তি।",
        "barishal": "বরিশাল প্রাচীন 'চন্দ্রদ্বীপ' জনপদের প্রাণকেন্দ্র ছিল (পরবর্তীতে বাকলা-চন্দ্রদ্বীপ)।",
        "munshiganj": "প্রাচীন বঙ্গ জনপদের অন্যতম বিখ্যাত রাজধানী 'বিক্রমপুর' (বর্তমান মুন্সীগঞ্জ)।",
        "sylhet": "চৈনিক পরিব্রাজক ইৎ-সিং-এর বিবরণে হরিকেলকে পূর্ব ভারতের সীমান্ত জনপদ (সিলেট-চট্টগ্রাম) বলা হয়েছে।",
    }
    layers.append({
        "id": "janapada",
        "categoryId": "history",
        "titleBn": "প্রাচীন বাংলার জনপদসমূহ",
        "shortTitleBn": "প্রাচীন জনপদ",
        "titleEn": "Ancient Janapadas of Bengal",
        "summaryBn": "পুণ্ড্র, বরেন্দ্র, গৌড়, বঙ্গ, সমতট, হরিকেল ও চন্দ্রদ্বীপ — বিসিএসের সবচেয়ে বেশি পুনরাবৃত্ত ঐতিহাসিক মানচিত্র।",
        "visualType": "categorical",
        "legend": [{"id": k, "labelBn": v[0], "color": v[1], "darkColor": v[2]} for k, v in jana_groups.items()],
        "districtValues": assign_groups(all_ids, jana_groups, jana_map, "banga", jana_notes),
        "markers": [
            {
                "id": "jn_pundra", "titleBn": "পুণ্ড্রনগর (মহাস্থানগড়)", "subtitleBn": "পুণ্ড্র জনপদের রাজধানী · করতোয়া তীর",
                "categoryBn": "প্রাচীন রাজধানী", "lon": 89.34, "lat": 24.96, "districtId": "bogura",
                "color": "#D97706", "icon": "capital",
                "examNoteBn": "প্রাচীন বাংলার প্রথম ও বৃহত্তম জনপদ পুণ্ড্র; ব্রাহ্মী লিপিতে উৎকীর্ণ মহাস্থানগড় শিলালিপি এখানে পাওয়া গেছে।",
                "keywords": ["পুণ্ড্র", "পুণ্ড্রনগর", "মহাস্থানগড়", "বরেন্দ্র"],
            },
            {
                "id": "jn_gaur", "titleBn": "গৌড় নগরী (সোনামসজিদ অঞ্চল)", "subtitleBn": "শশাঙ্ক ও সুলতানি বাংলার গৌড়",
                "categoryBn": "প্রাচীন রাজধানী", "lon": 88.16, "lat": 24.82, "districtId": "chapainawabganj",
                "color": "#DC2626", "icon": "capital",
                "examNoteBn": "বাংলার প্রথম স্বাধীন নরপতি শশাঙ্ক (৬০৬ খ্রি.) গৌড়ের রাজধানী কর্ণসুবর্ণে প্রতিষ্ঠা করেন।",
                "keywords": ["গৌড়", "শশাঙ্ক", "কর্ণসুবর্ণ"],
            },
            {
                "id": "jn_vikrampur", "titleBn": "বিক্রমপুর (বঙ্গ জনপদ)", "subtitleBn": "মুন্সীগঞ্জ · পাল-চন্দ্র-সেন কেন্দ্র",
                "categoryBn": "প্রাচীন রাজধানী", "lon": 90.48, "lat": 23.54, "districtId": "munshiganj",
                "color": "#2563EB", "icon": "capital",
                "examNoteBn": "বঙ্গ জনপদ পরবর্তীকালে 'বিক্রমপুর' ও 'নাব্য' এই দুই ভাগে বিভক্ত হয়।",
                "keywords": ["বঙ্গ", "বিক্রমপুর", "নাব্য"],
            },
            {
                "id": "jn_barakamta", "titleBn": "বড়কামতা ও ময়নামতি (সমতট)", "subtitleBn": "সমতটের রাজধানী · কুমিল্লা",
                "categoryBn": "প্রাচীন রাজধানী", "lon": 91.13, "lat": 23.43, "districtId": "cumilla",
                "color": "#059669", "icon": "capital",
                "examNoteBn": "কুমিল্লা ও নোয়াখালী নিয়ে গঠিত 'সমতট' জনপদের রাজধানী ছিল বড়কামতা; হিউয়েন সাঙ এখানে ভ্রমণ করেন।",
                "keywords": ["সমতট", "বড়কামতা", "ময়নামতি", "কুমিল্লা"],
            },
            {
                "id": "jn_harikela", "titleBn": "হরিকেল (সিলেট–চট্টগ্রাম)", "subtitleBn": "পূর্ব প্রান্তের প্রাচীন জনপদ",
                "categoryBn": "জনপদ কেন্দ্র", "lon": 91.87, "lat": 24.89, "districtId": "sylhet",
                "color": "#7C3AED", "icon": "heritage",
                "examNoteBn": "সিলেট ও চট্টগ্রাম অঞ্চল প্রাচীনকালে 'হরিকেল' জনপদের অন্তর্ভুক্ত ছিল।",
                "keywords": ["হরিকেল", "সিলেট", "চট্টগ্রাম"],
            },
            {
                "id": "jn_chandradwip", "titleBn": "চন্দ্রদ্বীপ (বরিশাল)", "subtitleBn": "বলেশ্বর ও মেঘনার মধ্যবর্তী জনপদ",
                "categoryBn": "জনপদ কেন্দ্র", "lon": 90.35, "lat": 22.70, "districtId": "barishal",
                "color": "#0891B2", "icon": "heritage",
                "examNoteBn": "বর্তমান বরিশাল জেলাই প্রাচীন 'চন্দ্রদ্বীপ' জনপদের মূল ভূখণ্ড ছিল।",
                "keywords": ["চন্দ্রদ্বীপ", "বরিশাল", "বাকলা"],
            },
        ],
        "examBrief": {
            "highYieldFacts": [
                "প্রাচীন বাংলার সবচেয়ে প্রাচীন ও সমৃদ্ধ জনপদ: পুণ্ড্র (বগুড়া, রাজশাহী, রংপুর, দিনাজপুর); রাজধানী পুণ্ড্রনগর (মহাস্থানগড়)।",
                "গৌড়: চাঁপাইনবাবগঞ্জ, মালদহ, মুর্শিদাবাদ (শশাঙ্কের রাজধানী কর্ণসুবর্ণ); রাঢ়: পশ্চিমবঙ্গের ভাগীরথী নদীর পশ্চিম তীর।",
                "সমতট: বৃহত্তর কুমিল্লা ও নোয়াখালী (রাজধানী বড়কামতা); হরিকেল: সিলেট ও চট্টগ্রাম।",
                "চন্দ্রদ্বীপ: বরিশাল (বলেশ্বর ও মেঘনার মধ্যবর্তী); বঙ্গ: ঢাকা, ময়মনসিংহ, ফরিদপুর, কুষ্টিয়া, যশোর, খুলনা।",
            ],
            "mnemonics": [
                "সমতট = 'কুমিল্লা-নোয়াখালী সমান মাঠ' | হরিকেল = 'সিলেট-চট্টগ্রাম পাহাড়ি কেল্লা' | চন্দ্রদ্বীপ = 'বরিশালের চাঁদ'।",
            ],
            "commonTraps": [
                "'রাঢ়' জনপদটি মূলত পশ্চিমবঙ্গে (ভাগীরথীর পশ্চিমে), বাংলাদেশের ভেতরে নয়!",
                "পুণ্ড্র ও বরেন্দ্র একই উত্তরবঙ্গীয় অঞ্চল — বরেন্দ্র ছিল পুণ্ড্রের সবচেয়ে সমৃদ্ধ ভূমি (গঙ্গা ও করতোয়ার মধ্যবর্তী)।",
            ],
            "pyqKeywords": ["জনপদ", "পুণ্ড্র", "সমতট", "হরিকেল", "চন্দ্রদ্বীপ", "গৌড়", "বঙ্গ", "বরেন্দ্র", "বড়কামতা"],
        },
    })

    # 6. empires (interactive timeline with 6 historical eras!)
    emp_groups = {
        "core": ("মূল সাম্রাজ্য / কেন্দ্রস্থল", "#B45309", "#D97706", "এই যুগে বাংলা শাসনের প্রধান রাজনৈতিক ও প্রশাসনিক কেন্দ্রস্থল।"),
        "vassal": ("অধীনস্থ প্রদেশ / সামন্ত অঞ্চল", "#F59E0B", "#B45309", "কেন্দ্রীয় শাসনের অধীনস্থ বা করদ রাজ্যভুক্ত অঞ্চল।"),
        "autonomous": ("স্বাধীন / স্থানীয় রাজবংশ", "#0D9488", "#0F766E", "স্থানীয় স্বাধীন বা আধা-স্বাধীন শাসনাধীন (যেমন দেব/চন্দ্র/বারো ভূঁইয়া/আরাকান)।"),
        "frontier": ("সীমান্ত / পার্বত্য অঞ্চল", "#64748B", "#475569", "দুর্গম পার্বত্য বা সামুদ্রিক সীমান্ত এলাকা।"),
    }
    north_west = ["bogura", "rajshahi", "naogaon", "chapainawabganj", "natore", "pabna", "sirajganj", "joypurhat", "dinajpur", "rangpur", "panchagarh", "thakurgaon", "nilphamari", "lalmonirhat", "kurigram", "gaibandha"]
    central_east = ["dhaka", "gazipur", "narayanganj", "munshiganj", "manikganj", "narsingdi", "tangail", "kishoreganj", "faridpur", "gopalganj", "madaripur", "shariatpur", "rajbari", "mymensingh", "jamalpur", "netrakona", "sherpur"]
    south_west = ["khulna", "bagerhat", "satkhira", "jashore", "kushtia", "meherpur", "chuadanga", "jhenaidah", "magura", "narail", "barishal", "bhola", "patuakhali", "pirojpur", "jhalokati", "barguna"]
    east_samatata = ["cumilla", "brahmanbaria", "chandpur", "noakhali", "feni", "lakshmipur", "sylhet", "moulvibazar", "sunamganj", "habiganj"]
    cht_coast = ["chattogram", "coxs_bazar", "rangamati", "bandarban", "khagrachhari"]

    eras = [
        {
            "id": "maurya_gupta",
            "labelBn": "মৌর্য ও গুপ্ত যুগ",
            "periodBn": "খ্রি.পূ. ৩২১ – ৫৫০ খ্রি.",
            "summaryBn": "সম্রাট অশোকের আমলে উত্তরবঙ্গে 'পুণ্ড্রবর্ধন ভুক্তি' (মহাস্থানগড়) প্রতিষ্ঠিত হয়; গুপ্ত যুগে বাংলার স্বর্ণমুদ্রা ও উয়ারী-বটেশ্বর-কোটালীপাড়ায় সমৃদ্ধি ঘটে।",
            "capitalMarkerIds": ["emp_mahasthan", "emp_wari"],
            "districtGroups": assign_groups(
                all_ids, emp_groups,
                {"core": north_west, "vassal": central_east + ["cumilla", "brahmanbaria", "chandpur"], "autonomous": south_west + ["sylhet", "moulvibazar", "sunamganj", "habiganj"], "frontier": cht_coast + ["noakhali", "feni", "lakshmipur"]},
                "vassal",
                {"bogura": "মৌর্য ও গুপ্ত সাম্রাজ্যের পূর্বাঞ্চলীয় প্রদেশ 'পুণ্ড্রবর্ধন ভুক্তি'-র রাজধানী পুণ্ড্রনগর।", "narsingdi": "উয়ারী-বটেশ্বরে মৌর্যপূর্ব ও মৌর্য যুগের ছাপাঙ্কিত রৌপ্যমুদ্রা পাওয়া গেছে।", "gopalganj": "কোটালীপাড়ায় গুপ্তযুগীয় স্বাধীন রাজা চন্দ্রবর্মণের দুর্গ।"},
            ),
        },
        {
            "id": "pala",
            "labelBn": "পাল সাম্রাজ্য",
            "periodBn": "৭৫০ – ১১৬১ খ্রি.",
            "summaryBn": "মাৎস্যন্যায়ের অবসান ঘটিয়ে গোপাল পাল বংশ প্রতিষ্ঠা করেন (প্রায় ৪০০ বছর শাসন)। ধর্মপাল পাহাড়পুর সোমপুর মহাবিহার নির্মাণ করেন; পূর্ববঙ্গে সমতটে ছিল চন্দ্র ও দেব বংশ।",
            "capitalMarkerIds": ["emp_paharpur", "emp_mahasthan", "emp_mainamati"],
            "districtGroups": assign_groups(
                all_ids, emp_groups,
                {"core": north_west + ["mymensingh", "jamalpur", "sherpur", "netrakona", "tangail"], "vassal": ["dhaka", "gazipur", "munshiganj", "narayanganj", "narsingdi", "manikganj", "kishoreganj", "kushtia", "meherpur", "chuadanga", "jhenaidah", "jashore", "faridpur", "rajbari"], "autonomous": east_samatata + ["barishal", "bhola", "patuakhali", "pirojpur", "jhalokati", "barguna", "khulna", "bagerhat", "satkhira", "gopalganj", "madaripur", "shariatpur", "magura", "narail"], "frontier": cht_coast},
                "vassal",
                {"naogaon": "পাল সম্রাট ধর্মপাল নির্মিত সোমপুর মহাবিহার (পাহাড়পুর) ও রামপাল নির্মিত জগদ্দল বিহার।", "cumilla": "সমতটে স্বাধীন দেব ও চন্দ্র বংশের রাজধানী দেবপর্বত (ময়নামতি-শালবন বিহার)।"},
            ),
        },
        {
            "id": "sena",
            "labelBn": "সেন রাজবংশ",
            "periodBn": "১০৯৭ – ১২০৪ খ্রি.",
            "summaryBn": "দক্ষিণ ভারতের কর্ণাটক থেকে আগত সেন বংশ (বিজয় সেন, বল্লাল সেন, লক্ষ্মণ সেন) সমগ্র বাংলাকে একক শাসনে আনেন। বিক্রমপুর ও নবদ্বীপ ছিল রাজধানী; ১২০৪ সালে বখতিয়ার খলজির হাতে পতন ঘটে।",
            "capitalMarkerIds": ["emp_vikrampur", "emp_gaur"],
            "districtGroups": assign_groups(
                all_ids, emp_groups,
                {"core": central_east + south_west, "vassal": north_west + east_samatata, "frontier": cht_coast},
                "vassal",
                {"munshiganj": "বল্লাল সেন ও লক্ষ্মণ সেনের প্রধান রাজধানী বিক্রমপুর (রামপাল); কৌলীন্য প্রথা প্রবর্তিত হয়।", "chapainawabganj": "লক্ষ্মণ সেনের নামে গৌড়ের নামকরণ হয় 'লক্ষ্মণাবতী'।"},
            ),
        },
        {
            "id": "sultanate",
            "labelBn": "স্বাধীন সুলতানি আমল",
            "periodBn": "১৩৩৮ – ১৫৩৮ খ্রি.",
            "summaryBn": "১৩৩৮ সালে ফখরুদ্দিন মুবারক শাহ সোনারগাঁওয়ে স্বাধীন সুলতানি শাসন শুরু করেন। ইলিয়াস শাহ সমগ্র বাংলাকে ঐক্যবদ্ধ করে 'শাহ-ই-বাঙ্গালাহ' উপাধি নেন; আলাউদ্দিন হুসেন শাহের আমল বাংলার স্বর্ণযুগ।",
            "capitalMarkerIds": ["emp_sonargaon", "emp_gaur", "emp_khalifatabad"],
            "districtGroups": assign_groups(
                all_ids, emp_groups,
                {"core": ["chapainawabganj", "rajshahi", "naogaon", "bogura", "narayanganj", "dhaka", "munshiganj", "narsingdi", "bagerhat", "khulna", "jashore", "satkhira", "sylhet", "chattogram"], "vassal": [d for d in all_ids if d not in ["rangamati", "bandarban", "khagrachhari", "coxs_bazar"]], "frontier": ["rangamati", "bandarban", "khagrachhari", "coxs_bazar"]},
                "vassal",
                {"narayanganj": "১৩৩৮ সালে ফখরুদ্দিন মুবারক শাহের স্বাধীন সোনারগাঁও রাজধানী; ইবনে বতুতা এখানে আসেন (১৩৪৬)।", "bagerhat": "নাসিরউদ্দিন মাহমুদ শাহের আমলে খান জাহান আলী 'খলিফাতাবাদ' (ষাটগম্বুজ) প্রতিষ্ঠা করেন।", "chapainawabganj": "সুলতানি বাংলার রাজধানী গৌড় — আলাউদ্দিন হুসেন শাহের ছোট সোনা মসজিদ এখানে।"},
            ),
        },
        {
            "id": "mughal",
            "labelBn": "মুঘল সুবাহ বাংলা",
            "periodBn": "১৫৭৬ – ১৭৫৭ খ্রি.",
            "summaryBn": "১৫৭৬ সালে রাজমহলের যুদ্ধে বাংলা মুঘল সাম্রাজ্যভুক্ত হয়। বারো ভূঁইয়াদের (ঈসা খাঁ) দমনের পর সুবেদার ইসলাম খান ১৬১০ সালে ঢাকাকে বাংলার রাজধানী ('জাহাঙ্গীরনগর') করেন।",
            "capitalMarkerIds": ["emp_dhaka_mughal", "emp_sonargaon"],
            "districtGroups": assign_groups(
                all_ids, emp_groups,
                {"core": central_east + ["chattogram", "cumilla", "rajshahi", "bogura", "pabna", "sirajganj", "sylhet"], "vassal": [d for d in all_ids if d not in ["rangamati", "bandarban", "khagrachhari"]], "frontier": ["rangamati", "bandarban", "khagrachhari"]},
                "vassal",
                {"dhaka": "১৬১০ সালে সুবেদার ইসলাম খান চিশতি ঢাকাকে রাজধানী করেন; শায়েস্তা খানের আমলে টাকায় ৮ মণ চাল পাওয়া যেত!", "chattogram": "১৬৬৬ সালে শায়েস্তা খান আরাকানদের পরাজিত করে চট্টগ্রাম জয় করে নাম রাখেন 'ইসলামাবাদ'।", "kishoreganj": "বারো ভূঁইয়াদের নেতা ঈসা খাঁর দুর্গ জঙ্গলবাড়ি ও এগারসিন্দুর।"},
            ),
        },
        {
            "id": "british_pakistan",
            "labelBn": "ব্রিটিশ ও পাকিস্তান আমল",
            "periodBn": "১৭৫৭ – ১৯৭১ খ্রি.",
            "summaryBn": "১৭৫৭ সালের পলাশীর যুদ্ধে বাংলার স্বাধীনতা অস্তমিত হয়। ১৯০৫ সালে বঙ্গভঙ্গের পর ঢাকা পূর্ববঙ্গ ও আসামের রাজধানী হয়; ১৯৪৭-এ পূর্ব পাকিস্তান ও ১৯৫২-র ভাষা আন্দোলনের পথ ধরে ১৯৭১-এ স্বাধীন বাংলাদেশ।",
            "capitalMarkerIds": ["emp_dhaka_1905", "emp_mujibnagar_hist"],
            "districtGroups": assign_groups(
                all_ids, emp_groups,
                {"core": ["dhaka", "chattogram", "rajshahi", "khulna", "sylhet", "mymensingh", "cumilla", "barishal", "rangpur", "jashore", "faridpur", "pabna", "bogura", "dinajpur", "noakhali", "kushtia"], "vassal": [d for d in all_ids if d not in ["rangamati", "bandarban", "khagrachhari"]], "autonomous": ["rangamati", "bandarban", "khagrachhari"]},
                "vassal",
                {"dhaka": "১৯০৫ সালে পূর্ববঙ্গ ও আসামের রাজধানী, ১৯২১ সালে ঢাকা বিশ্ববিদ্যালয় প্রতিষ্ঠা, ২১ ফেব্রুয়ারি ১৯৫২ ভাষা আন্দোলন।", "sylhet": "১৯৪৭ সালের জুলাইয়ে গণভোটের মাধ্যমে আসাম থেকে সিলেট পূর্ব পাকিস্তানে যুক্ত হয়।", "meherpur": "১৭ এপ্রিল ১৯৭১ মুজিবনগর সরকারের শপথের মধ্য দিয়ে স্বাধীন বাংলাদেশের আনুষ্ঠানিক যাত্রা।"},
            ),
        },
    ]

    emp_markers = [
        {"id": "emp_mahasthan", "titleBn": "পুণ্ড্রনগর (মহাস্থানগড়)", "subtitleBn": "মৌর্য-গুপ্ত-পাল প্রশাসনিক কেন্দ্র", "categoryBn": "ঐতিহাসিক রাজধানী", "lon": 89.34, "lat": 24.96, "districtId": "bogura", "color": "#B45309", "icon": "capital", "eraId": "maurya_gupta", "examNoteBn": "খ্রিষ্টপূর্ব ৩য় শতকে মৌর্য আমলের ব্রাহ্মী শিলালিপি আবিষ্কৃত হয়েছে।", "keywords": ["মহাস্থানগড়", "মৌর্য", "গুপ্ত"]},
        {"id": "emp_wari", "titleBn": "উয়ারী-বটেশ্বর", "subtitleBn": "২৫০০ বছরের প্রাচীন দুর্গনগরী · নরসিংদী", "categoryBn": "প্রাচীন নগরী", "lon": 90.82, "lat": 24.09, "districtId": "narsingdi", "color": "#D97706", "icon": "heritage", "eraId": "maurya_gupta", "examNoteBn": "খ্রিষ্টপূর্ব ৪৫০ অব্দের ছাপাঙ্কিত রৌপ্যমুদ্রা, পাথরের পুঁতি ও প্রাচীন রাস্তার নিদর্শন।", "keywords": ["উয়ারী-বটেশ্বর", "নরসিংদী"]},
        {"id": "emp_paharpur", "titleBn": "সোমপুর মহাবিহার (পাহাড়পুর)", "subtitleBn": "পাল সম্রাট ধর্মপাল নির্মিত · নওগাঁ", "categoryBn": "পাল কীর্তি", "lon": 88.98, "lat": 25.03, "districtId": "naogaon", "color": "#D97706", "icon": "heritage", "eraId": "pala", "examNoteBn": "হিমালয়ের দক্ষিণে বৃহত্তম বৌদ্ধবিহার; ১৯৮৫ সালে ইউনেস্কো বিশ্ব ঐতিহ্য।", "keywords": ["পাহাড়পুর", "সোমপুর", "ধর্মপাল", "পাল"]},
        {"id": "emp_mainamati", "titleBn": "ময়নামতি ও শালবন বিহার", "subtitleBn": "দেব-চন্দ্র বংশের কীর্তি · কুমিল্লা", "categoryBn": "বৌদ্ধ সভ্যতা", "lon": 91.13, "lat": 23.43, "districtId": "cumilla", "color": "#0D9488", "icon": "heritage", "eraId": "pala", "examNoteBn": "রাজা ভবদেব ৭ম-৮ম শতকে শালবন বিহার নির্মাণ করেন।", "keywords": ["ময়নামতি", "শালবন বিহার", "ভবদেব"]},
        {"id": "emp_vikrampur", "titleBn": "বিক্রমপুর (রামপাল)", "subtitleBn": "সেন বংশের রাজধানী · মুন্সীগঞ্জ", "categoryBn": "সেন রাজধানী", "lon": 90.48, "lat": 23.54, "districtId": "munshiganj", "color": "#B45309", "icon": "capital", "eraId": "sena", "examNoteBn": "বিজয় সেন, বল্লাল সেন ও লক্ষ্মণ সেনের প্রধান রাজধানী ছিল বিক্রমপুর।", "keywords": ["বিক্রমপুর", "সেন বংশ", "বল্লাল সেন", "লক্ষ্মণ সেন"]},
        {"id": "emp_gaur", "titleBn": "গৌড় (লক্ষ্মণাবতী)", "subtitleBn": "সেন ও সুলতানি বাংলার রাজধানী", "categoryBn": "ঐতিহাসিক রাজধানী", "lon": 88.16, "lat": 24.82, "districtId": "chapainawabganj", "color": "#DC2626", "icon": "capital", "eraId": "sultanate", "examNoteBn": "আলাউদ্দিন হুসেন শাহের আমলে ছোট সোনা মসজিদ নির্মিত হয়।", "keywords": ["গৌড়", "সুলতানি", "হুসেন শাহ"]},
        {"id": "emp_sonargaon", "titleBn": "সোনারগাঁও (পানাম নগর)", "subtitleBn": "সুলতানি রাজধানী ও ঈসা খাঁর কেন্দ্র", "categoryBn": "ঐতিহাসিক রাজধানী", "lon": 90.60, "lat": 23.65, "districtId": "narayanganj", "color": "#D97706", "icon": "capital", "eraId": "sultanate", "examNoteBn": "ফখরুদ্দিন মুবারক শাহ (১৩৩৮) ও গিয়াসউদ্দিন আজম শাহের রাজধানী; ঈসা খাঁর রাজধানী।", "keywords": ["সোনারগাঁও", "ফখরুদ্দিন", "ঈসা খাঁ"]},
        {"id": "emp_khalifatabad", "titleBn": "খলিফাতাবাদ (বাগেরহাট)", "subtitleBn": "হযরত খান জাহান আলী · ষাটগম্বুজ", "categoryBn": "সুলতানি নগরী", "lon": 89.74, "lat": 22.67, "districtId": "bagerhat", "color": "#059669", "icon": "heritage", "eraId": "sultanate", "examNoteBn": "১৫শ শতকে খান জাহান আলী নির্মিত ঐতিহাসিক মসজিদ নগরী খলিফাতাবাদ।", "keywords": ["খলিফাতাবাদ", "খান জাহান আলী", "ষাটগম্বুজ"]},
        {"id": "emp_dhaka_mughal", "titleBn": "জাহাঙ্গীরনগর (মুঘল ঢাকা)", "subtitleBn": "১৬১০ সালে রাজধানী · লালবাগ কেল্লা", "categoryBn": "মুঘল রাজধানী", "lon": 90.39, "lat": 23.72, "districtId": "dhaka", "color": "#B45309", "icon": "capital", "eraId": "mughal", "examNoteBn": "সুবেদার ইসলাম খান ১৬১০ সালে রাজমহল থেকে ঢাকায় রাজধানী স্থানান্তর করেন।", "keywords": ["জাহাঙ্গীরনগর", "ইসলাম খান", "লালবাগ", "শায়েস্তা খান"]},
        {"id": "emp_dhaka_1905", "titleBn": "কার্জন হল ও ঢাকা (১৯০৫–১৯৫২)", "subtitleBn": "বঙ্গভঙ্গ রাজধানী · ঢাবি ১৯২১ · ভাষা আন্দোলন", "categoryBn": "আধুনিক ইতিহাস", "lon": 90.40, "lat": 23.73, "districtId": "dhaka", "color": "#2563EB", "icon": "capital", "eraId": "british_pakistan", "examNoteBn": "১৯০৫ বঙ্গভঙ্গে পূর্ববঙ্গ ও আসামের রাজধানী; ১৯২১ ঢাকা বিশ্ববিদ্যালয়; ১৯৫২ ভাষা আন্দোলন।", "keywords": ["বঙ্গভঙ্গ", "কার্জন হল", "ভাষা আন্দোলন", "ঢাকা বিশ্ববিদ্যালয়"]},
        {"id": "emp_mujibnagar_hist", "titleBn": "মুজিবনগর (১৭ এপ্রিল ১৯৭১)", "subtitleBn": "বৈদ্যনাথতলা, মেহেরপুর", "categoryBn": "স্বাধীনতার সূচনা", "lon": 88.60, "lat": 23.64, "districtId": "meherpur", "color": "#DC2626", "icon": "capital", "eraId": "british_pakistan", "examNoteBn": "১৭ এপ্রিল ১৯৭১ বাংলাদেশের প্রথম অস্থায়ী সরকারের শপথ গ্রহণ।", "keywords": ["মুজিবনগর", "বৈদ্যনাথতলা", "১৭ এপ্রিল"]},
    ]

    layers.append({
        "id": "empires",
        "categoryId": "history",
        "titleBn": "বাংলার সাম্রাজ্য ও রাজবংশ (কালক্রম)",
        "shortTitleBn": "সাম্রাজ্য (৬ যুগ)",
        "titleEn": "Historical Empires & Dynasties",
        "summaryBn": "মৌর্য-গুপ্ত থেকে পাল, সেন, সুলতানি, মুঘল ও ব্রিটিশ-পাকিস্তান আমল — ৬টি যুগের ইন্টারেক্টিভ মানচিত্র।",
        "visualType": "timeline",
        "legend": [{"id": k, "labelBn": v[0], "color": v[1], "darkColor": v[2]} for k, v in emp_groups.items()],
        "districtValues": eras[0]["districtGroups"],
        "markers": emp_markers,
        "eras": eras,
        "examBrief": {
            "highYieldFacts": [
                "পাল বংশ (৭৫০–১১৬১): গোপাল নির্বাচিত প্রথম রাজা (মাৎস্যন্যায় অবসান); ধর্মপাল পাহাড়পুর নির্মাণ করেন; ৪০০ বছর শাসন।",
                "১২০৪ সালে ইখতিয়ার উদ্দিন মুহম্মদ বখতিয়ার খলজি লক্ষ্মণ সেনকে পরাজিত করে বাংলায় মুসলিম শাসনের সূচনা করেন।",
                "১৩৩৮ সালে ফখরুদ্দিন মুবারক শাহ সোনারগাঁওয়ে স্বাধীন সুলতানি আমল শুরু করেন; শামসউদ্দিন ইলিয়াস শাহ 'শাহ-ই-বাঙ্গালাহ'।",
                "১৬১০ সালে সুবেদার ইসলাম খান ঢাকাকে প্রথম বাংলার রাজধানী করে 'জাহাঙ্গীরনগর' নাম রাখেন।",
            ],
            "mnemonics": [
                "রাজবংশের ক্রম — 'মৌ গু শ পা সে সু মু ব্রি' (মৌর্য → গুপ্ত → শশাঙ্ক → পাল → সেন → সুলতানি → মুঘল → ব্রিটিশ)।",
            ],
            "commonTraps": [
                "ঢাকা মোট ৫ বার রাজধানী হয়: ১৬১০ (ইসলাম খান), ১৬৬০ (মীর জুমলা), ১৯০৫ (বঙ্গভঙ্গ), ১৯৪৭ (পূর্ব পাকিস্তান), ১৯৭১ (স্বাধীন বাংলাদেশ)।",
                "বাংলার প্রথম স্বাধীন মুসলিম শাসক ফখরুদ্দিন মুবারক শাহ (১৩৩৮), আর অখণ্ড বাংলার প্রথম স্বাধীন সুলতান শামসউদ্দিন ইলিয়াস শাহ (১৩৫২)!",
            ],
            "pyqKeywords": ["পাল বংশ", "সেন বংশ", "ইলিয়াস শাহ", "হুসেন শাহ", "ইসলাম খান", "শায়েস্তা খান", "বখতিয়ার খলজি", "বঙ্গভঙ্গ"],
        },
    })

    # 7. liberation_1971
    sec_palette = {
        "s1": ("সেক্টর ১ (চট্টগ্রাম–পার্বত্য)", "#DC2626", "#B91C1C", "সেক্টর ১: চট্টগ্রাম, পার্বত্য চট্টগ্রাম ও ফেনীর পূর্বাঞ্চল (জিয়াউর রহমান / রফিকুল ইসলাম)।"),
        "s2": ("সেক্টর ২ (ঢাকা–কুমিল্লা–নোয়াখালী)", "#E11D48", "#BE123C", "সেক্টর ২: ঢাকা, কুমিল্লা, নোয়াখালী, চাঁদপুর, মুন্সীগঞ্জ, নারায়ণগঞ্জ (খালেদ মোশাররফ / হায়দার)।"),
        "s3": ("সেক্টর ৩ (হবিগঞ্জ–ব্রাহ্মণবাড়িয়া–গাজীপুর)", "#EA580C", "#C2410C", "সেক্টর ৩: হবিগঞ্জ, ব্রাহ্মণবাড়িয়া, কিশোরগঞ্জ, নরসিংদী, গাজীপুর (কে এম সফিউল্লাহ / নূরুজ্জামান)।"),
        "s4": ("সেক্টর ৪ (মৌলভীবাজার–সিলেট পূর্ব)", "#D97706", "#B45309", "সেক্টর ৪: মৌলভীবাজার ও সিলেটের পূর্বাঞ্চল (মেজর সি আর দত্ত)।"),
        "s5": ("সেক্টর ৫ (সুনামগঞ্জ–সিলেট পশ্চিম)", "#CA8A04", "#A16207", "সেক্টর ৫: সুনামগঞ্জ ও সিলেটের পশ্চিমাঞ্চল (মেজর মীর শওকত আলী)।"),
        "s6": ("সেক্টর ৬ (রংপুর বিভাগ)", "#16A34A", "#15803D", "সেক্টর ৬: রংপুর বিভাগ ও দিনাজপুর উত্তর — একমাত্র দেশের ভেতরে সদর দপ্তর বুড়িমারী (এম কে বাশার)।"),
        "s7": ("সেক্টর ৭ (রাজশাহী বিভাগ)", "#0D9488", "#0F766E", "সেক্টর ৭: রাজশাহী, বগুড়া, পাবনা, নওগাঁ, নাটোর, সিরাজগঞ্জ (নাজমুল হক / কাজী নুরুজ্জামান)।"),
        "s8": ("সেক্টর ৮ (কুষ্টিয়া–যশোর–ফরিদপুর)", "#0284C7", "#0369A1", "সেক্টর ৮: কুষ্টিয়া, মেহেরপুর (মুজিবনগর), যশোর, ঝিনাইদহ, ফরিদপুর অঞ্চল (আবু ওসমান / এম এ মঞ্জুর)।"),
        "s9": ("সেক্টর ৯ (বরিশাল–খুলনা দক্ষিণ)", "#2563EB", "#1D4ED8", "সেক্টর ৯: বরিশাল বিভাগ, খুলনা, বাগেরহাট ও সাতক্ষীরা (মেজর এম এ জলিল)।"),
        "s11": ("সেক্টর ১১ (ময়মনসিংহ–টাঙ্গাইল)", "#7C3AED", "#6D28D9", "সেক্টর ১১: ময়মনসিংহ, জামালপুর, শেরপুর, নেত্রকোণা ও টাঙ্গাইল (মেজর আবু তাহের / হামিদুল্লাহ খান)।"),
    }
    sec_map = {
        "s1": ["chattogram", "coxs_bazar", "rangamati", "bandarban", "khagrachhari", "feni"],
        "s2": ["dhaka", "narayanganj", "munshiganj", "manikganj", "cumilla", "chandpur", "noakhali", "lakshmipur", "shariatpur", "madaripur"],
        "s3": ["habiganj", "brahmanbaria", "kishoreganj", "narsingdi", "gazipur"],
        "s4": ["moulvibazar"],
        "s5": ["sylhet", "sunamganj"],
        "s6": ["rangpur", "dinajpur", "panchagarh", "thakurgaon", "nilphamari", "lalmonirhat", "kurigram", "gaibandha"],
        "s7": ["rajshahi", "bogura", "naogaon", "chapainawabganj", "natore", "pabna", "sirajganj", "joypurhat"],
        "s8": ["kushtia", "meherpur", "chuadanga", "jhenaidah", "jashore", "magura", "narail", "faridpur", "rajbari", "gopalganj"],
        "s9": ["barishal", "bhola", "patuakhali", "pirojpur", "jhalokati", "barguna", "khulna", "bagerhat", "satkhira"],
        "s11": ["mymensingh", "jamalpur", "netrakona", "sherpur", "tangail"],
    }
    sec_notes = {
        "jashore": "সেক্টর ৮: ৬ ডিসেম্বর ১৯৭১ যশোর বাংলাদেশের প্রথম শত্রুমুক্ত জেলা!",
        "meherpur": "সেক্টর ৮: ১৭ এপ্রিল ১৯৭১ মেহেরপুরের বৈদ্যনাথতলায় (মুজিবনগর) প্রথম অস্থায়ী সরকারের শপথ।",
        "lalmonirhat": "সেক্টর ৬: পাটগ্রামের বুড়িমারী একমাত্র সেক্টর সদর দপ্তর যা বাংলাদেশের অভ্যন্তরে ছিল!",
        "kurigram": "সেক্টর ৬/১১: কুড়িগ্রামের রৌমারী পুরো ৯ মাস শত্রুমুক্ত ছিল (মুক্তাঞ্চল)।",
        "habiganj": "সেক্টর ৩: ৪ এপ্রিল ১৯৭১ তেলিয়াপাড়া চা বাগানে ১১ সেক্টর গঠনের ঐতিহাসিক বৈঠক হয়।",
        "dhaka": "সেক্টর ২: ১৬ ডিসেম্বর ১৯৭১ রেসকোর্স ময়দানে (সোহরাওয়ার্দী উদ্যান) পাকিস্তানি বাহিনীর আত্মসমর্পণ।",
    }
    lib_legend = [{"id": k, "labelBn": v[0], "color": v[1], "darkColor": v[2]} for k, v in sec_palette.items()]
    lib_legend.append({"id": "s10", "labelBn": "সেক্টর ১০ (নৌ কমান্ডো · স্থলসীমা নেই)", "color": "#1D4ED8", "darkColor": "#3B82F6"})

    layers.append({
        "id": "liberation_1971",
        "categoryId": "history",
        "titleBn": "মহান মুক্তিযুদ্ধ ১৯৭১ (১১ সেক্টর)",
        "shortTitleBn": "মুক্তিযুদ্ধ '৭১",
        "titleEn": "1971 Liberation War Sectors",
        "summaryBn": "মুক্তিযুদ্ধের ১১টি সেক্টরের ভৌগোলিক সীমানা, সেক্টর কমান্ডার, মুজিবনগর, প্রথম শত্রুমুক্ত জেলা ও তেলিয়াপাড়া।",
        "visualType": "categorical",
        "legend": lib_legend,
        "districtValues": assign_groups(all_ids, sec_palette, sec_map, "s2", sec_notes),
        "markers": SECTOR_MARKERS + [
            {
                "id": "lib_mujibnagar", "titleBn": "মুজিবনগর (১৭ এপ্রিল ১৯৭১)", "subtitleBn": "অস্থায়ী সরকারের শপথ · মেহেরপুর",
                "categoryBn": "ঐতিহাসিক স্থান", "lon": 88.60, "lat": 23.64, "districtId": "meherpur",
                "color": "#059669", "icon": "capital",
                "examNoteBn": "১০ এপ্রিল ১৯৭১ মুজিবনগর সরকার গঠিত ও ১৭ এপ্রিল ১৯৭১ বৈদ্যনাথতলায় শপথ গ্রহণ করে।",
                "keywords": ["মুজিবনগর", "১৭ এপ্রিল", "১০ এপ্রিল", "বৈদ্যনাথতলা"],
            },
            {
                "id": "lib_teliapara", "titleBn": "তেলিয়াপাড়া চা বাগান (৪ এপ্রিল ১৯৭১)", "subtitleBn": "সেক্টর বিভাজনের সূচনা · মাধবপুর, হবিগঞ্জ",
                "categoryBn": "ঐতিহাসিক স্থান", "lon": 91.36, "lat": 24.08, "districtId": "habiganj",
                "color": "#D97706", "icon": "heritage",
                "examNoteBn": "৪ এপ্রিল ১৯৭১ জেনারেল এম এ জি ওসমানীর নেতৃত্বে তেলিয়াপাড়ায় মুক্তিযুদ্ধের সামরিক কৌশল গৃহীত হয়।",
                "keywords": ["তেলিয়াপাড়া", "ওসমানী", "হবিগঞ্জ"],
            },
        ],
        "defaultOverlays": ["sectors_1971"],
        "examBrief": {
            "highYieldFacts": [
                "মুক্তিযুদ্ধে বাংলাদেশকে ১১টি সেক্টর ও ৬৪টি সাব-সেক্টরে এবং ৩টি নিয়মিত ব্রিগেডে (Z, K, S ফোর্স) ভাগ করা হয়।",
                "সেক্টর ১০-এর কোনো নিয়মিত কমান্ডার ও স্থলসীমানা ছিল না (নৌ কমান্ডো; অপারেশন জ্যাকপট ১৫ আগস্ট ১৯৭১)।",
                "একমাত্র সেক্টর ৬-এর সদর দপ্তর বাংলাদেশের অভ্যন্তরে ছিল (বুড়িমারী, পাটগ্রাম, লালমনিরহাট)।",
                "প্রথম শত্রুমুক্ত জেলা যশোর (৬ ডিসেম্বর ১৯৭১); পুরো ৯ মাস মুক্তাঞ্চল ছিল কুড়িগ্রামের রৌমারী।",
            ],
            "mnemonics": [
                "৩ ফোর্স — 'Z-জিয়া, K-খালেদ, S-সফিউল্লাহ' (সেক্টর ১, ২, ৩ এর প্রথম কমান্ডাররা!)।",
            ],
            "commonTraps": [
                "কিশোরগঞ্জ জেলা ময়মনসিংহ অঞ্চলে হলেও মুক্তিযুদ্ধে ছিল সেক্টর ৩-এর অধীনে (সেক্টর ১১ নয়)!",
                "মুজিবনগর সরকার গঠিত ১০ এপ্রিল ১৯৭১, কিন্তু শপথ গ্রহণ ১৭ এপ্রিল ১৯৭১ — তারিখ দুটি গুলিয়ে ফেলা যাবে না।",
            ],
            "pyqKeywords": ["মুক্তিযুদ্ধ", "সেক্টর", "মুজিবনগর", "অপারেশন জ্যাকপট", "তেলিয়াপাড়া", "বীরশ্রেষ্ঠ", "শত্রুমুক্ত"],
        },
    })

    # 8. history_tradition (UNESCO, archaeology, GI products)
    her_groups = {
        "unesco": ("ইউনেস্কো বিশ্ব ঐতিহ্য (৩টি স্থান)", "#7C3AED", "#6D28D9", "ইউনেস্কো স্বীকৃত বিশ্ব ঐতিহ্যবাহী স্থান অবস্থিত।"),
        "arch": ("প্রাচীন প্রত্নতত্ত্ব ও দুর্গনগরী", "#D97706", "#B45309", "প্রাচীন বৌদ্ধবিহার, সুলতানি-মুঘল মসজিদ, দুর্গ বা জমিদার বাড়ি।"),
        "gi_hub": ("জিআই (GI) পণ্য ও লোকঐতিহ্য", "#059669", "#047857", "ভৌগোলিক নির্দেশক (GI) স্বীকৃত ঐতিহ্যবাহী পণ্য ও লোকসংস্কৃতি।"),
        "culture": ("সাহিত্য ও আঞ্চলিক ঐতিহ্য", "#64748B", "#475569", "বাংলা সাহিত্য, সংগীত ও আঞ্চলিক ঐতিহ্যসমৃদ্ধ জেলা।"),
    }
    her_map = {
        "unesco": ["naogaon", "bagerhat", "khulna", "satkhira"],
        "arch": ["bogura", "cumilla", "dhaka", "narayanganj", "narsingdi", "chapainawabganj", "dinajpur", "rajshahi", "natore", "munshiganj", "tangail", "manikganj", "mymensingh", "jhenaidah"],
        "gi_hub": ["chandpur", "rangpur", "jamalpur", "sylhet", "moulvibazar", "netrakona", "sherpur", "jashore", "kushtia", "meherpur", "barishal", "bhola", "jhalokati", "faridpur", "gopalganj", "madaripur", "kishoreganj", "brahmanbaria", "sirajganj", "pabna", "joypurhat", "gaibandha"],
    }
    her_notes = {}
    for did in all_ids:
        dist = districts[did]
        gi_str = f" জিআই পণ্য: {', '.join(dist['giProducts'])}।" if dist["giProducts"] else ""
        her_notes[did] = f"{dist['famousForBn']}।{gi_str}"

    layers.append({
        "id": "history_tradition",
        "categoryId": "history",
        "titleBn": "ঐতিহ্য, প্রত্নতত্ত্ব ও জিআই (GI) পণ্য",
        "shortTitleBn": "ঐতিহ্য ও GI",
        "titleEn": "Heritage, Archaeology & GI Products",
        "summaryBn": "ইউনেস্কো বিশ্ব ঐতিহ্য (৩টি), প্রত্নতাত্ত্বিক নিদর্শন এবং বাংলাদেশের ভৌগোলিক নির্দেশক (GI) পণ্যসমূহ।",
        "visualType": "categorical",
        "legend": [{"id": k, "labelBn": v[0], "color": v[1], "darkColor": v[2]} for k, v in her_groups.items()],
        "districtValues": assign_groups(all_ids, her_groups, her_map, "culture", her_notes),
        "markers": [
            {"id": "un_paharpur", "titleBn": "পাহাড়পুর বৌদ্ধবিহার (UNESCO ১৯৮৫)", "subtitleBn": "বদলগাছী, নওগাঁ", "categoryBn": "ইউনেস্কো ঐতিহ্য", "lon": 88.98, "lat": 25.03, "districtId": "naogaon", "color": "#7C3AED", "icon": "heritage", "examNoteBn": "১৯৮৫ সালে ইউনেস্কো ঘোষিত সাংস্কৃতিক বিশ্ব ঐতিহ্য (পাল রাজা ধর্মপাল নির্মিত)।", "keywords": ["পাহাড়পুর", "ইউনেস্কো", "নওগাঁ"]},
            {"id": "un_shatgombuj", "titleBn": "ষাটগম্বুজ মসজিদ (UNESCO ১৯৮৫)", "subtitleBn": "বাগেরহাট · প্রকৃত গম্বুজ ৮১টি", "categoryBn": "ইউনেস্কো ঐতিহ্য", "lon": 89.74, "lat": 22.67, "districtId": "bagerhat", "color": "#7C3AED", "icon": "heritage", "examNoteBn": "১৯৮৫ সালে ইউনেস্কো স্বীকৃতি; খান জাহান আলী নির্মিত, মোট গম্বুজ ৮১টি (৭৭টি ছাদে + ৪ কোণায়)।", "keywords": ["ষাটগম্বুজ", "ইউনেস্কো", "বাগেরহাট", "৮১"]},
            {"id": "un_sundarban", "titleBn": "সুন্দরবন (UNESCO ১৯৯৭)", "subtitleBn": "দেশের একমাত্র প্রাকৃতিক বিশ্ব ঐতিহ্য", "categoryBn": "ইউনেস্কো ঐতিহ্য", "lon": 89.52, "lat": 22.15, "districtId": "khulna", "color": "#059669", "icon": "forest", "examNoteBn": "১৯৯৭ সালের ৬ ডিসেম্বর ইউনেস্কো ৭৯৮তম প্রাকৃতিক বিশ্ব ঐতিহ্য ঘোষণা করে।", "keywords": ["সুন্দরবন", "ইউনেস্কো", "১৯৯৭"]},
            {"id": "her_kantajew", "titleBn": "কান্তজিউ মন্দির (টেরাকোটা)", "subtitleBn": "কাহারোল, দিনাজপুর · ১৭৫২ খ্রি.", "categoryBn": "প্রত্নতত্ত্ব", "lon": 88.64, "lat": 25.78, "districtId": "dinajpur", "color": "#D97706", "icon": "heritage", "examNoteBn": "মহারাজা প্রাণনাথ ও রামনাথ নির্মিত বাংলার শ্রেষ্ঠ পোড়ামাটির ফলক (টেরাকোটা) মন্দির।", "keywords": ["কান্তজিউ", "দিনাজপুর", "টেরাকোটা"]},
            {"id": "her_lalbagh", "titleBn": "লালবাগ কেল্লা ও আহসান মঞ্জিল", "subtitleBn": "পুরান ঢাকা · বুড়িগঙ্গা তীর", "categoryBn": "মুঘল স্থাপত্য", "lon": 90.39, "lat": 23.72, "districtId": "dhaka", "color": "#D97706", "icon": "heritage", "examNoteBn": "১৬৭৮ সালে সুবেদার আজম শাহ শুরু করেন ও শায়েস্তা খান অসমাপ্ত রাখেন (পরী বিবির মাজার)।", "keywords": ["লালবাগ কেল্লা", "পরী বিবি", "আহসান মঞ্জিল"]},
            {"id": "her_shilaidaha", "titleBn": "শিলাইদহ কুঠিবাড়ি ও লালন আখড়া", "subtitleBn": "কুমারখালী, কুষ্টিয়া", "categoryBn": "সাহিত্য ঐতিহ্য", "lon": 89.22, "lat": 23.92, "districtId": "kushtia", "color": "#059669", "icon": "heritage", "examNoteBn": "রবীন্দ্রনাথ এখানে বসেই 'গীতাঞ্জলি' অনুবাদ ও 'সোনার তরী'র অধিকাংশ কবিতা রচনা করেন।", "keywords": ["শিলাইদহ", "কুঠিবাড়ি", "লালন", "কুষ্টিয়া"]},
            {"id": "her_gi_jamdani", "titleBn": "জামদানি শাড়ি (১ম জিআই পণ্য, ২০১৬)", "subtitleBn": "নারায়ণগঞ্জ · ইউনেস্কো অধরা ঐতিহ্য ২০১৩", "categoryBn": "জিআই পণ্য", "lon": 90.56, "lat": 23.73, "districtId": "narayanganj", "color": "#059669", "icon": "heritage", "examNoteBn": "জামদানি বাংলাদেশের ১ম জিআই পণ্য (২০১৬), ২য় ইলিশ (২০১৭), ৩য় ক্ষীরশাপাতি আম (২০১৯), ৪র্থ ঢাকাই মসলিন।", "keywords": ["জামদানি", "জিআই", "মসলিন", "ইলিশ"]},
        ],
        "examBrief": {
            "highYieldFacts": [
                "বাংলাদেশের ৩টি ইউনেস্কো বিশ্ব ঐতিহ্য: পাহাড়পুর বৌদ্ধবিহার (১৯৮৫), ষাটগম্বুজ মসজিদ (১৯৮৫), সুন্দরবন (১৯৯৭)।",
                "ইউনেস্কো অধরা সাংস্কৃতিক ঐতিহ্য (Intangible): বাউল গান (২০০৮), জামদানি বুনন (২০১৩), মঙ্গল শোভাযাত্রা (২০১৬), শীতলপাটি (২০১৭), রিকশা ও রিকশাচিত্র (২০২৩)।",
                "প্রথম ৫টি জিআই (GI) পণ্য: ১. জামদানি (২০১৬), ২. ইলিশ (২০১৭), ৩. ক্ষীরশাপাতি আম, ৪. ঢাকাই মসলিন, ৫. রাজশাহী সিল্ক।",
                "দেশের প্রাচীনতম জাদুঘর: বরেন্দ্র গবেষণা জাদুঘর (রাজশাহী, ১৯১০); লোকশিল্প জাদুঘর সোনারগাঁওয়ে (১৯৭৫)।",
            ],
            "mnemonics": [
                "অধরা ঐতিহ্য ৫টি — 'বা জা ম শী রি' (বাউল ২০০৮, জামদানি ২০১৩, মঙ্গল শোভাযাত্রা ২০১৬, শীতলপাটি ২০১৭, রিকশাচিত্র ২০২৩)।",
            ],
            "commonTraps": [
                "ষাটগম্বুজ মসজিদে গম্বুজ ৬০টি নয় — ৮১টি (৭৭টি বর্গাকার + ৪ কোণায় ৪টি মিনার গম্বুজ)!",
                "বাংলাদেশের ২টি সাংস্কৃতিক ও ১টি প্রাকৃতিক (সুন্দরবন) ইউনেস্কো বিশ্ব ঐতিহ্য।",
            ],
            "pyqKeywords": ["ইউনেস্কো", "জিআই পণ্য", "জামদানি", "ষাটগম্বুজ", "পাহাড়পুর", "শীতলপাটি", "রিকশাচিত্র", "কান্তজিউ"],
        },
    })

    # =========================================================================
    # CATEGORY 3: GEOGRAPHY & NATURE (5 layers)
    # =========================================================================

    # 9. geography (3 classic physiographic divisions + sub-regions)
    geo_groups = {
        "tertiary": ("টারশিয়ারি যুগের পাহাড়সমূহ (১২%)", "#92400E", "#B45309", "দক্ষিণ-পূর্ব (পার্বত্য চট্টগ্রাম) ও উত্তর-পূর্ব (সিলেট-গারো পাহাড়) অঞ্চলের টারশিয়ারি পাহাড়।"),
        "pleistocene": ("প্লাইস্টোসিন কালের সোপানসমূহ (৮%)", "#D97706", "#D97706", "বরেন্দ্র ভূমি, মধুপুর ও ভাওয়াল গড় এবং লালমাই পাহাড় — প্রায় ২৫,০০০ বছর পূর্বে গঠিত লালমাটি অঞ্চল।"),
        "haor_basin": ("হাওর ও নিম্ন জলাভূমি অববাহিকা", "#0284C7", "#0369A1", "সিলেট-সুনামগঞ্জ-কিশোরগঞ্জ-নেত্রকোণার গামলা আকৃতির বিস্তীর্ণ হাওর ও বিল অঞ্চল।"),
        "floodplain": ("সাম্প্রতিককালের প্লাবন সমভূমি (৬০%+)", "#10B981", "#059669", "পদ্মা-যমুনা-মেঘনা বিধৌত উর্বর পলিমাটির সমভূমি।"),
        "delta_coast": ("সক্রিয় ব-দ্বীপ ও উপকূলীয় সমভূমি (২০%)", "#0D9488", "#0F766E", "গাঙ্গেয় ব-দ্বীপ, জোয়ার-ভাটা সমভূমি ও সুন্দরবন-দ্বীপাঞ্চল।"),
    }
    geo_map = {
        "tertiary": ["rangamati", "bandarban", "khagrachhari", "chattogram", "coxs_bazar", "moulvibazar", "sherpur"],
        "pleistocene": ["rajshahi", "naogaon", "bogura", "joypurhat", "chapainawabganj", "dinajpur", "gazipur", "tangail", "mymensingh", "cumilla"],
        "haor_basin": ["sunamganj", "sylhet", "habiganj", "kishoreganj", "netrakona", "brahmanbaria"],
        "delta_coast": ["khulna", "bagerhat", "satkhira", "barishal", "bhola", "patuakhali", "pirojpur", "jhalokati", "barguna", "noakhali", "lakshmipur", "feni"],
    }
    geo_notes = {
        "bandarban": "টারশিয়ারি পাহাড়ের সর্বোচ্চ শৃঙ্গ তাজিংডং (বিজয়)/কেওক্রাডং/সাকা হাফং ও বগালেক এখানে।",
        "cumilla": "প্লাইস্টোসিন কালের ক্ষুদ্রতম সোপান 'লালমাই পাহাড়' (আয়তন ৩৪ বর্গকিমি, গড় উচ্চতা ২১ মিটার)।",
        "naogaon": "বরেন্দ্র ভূমির (আয়তন ৯,৩২০ বর্গকিমি) প্রধান অংশ; প্লাইস্টোসিন সোপানের বৃহত্তম অংশ।",
        "tangail": "মধুপুর ও ভাওয়াল গড়ের (আয়তন ৪,১০৩ বর্গকিমি) প্রধান অংশ; লালমাটির শালবন।",
        "natore": "দেশের বৃহত্তম বিল 'চলনবিল' (নাটোর, সিরাজগঞ্জ, পাবনা) অবস্থিত।",
    }
    layers.append({
        "id": "geography",
        "categoryId": "geography",
        "titleBn": "বাংলাদেশের ভূ-প্রকৃতি ও অঞ্চল",
        "shortTitleBn": "ভূ-প্রকৃতি",
        "titleEn": "Physiography & Landforms",
        "summaryBn": "টারশিয়ারি পাহাড় (১২%), প্লাইস্টোসিন সোপান (৮%: বরেন্দ্র, মধুপুর-ভাওয়াল, লালমাই) ও সাম্প্রতিক প্লাবন সমভূমি (৮০%)।",
        "visualType": "categorical",
        "legend": [{"id": k, "labelBn": v[0], "color": v[1], "darkColor": v[2]} for k, v in geo_groups.items()],
        "districtValues": assign_groups(all_ids, geo_groups, geo_map, "floodplain", geo_notes),
        "markers": [
            {"id": "geo_tazingdong", "titleBn": "তাজিংডং (বিজয়) / সাকা হাফং", "subtitleBn": "থানচি–রুমা, বান্দরবান · সর্বোচ্চ শৃঙ্গ", "categoryBn": "পর্বতশৃঙ্গ", "lon": 92.54, "lat": 21.79, "districtId": "bandarban", "color": "#92400E", "icon": "forest", "examNoteBn": "সরকারিভাবে সর্বোচ্চ শৃঙ্গ তাজিংডং (১,২৩১ মি.); জিপিএস জরিপে সাকা হাফং (১,০৫২ মি.) ও কেওক্রাডং (৯৮৬ মি.)।", "keywords": ["তাজিংডং", "কেওক্রাডং", "সাকা হাফং", "বান্দরবান"]},
            {"id": "geo_barind", "titleBn": "বরেন্দ্র ভূমি (৯,৩২০ বর্গকিমি)", "subtitleBn": "বৃহত্তম প্লাইস্টোসিন সোপান · উত্তরবঙ্গ", "categoryBn": "প্লাইস্টোসিন সোপান", "lon": 88.85, "lat": 24.85, "districtId": "naogaon", "color": "#D97706", "icon": "heritage", "examNoteBn": "রাজশাহী, নওগাঁ, বগুড়া, জয়পুরহাট, দিনাজপুরে বিস্তৃত লালমাটির উঁচু ভূমি।", "keywords": ["বরেন্দ্র ভূমি", "প্লাইস্টোসিন"]},
            {"id": "geo_madhupur", "titleBn": "মধুপুর ও ভাওয়াল গড় (৪,১০৩ বর্গকিমি)", "subtitleBn": "টাঙ্গাইল–ময়মনসিংহ–গাজীপুর", "categoryBn": "প্লাইস্টোসিন সোপান", "lon": 90.12, "lat": 24.55, "districtId": "tangail", "color": "#D97706", "icon": "forest", "examNoteBn": "টাঙ্গাইল, ময়মনসিংহ ও গাজীপুরে বিস্তৃত লালমাটির গড় ও পর্ণমোচী শালবন।", "keywords": ["মধুপুর গড়", "ভাওয়াল গড়", "প্লাইস্টোসিন"]},
            {"id": "geo_lalmai", "titleBn": "লালমাই পাহাড় (৩৪ বর্গকিমি)", "subtitleBn": "কুমিল্লা · ক্ষুদ্রতম প্লাইস্টোসিন সোপান", "categoryBn": "প্লাইস্টোসিন সোপান", "lon": 91.13, "lat": 23.41, "districtId": "cumilla", "color": "#D97706", "icon": "heritage", "examNoteBn": "কুমিল্লা শহর থেকে ৮ কিমি পশ্চিমে অবস্থিত; গড় উচ্চতা ২১ মিটার।", "keywords": ["লালমাই পাহাড়", "কুমিল্লা"]},
            {"id": "geo_chalanbeel", "titleBn": "চলনবিল (বৃহত্তম বিল)", "subtitleBn": "নাটোর–পাবনা–সিরাজগঞ্জ", "categoryBn": "জলাভূমি", "lon": 89.26, "lat": 24.38, "districtId": "natore", "color": "#0284C7", "icon": "river", "examNoteBn": "বাংলাদেশের বৃহত্তম বিল 'চলনবিল'; আত্রাই নদী এর ভেতর দিয়ে প্রবাহিত।", "keywords": ["চলনবিল", "নাটোর", "বৃহত্তম বিল"]},
            {"id": "geo_garo", "titleBn": "গারো পাহাড় ও বিজয়পুর চিনামাটি", "subtitleBn": "শেরপুর–নেত্রকোণা (ময়মনসিংহ)", "categoryBn": "পাহাড়ি অঞ্চল", "lon": 90.65, "lat": 25.13, "districtId": "netrakona", "color": "#92400E", "icon": "forest", "examNoteBn": "নেত্রকোণার দুর্গাপুরে বিজয়পুরের চিনামাটির পাহাড় ও শেরপুরে গারো পাহাড়ের পাদদেশ।", "keywords": ["গারো পাহাড়", "বিজয়পুর", "চিনামাটি"]},
        ],
        "examBrief": {
            "highYieldFacts": [
                "ভূ-প্রকৃতিগতভাবে বাংলাদেশ ৩ ভাগে বিভক্ত: টারশিয়ারি পাহাড় (১২%), প্লাইস্টোসিন সোপান (৮%), সাম্প্রতিক প্লাবন সমভূমি (৮০%)।",
                "প্লাইস্টোসিন সোপান ৩টি: বরেন্দ্র ভূমি (৯,৩২০ বর্গকিমি), মধুপুর-ভাওয়াল গড় (৪,১০৩ বর্গকিমি), লালমাই পাহাড় (৩৪ বর্গকিমি)।",
                "কর্কটক্রান্তি রেখা (২৩°৩০' উত্তর) বাংলাদেশের ঠিক মধ্যভাগ (মুন্সীগঞ্জ-কুমিল্লা-ফরিদপুর-চুয়াডাঙ্গা) দিয়ে এবং ৯০° পূর্ব দ্রাঘিমা রেখা অতিক্রম করেছে (ছেদবিন্দু ফরিদপুরের ভাঙ্গা!)।",
                "বৃহত্তম বিল: চলনবিল; বৃহত্তম হাওর: হাকালুকি; দেশের একমাত্র প্রবাল দ্বীপ: সেন্টমার্টিন; একমাত্র পাহাড়ি দ্বীপ: মহেশখালী।",
            ],
            "mnemonics": [
                "প্লাইস্টোসিন ৩ সোপান — 'ব ম লা' (বরেন্দ্র, মধুপুর-ভাওয়াল, লালমাই) = মোট ৮%।",
            ],
            "commonTraps": [
                "সিলেটের পাহাড় ও পার্বত্য চট্টগ্রামের পাহাড় টারশিয়ারি যুগের (১২%), কিন্তু কুমিল্লার লালমাই পাহাড় প্লাইস্টোসিন যুগের (৮%)!",
                "কর্কটক্রান্তি ও ৯০° পূর্ব দ্রাঘিমা রেখার ছেদবিন্দু ফরিদপুরের ভাঙ্গায় অবস্থিত।",
            ],
            "pyqKeywords": ["ভূ-প্রকৃতি", "টারশিয়ারি", "প্লাইস্টোসিন", "বরেন্দ্র", "লালমাই", "কর্কটক্রান্তি", "চলনবিল", "তাজিংডং"],
        },
    })

    # 10. rivers
    riv_groups = {
        "padma_basin": ("পদ্মা–গঙ্গা অববাহিকা", "#0284C7", "#0369A1", "পদ্মা ও এর শাখানদী (গড়াই-মধুমতি, আড়িয়াল খাঁ, মাথাভাঙ্গা) বিধৌত অঞ্চল।"),
        "jamuna_basin": ("যমুনা–ব্রহ্মপুত্র–তিস্তা অববাহিকা", "#2563EB", "#1D4ED8", "ব্রহ্মপুত্র-যমুনা, তিস্তা, ধরলা, করতোয়া ও পুরাতন ব্রহ্মপুত্র বিধৌত অঞ্চল।"),
        "meghna_basin": ("সুরমা–কুশিয়ারা–মেঘনা অববাহিকা", "#0891B2", "#0E7490", "সুরমা, কুশিয়ারা, কালনী, মেঘনা, গোমতী ও তিতাস নদী বিধৌত অঞ্চল।"),
        "ctg_hill_rivers": ("কর্ণফুলী–সাঙ্গু–মাতামুহুরী অববাহিকা", "#0D9488", "#0F766E", "চট্টগ্রাম ও পার্বত্য অঞ্চলের খরস্রোতা পাহাড়ি নদীসমূহ (কর্ণফুলী, হালদা, সাঙ্গু, নাফ)।"),
    }
    riv_map = {
        "padma_basin": ["chapainawabganj", "rajshahi", "natore", "pabna", "kushtia", "meherpur", "chuadanga", "jhenaidah", "jashore", "magura", "narail", "khulna", "bagerhat", "satkhira", "rajbari", "faridpur", "gopalganj", "madaripur", "shariatpur", "barishal", "pirojpur", "jhalokati", "patuakhali", "barguna"],
        "jamuna_basin": ["panchagarh", "thakurgaon", "dinajpur", "nilphamari", "lalmonirhat", "kurigram", "rangpur", "gaibandha", "joypurhat", "naogaon", "bogura", "sirajganj", "jamalpur", "sherpur", "mymensingh", "tangail", "manikganj", "gazipur", "dhaka"],
        "meghna_basin": ["sylhet", "sunamganj", "moulvibazar", "habiganj", "netrakona", "kishoreganj", "narsingdi", "narayanganj", "munshiganj", "brahmanbaria", "cumilla", "chandpur", "lakshmipur", "noakhali", "feni", "bhola"],
        "ctg_hill_rivers": ["chattogram", "coxs_bazar", "rangamati", "bandarban", "khagrachhari"],
    }
    riv_notes = {
        "rajbari": "গোয়ালন্দে পদ্মা ও যমুনার ঐতিহাসিক মিলনস্থল!",
        "chandpur": "চাঁদপুরে পদ্মা ও মেঘনার মিলনস্থল (বড় স্টেশন মোহনা)!",
        "jamalpur": "দেওয়ানগঞ্জে ব্রহ্মপুত্র দুই ধারায় (যমুনা ও পুরাতন ব্রহ্মপুত্র) বিভক্ত হয়।",
        "sylhet": "জকিগঞ্জের অমলশিদে ভারতের বরাক নদী সুরমা ও কুশিয়ারা নামে বিভক্ত হয়।",
        "habiganj": "আজমিরীগঞ্জে সুরমা ও কুশিয়ারা মিলিত হয়ে কালনী-মেঘনা নাম ধারণ করে।",
        "chattogram": "হালদা নদী বাংলাদেশের একমাত্র প্রাকৃতিক মৎস্য প্রজনন ক্ষেত্র (বঙ্গবন্ধু মৎস্য হেরিটেজ)।",
        "kurigram": "ব্রহ্মপুত্র নদের প্রবেশদ্বার; সর্বাধিক ১৬টি নদ-নদী এ জেলা দিয়ে প্রবাহিত।",
    }
    layers.append({
        "id": "rivers",
        "categoryId": "geography",
        "titleBn": "নদ-নদী, মোহনা ও নদী অববাহিকা",
        "shortTitleBn": "নদ-নদী",
        "titleEn": "Major Rivers & Confluences",
        "summaryBn": "১৪টি প্রধান নদীর বাস্তব গতিপথ, বিসিএসে বারবার আসা মোহনা (গোয়ালন্দ, চাঁদপুর, ভৈরব, আজমিরীগঞ্জ) ও ৫৭টি অভিন্ন নদী।",
        "visualType": "categorical",
        "legend": [{"id": k, "labelBn": v[0], "color": v[1], "darkColor": v[2]} for k, v in riv_groups.items()],
        "districtValues": assign_groups(all_ids, riv_groups, riv_map, "padma_basin", riv_notes),
        "markers": [
            {"id": "conf_goalundo", "titleBn": "পদ্মা + যমুনা মিলনস্থল (গোয়ালন্দ)", "subtitleBn": "রাজবাড়ী · সবচেয়ে জনপ্রিয় বিসিএস প্রশ্ন", "categoryBn": "নদী মোহনা", "lon": 89.78, "lat": 23.79, "districtId": "rajbari", "color": "#0284C7", "icon": "river", "examNoteBn": "পদ্মা ও যমুনা রাজবাড়ীর গোয়ালন্দে মিলিত হয়ে পদ্মা নামে দক্ষিণ-পূর্বে প্রবাহিত হয়।", "keywords": ["গোয়ালন্দ", "পদ্মা", "যমুনা", "মিলনস্থল"]},
            {"id": "conf_chandpur", "titleBn": "পদ্মা + মেঘনা মিলনস্থল (চাঁদপুর)", "subtitleBn": "বড় স্টেশন মোহনা · চাঁদপুর", "categoryBn": "নদী মোহনা", "lon": 90.63, "lat": 23.24, "districtId": "chandpur", "color": "#0284C7", "icon": "river", "examNoteBn": "পদ্মা ও মেঘনা চাঁদপুরে মিলিত হয়ে নিম্ন মেঘনা নামে বঙ্গোপসাগরে পতিত হয়।", "keywords": ["চাঁদপুর", "পদ্মা", "মেঘনা", "মোহনা"]},
            {"id": "conf_bhairab", "titleBn": "পুরাতন ব্রহ্মপুত্র + মেঘনা (ভৈরব)", "subtitleBn": "ভৈরব বাজার, কিশোরগঞ্জ", "categoryBn": "নদী মোহনা", "lon": 90.98, "lat": 24.04, "districtId": "kishoreganj", "color": "#0891B2", "icon": "river", "examNoteBn": "পুরাতন ব্রহ্মপুত্র ভৈরব বাজারের কাছে মেঘনা নদীর সাথে মিলিত হয়।", "keywords": ["ভৈরব", "পুরাতন ব্রহ্মপুত্র", "মেঘনা"]},
            {"id": "conf_amalshid", "titleBn": "বরাক → সুরমা + কুশিয়ারা (অমলশিদ)", "subtitleBn": "জকিগঞ্জ, সিলেট", "categoryBn": "নদী বিভাজন", "lon": 92.48, "lat": 24.88, "districtId": "sylhet", "color": "#0D9488", "icon": "river", "examNoteBn": "ভারতের বরাক নদী সিলেটের জকিগঞ্জের অমলশিদে সুরমা ও কুশিয়ারা নামে বিভক্ত হয়।", "keywords": ["বরাক", "অমলশিদ", "সুরমা", "কুশিয়ারা"]},
            {"id": "conf_ajmiriganj", "titleBn": "সুরমা + কুশিয়ারা → মেঘনা (আজমিরীগঞ্জ)", "subtitleBn": "হবিগঞ্জ–কিশোরগঞ্জ সীমান্ত", "categoryBn": "নদী মোহনা", "lon": 91.22, "lat": 24.54, "districtId": "habiganj", "color": "#0891B2", "icon": "river", "examNoteBn": "সুরমা ও কুশিয়ারা আজমিরীগঞ্জে (মারকুলি) পুনরায় মিলিত হয়ে কালনী ও পরে মেঘনা নাম নেয়।", "keywords": ["আজমিরীগঞ্জ", "সুরমা", "কুশিয়ারা", "মেঘনা"]},
            {"id": "riv_halda", "titleBn": "হালদা নদী (প্রাকৃতিক মৎস্য প্রজনন ক্ষেত্র)", "subtitleBn": "চট্টগ্রাম · একমাত্র অভ্যন্তরীণ উৎপত্তির নদী", "categoryBn": "বিশেষ নদী", "lon": 91.86, "lat": 22.52, "districtId": "chattogram", "color": "#059669", "icon": "river", "examNoteBn": "হালদা দক্ষিণ এশিয়ার একমাত্র প্রাকৃতিক কার্পজাতীয় মৎস্য প্রজনন ক্ষেত্র; ২০২০ সালে 'বঙ্গবন্ধু মৎস্য হেরিটেজ' ঘোষিত।", "keywords": ["হালদা", "মৎস্য প্রজনন", "চট্টগ্রাম"]},
            {"id": "riv_teesta_barrage", "titleBn": "তিস্তা ব্যারাজ (ডালিয়া)", "subtitleBn": "দেশের বৃহত্তম সেচ প্রকল্প · নীলফামারী", "categoryBn": "সেচ প্রকল্প", "lon": 89.07, "lat": 26.17, "districtId": "nilphamari", "color": "#2563EB", "icon": "river", "examNoteBn": "তিস্তা ব্যারাজ দেশের বৃহত্তম সেচ প্রকল্প (১৯৯০); ২য় বৃহত্তম মুহুরী (ফেনী)।", "keywords": ["তিস্তা ব্যারাজ", "ডালিয়া", "সেচ প্রকল্প"]},
        ],
        "defaultOverlays": ["rivers"],
        "examBrief": {
            "highYieldFacts": [
                "আন্তর্জাতিক / অভিন্ন নদী ৫৭টি: ভারতের সাথে ৫৪টি, মিয়ানমারের সাথে ৩টি (নাফ, সাঙ্গু, মাতামুহুরী)।",
                "মিলনস্থল: পদ্মা+যমুনা = গোয়ালন্দ (রাজবাড়ী); পদ্মা+মেঘনা = চাঁদপুর; পুরাতন ব্রহ্মপুত্র+মেঘনা = ভৈরব; সুরমা+কুশিয়ারা = আজমিরীগঞ্জ।",
                "দীর্ঘতম নদী: সুরমা/পদ্মা (বিভিন্ন সূত্রভেদে); প্রশস্ততম: যমুনা; গভীরতম: মেঘনা; খরস্রোতা: কর্ণফুলী।",
                "বাংলাদেশে উৎপত্তি ও সমাপ্ত নদী: হালদা ও সাঙ্গু/মাতামুহুরী (বিসিএসে সাধারণত হালদা ও সাঙ্গু আসে)।",
            ],
            "mnemonics": [
                "মোহনা — 'প-য-গো, প-মে-চাঁ, স-কু-আ' (পদ্মা+যমুনা=গোয়ালন্দ, পদ্মা+মেঘনা=চাঁদপুর, সুরমা+কুশিয়ারা=আজমিরীগঞ্জ)।",
                "মিয়ানমারের সাথে ৩ অভিন্ন নদী — 'না সা মা' (নাফ, সাঙ্গু, মাতামুহুরী)।",
            ],
            "commonTraps": [
                "গঙ্গা বাংলাদেশে প্রবেশ করে চাঁপাইনবাবগঞ্জ দিয়ে, আর ব্রহ্মপুত্র প্রবেশ করে কুড়িগ্রাম দিয়ে।",
                "গঙ্গা পানি বণ্টন চুক্তি স্বাক্ষরিত হয় ১২ ডিসেম্বর ১৯৯৬ (মেয়াদ ৩০ বছর, ২০২৬ সাল পর্যন্ত)।",
            ],
            "pyqKeywords": ["নদী", "গোয়ালন্দ", "চাঁদপুর", "অভিন্ন নদী", "৫৪টি", "হালদা", "বরাক", "সুরমা", "কর্ণফুলী", "তিস্তা"],
        },
    })

    # 11. forests (forest types + haor wetlands)
    for_groups = {
        "mangrove": ("ম্যানগ্রোভ / গরান বন (সুন্দরবন ও টেংরাগিরি)", "#065F46", "#059669", "জোয়ার-ভাটা বিধৌত লবণাক্ত ম্যানগ্রোভ বনাঞ্চল (সুন্দরী, গেওয়া, গরান, গোলপাতা ও রয়েল বেঙ্গল টাইগার)।"),
        "evergreen": ("ক্রান্তীয় চিরহরিৎ ও পাহাড়ি বন", "#15803D", "#16A34A", "পার্বত্য চট্টগ্রাম ও সিলেটের পাহাড়ি চিরহরিৎ বন (সেগুন, গর্জন, বাঁশ, উল্লুক ও হাতি)।"),
        "deciduous": ("পর্ণমোচী / শালবন (মধুপুর ও ভাওয়াল)", "#65A30D", "#84CC16", "প্লাইস্টোসিন লালমাটির পর্ণমোচী শাল-গজারি বন (শীতে পাতা ঝরে)।"),
        "swamp_haor": ("মিঠাপানির জলাবন ও হাওর ইকোসিস্টেম", "#0284C7", "#0EA5E9", "রাতারগুল মিঠাপানির জলাবন এবং হাকালুকি-টাঙ্গুয়ার হাওরের জীববৈচিত্র্য ও পরিযায়ী পাখি।"),
        "social": ("সামাজিক ও গ্রামীণ বনায়ন", "#A7F3D0", "#115E59", "কৃষিপ্রধান ও গ্রামীণ সামাজিক বনায়ন এলাকা (উপকূলীয় সবুজ বেষ্টনীসহ)।"),
    }
    for_map = {
        "mangrove": ["khulna", "bagerhat", "satkhira", "barguna", "patuakhali", "bhola", "noakhali"],
        "evergreen": ["rangamati", "bandarban", "khagrachhari", "chattogram", "coxs_bazar", "moulvibazar", "habiganj", "sherpur"],
        "deciduous": ["tangail", "gazipur", "mymensingh", "dinajpur", "rangpur", "naogaon"],
        "swamp_haor": ["sylhet", "sunamganj", "kishoreganj", "netrakona"],
    }
    for_notes = {
        "khulna": "সুন্দরবনের মূল অংশ (বাংলাদেশে ৬,০১৭ বর্গকিমি = ৬২%); ১৯৯২ সালে ১ম রামসার সাইট ও ১৯৯৭-এ ইউনেস্কো ঐতিহ্য।",
        "sylhet": "দেশের একমাত্র মিঠাপানির জলাবন (Swamp Forest) 'রাতারগুল' গোয়াইনঘাটে অবস্থিত।",
        "sunamganj": "টাঙ্গুয়ার হাওর (তাহিরপুর-ধর্মপাশা) বাংলাদেশের ২য় রামসার সাইট (২০০০)।",
        "moulvibazar": "দেশের বৃহত্তম হাওর হাকালুকি এবং লাউয়াছড়া জাতীয় উদ্যান (উল্লুক/Hoolock Gibbon-এর আবাস)।",
        "noakhali": "নিঝুম দ্বীপ জাতীয় উদ্যান — মায়াবী চিত্রা হরিণের অভয়ারণ্য।",
        "barguna": "টেংরাগিরি (ফাতরার বন) — সুন্দরবনের পর দেশের ২য় বৃহত্তম ম্যানগ্রোভ বন।",
    }
    layers.append({
        "id": "forests",
        "categoryId": "geography",
        "titleBn": "বনাঞ্চল, জলাবন ও হাওর জীববৈচিত্র্য",
        "shortTitleBn": "বনাঞ্চল ও হাওর",
        "titleEn": "Forests, Wetlands & Haors",
        "summaryBn": "ম্যানগ্রোভ (সুন্দরবন), পাহাড়ি চিরহরিৎ, পর্ণমোচী শালবন, রাতারগুল জলাবন ও রামসার সাইটসমূহ।",
        "visualType": "categorical",
        "legend": [{"id": k, "labelBn": v[0], "color": v[1], "darkColor": v[2]} for k, v in for_groups.items()],
        "districtValues": assign_groups(all_ids, for_groups, for_map, "social", for_notes),
        "markers": [
            {"id": "for_sundarban", "titleBn": "সুন্দরবন (৬,০১৭ বর্গকিমি · ১ম রামসার)", "subtitleBn": "খুলনা–বাগেরহাট–সাতক্ষীরা (মোট ৫ জেলা)", "categoryBn": "ম্যানগ্রোভ বন", "lon": 89.45, "lat": 22.12, "districtId": "khulna", "color": "#065F46", "icon": "forest", "examNoteBn": "পৃথিবীর বৃহত্তম ম্যানগ্রোভ বন (মোট ১০,০০০ বর্গকিমি, বাংলাদেশে ৬,০১৭ বর্গকিমি); ১৯৯২ সালে ১ম রামসার সাইট।", "keywords": ["সুন্দরবন", "রামসার", "ম্যানগ্রোভ", "৬০১৭"]},
            {"id": "for_ratargul", "titleBn": "রাতারগুল সোয়াম্প ফরেস্ট", "subtitleBn": "একমাত্র মিঠাপানির জলাবন · গোয়াইনঘাট, সিলেট", "categoryBn": "জলাবন", "lon": 91.93, "lat": 25.01, "districtId": "sylhet", "color": "#0284C7", "icon": "forest", "examNoteBn": "বাংলাদেশের একমাত্র মিঠাপানির জলাবন (Freshwater Swamp Forest); গোয়াইন নদীর তীরে অবস্থিত।", "keywords": ["রাতারগুল", "জলাবন", "সোয়াম্প ফরেস্ট"]},
            {"id": "for_tanguar", "titleBn": "টাঙ্গুয়ার হাওর (২য় রামসার সাইট)", "subtitleBn": "তাহিরপুর–ধর্মপাশা, সুনামগঞ্জ", "categoryBn": "রামসার সাইট", "lon": 91.08, "lat": 25.14, "districtId": "sunamganj", "color": "#0284C7", "icon": "river", "examNoteBn": "২০০০ সালে বাংলাদেশের ২য় রামসার সাইট (আন্তর্জাতিক গুরুত্বপূর্ণ জলাভূমি) ঘোষিত।", "keywords": ["টাঙ্গুয়ার হাওর", "রামসার", "সুনামগঞ্জ"]},
            {"id": "for_hakaluki", "titleBn": "হাকালুকি হাওর (বৃহত্তম হাওর)", "subtitleBn": "মৌলভীবাজার–সিলেট · ১৮,১১৫ হেক্টর", "categoryBn": "হাওর", "lon": 92.06, "lat": 24.66, "districtId": "moulvibazar", "color": "#0369A1", "icon": "river", "examNoteBn": "বাংলাদেশের সর্ববৃহৎ হাওর হাকালুকি; মৌলভীবাজার ও সিলেট জেলায় বিস্তৃত।", "keywords": ["হাকালুকি", "বৃহত্তম হাওর", "মৌলভীবাজার"]},
            {"id": "for_lawachara", "titleBn": "লাউয়াছড়া জাতীয় উদ্যান", "subtitleBn": "কমলগঞ্জ, মৌলভীবাজার · উল্লুকের আবাস", "categoryBn": "চিরহরিৎ বন", "lon": 91.78, "lat": 24.33, "districtId": "moulvibazar", "color": "#15803D", "icon": "forest", "examNoteBn": "বিরল প্রজাতির উল্লুক (Western Hoolock Gibbon) ও চশমাপরা হনুমানের জন্য বিখ্যাত।", "keywords": ["লাউয়াছড়া", "মৌলভীবাজার", "জাতীয় উদ্যান"]},
            {"id": "for_madhupur", "titleBn": "মধুপুর ও ভাওয়াল শালবন", "subtitleBn": "টাঙ্গাইল–গাজীপুর · পর্ণমোচী বন", "categoryBn": "পর্ণমোচী বন", "lon": 90.08, "lat": 24.68, "districtId": "tangail", "color": "#65A30D", "icon": "forest", "examNoteBn": "দেশের প্রধান ক্রান্তীয় পর্ণমোচী (শাল-গজারি) বনাঞ্চল; টাঙ্গাইল, ময়মনসিংহ ও গাজীপুরে।", "keywords": ["মধুপুর", "ভাওয়াল", "শালবন", "পর্ণমোচী"]},
            {"id": "for_nijhum", "titleBn": "নিঝুম দ্বীপ জাতীয় উদ্যান", "subtitleBn": "হাতিয়া, নোয়াখালী · চিত্রা হরিণ", "categoryBn": "উপকূলীয় বন", "lon": 91.00, "lat": 22.06, "districtId": "noakhali", "color": "#065F46", "icon": "forest", "examNoteBn": "মেঘনার মোহনায় জেগে ওঠা দ্বীপ; চিত্রা হরিণ ও ম্যানগ্রোভ বনের জন্য বিখ্যাত।", "keywords": ["নিঝুম দ্বীপ", "হাতিয়া", "নোয়াখালী"]},
        ],
        "examBrief": {
            "highYieldFacts": [
                "বাংলাদেশের ২টি রামসার সাইট (Ramsar Site): ১. সুন্দরবন (১৯৯২), ২. টাঙ্গুয়ার হাওর (২০০০)।",
                "সুন্দরবন মোট ৫টি জেলা জুড়ে বিস্তৃত (খুলনা, বাগেরহাট, সাতক্ষীরা, বরগুনা, পটুয়াখালী) — তবে মূল অংশ খুলনা, বাগেরহাট, সাতক্ষীরায়।",
                "পরিবেশের ভারসাম্য রক্ষায় মোট ভূমির ২৫% বনভূমি থাকা প্রয়োজন (বাংলাদেশে সরকারি হিসাবে ~১৫–১৭%)।",
                "সর্বাধিক বনভূমি রাঙামাটি/বাগেরহাট-খুলনা অঞ্চলে; দেশের একমাত্র মিঠাপানির জলাবন রাতারগুল (সিলেট)।",
            ],
            "mnemonics": [
                "৩ প্রধান বন — 'সু-প-শ' (সুন্দরবন ম্যানগ্রোভ, পাহাড়ি চিরহরিৎ, শালবন পর্ণমোচী)।",
            ],
            "commonTraps": [
                "রামসার কনভেনশন (১৯৭১, ইরান) জলাভূমি সংরক্ষণ বিষয়ক — বাংলাদেশে রামসার সাইট ২টি (সুন্দরবন ও টাঙ্গুয়ার হাওর, হাকালুকি নয়!)।",
                "জাতীয় বৃক্ষ: আমগাছ (২০১০), জাতীয় ফল: কাঁঠাল, জাতীয় পশু: রয়েল বেঙ্গল টাইগার।",
            ],
            "pyqKeywords": ["সুন্দরবন", "রামসার", "রাতারগুল", "হাকালুকি", "টাঙ্গুয়ার", "পর্ণমোচী", "ম্যানগ্রোভ", "লাউয়াছড়া"],
        },
    })

    # 12. weather (rainfall & climate zones)
    wx_groups = {
        "very_high_rain": ("অতিভারী বৃষ্টিপাত (> ৩,৫০০ মিমি)", "#1D4ED8", "#2563EB", "উত্তর-পূর্ব সিলেট ও দক্ষিণ-পূর্ব কক্সবাজার-চট্টগ্রাম — দেশের সর্বাধিক বৃষ্টিপাত অঞ্চল।"),
        "high_rain": ("ভারী বৃষ্টিপাত (২,৫০০ – ৩,৫০০ মিমি)", "#0284C7", "#0369A1", "পার্বত্য চট্টগ্রাম, উপকূলীয় বরিশাল-নোয়াখালী ও ময়মনসিংহ সীমান্ত।"),
        "moderate_rain": ("মাঝারি বৃষ্টিপাত (১,৮০০ – ২,৫০০ মিমি)", "#38BDF8", "#075985", "মধ্যাঞ্চল ঢাকা, কুমিল্লা, খুলনা ও রংপুর সমভূমি।"),
        "low_rain_extreme": ("সর্বনিম্ন বৃষ্টি ও চরমভাবাপন্ন (< ১,৬০০ মিমি)", "#F59E0B", "#B45309", "পশ্চিম-উত্তরবঙ্গ (নাটোর, রাজশাহী, চুয়াডাঙ্গা) — গ্রীষ্মে তীব্র দাবদাহ ও কম বৃষ্টিপাত।"),
        "cold_north": ("শীতলতম উত্তরবঙ্গ (শৈত্যপ্রবাহ বলয়)", "#6366F1", "#4F46E5", "হিমালয় সংলগ্ন পঞ্চগড়-ঠাকুরগাঁও-দিনাজপুর-কুড়িগ্রাম — শীতে তীব্র শৈত্যপ্রবাহ।"),
    }
    wx_map = {
        "very_high_rain": ["sylhet", "moulvibazar", "sunamganj", "coxs_bazar", "chattogram"],
        "high_rain": ["habiganj", "bandarban", "rangamati", "khagrachhari", "noakhali", "feni", "lakshmipur", "bhola", "patuakhali", "barguna", "netrakona", "sherpur"],
        "low_rain_extreme": ["natore", "rajshahi", "chapainawabganj", "naogaon", "pabna", "kushtia", "meherpur", "chuadanga", "jashore", "jhenaidah"],
        "cold_north": ["panchagarh", "thakurgaon", "dinajpur", "nilphamari", "lalmonirhat", "kurigram", "rangpur"],
    }
    wx_notes = {
        "sylhet": "জৈন্তাপুরের 'লালখান' (লালাখাল) বাংলাদেশের সর্বাধিক বৃষ্টিপাতস্থল (গড় প্রায় ৫,০০০+ মিমি)!",
        "natore": "নাটোরের 'লালপুর' বাংলাদেশের সর্বনিম্ন বৃষ্টিপাতস্থল (~১,২৩৯ মিমি) এবং অন্যতম উষ্ণতম স্থান!",
        "panchagarh": "তেঁতুলিয়ায় বাংলাদেশের ইতিহাসের সর্বনিম্ন তাপমাত্রা ২.৬° সে. (৮ জানুয়ারি ২০১৮) রেকর্ড হয়!",
        "moulvibazar": "শ্রীমঙ্গল গড় তাপমাত্রায় দেশের শীতলতম ও অন্যতম বৃষ্টিবহুল স্টেশন।",
        "chuadanga": "গ্রীষ্মকালে বাংলাদেশের অন্যতম সর্বোচ্চ তাপমাত্রা ও তীব্র তাপপ্রবাহপ্রবণ জেলা।",
    }
    layers.append({
        "id": "weather",
        "categoryId": "geography",
        "titleBn": "আবহাওয়া, জলবায়ু ও বৃষ্টিপাত মানচিত্র",
        "shortTitleBn": "আবহাওয়া",
        "titleEn": "Climate, Rainfall & Temperature",
        "summaryBn": "সর্বাধিক ও সর্বনিম্ন বৃষ্টিপাতস্থল (লালখান বনাম লালপুর), শীতলতম তেঁতুলিয়া-শ্রীমঙ্গল ও দাবদাহ বলয়।",
        "visualType": "categorical",
        "legend": [{"id": k, "labelBn": v[0], "color": v[1], "darkColor": v[2]} for k, v in wx_groups.items()],
        "districtValues": assign_groups(all_ids, wx_groups, wx_map, "moderate_rain", wx_notes),
        "markers": [
            {"id": "wx_lalkhan", "titleBn": "সর্বাধিক বৃষ্টিপাত: লালখান (সিলেট)", "subtitleBn": "জৈন্তাপুর · বার্ষিক ~৫,০০০+ মিমি", "categoryBn": "বৃষ্টিপাত রেকর্ড", "lon": 92.17, "lat": 25.10, "districtId": "sylhet", "color": "#1D4ED8", "icon": "river", "examNoteBn": "বাংলাদেশের সর্বাধিক বৃষ্টিপাত হয় সিলেটের লালখানে (লালাখাল); ২য় শ্রীমঙ্গল।", "keywords": ["লালখান", "সর্বাধিক বৃষ্টিপাত", "সিলেট"]},
            {"id": "wx_lalpur", "titleBn": "সর্বনিম্ন বৃষ্টিপাত ও উষ্ণতম: লালপুর", "subtitleBn": "নাটোর · বার্ষিক ~১,২৩৯ মিমি", "categoryBn": "উষ্ণ ও শুষ্ক রেকর্ড", "lon": 88.97, "lat": 24.18, "districtId": "natore", "color": "#F59E0B", "icon": "disaster", "examNoteBn": "নাটোরের লালপুরে সর্বনিম্ন বৃষ্টিপাত এবং গ্রীষ্মকালে দেশের সর্বোচ্চ গড় তাপমাত্রা দেখা যায়।", "keywords": ["লালপুর", "সর্বনিম্ন বৃষ্টিপাত", "নাটোর"]},
            {"id": "wx_tetulia", "titleBn": "সর্বনিম্ন তাপমাত্রা: তেঁতুলিয়া (২.৬° সে.)", "subtitleBn": "পঞ্চগড় · ৮ জানুয়ারি ২০১৮ রেকর্ড", "categoryBn": "শীতলতম রেকর্ড", "lon": 88.35, "lat": 26.49, "districtId": "panchagarh", "color": "#6366F1", "icon": "disaster", "examNoteBn": "তেঁতুলিয়ায় বাংলাদেশের ইতিহাসের সর্বনিম্ন ২.৬° সেলসিয়াস তাপমাত্রা রেকর্ড হয় (আগের রেকর্ড শ্রীমঙ্গলে ২.৮° সে., ১৯৬৮)।", "keywords": ["তেঁতুলিয়া", "সর্বনিম্ন তাপমাত্রা", "শ্রীমঙ্গল"]},
            {"id": "wx_srimangal", "titleBn": "শীতলতম গড় স্থান: শ্রীমঙ্গল", "subtitleBn": "মৌলভীবাজার · চা-অঞ্চলের নাতিশীতোষ্ণ জলবায়ু", "categoryBn": "জলবায়ু স্টেশন", "lon": 91.73, "lat": 24.31, "districtId": "moulvibazar", "color": "#0284C7", "icon": "river", "examNoteBn": "ঐতিহ্যগতভাবে বাংলাদেশের শীতলতম ও অন্যতম বৃষ্টিবহুল অঞ্চল।", "keywords": ["শ্রীমঙ্গল", "শীতলতম", "মৌলভীবাজার"]},
            {"id": "wx_chuadanga", "titleBn": "তীব্র দাবদাহ বলয়: চুয়াডাঙ্গা–যশোর", "subtitleBn": "গ্রীষ্মে ৪২–৪৩°+ সেলসিয়াস", "categoryBn": "তাপপ্রবাহ", "lon": 88.85, "lat": 23.64, "districtId": "chuadanga", "color": "#EA580C", "icon": "disaster", "examNoteBn": "সাম্প্রতিক বছরগুলোতে চুয়াডাঙ্গা, যশোর ও পাবনায় (ঈশ্বরদী) দেশের সর্বোচ্চ তাপমাত্রা (৪৩°+ সে.) রেকর্ড হয়েছে।", "keywords": ["চুয়াডাঙ্গা", "তাপপ্রবাহ", "সর্বোচ্চ তাপমাত্রা"]},
        ],
        "examBrief": {
            "highYieldFacts": [
                "বাংলাদেশের জলবায়ু: ক্রান্তীয় মৌসুমি জলবায়ু (Tropical Monsoon Climate); বার্ষিক গড় বৃষ্টিপাত প্রায় ২০৩ সেমি।",
                "সর্বাধিক বৃষ্টিপাত: সিলেটের লালখান (লালাখাল); সর্বনিম্ন বৃষ্টিপাত: নাটোরের লালপুর।",
                "শীতলতম স্থান: শ্রীমঙ্গল (গড়) / তেঁতুলিয়া (সর্বনিম্ন রেকর্ড ২.৬° সে., ২০১৮); উষ্ণতম: লালপুর (নাটোর) / চুয়াডাঙ্গা-রাজশাহী।",
                "বাংলাদেশে মোট বৃষ্টিপাতের ৮০% হয় বর্ষাকালে (দক্ষিণ-পশ্চিম মৌসুমি বায়ুর প্রভাবে)।",
            ],
            "mnemonics": [
                "দুই 'লাল' — 'লালখান (সিলেট) = সর্বাধিক বৃষ্টি' বনাম 'লালপুর (নাটোর) = সর্বনিম্ন বৃষ্টি'!",
            ],
            "commonTraps": [
                "বাংলাদেশের জলবায়ু 'সমভাবাপন্ন' নয়, 'ক্রান্তীয় মৌসুমি জলবায়ু' (বিসিএসে প্রায়ই আসে)।",
                "বাংলাদেশে গ্রীষ্মকালীন ঝড় 'কালবৈশাখী' উত্তর-পশ্চিম দিক থেকে আসে (Nor'wester)।",
            ],
            "pyqKeywords": ["জলবায়ু", "লালখান", "লালপুর", "মৌসুমি", "শ্রীমঙ্গল", "তেঁতুলিয়া", "বৃষ্টিপাত", "কালবৈশাখী"],
        },
    })

    # 13. disaster (BNBC seismic zones + cyclone/flood/drought hazards)
    dis_groups = {
        "seismic_high": ("উচ্চ ভূমিকম্প ঝুঁকি (জোন-১ · সিলেট–ময়মনসিংহ–রংপুর)", "#DC2626", "#B91C1C", "ডাউকি চ্যুতি ও ইন্দো-বার্মা প্লেট সংলগ্ন তীব্র ভূমিকম্পপ্রবণ অঞ্চল (সিসমিক জোন-১/৪)।"),
        "cyclone_surge": ("ঘূর্ণিঝড় ও জলোচ্ছ্বাস বলয় (উপকূল)", "#0284C7", "#0369A1", "বঙ্গোপসাগরীয় ঘূর্ণিঝড় (সিডর, আইলা, আম্ফান, মোখা, রেমাল) ও লবণাক্ততা ঝুঁকি।"),
        "river_erosion": ("নদীভাঙন ও মৌসুমি বন্যা বলয়", "#D97706", "#B45309", "যমুনা-পদ্মা-মেঘনা তীরবর্তী তীব্র নদীভাঙন ও বর্ষাকালীন বন্যাপ্রবণ জেলা।"),
        "drought": ("খরা ও ভূগর্ভস্থ পানি সংকট বলয় (বরেন্দ্র)", "#CA8A04", "#A16207", "শুষ্ক মৌসুমে খরা, ভূগর্ভস্থ পানির স্তর নিচে নামা ও তাপপ্রবাহ।"),
        "moderate": ("মাঝারি ভূমিকম্প ও নগর জলাবদ্ধতা (জোন-২)", "#64748B", "#475569", "মধ্যম ভূমিকম্প ঝুঁকি (মধুপুর চ্যুতি সংলগ্ন) ও আঞ্চলিক বন্যা/বজ্রপাত ঝুঁকি।"),
    }
    dis_map = {
        "seismic_high": ["sylhet", "sunamganj", "moulvibazar", "habiganj", "netrakona", "mymensingh", "sherpur", "jamalpur", "kurigram", "lalmonirhat", "rangpur", "gaibandha", "kishoreganj", "brahmanbaria", "rangamati", "khagrachhari"],
        "cyclone_surge": ["coxs_bazar", "chattogram", "feni", "noakhali", "lakshmipur", "bhola", "patuakhali", "barguna", "barishal", "pirojpur", "jhalokati", "bagerhat", "khulna", "satkhira"],
        "river_erosion": ["sirajganj", "bogura", "tangail", "manikganj", "rajbari", "faridpur", "shariatpur", "madaripur", "chandpur", "munshiganj", "pabna"],
        "drought": ["rajshahi", "chapainawabganj", "naogaon", "natore", "joypurhat", "dinajpur", "thakurgaon", "panchagarh", "nilphamari", "chuadanga", "meherpur", "kushtia"],
    }
    dis_notes = {
        "sylhet": "ডাউকি ফল্টের (মেঘালয় সীমান্ত) ঠিক দক্ষিণে — বাংলাদেশের সর্বাধিক ভূমিকম্প ঝুঁকিপূর্ণ জেলা ও আকস্মিক পাহাড়ি ঢলপ্রবণ।",
        "bandarban": "পাহাড়ধস (Landslide) ও মাঝারি-উচ্চ ভূমিকম্প ঝুঁকিপূর্ণ পার্বত্য জেলা।",
        "bhola": "১৯৭০ সালের ১২ নভেম্বর ইতিহাসের ভয়াবহতম 'ভোলা ঘূর্ণিঝড়'-এ প্রায় ৫ লাখ মানুষের প্রাণহানি ঘটে।",
        "bagerhat": "১৫ নভেম্বর ২০০৭ সুপার সাইক্লোন 'সিডর' বলেশ্বর-সুন্দরবন উপকূলে আঘাত হানে।",
        "satkhira": "২৫ মে ২০০৯ ঘূর্ণিঝড় 'আইলা' এবং ২০২০ সালে 'আম্ফান' এ উপকূলে ব্যাপক জলোচ্ছ্বাস ঘটায়।",
        "chattogram": "২৯ এপ্রিল ১৯৯১ ভয়াবহ ঘূর্ণিঝড়ে চট্টগ্রাম-কক্সবাজার উপকূলে ১.৩৮ লাখ+ প্রাণহানি ঘটে।",
    }
    layers.append({
        "id": "disaster",
        "categoryId": "geography",
        "titleBn": "দুর্যোগ ব্যবস্থাপনা ও ভূমিকম্প বলয়",
        "shortTitleBn": "দুর্যোগ ও ভূমিকম্প",
        "titleEn": "Disasters & Seismic Zones",
        "summaryBn": "ভূমিকম্প বলয় (ডাউকি ও মধুপুর চ্যুতি), উপকূলীয় ঘূর্ণিঝড় (১৯৭০, ১৯৯১, সিডর, আইলা, রেমাল), নদীভাঙন ও খরা।",
        "visualType": "categorical",
        "legend": [{"id": k, "labelBn": v[0], "color": v[1], "darkColor": v[2]} for k, v in dis_groups.items()],
        "districtValues": assign_groups(all_ids, dis_groups, dis_map, "moderate", dis_notes),
        "markers": [
            {"id": "dis_dauki", "titleBn": "ডাউকি চ্যুতি (সর্বোচ্চ ভূমিকম্প ঝুঁকি)", "subtitleBn": "সিলেট–সুনামগঞ্জ–মেঘালয় সীমান্ত", "categoryBn": "ভূমিকম্প বলয়", "lon": 91.95, "lat": 25.15, "districtId": "sylhet", "color": "#DC2626", "icon": "disaster", "examNoteBn": "১৮৯৭ সালের গ্রেট আসাম ভূমিকম্প (৮.১+ মাত্রা) এ চ্যুতি অঞ্চলে ঘটে; সিলেট জোন-১ (সর্বোচ্চ ঝুঁকি)।", "keywords": ["ডাউকি", "ভূমিকম্প", "সিলেট", "জোন-১"]},
            {"id": "dis_madhupur", "titleBn": "মধুপুর চ্যুতি (ঢাকা-টাঙ্গাইল ঝুঁকি)", "subtitleBn": "টাঙ্গাইল–ময়মনসিংহ · ঢাকা অঞ্চলের হুমকি", "categoryBn": "ভূমিকম্প চ্যুতি", "lon": 90.05, "lat": 24.48, "districtId": "tangail", "color": "#EA580C", "icon": "disaster", "examNoteBn": "ঢাকার অদূরে অবস্থিত সক্রিয় মধুপুর চ্যুতি (Madhupur Fault) রাজধানী ঢাকার জন্য বড় ভূমিকম্প ঝুঁকি।", "keywords": ["মধুপুর চ্যুতি", "ভূমিকম্প", "ঢাকা"]},
            {"id": "dis_bhola70", "titleBn": "১৯৭০ ভোলা ঘূর্ণিঝড় (১২ নভেম্বর)", "subtitleBn": "ইতিহাসের ভয়াবহতম ক্রান্তীয় ঘূর্ণিঝড়", "categoryBn": "ঘূর্ণিঝড়", "lon": 90.75, "lat": 22.25, "districtId": "bhola", "color": "#0284C7", "icon": "disaster", "examNoteBn": "১২ নভেম্বর ১৯৭০ ভোলা ও উপকূলে আঘাত হানে; প্রায় ৩–৫ লাখ মানুষের প্রাণহানি ঘটে।", "keywords": ["১৯৭০", "ভোলা ঘূর্ণিঝড়", "ঘূর্ণিঝড়"]},
            {"id": "dis_sidr", "titleBn": "সিডর (২০০৭) ও আইলা (২০০৯)", "subtitleBn": "সুন্দরবন–বাগেরহাট–সাতক্ষীরা উপকূল", "categoryBn": "ঘূর্ণিঝড়", "lon": 89.70, "lat": 21.95, "districtId": "bagerhat", "color": "#0369A1", "icon": "disaster", "examNoteBn": "সিডর (১৫ Nov ২০০৭, নাম শ্রীলঙ্কার = চোখ), আইলা (২৫ May ২০০৯, নাম মালদ্বীপের = ডলফিন), রেমাল (মে ২০২৪, ওমান)।", "keywords": ["সিডর", "আইলা", "রেমাল", "ঘূর্ণিঝড়"]},
            {"id": "dis_sparrso", "titleBn": "SPARRSO ও আবহাওয়া অধিদপ্তর", "subtitleBn": "আগারগাঁও, ঢাকা · দুর্যোগ পূর্বাভাস", "categoryBn": "দুর্যোগ সংস্থা", "lon": 90.38, "lat": 23.78, "districtId": "dhaka", "color": "#2563EB", "icon": "city", "examNoteBn": "SPARRSO (১৯৮০) প্রতিরক্ষা মন্ত্রণালয়ের অধীন; দুর্যোগ ব্যবস্থাপনা আইন ২০১২ ও জাতীয় দুর্যোগ প্রস্তুতি দিবস ১০ মার্চ।", "keywords": ["স্পারসো", "দুর্যোগ ব্যবস্থাপনা", "১০ মার্চ"]},
        ],
        "examBrief": {
            "highYieldFacts": [
                "বাংলাদেশের ভূমিকম্প ঝুঁকি বলয় (পুরোনো ৩ জোন / BNBC-2020 ৪ জোন): সর্বোচ্চ ঝুঁকি সিলেট-ময়মনসিংহ-কুড়িগ্রাম; সর্বনিম্ন ঝুঁকি খুলনা-বরিশাল-যশোর।",
                "বিখ্যাত ঘূর্ণিঝড়ের নামকরণ: সিডর (শ্রীলঙ্কা), আইলা (মালদ্বীপ), নার্গিস (পাকিস্তান), আম্ফান (থাইল্যান্ড), মোখা (ইয়েমেন), রেমাল (ওমান, মে ২০২৪)।",
                "জাতীয় দুর্যোগ প্রস্তুতি দিবস: ১০ মার্চ; আন্তর্জাতিক দুর্যোগ প্রশমন দিবস: ১৩ অক্টোবর।",
                "বাংলাদেশে ভূমিকম্প পরিমাপক যন্ত্র 'সিসমোগ্রাফ' প্রথম স্থাপিত হয় চট্টগ্রামে (১৯৫৪)।",
            ],
            "mnemonics": [
                "ভূমিকম্প ঝুঁকি — 'উত্তর-পূর্ব (সিলেট) সবচেয়ে বেশি, দক্ষিণ-পশ্চিম (খুলনা-যশোর) সবচেয়ে কম'।",
            ],
            "commonTraps": [
                "বজ্রপাতকে বাংলাদেশ সরকার 'জাতীয় দুর্যোগ' ঘোষণা করে ২০১৬ সালে (হাওরাঞ্চল সুনামগঞ্জ-কিশোরগঞ্জ-হবিগঞ্জে সর্বাধিক)।",
                "আর্সেনিক দূষণ প্রথম শনাক্ত হয় ১৯৯৩ সালে চাঁপাইনবাবগঞ্জের বড়ঘরিয়ায়; সর্বাধিক আর্সেনিকপ্রবণ জেলা চাঁদপুর!",
            ],
            "pyqKeywords": ["দুর্যোগ", "ভূমিকম্প", "সিডর", "আইলা", "ডাউকি", "আর্সেনিক", "স্পারসো", "বজ্রপাত"],
        },
    })

    # =========================================================================
    # CATEGORY 4: ECONOMY & CONNECTIVITY (3 layers)
    # =========================================================================

    # 14. borders
    bor_groups = {
        "both": ("ভারত ও মিয়ানমার উভয় সীমান্ত (একমাত্র রাঙামাটি!)", "#DC2626", "#EF4444", "বাংলাদেশের একমাত্র জেলা যার সাথে ভারত ও মিয়ানমার উভয় দেশের স্থলসীমান্ত রয়েছে!"),
        "india_only": ("ভারত সীমান্তবর্তী জেলা (মোট ৩০টি)", "#10B981", "#059669", "বাংলাদেশ-ভারত ৪,১৫৬ কিমি স্থলসীমান্ত সংলগ্ন জেলা।"),
        "myanmar_only": ("মিয়ানমার সীমান্তবর্তী জেলা (মোট ৩টি)", "#F97316", "#EA580C", "বাংলাদেশ-মিয়ানমার ২৭১ কিমি সীমান্ত সংলগ্ন (বান্দরবান ও কক্সবাজার; রাঙামাটিসহ ৩টি)।"),
        "coastal_only": ("বঙ্গোপসাগর উপকূলীয় (স্থলসীমান্তবিহীন)", "#0284C7", "#0369A1", "আন্তর্জাতিক স্থলসীমান্ত নেই তবে সরাসরি বঙ্গোপসাগর উপকূলবর্তী জেলা।"),
        "inland": ("অভ্যন্তরীণ (সীমান্তবিহীন) জেলা", "#CBD5E1", "#334155", "কোনো আন্তর্জাতিক স্থলসীমান্ত বা সরাসরি সমুদ্রসীমা নেই।"),
    }
    bor_vals = {}
    india_set = set(INDIA_BORDER_DISTRICTS)
    myanmar_set = set(MYANMAR_BORDER_DISTRICTS)
    coast_set = set(COASTAL_DIRECT_DISTRICTS)
    for did in all_ids:
        dist = districts[did]
        in_in = did in india_set
        in_mm = did in myanmar_set
        in_co = did in coast_set
        if in_in and in_mm:
            gid = "both"
            note = "রাঙামাটি বাংলাদেশের একমাত্র জেলা যা ভারত (মিজোরাম-ত্রিপুরা) ও মিয়ানমার উভয় দেশের সাথে সীমান্তবর্তী!"
        elif in_mm:
            gid = "myanmar_only"
            note = f"{dist['nameBn']} মিয়ানমারের সাথে সীমান্তবর্তী (মোট ৩ জেলার একটি)।{' সরাসরি বঙ্গোপসাগর উপকূলও রয়েছে।' if in_co else ''}"
        elif in_in:
            gid = "india_only"
            enclave_extra = " ২০১৫ সালে ছিটমহল বিনিময়কৃত ৪ জেলার একটি!" if did in ("lalmonirhat", "kurigram", "panchagarh", "nilphamari") else ""
            note = f"{dist['nameBn']} ভারতের সাথে সীমান্তবর্তী (মোট ৩০ জেলার একটি)।{enclave_extra}"
        elif in_co:
            gid = "coastal_only"
            note = f"{dist['nameBn']} স্থলসীমান্তবিহীন কিন্তু সরাসরি বঙ্গোপসাগর উপকূলীয় জেলা।"
        else:
            gid = "inland"
            note = f"{dist['nameBn']} একটি অভ্যন্তরীণ জেলা (কোনো আন্তর্জাতিক স্থলসীমান্ত নেই)।"
        lbl, c, dc, _ = bor_groups[gid]
        bor_vals[did] = make_datum(lbl, gid, c, dc, note)

    layers.append({
        "id": "borders",
        "categoryId": "economy",
        "titleBn": "আন্তর্জাতিক সীমান্ত, ছিটমহল ও সমুদ্রসীমা",
        "shortTitleBn": "সীমান্ত ও ছিটমহল",
        "titleEn": "International Borders & Enclaves",
        "summaryBn": "মোট সীমানা ৫,১৩৮ কিমি: ভারত ৪,১৫৬ কিমি (৩০ জেলা), মিয়ানমার ২৭১ কিমি (৩ জেলা), উপকূল ৭১১ কিমি ও ২০১৫ ছিটমহল।",
        "visualType": "categorical",
        "legend": [{"id": k, "labelBn": v[0], "color": v[1], "darkColor": v[2]} for k, v in bor_groups.items()],
        "districtValues": bor_vals,
        "markers": [
            {"id": "bor_rangamati", "titleBn": "রাঙামাটি: একমাত্র দ্বি-সীমান্ত জেলা", "subtitleBn": "ভারত + মিয়ানমার উভয়ের সাথে সংযুক্ত", "categoryBn": "বিসিএস হটস্পট", "lon": 92.30, "lat": 22.72, "districtId": "rangamati", "color": "#DC2626", "icon": "border", "examNoteBn": "ভারত (৩০) + মিয়ানমার (৩) − উভয় (রাঙামাটি ১) = মোট ৩২টি আন্তর্জাতিক স্থলসীমান্ত জেলা।", "keywords": ["রাঙামাটি", "সীমান্তবর্তী জেলা", "৩২টি"]},
            {"id": "bor_dahagram", "titleBn": "দহগ্রাম–আঙ্গরপোতা ও তিন বিঘা করিডোর", "subtitleBn": "পাটগ্রাম, লালমনিরহাট · তিস্তা তীর", "categoryBn": "ছিটমহল ইতিহাস", "lon": 89.03, "lat": 26.32, "districtId": "lalmonirhat", "color": "#10B981", "icon": "border", "examNoteBn": "১ আগস্ট ২০১৫ ছিটমহল বিনিময়ে ১১১টি ভারতীয় ছিটমহল বাংলাদেশে ও ৫১টি বাংলাদেশী ছিটমহল ভারতে যুক্ত হয়; দহগ্রাম-আঙ্গরপোতা বাংলাদেশেরই থাকে।", "keywords": ["দহগ্রাম", "আঙ্গরপোতা", "তিন বিঘা", "ছিটমহল", "১১১"]},
            {"id": "bor_dasiar", "titleBn": "দাসিয়ারছড়া (বৃহত্তম সাবেক ছিটমহল)", "subtitleBn": "ফুলবাড়ী, কুড়িগ্রাম · ১,৬৪৩ একর", "categoryBn": "ছিটমহল ২০১৫", "lon": 89.57, "lat": 25.95, "districtId": "kurigram", "color": "#059669", "icon": "border", "examNoteBn": "২০১৫ সালে বাংলাদেশে যুক্ত ১১১টি ছিটমহলের মধ্যে আয়তনে বৃহত্তম দাসিয়ারছড়া (কুড়িগ্রাম)।", "keywords": ["দাসিয়ারছড়া", "ছিটমহল", "কুড়িগ্রাম"]},
            {"id": "bor_muhuri", "titleBn": "মুহুরীর চর ও বিলোনিয়া সীমান্ত", "subtitleBn": "পরশুরাম, ফেনী · ত্রিপুরা সীমান্ত", "categoryBn": "সীমান্ত পয়েন্ট", "lon": 91.45, "lat": 23.22, "districtId": "feni", "color": "#10B981", "icon": "border", "examNoteBn": "ফেনী-ত্রিপুরা সীমান্তের মুহুরীর চর দীর্ঘদিনের অমীমাংসিত সীমান্ত ইস্যু ছিল।", "keywords": ["মুহুরীর চর", "বিলোনিয়া", "ফেনী"]},
            {"id": "bor_sea", "titleBn": "সমুদ্রসীমা বিজয় (১,১৮,৮১৩ বর্গকিমি)", "subtitleBn": "ITLOS ২০১২ (মিয়ানমার) · PCA ২০১৪ (ভারত)", "categoryBn": "সমুদ্রসীমা", "lon": 90.45, "lat": 21.15, "districtId": "coxs_bazar", "color": "#0284C7", "icon": "port", "examNoteBn": "১৪ মার্চ ২০১২ মিয়ানমার ও ৭ জুলাই ২০১৪ ভারতের সাথে সমুদ্রসীমা রায়ে বাংলাদেশ ১,১৮,৮১৩ বর্গকিমি সমুদ্র এলাকা অর্জন করে।", "keywords": ["সমুদ্রসীমা", "ITLOS", "১১৮৮১৩", "দক্ষিণ তালপট্টি"]},
        ],
        "defaultOverlays": ["borders"],
        "examBrief": {
            "highYieldFacts": [
                "মোট সীমারেখা ৫,১৩৮ কিমি: ভারত ৪,১৫৬ কিমি, মিয়ানমার ২৭১ কিমি, বঙ্গোপসাগর উপকূল ৭১১ কিমি।",
                "মোট সীমান্তবর্তী জেলা ৩২টি: ভারতের সাথে ৩০টি, মিয়ানমারের সাথে ৩টি, উভয়ের সাথে ১টি (রাঙামাটি)।",
                "ঢাকা ও বরিশাল বিভাগের কোনো জেলার সাথেই ভারত বা মিয়ানমারের স্থলসীমান্ত নেই।",
                "১ আগস্ট ২০১৫ মধ্যরাতে ছিটমহল বিনিময় কার্যকর হয়: বাংলাদেশ পায় ১১১টি (১৭,১৬০ একর), ভারত পায় ৫১টি (৭,১১০ একর)।",
            ],
            "mnemonics": [
                "ভারতের ৫ সীমান্ত রাজ্য — 'প আ মে ত্রি মি' (পশ্চিমবঙ্গ, আসাম, মেঘালয়, ত্রিপুরা, মিজোরাম)।",
                "ছিটমহল বিনিময়ের ৪ জেলা — 'লা কু প নী' (লালমনিরহাট ৫৯, পঞ্চগড় ৩৬, কুড়িগ্রাম ১২, নীলফামারী ৪ = ১১১টি)।",
            ],
            "commonTraps": [
                "সীমান্তবর্তী জেলা ৩০+৩ = ৩৩ নয়! রাঙামাটি দুইবার গণনা হয় বলে সঠিক উত্তর ৩২টি।",
                "১৯৭৪ সালের মুজিব-ইন্দিরা স্থলসীমান্ত চুক্তির প্রোটোকল ২০১১ সালে স্বাক্ষরিত ও ২০১৫ সালের ১ আগস্ট কার্যকর হয়।",
            ],
            "pyqKeywords": ["সীমান্ত", "৪১৫৬", "৩২টি", "রাঙামাটি", "ছিটমহল", "দহগ্রাম", "তিন বিঘা", "সমুদ্রসীমা", "পশ্চিমবঙ্গ"],
        },
    })

    # 15. ports_trade
    pt_groups = {
        "seaport": ("সমুদ্রবন্দর / গভীর সমুদ্রবন্দর জেলা", "#0369A1", "#0284C7", "আন্তর্জাতিক সমুদ্রবন্দর অবস্থিত — দেশের আমদানি-রপ্তানির প্রাণকেন্দ্র।"),
        "landport": ("প্রধান স্থলবন্দর জেলা", "#0D9488", "#14B8A6", "আন্তর্জাতিক স্থলবন্দর ও আন্তঃদেশীয় বাণিজ্য রুট অবস্থিত।"),
        "megaproject": ("মেগা অবকাঠামো ও ইপিজেড / ট্রানজিট হাব", "#7C3AED", "#8B5CF6", "সেতু, মেট্রোরেল, পারমাণবিক বিদ্যুৎকেন্দ্র বা বড় ইপিজেড অবস্থিত।"),
        "corridor": ("অভ্যন্তরীণ বাণিজ্য ও নদীবন্দর নেটওয়ার্ক", "#E2E8F0", "#334155", "আঞ্চলিক সড়ক-রেল-নৌ যোগাযোগ নেটওয়ার্কভুক্ত।"),
    }
    pt_map = {
        "seaport": ["chattogram", "bagerhat", "patuakhali", "coxs_bazar"],
        "landport": ["jashore", "panchagarh", "lalmonirhat", "dinajpur", "chapainawabganj", "satkhira", "chuadanga", "brahmanbaria", "sylhet", "feni", "khagrachhari", "sherpur", "mymensingh", "cumilla", "kurigram", "habiganj"],
        "megaproject": ["dhaka", "gazipur", "narayanganj", "munshiganj", "shariatpur", "pabna", "sirajganj", "tangail", "nilphamari", "khulna", "barishal", "rajshahi"],
    }
    pt_notes = {
        "chattogram": "চট্টগ্রাম সমুদ্রবন্দর, কর্ণফুলী টানেল, CEPZ, KEPZ ও মীরসরাই জাতীয় বিশেষ অর্থনৈতিক অঞ্চল।",
        "coxs_bazar": "মাতারবাড়ী গভীর সমুদ্রবন্দর (দেশের ১ম) ও টেকনাফ স্থলবন্দর (মিয়ানমার সংলগ্ন একমাত্র)।",
        "jashore": "বেনাপোল দেশের বৃহত্তম ও সর্বাধিক রাজস্ব আদায়কারী স্থলবন্দর।",
        "panchagarh": "বাংলাবান্ধা একমাত্র চতুর্রাষ্ট্রীয় স্থলবন্দর (বাংলাদেশ-ভারত-নেপাল-ভুটান)।",
        "dhaka": "হযরত শাহজালাল আন্তর্জাতিক বিমানবন্দর (৩য় টার্মিনাল), মেট্রোরেল (MRT-6), এলিভেটেড এক্সপ্রেসওয়ে ও DEPZ।",
    }
    layers.append({
        "id": "ports_trade",
        "categoryId": "economy",
        "titleBn": "বন্দর, বাণিজ্য ও মেগা প্রকল্প",
        "shortTitleBn": "বন্দর ও মেগা প্রকল্প",
        "titleEn": "Ports, Trade & Megaprojects",
        "summaryBn": "৩টি সমুদ্রবন্দর + মাতারবাড়ী গভীর সমুদ্রবন্দর, প্রধান স্থলবন্দর (২৪টি ঘোষিত), ইপিজেড ও বড় মেগা প্রকল্প।",
        "visualType": "categorical",
        "legend": [{"id": k, "labelBn": v[0], "color": v[1], "darkColor": v[2]} for k, v in pt_groups.items()],
        "districtValues": assign_groups(all_ids, pt_groups, pt_map, "corridor", pt_notes),
        "markers": PORT_MARKERS,
        "defaultOverlays": ["ports"],
        "examBrief": {
            "highYieldFacts": [
                "সমুদ্রবন্দর ৩টি: চট্টগ্রাম (১ম), মোংলা (২য়, বাগেরহাট, পশুর নদী), পায়রা (৩য়, পটুয়াখালী, রাবনাবাদ); গভীর সমুদ্রবন্দর: মাতারবাড়ী (কক্সবাজার)।",
                "বৃহত্তম স্থলবন্দর: বেনাপোল (যশোর); চতুর্রাষ্ট্রীয় স্থলবন্দর: বাংলাবান্ধা (পঞ্চগড়); মিয়ানমার সীমান্তের একমাত্র: টেকনাফ।",
                "সরকারি ইপিজেড ৮টি (প্রথম চট্টগ্রাম ইপিজেড ১৯৮৩, সর্বশেষ কর্ণফুলী ২০০৬; এছাড়া ঢাকা, মোংলা, ঈশ্বরদী, কুমিল্লা, উত্তরা, আদমজী)।",
                "পদ্মা সেতু (৬.১৫ কিমি, ২৫ জুন ২০২২), মেট্রোরেল (২৮ ডিসেম্বর ২০২২), কর্ণফুলী টানেল (৩.৩২ কিমি, ২৮ অক্টোবর ২০২৩)।",
            ],
            "mnemonics": [
                "৮ সরকারি ইপিজেড — 'চ ঢা ম ঈ উ কু আ ক' (চট্টগ্রাম, ঢাকা, মোংলা, ঈশ্বরদী, উত্তরা, কুমিল্লা, আদমজী, কর্ণফুলী)।",
            ],
            "commonTraps": [
                "মোংলা বন্দর খুলনায় নয় — বাগেরহাট জেলায় (পশুর নদীর তীরে)!",
                "বাংলাদেশের প্রথম সাবমেরিন কেবল (SEA-ME-WE-4) কক্সবাজারে, আর ২য়টি (SEA-ME-WE-5) পটুয়াখালীর কুয়াকাটায় (কলাপাড়া)।",
            ],
            "pyqKeywords": ["সমুদ্রবন্দর", "স্থলবন্দর", "বেনাপোল", "মোংলা", "পায়রা", "মাতারবাড়ী", "পদ্মা সেতু", "ইপিজেড", "মেট্রোরেল"],
        },
    })

    # 16. economics (gas, coal, agriculture, RMG, shrimp, tea)
    eco_groups = {
        "rmg_industry": ("তৈরি পোশাক (RMG) ও ভারী শিল্প করিডোর", "#2563EB", "#3B82F6", "দেশের রপ্তানি আয়ের ৮০%+ (তৈরি পোশাক), ওষুধ ও প্রধান শিল্পাঞ্চল।"),
        "gas_energy": ("প্রাকৃতিক গ্যাস ও খনিজ সম্পদ বলয়", "#DC2626", "#EF4444", "তিতাস, বিবিয়ানা, হরিপুর, শাহবাজপুর গ্যাসক্ষেত্র এবং বড়পুকুরিয়া কয়লা-কঠিন শিলা ও বিজয়পুর চিনামাটি।"),
        "tea_agri": ("চা, রাবার ও পাহাড়ি অর্থনীতি", "#15803D", "#16A34A", "সিলেট-মৌলভীবাজার-পঞ্চগড়ের চা বাগান ও পাহাড়ি ফল-বনজ সম্পদ।"),
        "shrimp_fish": ("চিংড়ি ('সাদা সোনা') ও ইলিশ-মৎস্য অঞ্চল", "#0891B2", "#0EA5E9", "রপ্তানিযোগ্য বাগদা-গলদা চিংড়ি, জাতীয় মাছ ইলিশ ও সামুদ্রিক মৎস্য অর্থনীতি।"),
        "food_basket": ("শস্যভাণ্ডার (ধান, পাট, আম, আলু, গম)", "#D97706", "#F59E0B", "বাংলাদেশের প্রধান খাদ্যশস্য (ধান, গম, ভুট্টা, আলু), সোনালি আঁশ পাট ও উদ্যান ফসল।"),
    }
    eco_map = {
        "rmg_industry": ["dhaka", "gazipur", "narayanganj", "narsingdi", "chattogram", "tangail", "sirajganj", "manikganj"],
        "gas_energy": ["brahmanbaria", "habiganj", "sylhet", "cumilla", "sunamganj", "bhola", "dinajpur", "joypurhat", "netrakona", "pabna"],
        "tea_agri": ["moulvibazar", "panchagarh", "rangamati", "bandarban", "khagrachhari"],
        "shrimp_fish": ["khulna", "bagerhat", "satkhira", "chandpur", "patuakhali", "barguna", "coxs_bazar", "barishal", "pirojpur", "noakhali"],
    }
    eco_notes = {
        "brahmanbaria": "তিতাস (বৃহত্তম গ্যাসক্ষেত্র, ১৯৬২), সালদানদী ও আশুগঞ্জ বিদ্যুৎ-সার কেন্দ্র।",
        "habiganj": "বিবিয়ানা (সর্বাধিক গ্যাস উৎপাদনকারী), রশিদপুর ও হবিগঞ্জ গ্যাসক্ষেত্র।",
        "sylhet": "হরিপুর — দেশের ১ম গ্যাসক্ষেত্র (১৯৫৫) ও ১ম তেলখনি (১৯৮৬) এবং মালনীছড়া ১ম চা বাগান (১৮৫৪)।",
        "dinajpur": "বড়পুকুরিয়া (একমাত্র সক্রিয় কয়লাখনি) ও মধ্যপাড়া কঠিন শিলা (গ্রানাইট) খনি।",
        "faridpur": "বাংলাদেশে পাট ('সোনালি আঁশ') উৎপাদনে শীর্ষ জেলা।",
        "munshiganj": "বাংলাদেশে আলু উৎপাদনে শীর্ষ জেলা।",
        "rangpur": "বাংলাদেশে তামাক উৎপাদনে শীর্ষ জেলা; পাশাপাশি হাঁড়িভাঙ্গা আম ও শতরঞ্জি।",
        "moulvibazar": "দেশের ১৬৭+ চা বাগানের অর্ধেকের বেশি (৯০+) মৌলভীবাজারে অবস্থিত।",
        "bhola": "শাহবাজপুর ও ভোলা নর্থ গ্যাসক্ষেত্র (দক্ষিণাঞ্চলের প্রধান জ্বালানি উৎস)।",
    }
    layers.append({
        "id": "economics",
        "categoryId": "economy",
        "titleBn": "অর্থনীতি, কৃষি ও খনিজ সম্পদ",
        "shortTitleBn": "অর্থনীতি ও খনিজ",
        "titleEn": "Economy, Agriculture & Minerals",
        "summaryBn": "২৯টি গ্যাসক্ষেত্র (হরিপুর, তিতাস, বিবিয়ানা, ইলিশা), বড়পুকুরিয়া কয়লা, বিজয়পুর চিনামাটি, RMG, চা, পাট ও চিংড়ি।",
        "visualType": "categorical",
        "legend": [{"id": k, "labelBn": v[0], "color": v[1], "darkColor": v[2]} for k, v in eco_groups.items()],
        "districtValues": assign_groups(all_ids, eco_groups, eco_map, "food_basket", eco_notes),
        "markers": [
            {"id": "eco_haripur", "titleBn": "হরিপুর গ্যাস ও তেলখনি (১ম)", "subtitleBn": "সিলেট · ১৯৫৫ (গ্যাস) ও ১৯৮৬ (তেল)", "categoryBn": "খনিজ সম্পদ", "lon": 92.04, "lat": 24.97, "districtId": "sylhet", "color": "#DC2626", "icon": "energy", "examNoteBn": "১৯৫৫ সালে বাংলাদেশের প্রথম গ্যাসক্ষেত্র ও ১৯৮৬ সালে প্রথম তেলখনি হরিপুরে আবিষ্কৃত হয়।", "keywords": ["হরিপুর", "প্রথম গ্যাসক্ষেত্র", "তেলখনি"]},
            {"id": "eco_titas", "titleBn": "তিতাস গ্যাসক্ষেত্র (বৃহত্তম)", "subtitleBn": "ব্রাহ্মণবাড়িয়া · আবিষ্কার ১৯৬২", "categoryBn": "গ্যাসক্ষেত্র", "lon": 91.11, "lat": 23.97, "districtId": "brahmanbaria", "color": "#DC2626", "icon": "energy", "examNoteBn": "মজুদ বিবেচনায় বাংলাদেশের বৃহত্তম গ্যাসক্ষেত্র তিতাস (ব্রাহ্মণবাড়িয়া)।", "keywords": ["তিতাস", "বৃহত্তম গ্যাসক্ষেত্র", "ব্রাহ্মণবাড়িয়া"]},
            {"id": "eco_bibiyana", "titleBn": "বিবিয়ানা গ্যাসক্ষেত্র (সর্বাধিক উৎপাদন)", "subtitleBn": "নবীগঞ্জ, হবিগঞ্জ · Chevron পরিচালিত", "categoryBn": "গ্যাসক্ষেত্র", "lon": 91.68, "lat": 24.64, "districtId": "habiganj", "color": "#EF4444", "icon": "energy", "examNoteBn": "বর্তমানে বাংলাদেশের মোট উৎপাদিত গ্যাসের ৪০%+ এককভাবে বিবিয়ানা থেকে আসে।", "keywords": ["বিবিয়ানা", "হবিগঞ্জ", "গ্যাস"]},
            {"id": "eco_barapukuria", "titleBn": "বড়পুকুরিয়া কয়লা ও মধ্যপাড়া কঠিন শিলা", "subtitleBn": "পার্বতীপুর, দিনাজপুর", "categoryBn": "খনিজ সম্পদ", "lon": 88.96, "lat": 25.55, "districtId": "dinajpur", "color": "#B91C1C", "icon": "energy", "examNoteBn": "বড়পুকুরিয়া দেশের একমাত্র উৎপাদনশীল কয়লাখনি ও মধ্যপাড়া একমাত্র কঠিন শিলা (গ্রানাইট) খনি।", "keywords": ["বড়পুকুরিয়া", "কয়লা", "মধ্যপাড়া", "কঠিন শিলা", "দিনাজপুর"]},
            {"id": "eco_bijoypur", "titleBn": "বিজয়পুর চিনামাটি (সাদা মাটি) খনি", "subtitleBn": "দুর্গাপুর, নেত্রকোণা · ১৯৫৭", "categoryBn": "খনিজ সম্পদ", "lon": 90.66, "lat": 25.15, "districtId": "netrakona", "color": "#0284C7", "icon": "energy", "examNoteBn": "নেত্রকোণার দুর্গাপুরের বিজয়পুরে বাংলাদেশের বিখ্যাত চিনামাটি (Kaolin) পাওয়া যায়।", "keywords": ["বিজয়পুর", "চিনামাটি", "নেত্রকোণা"]},
            {"id": "eco_shahbazpur", "titleBn": "শাহবাজপুর ও ইলিশা গ্যাসক্ষেত্র (২৯তম)", "subtitleBn": "ভোলা · দ্বীপ জেলার জ্বালানি ভাণ্ডার", "categoryBn": "গ্যাসক্ষেত্র", "lon": 90.71, "lat": 22.63, "districtId": "bhola", "color": "#DC2626", "icon": "energy", "examNoteBn": "ভোলার ইলিশা-১ বাংলাদেশের ২৯তম গ্যাসক্ষেত্র (মে ২০২৩ ঘোষিত)।", "keywords": ["ইলিশা", "শাহবাজপুর", "২৯তম গ্যাসক্ষেত্র", "ভোলা"]},
            {"id": "eco_srimangal_tea", "titleBn": "শ্রীমঙ্গল চা গবেষণা (BTRI)", "subtitleBn": "মৌলভীবাজার · চায়ের রাজধানী", "categoryBn": "কৃষি-অর্থনীতি", "lon": 91.74, "lat": 24.30, "districtId": "moulvibazar", "color": "#15803D", "icon": "forest", "examNoteBn": "দেশে প্রথম চা বাগান সিলেটের মালনীছড়া (১৮৫৪); সর্বাধিক চা বাগান মৌলভীবাজারে; সমতলের চা পঞ্চগড়ে।", "keywords": ["চা বাগান", "মালনীছড়া", "শ্রীমঙ্গল", "পঞ্চগড়"]},
            {"id": "eco_coxs_zircon", "titleBn": "কক্সবাজারের তেজস্ক্রিয় বালু (জিরকন-মোনাজাইট)", "subtitleBn": "সমুদ্রসৈকতের ভারী খনিজ বালু", "categoryBn": "খনিজ সম্পদ", "lon": 92.00, "lat": 21.42, "districtId": "coxs_bazar", "color": "#D97706", "icon": "energy", "examNoteBn": "কক্সবাজারের সমুদ্রসৈকতে জিরকন, ইলমেনাইট, রুটাইল ও মোনাজাইট (তেজস্ক্রিয় খনিজ) পাওয়া যায়।", "keywords": ["জিরকন", "মোনাজাইট", "কক্সবাজার", "খনিজ বালু"]},
        ],
        "examBrief": {
            "highYieldFacts": [
                "বাংলাদেশে মোট আবিষ্কৃত গ্যাসক্ষেত্র ২৯টি (২৯তম ভোলার ইলিশা-১, ২০২৩); ১ম হরিপুর (১৯৫৫), বৃহত্তম তিতাস, সর্বাধিক উৎপাদন বিবিয়ানা।",
                "খনিজ: কয়লা — বড়পুকুরিয়া (দিনাজপুর) ও জামালগঞ্জ (জয়পুরহাট); কঠিন শিলা — মধ্যপাড়া; চিনামাটি — বিজয়পুর (নেত্রকোণা); চুনাপাথর — টেকেরঘাট (সুনামগঞ্জ) ও জয়পুরহাট।",
                "বাংলাদেশের প্রধান রপ্তানি খাত তৈরি পোশাক (RMG — ৮০%+), ২য় চামড়া/পাট/কৃষি/চিংড়ি; চিংড়িকে বলা হয় 'হোয়াইট গোল্ড' ও পাটকে 'সোনালি আঁশ'।",
                "ধান উৎপাদনে শীর্ষ জেলা ময়মনসিংহ/নওগাঁ/বগুড়া; পাট ফরিদপুর; আলু মুন্সীগঞ্জ; তামাক রংপুর; আম রাজশাহী-চাঁপাইনবাবগঞ্জ।",
            ],
            "mnemonics": [
                "খনিজের জেলা — 'বড়-মধ্য দিনাজপুর, বিজয়পুর নেত্রকোণা, টেকেরঘাট সুনামগঞ্জ, তিতাস ব্রাহ্মণবাড়িয়া'।",
            ],
            "commonTraps": [
                "মজুদে বৃহত্তম গ্যাসক্ষেত্র 'তিতাস', কিন্তু দৈনিক উৎপাদনে শীর্ষ 'বিবিয়ানা' — দুটি আলাদা প্রশ্ন!",
                "বাংলাদেশের একমাত্র সামুদ্রিক গ্যাসক্ষেত্র ছিল 'সাঙ্গু' (বর্তমানে পরিত্যক্ত)।",
            ],
            "pyqKeywords": ["গ্যাসক্ষেত্র", "হরিপুর", "তিতাস", "বিবিয়ানা", "বড়পুকুরিয়া", "বিজয়পুর", "হোয়াইট গোল্ড", "সোনালি আঁশ", "ইলিশা"],
        },
    })

    # =========================================================================
    # CATEGORY 5: SOCIETY & PEOPLE (4 layers)
    # =========================================================================

    # 17. old_population (indigenous / ethnic communities — 50 official groups)
    eth_groups = {
        "cht_tribes": ("চাকমা, মারমা, ত্রিপুরা, মুরং, বম, তঞ্চঙ্গ্যা (পার্বত্য)", "#7C3AED", "#8B5CF6", "দেশের বৃহত্তম ক্ষুদ্র নৃ-গোষ্ঠী চাকমা (রাঙামাটি-খাগড়াছড়ি), ২য় মারমা (বান্দরবান) ও ত্রিপুরা।"),
        "garo_hajong": ("গারো (মান্দি), হাজং ও কোচ (ময়মনসিংহ–টাঙ্গাইল)", "#0D9488", "#14B8A6", "মাতৃতান্ত্রিক গারো (মান্দি), হাজং ও কোচ নৃ-গোষ্ঠী — ময়মনসিংহ, নেত্রকোণা, শেরপুর ও টাঙ্গাইলের মধুপুরে।"),
        "manipuri_khasi": ("মণিপুরি, খাসিয়া, পাত্র ও ত্রিপুরা (সিলেট)", "#EC4899", "#F472B6", "মৌলভীবাজার-সিলেটে মাতৃতান্ত্রিক খাসিয়া (পানপুঞ্জি) ও মণিপুরি (রাস উৎসব ও তাঁত) সম্প্রদায়।"),
        "santal_oraon": ("সাঁওতাল, ওঁরাও, মুণ্ডা ও মাহালী (উত্তরবঙ্গ)", "#D97706", "#F59E0B", "বরেন্দ্র ও উত্তরবঙ্গে (রাজশাহী, নওগাঁ, দিনাজপুর, রংপুর) সাঁওতাল ও ওঁরাও জনগোষ্ঠী।"),
        "rakhine": ("রাখাইন (উপকূলীয় পটুয়াখালী–বরগুনা–কক্সবাজার)", "#0284C7", "#38BDF8", "কক্সবাজার, পটুয়াখালীর কুয়াকাটা ও বরগুনার তালতলীতে বৌদ্ধ ধর্মাবলম্বী রাখাইন সম্প্রদায়।"),
        "bengali_main": ("মূলধারার বাঙালি জনবসতি (৯৮.৮%+)", "#E2E8F0", "#334155", "সংখ্যাগরিষ্ঠ বাঙালি জনগোষ্ঠী (শুমারি ২০২২ অনুযায়ী ক্ষুদ্র নৃ-গোষ্ঠী মোট জনসংখ্যার প্রায় ১%)।"),
    }
    eth_map = {
        "cht_tribes": ["rangamati", "bandarban", "khagrachhari", "chattogram"],
        "garo_hajong": ["mymensingh", "netrakona", "sherpur", "tangail", "jamalpur", "gazipur"],
        "manipuri_khasi": ["moulvibazar", "sylhet", "habiganj", "sunamganj"],
        "santal_oraon": ["rajshahi", "naogaon", "chapainawabganj", "dinajpur", "rangpur", "thakurgaon", "joypurhat", "bogura", "gaibandha"],
        "rakhine": ["coxs_bazar", "patuakhali", "barguna"],
    }
    eth_notes = {
        "rangamati": "চাকমা (বৃহত্তম ক্ষুদ্র নৃ-গোষ্ঠী, বিজু উৎসব) ও তঞ্চঙ্গ্যাদের প্রধান আবাস।",
        "bandarban": "মারমা (সাংগ্রাই উৎসব), মুরং/ম্রো, বম, খিয়াং, খুমি, পাংখোয়া, লুসাই ও চাক জনগোষ্ঠীর আবাস।",
        "khagrachhari": "ত্রিপুরা (বৈসু উৎসব), চাকমা ও মারমাদের আবাস; তিন উৎসব মিলে 'বৈসাবি'!",
        "moulvibazar": "মণিপুরি (কমলগঞ্জ — মহারাসলীলা) ও মাতৃতান্ত্রিক খাসিয়া (পান চাষ) সম্প্রদায়ের প্রধান কেন্দ্র।",
        "netrakona": "বিরিশিরি ক্ষুদ্র নৃ-গোষ্ঠী কালচারাল একাডেমি; মাতৃতান্ত্রিক গারো ('ওয়ানগালা' উৎসব) ও হাজং সম্প্রদায়।",
        "dinajpur": "সাঁওতাল ('সোহরাই' ও 'বাহা' উৎসব) ও ওঁরাও জনগোষ্ঠীর অন্যতম প্রধান আবাস।",
        "patuakhali": "কলাপাড়া-কুয়াকাটায় রাখাইন সম্প্রদায়ের বসতি ও ঐতিহ্যবাহী বৌদ্ধ বিহার।",
    }
    layers.append({
        "id": "old_population",
        "categoryId": "society",
        "titleBn": "আদি ও ক্ষুদ্র নৃ-গোষ্ঠী মানচিত্র (৫০টি)",
        "shortTitleBn": "ক্ষুদ্র নৃ-গোষ্ঠী",
        "titleEn": "Indigenous & Ethnic Communities",
        "summaryBn": "সরকারিভাবে স্বীকৃত ৫০টি ক্ষুদ্র নৃ-গোষ্ঠী (চাকমা, মারমা, সাঁওতাল, গারো, খাসিয়া, মণিপুরি, রাখাইন), মাতৃতান্ত্রিক সমাজ ও উৎসব।",
        "visualType": "categorical",
        "legend": [{"id": k, "labelBn": v[0], "color": v[1], "darkColor": v[2]} for k, v in eth_groups.items()],
        "districtValues": assign_groups(all_ids, eth_groups, eth_map, "bengali_main", eth_notes),
        "markers": [
            {"id": "eth_chakma", "titleBn": "চাকমা (বৃহত্তম নৃ-গোষ্ঠী · বিজু)", "subtitleBn": "রাঙামাটি ও খাগড়াছড়ি · বৌদ্ধ ধর্মাবলম্বী", "categoryBn": "ক্ষুদ্র নৃ-গোষ্ঠী", "lon": 92.20, "lat": 22.65, "districtId": "rangamati", "color": "#7C3AED", "icon": "ethnic", "examNoteBn": "জনশুমারি ২০২২ অনুযায়ী সংখ্যায় শীর্ষে চাকমা (~৪.৮৩ লাখ), ২য় মারমা (~২.২৪ লাখ), ৩য় ত্রিপুরা, ৪র্থ সাঁওতাল।", "keywords": ["চাকমা", "বিজু", "বৈসাবি", "রাঙামাটি"]},
            {"id": "eth_marma", "titleBn": "মারমা ও ম্রো (সাংগ্রাই · জলকেলি)", "subtitleBn": "বান্দরবান · ২য় বৃহত্তম নৃ-গোষ্ঠী", "categoryBn": "ক্ষুদ্র নৃ-গোষ্ঠী", "lon": 92.26, "lat": 22.18, "districtId": "bandarban", "color": "#8B5CF6", "icon": "ethnic", "examNoteBn": "মারমাদের প্রধান নববর্ষ উৎসব 'সাংগ্রাই' (জলকেলি); বান্দরবানে ১১টি নৃ-গোষ্ঠীর বসবাস।", "keywords": ["মারমা", "সাংগ্রাই", "জলকেলি", "বান্দরবান"]},
            {"id": "eth_garo", "titleBn": "গারো (মান্দি) ও হাজং · ওয়ানগালা", "subtitleBn": "বিরিশিরি (নেত্রকোণা), ময়মনসিংহ, শেরপুর, মধুপুর", "categoryBn": "মাতৃতান্ত্রিক সমাজ", "lon": 90.66, "lat": 25.12, "districtId": "netrakona", "color": "#0D9488", "icon": "ethnic", "examNoteBn": "গারো ও খাসিয়া — বাংলাদেশের প্রধান ২টি মাতৃতান্ত্রিক নৃ-গোষ্ঠী! গারোদের নবান্ন উৎসব 'ওয়ানগালা'।", "keywords": ["গারো", "মাতৃতান্ত্রিক", "ওয়ানগালা", "বিরিশিরি", "হাজং"]},
            {"id": "eth_khasi", "titleBn": "খাসিয়া ও মণিপুরি (মহারাসলীলা)", "subtitleBn": "মৌলভীবাজার ও সিলেট", "categoryBn": "মাতৃতান্ত্রিক সমাজ", "lon": 91.85, "lat": 24.36, "districtId": "moulvibazar", "color": "#EC4899", "icon": "ethnic", "examNoteBn": "খাসিয়ারা মাতৃতান্ত্রিক (গ্রামকে বলে 'পুঞ্জি'); মণিপুরিদের বিখ্যাত নৃত্য ও উৎসব 'রাসলীলা'।", "keywords": ["খাসিয়া", "মণিপুরি", "পুঞ্জি", "রাসলীলা", "মাতৃতান্ত্রিক"]},
            {"id": "eth_santal", "titleBn": "সাঁওতাল ও ওঁরাও (সোহরাই উৎসব)", "subtitleBn": "রাজশাহী, নওগাঁ ও দিনাজপুর (বরেন্দ্র)", "categoryBn": "অস্ট্রিক জনগোষ্ঠী", "lon": 88.78, "lat": 25.35, "districtId": "dinajpur", "color": "#D97706", "icon": "ethnic", "examNoteBn": "নৃতাত্ত্বিকভাবে বাঙালিদের মতোই অস্ট্রিক গোষ্ঠীর; প্রধান উৎসব 'সোহরাই' ও 'বাহা'।", "keywords": ["সাঁওতাল", "সোহরাই", "ওঁরাও", "দিনাজপুর"]},
            {"id": "eth_rakhine", "titleBn": "রাখাইন (পটুয়াখালী ও কক্সবাজার)", "subtitleBn": "কুয়াকাটা ও কক্সবাজার · সাংগ্রেং", "categoryBn": "উপকূলীয় নৃ-গোষ্ঠী", "lon": 90.13, "lat": 21.82, "districtId": "patuakhali", "color": "#0284C7", "icon": "ethnic", "examNoteBn": "১৮শ শতকের শেষে আরাকান থেকে এসে পটুয়াখালী, বরগুনা ও কক্সবাজারে বসতি গড়ে তোলে।", "keywords": ["রাখাইন", "পটুয়াখালী", "কক্সবাজার"]},
        ],
        "examBrief": {
            "highYieldFacts": [
                "ক্ষুদ্র নৃ-গোষ্ঠী সাংস্কৃতিক প্রতিষ্ঠান আইন (সংশোধিত ২০১৯) অনুযায়ী সরকারি স্বীকৃত ক্ষুদ্র নৃ-গোষ্ঠী ৫০টি; মোট জনসংখ্যা ~১৬.৫০ লাখ (১%, শুমারি ২০২২)।",
                "মাতৃতান্ত্রিক নৃ-গোষ্ঠী ২টি: গারো (ময়মনসিংহ-নেত্রকোণা-টাঙ্গাইল) ও খাসিয়া (সিলেট-মৌলভীবাজার)।",
                "পার্বত্য চট্টগ্রামের নববর্ষ উৎসব 'বৈসাবি': বৈসু (ত্রিপুরা) + সাংগ্রাই (মারমা) + বিজু (চাকমা)।",
                "বাঙালি জাতির প্রধান নৃতাত্ত্বিক উৎস: অস্ট্রিক (আদি-অস্ট্রেলীয়) গোষ্ঠী; আর পার্বত্য নৃ-গোষ্ঠীগুলো মঙ্গোলয়েড।",
            ],
            "mnemonics": [
                "মাতৃতান্ত্রিক ২টি — 'গা খা' (গারো ও খাসিয়া) | বৈসাবি = 'বৈ (ত্রিপুরা) + সা (মারমা) + বি (চাকমা)'।",
            ],
            "commonTraps": [
                "সরকারি গেজেট (২০১৯) অনুযায়ী ক্ষুদ্র নৃ-গোষ্ঠী ৫০টি (আগে ছিল ২৭টি — পুরোনো গাইডের ২৭ উত্তর দেওয়া যাবে না!)।",
                "গারোদের নিজস্ব ভাষার নাম 'আচিক' এবং ধর্মীয়/নবান্ন উৎসব 'ওয়ানগালা'।",
            ],
            "pyqKeywords": ["ক্ষুদ্র নৃ-গোষ্ঠী", "চাকমা", "মারমা", "গারো", "খাসিয়া", "মাতৃতান্ত্রিক", "বৈসাবি", "সাঁওতাল", "ওয়ানগালা", "৫০টি"],
        },
    })

    # 18. population_life (2022 BBS Census density choropleth)
    den_bins = [
        ("d_xl", "অতি ঘনবসতি (> ২,০০০ /বর্গকিমি)", "#881337", "#F43F5E"),
        ("d_lg", "উচ্চ ঘনত্ব (১,৩০০ – ২,০০০)", "#BE123C", "#E11D48"),
        ("d_md", "মাঝারি ঘনত্ব (৯৫০ – ১,৩০০)", "#FB7185", "#9F1239"),
        ("d_sm", "কম ঘনত্ব (৫০০ – ৯৫০)", "#FECDD3", "#881337"),
        ("d_xs", "সর্বনিম্ন ঘনত্ব (< ৫০০ · পার্বত্য)", "#FFF1F2", "#4C0519"),
    ]
    den_vals = {}
    for did in all_ids:
        dist = districts[did]
        den = dist["densityPerSqKm"]
        pop = dist["population2022"]
        if den > 2000:
            gid, lbl, c, dc = den_bins[0]
        elif den >= 1300:
            gid, lbl, c, dc = den_bins[1]
        elif den >= 950:
            gid, lbl, c, dc = den_bins[2]
        elif den >= 500:
            gid, lbl, c, dc = den_bins[3]
        else:
            gid, lbl, c, dc = den_bins[4]
        den_vals[did] = make_datum(
            f"{bn_num(den)} জন/বর্গকিমি",
            gid, c, dc,
            f"জনশুমারি ২০২২ অনুযায়ী {dist['nameBn']} জেলার জনসংখ্যা {bn_num(pop)} জন এবং জনঘনত্ব প্রতি বর্গকিমিতে {bn_num(den)} জন।",
            den,
        )

    layers.append({
        "id": "population_life",
        "categoryId": "society",
        "titleBn": "জনসংখ্যা ও জনঘনত্ব (জনশুমারি ২০২২)",
        "shortTitleBn": "জনসংখ্যা ২০২২",
        "titleEn": "Population & Density (2022 Census)",
        "summaryBn": "৬ষ্ঠ ডিজিটাল জনশুমারি ও গৃহগণনা ২০২২: মোট জনসংখ্যা ১৬ কোটি ৯৮ লাখ (চূড়ান্ত), জনঘনত্ব ও জেলাভিত্তিক ঘনত্ব মানচিত্র।",
        "visualType": "choropleth",
        "legend": [{"id": b[0], "labelBn": b[1], "color": b[2], "darkColor": b[3]} for b in den_bins],
        "districtValues": den_vals,
        "markers": [
            {"id": "pop_dhaka", "titleBn": "সর্বাধিক জনসংখ্যা ও ঘনত্ব: ঢাকা", "subtitleBn": "১.৪৭ কোটি · ~১০,০৬৪ জন/বর্গকিমি", "categoryBn": "শুমারি ২০২২", "lon": 90.41, "lat": 23.77, "districtId": "dhaka", "color": "#881337", "icon": "city", "examNoteBn": "ঢাকা জেলায় জনসংখ্যা ও ঘনত্ব সর্বাধিক; ২য় জনঘনত্ব নারায়ণগঞ্জ (~৫,৭১৫ জন/বর্গকিমি)।", "keywords": ["জনশুমারি ২০২২", "জনসংখ্যা", "জনঘনত্ব", "ঢাকা"]},
            {"id": "pop_narayanganj", "titleBn": "২য় সর্বাধিক ঘনত্ব: নারায়ণগঞ্জ", "subtitleBn": "~৫,৭১৫ জন/বর্গকিমি · শিল্পাঞ্চল", "categoryBn": "শুমারি ২০২২", "lon": 90.52, "lat": 23.64, "districtId": "narayanganj", "color": "#BE123C", "icon": "city", "examNoteBn": "আয়তনে ক্ষুদ্রতম অথচ শিল্পঘন হওয়ায় জনঘনত্বে ২য় শীর্ষ জেলা নারায়ণগঞ্জ।", "keywords": ["নারায়ণগঞ্জ", "জনঘনত্ব"]},
            {"id": "pop_bandarban", "titleBn": "সর্বনিম্ন জনসংখ্যা: বান্দরবান (৪.৮১ লাখ)", "subtitleBn": "~১০৭ জন/বর্গকিমি · পার্বত্য জেলা", "categoryBn": "শুমারি ২০২২", "lon": 92.24, "lat": 22.02, "districtId": "bandarban", "color": "#64748B", "icon": "city", "examNoteBn": "জনসংখ্যায় ক্ষুদ্রতম জেলা বান্দরবান (~৪.৮১ লাখ) এবং জনঘনত্বে সর্বনিম্ন রাঙামাটি (~১০৬) ও বান্দরবান (~১০৭)।", "keywords": ["বান্দরবান", "রাঙামাটি", "সর্বনিম্ন জনসংখ্যা"]},
        ],
        "examBrief": {
            "highYieldFacts": [
                "৬ষ্ঠ জনশুমারি ও গৃহগণনা ২০২২ (প্রথম ডিজিটাল শুমারি, ১৫–২১ জুন ২০২২): চূড়ান্ত মোট জনসংখ্যা ১৬ কোটি ৯৮ লাখ ২৮ হাজার ৯১১ জন।",
                "গড় জনঘনত্ব প্রতি বর্গকিমিতে ১,১১৯ (চূড়ান্ত ~১,১৫০) জন; বার্ষিক জনসংখ্যা বৃদ্ধির হার ১.২২%।",
                "নারী-পুরুষ অনুপাত: ৯৮.০৭ (পুরুষ প্রতি ১০০ নারীতে) — ইতিহাসে প্রথমবার দেশে নারীর সংখ্যা পুরুষের চেয়ে বেশি!",
                "সর্বাধিক জনসংখ্যা ঢাকা বিভাগে (৪.৪২ কোটি), সর্বনিম্ন বরিশাল বিভাগে (৯১ লাখ)।",
            ],
            "mnemonics": [
                "শুমারি ২০২২ — '৬ষ্ঠ শুমারি, ১৬.৯৮ কোটি, বৃদ্ধির হার ১.২২%, সাক্ষরতা ৭৪.৬৬%'।",
            ],
            "commonTraps": [
                "প্রাথমিক রিপোর্টে জনসংখ্যা ছিল ১৬.৫১ কোটি, কিন্তু চূড়ান্ত (সমন্বিত) রিপোর্টে ১৬.৯৮ কোটি — বিসিএসে চূড়ান্ত সংখ্যা জানতে চায়!",
                "বাংলাদেশে প্রথম আদমশুমারি অনুষ্ঠিত হয় ১৯৭৪ সালে।",
            ],
            "pyqKeywords": ["জনশুমারি", "আদমশুমারি", "২০২২", "জনঘনত্ব", "জনসংখ্যা", "বৃদ্ধির হার", "১৯৭৪"],
        },
    })

    # 19. education (2022 literacy choropleth + major public universities)
    edu_bins = [
        ("e_xl", "সর্বোচ্চ সাক্ষরতা (৮০%+)", "#4C1D95", "#8B5CF6"),
        ("e_lg", "উচ্চ সাক্ষরতা (৭৫% – ৭৯.৯%)", "#6D28D9", "#7C3AED"),
        ("e_md", "জাতীয় গড় (৭১% – ৭৪.৯%)", "#A78BFA", "#5B21B6"),
        ("e_sm", "তুলনামূলক কম (৬৬% – ৭০.৯%)", "#DDD6FE", "#4C1D95"),
        ("e_xs", "সর্বনিম্ন সাক্ষরতা (< ৬৬%)", "#F5F3FF", "#2E1065"),
    ]
    edu_vals = {}
    for did in all_ids:
        dist = districts[did]
        lit = dist["literacyRate"]
        if lit >= 80.0:
            gid, lbl, c, dc = edu_bins[0]
        elif lit >= 75.0:
            gid, lbl, c, dc = edu_bins[1]
        elif lit >= 71.0:
            gid, lbl, c, dc = edu_bins[2]
        elif lit >= 66.0:
            gid, lbl, c, dc = edu_bins[3]
        else:
            gid, lbl, c, dc = edu_bins[4]
        extra = " — জনশুমারি ২০২২ অনুযায়ী দেশের শীর্ষ সাক্ষরতার জেলা!" if did == "pirojpur" else ""
        edu_vals[did] = make_datum(
            f"সাক্ষরতা {bn_num(lit)}%",
            gid, c, dc,
            f"জনশুমারি ২০২২ (৭+ বছর) অনুযায়ী {dist['nameBn']} জেলার সাক্ষরতার হার {bn_num(lit)}%{extra}",
            lit,
        )

    layers.append({
        "id": "education",
        "categoryId": "society",
        "titleBn": "শিক্ষা, সাক্ষরতা ও বিশ্ববিদ্যালয় মানচিত্র",
        "shortTitleBn": "শিক্ষা ও বিশ্ববিদ্যালয়",
        "titleEn": "Literacy & Major Universities",
        "summaryBn": "জনশুমারি ২০২২ অনুযায়ী ৭+ বছর সাক্ষরতার হার (জাতীয় ৭৪.৬৬%) ও বাংলাদেশের প্রধান পাবলিক বিশ্ববিদ্যালয়সমূহ।",
        "visualType": "choropleth",
        "legend": [{"id": b[0], "labelBn": b[1], "color": b[2], "darkColor": b[3]} for b in edu_bins],
        "districtValues": edu_vals,
        "markers": [
            {"id": "uni_du", "titleBn": "ঢাকা বিশ্ববিদ্যালয় (১৯২১) ও বুয়েট", "subtitleBn": "দেশের প্রথম বিশ্ববিদ্যালয় · প্রাচ্যের অক্সফোর্ড", "categoryBn": "বিশ্ববিদ্যালয়", "lon": 90.39, "lat": 23.73, "districtId": "dhaka", "color": "#4C1D95", "icon": "university", "examNoteBn": "১ জুলাই ১৯২১ ঢাকা বিশ্ববিদ্যালয় প্রতিষ্ঠিত হয় (১ম উপাচার্য স্যার পি জে হার্টগ); বুয়েট (১৯৬২) ও জাবি (১৯৭০)।", "keywords": ["ঢাকা বিশ্ববিদ্যালয়", "১৯২১", "বুয়েট", "হার্টগ"]},
            {"id": "uni_ru", "titleBn": "রাজশাহী বিশ্ববিদ্যালয় (১৯৫৩) ও রুয়েট", "subtitleBn": "দেশের ২য় বিশ্ববিদ্যালয় · মতিহার, রাজশাহী", "categoryBn": "বিশ্ববিদ্যালয়", "lon": 88.64, "lat": 24.37, "districtId": "rajshahi", "color": "#6D28D9", "icon": "university", "examNoteBn": "৬ জুলাই ১৯৫৩ সালে প্রতিষ্ঠিত দেশের ২য় বিশ্ববিদ্যালয় (১ম উপাচার্য ড. ইতরাত হোসেন জুবেরী)।", "keywords": ["রাজশাহী বিশ্ববিদ্যালয়", "১৯৫৩"]},
            {"id": "uni_bau", "titleBn": "বাংলাদেশ কৃষি বিশ্ববিদ্যালয় (১৯৬১)", "subtitleBn": "ময়মনসিংহ · দক্ষিণ এশিয়ার বৃহৎ কৃষি বিদ্যাপীঠ", "categoryBn": "বিশ্ববিদ্যালয়", "lon": 90.43, "lat": 24.72, "districtId": "mymensingh", "color": "#059669", "icon": "university", "examNoteBn": "১৮ আগস্ট ১৯৬১ প্রতিষ্ঠিত দেশের প্রথম কৃষি বিশ্ববিদ্যালয়।", "keywords": ["বাকৃবি", "কৃষি বিশ্ববিদ্যালয়", "ময়মনসিংহ"]},
            {"id": "uni_cu", "titleBn": "চট্টগ্রাম বিশ্ববিদ্যালয় (১৯৬৬) ও চুয়েট", "subtitleBn": "হাটহাজারী, চট্টগ্রাম · বৃহত্তম ক্যাম্পাস", "categoryBn": "বিশ্ববিদ্যালয়", "lon": 91.79, "lat": 22.47, "districtId": "chattogram", "color": "#6D28D9", "icon": "university", "examNoteBn": "১৮ নভেম্বর ১৯৬৬ প্রতিষ্ঠিত; আয়তনে বাংলাদেশের বৃহত্তম বিশ্ববিদ্যালয় ক্যাম্পাস (২,৩১২ একর)।", "keywords": ["চট্টগ্রাম বিশ্ববিদ্যালয়", "১৯৬৬", "বৃহত্তম ক্যাম্পাস"]},
            {"id": "uni_sust", "titleBn": "শাবিপ্রবি (SUST · ১৯৮৬)", "subtitleBn": "দেশের প্রথম বিজ্ঞান ও প্রযুক্তি বিশ্ববিদ্যালয় · সিলেট", "categoryBn": "বিশ্ববিদ্যালয়", "lon": 91.83, "lat": 24.92, "districtId": "sylhet", "color": "#7C3AED", "icon": "university", "examNoteBn": "শাহজালাল বিজ্ঞান ও প্রযুক্তি বিশ্ববিদ্যালয় (প্রতিষ্ঠা ১৯৮৬, শিক্ষা কার্যক্রম ১৯৯১) দেশের ১ম প্রযুক্তি বিশ্ববিদ্যালয়।", "keywords": ["শাবিপ্রবি", "সিলেট", "বিজ্ঞান ও প্রযুক্তি"]},
            {"id": "uni_iu", "titleBn": "ইসলামী বিশ্ববিদ্যালয় (১৯৭৯)", "subtitleBn": "স্বাধীনোত্তর ১ম পাবলিক বিশ্ববিদ্যালয় · কুষ্টিয়া", "categoryBn": "বিশ্ববিদ্যালয়", "lon": 89.15, "lat": 23.72, "districtId": "kushtia", "color": "#7C3AED", "icon": "university", "examNoteBn": "২২ নভেম্বর ১৯৭৯ প্রতিষ্ঠিত স্বাধীন বাংলাদেশের প্রথম পাবলিক বিশ্ববিদ্যালয়।", "keywords": ["ইসলামী বিশ্ববিদ্যালয়", "কুষ্টিয়া", "১৯৭৯"]},
            {"id": "uni_ku", "titleBn": "খুলনা বিশ্ববিদ্যালয় (১৯৯১) ও কুয়েট", "subtitleBn": "রাজনীতিমুক্ত ক্যাম্পাস · খুলনা", "categoryBn": "বিশ্ববিদ্যালয়", "lon": 89.53, "lat": 22.80, "districtId": "khulna", "color": "#6D28D9", "icon": "university", "examNoteBn": "১৯৯১ সালে একাডেমিক কার্যক্রম শুরু; দেশের অন্যতম শীর্ষ গবেষণা বিশ্ববিদ্যালয়।", "keywords": ["খুলনা বিশ্ববিদ্যালয়", "কুয়েট"]},
            {"id": "uni_nu", "titleBn": "জাতীয় ও উন্মুক্ত বিশ্ববিদ্যালয় (১৯৯২)", "subtitleBn": "গাজীপুর · ১ম ওপেন ইউনিভার্সিটি", "categoryBn": "বিশ্ববিদ্যালয়", "lon": 90.38, "lat": 23.95, "districtId": "gazipur", "color": "#2563EB", "icon": "university", "examNoteBn": "১৯৯২ সালে গাজীপুরে জাতীয় বিশ্ববিদ্যালয় ও বাংলাদেশ উন্মুক্ত বিশ্ববিদ্যালয় (বাউবি) প্রতিষ্ঠিত হয়।", "keywords": ["জাতীয় বিশ্ববিদ্যালয়", "উন্মুক্ত বিশ্ববিদ্যালয়", "গাজীপুর"]},
            {"id": "edu_pirojpur", "titleBn": "শীর্ষ সাক্ষরতা জেলা: পিরোজপুর (৮৫.৪%)", "subtitleBn": "জনশুমারি ২০২২ · বরিশাল বিভাগ", "categoryBn": "সাক্ষরতা রেকর্ড", "lon": 90.00, "lat": 22.58, "districtId": "pirojpur", "color": "#4C1D95", "icon": "university", "examNoteBn": "জনশুমারি ২০২২ অনুযায়ী পিরোজপুর (৮৫.৪%) ও ঢাকা (~৮৪.৯%) সাক্ষরতায় শীর্ষে; সর্বনিম্ন জামালপুর (~৬১.৫%)।", "keywords": ["পিরোজপুর", "সাক্ষরতার হার", "জামালপুর"]},
        ],
        "examBrief": {
            "highYieldFacts": [
                "জনশুমারি ২০২২ (৭+ বছর) অনুযায়ী জাতীয় সাক্ষরতার হার ৭৪.৬৬% (বিভাগ শীর্ষে ঢাকা ৭৮.০৯%, সর্বনিম্ন ময়মনসিংহ ৬৭.০৯%)।",
                "জেলাভিত্তিক শীর্ষ সাক্ষরতা পিরোজপুর (৮৫.৪%) ও ঢাকা; সর্বনিম্ন জামালপুর (৬১.৫%)।",
                "৪টি স্বায়ত্তশাসিত বিশ্ববিদ্যালয় (১৯৭৩ অধ্যাদেশ): ঢাকা (১৯২১), রাজশাহী (১৯৫৩), চট্টগ্রাম (১৯৬৬), জাহাঙ্গীরনগর (১৯৭০)।",
                "স্বাধীন বাংলাদেশের প্রথম পাবলিক বিশ্ববিদ্যালয় ইসলামী বিশ্ববিদ্যালয় (১৯৭৯); প্রথম বিজ্ঞান ও প্রযুক্তি বিশ্ববিদ্যালয় শাবিপ্রবি (১৯৮৬)।",
            ],
            "mnemonics": [
                "১৯৭৩ অধ্যাদেশের ৪ বিশ্ববিদ্যালয় — 'ঢা রা চ জা' (ঢাবি ১৯২১, রাবি ১৯৫৩, চবি ১৯৬৬, জাবি ১৯৭০)।",
            ],
            "commonTraps": [
                "জাহাঙ্গীরনগর বিশ্ববিদ্যালয় একমাত্র পূর্ণাঙ্গ আবাসিক বিশ্ববিদ্যালয়; আয়তনে বৃহত্তম ক্যাম্পাস চট্টগ্রাম বিশ্ববিদ্যালয়।",
                "কুদরত-ই-খুদা শিক্ষা কমিশন গঠিত হয় ১৯৭২ সালে (প্রতিবেদন ১৯৭৪); জাতীয় শিক্ষানীতি ২০১০।",
            ],
            "pyqKeywords": ["সাক্ষরতার হার", "ঢাকা বিশ্ববিদ্যালয়", "১৯৭৩ অধ্যাদেশ", "কুদরত-ই-খুদা", "শাবিপ্রবি", "ইসলামী বিশ্ববিদ্যালয়"],
        },
    })

    # 20. social_life (Bangla dialect regions, folk literature & cultural hubs)
    soc_groups = {
        "bangali_central": ("বঙ্গালী উপভাষা (ঢাকা–ময়মনসিংহ–ফরিদপুর–বরিশাল)", "#9333EA", "#A855F7", "বাংলাদেশের বৃহত্তম অঞ্চলের উপভাষা 'বঙ্গালী' (পূর্ব ও দক্ষিণবঙ্গ); মৈমনসিংহ গীতিকা ও ভাটিয়ালি গানের ধারা।"),
        "barendri": ("বরেন্দ্রী উপভাষা (রাজশাহী–বগুড়া–পাবনা)", "#D97706", "#F59E0B", "উত্তরবঙ্গের বরেন্দ্র অঞ্চলের উপভাষা 'বরেন্দ্রী'; গম্ভীরা গানের (চাঁপাইনবাবগঞ্জ) পীঠস্থান।"),
        "kamrupi": ("কামরূপী / রাজবংশী উপভাষা (রংপুর–দিনাজপুর)", "#EC4899", "#F472B6", "উত্তর-পূর্বাঞ্চলীয় কামরূপী (রংপুরি/ভাওয়াইয়া) উপভাষা; ভাওয়াইয়া গানের (আব্বাসউদ্দীন) ভূমি।"),
        "rarhi_west": ("রাঢ়ী-প্রভাবিত দক্ষিণ-পশ্চিম (কুষ্টিয়া–যশোর–খুলনা)", "#0D9488", "#14B8A6", "প্রমিত বাংলার ভিত্তি রাঢ়ী-সংলগ্ন উপভাষা; বাউল সম্রাট লালন শাহ ও জারি-সারি-কবিগানের কেন্দ্র।"),
        "sylheti_ctg": ("পূর্ব-প্রান্তীয় (সিলেটি ও চাটগাঁইয়া-নোয়াখালী)", "#0284C7", "#38BDF8", "স্বতন্ত্র নাগরী লিপি সমৃদ্ধ সিলেটি (হাসন রাজা, শাহ আবদুল করিম) এবং চাটগাঁইয়া-মাইজভান্ডারী ও নোয়াখালী ধারা।"),
    }
    soc_map = {
        "bangali_central": ["dhaka", "gazipur", "narayanganj", "munshiganj", "manikganj", "narsingdi", "tangail", "kishoreganj", "faridpur", "gopalganj", "madaripur", "shariatpur", "rajbari", "mymensingh", "jamalpur", "netrakona", "sherpur", "barishal", "bhola", "patuakhali", "pirojpur", "jhalokati", "barguna"],
        "barendri": ["rajshahi", "bogura", "naogaon", "chapainawabganj", "natore", "pabna", "sirajganj", "joypurhat"],
        "kamrupi": ["rangpur", "dinajpur", "panchagarh", "thakurgaon", "nilphamari", "lalmonirhat", "kurigram", "gaibandha"],
        "rarhi_west": ["kushtia", "meherpur", "chuadanga", "jhenaidah", "jashore", "magura", "narail", "khulna", "bagerhat", "satkhira"],
        "sylheti_ctg": ["sylhet", "moulvibazar", "sunamganj", "habiganj", "brahmanbaria", "cumilla", "chandpur", "noakhali", "feni", "lakshmipur", "chattogram", "coxs_bazar", "rangamati", "bandarban", "khagrachhari"],
    }
    soc_notes = {
        "rangpur": "ভাওয়াইয়া গানের প্রাণকেন্দ্র (সম্রাট আব্বাসউদ্দীন আহমদ); কামরূপী/রংপুরি উপভাষা।",
        "chapainawabganj": "গম্ভীরা গানের (নানা-নাতি সংলাপ) একমাত্র ঐতিহ্যবাহী অঞ্চল; বরেন্দ্রী উপভাষা।",
        "kushtia": "বাউল গান (লালন শাহ, ইউনেস্কো ২০০৮) ও বাংলাদেশের সাংস্কৃতিক রাজধানী।",
        "mymensingh": "মৈমনসিংহ গীতিকা (সংগ্রাহক চন্দ্রকুমার দে, সম্পাদক দীনেশচন্দ্র সেন) — মহুয়া, মলুয়া, চন্দ্রাবতী।",
        "sylhet": "সিলেটি নাগরী লিপি ও মরমী ধারা (হাসন রাজা, শাহ আবদুল করিম, রাধারমণ)।",
        "chattogram": "চাটগাঁইয়া উপভাষা, মাইজভান্ডারী গান ও ঐতিহ্যবাহী 'জব্বারের বলীখেলা' (লালদীঘি)।",
    }
    layers.append({
        "id": "social_life",
        "categoryId": "society",
        "titleBn": "সমাজজীবন, বাংলা উপভাষা ও লোকসংস্কৃতি",
        "shortTitleBn": "সমাজ ও উপভাষা",
        "titleEn": "Dialects, Folk Music & Social Life",
        "summaryBn": "ড. সুকুমার সেনের বাংলা উপভাষা অঞ্চল (বঙ্গালী, বরেন্দ্রী, কামরূপী, রাঢ়ী), ভাওয়াইয়া, গম্ভীরা, ভাটিয়ালি, বাউল ও লোক-উৎসব।",
        "visualType": "categorical",
        "legend": [{"id": k, "labelBn": v[0], "color": v[1], "darkColor": v[2]} for k, v in soc_groups.items()],
        "districtValues": assign_groups(all_ids, soc_groups, soc_map, "bangali_central", soc_notes),
        "markers": [
            {"id": "soc_bhawaiya", "titleBn": "ভাওয়াইয়া (রংপুর–কুড়িগ্রাম)", "subtitleBn": "আব্বাসউদ্দীন আহমদ · কামরূপী উপভাষা", "categoryBn": "লোকসংগীত", "lon": 89.25, "lat": 25.75, "districtId": "rangpur", "color": "#EC4899", "icon": "heritage", "examNoteBn": "উত্তরবঙ্গের রংপুর-কুড়িগ্রাম-কোচবিহার অঞ্চলের জনপ্রিয় লোকসংগীত 'ভাওয়াইয়া'।", "keywords": ["ভাওয়াইয়া", "আব্বাসউদ্দীন", "রংপুর", "কামরূপী"]},
            {"id": "soc_gambhira", "titleBn": "গম্ভীরা (চাঁপাইনবাবগঞ্জ)", "subtitleBn": "নানা-নাতি সংলাপ · বরেন্দ্রী অঞ্চল", "categoryBn": "লোকসংগীত", "lon": 88.27, "lat": 24.60, "districtId": "chapainawabganj", "color": "#D97706", "icon": "heritage", "examNoteBn": "চাঁপাইনবাবগঞ্জ ও মালদহ অঞ্চলের ঐতিহ্যবাহী লোকনাট্য-গীতি 'গম্ভীরা'।", "keywords": ["গম্ভীরা", "চাঁপাইনবাবগঞ্জ", "বরেন্দ্রী"]},
            {"id": "soc_baul", "titleBn": "বাউল গান (কুষ্টিয়া · UNESCO ২০০৮)", "subtitleBn": "ফকির লালন শাহ · ছেঁউড়িয়া আখড়া", "categoryBn": "লোকসংগীত", "lon": 89.15, "lat": 23.90, "districtId": "kushtia", "color": "#0D9488", "icon": "heritage", "examNoteBn": "২০০৮ সালে ইউনেস্কো বাউল গানকে অধরা সাংস্কৃতিক ঐতিহ্য ঘোষণা করে।", "keywords": ["বাউল", "লালন শাহ", "ছেঁউড়িয়া", "কুষ্টিয়া"]},
            {"id": "soc_bhatiali", "titleBn": "ভাটিয়ালি ও মৈমনসিংহ গীতিকা", "subtitleBn": "ময়মনসিংহ–কিশোরগঞ্জ–নেত্রকোণা", "categoryBn": "লোকসাহিত্য", "lon": 90.75, "lat": 24.55, "districtId": "kishoreganj", "color": "#9333EA", "icon": "heritage", "examNoteBn": "নদীমাতৃক ভাটি অঞ্চলের মাঝিদের গান 'ভাটিয়ালি' এবং পূর্ববঙ্গ গীতিকা/মৈমনসিংহ গীতিকা।", "keywords": ["ভাটিয়ালি", "মৈমনসিংহ গীতিকা", "চন্দ্রকুমার দে"]},
            {"id": "soc_nagri", "titleBn": "সিলেটি নাগরী ও মরমী গান", "subtitleBn": "হাসন রাজা ও শাহ আবদুল করিম", "categoryBn": "লোকসাহিত্য", "lon": 91.42, "lat": 24.98, "districtId": "sunamganj", "color": "#0284C7", "icon": "heritage", "examNoteBn": "সিলেটি নাগরী লিপি বাংলা সাহিত্যের অন্যতম ঐতিহ্য; সুনামগঞ্জ মরমী কবিদের ভূমি।", "keywords": ["সিলেটি নাগরী", "হাসন রাজা", "শাহ আবদুল করিম"]},
            {"id": "soc_bolikhela", "titleBn": "জব্বারের বলীখেলা ও মাইজভান্ডারী", "subtitleBn": "চট্টগ্রাম · ১৯০৯ সাল থেকে প্রচলিত", "categoryBn": "লোক-উৎসব", "lon": 91.83, "lat": 22.34, "districtId": "chattogram", "color": "#0369A1", "icon": "heritage", "examNoteBn": "১৯০৯ সালে আবদুল জব্বার সওদাগর ব্রিটিশবিরোধী চেতনায় চট্টগ্রামে বলীখেলা চালু করেন।", "keywords": ["বলীখেলা", "মাইজভান্ডারী", "চট্টগ্রাম"]},
        ],
        "examBrief": {
            "highYieldFacts": [
                "বাংলা ভাষার উপভাষা ৫টি (ড. সুকুমার সেন): রাঢ়ী (প্রমিত বাংলার ভিত্তি), বঙ্গালী, বরেন্দ্রী, কামরূপী ও ঝাড়খণ্ডী।",
                "আঞ্চলিক লোকসংগীত: ভাওয়াইয়া (রংপুর), গম্ভীরা (চাঁপাইনবাবগঞ্জ), ভাটিয়ালি (ময়মনসিংহ-ভাটি), বাউল (কুষ্টিয়া), জারি-সারি (সারাদেশ), মাইজভান্ডারী (চট্টগ্রাম)।",
                "মৈমনসিংহ গীতিকা সংগ্রহ করেন চন্দ্রকুমার দে ও সম্পাদনা করেন ড. দীনেশচন্দ্র সেন (কলকাতা বিশ্ববিদ্যালয়, ১৯২৩)।",
                "বাংলা নববর্ষ (পহেলা বৈশাখ) চালু করেন মুঘল সম্রাট আকবর (১৫৮৪/১৫৫৬ খ্রি. হিসাব; ফসলি সন) — জ্যোতির্বিদ ফতেহউল্লাহ সিরাজী।",
            ],
            "mnemonics": [
                "লোকসংগীত — 'রংপুরে ভাওয়াইয়া, চাঁপাইয়ে গম্ভীরা, কুষ্টিয়ায় বাউল, ভাটিতে ভাটিয়ালি'।",
            ],
            "commonTraps": [
                "প্রমিত বাংলা গড়ে উঠেছে 'রাঢ়ী' উপভাষা (নদীয়া-শান্তিপুর-কলকাতা অঞ্চল) থেকে, 'বঙ্গালী' থেকে নয়!",
                "বাংলা একাডেমি প্রতিষ্ঠিত হয় ৩ ডিসেম্বর ১৯৫৫ (বর্ধমান হাউস, ঢাকা)।",
            ],
            "pyqKeywords": ["উপভাষা", "রাঢ়ী", "বঙ্গালী", "ভাওয়াইয়া", "গম্ভীরা", "মৈমনসিংহ গীতিকা", "বাউল", "বাংলা একাডেমি"],
        },
    })

    return layers


# ---------------------------------------------------------------------------
# 50 Curated BCS Tap-to-Find Map Quiz Questions
# ---------------------------------------------------------------------------

QUIZ_BANK: list[dict[str, Any]] = [
    # --- জেলা ও বিভাগ (12) ---
    {"id": "q01", "categoryBn": "জেলা ও বিভাগ", "promptBn": "আয়তনে বাংলাদেশের বৃহত্তম জেলা কোনটি? মানচিত্রে চিহ্নিত করুন।", "hintBn": "চট্টগ্রাম বিভাগের একটি পার্বত্য জেলা, যেখানে কাপ্তাই হ্রদ আছে।", "targetDistrictIds": ["rangamati"], "recommendedLayerId": "districts", "explanationBn": "রাঙামাটি (৬,১১৬ বর্গকিমি) আয়তনে বাংলাদেশের বৃহত্তম জেলা এবং এর বাঘাইছড়ি বৃহত্তম উপজেলা।", "bcsRef": "৩৫তম বিসিএস"},
    {"id": "q02", "categoryBn": "জেলা ও বিভাগ", "promptBn": "বিবিএস অনুযায়ী আয়তনে বাংলাদেশের ক্ষুদ্রতম জেলা কোনটি?", "hintBn": "ঢাকার পাশেই 'প্রাচ্যের ডান্ডি' ও সোনারগাঁও অবস্থিত।", "targetDistrictIds": ["narayanganj"], "recommendedLayerId": "districts", "explanationBn": "বিবিএস অনুযায়ী নারায়ণগঞ্জ (৬৮৪ বর্গকিমি) বাংলাদেশের ক্ষুদ্রতম জেলা।", "bcsRef": "৪১তম বিসিএস"},
    {"id": "q03", "categoryBn": "জেলা ও বিভাগ", "promptBn": "বাংলাদেশের একমাত্র 'দ্বীপ জেলা' কোনটি?", "hintBn": "বরিশাল বিভাগের মেঘনা মোহনায় অবস্থিত এবং শাহবাজপুর গ্যাসক্ষেত্র এখানে।", "targetDistrictIds": ["bhola"], "recommendedLayerId": "districts", "explanationBn": "ভোলা (পূর্বনাম দক্ষিণ শাহবাজপুর) বাংলাদেশের একমাত্র পূর্ণাঙ্গ দ্বীপ জেলা।", "bcsRef": "৩৮তম বিসিএস"},
    {"id": "q04", "categoryBn": "জেলা ও বিভাগ", "promptBn": "বাংলাদেশের সর্বউত্তরের জেলা (যেখানে বাংলাবান্ধা ও তেঁতুলিয়া অবস্থিত) কোনটি?", "hintBn": "রংপুর বিভাগের একেবারে উত্তর-পশ্চিম শীর্ষে অবস্থিত।", "targetDistrictIds": ["panchagarh"], "recommendedLayerId": "districts", "explanationBn": "পঞ্চগড় দেশের সর্বউত্তরের জেলা এবং জাতীয় সংসদের ১নং আসন (পঞ্চগড়-১)।", "bcsRef": "৩৬তম বিসিএস"},
    {"id": "q05", "categoryBn": "জেলা ও বিভাগ", "promptBn": "বাংলাদেশের সর্বপশ্চিমের জেলা (শিবগঞ্জের মনাকষা) কোনটি?", "hintBn": "পদ্মা নদী এ জেলা দিয়েই বাংলাদেশে প্রবেশ করে এবং ক্ষীরশাপাতি আমের জন্য খ্যাত।", "targetDistrictIds": ["chapainawabganj"], "recommendedLayerId": "districts", "explanationBn": "চাঁপাইনবাবগঞ্জ বাংলাদেশের সর্বপশ্চিমের জেলা (শিবগঞ্জ উপজেলার মনাকষা)।"},
    {"id": "q06", "categoryBn": "জেলা ও বিভাগ", "promptBn": "বাংলাদেশের সর্বপূর্বের জেলা ও জাতীয় সংসদের ৩০০তম আসন কোনটি?", "hintBn": "এখানে তাজিংডং, কেওক্রাডং ও বগালেক অবস্থিত।", "targetDistrictIds": ["bandarban"], "recommendedLayerId": "administration", "explanationBn": "বান্দরবান দেশের সর্বপূর্বের জেলা (থানচির আখাইনঠং) এবং সংসদের ৩০০তম আসন।"},
    {"id": "q07", "categoryBn": "জেলা ও বিভাগ", "promptBn": "বাংলাদেশের সর্বাধিক উপজেলাবিশিষ্ট (১৭টি উপজেলা) জেলা কোনটি?", "hintBn": "চট্টগ্রাম বিভাগে অবস্থিত; ময়নামতি ও রসমালাইয়ের জন্য বিখ্যাত।", "targetDistrictIds": ["cumilla"], "recommendedLayerId": "upazila_thana", "explanationBn": "কুমিল্লায় দেশের সর্বাধিক ১৭টি উপজেলা রয়েছে (সর্বশেষ লালমাই, ২০১৭)।"},
    {"id": "q08", "categoryBn": "জেলা ও বিভাগ", "promptBn": "দেশের সর্বনিম্ন উপজেলাবিশিষ্ট (মাত্র ৩টি করে) দুটি জেলার যেকোনো একটি চিহ্নিত করুন।", "hintBn": "খুলনা বিভাগে অবস্থিত — মুজিবনগর বা এস এম সুলতানের জেলা।", "targetDistrictIds": ["meherpur", "narail"], "recommendedLayerId": "upazila_thana", "explanationBn": "মেহেরপুর (৩টি) ও নড়াইল (৩টি) যৌথভাবে দেশের সর্বনিম্ন উপজেলাবিশিষ্ট জেলা।"},
    {"id": "q09", "categoryBn": "জেলা ও বিভাগ", "promptBn": "জনশুমারি ২০২২ অনুযায়ী বাংলাদেশের সর্বোচ্চ সাক্ষরতার হারের জেলা (৮৫.৪%) কোনটি?", "hintBn": "বরিশাল বিভাগের স্বরূপকাঠি পেয়ারা বাগানের জেলা।", "targetDistrictIds": ["pirojpur"], "recommendedLayerId": "education", "explanationBn": "জনশুমারি ২০২২ অনুযায়ী পিরোজপুর (৮৫.৪%) বাংলাদেশের সর্বোচ্চ সাক্ষরতার হারের জেলা।"},
    {"id": "q10", "categoryBn": "জেলা ও বিভাগ", "promptBn": "২০১৮ সালে দেশের ১২তম ও সর্বশেষ সিটি কর্পোরেশন কোন জেলায় গঠিত হয়?", "hintBn": "আয়তনে ক্ষুদ্রতম ও নবীনতম ৮ম বিভাগের সদর জেলা।", "targetDistrictIds": ["mymensingh"], "recommendedLayerId": "administration", "explanationBn": "১৪ অক্টোবর ২০১৮ ময়মনসিংহ দেশের ১২তম সিটি কর্পোরেশন হিসেবে ঘোষিত হয়।", "bcsRef": "৪০তম বিসিএস"},
    {"id": "q11", "categoryBn": "জেলা ও বিভাগ", "promptBn": "আয়তনে বাংলাদেশের বৃহত্তম সিটি কর্পোরেশন কোন জেলায় অবস্থিত?", "hintBn": "ঢাকার ঠিক উত্তরে ভাওয়াল গড় ও জাতীয় বিশ্ববিদ্যালয়ের জেলা।", "targetDistrictIds": ["gazipur"], "recommendedLayerId": "administration", "explanationBn": "গাজীপুর সিটি কর্পোরেশন (৩২৯.৫৩ বর্গকিমি) আয়তনে দেশের বৃহত্তম সিটি কর্পোরেশন।"},
    {"id": "q12", "categoryBn": "জেলা ও বিভাগ", "promptBn": "২০২১ সালে গঠিত দেশের সর্বশেষ ৩টি উপজেলার একটি 'ডাসার' কোন জেলায় অবস্থিত?", "hintBn": "ঢাকা বিভাগের পদ্মাপাড়ের হাজী শরীয়তউল্লাহর জেলা।", "targetDistrictIds": ["madaripur"], "recommendedLayerId": "upazila_thana", "explanationBn": "২০২১ সালের সর্বশেষ ৩টি উপজেলা: ঈদগাঁও (কক্সবাজার), ডাসার (মাদারীপুর), মধ্যনগর (সুনামগঞ্জ)।"},

    # --- প্রাচীন জনপদ ও ইতিহাস (10) ---
    {"id": "q13", "categoryBn": "প্রাচীন জনপদ ও ইতিহাস", "promptBn": "প্রাচীন 'পুণ্ড্র' জনপদের রাজধানী পুণ্ড্রনগর (বর্তমান মহাস্থানগড়) কোন জেলায়?", "hintBn": "রাজশাহী বিভাগে করতোয়া নদীর তীরে ও দইয়ের জন্য বিখ্যাত।", "targetDistrictIds": ["bogura"], "recommendedLayerId": "janapada", "explanationBn": "বগুড়ার মহাস্থানগড় বাংলার প্রাচীনতম নগরী 'পুণ্ড্রনগর' ছিল।", "bcsRef": "৩৭তম বিসিএস"},
    {"id": "q14", "categoryBn": "প্রাচীন জনপদ ও ইতিহাস", "promptBn": "প্রাচীন বাংলার 'চন্দ্রদ্বীপ' জনপদ বর্তমানে কোন জেলাকে কেন্দ্র করে গড়ে উঠেছিল?", "hintBn": "কীর্তনখোলা তীরের 'বাংলার ভেনিস' নামে পরিচিত।", "targetDistrictIds": ["barishal"], "recommendedLayerId": "janapada", "explanationBn": "বর্তমান বরিশাল অঞ্চলই প্রাচীন 'চন্দ্রদ্বীপ' (পরবর্তীতে বাকলা) জনপদের কেন্দ্র ছিল।", "bcsRef": "৩৪তম বিসিএস"},
    {"id": "q15", "categoryBn": "প্রাচীন জনপদ ও ইতিহাস", "promptBn": "প্রাচীন 'সমতট' জনপদের রাজধানী বড়কামতা ও শালবন বিহার কোন জেলায় অবস্থিত?", "hintBn": "চট্টগ্রাম বিভাগের ময়নামতি-লালমাই পাহাড়ের জেলা।", "targetDistrictIds": ["cumilla"], "recommendedLayerId": "janapada", "explanationBn": "বৃহত্তর কুমিল্লা ও নোয়াখালী নিয়ে সমতট জনপদ গঠিত ছিল; রাজধানী বড়কামতা কুমিল্লায়।", "bcsRef": "৪৩তম বিসিএস"},
    {"id": "q16", "categoryBn": "প্রাচীন জনপদ ও ইতিহাস", "promptBn": "পাল সম্রাট ধর্মপাল নির্মিত পাহাড়পুর সোমপুর মহাবিহার (ইউনেস্কো ১৯৮৫) কোন জেলায়?", "hintBn": "রাজশাহী বিভাগের বদলগাছী উপজেলার জেলা।", "targetDistrictIds": ["naogaon"], "recommendedLayerId": "history_tradition", "explanationBn": "নওগাঁ জেলার বদলগাছীতে পাহাড়পুর সোমপুর মহাবিহার অবস্থিত।", "bcsRef": "৩৯তম বিসিএস"},
    {"id": "q17", "categoryBn": "প্রাচীন জনপদ ও ইতিহাস", "promptBn": "২৫০০ বছরের প্রাচীন দুর্গনগরী 'উয়ারী-বটেশ্বর' কোন জেলায় অবস্থিত?", "hintBn": "ঢাকার উত্তর-পূর্বে লটকন ও অমৃতসাগর কলার জন্য খ্যাত জেলা।", "targetDistrictIds": ["narsingdi"], "recommendedLayerId": "empires", "explanationBn": "নরসিংদীর বেলাব ও শিবপুর উপজেলায় প্রাচীনতম নগরসভ্যতা উয়ারী-বটেশ্বর অবস্থিত।", "bcsRef": "৩৬তম বিসিএস"},
    {"id": "q18", "categoryBn": "প্রাচীন জনপদ ও ইতিহাস", "promptBn": "হযরত খান জাহান আলী নির্মিত ষাটগম্বুজ মসজিদ (ইউনেস্কো ১৯৮৫) কোন জেলায়?", "hintBn": "খুলনা বিভাগে মোংলা সমুদ্রবন্দরের জেলা।", "targetDistrictIds": ["bagerhat"], "recommendedLayerId": "history_tradition", "explanationBn": "বাগেরহাটে অবস্থিত ষাটগম্বুজ মসজিদে প্রকৃতপক্ষে ৮১টি গম্বুজ রয়েছে।", "bcsRef": "৩৫তম বিসিএস"},
    {"id": "q19", "categoryBn": "প্রাচীন জনপদ ও ইতিহাস", "promptBn": "১৩৩৮ সালে ফখরুদ্দিন মুবারক শাহের স্বাধীন সুলতানি রাজধানী সোনারগাঁও কোন জেলায়?", "hintBn": "শীতলক্ষ্যা তীরে পানাম নগর ও প্রথম জিআই পণ্য জামদানির জেলা।", "targetDistrictIds": ["narayanganj"], "recommendedLayerId": "empires", "explanationBn": "নারায়ণগঞ্জের সোনারগাঁওয়ে ১৩৩৮ সালে বাংলার স্বাধীন সুলতানি আমল শুরু হয়।", "bcsRef": "৪২তম বিসিএস"},
    {"id": "q20", "categoryBn": "প্রাচীন জনপদ ও ইতিহাস", "promptBn": "সেন বংশের অন্যতম রাজধানী 'বিক্রমপুর' ও অতীশ দীপঙ্করের জন্মভূমি কোন জেলায়?", "hintBn": "পদ্মা সেতুর উত্তর (মাওয়া) প্রান্তের জেলা।", "targetDistrictIds": ["munshiganj"], "recommendedLayerId": "empires", "explanationBn": "বর্তমান মুন্সীগঞ্জ জেলাই প্রাচীন বিক্রমপুর (অতীশ দীপঙ্কর ও জগদীশচন্দ্র বসুর জন্মভূমি)।"},
    {"id": "q21", "categoryBn": "প্রাচীন জনপদ ও ইতিহাস", "promptBn": "টেরাকোটা শিল্পের অনন্য নিদর্শন 'কান্তজিউ মন্দির' কোন জেলায় অবস্থিত?", "hintBn": "রংপুর বিভাগের বড়পুকুরিয়া কয়লাখনি ও লিচুর জেলা।", "targetDistrictIds": ["dinajpur"], "recommendedLayerId": "history_tradition", "explanationBn": "দিনাজপুর জেলার কাহারোলে ১৭৫২ সালে নির্মিত কান্তজিউ মন্দির অবস্থিত।", "bcsRef": "৩৩তম বিসিএস"},
    {"id": "q22", "categoryBn": "প্রাচীন জনপদ ও ইতিহাস", "promptBn": "দেশের প্রাচীনতম জাদুঘর 'বরেন্দ্র গবেষণা জাদুঘর' (১৯১০) কোন জেলায়?", "hintBn": "পদ্মাপাড়ের রেশম (সিল্ক) নগরী ও বিভাগীয় সদর।", "targetDistrictIds": ["rajshahi"], "recommendedLayerId": "history_tradition", "explanationBn": "১৯১০ সালে প্রতিষ্ঠিত বরেন্দ্র গবেষণা জাদুঘর রাজশাহীতে অবস্থিত।", "bcsRef": "৩৮তম বিসিএস"},

    # --- মুক্তিযুদ্ধ ১৯৭১ (7) ---
    {"id": "q23", "categoryBn": "মুক্তিযুদ্ধ ১৯৭১", "promptBn": "১৭ এপ্রিল ১৯৭১ বাংলাদেশের প্রথম অস্থায়ী সরকার 'মুজিবনগর' কোন জেলায় শপথ নেয়?", "hintBn": "খুলনা বিভাগের পশ্চিম সীমান্তের ৩ উপজেলাবিশিষ্ট জেলা।", "targetDistrictIds": ["meherpur"], "recommendedLayerId": "liberation_1971", "explanationBn": "মেহেরপুর জেলার বৈদ্যনাথতলায় (মুজিবনগর) ১৭ এপ্রিল ১৯৭১ অস্থায়ী সরকার শপথ গ্রহণ করে।", "bcsRef": "৪৪তম বিসিএস"},
    {"id": "q24", "categoryBn": "মুক্তিযুদ্ধ ১৯৭১", "promptBn": "মুক্তিযুদ্ধে বাংলাদেশের প্রথম শত্রুমুক্ত জেলা (৬ ডিসেম্বর ১৯৭১) কোনটি?", "hintBn": "খুলনা বিভাগে বেনাপোল স্থলবন্দর ও সাগরদাঁড়ির জেলা।", "targetDistrictIds": ["jashore"], "recommendedLayerId": "liberation_1971", "explanationBn": "৬ ডিসেম্বর ১৯৭১ যশোর বাংলাদেশের প্রথম জেলা হিসেবে হানাদারমুক্ত হয়।", "bcsRef": "৪১তম বিসিএস"},
    {"id": "q25", "categoryBn": "মুক্তিযুদ্ধ ১৯৭১", "promptBn": "মুক্তিযুদ্ধের একমাত্র সেক্টর (সেক্টর ৬) যার সদর দপ্তর বাংলাদেশের ভেতরে (বুড়িমারী) ছিল, তা কোন জেলায়?", "hintBn": "রংপুর বিভাগে দহগ্রাম-আঙ্গরপোতা ও তিন বিঘা করিডোরের জেলা।", "targetDistrictIds": ["lalmonirhat"], "recommendedLayerId": "liberation_1971", "explanationBn": "সেক্টর ৬-এর সদর দপ্তর ছিল লালমনিরহাটের পাটগ্রাম উপজেলার বুড়িমারীতে।", "bcsRef": "৪০তম বিসিএস"},
    {"id": "q26", "categoryBn": "মুক্তিযুদ্ধ ১৯৭১", "promptBn": "৪ এপ্রিল ১৯৭১ মুক্তিযুদ্ধের ১১ সেক্টর গঠনের ঐতিহাসিক 'তেলিয়াপাড়া চা বাগান' কোন জেলায়?", "hintBn": "সিলেট বিভাগের বিবিয়ানা গ্যাসক্ষেত্রের জেলা।", "targetDistrictIds": ["habiganj"], "recommendedLayerId": "liberation_1971", "explanationBn": "হবিগঞ্জের মাধবপুরে তেলিয়াপাড়া চা বাগানে ১১ সেক্টর ও সামরিক কৌশল গৃহীত হয়।"},
    {"id": "q27", "categoryBn": "মুক্তিযুদ্ধ ১৯৭১", "promptBn": "মুক্তিযুদ্ধের পুরো ৯ মাস শত্রুমুক্ত থাকা 'রৌমারী' ও বীর প্রতীক তারামন বিবির জেলা কোনটি?", "hintBn": "ব্রহ্মপুত্র নদের প্রবেশদ্বার ও সর্বাধিক ১৬ নদীর জেলা।", "targetDistrictIds": ["kurigram"], "recommendedLayerId": "liberation_1971", "explanationBn": "কুড়িগ্রামের রৌমারী পুরো মুক্তিযুদ্ধকাল মুক্তাঞ্চল ছিল এবং তারামন বিবি রাজিবপুরের।"},
    {"id": "q28", "categoryBn": "মুক্তিযুদ্ধ ১৯৭১", "promptBn": "২০ মে ১৯৭১ মুক্তিযুদ্ধের অন্যতম বৃহৎ গণহত্যা 'চুকনগর' কোন জেলায় সংঘটিত হয়?", "hintBn": "সুন্দরবনের প্রবেশদ্বার ও রূপসা নদীর বিভাগীয় জেলা।", "targetDistrictIds": ["khulna"], "recommendedLayerId": "liberation_1971", "explanationBn": "খুলনার ডুমুরিয়া উপজেলার চুকনগরে ২০ মে ১৯৭১ ভয়াবহ গণহত্যা সংঘটিত হয়।", "bcsRef": "৪৩তম বিসিএস"},
    {"id": "q29", "categoryBn": "মুক্তিযুদ্ধ ১৯৭১", "promptBn": "বীরশ্রেষ্ঠ মুন্সী আবদুর রউফের সমাধি (নানিয়ারচর) কোন জেলায় অবস্থিত?", "hintBn": "কাপ্তাই হ্রদ ও সাজেক ভ্যালির পার্বত্য জেলা।", "targetDistrictIds": ["rangamati"], "recommendedLayerId": "liberation_1971", "explanationBn": "বীরশ্রেষ্ঠ মুন্সী আবদুর রউফ ২০ এপ্রিল ১৯৭১ রাঙামাটির বুড়িঘাটে শহীদ হন; সমাধি নানিয়ারচরে।"},

    # --- ভূগোল, নদ-নদী ও দুর্যোগ (11) ---
    {"id": "q30", "categoryBn": "ভূগোল, নদ-নদী ও দুর্যোগ", "promptBn": "পদ্মা ও যমুনা নদীর ঐতিহাসিক মিলনস্থল 'গোয়ালন্দ' কোন জেলায় অবস্থিত?", "hintBn": "ঢাকা বিভাগের পশ্চিমে দৌলতদিয়া ঘাটের জেলা।", "targetDistrictIds": ["rajbari"], "recommendedLayerId": "rivers", "explanationBn": "রাজবাড়ীর গোয়ালন্দে পদ্মা ও যমুনা নদী মিলিত হয়েছে।", "bcsRef": "৩৮তম বিসিএস"},
    {"id": "q31", "categoryBn": "ভূগোল, নদ-নদী ও দুর্যোগ", "promptBn": "পদ্মা ও মেঘনা নদীর মিলনস্থল এবং 'ইলিশের বাড়ি' খ্যাত জেলা কোনটি?", "hintBn": "কুমিল্লার পশ্চিমে মেঘনা তীরের জেলা।", "targetDistrictIds": ["chandpur"], "recommendedLayerId": "rivers", "explanationBn": "চাঁদপুরে পদ্মা ও মেঘনা মিলিত হয়ে বঙ্গোপসাগরে পতিত হয়েছে।", "bcsRef": "৩৬তম বিসিএস"},
    {"id": "q32", "categoryBn": "ভূগোল, নদ-নদী ও দুর্যোগ", "promptBn": "বাংলাদেশের সর্বাধিক বৃষ্টিপাতস্থল 'লালখান' ও একমাত্র মিঠাপানির জলাবন 'রাতারগুল' কোন জেলায়?", "hintBn": "উত্তর-পূর্বাঞ্চলের সুরমা তীরের বিভাগীয় জেলা।", "targetDistrictIds": ["sylhet"], "recommendedLayerId": "weather", "explanationBn": "সিলেটের জৈন্তাপুরে লালখান (সর্বাধিক বৃষ্টিপাত) ও গোয়াইনঘাটে রাতারগুল সোয়াম্প ফরেস্ট।", "bcsRef": "৩৭তম বিসিএস"},
    {"id": "q33", "categoryBn": "ভূগোল, নদ-নদী ও দুর্যোগ", "promptBn": "বাংলাদেশের সর্বনিম্ন বৃষ্টিপাতস্থল 'লালপুর' ও চলনবিলের মূল অংশ কোন জেলায়?", "hintBn": "রাজশাহীর পূর্ব পাশে উত্তরা গণভবন ও কাঁচাগোল্লার জেলা।", "targetDistrictIds": ["natore"], "recommendedLayerId": "weather", "explanationBn": "নাটোরের লালপুরে বাংলাদেশের সর্বনিম্ন বৃষ্টিপাত রেকর্ড হয় এবং চলনবিল এখানে।", "bcsRef": "৪০তম বিসিএস"},
    {"id": "q34", "categoryBn": "ভূগোল, নদ-নদী ও দুর্যোগ", "promptBn": "বাংলাদেশের ২য় রামসার সাইট 'টাঙ্গুয়ার হাওর' কোন জেলায় অবস্থিত?", "hintBn": "সিলেট বিভাগের পশ্চিমে হাসন রাজার জেলা।", "targetDistrictIds": ["sunamganj"], "recommendedLayerId": "forests", "explanationBn": "সুনামগঞ্জের তাহিরপুর-ধর্মপাশায় অবস্থিত টাঙ্গুয়ার হাওর ২০০০ সালে ২য় রামসার সাইট হয়।", "bcsRef": "৪২তম বিসিএস"},
    {"id": "q35", "categoryBn": "ভূগোল, নদ-নদী ও দুর্যোগ", "promptBn": "বাংলাদেশের সর্ববৃহৎ হাওর 'হাকালুকি' ও লাউয়াছড়া জাতীয় উদ্যান কোন জেলায়?", "hintBn": "চায়ের রাজধানী শ্রীমঙ্গলের জেলা।", "targetDistrictIds": ["moulvibazar"], "recommendedLayerId": "forests", "explanationBn": "মৌলভীবাজারে (আংশিক সিলেট) দেশের বৃহত্তম হাওর হাকালুকি ও লাউয়াছড়া বন অবস্থিত।", "bcsRef": "৩৯তম বিসিএস"},
    {"id": "q36", "categoryBn": "ভূগোল, নদ-নদী ও দুর্যোগ", "promptBn": "দক্ষিণ এশিয়ার একমাত্র প্রাকৃতিক মৎস্য প্রজনন ক্ষেত্র 'হালদা নদী' কোন জেলায়?", "hintBn": "কর্ণফুলী টানেল ও প্রধান সমুদ্রবন্দরের জেলা।", "targetDistrictIds": ["chattogram"], "recommendedLayerId": "rivers", "explanationBn": "চট্টগ্রামের হালদা নদী বাংলাদেশের একমাত্র প্রাকৃতিক কার্পজাতীয় মৎস্য প্রজনন ক্ষেত্র।", "bcsRef": "৪১তম বিসিএস"},
    {"id": "q37", "categoryBn": "ভূগোল, নদ-নদী ও দুর্যোগ", "promptBn": "বাংলাদেশের একমাত্র প্রবাল দ্বীপ 'সেন্টমার্টিন' ও একমাত্র পাহাড়ি দ্বীপ 'মহেশখালী' কোন জেলায়?", "hintBn": "বিশ্বের দীর্ঘতম সমুদ্রসৈকতের জেলা।", "targetDistrictIds": ["coxs_bazar"], "recommendedLayerId": "geography", "explanationBn": "কক্সবাজার জেলায় সেন্টমার্টিন (প্রবাল দ্বীপ) ও মহেশখালী (একমাত্র পাহাড়ি দ্বীপ) অবস্থিত।", "bcsRef": "৩৫তম বিসিএস"},
    {"id": "q38", "categoryBn": "ভূগোল, নদ-নদী ও দুর্যোগ", "promptBn": "বাংলাদেশের বৃহত্তম সেচ প্রকল্প 'তিস্তা ব্যারাজ' (ডালিয়া) কোন জেলায় অবস্থিত?", "hintBn": "রংপুর বিভাগে সৈয়দপুর রেলকারখানা ও উত্তরা ইপিজেডের জেলা।", "targetDistrictIds": ["nilphamari"], "recommendedLayerId": "rivers", "explanationBn": "নীলফামারীর ডিমলা (ডালিয়া) ও লালমনিরহাট সীমান্তে তিস্তা ব্যারাজ অবস্থিত।"},
    {"id": "q39", "categoryBn": "ভূগোল, নদ-নদী ও দুর্যোগ", "promptBn": "কর্কটক্রান্তি রেখা ও ৯০° পূর্ব দ্রাঘিমা রেখার ছেদবিন্দু (ভাঙ্গা) কোন জেলায়?", "hintBn": "পাট উৎপাদনে শীর্ষ এবং পল্লীকবি জসীমউদ্দীনের জেলা।", "targetDistrictIds": ["faridpur"], "recommendedLayerId": "geography", "explanationBn": "ফরিদপুরের ভাঙ্গায় কর্কটক্রান্তি (২৩°৩০' উ.) ও ৯০° পূর্ব দ্রাঘিমার ঐতিহাসিক ছেদবিন্দু অবস্থিত।"},
    {"id": "q40", "categoryBn": "ভূগোল, নদ-নদী ও দুর্যোগ", "promptBn": "ব্রহ্মপুত্র নদ জামালপুরের কোন জেলায় 'যমুনা' ও 'পুরাতন ব্রহ্মপুত্র' দুই ধারায় বিভক্ত হয়?", "hintBn": "নকশিকাঁথা ও বাহাদুরাবাদ ঘাটের জেলা।", "targetDistrictIds": ["jamalpur"], "recommendedLayerId": "rivers", "explanationBn": "জামালপুরের দেওয়ানগঞ্জে ব্রহ্মপুত্র নদ যমুনা ও পুরাতন ব্রহ্মপুত্রে বিভক্ত হয়।"},

    # --- সীমান্ত, বন্দর, অর্থনীতি ও নৃ-গোষ্ঠী (10) ---
    {"id": "q41", "categoryBn": "সীমান্ত, বন্দর, অর্থনীতি ও নৃ-গোষ্ঠী", "promptBn": "ভারত ও মিয়ানমার উভয় দেশের সাথে সীমান্তবর্তী বাংলাদেশের একমাত্র জেলা কোনটি?", "hintBn": "মোট ৩২ সীমান্ত জেলার মধ্যে এটিই একমাত্র দ্বি-সীমান্ত জেলা।", "targetDistrictIds": ["rangamati"], "recommendedLayerId": "borders", "explanationBn": "রাঙামাটি বাংলাদেশের একমাত্র জেলা যার সাথে ভারত ও মিয়ানমার উভয়ের সীমান্ত আছে।", "bcsRef": "৪৩তম বিসিএস"},
    {"id": "q42", "categoryBn": "সীমান্ত, বন্দর, অর্থনীতি ও নৃ-গোষ্ঠী", "promptBn": "বাংলাদেশের ৩য় সমুদ্রবন্দর 'পায়রা' ও ২য় সাবমেরিন কেবল ল্যান্ডিং স্টেশন কোন জেলায়?", "hintBn": "বরিশাল বিভাগে 'সাগরকন্যা' কুয়াকাটার জেলা।", "targetDistrictIds": ["patuakhali"], "recommendedLayerId": "ports_trade", "explanationBn": "পটুয়াখালীর কলাপাড়ায় পায়রা সমুদ্রবন্দর, পায়রা বিদ্যুৎকেন্দ্র ও কুয়াকাটায় ২য় সাবমেরিন কেবল অবস্থিত।", "bcsRef": "৪০তম বিসিএস"},
    {"id": "q43", "categoryBn": "সীমান্ত, বন্দর, অর্থনীতি ও নৃ-গোষ্ঠী", "promptBn": "দেশের প্রথম গভীর সমুদ্রবন্দর 'মাতারবাড়ী' কোন জেলায় নির্মিত হচ্ছে?", "hintBn": "মহেশখালী উপজেলা যে জেলায় অবস্থিত।", "targetDistrictIds": ["coxs_bazar"], "recommendedLayerId": "ports_trade", "explanationBn": "কক্সবাজারের মহেশখালীতে জাইকার সহায়তায় দেশের প্রথম গভীর সমুদ্রবন্দর মাতারবাড়ী নির্মিত হচ্ছে।", "bcsRef": "৪৫তম বিসিএস"},
    {"id": "q44", "categoryBn": "সীমান্ত, বন্দর, অর্থনীতি ও নৃ-গোষ্ঠী", "promptBn": "দেশের প্রথম পারমাণবিক বিদ্যুৎকেন্দ্র 'রূপপুর' ও হার্ডিঞ্জ ব্রিজ কোন জেলায়?", "hintBn": "রাজশাহী বিভাগের ঈশ্বরদী উপজেলার জেলা।", "targetDistrictIds": ["pabna"], "recommendedLayerId": "ports_trade", "explanationBn": "পাবনার ঈশ্বরদীর রূপপুরে ২,৪০০ মেগাওয়াট পারমাণবিক বিদ্যুৎকেন্দ্র নির্মিত হচ্ছে।", "bcsRef": "৪৪তম বিসিএস"},
    {"id": "q45", "categoryBn": "সীমান্ত, বন্দর, অর্থনীতি ও নৃ-গোষ্ঠী", "promptBn": "মজুদে বাংলাদেশের বৃহত্তম গ্যাসক্ষেত্র 'তিতাস' কোন জেলায় অবস্থিত?", "hintBn": "আখাউড়া স্থলবন্দর ও আশুগঞ্জ বিদ্যুৎকেন্দ্রের জেলা।", "targetDistrictIds": ["brahmanbaria"], "recommendedLayerId": "economics", "explanationBn": "ব্রাহ্মণবাড়িয়ার তিতাস (১৯৬২) মজুদে বাংলাদেশের বৃহত্তম গ্যাসক্ষেত্র।", "bcsRef": "৩৮তম বিসিএস"},
    {"id": "q46", "categoryBn": "সীমান্ত, বন্দর, অর্থনীতি ও নৃ-গোষ্ঠী", "promptBn": "বাংলাদেশের একমাত্র সক্রিয় কয়লাখনি 'বড়পুকুরিয়া' ও 'মধ্যপাড়া' কঠিন শিলা খনি কোন জেলায়?", "hintBn": "রংপুর বিভাগের পার্বতীপুর উপজেলার জেলা।", "targetDistrictIds": ["dinajpur"], "recommendedLayerId": "economics", "explanationBn": "দিনাজপুরের পার্বতীপুরে বড়পুকুরিয়া কয়লাখনি ও মধ্যপাড়া কঠিন শিলা খনি অবস্থিত।", "bcsRef": "৩৭তম বিসিএস"},
    {"id": "q47", "categoryBn": "সীমান্ত, বন্দর, অর্থনীতি ও নৃ-গোষ্ঠী", "promptBn": "বিজয়পুরের চিনামাটি (সাদা মাটি) পাহাড় ও বিরিশিরি কালচারাল একাডেমি কোন জেলায়?", "hintBn": "ময়মনসিংহ বিভাগের দুর্গাপুর উপজেলার জেলা।", "targetDistrictIds": ["netrakona"], "recommendedLayerId": "economics", "explanationBn": "নেত্রকোণার দুর্গাপুরের বিজয়পুরে বাংলাদেশের সাদা মাটি (চিনামাটি) খনি ও বিরিশিরি একাডেমি অবস্থিত।", "bcsRef": "৩৬তম বিসিএস"},
    {"id": "q48", "categoryBn": "সীমান্ত, বন্দর, অর্থনীতি ও নৃ-গোষ্ঠী", "promptBn": "মাতৃতান্ত্রিক 'খাসিয়া' ও 'মণিপুরি' নৃ-গোষ্ঠীর প্রধান আবাস কোন জেলায়?", "hintBn": "সিলেট বিভাগে শ্রীমঙ্গল ও কমলগঞ্জের জেলা।", "targetDistrictIds": ["moulvibazar"], "recommendedLayerId": "old_population", "explanationBn": "মৌলভীবাজারে (কমলগঞ্জ-শ্রীমঙ্গল) খাসিয়া ও মণিপুরি সম্প্রদায়ের প্রধান বসবাস।", "bcsRef": "৪১তম বিসিএস"},
    {"id": "q49", "categoryBn": "সীমান্ত, বন্দর, অর্থনীতি ও নৃ-গোষ্ঠী", "promptBn": "লোকসংগীত 'ভাওয়াইয়া' ও নারী জাগরণের অগ্রদূত বেগম রোকেয়ার জন্মস্থান পায়রাবন্দ কোন জেলায়?", "hintBn": "রংপুর বিভাগের সদর জেলা ও শতরঞ্জি জিআই পণ্যের জেলা।", "targetDistrictIds": ["rangpur"], "recommendedLayerId": "social_life", "explanationBn": "রংপুরের মিঠাপুকুরের পায়রাবন্দে বেগম রোকেয়ার জন্ম; ভাওয়াইয়া এ অঞ্চলের লোকসংগীত।"},
    {"id": "q50", "categoryBn": "সীমান্ত, বন্দর, অর্থনীতি ও নৃ-গোষ্ঠী", "promptBn": "স্বাধীনোত্তর বাংলাদেশের প্রথম পাবলিক বিশ্ববিদ্যালয় 'ইসলামী বিশ্ববিদ্যালয়' ও লালন আখড়া কোন জেলায়?", "hintBn": "খুলনা বিভাগে শিলাইদহ কুঠিবাড়ির জেলা।", "targetDistrictIds": ["kushtia"], "recommendedLayerId": "education", "explanationBn": "কুষ্টিয়ায় ইসলামী বিশ্ববিদ্যালয় (১৯৭৯), লালন আখড়া (ছেঁউড়িয়া) ও শিলাইদহ কুঠিবাড়ি অবস্থিত।"},
]


def main() -> int:
    repo_root = Path(__file__).resolve().parent.parent
    geo_path = repo_root / "public" / "data" / "map" / "bd-geometry.json"
    out_path = repo_root / "public" / "data" / "map" / "bd-layers.json"

    if not geo_path.is_file():
        print(f"ERROR: Missing geometry file {geo_path}. Run build_bangladesh_map_data.py first.", file=sys.stderr)
        return 1

    geo = json.loads(geo_path.read_text(encoding="utf-8"))
    valid_district_ids = {d["id"] for d in geo["districts"]}
    assert len(valid_district_ids) == 64, f"Expected 64 districts, found {len(valid_district_ids)}"

    proj = geo["projection"]
    min_lon, max_lon = proj["minLon"], proj["maxLon"]
    min_lat, max_lat = proj["minLat"], proj["maxLat"]

    layers = build_layers(geo)

    # Validation checks
    expected_layer_ids = [lid for cat in CATEGORIES for lid in cat["layerIds"]]
    actual_layer_ids = [l["id"] for l in layers]
    assert len(CATEGORIES) == 5, f"Expected 5 categories, got {len(CATEGORIES)}"
    assert len(layers) == 20, f"Expected 20 layers, got {len(layers)}"
    assert actual_layer_ids == expected_layer_ids, f"Layer ID mismatch: {actual_layer_ids} vs {expected_layer_ids}"

    total_markers = 0
    for layer in layers:
        dv = layer["districtValues"]
        assert set(dv.keys()) == valid_district_ids, f"Layer {layer['id']} missing/extra districtValues!"
        for m in layer["markers"]:
            total_markers += 1
            lon, lat = m["lon"], m["lat"]
            assert min_lon <= lon <= max_lon, f"Marker {m['id']} lon out of bounds: {lon}"
            assert min_lat <= lat <= max_lat, f"Marker {m['id']} lat out of bounds: {lat}"
            if m.get("districtId"):
                assert m["districtId"] in valid_district_ids, f"Bad districtId on marker {m['id']}: {m['districtId']}"
        if "eras" in layer:
            assert len(layer["eras"]) >= 5, f"Expected >=5 eras on {layer['id']}"
            marker_ids = {m["id"] for m in layer["markers"]}
            for era in layer["eras"]:
                assert set(era["districtGroups"].keys()) == valid_district_ids, f"Era {era['id']} missing districts!"
                for cmid in era["capitalMarkerIds"]:
                    assert cmid in marker_ids, f"Era {era['id']} references unknown marker {cmid}"

    # Validate overlays
    assert len(RIVERS) >= 12, f"Expected >= 12 rivers, got {len(RIVERS)}"
    for r in RIVERS:
        for lon, lat in r["points"]:
            assert min_lon <= lon <= max_lon and min_lat <= lat <= max_lat, f"River {r['id']} point out of bounds: {(lon, lat)}"

    assert len(BORDERS) == 3, "Expected 3 border segments"
    assert len(INDIA_BORDER_DISTRICTS) == 30, f"Expected 30 India border districts, got {len(INDIA_BORDER_DISTRICTS)}"
    assert len(MYANMAR_BORDER_DISTRICTS) == 3, f"Expected 3 Myanmar border districts"
    for b in BORDERS:
        for did in b["districtIds"]:
            assert did in valid_district_ids, f"Border {b['id']} has invalid districtId: {did}"

    assert len(PORT_MARKERS) >= 15, f"Expected >= 15 port markers, got {len(PORT_MARKERS)}"
    assert len(SECTOR_MARKERS) == 11, f"Expected 11 sector markers, got {len(SECTOR_MARKERS)}"

    # Validate quiz bank
    assert len(QUIZ_BANK) >= 45, f"Expected >= 45 quiz items, got {len(QUIZ_BANK)}"
    layer_id_set = set(actual_layer_ids)
    for q in QUIZ_BANK:
        assert q["recommendedLayerId"] in layer_id_set, f"Quiz {q['id']} invalid layer {q['recommendedLayerId']}"
        assert len(q["targetDistrictIds"]) >= 1, f"Quiz {q['id']} has empty targets"
        for did in q["targetDistrictIds"]:
            assert did in valid_district_ids, f"Quiz {q['id']} has invalid districtId {did}"

    payload = {
        "schemaVersion": 1,
        "categories": CATEGORIES,
        "layers": layers,
        "rivers": RIVERS,
        "borders": BORDERS,
        "portMarkers": PORT_MARKERS,
        "sectorMarkers": SECTOR_MARKERS,
        "quizBank": QUIZ_BANK,
    }

    out_path.parent.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    out_path.write_text(serialized, encoding="utf-8")
    size_kb = len(serialized.encode("utf-8")) / 1024.0

    print(
        f"SUCCESS: Wrote {out_path}\n"
        f"  Categories: {len(CATEGORIES)} | Layers: {len(layers)} | Layer Markers: {total_markers}\n"
        f"  Rivers: {len(RIVERS)} | Borders: {len(BORDERS)} | Ports/Mega: {len(PORT_MARKERS)} | Sectors: {len(SECTOR_MARKERS)}\n"
        f"  Quiz Bank: {len(QUIZ_BANK)} | Size: {size_kb:.1f} KB"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
