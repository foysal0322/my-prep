"""
Atomic / Individual BCS Preliminary Syllabus Sub-Topic Taxonomy (~170 individual topics
under all 14 subjects) + Hybrid Precision Regex & Local ONNX Dense Prototype Classifier.

Each question is classified strictly within its verified `subject_slug` using:
  1. High-precision Bangla+English regex patterns over (question + answer + explanation + shortcutFormula).
  2. Local ONNX `multilingual-e5-small` dense prototype cosine similarity fallback
     (reusing cached embeddings from `predictions/dense_index/e5_small_384.sqlite`).
"""

from __future__ import annotations

import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))


@dataclass(frozen=True)
class SubTopicSpec:
    sub_id: str
    subject_slug: str
    name: str
    patterns: tuple[str, ...]
    prototype: str


SUBTOPIC_SPECS: list[SubTopicSpec] = [
    # ===================== 1. BANGLA-LANGUAGE (বাংলা ভাষা) =====================
    SubTopicSpec("BL_SANDHI", "BANGLA-LANGUAGE", "সন্ধি",
        (r"সন্ধি", r"স্বরসন্ধি", r"ব্যঞ্জনসন্ধি", r"বিসর্গ\s*সন্ধি", r"নিপাতনে\s*সিদ্ধ\s*সন্ধি"),
        "বাংলা ব্যাকরণ সন্ধি বিচ্ছেদ স্বরসন্ধি ব্যঞ্জনসন্ধি বিসর্গ সন্ধি"),
    SubTopicSpec("BL_SAMAS", "BANGLA-LANGUAGE", "সমাস",
        (r"সমাস", r"ব্যাসবাক্য", r"বহুব্রীহি", r"কর্মধারয়", r"তৎপুরুষ", r"দ্বন্দ্ব\s*সমাস", r"অব্যয়ীভাব", r"দ্বিগু", r"প্রাদি", r"নিত্য\s*সমাস"),
        "বাংলা ব্যাকরণ সমাস ব্যাসবাক্য বহুব্রীহি কর্মধারয় তৎপুরুষ দ্বন্দ্ব অব্যয়ীভাব"),
    SubTopicSpec("BL_KARAK", "BANGLA-LANGUAGE", "কারক ও বিভক্তি",
        (r"কারক", r"বিভক্তি", r"কর্তৃকারক", r"কর্মকারক", r"করণ\s*কারক", r"সম্প্রদান", r"অপাদান", r"অধিকরণ"),
        "কারক ও বিভক্তি কর্তৃকারক কর্মকারক করণ সম্প্রদান অপাদান অধিকরণ"),
    SubTopicSpec("BL_PRATYAY", "BANGLA-LANGUAGE", "প্রকৃতি ও প্রত্যয়",
        (r"প্রত্যয়", r"প্রকৃতি[-\s]*প্রত্যয়", r"কৃৎ\s*প্রত্যয়", r"তদ্ধিত", r"ধাতু"),
        "প্রকৃতি ও প্রত্যয় কৃৎ প্রত্যয় তদ্ধিত প্রত্যয় ধাতু"),
    SubTopicSpec("BL_UPASARGA", "BANGLA-LANGUAGE", "উপসর্গ",
        (r"উপসর্গ", r"তৎসম\s*উপসর্গ", r"খাঁটি\s*বাংলা\s*উপসর্গ", r"বিদেশি\s*উপসর্গ"),
        "বাংলা উপসর্গ তৎসম উপসর্গ বিদেশি উপসর্গ"),
    SubTopicSpec("BL_BAGDHARA", "BANGLA-LANGUAGE", "বাগধারা ও প্রবাদ",
        (r"বাগধারা", r"প্রবাদ", r"প্রবচন", r"অর্থ\s*কী.*[\u0980-\u09FF]{2,}\s+[\u0980-\u09FF]{2,}"),
        "বাংলা বাগধারা প্রবাদ প্রবচন বিশিষ্ট অর্থ"),
    SubTopicSpec("BL_SOMARTHOK", "BANGLA-LANGUAGE", "সমার্থক শব্দ",
        (r"সমার্থক", r"প্রতিশব্দ", r"পर्याয়", r"পর্যায়বাচক"),
        "সমার্থক শব্দ প্রতিশব্দ একই অর্থবোধক বাংলা শব্দ"),
    SubTopicSpec("BL_BIPORIT", "BANGLA-LANGUAGE", "বিপরীত শব্দ",
        (r"বিপরীত", r"বিপরীতার্থক"),
        "বিপরীত শব্দ বিপরীতার্থক বাংলা শব্দ"),
    SubTopicSpec("BL_EKKOTHAY", "BANGLA-LANGUAGE", "এক কথায় প্রকাশ",
        (r"এক\s*কথায়", r"বাক্য\s*সংকোচন", r"একপদীকরণ", r"যাহা\s+", r"যার\s+.*নেই", r"যে\s+.*করে"),
        "এক কথায় প্রকাশ বাক্য সংকোচন একপদীকরণ"),
    SubTopicSpec("BL_BANAN", "BANGLA-LANGUAGE", "বানান শুদ্ধি",
        (r"বানান", r"শুদ্ধ\s*বানান", r"অশুদ্ধ\s*বানান", r"বানানটি\s*শুদ্ধ", r"সঠিক\s*বানান"),
        "বাংলা বানান শুদ্ধি সঠিক বানান অশুদ্ধ বানান"),
    SubTopicSpec("BL_BAKKA_SHUDDHI", "BANGLA-LANGUAGE", "বাক্য শুদ্ধি ও প্রয়োগ",
        (r"বাক্যটি\s*শুদ্ধ", r"শুদ্ধ\s*বাক্য", r"অশুদ্ধ\s*বাক্য", r"প্রয়োগ[-\s]*অপপ্রয়োগ", r"বাহুল্য\s*দোষ", r"গুরুচণ্ডালী"),
        "বাক্য শুদ্ধি প্রয়োগ অপপ্রয়োগ বাহুল্য দোষ গুরুচণ্ডালী"),
    SubTopicSpec("BL_NATWA_SATWA", "BANGLA-LANGUAGE", "ণ-ত্ব ও ষ-ত্ব বিধান",
        (r"ণ-?ত্ব", r"ষ-?ত্ব", r"মূর্ধন্য\s*ণ", r"মূর্ধন্য\s*ষ"),
        "ণ-ত্ব বিধান ষ-ত্ব বিধান মূর্ধন্য ণ ও ষ ব্যবহারের নিয়ম"),
    SubTopicSpec("BL_DHWANI_PORIBORTON", "BANGLA-LANGUAGE", "ধ্বনি পরিবর্তন",
        (r"ধ্বনি\s*পরিবর্তন", r"স্বরাগম", r"অপিনিহিতি", r"অভিশ্রুতি", r"সমীভবন", r"বিষমীভবন", r"ধ্বনি\s*বিপর্যয়", r"স্বরসঙ্গতি", r"সম্প্রকর্ষ", r"বিপ্রকর্ষ", r"স্বরভক্তি"),
        "ধ্বনি পরিবর্তন স্বরাগম অপিনিহিতি অভিশ্রুতি সমীভবন স্বরসঙ্গতি ধ্বনি বিপর্যয়"),
    SubTopicSpec("BL_DHWANI_BORNO", "BANGLA-LANGUAGE", "ধ্বনি, বর্ণ ও উচ্চারণ",
        (r"ধ্বনি", r"বর্ণ", r"স্বরবর্ণ", r"ব্যঞ্জনবর্ণ", r"মাত্রা", r"অঘোষ", r"ঘোষ", r"মহাপ্রাণ", r"অল্পপ্রাণ", r"উষ্ম", r"তালব্য", r"ওষ্ঠ্য", r"কণ্ঠ্য", r"দন্ত্য", r"মূর্ধন্য", r"নাসিক্য", r"উচ্চারণ", r"যৌগিক\s*স্বর", r"ফলা", r"কার"),
        "ধ্বনি বর্ণ স্বরবর্ণ ব্যঞ্জনবর্ণ উচ্চারণ স্থান ঘোষ অঘোষ অল্পপ্রাণ মহাপ্রাণ"),
    SubTopicSpec("BL_PARIVASHIK", "BANGLA-LANGUAGE", "পারিভাষিক শব্দ",
        (r"পারিভাষিক", r"পরিভাষা", r"[A-Za-z]{4,}.*অর্থ", r"বাংলা\s*পরিভাষা"),
        "ইংরেজি থেকে বাংলা পারিভাষিক শব্দ ও অনুবাদ"),
    SubTopicSpec("BL_SHABDO_UTSO", "BANGLA-LANGUAGE", "শব্দভাণ্ডার (তৎসম/দেশি/বিদেশি)",
        (r"তৎসম", r"অর্ধ[-\s]*তৎসম", r"তদ্ভব", r"দেশি\s*শব্দ", r"বিদেশি\s*শব্দ", r"আরবি", r"ফারসি", r"পর্তুগিজ", r"তুর্কি", r"ফরাসি", r"জাপানি", r"চীনা", r"গুজরাটি", r"হিন্দি", r"মিশ্র\s*শব্দ", r"রুঢ়ি", r"যোগরূঢ়", r"যৌগিক\s*শব্দ", r"দ্বিরুক্ত", r"অনুকার", r"ধ্বন্যাত্মক"),
        "শব্দভাণ্ডার উৎস ও গঠন তৎসম তদ্ভব দেশি বিদেশি আরবি ফারসি পর্তুগিজ রূঢ়ি যোগরূঢ় দ্বিরুক্ত"),
    SubTopicSpec("BL_PAD", "BANGLA-LANGUAGE", "পদ প্রকরণ",
        (r"পদ\s*প্রকরণ", r"কোন\s*পদ", r"বিশেষ্য", r"বিশেষণ", r"সর্বনাম", r"অব্যয়", r"ক্রিয়াপদ", r"ক্রিয়া\s*বিশেষণ", r"সমাপিকা", r"অসমাপিকা", r"অনুসর্গ", r"যোজক", r"আবেগ\s*শব্দ"),
        "পদ প্রকরণ বিশেষ্য বিশেষণ সর্বনাম অব্যয় ক্রিয়া অনুসর্গ"),
    SubTopicSpec("BL_BOCHON_LINGO", "BANGLA-LANGUAGE", "বচন ও লিঙ্গ",
        (r"বচন", r"বহুবচন", r"একবচন", r"লিঙ্গ", r"স্ত্রীবাচক", r"পুরুষবাচক", r"নিত্য\s*স্ত্রী"),
        "বাংলা বচন একবচন বহুবচন লিঙ্গ পুরুষবাচক স্ত্রীবাচক"),
    SubTopicSpec("BL_BAKKA_PROKORON", "BANGLA-LANGUAGE", "বাক্য প্রকরণ",
        (r"সরল\s*বাক্য", r"জটিল\s*বাক্য", r"মিশ্র\s*বাক্য", r"যৌগিক\s*বাক্য", r"আকাঙ্ক্ষা", r"আসত্তি", r"যোগ্যতা", r"উদ্দেশ্য", r"বিধেয়", r"বাক্যের\s*গুণ", r"বাক্যতত্ত্ব"),
        "বাক্য প্রকরণ সরল জটিল যৌগিক বাক্য আকাঙ্ক্ষা আসত্তি যোগ্যতা"),
    SubTopicSpec("BL_BACHYO_UKTI", "BANGLA-LANGUAGE", "বাচ্য, উক্তি ও ক্রিয়ার কাল",
        (r"বাচ্য", r"কর্তৃবাচ্য", r"কর্মবাচ্য", r"ভাববাচ্য", r"উক্তি", r"প্রত্যক্ষ\s*উক্তি", r"পরোক্ষ\s*উক্তি", r"ক্রিয়ার\s*কাল", r"পুরাঘটিত", r"নিত্যবৃত্ত", r"সাধু.*চলিত", r"চলিত.*সাধু"),
        "বাচ্য কর্তৃবাচ্য কর্মবাচ্য ভাববাচ্য উক্তি পরিবর্তন সাধু ও চলিত রীতি ক্রিয়ার কাল"),
    SubTopicSpec("BL_BIRAMCHINHO", "BANGLA-LANGUAGE", "বিরাম ও যতিচিহ্ন",
        (r"বিরাম\s*চিহ্ন", r"যতি\s*চিহ্ন", r"ছেদ\s*চিহ্ন", r"সেমিকোলন", r"কোলন", r"কমা", r"ড্যাশ", r"হাইফেন", r"উদ্ধরণ\s*চিহ্ন"),
        "বিরাম চিহ্ন যতি চিহ্ন কমা সেমিকোলন কোলন ড্যাশ হাইফেন"),

    # ===================== 2. BANGLA-LITERATURE (বাংলা সাহিত্য) =====================
    SubTopicSpec("BLIT_PRACHIN", "BANGLA-LITERATURE", "প্রাচীন যুগ (চর্যাপদ)",
        (r"চর্যাপদ", r"চর্যাচর্য", r"হরপ্রসাদ\s*শাস্ত্রী", r"লুইপা", r"কাহ্নপা", r"ভুসুকুপা", r"শবরপা", r"ডোম্বীপা", r"সন্ধ্যা\s*ভাষা", r"প্রাচীন\s*যুগ", r"ডাক\s*ও\s*খনার"),
        "প্রাচীন যুগ চর্যাপদ হরপ্রসাদ শাস্ত্রী লুইপা কাহ্নপা নেপাল রাজদরবার"),
    SubTopicSpec("BLIT_SHREEKRISHNA_BAISHNAB", "BANGLA-LITERATURE", "শ্রীকৃষ্ণকীর্তন ও বৈষ্ণব পদাবলি",
        (r"শ্রীকৃষ্ণকীর্তন", r"বড়ু\s*চণ্ডীদাস", r"বসন্তরঞ্জন", r"বৈষ্ণব\s*পদাবল", r"বিদ্যাপতি", r"চণ্ডীদাস", r"জ্ঞানদাস", r"গোবিন্দদাস", r"শ্রীচৈতন্য", r"ব্রজবুলি", r"শূন্যপুরাণ", r"রামাই\s*পণ্ডিত"),
        "শ্রীকৃষ্ণকীর্তন বড়ু চণ্ডীদাস বৈষ্ণব পদাবলি বিদ্যাপতি চৈতন্যদেব ব্রজবুলি"),
    SubTopicSpec("BLIT_MANGAL_ROMANTIC", "BANGLA-LITERATURE", "মঙ্গলকাব্য ও রোমান্টিক প্রণয়োপাখ্যান",
        (r"মঙ্গলকাব্য", r"মনসামঙ্গল", r"চণ্ডীমঙ্গল", r"অন্নদামঙ্গল", r"ভারতচন্দ্র", r"মুকুন্দরাম", r"বিজয়\s*গুপ্ত", r"আলাওল", r"পদ্মাবতী", r"শাহ\s*মুহাম্মদ\s*সগীর", r"ইউসুফ[-\s]*জোলেখা", r"দৌলত\s*কাজী", r"সতীময়না", r"রোসাঙ্গ", r"আরাকান", r"কৃত্তিবাস", r"কাশীরাম", r"মালাধর\s*বসু", r"মর্সিয়া", r"জঙ্গনামা"),
        "মঙ্গলকাব্য ভারতচন্দ্র মুকুন্দরাম আলাওল পদ্মাবতী ইউসুফ জোলেখা রোসাঙ্গ রাজসভা অনুবাদ সাহিত্য"),
    SubTopicSpec("BLIT_LOK_PUTHI", "BANGLA-LITERATURE", "লোকসাহিত্য, গীতিকা ও পুঁথি",
        (r"লোকসাহিত্য", r"মৈমনসিংহ\s*গীতিকা", r"পূর্ববঙ্গ\s*গীতিকা", r"দীনেশচন্দ্র\s*সেন", r"চন্দ্রকুমার\s*দে", r"পুঁথি", r"দোভাষী", r"ফকির\s*গরীবুল্লাহ", r"সৈয়দ\s*হামজা", r"কবিওয়ালা", r"কবিগান", r"টপ্পা", r"পালাগান", r"মহুয়া", r"মলুয়া", r"বাউল", r"লালন"),
        "লোকসাহিত্য মৈমনসিংহ গীতিকা পুঁথি সাহিত্য দোভাষী কবিগান লালন ফকির"),
    SubTopicSpec("BLIT_FORT_VIDYASAGAR", "BANGLA-LITERATURE", "ফোর্ট উইলিয়াম ও বিদ্যাসাগর",
        (r"ফোর্ট\s*উইলিয়াম", r"উইলিয়াম\s*কেরি", r"মৃত্যুঞ্জয়", r"রামরাম\s*বসু", r"ঈশ্বরচন্দ্র\s*বিদ্যাসাগর", r"বিদ্যাসাগর", r"বেতাল\s*পঞ্চবিংশতি", r"শকুন্তলা", r"ভ্রান্তিবিলাস", r"রামমোহন", r"প্যারীচাঁদ", r"আলালের\s*ঘরের", r"কালীপ্রসন্ন", r"হুতোম\s*প্যাঁচার", r"ঈশ্বরচন্দ্র\s*গুপ্ত", r"অক্ষয়কুমার", r"হ্যালহেড"),
        "ফোর্ট উইলিয়াম কলেজ উইলিয়াম কেরি ঈশ্বরচন্দ্র বিদ্যাসাগর রামমোহন প্যারীচাঁদ মিত্র বাংলা গদ্যের সূচনা"),
    SubTopicSpec("BLIT_MADHU_BANKIM_MIR", "BANGLA-LITERATURE", "মধুসূদন, বঙ্কিম ও মীর মশাররফ",
        (r"মধুসূদন", r"মেঘনাদবধ", r"শর্মিষ্ঠা", r"কৃষ্ণকুমারী", r"বীরাঙ্গনা", r"চতুর্দশপদী", r"তিলোত্তমা", r"বঙ্কিমচন্দ্র", r"দুর্গেশনন্দিনী", r"কপালকুণ্ডলা", r"বিষবৃক্ষ", r"কৃষ্ণকান্তের", r"আনন্দমঠ", r"মীর\s*মশাররফ", r"বিষাদ[-\s]*সিন্ধু", r"জমিদার\s*দর্পণ", r"দীনবন্ধু", r"নীলদর্পণ", r"বিহারীলাল", r"কায়কোবাদ", r"মহাশ্মশান"),
        "মাইকেল মধুসূদন দত্ত বঙ্কিমচন্দ্র চট্টোপাধ্যায় মীর মশাররফ হোসেন দীনবন্ধু মিত্র নীলদর্পণ কায়কোবাদ"),
    SubTopicSpec("BLIT_RABINDRA", "BANGLA-LITERATURE", "রবীন্দ্রনাথ ঠাকুর",
        (r"রবীন্দ্রনাথ", r"রবীন্দ্র", r"গীতাঞ্জলি", r"সোনার\s*তরী", r"শেষের\s*কবিতা", r"গোরা", r"চোখের\s*বালি", r"ঘরে\s*বাইরে", r"রক্তকরবী", r"ডাকঘর", r"বিসর্জন", r"চিত্রা", r"বলাকা", r"হৈমন্তী", r"অপরিচিতা", r"পোস্টমাস্টার", r"কাবুলিওয়ালা", r"ভানুসিংহ"),
        "রবীন্দ্রনাথ ঠাকুর গীতাঞ্জলি উপন্যাস ছোটগল্প কাব্যগ্রন্থ নাটক"),
    SubTopicSpec("BLIT_NAZRUL", "BANGLA-LITERATURE", "কাজী নজরুল ইসলাম",
        (r"নজরুল", r"অগ্নিবীণা", r"বিদ্রোহী", r"বিষের\s*বাঁশি", r"সঞ্চিতা", r"মৃত্যুক্ষুধা", r"কুহেলিকা", r"বাঁধনহারা", r"ব্যথার\s*দান", r"রিক্তের\s*বেদন", r"ধূমকেতু", r"লাঙ্গল", r"যুগবাণী", r"রাজবন্দীর\s*জবানবন্দী", r"ঝিলিমিলি", r"আলেয়া"),
        "কাজী নজরুল ইসলাম অগ্নিবীণা বিদ্রোহী কাব্য উপন্যাস নাটক পত্রিকা"),
    SubTopicSpec("BLIT_SHARAT_JASIM", "BANGLA-LITERATURE", "শরৎচন্দ্র, জসীমউদ্‌দীন ও বেগম রোকেয়া",
        (r"শরৎচন্দ্র", r"শ্রীকান্ত", r"দেবদাস", r"গৃহদাহ", r"পথের\s*দাবী", r"মহেশ", r"বিলাসী", r"জসীমউদ", r"নকশী\s*কাঁথার", r"সোজন\s*বাদিয়ার", r"কবর\s*কবিতা", r"বেগম\s*রোকেয়া", r"রোকেয়া\s*সাখাওয়াত", r"অবরোধবাসিনী", r"সুলতানার\s*স্বপ্ন", r"পদ্মরাগ", r"মতিচূর", r"প্রমথ\s*চৌধুরী", r"সবুজপত্র", r"বীরবল", r"সুকান্ত", r"ছাড়পত্র"),
        "শরৎচন্দ্র চট্টোপাধ্যায় জসীমউদ্‌দীন বেগম রোকেয়া প্রমথ চৌধুরী সুকান্ত ভট্টাচার্য"),
    SubTopicSpec("BLIT_JIBON_MANIK_BIBHUTI", "BANGLA-LITERATURE", "জীবনানন্দ, মানিক, বিভূতিভূষণ ও তারাশঙ্কর",
        (r"জীবনানন্দ", r"বনলতা\s*সেন", r"রূপসী\s*বাংলা", r"ধূসর\s*পাণ্ডুলিপি", r"মানিক\s*বন্দ্যোপাধ্যায়", r"পদ্মানদীর\s*মাঝি", r"পুতুলনাচের", r"বিভূতিভূষণ", r"পথের\s*পাঁচালী", r"আরণ্যক", r"অপরাজিত", r"তারাশঙ্কর", r"কবি\s*উপন্যাস", r"হাঁসুলী\s*বাঁকের", r"বুদ্ধদেব\s*বসু", r"সুধীন্দ্রনাথ", r"বিষ্ণু\s*দে", r"অমিয়\s*চক্রবর্তী", r"সত্যেন্দ্রনাথ", r"ফররুখ", r"সাত\s*সাগরের\s*মাঝি"),
        "জীবনানন্দ দাশ মানিক বন্দ্যোপাধ্যায় বিভূতিভূষণ তারাশঙ্কর পঞ্চপাণ্ডব ফররুখ আহমদ"),
    SubTopicSpec("BLIT_BD_AUTHORS", "BANGLA-LITERATURE", "বাংলাদেশের সাহিত্যিক",
        (r"সৈয়দ\s*ওয়ালীউল্লাহ", r"লালসালু", r"চাঁদের\s*অমাবস্যা", r"কাঁদো\s*নদী\s*কাঁদো", r"মুনীর\s*চৌধুরী", r"কবর\s*নাটক", r"রক্তাক্ত\s*প্রান্তর", r"শওকত\s*ওসমান", r"ক্রীতদাসের\s*হাসি", r"শামসুর\s*রাহমান", r"আল\s*মাহমুদ", r"সোনালী\s*কাবিন", r"সৈয়দ\s*শামসুল\s*হক", r"পায়ের\s*আওয়াজ", r"আখতারুজ্জামান\s*ইলিয়াস", r"চিলেকোঠার\s*সেপাই", r"খোয়াবনামা", r"হুমায়ূন\s*আহমেদ", r"হাসান\s*আজিজুল", r"শহীদুল্লা\s*কায়সার", r"সংশপ্তক", r"জহির\s*রায়হান", r"আরেক\s*ফাল্গুন", r"হাজার\s*বছর\s*ধরে", r"আহমদ\s*ছফা", r"সুফিয়া\s*কামাল", r"আলাউদ্দিন\s*আল\s*আজাদ", r"সেলিনা\s*হোসেন", r"সিকান্দার\s*আবু", r"আবু\s*জাফর\s*ওবায়দুল্লাহ", r"আবুল\s*ফজল", r"মোতাহের\s*হোসেন", r"মুহম্মদ\s*শহীদুল্লাহ", r"ড\.\s*মুহম্মদ", r"নির্মলেন্দু\s*গুণ", r"সৈয়দ\s*মুজতবা\s*আলী"),
        "বাংলাদেশের আধুনিক সাহিত্যিক ওয়ালীউল্লাহ মুনীর চৌধুরী শামসুর রাহমান আল মাহমুদ ইলিয়াস হুমায়ূন আহমেদ জহির রায়হান"),
    SubTopicSpec("BLIT_LIBERATION_LIT", "BANGLA-LITERATURE", "মুক্তিযুদ্ধ ও ভাষা আন্দোলনভিত্তিক সাহিত্য",
        (r"মুক্তিযুদ্ধভিত্তিক", r"মুক্তিযুদ্ধের\s*উপন্যাস", r"মুক্তিযুদ্ধের\s*নাটক", r"মুক্তিযুদ্ধের\s*কাব্য", r"একাত্তরের\s*দিনগুলি", r"জাহানারা\s*ইমাম", r"রাইফেল\s*রোটি\s*আওরাত", r"আনোয়ার\s*পাশা", r"জাহান্নাম\s*হইতে\s*বিদায়", r"আগুনের\s*পরশমণি", r"জোছনা\s*ও\s*জননীর", r"নেকড়ে\s*অরণ্য", r"হাঙর\s*নদী\s*গ্রেনেড", r"ভাষা\s*আন্দোলন.*উপন্যাস", r"ভাষা\s*আন্দোলন.*নাটক", r"ভাষা\s*আন্দোলন.*কবিতা", r"কাঁদতে\s*আসিনি"),
        "মুক্তিযুদ্ধভিত্তিক সাহিত্য একাত্তরের দিনগুলি রাইফেল রোটি আওরাত ভাষা আন্দোলন ভিত্তিক নাটক ও উপন্যাস"),
    SubTopicSpec("BLIT_PATRIKA", "BANGLA-LITERATURE", "পত্র-পত্রিকা ও সাময়িকী",
        (r"পত্রিকা", r"সাময়িকী", r"সম্পাদক", r"দিগদর্শন", r"সমাচার\s*দর্পণ", r"তত্ত্ববোধিনী", r"বঙ্গদর্শন", r"সওগাত", r"মোহাম্মদী", r"কল্লোল", r"শিখা\s*পত্রিকা", r"সংবাদ\s*প্রভাকর", r"গ্রামবার্তা", r"কোহিনূর", r"সমকাল"),
        "বাংলা সাহিত্যের পত্র-পত্রিকা সাময়িকী সম্পাদক দিগদর্শন সমাচার দর্পণ বঙ্গদর্শন তত্ত্ববোধিনী সওগাত কল্লোল"),
    SubTopicSpec("BLIT_CHODDONAM_QUOTES", "BANGLA-LITERATURE", "ছদ্মনাম, উপাধি ও পঙক্তি",
        (r"ছদ্মনাম", r"উপাধি", r"কবি\s*বলা\s*হয়", r"পঙক্তি", r"চরণ", r"উক্তিটি\s*কার", r"কার\s*রচিত\s*পঙক্তি", r"কোন\s*কবিতার\s*চরণ", r"কোন\s*উপন্যাসের\s*চরিত্র", r"চরিত্র.*কোন\s*উপন্যাস"),
        "বাংলা সাহিত্যিকদের ছদ্মনাম উপাধি বিখ্যাত পঙক্তি চরণ ও চরিত্র"),

    # ===================== 3. ENGLISH-LANGUAGE =====================
    SubTopicSpec("EL_PREPOSITION", "ENGLISH-LANGUAGE", "Prepositions",
        (r"\bpreposition", r"appropriate\s+preposition", r"fill\s+in.*(in|on|at|to|of|for|with|by|from|into|over|upon)\b"),
        "English grammar appropriate prepositions in on at by with for of to from"),
    SubTopicSpec("EL_PHRASAL_VERB", "ENGLISH-LANGUAGE", "Phrasal & Group Verbs",
        (r"phrasal\s+verb", r"group\s+verb", r"\b(put|give|break|bring|call|carry|come|cut|fall|get|go|hold|keep|look|make|pass|pull|run|set|stand|take|turn)\s+(up|down|out|in|off|on|over|away|back|into|through|after|for)\b"),
        "English phrasal verbs and group verbs meaning and usage"),
    SubTopicSpec("EL_IDIOMS", "ENGLISH-LANGUAGE", "Idioms, Phrases & Proverbs",
        (r"\bidiom", r"\bproverb", r"\bphrase\b.*mean", r"means\s*[-–:]", r"what\s+does.*mean", r"meaning\s+of\s+the\s+(idiom|phrase|expression)"),
        "English idioms phrases proverbs expressions and their meanings"),
    SubTopicSpec("EL_SYNONYM", "ENGLISH-LANGUAGE", "Synonyms",
        (r"\bsynonym", r"similar\s+in\s+meaning", r"closest\s+in\s+meaning", r"same\s+meaning"),
        "English vocabulary synonym similar meaning word"),
    SubTopicSpec("EL_ANTONYM", "ENGLISH-LANGUAGE", "Antonyms",
        (r"\bantonym", r"opposite\s+in\s+meaning", r"opposite\s+word"),
        "English vocabulary antonym opposite meaning word"),
    SubTopicSpec("EL_SPELLING", "ENGLISH-LANGUAGE", "Spelling",
        (r"correct\s+spelling", r"correctly\s+spelt", r"correctly\s+spelled", r"misspelled", r"spelling"),
        "English correct spelling misspelled word"),
    SubTopicSpec("EL_ONE_WORD", "ENGLISH-LANGUAGE", "One-Word Substitution & Analogy",
        (r"one\s+word", r"substitution", r"a\s+person\s+who", r"study\s+of", r"fear\s+of", r"phobia", r"analogy", r"\s:\s.*::"),
        "English one word substitution phobia study of analogy word relationship"),
    SubTopicSpec("EL_VOICE", "ENGLISH-LANGUAGE", "Voice (Active & Passive)",
        (r"\bpassive\b", r"\bactive\b.*voice", r"voice\s+change", r"passive\s+form", r"passive\s+voice"),
        "English grammar active and passive voice transformation"),
    SubTopicSpec("EL_NARRATION", "ENGLISH-LANGUAGE", "Narration (Direct & Indirect)",
        (r"indirect\s+(speech|form|narration)", r"direct\s+(speech|narration)", r"\bnarration\b", r"reported\s+speech"),
        "English grammar direct and indirect speech narration"),
    SubTopicSpec("EL_NOUN_DET", "ENGLISH-LANGUAGE", "Noun, Article & Determiner",
        (r"\bnoun\b", r"abstract\s+noun", r"collective\s+noun", r"material\s+noun", r"common\s+noun", r"proper\s+noun", r"uncountable", r"countable", r"\bdeterminer", r"\barticle\b"),
        "English parts of speech noun types countable uncountable article determiner"),
    SubTopicSpec("EL_PRONOUN", "ENGLISH-LANGUAGE", "Pronoun",
        (r"\bpronoun", r"reflexive", r"relative\s+pronoun", r"reciprocal", r"indefinite\s+pronoun", r"possessive"),
        "English grammar pronoun relative reflexive indefinite distributive"),
    SubTopicSpec("EL_ADJ_ADV", "ENGLISH-LANGUAGE", "Adjective, Adverb & Degree",
        (r"\badjective\b", r"\badverb\b", r"comparative", r"superlative", r"positive\s+degree", r"degree\s+of\s+comparison"),
        "English grammar adjective adverb comparative superlative degree"),
    SubTopicSpec("EL_VERB_NONFINITE", "ENGLISH-LANGUAGE", "Verb, Gerund, Participle & Infinitive",
        (r"\bgerund\b", r"\bparticiple\b", r"\binfinitive\b", r"transitive", r"intransitive", r"causative", r"linking\s+verb", r"modal\s+verb", r"auxiliary", r"verb\s+form\s+of"),
        "English grammar verb types gerund participle infinitive transitive causative"),
    SubTopicSpec("EL_NUMBER_GENDER", "ENGLISH-LANGUAGE", "Number & Gender",
        (r"\bplural\b", r"\bsingular\b", r"\bfeminine\b", r"\bmasculine\b", r"\bgender\b", r"common\s+gender"),
        "English grammar singular plural number masculine feminine gender"),
    SubTopicSpec("EL_TENSE_SVA", "ENGLISH-LANGUAGE", "Tense & Subject-Verb Agreement",
        (r"\btense\b", r"subject[-\s]*verb", r"right\s+form\s+of\s+verb", r"past\s+participle", r"present\s+perfect", r"past\s+perfect", r"future\s+perfect", r"sequence\s+of\s+tense"),
        "English grammar tense right form of verbs subject verb agreement"),
    SubTopicSpec("EL_CONDITIONALS", "ENGLISH-LANGUAGE", "Conditionals & Subjunctive",
        (r"conditional", r"subjunctive", r"\bhad\s+i\b", r"\bwere\s+i\b", r"would\s+have\s+\w+ed", r"\bunless\b", r"provided\s+that"),
        "English grammar conditionals if clause zero first second third subjunctive"),
    SubTopicSpec("EL_CLAUSES_TRANS", "ENGLISH-LANGUAGE", "Clauses & Sentence Transformation",
        (r"\bclause\b", r"noun\s+clause", r"adjective\s+clause", r"adverbial\s+clause", r"complex\s+sentence", r"compound\s+sentence", r"simple\s+sentence", r"transformation", r"affirmative", r"interrogative", r"exclamatory", r"\bconjunction\b", r"inversion", r"parallelism"),
        "English grammar noun adjective adverb clause simple complex compound sentence transformation"),
    SubTopicSpec("EL_CORRECTION", "ENGLISH-LANGUAGE", "Sentence Correction & Usage",
        (r"which\s+sentence\s+is\s+correct", r"correct\s+sentence", r"grammatically\s+correct", r"find\s+the\s+error", r"incorrect\s+sentence", r"pinpoint\s+the\s+error", r"dangling\s+modifier", r"redundancy"),
        "English sentence correction grammatical error spotting usage"),

    # ===================== 4. ENGLISH-LITERATURE =====================
    SubTopicSpec("ELIT_SHAKES", "ENGLISH-LITERATURE", "William Shakespeare",
        (r"shakespeare", r"hamlet", r"macbeth", r"othello", r"king\s+lear", r"tempest", r"merchant\s+of\s+venice", r"julius\s+caesar", r"romeo\s+and\s+juliet", r"twelfth\s+night", r"as\s+you\s+like\s+it", r"measure\s+for\s+measure", r"midsummer", r"shylock", r"iago", r"caliban", r"portia"),
        "William Shakespeare plays tragedies comedies sonnets characters quotations"),
    SubTopicSpec("ELIT_OLD_MID", "ENGLISH-LITERATURE", "Old & Middle English Period",
        (r"beowulf", r"chaucer", r"canterbury\s+tales", r"caedmon", r"cynewulf", r"langland", r"wycliffe", r"malory", r"old\s+english", r"middle\s+english", r"anglo[-\s]*saxon"),
        "Old English Anglo-Saxon Beowulf Middle English Geoffrey Chaucer Canterbury Tales"),
    SubTopicSpec("ELIT_RENAISS", "ENGLISH-LITERATURE", "Renaissance & Elizabethan Period",
        (r"marlowe", r"doctor\s+faustus", r"spenser", r"faerie\s+queene", r"francis\s+bacon", r"ben\s+jonson", r"volpone", r"john\s+donne", r"metaphysical", r"john\s+milton", r"paradise\s+lost", r"lycidas", r"andrew\s+marvell", r"george\s+herbert", r"thomas\s+kyd", r"webster", r"renaissance", r"elizabethan", r"jacobean", r"university\s+wits"),
        "Renaissance Elizabethan Jacobean Christopher Marlowe Spenser Bacon Ben Jonson John Donne John Milton"),
    SubTopicSpec("ELIT_NEOCLASS", "ENGLISH-LITERATURE", "Neoclassical & Augustan Period",
        (r"dryden", r"alexander\s+pope", r"rape\s+of\s+the\s+lock", r"jonathan\s+swift", r"gulliver", r"defoe", r"robinson\s+crusoe", r"henry\s+fielding", r"tom\s+jones", r"samuel\s+johnson", r"thomas\s+gray", r"elegy\s+written", r"goldsmith", r"congreve", r"addison", r"richard\s+steele", r"restoration", r"augustan", r"neoclassical"),
        "Neoclassical Restoration Augustan John Dryden Alexander Pope Jonathan Swift Defoe Fielding Samuel Johnson"),
    SubTopicSpec("ELIT_ROMANTIC_P", "ENGLISH-LITERATURE", "Romantic Period (1798–1832)",
        (r"wordsworth", r"lyrical\s+ballads", r"daffodils", r"tintern\s+abbey", r"coleridge", r"ancient\s+mariner", r"kubla\s+khan", r"william\s+blake", r"shelley", r"west\s+wind", r"ozymandias", r"john\s+keats", r"nightingale", r"grecian\s+urn", r"lord\s+byron", r"don\s+juan", r"jane\s+austen", r"pride\s+and\s+prejudice", r"walter\s+scott", r"charles\s+lamb", r"romantic\s+period"),
        "Romantic period Wordsworth Coleridge Blake Shelley Keats Byron Jane Austen"),
    SubTopicSpec("ELIT_VICTORIAN_P", "ENGLISH-LITERATURE", "Victorian Period (1832–1901)",
        (r"tennyson", r"ulysses", r"in\s+memoriam", r"robert\s+browning", r"dramatic\s+monologue", r"dickens", r"great\s+expectations", r"oliver\s+twist", r"tale\s+of\s+two\s+cities", r"david\s+copperfield", r"thomas\s+hardy", r"tess\s+of", r"return\s+of\s+the\s+native", r"matthew\s+arnold", r"dover\s+beach", r"bronte", r"jane\s+eyre", r"wuthering\s+heights", r"george\s+eliot", r"silas\s+marner", r"oscar\s+wilde", r"thackeray", r"vanity\s+fair", r"victorian"),
        "Victorian period Tennyson Browning Charles Dickens Thomas Hardy Arnold Bronte George Eliot Oscar Wilde"),
    SubTopicSpec("ELIT_MODERN_P", "ENGLISH-LITERATURE", "Modern & Postmodern Period",
        (r"g\.?\s*b\.?\s*shaw", r"bernard\s+shaw", r"arms\s+and\s+the\s+man", r"man\s+and\s+superman", r"w\.?\s*b\.?\s*yeats", r"second\s+coming", r"t\.?\s*s\.?\s*eliot", r"waste\s+land", r"james\s+joyce", r"virginia\s+woolf", r"orwell", r"animal\s+farm", r"1984", r"d\.?\s*h\.?\s*lawrence", r"sons\s+and\s+lovers", r"e\.?\s*m\.?\s*forster", r"passage\s+to\s+india", r"samuel\s+beckett", r"waiting\s+for\s+godot", r"joseph\s+conrad", r"heart\s+of\s+darkness", r"kipling", r"w\.?\s*h\.?\s*auden", r"golding", r"lord\s+of\s+the\s+flies", r"somerset\s+maugham", r"harold\s+pinter", r"bertrand\s+russell"),
        "Modern Postmodern English literature G.B. Shaw Yeats T.S. Eliot James Joyce Virginia Woolf Orwell Forster Beckett"),
    SubTopicSpec("ELIT_AMERICAN_WORLD", "ENGLISH-LITERATURE", "American & World Literature",
        (r"hemingway", r"old\s+man\s+and\s+the\s+sea", r"farewell\s+to\s+arms", r"robert\s+frost", r"stopping\s+by\s+woods", r"mark\s+twain", r"huckleberry", r"faulkner", r"walt\s+whitman", r"emily\s+dickinson", r"edgar\s+allan\s+poe", r"arthur\s+miller", r"o\.?\s*henry", r"gift\s+of\s+the\s+magi", r"fitzgerald", r"great\s+gatsby", r"steinbeck", r"tolstoy", r"war\s+and\s+peace", r"dostoevsky", r"homer", r"iliad", r"odyssey", r"sophocles", r"oedipus", r"dante", r"goethe", r"victor\s+hugo", r"chinua\s+achebe", r"gabriel\s+garcia", r"toni\s+morrison", r"american"),
        "American and World Literature Hemingway Robert Frost Mark Twain Whitman Poe Tolstoy Homer Sophocles"),
    SubTopicSpec("ELIT_TERMS", "ENGLISH-LITERATURE", "Literary Terms & Figures of Speech",
        (r"\bsimile\b", r"\bmetaphor\b", r"\bsonnet\b", r"\belegy\b", r"\birony\b", r"\bsatire\b", r"\boxymoron\b", r"\balliteration\b", r"\bhyperbole\b", r"\bpersonification\b", r"\bclimax\b", r"\bprotagonist\b", r"\bballad\b", r"\bepic\b", r"\bblank\s+verse\b", r"\bmeter\b", r"\bparadox\b", r"\ballegory\b", r"\ballusion\b", r"\bcomedy\b", r"\btragedy\b", r"\bfigure\s+of\s+speech", r"\bliterary\s+term", r"\blimerick\b", r"\bhaiku\b", r"\bode\b", r"\bsoliloquy\b", r"\bmonologue\b", r"\bcatastrophe\b", r"\bhamartia\b", r"\bcatharsis\b", r"\beuphemism\b"),
        "Literary terms figures of speech simile metaphor sonnet elegy irony satire oxymoron ballad epic blank verse"),

    # ===================== 5. BANGLADESH-AFFAIRS (বাংলাদেশ বিষয়াবলি) =====================
    SubTopicSpec("BD_HIST_ANCIENT", "BANGLADESH-AFFAIRS", "প্রাচীন ও মধ্যযুগের ইতিহাস",
        (r"জনপদ", r"পুণ্ড্র", r"বঙ্গ\s*জনপদ", r"সমতট", r"হরিকেল", r"গৌড়", r"শশাঙ্ক", r"পাল\s*বংশ", r"গোপাল", r"ধর্মপাল", r"মহীপাল", r"সেন\s*বংশ", r"লক্ষ্মণ\s*সেন", r"বখতিয়ার\s*খলজি", r"সুলতানি", r"ইলিয়াস\s*শাহ", r"হুসেন\s*শাহ", r"মুঘল", r"সম্রাট\s*আকবর", r"শায়েস্তা\s*খান", r"সুবেদার", r"ইসলাম\s*খান", r"বারো\s*ভূঁইয়া", r"ঈসা\s*খাঁ", r"ময়নামতি", r"মহাস্থানগড়", r"পাহাড়পুর", r"সোমপুর", r"উয়ারী[-\s]*বটেশ্বর", r"ইবনে\s*বতুতা", r"হিউয়েন\s*সাং", r"ফা[-\s]*হিয়েন"),
        "বাংলাদেশের প্রাচীন ও মধ্যযুগের ইতিহাস জনপদ পাল সেন সুলতানি মুঘল আমল মহাস্থানগড় পাহাড়পুর"),
    SubTopicSpec("BD_HIST_BRITISH", "BANGLADESH-AFFAIRS", "ব্রিটিশ আমল ও ১৯৪৭",
        (r"পলাশী", r"সিরাজউদ্দৌলা", r"১৭৫৭", r"ইস্ট\s*ইন্ডিয়া", r"চিরস্থায়ী\s*বন্দোবস্ত", r"লর্ড\s*কর্নওয়ালিস", r"বঙ্গভঙ্গ", r"১৯০৫", r"মুসলিম\s*লীগ", r"১৯০৬", r"তিতুমীর", r"ফরায়েজী", r"হাজী\s*শরীয়তুল্লাহ", r"ফকির\s*সন্ন্যাসী", r"সিপাহী\s*বিদ্রোহ", r"১৮৫৭", r"সূর্য\s*সেন", r"প্রীতিলতা", r"লাহোর\s*প্রস্তাব", r"১৯৪০", r"দ্বিজাতি", r"ব্রিটিশ", r"১৯৪৭", r"দেশভাগ", r"মাউন্টব্যাটেন"),
        "ব্রিটিশ আমল পলাশীর যুদ্ধ চিরস্থায়ী বন্দোবস্ত বঙ্গভঙ্গ সিপাহী বিদ্রোহ লাহোর প্রস্তাব ১৯৪৭"),
    SubTopicSpec("BD_HIST_52_70", "BANGLA-LANGUAGE" if False else "BANGLADESH-AFFAIRS", "ভাষা আন্দোলন থেকে ১৯৭০",
        (r"ভাষা\s*আন্দোলন", r"২১\s*ফেব্রুয়ারি", r"একুশে\s*ফেব্রুয়ারি", r"১৯৫২", r"তমদ্দুন\s*মজলিস", r"শহীদ\s*মিনার", r"যুক্তফ্রন্ট", r"১৯৫৪", r"২১\s*দফা", r"ছয়\s*দফা", r"৬\s*দফা", r"১৯৬৬", r"আগরতলা", r"গণঅভ্যুত্থান", r"১৯৬৯", r"আসাদ", r"মতিউর", r"সার্জেন্ট\s*জহুরুল", r"১৯৭০.*নির্বাচন", r"এলএফও"),
        "১৯৫২ ভাষা আন্দোলন ১৯৫৪ যুক্তফ্রন্ট ১৯৬৬ ছয় দফা আগরতলা ষড়যন্ত্র মামলা ১৯৬৯ গণঅভ্যুত্থান ১৯৭০ নির্বাচন"),
    SubTopicSpec("BD_LIBERATION_71", "BANGLADESH-AFFAIRS", "মহান মুক্তিযুদ্ধ (১৯৭১)",
        (r"মুক্তিযুদ্ধ", r"১৯৭১", r"৭\s*মার্চ", r"সাতই\s*মার্চ", r"২৫\s*মার্চ", r"২৬\s*মার্চ", r"অপারেশন\s*সার্চলাইট", r"মুজিবনগর", r"১০\s*এপ্রিল", r"১৭\s*এপ্রিল", r"বৈদ্যনাথতলা", r"সেক্টর", r"বীরশ্রেষ্ঠ", r"বীর\s*উত্তম", r"বীর\s*বিক্রম", r"বীর\s*প্রতীক", r"১৬\s*ডিসেম্বর", r"আত্মসমর্পণ", r"নিয়াজী", r"স্বীকৃতি", r"মুক্তিবাহিনী", r"সাইমন\s*ড্রিং", r"জর্জ\s*হ্যারিসন", r"কনসার্ট\s*ফর\s*বাংলাদেশ", r"বুদ্ধিজীবী\s*দিবস", r"স্বাধীনতা\s*দিবস", r"বিজয়\s*দিবস"),
        "মহান মুক্তিযুদ্ধ ১৯৭১ ৭ মার্চ মুজিবনগর সরকার সেক্টর বীরশ্রেষ্ঠ ১৬ ডিসেম্বর স্বীকৃতি"),
    SubTopicSpec("BD_CONSTITUTION_T", "BANGLADESH-AFFAIRS", "বাংলাদেশের সংবিধান",
        (r"সংবিধান", r"অনুচ্ছেদ", r"তফসিল", r"সংশোধনী", r"মৌলিক\s*অধিকার", r"রাষ্ট্রপরিচালনার\s*মূলনীতি", r"ন্যায়পাল", r"জরুরি\s*অবস্থা", r"অধ্যাদেশ", r"৪\s*নভেম্বর", r"১৬\s*ডিসেম্বর\s*১৯৭২"),
        "বাংলাদেশের সংবিধান অনুচ্ছেদ ভাগ তফসিল সংশোধনী মৌলিক অধিকার মূলনীতি"),
    SubTopicSpec("BD_GOVT_PARL", "BANGLADESH-AFFAIRS", "সরকার, সংসদ ও বিচারব্যবস্থা",
        (r"জাতীয়\s*সংসদ", r"স্পিকার", r"প্রধানমন্ত্রী", r"রাষ্ট্রপতি", r"মন্ত্রিপরিষদ", r"নির্বাচন\s*কমিশন", r"পিএসসি", r"সরকারি\s*কর্ম\s*কমিশন", r"সুপ্রিম\s*কোর্ট", r"হাইকোর্ট", r"আপিল\s*বিভাগ", r"প্রধান\s*বিচারপতি", r"অ্যাটর্নি\s*জেনারেল", r"স্থানীয়\s*সরকার", r"ইউনিয়ন\s*পরিষদ", r"উপজেলা\s*পরিষদ", r"পৌরসভা", r"সিটি\s*কর্পোরেশন", r"জেলা\s*প্রশাসক", r"সচিবালয়", r"দুদক", r"আইনসভা"),
        "জাতীয় সংসদ রাষ্ট্রপতি প্রধানমন্ত্রী মন্ত্রিপরিষদ স্থানীয় সরকার বিচার বিভাগ সুপ্রিম কোর্ট প্রশাসন"),
    SubTopicSpec("BD_BUDGET_ECON", "BANGLADESH-AFFAIRS", "বাজেট, জিডিপি ও অর্থনীতি",
        (r"বাজেট", r"জিডিপি", r"GDP", r"জিএনপি", r"মাথাপিছু\s*আয়", r"রাজস্ব", r"মূসক", r"ভ্যাট", r"VAT", r"আয়কর", r"এনবিআর", r"NBR", r"পঞ্চবার্ষিক", r"পরিকল্পনা\s*কমিশন", r"বার্ষিক\s*উন্নয়ন", r"এডিপি", r"ADP", r"দারিদ্র্য", r"মূল্যস্ফীতি", r"এসডিজি", r"SDG", r"এলডিসি", r"LDC", r"মেগা\s*প্রকল্প", r"পদ্মা\s*সেতু", r"মেট্রোরেল", r"রূপপুর", r"কর্ণফুলী\s*টানেল", r"মাতারবাড়ী"),
        "বাংলাদেশের অর্থনীতি জাতীয় বাজেট জিডিপি রাজস্ব কর পঞ্চবার্ষিক পরিকল্পনা মেগা প্রকল্প এলডিসি"),
    SubTopicSpec("BD_BANK_TRADE", "BANGLADESH-AFFAIRS", "ব্যাংকিং, রেমিট্যান্স ও বাণিজ্য",
        (r"বাংলাদেশ\s*ব্যাংক", r"কেন্দ্রীয়\s*ব্যাংক", r"বাণিজ্যিক\s*ব্যাংক", r"মুদ্রানীতি", r"টাকা", r"নোট", r"রেমিট্যান্স", r"প্রবাসী\s*আয়", r"রপ্তানি", r"আমদানি", r"গার্মেন্টস", r"তৈরি\s*পোশাক", r"বৈদেশিক\s*মুদ্রা", r"ইপিজেড", r"EPZ", r"অর্থনৈতিক\s*অঞ্চল", r"শেয়ার\s*বাজার", r"ডিএসই", r"বিএসইসি", r"সমুদ্রবন্দর", r"চট্টগ্রাম\s*বন্দর", r"মোংলা", r"পায়রা", r"স্থলবন্দর", r"বেনাপোল", r"শিল্প\s*খাত", r"চামড়া", r"পাট\s*শিল্প"),
        "বাংলাদেশ ব্যাংক ব্যাংকিং মুদ্রানীতি রেমিট্যান্স আমদানি রপ্তানি তৈরি পোশাক ইপিজেড সমুদ্রবন্দর"),
    SubTopicSpec("BD_AGRI", "BANGLADESH-AFFAIRS", "কৃষি, ফসল ও মৎস্য সম্পদ",
        (r"কৃষি", r"ধান", r"ব্রি", r"BRRI", r"বিনা", r"BINA", r"বারি", r"BARI", r"উফশী", r"পাট", r"সোনালী\s*আঁশ", r"চা\s*বাগান", r"চা\s*গবেষণা", r"গম", r"ভুট্টা", r"তুলা", r"আম", r"রেশম", r"মৎস্য", r"ইলিশ", r"হালদা", r"চিংড়ি", r"সাদা\s*সোনা", r"প্রাণিসম্পদ", r"পোল্ট্রি", r"সেচ"),
        "বাংলাদেশের কৃষি ফসল ধান পাট চা কৃষি গবেষণা ইনস্টিটিউট মৎস্য ইলিশ প্রাণিসম্পদ"),
    SubTopicSpec("BD_MINERAL_FOREST", "BANGLADESH-AFFAIRS", "খনিজ, জ্বালানি ও বনজ সম্পদ",
        (r"গ্যাসক্ষেত্র", r"প্রাকৃতিক\s*গ্যাস", r"তিতাস", r"হরিপুর", r"বাখরাবাদ", r"বিবিয়ানা", r"কয়লা", r"বড়পুকুরিয়া", r"কঠিন\s*শিলা", r"মধ্যপাড়া", r"চীনা\s*মাটি", r"বিজয়পুর", r"খনিজ", r"তেলক্ষেত্র", r"বিদ্যুৎ", r"কাপ্তাই", r"সুন্দরবন", r"ম্যানগ্রোভ", r"বনাঞ্চল", r"ভাওয়াল", r"মধুপুর", r"লাউয়াছড়া", r"রামসার", r"টাঙ্গুয়ার"),
        "বাংলাদেশের খনিজ সম্পদ গ্যাসক্ষেত্র কয়লা কঠিন শিলা বিদ্যুৎ সুন্দরবন বনজ সম্পদ"),
    SubTopicSpec("BD_POP_ETHNIC", "BANGLADESH-AFFAIRS", "জনসংখ্যা ও ক্ষুদ্র নৃগোষ্ঠী",
        (r"জনসংখ্যা", r"আদমশুমারি", r"জনশুমারি", r"জনসংখ্যার\s*ঘনত্ব", r"সাক্ষরতা", r"গড়\s*আয়ু", r"নৃগোষ্ঠী", r"উপজাতি", r"চাকমা", r"মারমা", r"গারো", r"সাঁওতাল", r"মণিপুরী", r"খাসিয়া", r"ত্রিপুরা", r"রাখাইন", r"মুরং", r"বিজু", r"সাংগ্রাই", r"ওয়ানগালা", r"মাতৃতান্ত্রিক"),
        "বাংলাদেশের জনসংখ্যা জনশুমারি আদমশুমারি ক্ষুদ্র নৃগোষ্ঠী চাকমা গারো সাঁওতাল মারমা মণিপুরী"),
    SubTopicSpec("BD_CULTURE_SPORT", "BANGLADESH-AFFAIRS", "শিল্প-সংস্কৃতি, স্থাপত্য, পুরস্কার ও ক্রীড়া",
        (r"স্থাপত্য", r"জাতীয়\s*স্মৃতিসৌধ", r"শহীদ\s*মিনার.*স্থপতি", r"সংসদ\s*ভবন.*স্থপতি", r"লুই\s*আই\s*কান", r"মঈনুল\s*হোসেন", r"ভাস্কর্য", r"অপরাজেয়\s*বাংলা", r"সাবাশ\s*বাংলাদেশ", r"চিত্রশিল্পী", r"জয়নুল\s*আবেদিন", r"এস\s*এম\s*সুলতান", r"কামরুল\s*হাসান", r"চলচ্চিত্র", r"মুখ\s*ও\s*মুখোশ", r"সত্যজিৎ", r"একুশে\s*পদক", r"স্বাধীনতা\s*পুরস্কার", r"বাংলা\s*একাডেমি", r"ক্রিকেট", r"ফুটবল", r"কাবাডি", r"জাতীয়\s*প্রতীক", r"জাতীয়\s*পতাকা", r"জাতীয়\s*সংগীত", r"বৈশাখ", r"ইউনেস্কো.*ঐতিহ্য", r"জাদুঘর"),
        "বাংলাদেশের শিল্প সংস্কৃতি স্থাপত্য ভাস্কর্য চিত্রকলা চলচ্চিত্র একুশে পদক স্বাধীনতা পুরস্কার খেলাধুলা ক্রিকেট"),

    # ===================== 6. INTERNATIONAL-AFFAIRS (আন্তর্জাতিক বিষয়াবলি) =====================
    SubTopicSpec("INT_UN", "INTERNATIONAL-AFFAIRS", "জাতিসংঘ ও এর অঙ্গসংস্থা",
        (r"জাতিসংঘ", r"\bUN\b", r"নিরাপত্তা\s*পরিষদ", r"ভেটো", r"মহাসচিব", r"সাধারণ\s*পরিষদ", r"ICJ", r"আন্তর্জাতিক\s*আদালত", r"UNESCO", r"UNICEF", r"WHO", r"UNHCR", r"UNDP", r"FAO", r"ILO", r"IAEA", r"UNEP", r"শান্তিরক্ষা", r"স্যান\s*ফ্রান্সিসকো", r"১৯৪৫"),
        "জাতিসংঘ নিরাপত্তা পরিষদ মহাসচিব ICJ UNESCO UNICEF WHO UNHCR FAO ILO"),
    SubTopicSpec("INT_FIN_ORGS", "INTERNATIONAL-AFFAIRS", "আন্তর্জাতিক অর্থনৈতিক সংস্থা (WB/IMF/WTO)",
        (r"বিশ্বব্যাংক", r"World\s*Bank", r"\bIMF\b", r"\bWTO\b", r"ব্রেটন\s*উডস", r"\bADB\b", r"\bAIIB\b", r"\bIDB\b", r"\bIsDB\b", r"\bIBRD\b", r"\bIDA\b", r"\bIFC\b", r"আফ্রিকান\s*উন্নয়ন", r"নিউ\s*ডেভেলপমেন্ট", r"শুল্ক", r"বাণিজ্য\s*সংস্থা", r"\bGATT\b", r"\bSDR\b"),
        "বিশ্বব্যাংক IMF WTO ADB AIIB IsDB ব্রেটন উডস আন্তর্জাতিক অর্থনৈতিক সংস্থা"),
    SubTopicSpec("INT_REGIONAL", "INTERNATIONAL-AFFAIRS", "আঞ্চলিক জোট (SAARC, EU, ASEAN, OIC)",
        (r"সার্ক", r"SAARC", r"বিমসটেক", r"BIMSTEC", r"আসিয়ান", r"ASEAN", r"ওআইসি", r"OIC", r"ইউরোপীয়\s*ইউনিয়ন", r"\bEU\b", r"ব্রেক্সিট", r"শেনজেন", r"কমনওয়েলথ", r"Commonwealth", r"আরব\s*লীগ", r"আফ্রিকান\s*ইউনিয়ন", r"D-?8", r"সাবরেজিওনাল", r"আপে্ক", r"APEC", r"SCO", r"সাংহাই"),
        "আঞ্চলিক জোট SAARC BIMSTEC ASEAN OIC ইউরোপীয় ইউনিয়ন Commonwealth আরব লীগ আফ্রিকান ইউনিয়ন"),
    SubTopicSpec("INT_SECURITY_ALLIANCE", "INTERNATIONAL-AFFAIRS", "নিরাপত্তা ও বৈশ্বিক জোট (NATO, BRICS, G7, OPEC)",
        (r"ন্যাটো", r"NATO", r"ব্রিকস", r"BRICS", r"\bG-?7\b", r"\bG-?20\b", r"\bNAM\b", r"জোট\s*নিরপেক্ষ", r"ওপেক", r"OPEC", r"কোয়াড", r"QUAD", r"AUKUS", r"ওয়ারশ", r"অ্যামনেস্টি", r"রেডক্রস", r"ইন্টারপোল", r"ট্রান্সপারেন্সি", r"গ্রিনপিস"),
        "NATO BRICS G7 G20 NAM OPEC QUAD AUKUS ইন্টারপোল রেডক্রস অ্যামনেস্টি"),
    SubTopicSpec("INT_TREATIES", "INTERNATIONAL-AFFAIRS", "আন্তর্জাতিক চুক্তি, সনদ ও নিরস্ত্রীকরণ",
        (r"চুক্তি", r"সনদ", r"কনভেনশন", r"প্রটোকল", r"ম্যাগনা\s*কার্টা", r"ভার্সাই", r"ওয়েস্টফেলিয়া", r"জেনেভা", r"ভিয়েনা", r"ম্যাস্ট্রিক্ট", r"ক্যাম্প\s*ডেভিড", r"অসলো", r"শিমলা", r"তাসখন্দ", r"NPT", r"CTBT", r"START", r"নিরস্ত্রীকরণ", r"পারমাণবিক\s*অস্ত্র", r"মানবাধিকার\s*ঘোষণা", r"CEDAW", r"রোম\s*সংবিধি", r"সমুদ্র\s*আইন", r"UNCLOS"),
        "আন্তর্জাতিক চুক্তি সনদ কনভেনশন ভার্সাই জেনেভা ভিয়েনা NPT CTBT UNCLOS মানবাধিকার"),
    SubTopicSpec("INT_CLIMATE_DIP", "INTERNATIONAL-AFFAIRS", "পরিবেশ কূটনীতি ও COP সম্মেলন",
        (r"COP-?\d+", r"প্যারিস\s*চুক্তি", r"কিয়োটো", r"মন্ট্রিল\s*প্রটোকল", r"ধরিত্রী\s*সম্মেলন", r"রিও\s*সম্মেলন", r"UNFCCC", r"IPCC", r"কার্টাগেনা", r"স্টকহোম\s*সম্মেলন", r"গ্রিন\s*ক্লাইমেট", r"জলবায়ু\s*সম্মেলন"),
        "পরিবেশ কূটনীতি COP সম্মেলন প্যারিস জলবায়ু চুক্তি কিয়োটো মন্ট্রিল প্রটোকল UNFCCC"),
    SubTopicSpec("INT_HISTORY", "INTERNATIONAL-AFFAIRS", "বৈশ্বিক ইতিহাস, বিপ্লব ও বিশ্বযুদ্ধ",
        (r"বিশ্বযুদ্ধ", r"প্রথম\s*বিশ্বযুদ্ধ", r"দ্বিতীয়\s*বিশ্বযুদ্ধ", r"স্নায়ুযুদ্ধ", r"ফরাসি\s*বিপ্লব", r"রুশ\s*বিপ্লব", r"শিল্প\s*বিপ্লব", r"বলশেভিক", r"অক্টোবর\s*বিপ্লব", r"আমেরিকার\s*স্বাধীনতা", r"সভ্যতা", r"মেসোপটেমিয়া", r"সুমেরীয়", r"মিশরীয়", r"গ্রিক\s*সভ্যতা", r"রোমান", r"মায়া", r"ইনকা", r"হিটলার", r"নেপোলিয়ন", r"লেনিন", r"মাও\s*সেতুং", r"আব্রাহাম\s*লিংকন", r"নেলসন\s*ম্যান্ডেলা", r"মহাত্মা\s*গান্ধী", r"উপনিবেশ", r"বালফোর", r"আটলান্টিক\s*সনদ"),
        "বিশ্ব ইতিহাস প্রাচীন সভ্যতা প্রথম ও দ্বিতীয় বিশ্বযুদ্ধ স্নায়ুযুদ্ধ ফরাসি ও রুশ বিপ্লব বিশ্বনেতা"),
    SubTopicSpec("INT_GEOPOLITICS", "INTERNATIONAL-AFFAIRS", "ভূ-রাজনীতি, সীমানারেখা ও প্রণালী",
        (r"প্রণালী", r"খাল", r"সুয়েজ", r"পানামা", r"মালাক্কা", r"হরমুজ", r"জিব্রাল্টার", r"বসফরাস", r"বেরিং", r"পক\s*প্রণালী", r"সীমানারেখা", r"লাইন", r"র‍্যাডক্লিফ", r"ম্যাকমোহন", r"ডুরান্ড", r"ম্যাজিনো", r"অক্ষরেখা", r"৩৮তম", r"১৭তম", r"ছিটমহল", r"দক্ষিণ\s*চীন\s*সাগর", r"তাইওয়ান", r"কাশ্মীর", r"গোলান", r"ফিলিস্তিন", r"গাজা", r"ইউক্রেন", r"ক্রিমিয়া", r"ভূ-?বেষ্টিত", r"অন্তরীপ", r"দ্বীপপুঞ্জ"),
        "ভূ-রাজনীতি প্রণালী খাল সীমানারেখা ডুরান্ড ম্যাকমোহন সুয়েজ পানামা হরমুজ মালাক্কা বিরোধপূর্ণ অঞ্চল"),
    SubTopicSpec("INT_CAPITAL_CURRENCY", "INTERNATIONAL-AFFAIRS", "দেশ, রাজধানী, মুদ্রা ও পার্লামেন্ট",
        (r"রাজধানী", r"মুদ্রা", r"পার্লামেন্ট", r"আইনসভা", r"ডায়েট", r"নেসেট", r"কংগ্রেস", r"ডুমা", r"মজলিস", r"জাতীয়\s*বিমান", r"সংবাদ\s*সংস্থা", r"রয়টার্স", r"এএফপি", r"ভৌগোলিক\s*উপনাম", r"নিশীথ\s*সূর্যের", r"চির\s*শান্তির", r"উদীয়মান\s*সূর্যের", r"গোয়েন্দা\s*সংস্থা", r"মোসাদ", r"সিআইএ", r"কেজিবি", r"র-?এর"),
        "বিশ্বের দেশ রাজধানী মুদ্রা আইনসভা পার্লামেন্ট সংবাদ সংস্থা গোয়েন্দা সংস্থা ভৌগোলিক উপনাম"),
    SubTopicSpec("INT_AWARDS_INDEX", "INTERNATIONAL-AFFAIRS", "পুরস্কার, সূচক ও খেলাধুলা",
        (r"নোবেল", r"বুকার", r"পুলিৎজার", r"অস্কার", r"ম্যাগসেসে", r"কান\s*চলচ্চিত্র", r"ব্যালন\s*ডি", r"বিশ্বকাপ", r"অলিম্পিক", r"ফিফা", r"FIFA", r"আইসিসি", r"ICC", r"উইম্বলডন", r"গ্র্যান্ড\s*স্ল্যাম", r"সূচক", r"ইনডেক্স", r"র‍্যাংকিং", r"HDI", r"CPI", r"শান্তি\s*সূচক", r"গণতন্ত্র\s*সূচক"),
        "নোবেল পুরস্কার বুকার পুলিৎজার অস্কার বিশ্বকাপ অলিম্পিক বৈশ্বিক সূচক র‍্যাংকিং"),
    SubTopicSpec("INT_CURRENT", "INTERNATIONAL-AFFAIRS", "সাম্প্রতিক বিশ্ব ও কূটনীতি",
        (r"সাম্প্রতিক", r"বর্তমান\s*(প্রেসিডেন্ট|প্রধানমন্ত্রী|মহাসচিব)", r"২০২[০-৯]", r"নির্বাচিত\s*হন", r"শীর্ষ\s*সম্মেলন"),
        "সাম্প্রতিক আন্তর্জাতিক ঘটনাপ্রবাহ বর্তমান বিশ্বনেতা কূটনীতি শীর্ষ সম্মেলন"),

    # ===================== 7. GEOGRAPHY & ENVIRONMENT =====================
    SubTopicSpec("GEO_BD_LOC", "GEOGRAPHY-ENVIRONMENT-AND-DIGESTER-MANAGEMENT", "বাংলাদেশের অবস্থান, সীমানা ও ভূ-প্রকৃতি",
        (r"সীমান্ত", r"সীমানা", r"জেলা.*কতটি", r"বিভাগ", r"অক্ষাংশ", r"দ্রাঘিমাংশ", r"কর্কটক্রান্তি", r"টারশিয়ারি", r"প্লাইস্টোসিন", r"বরেন্দ্র", r"মধুপুর\s*গড়", r"লালমাই", r"পাহাড়", r"তাজিংডং", r"কেওক্রাডং", r"সাকা\s*হাফং", r"চিম্বুক", r"মৃত্তিকা", r"পলিমাটি", r"সোয়াচ\s*অব"),
        "বাংলাদেশের ভৌগোলিক অবস্থান সীমানা জেলা কর্কটক্রান্তি ভূ-প্রকৃতি পাহাড় বরেন্দ্র ভূমি মৃত্তিকা"),
    SubTopicSpec("GEO_BD_RIVER", "GEOGRAPHY-ENVIRONMENT-AND-DIGESTER-MANAGEMENT", "বাংলাদেশের নদ-নদী, হাওর ও দ্বীপ",
        (r"নদী", r"পদ্মা", r"মেঘনা", r"যমুনা", r"ব্রহ্মপুত্র", r"কর্ণফুলী", r"সুরমা", r"তিস্তা", r"হালদা", r"নাফ", r"মহানন্দা", r"উৎপত্তি", r"মোহনা", r"শাখানদী", r"উপনদী", r"হাওর", r"বিল", r"চলনবিল", r"হাকালুকি", r"দ্বীপ", r"সেন্টমার্টিন", r"ছেঁড়া\s*দ্বীপ", r"নিঝুম\s*দ্বীপ", r"ভোলা", r"মহেশখালী", r"সন্দ্বীপ", r"কুতুবদিয়া"),
        "বাংলাদেশের নদ-নদী পদ্মা মেঘনা যমুনা ব্রহ্মপুত্র হাওর বিল দ্বীপ সেন্টমার্টিন"),
    SubTopicSpec("GEO_WORLD", "GEOGRAPHY-ENVIRONMENT-AND-DIGESTER-MANAGEMENT", "বিশ্ব ভূগোল, মহাসাগর ও মহাদেশ",
        (r"মহাসাগর", r"প্রশান্ত", r"আটলান্টিক", r"ভারত\s*মহাসাগর", r"মারিয়ানা", r"সমুদ্রস্রোত", r"জোয়ার[-\s]*ভাটা", r"মহাদেশ", r"পর্বতমালা", r"হিমালয়", r"এভারেস্ট", r"আন্দিজ", r"মরুভূমি", r"সাহারা", r"নীলনদ", r"আমাজন", r"হ্রদ", r"বৈকাল", r"কাস্পিয়ান", r"মালভূমি", r"আগ্নেয়গিরি", r"শিলা", r"আগ্নেয়\s*শিলা", r"পাললিক", r"রূপান্তরিত", r"সৌরজগৎ", r"পৃথিবীর\s*আহ্নিক", r"বার্ষিক\s*গতি", r"নিরক্ষরেখা", r"গ্রিনিচ"),
        "বিশ্ব ভূগোল মহাসাগর সমুদ্রস্রোত মহাদেশ পর্বত মরুভূমি আগ্নেয়গিরি শিলা অশ্মমণ্ডল"),
    SubTopicSpec("GEO_ATMOS_CLIMATE", "GEOGRAPHY-ENVIRONMENT-AND-DIGESTER-MANAGEMENT", "বায়ুমণ্ডল, আবহাওয়া ও জলবায়ু পরিবর্তন",
        (r"বায়ুমণ্ডল", r"ট্রপোস্ফিয়ার", r"স্ট্র্যাটোস্ফিয়ার", r"ওজোন\s*স্তর", r"আয়নোস্ফিয়ার", r"গ্রিনহাউস", r"বৈশ্বিক\s*উষ্ণায়ন", r"জলবায়ু\s*পরিবর্তন", r"কার্বন\s*ডাই", r"এল\s*নিনো", r"মৌসুমি\s*বায়ু", r"বৃষ্টিপাত", r"লালখান", r"শ্রীমঙ্গল", r"বায়ুচাপ", r"আর্দ্রতা"),
        "বায়ুমণ্ডলের স্তর ওজোন স্তর গ্রিনহাউস গ্যাস বৈশ্বিক উষ্ণায়ন জলবায়ু পরিবর্তন মৌসুমি বায়ু"),
    SubTopicSpec("GEO_ENV_BIO", "GEOGRAPHY-ENVIRONMENT-AND-DIGESTER-MANAGEMENT", "পরিবেশ, বাস্তুতন্ত্র ও জীববৈচিত্র্য",
        (r"বাস্তুতন্ত্র", r"বাস্তুসংস্থান", r"ইকোসিস্টেম", r"জীববৈচিত্র্য", r"পরিবেশ\s*দূষণ", r"শব্দ\s*দূষণ", r"বায়ু\s*দূষণ", r"পানি\s*দূষণ", r"আর্সেনিক", r"নবায়নযোগ্য", r"জীবাশ্ম", r"বর্জ্য", r"ইকোলজি", r"রামসার", r"সংরক্ষিত\s*বন", r"জাতীয়\s*উদ্যান"),
        "পরিবেশ দূষণ বাস্তুতন্ত্র জীববৈচিত্র্য নবায়নযোগ্য জ্বালানি সংরক্ষিত এলাকা"),
    SubTopicSpec("GEO_DISASTER", "GEOGRAPHY-ENVIRONMENT-AND-DIGESTER-MANAGEMENT", "দুর্যোগ ব্যবস্থাপনা",
        (r"দুর্যোগ", r"ঘূর্ণিঝড়", r"সাইক্লোন", r"সিডর", r"আইলা", r"আম্ফান", r"মোখা", r"রেমাল", r"সুনামি", r"ভূমিকম্প", r"রিখটার", r"সিসমোগ্রাফ", r"বন্যা", r"খরা", r"নদীভাঙন", r"কালবৈশাখী", r"টর্নেডো", r"দুর্যোগ\s*চক্র", r"প্রশমন", r"সতর্কতা\s*সংকেত", r"স্পারসো", r"SPARRSO"),
        "দুর্যোগ ব্যবস্থাপনা ঘূর্ণিঝড় বন্যা ভূমিকম্প সুনামি খরা দুর্যোগ চক্র ও প্রশমন"),

    # ===================== 8. GENERAL-SCIENCE (সাধারণ বিজ্ঞান) =====================
    SubTopicSpec("SCI_MECH_MEAS", "GENERAL-SCIENCE", "বল, গতি, চাপ ও পরিমাপ",
        (r"নিউটন", r"মহাকর্ষ", r"অভিকর্ষ", r"ত্বরণ", r"বেগ", r"গতি", r"জড়তা", r"ভরবেগ", r"ঘর্ষণ", r"চাপ", r"প্লবতা", r"আর্কিমিডিস", r"প্যাসকেল", r"পৃষ্ঠটান", r"সান্দ্রতা", r"একক", r"ব্যারোমিটার", r"হাইগ্রোমিটার", r"ল্যাক্টোমিটার", r"ম্যানোমিটার", r"ভার্নিয়ার", r"পরিমাপ"),
        "পদার্থবিজ্ঞান বল গতি নিউটন মহাকর্ষ অভিকর্ষ চাপ প্লবতা পরিমাপের যন্ত্র ও একক"),
    SubTopicSpec("SCI_WORK_HEAT", "GENERAL-SCIENCE", "কাজ, শক্তি ও তাপ",
        (r"কাজ", r"ক্ষমতা", r"শক্তি", r"গতিশক্তি", r"বিভবশক্তি", r"অশ্বক্ষমতা", r"তাপ", r"তাপমাত্রা", r"সেলসিয়াস", r"ফারেনহাইট", r"কেলভিন", r"পরিবহন", r"পরিচলন", r"বিকিরণ", r"আপেক্ষিক\s*তাপ", r"সুপ্ততাপ", r"বাষ্পীভবন", r"স্ফুটনাঙ্ক", r"গলনাঙ্ক", r"থার্মোমিটার"),
        "কাজ ক্ষমতা শক্তি তাপ তাপমাত্রা সেলসিয়াস ফারেনহাইট কেলভিন তাপ সঞ্চালন"),
    SubTopicSpec("SCI_SOUND_LIGHT", "GENERAL-SCIENCE", "আলো, শব্দ ও তরঙ্গ",
        (r"আলো", r"প্রতিফলন", r"প্রতিসরণ", r"পূর্ণ\s*অভ্যন্তরীণ", r"মরীচিকা", r"রংধনু", r"লেন্স", r"দর্পণ", r"উত্তল", r"অবতল", r"প্রিজম", r"বর্ণালি", r"ফোটন", r"লেজার", r"শব্দ", r"তরঙ্গ", r"কম্পাঙ্ক", r"হার্জ", r"ডেসিবেল", r"প্রতিধ্বনি", r"শব্দোত্তর", r"আল্ট্রাসাউন্ড", r"সোনার", r"রাডার", r"এক্স-?রে", r"রঞ্জন\s*রশ্মি"),
        "আলো প্রতিফলন প্রতিসরণ লেন্স দর্পণ রংধনু শব্দ তরঙ্গ কম্পাঙ্ক ডেসিবেল প্রতিধ্বনি এক্স-রে"),
    SubTopicSpec("SCI_ELEC_MAG", "GENERAL-SCIENCE", "তড়িৎ, চুম্বক ও ইলেকট্রনিক্স",
        (r"তড়িৎ", r"বিদ্যুৎ", r"বিভব", r"রোধ", r"ওহম", r"অ্যাম্পিয়ার", r"ভোল্ট", r"ওয়াট", r"কিলোওয়াট", r"ট্রান্সফরমার", r"ডায়নামো", r"জেনারেটর", r"মোটর", r"ফিউজ", r"ব্যাটারি", r"কোষ.*তড়িৎ", r"চুম্বক", r"চৌম্বক", r"অর্ধপরিবাহী", r"সেমিকন্ডাক্টর", r"ডায়োড", r"ট্রানজিস্টর", r"আইসি\s*চিপ", r"সিলিকন"),
        "তড়িৎ বিদ্যুৎ রোধ ওহম ট্রান্সফরমার জেনারেটর চুম্বক অর্ধপরিবাহী ডায়োড ট্রানজিস্টর"),
    SubTopicSpec("SCI_ATOM_ASTRO", "GENERAL-SCIENCE", "পরমাণু, তেজস্ক্রিয়তা ও জ্যোতির্বিজ্ঞান",
        (r"পরমাণু", r"ইলেকট্রন", r"প্রোটন", r"নিউট্রন", r"আইসোটোপ", r"আইসোবার", r"আইসোটোন", r"তেজস্ক্রিয়", r"ইউরেনিয়াম", r"নিউক্লীয়", r"ফিশন", r"ফিউশন", r"পারমাণবিক\s*চুল্লি", r"আলফা", r"বিটা", r"গামা", r"গ্রহ", r"নক্ষত্র", r"সূর্য", r"চাঁদ", r"উপগ্রহ", r"ছায়াপথ", r"কৃষ্ণগহ্বর", r"ধূমকেতু", r"আলোকবর্ষ"),
        "পরমাণু ইলেকট্রন প্রোটন নিউট্রন আইসোটোপ তেজস্ক্রিয়তা নিউক্লীয় ফিশন ফিউশন সৌরজগৎ জ্যোতির্বিজ্ঞান"),
    SubTopicSpec("SCI_CHEM_ELEM", "GENERAL-SCIENCE", "মৌল, ধাতু, অধাতু ও গ্যাস",
        (r"পর্যায়\s*সারণি", r"মৌল", r"ধাতু", r"অধাতু", r"সংকর\s*ধাতু", r"পিতল", r"ব্রোঞ্জ", r"ইস্পাত", r"স্টেইনলেস", r"পারদ", r"সোনা", r"লোহা", r"তামা", r"অ্যালুমিনিয়াম", r"অক্সিজেন", r"নাইট্রোজেন", r"হাইড্রোজেন", r"কার্বন", r"হিলিয়াম", r"নিয়ন", r"আর্গন", r"নিষ্ক্রিয়\s*গ্যাস", r"ক্লোরিন", r"আয়োডিন", r"ওজোন", r"হীরা", r"গ্রাফাইট", r"মিথেন"),
        "রসায়ন মৌল পর্যায় সারণি ধাতু অধাতু সংকর ধাতু নিষ্ক্রিয় গ্যাস অক্সিজেন নাইট্রোজেন কার্বন"),
    SubTopicSpec("SCI_CHEM_ACID", "GENERAL-SCIENCE", "এসিড, ক্ষার, লবণ ও দৈনন্দিন রসায়ন",
        (r"এসিড", r"অ্যাসিড", r"ক্ষার", r"লবণ", r"\bpH\b", r"লিটমাস", r"ভিনেগার", r"সাইট্রিক", r"ল্যাকটিক", r"সালফিউরিক", r"নাইট্রিক", r"হাইড্রোক্লোরিক", r"বেকিং\s*সোডা", r"কাপড়\s*কাচার", r"ব্লিচিং", r"সাবান", r"ডিটারজেন্ট", r"পলিমার", r"প্লাস্টিক", r"পলিথিন", r"নাইলন", r"রাবার", r"কাচ", r"সিমেন্ট", r"ইউরিয়া", r"সার", r"খর\s*পানি", r"ভারী\s*পানি", r"জারণ", r"বিজারণ", r"সমযোজী", r"আয়নিক"),
        "এসিড ক্ষার লবণ pH লিটমাস সাবান ব্লিচিং পাউডার পলিমার প্লাস্টিক সার জারণ বিজারণ"),
    SubTopicSpec("SCI_BIO_CELL", "GENERAL-SCIENCE", "কোষ, জিনতত্ত্ব ও অণুজীব",
        (r"কোষ", r"মাইটোকন্ড্রিয়া", r"নিউক্লিয়াস", r"রাইবোজোম", r"প্লাস্টিড", r"লাইসোজোম", r"ক্রোমোজোম", r"\bDNA\b", r"\bRNA\b", r"জিন", r"বংশগতি", r"মেন্ডেল", r"ক্লোনিং", r"মাইটোসিস", r"মিয়োসিস", r"ভাইরাস", r"ব্যাকটেরিয়া", r"ছত্রাক", r"শৈবাল", r"অ্যান্টিবায়োটিক", r"পেনিসিলিন"),
        "কোষ মাইটোকন্ড্রিয়া ক্রোমোজোম DNA RNA জিনতত্ত্ব বংশগতি ভাইরাস ব্যাকটেরিয়া অণুজীব"),
    SubTopicSpec("SCI_BIO_HUMAN", "GENERAL-SCIENCE", "মানবদেহ, রক্ত ও শারীরতত্ত্ব",
        (r"রক্ত", r"হিমোগ্লোবিন", r"লোহিত", r"শ্বেত", r"অণুচক্রিকা", r"রক্তের\s*গ্রুপ", r"হৃদপিণ্ড", r"হৃৎপিণ্ড", r"রক্তচাপ", r"ধমনী", r"শিরা", r"ফুসফুস", r"বৃক্ক", r"কিডনি", r"নেফ্রন", r"যকৃত", r"লিভার", r"অগ্ন্যাশয়", r"ইনসুলিন", r"হরমোন", r"গ্রন্থি", r"পিটুইটারি", r"থাইরয়েড", r"মস্তিষ্ক", r"স্নায়ু", r"নিউরন", r"চোখ", r"রেটিনা", r"কান", r"কঙ্কাল", r"হাড়", r"অস্থি", r"পেশি", r"পরিপাক", r"এনজাইম"),
        "মানবদেহ রক্ত হিমোগ্লোবিন হৃদপিণ্ড ফুসফুস কিডনি লিভার হরমোন ইনসুলিন স্নায়ুতন্ত্র চোখ কঙ্কাল"),
    SubTopicSpec("SCI_NUTRITION_DISEASE", "GENERAL-SCIENCE", "পুষ্টি, ভিটামিন ও রোগব্যাধি",
        (r"ভিটামিন", r"প্রোটিন", r"আমিষ", r"শর্করা", r"স্নেহ", r"খনিজ\s*লবণ", r"আয়োডিন.*গলগণ্ড", r"ক্যালসিয়াম", r"আয়রন", r"রোগ", r"ডেঙ্গু", r"ম্যালেরিয়া", r"এডিস", r"অ্যানোফিলিস", r"ডায়াবেটিস", r"ক্যান্সার", r"এইডস", r"HIV", r"যক্ষ্মা", r"টাইফয়েড", r"কলেরা", r"হেপাটাইটিস", r"জন্ডিস", r"পোলিও", r"টিকা", r"ভ্যাকসিন", r"রাতকানা", r"স্কার্ভি", r"রিকেটস", r"বেরিবেরি", r"অ্যানিমিয়া"),
        "খাদ্য পুষ্টি ভিটামিন প্রোটিন শর্করা রোগব্যাধি ডেঙ্গু ম্যালেরিয়া ডায়াবেটিস যক্ষ্মা টিকা"),
    SubTopicSpec("SCI_BOTANY_ZOO", "GENERAL-SCIENCE", "উদ্ভিদ ও প্রাণিবিজ্ঞান",
        (r"সালোকসংশ্লেষণ", r"ক্লোরোফিল", r"প্রস্বেদন", r"শ্বসন", r"পরাগায়ন", r"অভিস্রবণ", r"ব্যাপন", r"জাইলেম", r"ফ্লোয়েম", r"উদ্ভিদ", r"ফুল", r"ফল", r"বীজ", r"পাতা", r"মূল", r"স্তন্যপায়ী", r"সরীসৃপ", r"উভচর", r"মৎস্য.*শ্রেণি", r"পতঙ্গ", r"শ্রেণিবিন্যাস", r"লিনিয়াস", r"ডারউইন", r"বিবর্তন"),
        "উদ্ভিদবিজ্ঞান সালোকসংশ্লেষণ ক্লোরোফিল প্রস্বেদন পরাগায়ন জাইলেম প্রাণিবিজ্ঞান শ্রেণিবিন্যাস"),

    # ===================== 9. COMPUTER & ICT =====================
    SubTopicSpec("ICT_ARCH_GEN", "COMPUTER-AND-INFORMATION-TECHNOLOGY", "কম্পিউটার প্রজন্ম ও আর্কিটেকচার",
        (r"প্রজন্ম", r"অ্যাবাকাস", r"ব্যাবেজ", r"অ্যাডা", r"ভন\s*নিউম্যান", r"সুপার\s*কম্পিউটার", r"মেইনফ্রেম", r"মাইক্রোকম্পিউটার", r"অ্যানালগ", r"ডিজিটাল\s*কম্পিউটার", r"হাইব্রিড\s*কম্পিউটার", r"ভ্যাকুয়াম\s*টিউব", r"VLSI", r"আর্কিটেকচার", r"বাস\s*\(", r"ডাটা\s*বাস", r"অ্যাড্রেস\s*বাস"),
        "কম্পিউটারের ইতিহাস প্রজন্ম সুপার কম্পিউটার আর্কিটেকচার বাস চার্লস ব্যাবেজ"),
    SubTopicSpec("ICT_CPU_MEM", "COMPUTER-AND-INFORMATION-TECHNOLOGY", "CPU, মেমোরি ও হার্ডওয়্যার",
        (r"\bCPU\b", r"মাইক্রোপ্রসেসর", r"\bALU\b", r"কন্ট্রোল\s*ইউনিট", r"রেজিস্টার", r"\bRAM\b", r"\bROM\b", r"ক্যাশ\s*মেমোরি", r"Cache", r"ভার্চুয়াল\s*মেমোরি", r"EEPROM", r"EPROM", r"হার্ডডিস্ক", r"\bSSD\b", r"ফ্ল্যাশ", r"মেমোরি", r"মাদারবোর্ড", r"BIOS", r"ক্লক\s*স্পিড", r"বিট", r"বাইট", r"কিলোবাইট", r"মেগাবাইট", r"গিগাবাইট", r"টেরাবাইট"),
        "CPU মাইক্রোপ্রসেসর ALU রেজিস্টার RAM ROM ক্যাশ মেমোরি SSD হার্ডডিস্ক বিট বাইট"),
    SubTopicSpec("ICT_IO_DEV", "COMPUTER-AND-INFORMATION-TECHNOLOGY", "ইনপুট ও আউটপুট ডিভাইস",
        (r"ইনপুট", r"আউটপুট", r"কীবোর্ড", r"মাউস", r"স্ক্যানার", r"OMR", r"OCR", r"MICR", r"বারকোড", r"জয়স্টিক", r"মনিটর", r"প্রিন্টার", r"প্লটার", r"টাচস্ক্রিন", r"মডেম.*ইনপুট", r"পিক্সেল", r"রেজোলিউশন"),
        "কম্পিউটার ইনপুট আউটপুট ডিভাইস OMR OCR MICR প্রিন্টার প্লটার মনিটর স্ক্যানার"),
    SubTopicSpec("ICT_NUM_SYS", "COMPUTER-AND-INFORMATION-TECHNOLOGY", "সংখ্যা পদ্ধতি ও কোডিং",
        (r"বাইনারি", r"অক্টাল", r"হেক্সাডেসিমাল", r"ডেসিমাল", r"দশমিক.*বাইনারি", r"2'?s\s*complement", r"১-এর\s*পরিপূরক", r"২-এর\s*পরিপূরক", r"ASCII", r"Unicode", r"ইউনিকোড", r"BCD", r"EBCDIC", r"\(1[01]{2,}\)"),
        "সংখ্যা পদ্ধতি বাইনারি অক্টাল হেক্সাডেসিমাল 2s complement ASCII Unicode BCD"),
    SubTopicSpec("ICT_LOGIC", "COMPUTER-AND-INFORMATION-TECHNOLOGY", "লজিক গেট ও বুলিয়ান অ্যালজেব্রা",
        (r"লজিক\s*গেট", r"বুলিয়ান", r"AND\s*গেট", r"OR\s*গেট", r"NOT\s*গেট", r"NAND", r"NOR", r"XOR", r"XNOR", r"সর্বজনীন\s*গেট", r"ডিমরগান", r"De\s*Morgan", r"অ্যাডার", r"হাফ\s*অ্যাডার", r"ফুল\s*অ্যাডার", r"ফ্লিপ[-\s]*ফ্লপ", r"এনকোডার", r"ডিকোডার"),
        "ডিজিটাল লজিক গেট NAND NOR XOR বুলিয়ান অ্যালজেব্রা ডি মরগান অ্যাডার ফ্লিপ ফ্লপ"),
    SubTopicSpec("ICT_OS_SW", "COMPUTER-AND-INFORMATION-TECHNOLOGY", "অপারেটিং সিস্টেম ও সফটওয়্যার",
        (r"অপারেটিং\s*সিস্টেম", r"\bOS\b", r"উইন্ডোজ", r"Windows", r"লিনাক্স", r"Linux", r"ইউনিক্স", r"Unix", r"অ্যান্ড্রয়েড", r"Android", r"macOS", r"ডস", r"DOS", r"সিস্টেম\s*সফটওয়্যার", r"অ্যাপ্লিকেশন", r"ওপেন\s*সোর্স", r"ফার্মওয়্যার", r"ড্রাইভার", r"ইউটিলিটি", r"মাল্টিটাস্কিং", r"কার্নেল", r"MS\s*Word", r"Excel", r"PowerPoint", r"ফাইল\s*এক্সটেনশন"),
        "অপারেটিং সিস্টেম Linux Windows Android Unix সিস্টেম ও অ্যাপ্লিকেশন সফটওয়্যার ওপেন সোর্স"),
    SubTopicSpec("ICT_PROG_DB", "COMPUTER-AND-INFORMATION-TECHNOLOGY", "প্রোগ্রামিং ও ডাটাবেজ (SQL/DBMS)",
        (r"প্রোগ্রামিং", r"কম্পাইলার", r"ইন্টারপ্রেটার", r"অ্যাসেম্বলার", r"মেশিন\s*ভাষা", r"C\s*ভাষা", r"Python", r"Java", r"অ্যালগরিদম", r"ফ্লোচার্ট", r"ডেটা\s*স্ট্রাকচার", r"স্ট্যাক", r"কিউ", r"অ্যারে", r"ডাটাবেজ", r"DBMS", r"RDBMS", r"\bSQL\b", r"Primary\s*Key", r"Foreign\s*Key", r"Normalization", r"Oracle", r"MySQL", r"কোয়েরি"),
        "প্রোগ্রামিং ভাষা কম্পাইলার ইন্টারপ্রেটার ডেটা স্ট্রাকচার অ্যালগরিদম ডাটাবেজ DBMS SQL Primary Key"),
    SubTopicSpec("ICT_NET_TOP", "COMPUTER-AND-INFORMATION-TECHNOLOGY", "নেটওয়ার্ক, টপোলজি ও ট্রান্সমিশন",
        (r"নেটওয়ার্ক", r"\bLAN\b", r"\bWAN\b", r"\bMAN\b", r"\bPAN\b", r"টপোলজি", r"বাস\s*টপোলজি", r"স্টার", r"রিং", r"মেশ", r"হাব", r"সুইচ", r"রাউটার", r"রিপিটার", r"ব্রিজ", r"গেটওয়ে", r"মডেম", r"অপটিক্যাল\s*ফাইবার", r"ফাইবার\s*অপটিক", r"টুইস্টেড", r"কো-?অ্যাক্সিয়াল", r"ব্যান্ডউইথ", r"সিমপ্লেক্স", r"হাফ\s*ডুপ্লেক্স", r"ফুল\s*ডুপ্লেক্স", r"মাল্টিকাস্ট", r"ব্রডকাস্ট"),
        "কম্পিউটার নেটওয়ার্ক LAN MAN WAN টপোলজি রাউটার সুইচ হাব অপটিক্যাল ফাইবার ডেটা ট্রান্সমিশন"),
    SubTopicSpec("ICT_PROTO_WEB", "COMPUTER-AND-INFORMATION-TECHNOLOGY", "OSI, TCP/IP, ইন্টারনেট ও মোবাইল",
        (r"\bOSI\b", r"TCP/?IP", r"\bIP\b", r"IPv4", r"IPv6", r"\bMAC\b", r"\bDNS\b", r"\bHTTP", r"\bFTP\b", r"\bSMTP\b", r"\bURL\b", r"\bHTML\b", r"\bWWW\b", r"ব্রাউজার", r"সার্চ\s*ইঞ্জিন", r"ই-?মেইল", r"Wi-?Fi", r"WiMAX", r"Bluetooth", r"ব্লুটুথ", r"জিএসএম", r"GSM", r"CDMA", r"4G", r"5G", r"মোবাইল", r"সিম\s*কার্ড", r"হটস্পট", r"স্যাটেলাইট"),
        "OSI মডেল TCP/IP IPv4 IPv6 DNS HTTP HTML ইন্টারনেট ব্রাউজার Wi-Fi Bluetooth 5G মোবাইল প্রযুক্তি"),
    SubTopicSpec("ICT_SEC_CLOUD_AI", "COMPUTER-AND-INFORMATION-TECHNOLOGY", "সাইবার নিরাপত্তা, ক্লাউড, ই-কমার্স ও AI",
        (r"ভাইরাস", r"ম্যালওয়্যার", r"ট্রোজান", r"ওয়ার্ম", r"র‍্যানসমওয়্যার", r"স্পাইওয়্যার", r"ফিশিং", r"ফায়ারওয়াল", r"এনক্রিপশন", r"ক্রিপ্টোগ্রাফি", r"সাইবার", r"হ্যাকিং", r"ক্লাউড", r"Cloud", r"SaaS", r"PaaS", r"IaaS", r"\bIoT\b", r"ব্লকচেইন", r"বিটকয়েন", r"কৃত্রিম\s*বুদ্ধিমত্তা", r"\bAI\b", r"মেশিন\s*লার্নিং", r"রোবোটিক্স", r"ই-?কমার্স", r"সোশ্যাল\s*মিডিয়া", r"ফেসবুক", r"টেলিমেডিসিন", r"বায়োমেট্রিক্স", r"ভার্চুয়াল\s*রিয়েলিটি"),
        "সাইবার নিরাপত্তা ভাইরাস ফায়ারওয়াল ফিশিং ক্রিপ্টোগ্রাফি ক্লাউড কম্পিউটিং IoT AI ব্লকচেইন ই-কমার্স"),

    # ===================== 10. MATHEMATICAL-REASONING (গাণিতিক যুক্তি) =====================
    SubTopicSpec("M_REAL_PRIME", "MATHEMATICAL-REASONING", "বাস্তব ও মৌলিক সংখ্যা",
        (r"মৌলিক\s*সংখ্যা", r"মূলদ", r"অমূলদ", r"বাস্তব\s*সংখ্যা", r"পূর্ণসংখ্যা", r"বিভাজ্য", r"ভাগশেষ", r"ভাজক", r"ক্রমিক\s*সংখ্যা", r"একক\s*স্থানীয়", r"অঙ্কবিশিষ্ট", r"বিজোড়\s*সংখ্যা", r"জোড়\s*সংখ্যা"),
        "পাটিগণিত বাস্তব সংখ্যা মৌলিক সংখ্যা মূলদ অমূলদ বিভাজ্যতা ভাগশেষ ক্রমিক সংখ্যা"),
    SubTopicSpec("M_LCM_HCF", "MATHEMATICAL-REASONING", "ল.সা.গু ও গ.সা.গু",
        (r"ল\.?সা\.?গু", r"গ\.?সা\.?গু", r"\bLCM\b", r"\bHCF\b", r"\bGCD\b", r"ক্ষুদ্রতম\s*সংখ্যা.*বিভাজ্য", r"বৃহত্তম\s*সংখ্যা.*ভাগ\s*করলে"),
        "ল.সা.গু ও গ.সা.গু ক্ষুদ্রতম ও বৃহত্তম সংখ্যা বিভাজ্যতা"),
    SubTopicSpec("M_FRAC_AVG", "MATHEMATICAL-REASONING", "ভগ্নাংশ, দশমিক ও গড়",
        (r"ভগ্নাংশ", r"দশমিক", r"পৌনঃপুনিক", r"বর্গমূল", r"ঘনমূল", r"গড়\s*বয়স", r"গড়\s*কত", r"গড়\s*নম্বর", r"সংখ্যার\s*গড়", r"গড়\s*মান"),
        "ভগ্নাংশ দশমিক বর্গমূল এবং সংখ্যার গড় নির্ণয়"),
    SubTopicSpec("M_RATIO_MIX", "MATHEMATICAL-REASONING", "অনুপাত, সমানুপাত ও মিশ্রণ",
        (r"অনুপাত", r"সমানুপাত", r"মিশ্রণ", r"দুধ.*পানি", r"সোনা.*তামা", r"পিতা.*পুত্র.*বয়স", r"বয়সের\s*অনুপাত"),
        "অনুপাত সমানুপাত মিশ্রণ এবং পিতা-পুত্রের বয়স সংক্রান্ত অংক"),
    SubTopicSpec("M_UNITARY_WORK", "MATHEMATICAL-REASONING", "ঐকিক নিয়ম, সময়-কাজ ও নল-চৌবাচ্চা",
        (r"ঐকিক", r"দিনে\s*করতে\s*পারে", r"কাজটি\s*শেষ", r"নল", r"চৌবাচ্চা", r"শ্রমিক.*দিনে", r"লোক.*দিনে", r"খাদ্য.*দিন"),
        "ঐকিক নিয়ম সময় ও কাজ নল ও চৌবাচ্চা শ্রমিক ও দিন"),
    SubTopicSpec("M_SPEED_BOAT", "MATHEMATICAL-REASONING", "গতিবেগ, ট্রেন ও নৌকা-স্রোত",
        (r"নৌকা", r"স্রোত", r"অনুকূলে", r"প্রতিকূলে", r"ট্রেন", r"গতিবেগ", r"কি\.?মি\.?/?ঘণ্টা", r"দূরত্ব.*সময়", r"মাইল.*ঘণ্টায়"),
        "নৌকা ও স্রোত ট্রেন ও গতিবেগ সময় দূরত্বের অংক"),
    SubTopicSpec("M_PERCENT", "MATHEMATICAL-REASONING", "শতকরা",
        (r"শতকরা", r"%", r"শতাংশ", r"পাস.*ফেল", r"চিনির\s*মূল্য", r"দাম.*বৃদ্ধি", r"হ্রাস\s*পেল"),
        "শতকরা বৃদ্ধি হ্রাস শতকরা হার নির্ণয় পাস ফেল"),
    SubTopicSpec("M_PROFIT_LOSS", "MATHEMATICAL-REASONING", "লাভ ও ক্ষতি",
        (r"লাভ", r"ক্ষতি", r"ক্রয়মূল্য", r"বিক্রয়মূল্য", r"কমিশন", r"ছাড়", r"ডিসকাউন্ট", r"মুনাফা.*বিক্রয়"),
        "লাভ ও ক্ষতি ক্রয়মূল্য বিক্রয়মূল্য শতকরা লাভ ক্ষতি ছাড়"),
    SubTopicSpec("M_INTEREST", "MATHEMATICAL-REASONING", "সরল ও চক্রবৃদ্ধি সুদ",
        (r"সুদ", r"সরল\s*মুনাফা", r"চক্রবৃদ্ধি", r"মুনাফা-?আসল", r"সুদ-?আসল", r"আসল\s*কত", r"মুনাফার\s*হার", r"I\s*=\s*Pnr"),
        "সরল সুদ চক্রবৃদ্ধি সুদ মুনাফা আসল I=Pnr"),
    SubTopicSpec("M_ALG_FORMULA", "MATHEMATICAL-REASONING", "বীজগাণিতিক সূত্র ও মান নির্ণয়",
        (r"মান\s*কত", r"a\s*\+\s*b", r"x\s*\+\s*\\frac\{?1\}?\{?x\}?", r"x\^2\s*\+\s*\\frac", r"x\^3", r"a\^2\s*\+\s*b\^2", r"a\^3\s*\+\s*b\^3", r"বর্গ\s*নির্ণয়", r"ঘন\s*নির্ণয়"),
        "বীজগাণিতিক সূত্র মান নির্ণয় বর্গ ও ঘনের সূত্র"),
    SubTopicSpec("M_FACTOR", "MATHEMATICAL-REASONING", "উৎপাদকে বিশ্লেষণ ও বহুপদী",
        (r"উৎপাদক", r"ভাগশেষ\s*উপপাদ্য", r"বহুপদী", r"রাশিটির\s*একটি\s*উৎপাদক"),
        "উৎপাদকে বিশ্লেষণ ভাগশেষ উপপাদ্য বহুপদী"),
    SubTopicSpec("M_EQUATION", "MATHEMATICAL-REASONING", "সরল ও দ্বিঘাত সমীকরণ",
        (r"সমীকরণ", r"সমাধান\s*কর", r"মূল\s*কোনটি", r"দ্বিঘাত", r"নিশ্চায়ক", r"x\s*এর\s*মান", r"y\s*এর\s*মান", r"সমীকরণের\s*মূল"),
        "সরল ও দ্বিঘাত সমীকরণ সমাধান x ও y এর মান নির্ণয়"),
    SubTopicSpec("M_INEQUALITY", "MATHEMATICAL-REASONING", "অসমতা ও পরমমান",
        (r"অসমতা", r"পরমমান", r"\|x", r"\\le", r"\\ge", r"<\s*\d", r">\s*\d", r"≤", r"≥", r"সমাধান\s*সেট.*<"),
        "অসমতা পরমমান সমাধান সেট সংখ্যারেখা"),
    SubTopicSpec("M_INDICES", "MATHEMATICAL-REASONING", "সূচক",
        (r"সূচক", r"2\^\{?x", r"3\^\{?x", r"4\^\{?x", r"5\^\{?x", r"a\^\{?x", r"\^\{?n", r"ঘাতের"),
        "সূচক ও ঘাতের নিয়ম সূচকীয় সমীকরণ"),
    SubTopicSpec("M_LOG", "MATHEMATICAL-REASONING", "লগারিদম",
        (r"\\log", r"\blog_", r"লগারিদম", r"লগ\s*এর\s*মান", r"\bln\b"),
        "লগারিদম log ভিত্তি সূচক থেকে লগ মান নির্ণয়"),
    SubTopicSpec("M_SERIES", "MATHEMATICAL-REASONING", "সমান্তর ও গুণোত্তর ধারা",
        (r"ধারা", r"সমান্তর", r"গুণোত্তর", r"তম\s*পদ", r"পদের\s*সমষ্টি", r"১\s*\+\s*২\s*\+", r"1\s*\+\s*2\s*\+", r"অসীম\s*গুণোত্তর"),
        "সমান্তর ধারা গুণোত্তর ধারা n-তম পদ ও সমষ্টি"),
    SubTopicSpec("M_SET_FUNC", "MATHEMATICAL-REASONING", "সেট, ভেনচিত্র ও ফাংশন",
        (r"সেট", r"উপসেট", r"প্রকৃত\s*উপসেট", r"শক্তি\s*সেট", r"ভেনচিত্র", r"\\cup", r"\\cap", r"∪", r"∩", r"ফাংশন", r"f\(x\)", r"ডোমেন", r"রেঞ্জ", r"বিপরীত\s*ফাংশন"),
        "সেট তত্ত্ব উপসেট ভেনচিত্র ফাংশন ডোমেন রেঞ্জ"),
    SubTopicSpec("M_PERM_COMB", "MATHEMATICAL-REASONING", "বিন্যাস ও সমাবেশ",
        (r"বিন্যাস", r"সমাবেশ", r"সাজানো\s*যায়", r"বাছাই", r"কমিটি\s*গঠন", r"কত\s*উপায়ে", r"করমর্দন", r"হ্যান্ডশেক", r"nPr", r"nCr", r"\^nP", r"\^nC", r"ফ্যাক্টরিয়াল"),
        "বিন্যাস ও সমাবেশ সাজানো বাছাই কমিটি গঠন nPr nCr"),
    SubTopicSpec("M_PROB", "MATHEMATICAL-REASONING", "সম্ভাব্যতা",
        (r"সম্ভাবনা", r"সম্ভাব্যতা", r"ছক্কা", r"মুদ্রা\s*নিক্ষেপ", r"তাস", r"দৈবচয়ন", r"বল\s*তোলা", r"probability"),
        "সম্ভাব্যতা ছক্কা মুদ্রা তাস ও দৈবচয়নে বল তোলার সম্ভাবনা"),
    SubTopicSpec("M_LINE_ANGLE", "MATHEMATICAL-REASONING", "রেখা ও কোণ",
        (r"পূরক\s*কোণ", r"সম্পূরক\s*কোণ", r"বিপ্রতীপ", r"সন্নিহিত", r"একান্তর", r"অনুরূপ\s*কোণ", r"স্থূলকোণ", r"সূক্ষ্মকোণ", r"প্রবৃদ্ধ", r"সমান্তরাল\s*রেখা", r"ছেদক"),
        "জ্যামিতি রেখা কোণ পূরক সম্পূরক বিপ্রতীপ একান্তর অনুরূপ কোণ"),
    SubTopicSpec("M_TRIANGLE", "MATHEMATICAL-REASONING", "ত্রিভুজ",
        (r"ত্রিভুজ", r"সমবাহু", r"সমদ্বিবাহু", r"সমকোণী", r"অতিভুজ", r"পিথাগোরাস", r"মধ্যমা", r"ভরকেন্দ্র", r"পরিকেন্দ্র", r"অন্তঃকেন্দ্র", r"লম্ববিন্দু", r"সদৃশকোণী"),
        "জ্যামিতি ত্রিভুজ সমবাহু সমকোণী পিথাগোরাস ত্রিভুজের ক্ষেত্রফল ও কোণ"),
    SubTopicSpec("M_QUAD_POLY", "MATHEMATICAL-REASONING", "চতুর্ভুজ ও বহুভুজ",
        (r"চতুর্ভুজ", r"বর্গক্ষেত্র", r"আয়তক্ষেত্র", r"রম্বস", r"সামান্তরিক", r"ট্রাপিজিয়াম", r"বহুভুজ", r"পঞ্চভুজ", r"ষড়ভুজ", r"সুষম\s*বহুভুজ", r"কর্ণের\s*সংখ্যা"),
        "চতুর্ভুজ বর্গক্ষেত্র আয়তক্ষেত্র রম্বস সামান্তরিক ট্রাপিজিয়াম বহুভুজ"),
    SubTopicSpec("M_CIRCLE", "MATHEMATICAL-REASONING", "বৃত্ত",
        (r"বৃত্ত", r"ব্যাসার্ধ", r"ব্যাস", r"পরিধি", r"জ্যা", r"স্পর্শক", r"বৃত্তচাপ", r"কেন্দ্রস্থ\s*কোণ", r"বৃত্তস্থ\s*কোণ", r"অর্ধবৃত্তস্থ"),
        "জ্যামিতি বৃত্ত ব্যাসার্ধ ব্যাস পরিধি জ্যা স্পর্শক কেন্দ্রস্থ ও বৃত্তস্থ কোণ"),
    SubTopicSpec("M_MENSUR_TRIG", "MATHEMATICAL-REASONING", "পরিমিতি, স্থানাঙ্ক ও ত্রিকোণমিতি",
        (r"ঘনক", r"আয়তাকার\s*ঘনবস্তু", r"বেলন", r"সিলিন্ডার", r"কোনক", r"গোলক", r"আয়তন", r"সমগ্রতল", r"পরিমিতি", r"স্থানাঙ্ক", r"ঢাল", r"সরলরেখার\s*সমীকরণ", r"ত্রিকোণমিতি", r"\\sin", r"\\cos", r"\\tan", r"\bsin\b", r"\bcos\b", r"\btan\b", r"উন্নতি\s*কোণ", r"অবনতি\s*কোণ"),
        "পরিমিতি আয়তন ঘনক বেলন গোলক স্থানাঙ্ক জ্যামিতি ঢাল ত্রিকোণমিতি sin cos tan"),

    # ===================== 11. MENTAL-ABILITY (মানসিক দক্ষতা) =====================
    SubTopicSpec("MA_NUM_SERIES", "MENTAL-ABILITY", "সংখ্যা ধারা ও লুপ্ত সংখ্যা",
        (r"পরবর্তী\s*সংখ্যা", r"লুপ্ত\s*সংখ্যা", r"প্রশ্নবোধক.*সংখ্যা", r"ধারাটির\s*পরবর্তী", r"শূন্যস্থানে\s*কোন\s*সংখ্যা", r"\d+\s*,\s*\d+\s*,\s*\d+"),
        "মানসিক দক্ষতা সংখ্যা ধারা লুপ্ত সংখ্যা পরবর্তী সংখ্যা নির্ণয়"),
    SubTopicSpec("MA_CODING_ALPHA", "MENTAL-ABILITY", "বর্ণ ধারা ও কোডিং-ডিকোডিং",
        (r"কোড", r"সাংকেতিক", r"সংকেত", r"সাজিয়ে", r"বর্ণমালা", r"বর্ণের\s*পর", r"পরবর্তী\s*অক্ষর", r"[A-Z]{3,}\s*=\s*\d+", r"বর্ণানুক্রমে"),
        "বর্ণ ধারা কোডিং ডিকোডিং সাংকেতিক ভাষা ইংরেজি বর্ণমালা"),
    SubTopicSpec("MA_BLOOD_REL", "MENTAL-ABILITY", "রক্তের সম্পর্ক",
        (r"সম্পর্ক\s*কী", r"কী\s*হয়", r"বাবা", r"মা", r"মামা", r"চাচা", r"ভাতিজা", r"ভাগ্নে", r"দাদা", r"নানা", r"শ্যালক", r"ভগ্নিপতি", r"ছেলে.*মেয়ে"),
        "রক্তের সম্পর্ক পারিবারিক সম্পর্ক পিতা মাতা ভাই বোন"),
    SubTopicSpec("MA_CLOCK", "MENTAL-ABILITY", "ঘড়ি ও কোণ নির্ণয়",
        (r"ঘড়ি", r"ঘণ্টা.*মিনিট.*কাঁটা", r"কাঁটার\s*মধ্যবর্তী\s*কোণ", r"সময়\s*কত"),
        "ঘড়ির ঘণ্টা ও মিনিটের কাঁটার মধ্যবর্তী কোণ ও সময় নির্ণয়"),
    SubTopicSpec("MA_CALENDAR", "MENTAL-ABILITY", "ক্যালেন্ডার ও বার নির্ণয়",
        (r"ক্যালেন্ডার", r"কোন\s*বার", r"শনিবার", r"রবিবার", r"সোমবার", r"মঙ্গলবার", r"বুধবার", r"বৃহস্পতিবার", r"শুক্রবার", r"লিপ\s*ইয়ার", r"অধিবর্ষ", r"গতকাল", r"আগামীকাল"),
        "ক্যালেন্ডার বার নির্ণয় অধিবর্ষ লিপ ইয়ার গতকাল আগামীকাল"),
    SubTopicSpec("MA_DIRECTION", "MENTAL-ABILITY", "দিক ও দূরত্ব নির্ণয়",
        (r"উত্তর\s*দিকে", r"দক্ষিণ\s*দিকে", r"পূর্ব\s*দিকে", r"পশ্চিম\s*দিকে", r"ডানে\s*ঘুরে", r"বামে\s*ঘুরে", r"কোন\s*দিকে\s*মুখ", r"যাত্রাস্থান\s*থেকে"),
        "দিক ও দূরত্ব নির্ণয় উত্তর দক্ষিণ পূর্ব পশ্চিম দিক"),
    SubTopicSpec("MA_MIRROR_WATER", "MENTAL-ABILITY", "দর্পণ ও পানি প্রতিবিম্ব",
        (r"আয়না", r"দর্পণ", r"প্রতিবিম্ব", r"পানিতে.*কেমন", r"mirror", r"water\s*image"),
        "আয়না দর্পণ ও পানি প্রতিবিম্ব mirror water image"),
    SubTopicSpec("MA_SPATIAL_MECH", "MENTAL-ABILITY", "চিত্র গণনা ও যান্ত্রিক দক্ষতা",
        (r"কয়টি\s*ত্রিভুজ", r"কয়টি\s*বর্গ", r"চিত্র", r"লিভার", r"পুলি", r"গিয়ার", r"চাকা", r"ভারসাম্য", r"দাঁড়িপাল্লা", r"ঘনক.*রঙ"),
        "চিত্র গণনা স্থানিক দক্ষতা যান্ত্রিক দক্ষতা লিভার পুলি গিয়ার"),
    SubTopicSpec("MA_VERBAL_SPELL", "MENTAL-ABILITY", "ভাষাগত বিচার, বানান ও Analogy",
        (r"বানান", r"spelling", r"analogy", r"সাদৃশ্য", r"ব্যতিক্রম", r"ভিন্নধর্মী", r"বেমানান", r"অর্থবোধক\s*শব্দ", r"অভিধান", r"প্রবাদ"),
        "ভাষাগত যৌক্তিক বিচার বানান শব্দ সাদৃশ্য Analogy ব্যতিক্রম শব্দ"),
    SubTopicSpec("MA_LOGIC_PUZZLE", "MENTAL-ABILITY", "যৌক্তিক অনুমান, পাজল ও সমস্যা সমাধান",
        (r"যুক্তি", r"সিদ্ধান্ত", r"বিবৃতি", r"পাজল", r"ক্রম", r"সারিতে", r"লম্বা", r"খাটো", r"ভারী", r"হালকা", r"হাত\s*মেলানো", r"বয়স"),
        "যৌক্তিক অনুমান সমস্যা সমাধান বিবৃতি ও সিদ্ধান্ত ক্রম নির্ণয় পাজল"),

    # ===================== 12. ETHICS, VALUES & GOOD GOVERNANCE =====================
    SubTopicSpec("ETH_VALUES", "ETHICS-VALUES-GOOD-GOVERNANCE", "নৈতিকতা ও মূল্যবোধের ধারণা",
        (r"মূল্যবোধ", r"নৈতিকতা", r"নীতিবিদ্যা", r"ইথিক্স", r"Ethics", r"Morality", r"আচরণবিধি", r"সামাজিক\s*মূল্যবোধ", r"ব্যক্তিগত\s*মূল্যবোধ"),
        "নৈতিকতা ও মূল্যবোধের সংজ্ঞা ধরন ও বৈশিষ্ট্য"),
    SubTopicSpec("ETH_PHILOSOPHERS", "ETHICS-VALUES-GOOD-GOVERNANCE", "দার্শনিক ও নৈতিক তত্ত্ব",
        (r"সক্রেটিস", r"প্লেটো", r"অ্যারিস্টটল", r"কান্ট", r"ইমানুয়েল", r"বেন্থাম", r"জন\s*স্টুয়ার্ট\s*মিল", r"উপযোগবাদ", r"রুশো", r"লক", r"হবস", r"ম্যাকিয়াভেলি", r"মন্টেস্কু", r"উক্তি.*দার্শনিক", r"রিপাবলিক", r"পলিটিক্স", r"দার্শনিক"),
        "সক্রেটিস প্লেটো অ্যারিস্টটল ইমানুয়েল কান্ট বেন্থাম মিল দার্শনিক তত্ত্ব ও উক্তি"),
    SubTopicSpec("ETH_GOVERNANCE", "ETHICS-VALUES-GOOD-GOVERNANCE", "সুশাসন ও এর উপাদান",
        (r"সুশাসন", r"Good\s*Governance", r"জবাবদিহিতা", r"স্বচ্ছতা", r"অংশগ্রহণ", r"দায়বদ্ধতা", r"ই-?গভর্ন্যান্স", r"সুশাসনের\s*উপাদান", r"সুশাসনের\s*অন্তরায়", r"দুর্নীতি"),
        "সুশাসন জবাবদিহিতা স্বচ্ছতা অংশগ্রহণ ই-গভর্ন্যান্স ও সুশাসনের প্রতিবন্ধকতা"),
    SubTopicSpec("ETH_INTL_GOV", "ETHICS-VALUES-GOOD-GOVERNANCE", "আন্তর্জাতিক সংস্থা ও সুশাসন (WB/UNDP)",
        (r"বিশ্বব্যাংক", r"World\s*Bank", r"\bUNDP\b", r"\bUNESCAP\b", r"\bIDA\b", r"জাতিসংঘ.*সুশাসন", r"১৯৮৯", r"সুশাসন.*প্রত্যয়"),
        "বিশ্বব্যাংক UNDP UNESCAP প্রদত্ত সুশাসনের সংজ্ঞা ও উপাদান"),
    SubTopicSpec("ETH_ADMIN_RIGHTS", "ETHICS-VALUES-GOOD-GOVERNANCE", "জনপ্রশাসন, মানবাধিকার ও আইনের শাসন",
        (r"জনপ্রশাসন", r"আমলাতন্ত্র", r"ম্যাক্স\s*ওয়েবার", r"সিভিল\s*সার্ভিস", r"মানবাধিকার", r"আইনের\s*শাসন", r"ন্যায়বিচার", r"নাগরিক\s*দায়িত্ব", r"স্বার্থের\s*দ্বন্দ্ব", r"কর্তব্য", r"শুদ্ধাচার", r"তথ্য\s*অধিকার"),
        "জনপ্রশাসনে নৈতিকতা আমলাতন্ত্র শুদ্ধাচার মানবাধিকার আইনের শাসন ও নাগরিক দায়িত্ব"),

    # ===================== 13. MEDICAL-SCIENCE (বিশেষ বিসিএস) =====================
    SubTopicSpec("MED_ANAT", "MEDICAL-SCIENCE", "Anatomy & Embryology",
        (r"artery", r"nerve", r"muscle", r"bone", r"vertebra", r"foramen", r"plexus", r"gland", r"ligament", r"cartilage", r"embryo", r"anatomy", r"cranial", r"femur", r"humerus", r"brachial", r"histology", r"epithelium"),
        "Medical Anatomy Embryology Histology bones muscles nerves arteries organs"),
    SubTopicSpec("MED_PHYSIO", "MEDICAL-SCIENCE", "Physiology & Biochemistry",
        (r"hormone", r"enzyme", r"vitamin", r"metabolism", r"glycolysis", r"krebs", r"insulin", r"thyroid", r"cardiac\s*output", r"ecg", r"hemoglobin", r"oxygen", r"coagulation", r"renal", r"gfr", r"action\s*potential", r"reflex", r"acid[-\s]*base", r"physiology", r"biochemistry", r"amino\s*acid", r"cholesterol", r"bilirubin"),
        "Medical Physiology and Biochemistry hormones enzymes metabolism cardiac renal respiratory"),
    SubTopicSpec("MED_PATH_MICRO", "MEDICAL-SCIENCE", "Pathology & Microbiology",
        (r"bacteria", r"virus", r"fungus", r"parasite", r"staph", r"strep", r"tuberculosis", r"malaria", r"hepatitis", r"hiv", r"vaccine", r"immunoglobulin", r"antibody", r"hypersensitivity", r"inflammation", r"necrosis", r"apoptosis", r"carcinoma", r"sarcoma", r"lymphoma", r"leukemia", r"biopsy", r"stain", r"gram", r"pathology", r"microbiology"),
        "Medical Pathology and Microbiology bacteria viruses immunology inflammation tumors"),
    SubTopicSpec("MED_PHARMA", "MEDICAL-SCIENCE", "Pharmacology",
        (r"drug", r"antibiotic", r"penicillin", r"aspirin", r"paracetamol", r"morphine", r"atropine", r"adrenaline", r"beta\s*blocker", r"diuretic", r"antidote", r"receptor", r"agonist", r"antagonist", r"half[-\s]*life", r"side\s*effect", r"toxicity", r"pharmacology", r"dose", r"steroid", r"warfarin", r"heparin"),
        "Medical Pharmacology drugs mechanism of action antibiotics antidotes side effects"),
    SubTopicSpec("MED_COMM", "MEDICAL-SCIENCE", "Community Medicine & Epidemiology",
        (r"epidemiology", r"incidence", r"prevalence", r"mortality", r"morbidity", r"screening", r"sensitivity", r"specificity", r"cohort", r"case[-\s]*control", r"epi\b", r"who\b", r"primary\s*health", r"sanitation", r"occupational", r"demography", r"prevention", r"quarantine", r"endemic", r"pandemic"),
        "Community Medicine Epidemiology biostatistics public health prevention screening"),
    SubTopicSpec("MED_MEDICINE", "MEDICAL-SCIENCE", "Medicine & Pediatrics",
        (r"diabetes", r"hypertension", r"asthma", r"copd", r"pneumonia", r"myocardial", r"heart\s*failure", r"stroke", r"cirrhosis", r"jaundice", r"anemia", r"anaemia", r"nephrotic", r"arthritis", r"meningitis", r"epilepsy", r"pediatric", r"neonate", r"newborn", r"infant", r"diarrhea", r"ors\b", r"dengue"),
        "Internal Medicine and Pediatrics clinical diagnosis treatment cardiovascular respiratory"),
    SubTopicSpec("MED_SURG_OBS", "MEDICAL-SCIENCE", "Surgery, Obs-Gynae & ENT/Eye",
        (r"surgery", r"hernia", r"appendicitis", r"gallstone", r"cholecystitis", r"fracture", r"shock", r"burn", r"ulcer", r"obstetric", r"pregnancy", r"eclampsia", r"placenta", r"uterus", r"ovary", r"cervix", r"menstru", r"contracept", r"glaucoma", r"cataract", r"otitis", r"tonsil", r"sinus"),
        "General Surgery Orthopedics Obstetrics Gynecology Ophthalmology ENT"),

    # ===================== 14. DENTAL-SCIENCE (বিশেষ বিসিএস) =====================
    SubTopicSpec("DEN_ANAT_HIST", "DENTAL-SCIENCE", "Oral Anatomy & Dental Histology",
        (r"enamel", r"dentin", r"cementum", r"pulp", r"eruption", r"tooth", r"molar", r"premolar", r"incisor", r"canine", r"tmj", r"mandible", r"maxilla", r"salivary", r"parotid", r"trigeminal", r"ameloblast", r"odontoblast", r"histology"),
        "Oral Anatomy Dental Histology enamel dentin pulp tooth eruption TMJ salivary glands"),
    SubTopicSpec("DEN_PATH_MED", "DENTAL-SCIENCE", "Oral Pathology & Oral Medicine",
        (r"caries", r"cyst", r"ameloblastoma", r"leukoplakia", r"lichen\s*planus", r"ulcer", r"candidiasis", r"squamous\s*cell", r"oral\s*cancer", r"biopsy", r"radiograph", r"x-?ray", r"sialolith", r"xerostomia", r"aphthous"),
        "Oral Pathology Oral Medicine dental caries cysts tumors oral lesions radiology"),
    SubTopicSpec("DEN_CONS_ENDO", "DENTAL-SCIENCE", "Conservative & Endodontics",
        (r"amalgam", r"composite", r"glass\s*ionomer", r"gic\b", r"cavity", r"black'?s", r"root\s*canal", r"endodont", r"gutta[-\s]*percha", r"pulpitis", r"apex", r"file\b", r"sodium\s*hypochlorite", r"calcium\s*hydroxide", r"matrix\s*band", r"restoration"),
        "Conservative Dentistry and Endodontics cavity preparation amalgam composite root canal therapy"),
    SubTopicSpec("DEN_PROSTHO", "DENTAL-SCIENCE", "Prosthodontics & Dental Materials",
        (r"denture", r"crown", r"bridge", r"pontic", r"abutment", r"impression", r"alginate", r"gypsum", r"plaster", r"acrylic", r"occlusion", r"vertical\s*dimension", r"articulator", r"implant", r"clasps?", r"kennedy", r"prostho"),
        "Prosthodontics complete partial denture crown bridge impression materials occlusion"),
    SubTopicSpec("DEN_PERIO", "DENTAL-SCIENCE", "Periodontology & Preventive",
        (r"gingiv", r"periodont", r"plaque", r"calculus", r"pocket", r"scaling", r"curettage", r"flap", r"fluoride", r"brush", r"furcation", r"mobility", r"bone\s*loss"),
        "Periodontology gingivitis periodontitis plaque calculus scaling fluoride prevention"),
    SubTopicSpec("DEN_SURG", "DENTAL-SCIENCE", "Oral & Maxillofacial Surgery",
        (r"extraction", r"forceps", r"elevator", r"impaction", r"third\s*molar", r"local\s*anesthe", r"lidocaine", r"lignocaine", r"nerve\s*block", r"dry\s*socket", r"alveolar\s*osteitis", r"fracture", r"le\s*fort", r"suture", r"abscess", r"ludwig", r"hemorrhage"),
        "Oral and Maxillofacial Surgery tooth extraction local anesthesia impaction fractures"),
    SubTopicSpec("DEN_ORTHO_PEDO", "DENTAL-SCIENCE", "Orthodontics & Pedodontics",
        (r"angle'?s\s*class", r"malocclusion", r"overjet", r"overbite", r"cephalometr", r"bracket", r"retainer", r"space\s*maintainer", r"deciduous", r"primary\s*tooth", r"pulpotomy", r"pulpectomy", r"stainless\s*steel\s*crown", r"orthodont", r"pedodont", r"cleft"),
        "Orthodontics and Pedodontics malocclusion Angle classification cephalometry primary teeth"),
]


