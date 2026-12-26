import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  HardDriveDownload,
  Landmark,
  Layers,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react'
import type {
  FlashcardSrsState,
  OverallReadinessResult,
  PrepIndex,
  PrepLastVisited,
  PrepSubjectIndexItem,
  PrepTab,
  PrepTopicIndexItem,
} from '../../types/prep'
import { getSubjectTheme, toBnNum } from '../../lib/prepThemes'
import { preloadSubjectPrepBundle } from '../../lib/prepLoader'
import { MasteryRing } from './MasteryRing'

type SubjectFilterMode = 'all' | 'marks_up' | 'in_progress' | 'incomplete'

export interface PrepHubViewProps {
  prepIndex: PrepIndex
  completedTopics: Record<string, number>
  flashcardSrs: Record<string, FlashcardSrsState>
  lastVisited: PrepLastVisited | null
  dailyStreak: number
  mistakeCount: number
  readiness: OverallReadinessResult
  onSelectSubject: (subjectSlug: string) => void
  onSelectTopic: (subjectSlug: string, topicId: string, tab?: PrepTab) => void
  onOpenVault: (subjectSlug?: string | null) => void
  onOpenConstitution: () => void
  onOpenBackup: () => void
  onOpenMistakesPractice: () => void
}

const TAB_LABELS_BN: Record<PrepTab, string> = {
  learn: 'পড়ুন (মূল পাঠ)',
  shortcuts: 'শর্টকাট ও ছন্দ',
  flashcards: 'ফ্ল্যাশকার্ড SRS',
  practice: 'টপিক প্র্যাকটিস',
}

interface TopicSearchEntry {
  subject: PrepSubjectIndexItem
  topic: PrepTopicIndexItem
  searchHaystack: string
}

