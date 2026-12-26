import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Eye,
  EyeOff,
  ArrowUpDown,
  Shuffle,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Loader2,
  BookOpen,
} from 'lucide-react'
import type { ArchiveMeta, BCSQuestion, FilterState, SortOrder, StudyMode } from './types/question'
import type { PrepRouteState } from './types/prep'
import { DEFAULT_FILTERS, countActiveFilters, filterAndSortQuestions } from './lib/filterEngine'
import {
  DEFAULT_PREP_ROUTE,
  arePrepRoutesEqual,
  parseAppHash,
  pushAppHash,
  subscribeAppHash,
} from './lib/hashRouter'
import { useStudyStorage } from './hooks/useStudyStorage'
import { usePrepStorage } from './hooks/usePrepStorage'
import { TopBar } from './components/TopBar'
import { FilterSidebar } from './components/FilterSidebar'
import { QuestionCard } from './components/QuestionCard'
import { PaginationBar } from './components/PaginationBar'
import { ExamSimulator } from './components/ExamSimulator'
import { SyllabusAnalyticsView } from './components/SyllabusAnalyticsView'
import { ClusterModal } from './components/ClusterModal'
import { PreparationWorkspace } from './components/prep/PreparationWorkspace'

export default function App() {
  const [meta, setMeta] = useState<ArchiveMeta | null>(null)
  const [allQuestions, setAllQuestions] = useState<BCSQuestion[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [initialHash] = useState(() =>
    typeof window !== 'undefined'
      ? parseAppHash(window.location.hash)
      : {
          mode: 'read' as StudyMode,
          prepRoute: { ...DEFAULT_PREP_ROUTE },
          hasExplicitHash: false,
        }
  )
  const [mode, setMode] = useState<StudyMode>(initialHash.mode)
  const [prepRoute, setPrepRoute] = useState<PrepRouteState>(initialHash.prepRoute)
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS)
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [globalShowAnswers, setGlobalShowAnswers] = useState(true)
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false)
  const [activeClusterId, setActiveClusterId] = useState<string | null>(null)

  const {
    bookmarks,
    mistakes,
    practiceMap,
    practiceStats,
    theme,
    toggleTheme,
    toggleBookmark,
    addMistakes,
    recordPracticeAnswer,
    clearPracticeSession,
    reloadFromStorage,
  } = useStudyStorage()

  const prepStorage = usePrepStorage()

  // Subscribe to browser Back/Forward & manual URL hash navigation
  useEffect(() => {
    return subscribeAppHash((parsed) => {
      setMode(parsed.mode)
      setPrepRoute((prev) =>
        arePrepRoutesEqual(prev, parsed.prepRoute) ? prev : parsed.prepRoute
      )
      setMobileFilterOpen(false)
    })
  }, [])

  // Load static JSON bundle once
  useEffect(() => {
    let cancelled = false
    async function loadData() {
      try {
        const [metaRes, qsRes] = await Promise.all([
          fetch('./data/meta.json'),
          fetch('./data/questions.json'),
        ])
        if (!metaRes.ok || !qsRes.ok) {
          throw new Error('Failed to load static BCS archive JSON files.')
        }
        const [metaJson, qsJson] = (await Promise.all([
          metaRes.json(),
          qsRes.json(),
        ])) as [ArchiveMeta, BCSQuestion[]]
        if (!cancelled) {
          setMeta(metaJson)
          setAllQuestions(qsJson)
          setLoading(false)
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unknown data load error')
          setLoading(false)
        }
      }
    }
    loadData()
    return () => {
      cancelled = true
    }
  }, [])

  // Debounce search text for smooth 60fps typing
  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedQuery(filters.query)
    }, 160)
    return () => window.clearTimeout(id)
  }, [filters.query])

  const effectiveFilters = useMemo(
    () => ({ ...filters, query: debouncedQuery }),
    [filters, debouncedQuery]
  )

  const filteredQuestions = useMemo(
    () => filterAndSortQuestions(allQuestions, effectiveFilters, bookmarks, mistakes),
    [allQuestions, effectiveFilters, bookmarks, mistakes]
  )

  // Reset pagination whenever filters change
  useEffect(() => {
    setPage(1)
  }, [effectiveFilters])

  const subjectNameMap = useMemo(() => {
    const m: Record<string, string> = {}
    if (meta) {
      for (const s of meta.subjects) m[s.slug] = s.nameBn
    }
    return m
  }, [meta])

  const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pageQuestions = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredQuestions.slice(start, start + pageSize)
  }, [filteredQuestions, safePage, pageSize])

  const handleModeChange = useCallback(
    (nextMode: StudyMode) => {
      setMobileFilterOpen(false)
      if (nextMode === 'prep') {
        const nextRoute =
          mode === 'prep' && (prepRoute.subjectSlug || prepRoute.topicId)
            ? { ...DEFAULT_PREP_ROUTE }
            : prepRoute
        setMode('prep')
        setPrepRoute(nextRoute)
        pushAppHash('prep', nextRoute)
        window.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
      setMode(nextMode)
      pushAppHash(nextMode)
    },
    [mode, prepRoute]
  )

  const handleNavigatePrep = useCallback(
    (nextRoute: PrepRouteState, options?: { replace?: boolean }) => {
      setMobileFilterOpen(false)
      setMode('prep')
      setPrepRoute(nextRoute)
      pushAppHash('prep', nextRoute, options)
    },
    []
  )

  const handleResetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS)
  }, [])

  const handleFilterByTopic = useCallback((subjectSlug: string, topicId: string) => {
    setFilters((prev) => ({ ...prev, subjectSlug, topicId }))
    setMode((m) => {
      const next = m === 'analytics' || m === 'prep' ? 'read' : m
      if (next !== m) pushAppHash(next)
      return next
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const handleFilterByExam = useCallback((examSlug: string) => {
    setFilters((prev) => ({
      ...prev,
      examSlugs: [examSlug],
      serialPreset: 'all',
    }))
    setMode((m) => {
      const next = m === 'analytics' || m === 'prep' ? 'read' : m
      if (next !== m) pushAppHash(next)
      return next
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const handleOpenInArchive = useCallback((subjectSlug: string, topicId: string) => {
    setFilters({ ...DEFAULT_FILTERS, subjectSlug, topicId })
    setMode('read')
    pushAppHash('read')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const handleLaunchFullExam = useCallback((subjectSlug: string, topicId: string) => {
    setFilters({ ...DEFAULT_FILTERS, subjectSlug, topicId })
    setMode('exam')
    pushAppHash('exam')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const handleOpenMistakesPractice = useCallback(() => {
    setFilters({ ...DEFAULT_FILTERS, mistakesOnly: true })
    setMode('practice')
    pushAppHash('practice')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const handleJumpToPrepTopic = useCallback((subjectSlug: string, topicId: string) => {
    const nextRoute: PrepRouteState = { subjectSlug, topicId, tab: 'learn' }
    setMobileFilterOpen(false)
    setMode('prep')
    setPrepRoute(nextRoute)
    pushAppHash('prep', nextRoute)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const handlePageChange = useCallback((nextPage: number) => {
    setPage(nextPage)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--paper-bg)] text-[var(--ink-primary)]">
        <Loader2 className="h-8 w-8 animate-spin text-teal-700 dark:text-teal-400" />
        <div className="text-sm font-semibold">১০ম–৫১তম বিসিএস প্রশ্নব্যাংক লোড হচ্ছে...</div>
        <div className="text-xs text-[var(--ink-muted)]">৬,১৪৯টি প্রশ্ন · ব্যাখ্যা ও গণিত শর্টকাট</div>
      </div>
    )
  }

  if (loadError || !meta) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--paper-bg)] p-6">
        <div className="editorial-card max-w-md rounded-2xl p-6 text-center">
          <div className="text-base font-bold text-rose-700">ডেটা লোড করা যায়নি</div>
          <p className="mt-2 text-xs text-[var(--ink-secondary)]">{loadError}</p>
        </div>
      </div>
    )
  }

  const activeFilterCount = countActiveFilters(filters)

  return (
    <div className="min-h-screen bg-[var(--paper-bg)] text-[var(--ink-primary)]">
      <TopBar
        mode={mode}
        onModeChange={handleModeChange}
        query={filters.query}
        onQueryChange={(q) => setFilters((p) => ({ ...p, query: q }))}
        filteredCount={filteredQuestions.length}
        totalCount={allQuestions.length}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenMobileFilters={() => setMobileFilterOpen(true)}
        activeFilterCount={activeFilterCount}
      />

      <div className="mx-auto flex max-w-[1480px]">
        {/* Desktop & Mobile Sidebar (hidden in Preparation & Analytics modes for full width) */}
        {mode !== 'prep' && mode !== 'analytics' && (
          <>
            <FilterSidebar
              meta={meta}
              allQuestions={allQuestions}
              filters={filters}
              onChange={setFilters}
              onReset={handleResetFilters}
              bookmarkCount={bookmarks.size}
              mistakeCount={mistakes.size}
            />
            {mobileFilterOpen && (
              <FilterSidebar
                meta={meta}
                allQuestions={allQuestions}
                filters={filters}
                onChange={setFilters}
                onReset={handleResetFilters}
                bookmarkCount={bookmarks.size}
                mistakeCount={mistakes.size}
                isMobileOpen
                onCloseMobile={() => setMobileFilterOpen(false)}
              />
            )}
          </>
        )}

        {/* Main Content Workspace */}
        <main className="flex-1 min-w-0 px-3 sm:px-6 py-5">
          {mode === 'prep' ? (
            <PreparationWorkspace
              prepRoute={prepRoute}
              onNavigatePrep={handleNavigatePrep}
              allQuestions={allQuestions}
              bookmarks={bookmarks}
              mistakes={mistakes}
              practiceMap={practiceMap}
              prepStorage={prepStorage}
              onToggleBookmark={toggleBookmark}
              onAnswerPast={recordPracticeAnswer}
              onAddMistakes={addMistakes}
              onArchiveReload={reloadFromStorage}
              onOpenInArchive={handleOpenInArchive}
              onLaunchFullExam={handleLaunchFullExam}
              onOpenMistakesPractice={handleOpenMistakesPractice}
            />
          ) : mode === 'analytics' ? (
            <SyllabusAnalyticsView
              meta={meta}
              onJumpToSubject={(slug) => {
                setFilters((p) => ({ ...p, subjectSlug: slug, topicId: null }))
                setMode('read')
                pushAppHash('read')
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
              onJumpToTopic={handleFilterByTopic}
              onJumpToPrepTopic={handleJumpToPrepTopic}
            />
          ) : mode === 'exam' ? (
            <ExamSimulator
              meta={meta}
              allQuestions={allQuestions}
              filteredQuestions={filteredQuestions}
              subjectNameMap={subjectNameMap}
              onAddMistakes={addMistakes}
            />
          ) : (
            <div className="mx-auto max-w-4xl space-y-4">
              {/* Practice Live Accuracy HUD */}
              {mode === 'practice' && (
                <div className="editorial-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 border-teal-600/30">
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <span className="font-bold text-teal-800 dark:text-teal-300">
                      প্র্যাকটিস মোড (অপশনে ক্লিক করে উত্তর দিন)
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" /> সঠিক: {practiceStats.correct}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-rose-700 dark:text-rose-400">
                      <XCircle className="h-3.5 w-3.5" /> ভুল: {practiceStats.wrong}
                    </span>
                    {practiceStats.total > 0 && (
                      <span className="rounded-md bg-teal-900/10 px-2 py-0.5 font-mono font-bold text-teal-900 dark:bg-teal-400/15 dark:text-teal-200">
                        সঠিকতা: {practiceStats.accuracy}%
                      </span>
                    )}
                  </div>
                  {practiceStats.total > 0 && (
                    <button
                      type="button"
                      onClick={clearPracticeSession}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--paper-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      প্র্যাকটিস রিসেট
                    </button>
                  )}
                </div>
              )}

              {/* Feed Controls Toolbar */}
              <div className="editorial-card flex flex-wrap items-center justify-between gap-2.5 rounded-2xl px-4 py-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <BookOpen className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                  <span className="font-semibold text-[var(--ink-primary)]">
                    <strong className="font-mono">{filteredQuestions.length.toLocaleString()}</strong> টি প্রশ্ন
                  </span>
                  {filters.subjectSlug && (
                    <span className="rounded-md bg-teal-900/10 px-2 py-0.5 font-semibold text-teal-900 dark:bg-teal-400/15 dark:text-teal-200">
                      {subjectNameMap[filters.subjectSlug]}
                    </span>
                  )}
                  {filters.examSlugs.length > 0 && (
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 font-mono font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                      {filters.examSlugs.length === 1
                        ? filters.examSlugs[0]
                        : `${filters.examSlugs.length}টি বিসিএস`}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {mode === 'read' && (
                    <button
                      type="button"
                      onClick={() => setGlobalShowAnswers((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        globalShowAnswers
                          ? 'border-emerald-600/50 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                          : 'border-[var(--paper-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      {globalShowAnswers ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      {globalShowAnswers ? 'সব উত্তর দৃশ্যমান' : 'উত্তর লুকানো'}
                    </button>
                  )}

                  <div className="flex items-center gap-1 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-2 py-1">
                    <ArrowUpDown className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    <select
                      value={filters.sortBy}
                      onChange={(e) =>
                        setFilters((p) => ({
                          ...p,
                          sortBy: e.target.value as SortOrder,
                          shuffleSeed:
                            e.target.value === 'shuffle' ? Date.now() : p.shuffleSeed,
                        }))
                      }
                      className="bg-transparent text-xs font-semibold text-[var(--ink-primary)] focus:outline-none"
                    >
                      <option value="newest">নতুন বিসিএস আগে (51→10)</option>
                      <option value="oldest">পুরোনো বিসিএস আগে (10→51)</option>
                      <option value="most_repeated">সবচেয়ে বেশি রিপিট</option>
                      <option value="tier52_priority">৫২তম বিসিএস গুরুত্ব</option>
                      <option value="shuffle">র‍্যান্ডম শাফল</option>
                    </select>
                  </div>

                  {filters.sortBy === 'shuffle' && (
                    <button
                      type="button"
                      onClick={() => setFilters((p) => ({ ...p, shuffleSeed: Date.now() }))}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-2 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)]"
                      title="Re-shuffle questions"
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Empty state */}
              {pageQuestions.length === 0 ? (
                <div className="editorial-card rounded-2xl p-10 text-center">
                  <div className="text-base font-bold text-[var(--ink-primary)]">
                    এই ফিল্টারে কোনো প্রশ্ন পাওয়া যায়নি
                  </div>
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">
                    অনুগ্রহ করে সার্চ শব্দ বা ফিল্টার কিছুটা শিথিল করে আবার চেষ্টা করুন।
                  </p>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-800 px-4 py-2 text-xs font-bold text-white hover:bg-teal-900 dark:bg-teal-600"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    সব ফিল্টার রিসেট করুন
                  </button>
                </div>
              ) : (
                <>
                  <div className="space-y-3.5">
                    {pageQuestions.map((q, idx) => (
                      <QuestionCard
                        key={q.uid}
                        q={q}
                        displayIndex={(safePage - 1) * pageSize + idx + 1}
                        mode={mode}
                        subjectNameBn={subjectNameMap[q.subjectSlug] || q.subjectSlug}
                        globalShowAnswers={globalShowAnswers}
                        isBookmarked={bookmarks.has(q.uid)}
                        practiceRecord={practiceMap[q.uid]}
                        onToggleBookmark={toggleBookmark}
                        onAnswerPractice={recordPracticeAnswer}
                        onFilterByTopic={handleFilterByTopic}
                        onFilterByExam={handleFilterByExam}
                        onInspectCluster={setActiveClusterId}
                      />
                    ))}
                  </div>

                  <PaginationBar
                    page={safePage}
                    totalPages={totalPages}
                    pageSize={pageSize}
                    totalItems={filteredQuestions.length}
                    onPageChange={handlePageChange}
                    onPageSizeChange={(sz) => {
                      setPageSize(sz)
                      setPage(1)
                    }}
                  />
                </>
              )}
            </div>
          )}
        </main>
      </div>

      <ClusterModal
        clusterId={activeClusterId}
        allQuestions={allQuestions}
        onClose={() => setActiveClusterId(null)}
      />
    </div>
  )
}
