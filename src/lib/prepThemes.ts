import {
  Atom,
  BookMarked,
  BookOpen,
  Brain,
  Cpu,
  Feather,
  Globe2,
  Landmark,
  Languages,
  Mountain,
  Scale,
  ScrollText,
  Sigma,
  type LucideIcon,
} from 'lucide-react'

export const CORE_SUBJECT_SLUGS = [
  'BANGLA-LANGUAGE',
  'BANGLA-LITERATURE',
  'ENGLISH-LANGUAGE',
  'ENGLISH-LITERATURE',
  'BANGLADESH-AFFAIRS',
  'INTERNATIONAL-AFFAIRS',
  'GEOGRAPHY-ENVIRONMENT-AND-DIGESTER-MANAGEMENT',
  'GENERAL-SCIENCE',
  'COMPUTER-AND-INFORMATION-TECHNOLOGY',
  'MATHEMATICAL-REASONING',
  'MENTAL-ABILITY',
  'ETHICS-VALUES-GOOD-GOVERNANCE',
] as const

export type CoreSubjectSlug = (typeof CORE_SUBJECT_SLUGS)[number]

/** Official 50th+ Revised BCS Preliminary Syllabus Marks (Total = 200) */
export const SUBJECT_MARKS_50PLUS: Record<string, number> = {
  'BANGLA-LANGUAGE': 15,
  'BANGLA-LITERATURE': 15,
  'ENGLISH-LANGUAGE': 15,
  'ENGLISH-LITERATURE': 15,
  'BANGLADESH-AFFAIRS': 25,
  'INTERNATIONAL-AFFAIRS': 25,
  'GEOGRAPHY-ENVIRONMENT-AND-DIGESTER-MANAGEMENT': 10,
  'GENERAL-SCIENCE': 15,
  'COMPUTER-AND-INFORMATION-TECHNOLOGY': 15,
  'MATHEMATICAL-REASONING': 20,
  'MENTAL-ABILITY': 15,
  'ETHICS-VALUES-GOOD-GOVERNANCE': 15,
}

/** Classic 35th–47th BCS Preliminary Syllabus Marks (Total = 200) */
export const SUBJECT_MARKS_CLASSIC: Record<string, number> = {
  'BANGLA-LANGUAGE': 15,
  'BANGLA-LITERATURE': 20,
  'ENGLISH-LANGUAGE': 20,
  'ENGLISH-LITERATURE': 15,
  'BANGLADESH-AFFAIRS': 30,
  'INTERNATIONAL-AFFAIRS': 20,
  'GEOGRAPHY-ENVIRONMENT-AND-DIGESTER-MANAGEMENT': 10,
  'GENERAL-SCIENCE': 15,
  'COMPUTER-AND-INFORMATION-TECHNOLOGY': 15,
  'MATHEMATICAL-REASONING': 15,
  'MENTAL-ABILITY': 15,
  'ETHICS-VALUES-GOOD-GOVERNANCE': 10,
}

export interface SubjectTheme {
  slug: string
  colorKey: string
  nameBn: string
  nameEn: string
  icon: LucideIcon
  marks50Plus: number
  marksClassic: number
  marksDelta: number
  accentBar: string
  accentStripe: string
  heroGradient: string
  cardBorderHover: string
  iconBg: string
  badge: string
  textAccent: string
  progressBg: string
  ringStroke: string
  activeTab: string
  buttonSolid: string
  softSurface: string
}

