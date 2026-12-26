import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Flame,
  Landmark,
  Layers,
  PlayCircle,
  Repeat,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
  Youtube,
  Zap,
} from 'lucide-react'
import type { BCSQuestion, PracticeRecord } from '../../types/question'
import type {
  PrepSubjectIndexItem,
  PrepTab,
  PrepTopicIndexItem,
  SubjectMasteryResult,
  TopicMasteryResult,
} from '../../types/prep'
import { getSubjectTheme, toBnNum } from '../../lib/prepThemes'
import { MasteryRing } from './MasteryRing'

export interface SubjectRoadmapViewProps {
  subject: PrepSubjectIndexItem
  allQuestions: BCSQuestion[]
  practiceMap: Record<string, PracticeRecord>
  completedTopics: Record<string, number>
  computeTopicMastery: (
    item: PrepTopicIndexItem,
    pastQs: BCSQuestion[],
    practiceMap: Record<string, PracticeRecord>,
    flashcardIds?: string[]
  ) => TopicMasteryResult
  computeSubjectMastery: (
    subject: PrepSubjectIndexItem,
    allQs: BCSQuestion[],
    practiceMap: Record<string, PracticeRecord>
  ) => SubjectMasteryResult
  onBackToHub: () => void
  onSelectTopic: (topicId: string, tab?: PrepTab) => void
  onOpenConstitution?: () => void
  onOpenVault?: (subjectSlug: string) => void
}

type TopicFilter = 'all' | 'tier1' | 'incomplete' | 'weak' | 'completed'

function formatRepeatPct(rate: number): number {
  if (!Number.isFinite(rate) || rate <= 0) return 0
  return Math.round(rate <= 1 ? rate * 100 : rate)
}

function formatPredictedMarks(marks: number): string {
  if (!Number.isFinite(marks) || marks <= 0) return '০'
  const rounded = Math.round(marks * 10) / 10
  return toBnNum(Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1))
}