class IndividualSubTopicClassifier:
    """Fast, accurate hybrid Regex + ONNX Dense Prototype classifier into atomic BCS topics."""

    def __init__(self) -> None:
        self.by_subject: dict[str, list[SubTopicSpec]] = {}
        self.compiled: dict[str, list[re.Pattern[str]]] = {}
        for spec in SUBTOPIC_SPECS:
            self.by_subject.setdefault(spec.subject_slug, []).append(spec)
            self.compiled[spec.sub_id] = [
                re.compile(p, flags=re.IGNORECASE) for p in spec.patterns
            ]
        self.spec_by_id: dict[str, SubTopicSpec] = {s.sub_id: s for s in SUBTOPIC_SPECS}

    def classify_all(
        self,
        questions: list[dict[str, Any]],
        enrich_map: dict[str, tuple[str, dict[str, Any]]],
    ) -> dict[str, SubTopicSpec]:
        """Classify all questions cleanly; returns map uid -> SubTopicSpec."""
        results: dict[str, SubTopicSpec] = {}
        unresolved: list[tuple[str, dict[str, Any], str]] = []

        for q in questions:
            uid = f"{q['exam_slug']}__q{int(q['question_number']):03d}"
            subj = q.get("subject_slug") or "BANGLADESH-AFFAIRS"
            specs = self.by_subject.get(subj)
            if not specs:
                continue

            # Build rich signal text: question (weighted 3x) + answer + shortcut + explanation
            q_txt = (q.get("question") or "").strip()
            ans_txt = (q.get("correct_answer_text") or "").strip()
            exp_txt = (q.get("explanation") or "").strip()
            formula_txt = ""
            enr = enrich_map.get(uid)
            if enr is not None:
                _, payload = enr
                formula_txt = (payload.get("shortcut_formula") or "") + " " + (payload.get("shortcut_technique") or "")
                exp_txt = exp_txt or (payload.get("detailed_solution") or payload.get("detailed_explanation") or "")

            best_spec: SubTopicSpec | None = None
            best_score = 0.0
            for spec in specs:
                sc = 0.0
                for rx in self.compiled[spec.sub_id]:
                    if rx.search(q_txt):
                        sc += 3.0
                    if ans_txt and rx.search(ans_txt):
                        sc += 1.5
                    if formula_txt and rx.search(formula_txt):
                        sc += 2.0
                    if exp_txt and rx.search(exp_txt[:500]):
                        sc += 1.0
                if sc > best_score:
                    best_score = sc
                    best_spec = spec

            if best_spec is not None and best_score >= 1.5:
                results[uid] = best_spec
            else:
                unresolved.append((uid, q, f"{q_txt} {ans_txt} {exp_txt[:220]}"))

        # Layer 2: Zero-shot local ONNX Dense Prototype matching for unresolved questions!
        if unresolved:
            try:
                from bcs_predictor.dense_index import (
                    DEFAULT_CACHE_PATH,
                    LocalONNXDenseStore,
                    center_and_normalize,
                    compute_corpus_mean,
                    format_bcs_question_text,
                )

                store = LocalONNXDenseStore(cache_path=DEFAULT_CACHE_PATH)
                # Compute mean from all BCS questions (already cached -> 0.2s!)
                all_bcs_vecs = store.encode(
                    [format_bcs_question_text(q) for q in questions], offline_only=True
                )
                mu = compute_corpus_mean(all_bcs_vecs)

                # Encode all sub-topic prototypes once (cached in SQLite after 1st run!)
                proto_vecs_raw = store.encode([s.prototype for s in SUBTOPIC_SPECS])
                proto_vecs = center_and_normalize(proto_vecs_raw, mu)
                proto_idx = {s.sub_id: i for i, s in enumerate(SUBTOPIC_SPECS)}

                unres_vecs_raw = store.encode([format_bcs_question_text(q) for _, q, _ in unresolved], offline_only=True)
                unres_vecs = center_and_normalize(unres_vecs_raw, mu)

                for i, (uid, q, _) in enumerate(unresolved):
                    subj = q.get("subject_slug") or "BANGLADESH-AFFAIRS"
                    specs = self.by_subject.get(subj) or []
                    if not specs:
                        continue
                    v = unres_vecs[i]
                    cand_idxs = [proto_idx[s.sub_id] for s in specs]
                    sims = proto_vecs[cand_idxs] @ v
                    best_k = int(np.argmax(sims))
                    results[uid] = specs[best_k]
            except Exception as exc:
                print(f"[SubTopic] Dense fallback skipped ({exc}); using subject default.")
                for uid, q, _ in unresolved:
                    subj = q.get("subject_slug") or "BANGLADESH-AFFAIRS"
                    specs = self.by_subject.get(subj) or []
                    if specs:
                        results[uid] = specs[0]

        return results