export const SUBJECT_THEMES: Record<string, SubjectTheme> = {
  'BANGLA-LANGUAGE': {
    slug: 'BANGLA-LANGUAGE',
    colorKey: 'rose',
    nameBn: 'বাংলা ভাষা ও ব্যাকরণ',
    nameEn: 'Bangla Language',
    icon: Feather,
    marks50Plus: 15,
    marksClassic: 15,
    marksDelta: 0,
    accentBar: 'bg-rose-600 dark:bg-rose-400',
    accentStripe: 'border-l-rose-600 dark:border-l-rose-400',
    heroGradient:
      'bg-gradient-to-br from-rose-50/90 via-white to-rose-50/40 dark:from-rose-950/35 dark:via-[#181c24] dark:to-rose-950/15',
    cardBorderHover: 'hover:border-rose-400/70 dark:hover:border-rose-500/60',
    iconBg: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
    badge:
      'bg-rose-50 text-rose-800 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    textAccent: 'text-rose-700 dark:text-rose-400',
    progressBg: 'bg-rose-600 dark:bg-rose-400',
    ringStroke: 'stroke-rose-600 dark:stroke-rose-400',
    activeTab:
      'bg-rose-700 text-white shadow-sm dark:bg-rose-500 dark:text-slate-950',
    buttonSolid:
      'bg-rose-700 text-white hover:bg-rose-800 dark:bg-rose-500 dark:text-slate-950 dark:hover:bg-rose-400',
    softSurface:
      'bg-rose-50/70 border-rose-200/80 dark:bg-rose-950/25 dark:border-rose-500/30',
  },
  'BANGLA-LITERATURE': {
    slug: 'BANGLA-LITERATURE',
    colorKey: 'orange',
    nameBn: 'বাংলা সাহিত্য',
    nameEn: 'Bangla Literature',
    icon: BookMarked,
    marks50Plus: 15,
    marksClassic: 20,
    marksDelta: -5,
    accentBar: 'bg-orange-600 dark:bg-orange-400',
    accentStripe: 'border-l-orange-600 dark:border-l-orange-400',
    heroGradient:
      'bg-gradient-to-br from-orange-50/90 via-white to-orange-50/40 dark:from-orange-950/35 dark:via-[#181c24] dark:to-orange-950/15',
    cardBorderHover: 'hover:border-orange-400/70 dark:hover:border-orange-500/60',
    iconBg: 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300',
    badge:
      'bg-orange-50 text-orange-800 border-orange-200/80 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
    textAccent: 'text-orange-700 dark:text-orange-400',
    progressBg: 'bg-orange-600 dark:bg-orange-400',
    ringStroke: 'stroke-orange-600 dark:stroke-orange-400',
    activeTab:
      'bg-orange-700 text-white shadow-sm dark:bg-orange-500 dark:text-slate-950',
    buttonSolid:
      'bg-orange-700 text-white hover:bg-orange-800 dark:bg-orange-500 dark:text-slate-950 dark:hover:bg-orange-400',
    softSurface:
      'bg-orange-50/70 border-orange-200/80 dark:bg-orange-950/25 dark:border-orange-500/30',
  },
  'ENGLISH-LANGUAGE': {
    slug: 'ENGLISH-LANGUAGE',
    colorKey: 'indigo',
    nameBn: 'English Language',
    nameEn: 'English Language',
    icon: Languages,
    marks50Plus: 15,
    marksClassic: 20,
    marksDelta: -5,
    accentBar: 'bg-indigo-600 dark:bg-indigo-400',
    accentStripe: 'border-l-indigo-600 dark:border-l-indigo-400',
    heroGradient:
      'bg-gradient-to-br from-indigo-50/90 via-white to-indigo-50/40 dark:from-indigo-950/35 dark:via-[#181c24] dark:to-indigo-950/15',
    cardBorderHover: 'hover:border-indigo-400/70 dark:hover:border-indigo-500/60',
    iconBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
    badge:
      'bg-indigo-50 text-indigo-800 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
    textAccent: 'text-indigo-700 dark:text-indigo-400',
    progressBg: 'bg-indigo-600 dark:bg-indigo-400',
    ringStroke: 'stroke-indigo-600 dark:stroke-indigo-400',
    activeTab:
      'bg-indigo-700 text-white shadow-sm dark:bg-indigo-500 dark:text-slate-950',
    buttonSolid:
      'bg-indigo-700 text-white hover:bg-indigo-800 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400',
    softSurface:
      'bg-indigo-50/70 border-indigo-200/80 dark:bg-indigo-950/25 dark:border-indigo-500/30',
  },
  'ENGLISH-LITERATURE': {
    slug: 'ENGLISH-LITERATURE',
    colorKey: 'violet',
    nameBn: 'English Literature',
    nameEn: 'English Literature',
    icon: ScrollText,
    marks50Plus: 15,
    marksClassic: 15,
    marksDelta: 0,
    accentBar: 'bg-violet-600 dark:bg-violet-400',
    accentStripe: 'border-l-violet-600 dark:border-l-violet-400',
    heroGradient:
      'bg-gradient-to-br from-violet-50/90 via-white to-violet-50/40 dark:from-violet-950/35 dark:via-[#181c24] dark:to-violet-950/15',
    cardBorderHover: 'hover:border-violet-400/70 dark:hover:border-violet-500/60',
    iconBg: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
    badge:
      'bg-violet-50 text-violet-800 border-violet-200/80 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
    textAccent: 'text-violet-700 dark:text-violet-400',
    progressBg: 'bg-violet-600 dark:bg-violet-400',
    ringStroke: 'stroke-violet-600 dark:stroke-violet-400',
    activeTab:
      'bg-violet-700 text-white shadow-sm dark:bg-violet-500 dark:text-slate-950',
    buttonSolid:
      'bg-violet-700 text-white hover:bg-violet-800 dark:bg-violet-500 dark:text-slate-950 dark:hover:bg-violet-400',
    softSurface:
      'bg-violet-50/70 border-violet-200/80 dark:bg-violet-950/25 dark:border-violet-500/30',
  },
  'BANGLADESH-AFFAIRS': {
    slug: 'BANGLADESH-AFFAIRS',
    colorKey: 'emerald',
    nameBn: 'বাংলাদেশ বিষয়াবলি',
    nameEn: 'Bangladesh Affairs',
    icon: Landmark,
    marks50Plus: 25,
    marksClassic: 30,
    marksDelta: -5,
    accentBar: 'bg-emerald-600 dark:bg-emerald-400',
    accentStripe: 'border-l-emerald-600 dark:border-l-emerald-400',
    heroGradient:
      'bg-gradient-to-br from-emerald-50/90 via-white to-emerald-50/40 dark:from-emerald-950/35 dark:via-[#181c24] dark:to-emerald-950/15',
    cardBorderHover: 'hover:border-emerald-400/70 dark:hover:border-emerald-500/60',
    iconBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    badge:
      'bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    textAccent: 'text-emerald-700 dark:text-emerald-400',
    progressBg: 'bg-emerald-600 dark:bg-emerald-400',
    ringStroke: 'stroke-emerald-600 dark:stroke-emerald-400',
    activeTab:
      'bg-emerald-700 text-white shadow-sm dark:bg-emerald-500 dark:text-slate-950',
    buttonSolid:
      'bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400',
    softSurface:
      'bg-emerald-50/70 border-emerald-200/80 dark:bg-emerald-950/25 dark:border-emerald-500/30',
  },
  'INTERNATIONAL-AFFAIRS': {
    slug: 'INTERNATIONAL-AFFAIRS',
    colorKey: 'sky',
    nameBn: 'আন্তর্জাতিক বিষয়াবলি',
    nameEn: 'International Affairs',
    icon: Globe2,
    marks50Plus: 25,
    marksClassic: 20,
    marksDelta: 5,
    accentBar: 'bg-sky-600 dark:bg-sky-400',
    accentStripe: 'border-l-sky-600 dark:border-l-sky-400',
    heroGradient:
      'bg-gradient-to-br from-sky-50/90 via-white to-sky-50/40 dark:from-sky-950/35 dark:via-[#181c24] dark:to-sky-950/15',
    cardBorderHover: 'hover:border-sky-400/70 dark:hover:border-sky-500/60',
    iconBg: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    badge:
      'bg-sky-50 text-sky-800 border-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    textAccent: 'text-sky-700 dark:text-sky-400',
    progressBg: 'bg-sky-600 dark:bg-sky-400',
    ringStroke: 'stroke-sky-600 dark:stroke-sky-400',
    activeTab:
      'bg-sky-700 text-white shadow-sm dark:bg-sky-500 dark:text-slate-950',
    buttonSolid:
      'bg-sky-700 text-white hover:bg-sky-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400',
    softSurface:
      'bg-sky-50/70 border-sky-200/80 dark:bg-sky-950/25 dark:border-sky-500/30',
  },
  'GEOGRAPHY-ENVIRONMENT-AND-DIGESTER-MANAGEMENT': {
    slug: 'GEOGRAPHY-ENVIRONMENT-AND-DIGESTER-MANAGEMENT',
    colorKey: 'teal',
    nameBn: 'ভূগোল, পরিবেশ ও দুর্যোগ',
    nameEn: 'Geography, Environment & Disaster',
    icon: Mountain,
    marks50Plus: 10,
    marksClassic: 10,
    marksDelta: 0,
    accentBar: 'bg-teal-600 dark:bg-teal-400',
    accentStripe: 'border-l-teal-600 dark:border-l-teal-400',
    heroGradient:
      'bg-gradient-to-br from-teal-50/90 via-white to-teal-50/40 dark:from-teal-950/35 dark:via-[#181c24] dark:to-teal-950/15',
    cardBorderHover: 'hover:border-teal-400/70 dark:hover:border-teal-500/60',
    iconBg: 'bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300',
    badge:
      'bg-teal-50 text-teal-800 border-teal-200/80 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
    textAccent: 'text-teal-700 dark:text-teal-400',
    progressBg: 'bg-teal-600 dark:bg-teal-400',
    ringStroke: 'stroke-teal-600 dark:stroke-teal-400',
    activeTab:
      'bg-teal-700 text-white shadow-sm dark:bg-teal-500 dark:text-slate-950',
    buttonSolid:
      'bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400',
    softSurface:
      'bg-teal-50/70 border-teal-200/80 dark:bg-teal-950/25 dark:border-teal-500/30',
  },
  'GENERAL-SCIENCE': {
    slug: 'GENERAL-SCIENCE',
    colorKey: 'cyan',
    nameBn: 'সাধারণ বিজ্ঞান',
    nameEn: 'General Science',
    icon: Atom,
    marks50Plus: 15,
    marksClassic: 15,
    marksDelta: 0,
    accentBar: 'bg-cyan-600 dark:bg-cyan-400',
    accentStripe: 'border-l-cyan-600 dark:border-l-cyan-400',
    heroGradient:
      'bg-gradient-to-br from-cyan-50/90 via-white to-cyan-50/40 dark:from-cyan-950/35 dark:via-[#181c24] dark:to-cyan-950/15',
    cardBorderHover: 'hover:border-cyan-400/70 dark:hover:border-cyan-500/60',
    iconBg: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300',
    badge:
      'bg-cyan-50 text-cyan-800 border-cyan-200/80 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30',
    textAccent: 'text-cyan-700 dark:text-cyan-400',
    progressBg: 'bg-cyan-600 dark:bg-cyan-400',
    ringStroke: 'stroke-cyan-600 dark:stroke-cyan-400',
    activeTab:
      'bg-cyan-700 text-white shadow-sm dark:bg-cyan-500 dark:text-slate-950',
    buttonSolid:
      'bg-cyan-700 text-white hover:bg-cyan-800 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400',
    softSurface:
      'bg-cyan-50/70 border-cyan-200/80 dark:bg-cyan-950/25 dark:border-cyan-500/30',
  },
  'COMPUTER-AND-INFORMATION-TECHNOLOGY': {
    slug: 'COMPUTER-AND-INFORMATION-TECHNOLOGY',
    colorKey: 'blue',
    nameBn: 'কম্পিউটার ও তথ্যপ্রযুক্তি',
    nameEn: 'Computer & ICT',
    icon: Cpu,
    marks50Plus: 15,
    marksClassic: 15,
    marksDelta: 0,
    accentBar: 'bg-blue-600 dark:bg-blue-400',
    accentStripe: 'border-l-blue-600 dark:border-l-blue-400',
    heroGradient:
      'bg-gradient-to-br from-blue-50/90 via-white to-blue-50/40 dark:from-blue-950/35 dark:via-[#181c24] dark:to-blue-950/15',
    cardBorderHover: 'hover:border-blue-400/70 dark:hover:border-blue-500/60',
    iconBg: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
    badge:
      'bg-blue-50 text-blue-800 border-blue-200/80 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
    textAccent: 'text-blue-700 dark:text-blue-400',
    progressBg: 'bg-blue-600 dark:bg-blue-400',
    ringStroke: 'stroke-blue-600 dark:stroke-blue-400',
    activeTab:
      'bg-blue-700 text-white shadow-sm dark:bg-blue-500 dark:text-slate-950',
    buttonSolid:
      'bg-blue-700 text-white hover:bg-blue-800 dark:bg-blue-500 dark:text-slate-950 dark:hover:bg-blue-400',
    softSurface:
      'bg-blue-50/70 border-blue-200/80 dark:bg-blue-950/25 dark:border-blue-500/30',
  },
  'MATHEMATICAL-REASONING': {
    slug: 'MATHEMATICAL-REASONING',
    colorKey: 'amber',
    nameBn: 'গাণিতিক যুক্তি',
    nameEn: 'Mathematical Reasoning',
    icon: Sigma,
    marks50Plus: 20,
    marksClassic: 15,
    marksDelta: 5,
    accentBar: 'bg-amber-600 dark:bg-amber-400',
    accentStripe: 'border-l-amber-600 dark:border-l-amber-400',
    heroGradient:
      'bg-gradient-to-br from-amber-50/90 via-white to-amber-50/40 dark:from-amber-950/35 dark:via-[#181c24] dark:to-amber-950/15',
    cardBorderHover: 'hover:border-amber-400/70 dark:hover:border-amber-500/60',
    iconBg: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
    badge:
      'bg-amber-50 text-amber-900 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    textAccent: 'text-amber-700 dark:text-amber-400',
    progressBg: 'bg-amber-600 dark:bg-amber-400',
    ringStroke: 'stroke-amber-600 dark:stroke-amber-400',
    activeTab:
      'bg-amber-700 text-white shadow-sm dark:bg-amber-500 dark:text-slate-950',
    buttonSolid:
      'bg-amber-700 text-white hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400',
    softSurface:
      'bg-amber-50/70 border-amber-200/80 dark:bg-amber-950/25 dark:border-amber-500/30',
  },
  'MENTAL-ABILITY': {
    slug: 'MENTAL-ABILITY',
    colorKey: 'fuchsia',
    nameBn: 'মানসিক দক্ষতা',
    nameEn: 'Mental Ability',
    icon: Brain,
    marks50Plus: 15,
    marksClassic: 15,
    marksDelta: 0,
    accentBar: 'bg-fuchsia-600 dark:bg-fuchsia-400',
    accentStripe: 'border-l-fuchsia-600 dark:border-l-fuchsia-400',
    heroGradient:
      'bg-gradient-to-br from-fuchsia-50/90 via-white to-fuchsia-50/40 dark:from-fuchsia-950/35 dark:via-[#181c24] dark:to-fuchsia-950/15',
    cardBorderHover: 'hover:border-fuchsia-400/70 dark:hover:border-fuchsia-500/60',
    iconBg: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-500/15 dark:text-fuchsia-300',
    badge:
      'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200/80 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 dark:border-fuchsia-500/30',
    textAccent: 'text-fuchsia-700 dark:text-fuchsia-400',
    progressBg: 'bg-fuchsia-600 dark:bg-fuchsia-400',
    ringStroke: 'stroke-fuchsia-600 dark:stroke-fuchsia-400',
    activeTab:
      'bg-fuchsia-700 text-white shadow-sm dark:bg-fuchsia-500 dark:text-slate-950',
    buttonSolid:
      'bg-fuchsia-700 text-white hover:bg-fuchsia-800 dark:bg-fuchsia-500 dark:text-slate-950 dark:hover:bg-fuchsia-400',
    softSurface:
      'bg-fuchsia-50/70 border-fuchsia-200/80 dark:bg-fuchsia-950/25 dark:border-fuchsia-500/30',
  },
  'ETHICS-VALUES-GOOD-GOVERNANCE': {
    slug: 'ETHICS-VALUES-GOOD-GOVERNANCE',
    colorKey: 'yellow',
    nameBn: 'নৈতিকতা, মূল্যবোধ ও সুশাসন',
    nameEn: 'Ethics, Values & Good Governance',
    icon: Scale,
    marks50Plus: 15,
    marksClassic: 10,
    marksDelta: 5,
    accentBar: 'bg-yellow-600 dark:bg-yellow-400',
    accentStripe: 'border-l-yellow-600 dark:border-l-yellow-400',
    heroGradient:
      'bg-gradient-to-br from-yellow-50/90 via-white to-yellow-50/40 dark:from-yellow-950/35 dark:via-[#181c24] dark:to-yellow-950/15',
    cardBorderHover: 'hover:border-yellow-500/70 dark:hover:border-yellow-400/60',
    iconBg: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-500/15 dark:text-yellow-300',
    badge:
      'bg-yellow-50 text-yellow-900 border-yellow-300/80 dark:bg-yellow-500/15 dark:text-yellow-300 dark:border-yellow-500/30',
    textAccent: 'text-yellow-700 dark:text-yellow-400',
    progressBg: 'bg-yellow-600 dark:bg-yellow-400',
    ringStroke: 'stroke-yellow-600 dark:stroke-yellow-400',
    activeTab:
      'bg-yellow-700 text-white shadow-sm dark:bg-yellow-500 dark:text-slate-950',
    buttonSolid:
      'bg-yellow-700 text-white hover:bg-yellow-800 dark:bg-yellow-500 dark:text-slate-950 dark:hover:bg-yellow-400',
    softSurface:
      'bg-yellow-50/70 border-yellow-200/80 dark:bg-yellow-950/25 dark:border-yellow-500/30',
  },
}