export function SubjectRoadmapView({
  subject,
  allQuestions,
  practiceMap,
  completedTopics,
  computeTopicMastery,
  computeSubjectMastery,
  onBackToHub,
  onSelectTopic,
  onOpenConstitution,
  onOpenVault,
}: SubjectRoadmapViewProps) {
  const theme = getSubjectTheme(subject.slug)
  const SubjectIcon = theme.icon

  const [filter, setFilter] = useState<TopicFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [strategyOpen, setStrategyOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  )

  const questionsByTopic = useMemo(() => {
    const map = new Map<string, BCSQuestion[]>()
    for (const q of allQuestions) {
      if (q.subjectSlug !== subject.slug) continue
      const bucket = map.get(q.topicId)
      if (bucket) bucket.push(q)
      else map.set(q.topicId, [q])
    }
    return map
  }, [allQuestions, subject.slug])

  const subjectMastery = useMemo(
    () => computeSubjectMastery(subject, allQuestions, practiceMap),
    [computeSubjectMastery, subject, allQuestions, practiceMap]
  )

  const enrichedTopics = useMemo(() => {
    return subject.topics.map((topic, index) => {
      const pastQs = questionsByTopic.get(topic.topicId) ?? []
      const mastery = computeTopicMastery(topic, pastQs, practiceMap)
      const isCompleted = Boolean(completedTopics[topic.topicId])
      return {
        topic,
        orderNumber: index + 1,
        mastery,
        isCompleted,
      }
    })
  }, [subject.topics, questionsByTopic, computeTopicMastery, practiceMap, completedTopics])

  const filterCounts = useMemo(() => {
    let tier1 = 0
    let incomplete = 0
    let weak = 0
    let completed = 0
    for (const entry of enrichedTopics) {
      if (entry.topic.tier52 === 1) tier1 += 1
      if (entry.isCompleted) completed += 1
      else incomplete += 1
      if (entry.mastery.totalPct < 60) weak += 1
    }
    return {
      all: enrichedTopics.length,
      tier1,
      incomplete,
      weak,
      completed,
    }
  }, [enrichedTopics])

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return enrichedTopics.filter((entry) => {
      if (filter === 'tier1' && entry.topic.tier52 !== 1) return false
      if (filter === 'incomplete' && entry.isCompleted) return false
      if (filter === 'weak' && entry.mastery.totalPct >= 60) return false
      if (filter === 'completed' && !entry.isCompleted) return false

      if (q) {
        const hay = `${entry.topic.titleBn} ${entry.topic.syllabusUnit} ${entry.topic.topicId}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [enrichedTopics, filter, searchQuery])

  // Group filtered topics by syllabusUnit preserving original order
  const groupedUnits = useMemo(() => {
    const groups: {
      unitName: string
      items: typeof filteredTopics
    }[] = []
    const map = new Map<string, (typeof groups)[number]>()

    for (const entry of filteredTopics) {
      const unitName = entry.topic.syllabusUnit?.trim() || 'সিলেবাস অধ্যায়'
      let group = map.get(unitName)
      if (!group) {
        group = { unitName, items: [] }
        map.set(unitName, group)
        groups.push(group)
      }
      group.items.push(entry)
    }
    return groups
  }, [filteredTopics])

  // Recommended next topic (first incomplete Tier-1, else first incomplete, else first topic)
  const nextRecommendedTopic = useMemo(() => {
    return (
      enrichedTopics.find((e) => !e.isCompleted && e.topic.tier52 === 1)?.topic ??
      enrichedTopics.find((e) => !e.isCompleted)?.topic ??
      enrichedTopics[0]?.topic ??
      null
    )
  }, [enrichedTopics])

  const marksDelta = subject.marks50Plus - subject.marksClassic
  const totalHours = Math.max(1, Math.round((subject.totalEstimatedMinutes / 60) * 10) / 10)
  const hasStrategyData =
    subject.nctbBooks.length > 0 ||
    subject.recommendedBooks.length > 0 ||
    subject.topChannels.length > 0

  const isBangladeshAffairs = subject.slug === 'BANGLADESH-AFFAIRS'

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-8">
      {/* Breadcrumb */}
      <nav
        aria-label="ব্রেডক্রাম্ব"
        className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-[var(--ink-secondary)]"
      >
        <button
          type="button"
          onClick={onBackToHub}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 py-1 font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)]"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>প্রস্তুতি</span>
        </button>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
        <span className={`font-bold ${theme.textAccent} truncate`}>
          {subject.nameBn}
        </span>
      </nav>

      {/* Color-Coded Subject Hero Card */}
      <section className={`editorial-card rounded-2xl overflow-hidden ${theme.heroGradient}`}>
        <div className={`h-1.5 w-full ${theme.accentBar}`} />

        <div className="p-4 sm:p-6 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex items-start gap-3.5">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-sm ${theme.iconBg}`}
              >
                <SubjectIcon className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--ink-primary)] leading-tight">
                  {subject.nameBn}
                </h1>
                <p className="mt-0.5 text-xs sm:text-sm font-medium text-[var(--ink-secondary)]">
                  {subject.nameEn}
                </p>
              </div>
            </div>

            {/* 50th+ Marks vs Classic Marks + Stats */}
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold ${theme.badge}`}>
                ৫০তম+ নম্বর: {toBnNum(subject.marks50Plus)}
              </span>

              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--paper-border)] bg-[var(--paper-card)]/90 px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)]">
                পূর্বের নম্বর (৩৫–৪৭তম): {toBnNum(subject.marksClassic)}
              </span>

              {marksDelta > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">
                  <TrendingUp className="h-3.5 w-3.5" />
                  +{toBnNum(marksDelta)} বেড়েছে
                </span>
              )}
              {marksDelta < 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-stone-200/80 px-2.5 py-1 text-xs font-semibold text-stone-700 dark:bg-slate-700 dark:text-slate-300">
                  <TrendingDown className="h-3.5 w-3.5" />
                  −{toBnNum(Math.abs(marksDelta))} কমেছে
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-[var(--ink-secondary)]">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <BookOpen className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                {toBnNum(subjectMastery.completedTopics)} / {toBnNum(subject.topicCount)} টপিক সম্পন্ন
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Layers className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                {toBnNum(subject.pastQuestionCount)}টি বিগত বিসিএস প্রশ্ন
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Clock className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                ~{toBnNum(totalHours)} ঘণ্টা স্টাডি
              </span>
              {subjectMastery.dueFlashcards > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  রিভিউ কার্ড বাকি: {toBnNum(subjectMastery.dueFlashcards)}টি
                </span>
              )}
            </div>
          </div>

          {/* Right Mastery Ring + Primary Actions */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--paper-border)]/70 pt-4 lg:border-t-0 lg:pt-0 lg:justify-end">
            <MasteryRing
              percent={subjectMastery.pct}
              size="lg"
              strokeClass={theme.ringStroke}
              label="বিষয় দক্ষতা"
            />

            <div className="flex flex-col gap-2 min-w-[170px] flex-1 sm:flex-none">
              {nextRecommendedTopic && (
                <button
                  type="button"
                  onClick={() => onSelectTopic(nextRecommendedTopic.topicId, 'learn')}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-xs sm:text-sm font-bold shadow-sm transition-transform active:scale-[0.98] ${theme.buttonSolid}`}
                >
                  <span>
                    {subjectMastery.completedTopics > 0
                      ? 'পরবর্তী টপিক পড়ুন'
                      : 'প্রথম টপিক শুরু করুন'}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
              )}

              {onOpenVault && (
                <button
                  type="button"
                  onClick={() => onOpenVault(subject.slug)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-amber-300/80 bg-amber-50/90 px-3.5 text-xs sm:text-sm font-bold text-amber-950 hover:bg-amber-100 dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-200"
                >
                  <Zap className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>এই বিষয়ের শর্টকাট ভল্ট</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Special 166-Article Constitution Explorer Banner for Bangladesh Affairs */}
      {isBangladeshAffairs && (
        <section className="prep-nctb-box rounded-2xl p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm dark:bg-emerald-500 dark:text-slate-950">
              <Landmark className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-extrabold text-emerald-950 dark:text-emerald-100">
                  ১৬৬ অনুচ্ছেদের সংবিধান এক্সপ্লোরার
                </h2>
                <span className="rounded-full bg-emerald-700/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-900 dark:bg-emerald-400/20 dark:text-emerald-200">
                  ভাগ ১–১১
                </span>
              </div>
              <p className="mt-0.5 text-xs sm:text-sm text-emerald-900/90 dark:text-emerald-200/90">
                অনুচ্ছেদ নম্বর (যেমন ২৭, ৭০, ১১৮) সার্চ, বিসিএস গুরুত্বপূর্ণ ফিল্টার ও বাংলা-ইংরেজি পাঠ একসাথে পড়ুন।
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (onOpenConstitution) onOpenConstitution()
              else onSelectTopic('BD_CONSTITUTION_T', 'learn')
            }}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-emerald-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            <span>সংবিধান এক্সপ্লোরার খুলুন</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </section>
      )}

      {/* Collapsible / Compact Study Strategy Strip */}
      {hasStrategyData && (
        <section className="editorial-card rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setStrategyOpen((v) => !v)}
            aria-expanded={strategyOpen}
            className="flex w-full min-h-[50px] items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--paper-recessed)]/45"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className={`h-4 w-4 shrink-0 ${theme.textAccent}`} />
              <span className="text-sm font-bold text-[var(--ink-primary)] truncate">
                স্টাডি রোডম্যাপ রিসোর্স (NCTB, সহায়ক বই ও YouTube)
              </span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--ink-secondary)]">
              <span>{strategyOpen ? 'লুকান' : 'দেখুন'}</span>
              {strategyOpen ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          </button>

          {strategyOpen && (
            <div className="grid grid-cols-1 gap-3 border-t border-[var(--paper-border)] p-4 md:grid-cols-3">
              {/* NCTB Books */}
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3 dark:border-emerald-500/25 dark:bg-emerald-950/20">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-emerald-900 dark:text-emerald-300">
                  <BookOpenCheck className="h-4 w-4 shrink-0" />
                  <span>মূল NCTB পাঠ্যবই</span>
                </div>
                {subject.nctbBooks.length > 0 ? (
                  <ul className="space-y-1 text-xs leading-relaxed text-[var(--ink-primary)]">
                    {subject.nctbBooks.map((book, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                        <span>{book}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[var(--ink-muted)]">প্রযোজ্য নয়</p>
                )}
              </div>

              {/* Gold Books */}
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 dark:border-amber-500/25 dark:bg-amber-950/20">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-amber-900 dark:text-amber-300">
                  <BookMarked className="h-4 w-4 shrink-0" />
                  <span>সেরা রেফারেন্স বই</span>
                </div>
                {subject.recommendedBooks.length > 0 ? (
                  <ul className="space-y-1 text-xs leading-relaxed text-[var(--ink-primary)]">
                    {subject.recommendedBooks.map((book, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-600 dark:bg-amber-400" />
                        <span>{book}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[var(--ink-muted)]">প্রযোজ্য নয়</p>
                )}
              </div>

              {/* Top YouTube Channels */}
              <div className="rounded-xl border border-rose-200/80 bg-rose-50/60 p-3 dark:border-rose-500/25 dark:bg-rose-950/20">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-rose-900 dark:text-rose-300">
                  <Youtube className="h-4 w-4 shrink-0" />
                  <span>জনপ্রিয় YouTube চ্যানেল</span>
                </div>
                {subject.topChannels.length > 0 ? (
                  <ul className="space-y-1 text-xs leading-relaxed text-[var(--ink-primary)]">
                    {subject.topChannels.map((ch, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-600 dark:bg-rose-400" />
                        <span>{ch}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[var(--ink-muted)]">প্রযোজ্য নয়</p>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Search + Smart Filter Pills */}
      <section className="editorial-card rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`${subject.nameBn}-এর টপিক খুঁজুন...`}
            className="w-full min-h-[44px] rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] py-2 pl-9 pr-9 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="সার্চ মুছুন"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {(
            [
              { id: 'all', label: 'সব টপিক', count: filterCounts.all },
              { id: 'tier1', label: '৫২তম Tier-1', count: filterCounts.tier1 },
              { id: 'incomplete', label: 'অসম্পূর্ণ', count: filterCounts.incomplete },
              { id: 'weak', label: 'দুর্বল (<৬০%)', count: filterCounts.weak },
              { id: 'completed', label: 'সম্পন্ন', count: filterCounts.completed },
            ] as const
          ).map((pill) => {
            const active = filter === pill.id
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
                  active
                    ? `${theme.activeTab} border-transparent`
                    : 'border-[var(--paper-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    active
                      ? 'bg-white/20 text-white dark:bg-slate-950/20 dark:text-slate-950'
                      : 'bg-[var(--paper-recessed)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {toBnNum(pill.count)}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Syllabus-Unit Grouped Topic Cards */}
      {groupedUnits.length === 0 ? (
        <div className="editorial-card rounded-2xl p-8 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-[var(--ink-muted)]" />
          <p className="mt-2 text-sm font-bold text-[var(--ink-primary)]">
            এই ফিল্টারে কোনো টপিক পাওয়া যায়নি
          </p>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            সব টপিক দেখতে নিচের বাটনে ক্লিক করে ফিল্টার রিসেট করুন।
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all')
              setSearchQuery('')
            }}
            className={`mt-4 inline-flex min-h-[42px] items-center rounded-xl px-4 text-xs sm:text-sm font-bold ${theme.buttonSolid}`}
          >
            সব টপিক দেখুন
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedUnits.map((unit) => {
            const unitCompleted = unit.items.filter((i) => i.isCompleted).length
            return (
              <section key={unit.unitName} className="space-y-3">
                {/* Unit Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${theme.accentBar}`} />
                    <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-[var(--ink-primary)]">
                      {unit.unitName}
                    </h2>
                  </div>
                  <span className="rounded-full bg-[var(--paper-recessed)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink-secondary)]">
                    {toBnNum(unitCompleted)} / {toBnNum(unit.items.length)} সম্পন্ন
                  </span>
                </div>

                {/* Topic Cards */}
                <div className="grid grid-cols-1 gap-3">
                  {unit.items.map(({ topic, orderNumber, mastery, isCompleted }) => {
                    const repeatPct = formatRepeatPct(topic.repeatRate)
                    return (
                      <article
                        key={topic.topicId}
                        className={`editorial-card rounded-2xl p-4 transition-all ${theme.cardBorderHover} hover:shadow-md`}
                      >
                        <div className="flex flex-col gap-3.5 md:flex-row md:items-center md:justify-between">
                          {/* Topic Info */}
                          <div className="min-w-0 flex-1 space-y-2.5">
                            <div className="flex items-start gap-2.5">
                              <span
                                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                                  isCompleted
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                                    : theme.iconBg
                                }`}
                              >
                                {isCompleted ? (
                                  <CheckCircle2 className="h-4 w-4" />
                                ) : (
                                  toBnNum(String(orderNumber).padStart(2, '0'))
                                )}
                              </span>

                              <div className="min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => onSelectTopic(topic.topicId, 'learn')}
                                  className="text-left text-base font-extrabold leading-snug text-[var(--ink-primary)] hover:underline"
                                >
                                  {topic.titleBn}
                                </button>

                                {/* Exam & Priority Pills */}
                                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                  {isCompleted && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">
                                      <CheckCircle2 className="h-3 w-3" />
                                      সম্পন্ন
                                    </span>
                                  )}
                                  {topic.tier52 === 1 && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-900 dark:bg-orange-500/20 dark:text-orange-200">
                                      <Flame className="h-3 w-3" />
                                      ৫২তম Tier-1
                                    </span>
                                  )}
                                  {topic.tier52 === 2 && (
                                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                                      Tier-2
                                    </span>
                                  )}
                                  {topic.predicted52Marks > 0 && (
                                    <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${theme.badge}`}>
                                      সম্ভাব্য ~{formatPredictedMarks(topic.predicted52Marks)} নম্বর
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Stats Pills */}
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                              <span className="rounded-md bg-[var(--paper-recessed)] px-2 py-0.5">
                                বিগত বিসিএস: {toBnNum(topic.pastQuestionCount)}টি
                              </span>
                              {repeatPct > 0 && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-[var(--paper-recessed)] px-2 py-0.5">
                                  <Repeat className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                  রিপিট {toBnNum(repeatPct)}%
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--paper-recessed)] px-2 py-0.5">
                                <Clock className="h-3 w-3" />
                                ~{toBnNum(topic.estimatedMinutes)} মি.
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--paper-recessed)] px-2 py-0.5">
                                <Layers className="h-3 w-3" />
                                ফ্ল্যাশকার্ড {toBnNum(topic.flashcardCount)}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--paper-recessed)] px-2 py-0.5">
                                <Zap className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                                শর্টকাট {toBnNum(topic.shortcutCount)}
                              </span>
                              {mastery.dueFlashcards > 0 && (
                                <span className="rounded-md bg-amber-100 px-2 py-0.5 font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                                  Due: {toBnNum(mastery.dueFlashcards)}
                                </span>
                              )}
                            </div>

                            {/* Mastery Bar */}
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-semibold text-[var(--ink-secondary)]">
                                  টপিক দক্ষতা: <strong className="font-mono text-[var(--ink-primary)]">{toBnNum(mastery.totalPct)}%</strong>
                                </span>
                                <span className="hidden sm:inline text-[var(--ink-muted)]">
                                  পাঠ {toBnNum(mastery.lessonPct)}% · ফ্ল্যাশকার্ড {toBnNum(mastery.flashcardPct)}% · প্র্যাকটিস {toBnNum(mastery.practicePct)}%
                                </span>
                              </div>
                              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--paper-recessed)]">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${theme.progressBg}`}
                                  style={{ width: `${Math.max(0, Math.min(100, mastery.totalPct))}%` }}
                                />
                              </div>
                            </div>
                          </div>

                          {/* 1-Tap Action Buttons */}
                          <div className="grid grid-cols-2 gap-2 md:flex md:shrink-0 md:items-center">
                            <button
                              type="button"
                              onClick={() => onSelectTopic(topic.topicId, 'learn')}
                              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs sm:text-sm font-bold shadow-sm transition-transform active:scale-[0.98] ${theme.buttonSolid}`}
                            >
                              <BookOpen className="h-4 w-4 shrink-0" />
                              <span>পড়ুন</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectTopic(topic.topicId, 'practice')}
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-4 text-xs sm:text-sm font-bold text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)] active:scale-[0.98]"
                            >
                              <PlayCircle className={`h-4 w-4 shrink-0 ${theme.textAccent}`} />
                              <span>প্র্যাকটিস</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
