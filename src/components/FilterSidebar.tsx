import { useMemo, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  RotateCcw,
  Sparkles,
  Repeat,
  Zap,
  Image as ImageIcon,
  Bookmark,
  AlertCircle,
  BookMarked,
  Calendar,
  X,
} from 'lucide-react'
import type {
  ArchiveMeta,
  BCSQuestion,
  ExamTypeFilter,
  FilterState,
  SerialRangePreset,
} from '../types/question'
import { countActiveFilters, matchesExamType, matchesPreset } from '../lib/filterEngine'

interface FilterSidebarProps {
  meta: ArchiveMeta
  allQuestions: BCSQuestion[]
  filters: FilterState
  onChange: (updater: (prev: FilterState) => FilterState) => void
  onReset: () => void
  bookmarkCount: number
  mistakeCount: number
  isMobileOpen?: boolean
  onCloseMobile?: () => void
}

const RANGE_PRESETS: { id: SerialRangePreset; label: string }[] = [
  { id: 'all', label: 'সব (10–51)' },
  { id: 'modern_35_50', label: 'আধুনিক 35–50' },
  { id: 'recent_40_51', label: 'সাম্প্রতিক 40–51' },
  { id: 'classic_10_34', label: 'ক্লাসিক 10–34' },
  { id: 'special_only', label: 'বিশেষ বিসিএস' },
]

const EXAM_TYPES: { id: ExamTypeFilter; label: string }[] = [
  { id: 'all', label: 'সব ধরন' },
  { id: 'general', label: 'General' },
  { id: 'special', label: 'Special' },
  { id: 'medical_dental', label: 'Med/Dental' },
]