const FALLBACK_THEME: SubjectTheme = {
  slug: 'DEFAULT',
  colorKey: 'teal',
  nameBn: 'বিসিএস প্রস্তুতি',
  nameEn: 'BCS Preparation',
  icon: BookOpen,
  marks50Plus: 0,
  marksClassic: 0,
  marksDelta: 0,
  accentBar: 'bg-teal-600 dark:bg-teal-400',
  accentStripe: 'border-l-teal-600 dark:border-l-teal-400',
  heroGradient:
    'bg-gradient-to-br from-teal-50/90 via-white to-teal-50/40 dark:from-teal-950/35 dark:via-[#181c24] dark:to-teal-950/15',
  cardBorderHover: 'hover:border-teal-400/70 dark:hover:border-teal-500/60',
  iconBg: 'bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300',
  badge:
    'bg-teal-50 text-teal-800 border-teal-200/80 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
  textAccent: 'text-teal-700 dark:text-teal-400',
  progressBg: 'bg-teal-600 dark:bg-teal-400',
  ringStroke: 'stroke-teal-600 dark:stroke-teal-400',
  activeTab:
    'bg-teal-700 text-white shadow-sm dark:bg-teal-500 dark:text-slate-950',
  buttonSolid:
    'bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400',
  softSurface:
    'bg-teal-50/70 border-teal-200/80 dark:bg-teal-950/25 dark:border-teal-500/30',
}

export function getSubjectTheme(slug: string): SubjectTheme {
  return SUBJECT_THEMES[slug] ?? FALLBACK_THEME
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const

/** Converts ASCII digits (0-9) in a number or string into Bengali numerals (০-৯). */
export function toBnNum(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d)
}