export function PrepHubView({
  prepIndex,
  completedTopics,
  flashcardSrs,
  lastVisited,
  dailyStreak,
  mistakeCount,
  readiness,
  onSelectSubject,
  onSelectTopic,
  onOpenVault,
  onOpenConstitution,
  onOpenBackup,
  onOpenMistakesPractice,
}: PrepHubViewProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [subjectFilter, setSubjectFilter] = useState<SubjectFilterMode>('all')

  const flatTopics = useMemo<TopicSearchEntry[]>(() => {
    const list: TopicSearchEntry[] = []
    for (const subject of prepIndex.subjects) {
      for (const topic of subject.topics) {
        list.push({
          subject,
          topic,
          searchHaystack: `${topic.titleBn} ${topic.syllabusUnit} ${topic.topicId} ${subject.nameBn} ${subject.nameEn}`.toLowerCase(),
        })
      }
    }
    return list
  }, [prepIndex.subjects])

  // Resolve Continue Studying CTA (lastVisited or highest-impact incomplete Tier-1 starter)
  const continueTarget = useMemo(() => {
    if (lastVisited) {
      const subject = prepIndex.subjects.find(
        (s) => s.slug === lastVisited.subjectSlug
      )
      const topic = subject?.topics.find((t) => t.topicId === lastVisited.topicId)
      if (subject && topic) {
        return {
          isResume: true,
          subject,
          topic,
          tab: lastVisited.tab,
        }
      }
    }

    // Smart Tier-1 starter recommendation (prefers high-mark 50th+ subjects & top predicted Tier-1 topic)
    let best: { subject: PrepSubjectIndexItem; topic: PrepTopicIndexItem; score: number } | null =
      null
    for (const subject of prepIndex.subjects) {
      for (const topic of subject.topics) {
        if (completedTopics[topic.topicId]) continue
        const tierBoost = topic.tier52 === 1 ? 100 : topic.tier52 === 2 ? 40 : 0
        const score =
          tierBoost +
          topic.predicted52Marks * 12 +
          subject.marks50Plus * 0.6 +
          Math.min(topic.pastQuestionCount, 40) * 0.25
        if (!best || score > best.score) {
          best = { subject, topic, score }
        }
      }
    }

    if (best) {
      return {
        isResume: false,
        subject: best.subject,
        topic: best.topic,
        tab: 'learn' as PrepTab,
      }
    }

    const fallbackSubj = prepIndex.subjects[0]
    const fallbackTopic = fallbackSubj?.topics[0]
    if (fallbackSubj && fallbackTopic) {
      return {
        isResume: false,
        subject: fallbackSubj,
        topic: fallbackTopic,
        tab: 'learn' as PrepTab,
      }
    }
    return null
  }, [lastVisited, prepIndex.subjects, completedTopics])

  // Resolve first topic with due SRS flashcards (or smart fallback for flashcard review)
  const dueFlashcardTarget = useMemo(() => {
    const nowMs = Date.now()
    for (const entry of flatTopics) {
      const prefix = `${entry.topic.topicId}_FC`
      for (const [cardId, srs] of Object.entries(flashcardSrs)) {
        if (
          cardId.startsWith(prefix) &&
          /^_?\d+$/.test(cardId.slice(prefix.length)) &&
          srs.nextReviewAt <= nowMs
        ) {
          return {
            subjectSlug: entry.subject.slug,
            topicId: entry.topic.topicId,
          }
        }
      }
    }
    if (continueTarget) {
      return {
        subjectSlug: continueTarget.subject.slug,
        topicId: continueTarget.topic.topicId,
      }
    }
    return null
  }, [flatTopics, flashcardSrs, continueTarget])

  // Global Topic Search results
  const searchTokens = useMemo(
    () =>
      searchQuery
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [searchQuery]
  )

  const topicSearchResults = useMemo(() => {
    if (searchTokens.length === 0) return []
    const hits: TopicSearchEntry[] = []
    for (const item of flatTopics) {
      let ok = true
      for (let i = 0; i < searchTokens.length; i++) {
        if (!item.searchHaystack.includes(searchTokens[i])) {
          ok = false
          break
        }
      }
      if (ok) hits.push(item)
    }
    return hits.slice(0, 24)
  }, [flatTopics, searchTokens])

  // Subject filter counts & filtered list
  const subjectFilterCounts = useMemo(() => {
    let marksUp = 0
    let inProgress = 0
    let incomplete = 0
    for (const s of prepIndex.subjects) {
      const theme = getSubjectTheme(s.slug)
      const delta = s.marks50Plus - s.marksClassic
      const m = readiness.bySubject[s.slug] ?? {
        pct: 0,
        completedTopics: 0,
        dueFlashcards: 0,
      }
      if (delta > 0 || theme.marksDelta > 0) marksUp += 1
      if (m.pct > 0 && m.completedTopics < s.topicCount) inProgress += 1
      if (m.completedTopics < s.topicCount) incomplete += 1
    }
    return {
      all: prepIndex.subjects.length,
      marks_up: marksUp,
      in_progress: inProgress,
      incomplete,
    }
  }, [prepIndex.subjects, readiness.bySubject])

  const visibleSubjects = useMemo(() => {
    return prepIndex.subjects.filter((s) => {
      const theme = getSubjectTheme(s.slug)
      const delta = s.marks50Plus - s.marksClassic
      const m = readiness.bySubject[s.slug] ?? {
        pct: 0,
        completedTopics: 0,
        dueFlashcards: 0,
      }
      if (subjectFilter === 'marks_up') return delta > 0 || theme.marksDelta > 0
      if (subjectFilter === 'in_progress') {
        return m.pct > 0 && m.completedTopics < s.topicCount
      }
      if (subjectFilter === 'incomplete') return m.completedTopics < s.topicCount
      return true
    })
  }, [prepIndex.subjects, readiness.bySubject, subjectFilter])

  const continueTheme = continueTarget
    ? getSubjectTheme(continueTarget.subject.slug)
    : null

  return (
    <div className="mx-auto max-w-6xl space-y-5 sm:space-y-6 pb-8">
      {/* HERO READINESS BANNER */}
      <section className="editorial-card relative overflow-hidden rounded-3xl border-[var(--paper-border)]">
        {/* Top subtle color-coded studio ribbon */}
        <div className="h-1.5 w-full bg-gradient-to-r from-teal-700 via-emerald-600 to-amber-500 dark:from-teal-400 dark:via-emerald-400 dark:to-amber-400" />

        <div className="bg-gradient-to-br from-teal-50/75 via-[var(--paper-card)] to-amber-50/45 dark:from-teal-950/30 dark:via-[#181c24] dark:to-amber-950/15 p-4 sm:p-6 lg:p-7">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-center">
            {/* Left: Studio Identity + Overall 200-Mark Readiness */}
            <div className="lg:col-span-7 space-y-4">
              {/* Top Badges */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-700/25 bg-teal-900/10 px-3 py-1 text-[11px] font-bold text-teal-900 dark:border-teal-400/30 dark:bg-teal-400/15 dark:text-teal-200">
                  <Award className="h-3.5 w-3.5 shrink-0" />
                  ৫০তম+ সংশোধিত সিলেবাস ({toBnNum(prepIndex.totalMarks50Plus)} নম্বর)
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${
                    dailyStreak > 0
                      ? 'border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-500/35 dark:bg-orange-500/15 dark:text-orange-300'
                      : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)]'
                  }`}
                >
                  <Flame
                    className={`h-3.5 w-3.5 shrink-0 ${
                      dailyStreak > 0 ? 'text-orange-600 dark:text-orange-400' : 'text-[var(--ink-muted)]'
                    }`}
                  />
                  {dailyStreak > 0
                    ? `ধারাবাহিকতা: ${toBnNum(dailyStreak)} দিন`
                    : 'আজকের স্টাডি স্ট্রিক শুরু করুন'}
                </span>
              </div>

              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--ink-primary)]">
                  বিসিএস প্রিলিমিনারি প্রস্তুতি স্টুডিও
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
                  {toBnNum(prepIndex.totalSubjects)}টি মূল বিষয় · {toBnNum(prepIndex.totalTopics)}টি অধ্যায়ভিত্তিক মডিউল — NCTB পাঠ্যবই, ১৬৬ অনুচ্ছেদের সংবিধান, শর্টকাট, ছন্দ, ফ্ল্যাশকার্ড ও টপিক মিনি-টেস্ট একসাথে।
                </p>
              </div>

              {/* Readiness Ring + KPI Chips */}
              <div className="flex flex-wrap items-center gap-4 sm:gap-5 pt-0.5">
                <div className="flex items-center gap-3.5 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-card)]/90 px-4 py-3 shadow-xs">
                  <MasteryRing
                    percent={readiness.readinessPct}
                    size="lg"
                    strokeClass="stroke-teal-600 dark:stroke-teal-400"
                    label="২০০ নম্বর"
                  />
                  <div>
                    <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                      ২০০ নম্বরের সামগ্রিক প্রস্তুতি
                    </div>
                    <div className="mt-0.5 font-mono text-xl sm:text-2xl font-extrabold text-[var(--ink-primary)]">
                      {toBnNum(readiness.readinessPct)}%
                    </div>
                    <div className="mt-0.5 text-[11px] text-teal-800 dark:text-teal-300 font-semibold">
                      পাঠ + ফ্ল্যাশকার্ড + প্র্যাকটিস সমন্বিত
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 flex-1 min-w-[200px]">
                  <div className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-card)]/85 px-3.5 py-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink-muted)]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>সম্পন্ন টপিক</span>
                    </div>
                    <div className="mt-1 font-mono text-lg font-extrabold text-[var(--ink-primary)]">
                      {toBnNum(readiness.completedTopics)}
                      <span className="text-xs font-semibold text-[var(--ink-muted)]">
                        /{toBnNum(readiness.totalTopics)}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-card)]/85 px-3.5 py-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink-muted)]">
                      <Layers className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                      <span>রিভিউ ফ্ল্যাশকার্ড</span>
                    </div>
                    <div className="mt-1 font-mono text-lg font-extrabold text-[var(--ink-primary)]">
                      {toBnNum(readiness.dueFlashcards)}
                      <span className="ml-1 text-[11px] font-semibold text-[var(--ink-muted)]">
                        বাকি
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Continue Studying / Smart Tier-1 Starter CTA Card */}
            {continueTarget && continueTheme && (
              <div className="lg:col-span-5">
                <div
                  className={`relative overflow-hidden rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-card)] shadow-sm transition-all ${continueTheme.cardBorderHover}`}
                  onMouseEnter={() =>
                    preloadSubjectPrepBundle(continueTarget.subject.slug)
                  }
                >
                  <div className={`h-1 w-full ${continueTheme.accentBar}`} />
                  <div className="p-4 sm:p-5 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-teal-800 dark:text-teal-300">
                        <Sparkles className="h-3.5 w-3.5" />
                        {continueTarget.isResume
                          ? 'যেখান থেকে শেষ করেছিলেন'
                          : 'শুরু করার জন্য ৫২তম Tier-1 সুপারিশ'}
                      </span>
                      {continueTarget.topic.tier52 === 1 && (
                        <span className="rounded-md bg-orange-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-orange-800 dark:bg-orange-500/20 dark:text-orange-200">
                          Tier-1
                        </span>
                      )}
                    </div>

                    <div>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${continueTheme.badge}`}
                      >
                        {continueTarget.subject.nameBn}
                      </span>
                      <h2 className="mt-2 text-base sm:text-lg font-bold leading-snug text-[var(--ink-primary)]">
                        {continueTarget.topic.titleBn}
                      </h2>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[var(--ink-muted)]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />~
                          {toBnNum(continueTarget.topic.estimatedMinutes)} মিনিট
                        </span>
                        <span>
                          {toBnNum(continueTarget.topic.pastQuestionCount)} বিগত প্রশ্ন
                        </span>
                        {continueTarget.isResume && (
                          <span className="font-semibold text-[var(--ink-secondary)]">
                            ট্যাব: {TAB_LABELS_BN[continueTarget.tab]}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onSelectTopic(
                          continueTarget.subject.slug,
                          continueTarget.topic.topicId,
                          continueTarget.tab
                        )
                      }
                      className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-all shadow-xs ${continueTheme.buttonSolid}`}
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>
                        {continueTarget.isResume
                          ? 'পড়া চালিয়ে যান'
                          : 'প্রথম টপিক শুরু করুন'}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* QUICK ACTION MICRO-SESSION STRIP */}
      <section aria-label="দ্রুত রিভিশন ও টুলস">
        <div className="flex lg:grid lg:grid-cols-5 gap-2.5 overflow-x-auto pb-1 lg:overflow-visible lg:pb-0 snap-x">
          {/* 1. Shortcut & Mnemonic Vault */}
          <button
            type="button"
            onClick={() => onOpenVault(null)}
            className="editorial-card group snap-start shrink-0 min-w-[205px] lg:min-w-0 flex items-center gap-3 rounded-2xl p-3.5 text-left transition-all hover:border-amber-400/70 hover:shadow-sm"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
              <Zap className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold text-[var(--ink-primary)] group-hover:text-amber-800 dark:group-hover:text-amber-300">
                শর্টকাট ও ছন্দ ভল্ট
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                <span className="shrink-0 whitespace-nowrap rounded-md bg-amber-100/80 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                  {toBnNum(prepIndex.vault.length)}টি
                </span>
                <span className="truncate text-[10.5px] text-[var(--ink-muted)]">
                  সূত্র · ছন্দ · ট্র্যাপ
                </span>
              </div>
            </div>
          </button>

          {/* 2. Constitution Explorer */}
          <button
            type="button"
            onClick={onOpenConstitution}
            className="editorial-card group snap-start shrink-0 min-w-[205px] lg:min-w-0 flex items-center gap-3 rounded-2xl p-3.5 text-left transition-all hover:border-emerald-400/70 hover:shadow-sm"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Landmark className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold text-[var(--ink-primary)] group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
                সংবিধান এক্সপ্লোরার
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                <span className="shrink-0 whitespace-nowrap rounded-md bg-emerald-100/80 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">
                  ১৬৬
                </span>
                <span className="truncate text-[10.5px] text-[var(--ink-muted)]">
                  অনুচ্ছেদ ও ভাগ I–XI
                </span>
              </div>
            </div>
          </button>

          {/* 3. Review Flashcards */}
          <button
            type="button"
            onClick={() => {
              if (dueFlashcardTarget) {
                onSelectTopic(
                  dueFlashcardTarget.subjectSlug,
                  dueFlashcardTarget.topicId,
                  'flashcards'
                )
              }
            }}
            className="editorial-card group snap-start shrink-0 min-w-[205px] lg:min-w-0 flex items-center gap-3 rounded-2xl p-3.5 text-left transition-all hover:border-violet-400/70 hover:shadow-sm"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
              <Layers className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold text-[var(--ink-primary)] group-hover:text-violet-700 dark:group-hover:text-violet-300">
                রিভিউ ফ্ল্যাশকার্ড
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                <span className="shrink-0 whitespace-nowrap rounded-md bg-violet-100/80 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-violet-900 dark:bg-violet-500/20 dark:text-violet-200">
                  Due: {toBnNum(readiness.dueFlashcards)}
                </span>
                <span className="truncate text-[10.5px] text-[var(--ink-muted)]">
                  একটিভ রিকল SRS
                </span>
              </div>
            </div>
          </button>

          {/* 4. Fix Mistakes */}
          <button
            type="button"
            onClick={onOpenMistakesPractice}
            className="editorial-card group snap-start shrink-0 min-w-[205px] lg:min-w-0 flex items-center gap-3 rounded-2xl p-3.5 text-left transition-all hover:border-rose-400/70 hover:shadow-sm"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold text-[var(--ink-primary)] group-hover:text-rose-700 dark:group-hover:text-rose-300">
                ভুল সংশোধন
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                <span className="shrink-0 whitespace-nowrap rounded-md bg-rose-100/80 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-rose-900 dark:bg-rose-500/20 dark:text-rose-200">
                  ভুল: {toBnNum(mistakeCount)}
                </span>
                <span className="truncate text-[10.5px] text-[var(--ink-muted)]">
                  প্র্যাকটিসে যান
                </span>
              </div>
            </div>
          </button>

          {/* 5. Backup / Restore */}
          <button
            type="button"
            onClick={onOpenBackup}
            className="editorial-card group snap-start shrink-0 min-w-[205px] lg:min-w-0 flex items-center gap-3 rounded-2xl p-3.5 text-left transition-all hover:border-teal-400/70 hover:shadow-sm"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300">
              <HardDriveDownload className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold text-[var(--ink-primary)] group-hover:text-teal-800 dark:group-hover:text-teal-300">
                ব্যাকআপ / রিস্টোর
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                <span className="shrink-0 whitespace-nowrap rounded-md bg-teal-100/80 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-teal-900 dark:bg-teal-500/20 dark:text-teal-200">
                  JSON
                </span>
                <span className="truncate text-[10.5px] text-[var(--ink-muted)]">
                  অগ্রগতি সংরক্ষণ
                </span>
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* GLOBAL TOPIC SEARCH + SUBJECT FILTER BAR */}
      <section className="editorial-card rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          {/* Global Topic Search Input */}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="১৫১টি টপিক বা বিষয় খুঁজুন (যেমন: সন্ধি, সংবিধান, শতকরা, Shakespeare, OSI)..."
              className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] py-2.5 pl-10 pr-9 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-teal-600 focus:bg-[var(--paper-card)] focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[var(--ink-muted)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]"
                aria-label="সার্চ মুছুন"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Subject Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 md:pb-0">
            {(
              [
                {
                  id: 'all' as const,
                  label: 'সব ১২টি বিষয়',
                  count: subjectFilterCounts.all,
                },
                {
                  id: 'marks_up' as const,
                  label: 'নম্বর বেড়েছে (+৫)',
                  count: subjectFilterCounts.marks_up,
                },
                {
                  id: 'in_progress' as const,
                  label: 'চলমান',
                  count: subjectFilterCounts.in_progress,
                },
                {
                  id: 'incomplete' as const,
                  label: 'অসম্পূর্ণ',
                  count: subjectFilterCounts.incomplete,
                },
              ] as const
            ).map((pill) => {
              const active = subjectFilter === pill.id
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setSubjectFilter(pill.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                    active
                      ? 'border-teal-800 bg-teal-800 text-white shadow-xs dark:border-teal-400 dark:bg-teal-500 dark:text-slate-950'
                      : 'border-[var(--paper-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[10.5px] ${
                      active
                        ? 'bg-black/15 text-current'
                        : 'bg-[var(--paper-card)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {toBnNum(pill.count)}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Instant Direct-Jump Topic Results Panel when typing */}
        {searchTokens.length > 0 && (
          <div className="border-t border-[var(--paper-border)] pt-3">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--ink-secondary)]">
                টপিক সার্চ ফলাফল:{' '}
                <strong className="font-mono text-[var(--ink-primary)]">
                  {toBnNum(topicSearchResults.length)}
                </strong>
                টি টপিক
              </span>
              <button
                type="button"
                onClick={() => onOpenVault(null)}
                className="inline-flex items-center gap-1 font-semibold text-amber-700 hover:underline dark:text-amber-300"
              >
                <Zap className="h-3.5 w-3.5" />
                শর্টকাট ও ছন্দ ভল্টে খুঁজুন
              </button>
            </div>

            {topicSearchResults.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--paper-border)] bg-[var(--paper-bg)] p-6 text-center">
                <div className="text-sm font-bold text-[var(--ink-primary)]">
                  "{searchQuery}" নামে কোনো টপিক পাওয়া যায়নি
                </div>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">
                  সূত্র, ছন্দ বা নির্দিষ্ট টার্ম খুঁজতে শর্টকাট ভল্ট ব্যবহার করে দেখুন।
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {topicSearchResults.map(({ subject, topic }) => {
                  const theme = getSubjectTheme(subject.slug)
                  const done = Boolean(completedTopics[topic.topicId])
                  return (
                    <div
                      key={topic.topicId}
                      onMouseEnter={() => preloadSubjectPrepBundle(subject.slug)}
                      className={`group flex flex-col justify-between rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)]/80 p-3 transition-all hover:bg-[var(--paper-card)] ${theme.cardBorderHover}`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onSelectTopic(subject.slug, topic.topicId, 'learn')
                        }
                        className="text-left"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${theme.badge}`}
                          >
                            {subject.nameBn}
                          </span>
                          <div className="flex items-center gap-1">
                            {topic.tier52 === 1 && (
                              <span className="rounded bg-orange-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-orange-800 dark:bg-orange-500/20 dark:text-orange-200">
                                T1
                              </span>
                            )}
                            {done && (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            )}
                          </div>
                        </div>
                        <div className="mt-1.5 text-xs sm:text-[13px] font-bold text-[var(--ink-primary)] group-hover:text-teal-800 dark:group-hover:text-teal-300">
                          {topic.titleBn}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--ink-muted)] truncate">
                          {topic.syllabusUnit} · {toBnNum(topic.pastQuestionCount)} বিগত প্রশ্ন
                        </div>
                      </button>

                      <div className="mt-2.5 flex items-center gap-1.5 border-t border-[var(--paper-border)]/70 pt-2">
                        <button
                          type="button"
                          onClick={() =>
                            onSelectTopic(subject.slug, topic.topicId, 'learn')
                          }
                          className="flex-1 rounded-lg bg-[var(--paper-card)] px-2 py-1 text-[11px] font-bold text-[var(--ink-primary)] border border-[var(--paper-border)] hover:bg-[var(--paper-recessed)]"
                        >
                          পড়ুন
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSelectTopic(
                              subject.slug,
                              topic.topicId,
                              'shortcuts'
                            )
                          }
                          className="flex-1 rounded-lg bg-[var(--paper-card)] px-2 py-1 text-[11px] font-bold text-amber-800 border border-[var(--paper-border)] hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-500/15"
                        >
                          শর্টকাট
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSelectTopic(
                              subject.slug,
                              topic.topicId,
                              'practice'
                            )
                          }
                          className="flex-1 rounded-lg bg-[var(--paper-card)] px-2 py-1 text-[11px] font-bold text-teal-800 border border-[var(--paper-border)] hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-500/15"
                        >
                          প্র্যাকটিস
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 12 COLOR-CODED SUBJECT GRID */}
      <section aria-label="বিষয়ভিত্তিক প্রস্তুতি">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-0.5">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--ink-primary)]">
              বিষয়ভিত্তিক স্টাডি রোডম্যাপ
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              যেকোনো বিষয় নির্বাচন করে অধ্যায়ভিত্তিক কনসেপ্ট, শর্টকাট, ফ্ল্যাশকার্ড ও প্র্যাকটিস শুরু করুন
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-secondary)]">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>৫০তম+ বর্ধিত: আন্তর্জাতিক (+৫), গণিত (+৫), নৈতিকতা (+৫)</span>
          </div>
        </div>

        {visibleSubjects.length === 0 ? (
          <div className="editorial-card rounded-2xl p-10 text-center">
            <div className="text-sm font-bold text-[var(--ink-primary)]">
              এই ফিল্টারে কোনো বিষয় পাওয়া যায়নি
            </div>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              পড়া শুরু করলে চলমান বিষয়গুলো এখানে স্বয়ংক্রিয়ভাবে দেখাবে।
            </p>
            <button
              type="button"
              onClick={() => setSubjectFilter('all')}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-800 px-4 py-2 text-xs font-bold text-white hover:bg-teal-900 dark:bg-teal-500 dark:text-slate-950"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              সব ১২টি বিষয় দেখুন
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleSubjects.map((subject) => {
              const theme = getSubjectTheme(subject.slug)
              const Icon = theme.icon
              const subjMastery = readiness.bySubject[subject.slug] ?? {
                pct: 0,
                completedTopics: 0,
                dueFlashcards: 0,
              }
              const marksDelta = subject.marks50Plus - subject.marksClassic
              const estHours = Math.max(
                1,
                Math.round(subject.totalEstimatedMinutes / 60)
              )
              const hasStarted =
                subjMastery.pct > 0 || subjMastery.completedTopics > 0

              return (
                <button
                  key={subject.slug}
                  type="button"
                  onClick={() => onSelectSubject(subject.slug)}
                  onMouseEnter={() => preloadSubjectPrepBundle(subject.slug)}
                  onFocus={() => preloadSubjectPrepBundle(subject.slug)}
                  className={`editorial-card group relative flex flex-col justify-between overflow-hidden rounded-2xl text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${theme.cardBorderHover}`}
                >
                  {/* Signature top color bar */}
                  <div className={`h-1.5 w-full ${theme.accentBar}`} />

                  <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                    <div>
                      {/* Header Row: Soft Icon Badge + Titles + Mastery Ring */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105 ${theme.iconBg}`}
                          >
                            <Icon className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-[15px] font-bold leading-snug text-[var(--ink-primary)] group-hover:text-teal-800 dark:group-hover:text-teal-300">
                              {subject.nameBn}
                            </h3>
                            <p className="mt-0.5 truncate text-[11px] font-medium text-[var(--ink-muted)]">
                              {subject.nameEn}
                            </p>
                          </div>
                        </div>

                        <MasteryRing
                          percent={subjMastery.pct}
                          size="sm"
                          strokeClass={theme.ringStroke}
                          className="shrink-0"
                        />
                      </div>

                      {/* 50th+ Marks Pill + Delta Badge + Classic Subtext */}
                      <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-bold ${theme.badge}`}
                        >
                          ৫০তম+: {toBnNum(subject.marks50Plus)} নম্বর
                        </span>

                        {marksDelta > 0 && (
                          <span className="inline-flex items-center rounded-lg bg-emerald-100 px-2 py-0.5 font-mono text-[10.5px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                            +{toBnNum(marksDelta)}
                          </span>
                        )}
                        {marksDelta < 0 && (
                          <span className="inline-flex items-center rounded-lg bg-[var(--paper-recessed)] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[var(--ink-muted)]">
                            −{toBnNum(Math.abs(marksDelta))}
                          </span>
                        )}

                        <span className="text-[10.5px] text-[var(--ink-muted)]">
                          (আগে {toBnNum(subject.marksClassic)})
                        </span>
                      </div>

                      {/* Topic & Past Question Counts */}
                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[var(--ink-secondary)]">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <BookOpen className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                          {toBnNum(subject.topicCount)}টি টপিক
                        </span>
                        <span className="text-[var(--ink-muted)]">•</span>
                        <span>
                          {toBnNum(subject.pastQuestionCount)} বিগত প্রশ্ন
                        </span>
                        <span className="text-[var(--ink-muted)]">•</span>
                        <span>~{toBnNum(estHours)} ঘণ্টা</span>
                      </div>
                    </div>

                    {/* Progress Bar & Footer */}
                    <div className="mt-4 pt-3 border-t border-[var(--paper-border)]/80 space-y-2">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--paper-recessed)]">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${theme.progressBg}`}
                          style={{
                            width: `${Math.max(
                              subjMastery.pct > 0 ? 6 : 0,
                              Math.min(100, subjMastery.pct)
                            )}%`,
                          }}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11.5px]">
                        <span className="text-[var(--ink-muted)] font-medium">
                          {toBnNum(subjMastery.completedTopics)}/
                          {toBnNum(subject.topicCount)} সম্পন্ন
                          {subjMastery.dueFlashcards > 0 && (
                            <span className="ml-1.5 text-violet-700 dark:text-violet-300 font-semibold">
                              · {toBnNum(subjMastery.dueFlashcards)} রিভিউ
                            </span>
                          )}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-bold transition-transform group-hover:translate-x-0.5 ${theme.textAccent}`}
                        >
                          <span>{hasStarted ? 'চালিয়ে যান' : 'শুরু করুন'}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