export function FilterSidebar({
  meta,
  allQuestions,
  filters,
  onChange,
  onReset,
  bookmarkCount,
  mistakeCount,
  isMobileOpen = false,
  onCloseMobile,
}: FilterSidebarProps) {
  const [expandedSubject, setExpandedSubject] = useState<string | null>(filters.subjectSlug)
  const [showAllExams, setShowAllExams] = useState(false)
  const [topicSearch, setTopicSearch] = useState('')

  // Compute live subject & topic counts respecting serial/type/search filters (without locking on subject itself)
  const { subjectLiveCounts, topicLiveCounts } = useMemo(() => {
    const sCounts: Record<string, number> = {}
    const tCounts: Record<string, number> = {}
    const slugSet = filters.examSlugs.length > 0 ? new Set(filters.examSlugs) : null
    const qNorm = filters.query.trim().toLowerCase()

    for (let i = 0; i < allQuestions.length; i++) {
      const q = allQuestions[i]
      if (slugSet && !slugSet.has(q.examSlug)) continue
      if (filters.serialPreset !== 'all' && !matchesPreset(q, filters.serialPreset)) continue
      if (filters.examType !== 'all' && !matchesExamType(q, filters.examType)) continue
      if (filters.repeatedOnly && q.clusterSize < 2) continue
      if (filters.tier1Only && q.tier52 !== 1) continue
      if (filters.shortcutOnly && !q.shortcutTechnique) continue
      if (filters.imagesOnly && q.qImages.length === 0 && q.eImages.length === 0) continue
      if (qNorm && !q.search.includes(qNorm)) continue

      sCounts[q.subjectSlug] = (sCounts[q.subjectSlug] || 0) + 1
      if (q.topicId) {
        tCounts[q.topicId] = (tCounts[q.topicId] || 0) + 1
      }
    }
    return { subjectLiveCounts: sCounts, topicLiveCounts: tCounts }
  }, [
    allQuestions,
    filters.examSlugs,
    filters.serialPreset,
    filters.examType,
    filters.repeatedOnly,
    filters.tier1Only,
    filters.shortcutOnly,
    filters.imagesOnly,
    filters.query,
  ])

  const activeCount = countActiveFilters(filters)

  const toggleExamSlug = (slug: string) => {
    onChange((prev) => {
      const exists = prev.examSlugs.includes(slug)
      const nextSlugs = exists
        ? prev.examSlugs.filter((s) => s !== slug)
        : [...prev.examSlugs, slug]
      return { ...prev, examSlugs: nextSlugs, serialPreset: 'all' }
    })
  }

  const selectSubject = (slug: string) => {
    const isSame = filters.subjectSlug === slug && !filters.topicId
    if (isSame) {
      onChange((prev) => ({ ...prev, subjectSlug: null, topicId: null }))
    } else {
      onChange((prev) => ({ ...prev, subjectSlug: slug, topicId: null }))
      setExpandedSubject(slug)
    }
  }

  const selectTopic = (subjSlug: string, topicId: string) => {
    onChange((prev) => ({
      ...prev,
      subjectSlug: subjSlug,
      topicId: prev.topicId === topicId ? null : topicId,
    }))
  }

  const visibleExams = showAllExams ? meta.exams : meta.exams.slice(0, 18)

  const content = (
    <div className="flex h-full flex-col gap-4 overflow-y-auto px-3.5 py-4 text-sm">
      {/* Header + Reset */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            ফিল্টার ও সিলেবাস
          </span>
          {activeCount > 0 && (
            <span className="rounded-full bg-teal-800 px-2 py-0.5 font-mono text-[10px] font-bold text-white dark:bg-teal-600">
              {activeCount}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {activeCount > 0 && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
            >
              <RotateCcw className="h-3 w-3" />
              রিসেট
            </button>
          )}
          {isMobileOpen && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-[var(--paper-recessed)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Smart Study Toggles */}
      <section className="space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
          স্মার্ট ফিল্টার
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onChange((p) => ({ ...p, shortcutOnly: !p.shortcutOnly }))}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
              filters.shortcutOnly
                ? 'border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:border-amber-400/60'
            }`}
          >
            <Zap className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span className="truncate">গণিত শর্টকাট</span>
          </button>

          <button
            type="button"
            onClick={() => onChange((p) => ({ ...p, repeatedOnly: !p.repeatedOnly }))}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
              filters.repeatedOnly
                ? 'border-teal-600 bg-teal-50 text-teal-900 dark:bg-teal-500/20 dark:text-teal-200'
                : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:border-teal-500/60'
            }`}
          >
            <Repeat className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
            <span className="truncate">রিপিটেড প্রশ্ন</span>
          </button>

          <button
            type="button"
            onClick={() => onChange((p) => ({ ...p, tier1Only: !p.tier1Only }))}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
              filters.tier1Only
                ? 'border-orange-500 bg-orange-50 text-orange-900 dark:bg-orange-500/20 dark:text-orange-200'
                : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:border-orange-400/60'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400" />
            <span className="truncate">52nd Tier-1</span>
          </button>

          <button
            type="button"
            onClick={() => onChange((p) => ({ ...p, imagesOnly: !p.imagesOnly }))}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
              filters.imagesOnly
                ? 'border-indigo-500 bg-indigo-50 text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-200'
                : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:border-indigo-400/60'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
            <span className="truncate">চিত্র/ডায়াগ্রাম</span>
          </button>

          <button
            type="button"
            onClick={() => onChange((p) => ({ ...p, bookmarkedOnly: !p.bookmarkedOnly }))}
            className={`flex items-center justify-between gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
              filters.bookmarkedOnly
                ? 'border-amber-600 bg-amber-50 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)]'
            }`}
          >
            <span className="flex items-center gap-1.5 truncate">
              <Bookmark className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              বুকমার্ক
            </span>
            <span className="font-mono text-[10px] opacity-75">{bookmarkCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onChange((p) => ({ ...p, mistakesOnly: !p.mistakesOnly }))}
            className={`flex items-center justify-between gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
              filters.mistakesOnly
                ? 'border-rose-600 bg-rose-50 text-rose-900 dark:bg-rose-500/20 dark:text-rose-200'
                : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)]'
            }`}
          >
            <span className="flex items-center gap-1.5 truncate">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
              ভুল উত্তর
            </span>
            <span className="font-mono text-[10px] opacity-75">{mistakeCount}</span>
          </button>
        </div>
      </section>

      {/* Official Syllabus Tree (14 Subjects -> Individual Topics) */}
      <section className="space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            <BookMarked className="h-3.5 w-3.5" />
            সিলেবাস ও আলাদা টপিক ({meta.stats.totalTopics}টি)
          </div>
          {filters.subjectSlug && (
            <button
              type="button"
              onClick={() => onChange((p) => ({ ...p, subjectSlug: null, topicId: null }))}
              className="text-[11px] font-semibold text-teal-700 hover:underline dark:text-teal-400"
            >
              সব বিষয়
            </button>
          )}
        </div>

        {/* Instant Individual Topic Search */}
        <div className="relative">
          <input
            type="text"
            value={topicSearch}
            onChange={(e) => setTopicSearch(e.target.value)}
            placeholder="টপিক খুঁজুন (যেমন: সন্ধি, শতকরা, Voice)..."
            className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-card)] px-2.5 py-1.5 pr-7 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-teal-600 focus:outline-none"
          />
          {topicSearch && (
            <button
              type="button"
              onClick={() => setTopicSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              aria-label="Clear topic search"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="space-y-1">
          {meta.subjects.map((subj) => {
            const tq = topicSearch.trim().toLowerCase()
            const matchedTopics = tq
              ? subj.topics.filter(
                  (tp) =>
                    tp.chapter.toLowerCase().includes(tq) ||
                    subj.nameBn.toLowerCase().includes(tq) ||
                    subj.nameEn.toLowerCase().includes(tq)
                )
              : subj.topics
            if (tq && matchedTopics.length === 0) return null

            const isSelected = filters.subjectSlug === subj.slug
            const isExpanded = Boolean(tq) || expandedSubject === subj.slug || isSelected
            const liveCnt = subjectLiveCounts[subj.slug] ?? 0
            return (
              <div
                key={subj.slug}
                className={`rounded-xl border transition-colors ${
                  isSelected
                    ? 'border-teal-600/60 bg-teal-50/60 dark:border-teal-500/50 dark:bg-teal-950/25'
                    : 'border-[var(--paper-border)] bg-[var(--paper-card)]'
                }`}
              >
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => setExpandedSubject(isExpanded && !tq ? null : subj.slug)}
                    className="p-2 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    aria-label="Toggle topics"
                  >
                    {isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => selectSubject(subj.slug)}
                    className="flex flex-1 items-center justify-between gap-1 py-2 pr-2.5 text-left"
                  >
                    <span
                      className={`text-xs font-semibold leading-snug ${
                        isSelected
                          ? 'text-teal-900 dark:text-teal-200'
                          : 'text-[var(--ink-primary)]'
                      }`}
                    >
                      {subj.nameBn}
                    </span>
                    <span className="shrink-0 rounded-md bg-[var(--paper-recessed)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-secondary)]">
                      {liveCnt}
                    </span>
                  </button>
                </div>

                {isExpanded && matchedTopics.length > 0 && (
                  <div className="border-t border-[var(--paper-border)] px-2 py-1.5 space-y-0.5 max-h-64 overflow-y-auto">
                    {matchedTopics.map((tp) => {
                      const tSel = filters.topicId === tp.topicId
                      const tCnt = topicLiveCounts[tp.topicId] ?? 0
                      return (
                        <button
                          key={tp.topicId}
                          type="button"
                          onClick={() => selectTopic(subj.slug, tp.topicId)}
                          className={`flex w-full items-center justify-between gap-1.5 rounded-lg px-2 py-1.5 text-left text-[11.5px] transition-colors ${
                            tSel
                              ? 'bg-teal-800 text-white font-semibold dark:bg-teal-600'
                              : 'text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          <span className="flex items-center gap-1 min-w-0">
                            {tp.tier52 === 1 && !tSel && (
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full bg-orange-500"
                                title="52nd BCS Tier-1 Must Master"
                              />
                            )}
                            <span className="truncate">{tp.chapter}</span>
                          </span>
                          <span
                            className={`shrink-0 font-mono text-[10px] ${
                              tSel ? 'text-teal-100' : 'text-[var(--ink-muted)]'
                            }`}
                          >
                            {tCnt}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* BCS Serial & Exam Type */}
      <section className="space-y-2.5 pb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            <Calendar className="h-3.5 w-3.5" />
            বিসিএস সিরিয়াল (১০ম–৫১তম)
          </div>
          {filters.examSlugs.length > 0 && (
            <button
              type="button"
              onClick={() => onChange((p) => ({ ...p, examSlugs: [] }))}
              className="text-[11px] font-semibold text-teal-700 hover:underline dark:text-teal-400"
            >
              ক্লিয়ার ({filters.examSlugs.length})
            </button>
          )}
        </div>

        {/* Exam Type pills */}
        <div className="grid grid-cols-4 gap-1 rounded-lg bg-[var(--paper-recessed)] p-1">
          {EXAM_TYPES.map((et) => (
            <button
              key={et.id}
              type="button"
              onClick={() => onChange((p) => ({ ...p, examType: et.id }))}
              className={`rounded-md py-1 text-[11px] font-semibold transition-all ${
                filters.examType === et.id
                  ? 'bg-[var(--paper-card)] text-teal-800 shadow-sm dark:text-teal-300'
                  : 'text-[var(--ink-secondary)]'
              }`}
            >
              {et.label}
            </button>
          ))}
        </div>

        {/* Quick Range Presets */}
        <div className="flex flex-wrap gap-1">
          {RANGE_PRESETS.map((rp) => (
            <button
              key={rp.id}
              type="button"
              onClick={() =>
                onChange((p) => ({ ...p, serialPreset: rp.id, examSlugs: [] }))
              }
              className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                filters.serialPreset === rp.id && filters.examSlugs.length === 0
                  ? 'border-teal-700 bg-teal-800 text-white dark:bg-teal-600'
                  : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)]'
              }`}
            >
              {rp.label}
            </button>
          ))}
        </div>

        {/* Individual BCS chips */}
        <div className="grid grid-cols-3 gap-1">
          {visibleExams.map((ex) => {
            const active = filters.examSlugs.includes(ex.slug)
            const shortName = ex.name
              .replace(' BCS', '')
              .replace(' Special', '★')
              .replace(' (Dental)', 'D')
              .replace(' (Medical)', 'M')
              .replace(' Cancelled', '✕')
            return (
              <button
                key={ex.slug}
                type="button"
                onClick={() => toggleExamSlug(ex.slug)}
                title={`${ex.name} (${ex.examYear || ''}) — ${ex.questionCount} Qs`}
                className={`rounded-lg border px-1.5 py-1 text-center font-mono text-[11px] font-semibold transition-all ${
                  active
                    ? 'border-teal-700 bg-teal-800 text-white dark:bg-teal-600'
                    : ex.isSpecial
                      ? 'border-amber-400/50 bg-amber-50/40 text-amber-900 hover:bg-amber-50 dark:bg-amber-500/10 dark:text-amber-300'
                      : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)]'
                }`}
              >
                {shortName}
              </button>
            )
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowAllExams((v) => !v)}
          className="w-full rounded-lg border border-dashed border-[var(--paper-border)] py-1.5 text-xs font-semibold text-teal-800 hover:bg-[var(--paper-recessed)] dark:text-teal-300"
        >
          {showAllExams
            ? 'কম দেখুন (সাম্প্রতিক ১৮টি)'
            : `সব ৪৯টি বিসিএস দেখুন (১০ম–৫১তম)`}
        </button>
      </section>
    </div>
  )

  if (isMobileOpen) {
    return (
      <div className="fixed inset-0 z-50 flex lg:hidden">
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={onCloseMobile} />
        <aside className="relative z-10 flex w-[310px] max-w-[88vw] flex-col bg-[var(--paper-bg)] shadow-2xl">
          {content}
        </aside>
      </div>
    )
  }

  return (
    <aside className="hidden lg:block w-[305px] shrink-0 border-r border-[var(--paper-border)] bg-[var(--paper-bg)]">
      <div className="sticky top-16 h-[calc(100vh-4rem)]">{content}</div>
    </aside>
  )
}
