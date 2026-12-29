import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  AlertTriangle,
  RefreshCw,
} from 'lucide-react'
import type { ArchiveMeta, BCSQuestion, FilterState, SortOrder, StudyMode } from './types/question'
import type { PrepRouteState } from './types/prep'
import type { MapLayerId } from './types/map'
import { DEFAULT_FILTERS, countActiveFilters, filterAndSortQuestions } from './lib/filterEngine'
import {
  DEFAULT_PREP_ROUTE,
  arePrepRoutesEqual,
  parseAppHash,
  pushAppHash,
  subscribeAppHash,
} from './lib/hashRouter'
import {
  exitNativeApp,
  hideSplashScreen,
  registerAndroidBackButton,
  syncStatusBarTheme,
} from './lib/nativePlatform'
import { onStorageWarning, persistStorageKey } from './lib/nativeStorage'
import { readJsonContent } from './lib/offlineContentStore'
import { clearPrepLoaderCache } from './lib/prepLoader'
import { clearMapLoaderCache } from './lib/mapLoader'
import {
  getSyncState,
  markPendingReload,
  onContentUpdated,
  resetSyncCacheAndState,
  startSyncLifecycle,
} from './lib/syncManager'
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
import { BangladeshMapWorkspace } from './components/map/BangladeshMapWorkspace'

const ARCHIVE_FILTERS_STORAGE_KEY = 'bcs_archive_filters_v1'

interface SavedArchiveViewState {
  filters: FilterState
  page: number
  pageSize: number
  globalShowAnswers: boolean
}

function loadSavedArchiveViewState(): SavedArchiveViewState {
  const fallback: SavedArchiveViewState = {
    filters: DEFAULT_FILTERS,
    page: 1,
    pageSize: 20,
    globalShowAnswers: true,
  }
  try {
    if (typeof localStorage === 'undefined') return fallback
    const raw = localStorage.getItem(ARCHIVE_FILTERS_STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<SavedArchiveViewState> | null
    if (!parsed || typeof parsed !== 'object') return fallback
    const f = (parsed.filters && typeof parsed.filters === 'object' ? parsed.filters : {}) as Partial<FilterState>
    const validPresets = new Set(['all', 'modern_35_50', 'recent_40_51', 'classic_10_34', 'special_only'])
    const validExamTypes = new Set(['all', 'general', 'special', 'medical_dental'])
    const validSorts = new Set(['newest', 'oldest', 'tier52_desc', 'repeat_desc', 'random'])
    const filters: FilterState = {
      query: typeof f.query === 'string' ? f.query : DEFAULT_FILTERS.query,
      examSlugs: Array.isArray(f.examSlugs) ? f.examSlugs.filter((x): x is string => typeof x === 'string') : [],
      serialPreset: validPresets.has(String(f.serialPreset)) ? (f.serialPreset as FilterState['serialPreset']) : DEFAULT_FILTERS.serialPreset,
      examType: validExamTypes.has(String(f.examType)) ? (f.examType as FilterState['examType']) : DEFAULT_FILTERS.examType,
      subjectSlug: typeof f.subjectSlug === 'string' ? f.subjectSlug : null,
      topicId: typeof f.topicId === 'string' ? f.topicId : null,
      repeatedOnly: Boolean(f.repeatedOnly),
      tier1Only: Boolean(f.tier1Only),
      shortcutOnly: Boolean(f.shortcutOnly),
      imagesOnly: Boolean(f.imagesOnly),
      bookmarkedOnly: Boolean(f.bookmarkedOnly),
      mistakesOnly: Boolean(f.mistakesOnly),
      sortBy: validSorts.has(String(f.sortBy)) ? (f.sortBy as FilterState['sortBy']) : DEFAULT_FILTERS.sortBy,
      shuffleSeed: typeof f.shuffleSeed === 'number' && Number.isFinite(f.shuffleSeed) ? f.shuffleSeed : DEFAULT_FILTERS.shuffleSeed,
    }
    const page = typeof parsed.page === 'number' && Number.isInteger(parsed.page) && parsed.page >= 1 ? parsed.page : 1
    const pageSize = typeof parsed.pageSize === 'number' && [10, 20, 40, 60, 100].includes(parsed.pageSize) ? parsed.pageSize : 20
    const globalShowAnswers = typeof parsed.globalShowAnswers === 'boolean' ? parsed.globalShowAnswers : true
    return { filters, page, pageSize, globalShowAnswers }
  } catch {
    return fallback
  }
}

export default function App() {
  const [meta, setMeta] = useState<ArchiveMeta | null>(null)
  const [allQuestions, setAllQuestions] = useState<BCSQuestion[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [resettingCache, setResettingCache] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const toastTimerRef = useRef<number | null>(null)
  const lastBackPressRef = useRef<number>(0)

  const [initialHash] = useState(() =>
    typeof window !== 'undefined'
      ? parseAppHash(window.location.hash)
      : {
          mode: 'read' as StudyMode,
          prepRoute: { ...DEFAULT_PREP_ROUTE },
          mapLayerId: null as string | null,
          hasExplicitHash: false,
        }
  )
  const [initialArchiveState] = useState<SavedArchiveViewState>(() => loadSavedArchiveViewState())
  const [mode, setMode] = useState<StudyMode>(initialHash.mode)
  const [prepRoute, setPrepRoute] = useState<PrepRouteState>(initialHash.prepRoute)
  const [mapLayerId, setMapLayerId] = useState<string | null>(initialHash.mapLayerId ?? null)
  const [filters, setFilters] = useState<FilterState>(initialArchiveState.filters)
  const [debouncedQuery, setDebouncedQuery] = useState<string>(initialArchiveState.filters.query)
  const [page, setPage] = useState<number>(initialArchiveState.page)
  const [pageSize, setPageSize] = useState<number>(initialArchiveState.pageSize)
  const [globalShowAnswers, setGlobalShowAnswers] = useState<boolean>(initialArchiveState.globalShowAnswers)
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

  const modeRef = useRef<StudyMode>(mode)
  modeRef.current = mode
  const prepRouteRef = useRef<PrepRouteState>(prepRoute)
  prepRouteRef.current = prepRoute
  const mobileFilterOpenRef = useRef<boolean>(mobileFilterOpen)
  mobileFilterOpenRef.current = mobileFilterOpen
  const activeClusterIdRef = useRef<string | null>(activeClusterId)
  activeClusterIdRef.current = activeClusterId
  const mapBackHandlerRef = useRef<(() => boolean) | null>(null)

  const handleRegisterMapBack = useCallback((handler: (() => boolean) | null) => {
    mapBackHandlerRef.current = handler
  }, [])

  const handleMapLayerChange = useCallback((layerId: MapLayerId) => {
    setMapLayerId(layerId)
    if (modeRef.current === 'map') {
      pushAppHash('map', DEFAULT_PREP_ROUTE, { mapLayerId: layerId })
    }
  }, [])

  const showToast = useCallback((message: string, durationMs = 2200) => {
    setToastMessage(message)
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null)
      toastTimerRef.current = null
    }, durationMs)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  // Keep native Android StatusBar matched to Light/Dark theme
  useEffect(() => {
    void syncStatusBarTheme(theme)
  }, [theme])

  // Surface storage quota / mirroring warnings via non-blocking toast
  useEffect(() => {
    return onStorageWarning((msg) => {
      showToast(msg, 3500)
    })
  }, [showToast])

  // Subscribe to browser Back/Forward & manual URL hash navigation
  useEffect(() => {
    return subscribeAppHash((parsed) => {
      setMode(parsed.mode)
      setPrepRoute((prev) =>
        arePrepRoutesEqual(prev, parsed.prepRoute) ? prev : parsed.prepRoute
      )
      if (parsed.mode === 'map') {
        setMapLayerId(parsed.mapLayerId ?? null)
      }
      setMobileFilterOpen(false)
    })
  }, [])

  // Unified offline-first data loader (synced override -> bundled APK fallback)
  const loadArchiveData = useCallback(async (options?: { silent?: boolean }) => {
    if (!options?.silent) {
      setLoading(true)
      setLoadError(null)
    }
    try {
      const [metaJson, qsJson] = await Promise.all([
        readJsonContent<ArchiveMeta>('data/meta.json', 'বিসিএস মেটাডেটা'),
        readJsonContent<BCSQuestion[]>('data/questions.json', 'বিসিএস প্রশ্নব্যাংক'),
      ])
      setMeta(metaJson)
      setAllQuestions(qsJson)
      setLoadError(null)
      setLoading(false)
      return true
    } catch (err) {
      if (!options?.silent) {
        setLoadError(err instanceof Error ? err.message : 'Unknown data load error')
        setLoading(false)
      }
      return false
    }
  }, [])

  // Initial offline data load + hide native SplashScreen once ready
  useEffect(() => {
    let active = true
    void loadArchiveData().finally(() => {
      if (active) {
        void hideSplashScreen()
      }
    })
    return () => {
      active = false
    }
  }, [loadArchiveData])

  // Seamless hot-reload after background sync (never interrupts active Exam mode)
  const applyPendingContentUpdate = useCallback(async () => {
    clearPrepLoaderCache()
    clearMapLoaderCache()
    const ok = await loadArchiveData({ silent: true })
    if (ok) {
      markPendingReload(false)
      showToast('নতুন কনটেন্ট আপডেট প্রয়োগ হয়েছে', 2600)
    }
  }, [loadArchiveData, showToast])

  // Start background online sync lifecycle & subscribe to content updates
  useEffect(() => {
    const stopSync = startSyncLifecycle()
    const unsubUpdated = onContentUpdated((updatedPaths) => {
      if (!updatedPaths || updatedPaths.length === 0) return
      if (modeRef.current === 'exam') {
        markPendingReload(true)
        return
      }
      void applyPendingContentUpdate()
    })
    return () => {
      unsubUpdated()
      stopSync()
    }
  }, [applyPendingContentUpdate])

  // Auto-apply deferred content update as soon as user leaves Exam mode
  useEffect(() => {
    if (mode !== 'exam' && getSyncState().pendingReload) {
      void applyPendingContentUpdate()
    }
  }, [mode, applyPendingContentUpdate])

  // Native Android hardware Back button handling
  useEffect(() => {
    let cleanup: (() => void) | null = null
    let disposed = false

    void registerAndroidBackButton(() => {
      if (activeClusterIdRef.current) {
        setActiveClusterId(null)
        return true
      }

      if (mobileFilterOpenRef.current) {
        setMobileFilterOpen(false)
        return true
      }

      if (modeRef.current === 'map' && mapBackHandlerRef.current?.()) {
        return true
      }

      const openDialog = document.querySelector('[role="dialog"]')
      if (openDialog) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
        return true
      }

      const currentMode = modeRef.current
      const currentPrep = prepRouteRef.current
      if (currentMode === 'prep' && (currentPrep.topicId || currentPrep.subjectSlug)) {
        const nextRoute: PrepRouteState = currentPrep.topicId
          ? { subjectSlug: currentPrep.subjectSlug, topicId: null, tab: 'learn' }
          : { ...DEFAULT_PREP_ROUTE }
        setPrepRoute(nextRoute)
        pushAppHash('prep', nextRoute, { replace: true })
        window.scrollTo({ top: 0, behavior: 'smooth' })
        return true
      }

      if (currentMode !== 'read') {
        setMode('read')
        pushAppHash('read', DEFAULT_PREP_ROUTE, { replace: true })
        window.scrollTo({ top: 0, behavior: 'smooth' })
        return true
      }

      const now = Date.now()
      if (now - lastBackPressRef.current <= 2000) {
        void exitNativeApp()
        return true
      }

      lastBackPressRef.current = now
      showToast('বের হতে আবার ব্যাক চাপুন', 2000)
      return true
    }).then((unsub) => {
      if (disposed) unsub()
      else cleanup = unsub
    })

    return () => {
      disposed = true
      cleanup?.()
    }
  }, [showToast])

  const handleResetSyncCacheAndRetry = useCallback(async () => {
    if (resettingCache) return
    setResettingCache(true)
    try {
      await resetSyncCacheAndState()
      clearPrepLoaderCache()
      clearMapLoaderCache()
      await loadArchiveData()
    } finally {
      setResettingCache(false)
    }
  }, [loadArchiveData, resettingCache])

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

  const prevFiltersSignatureRef = useRef<string>(JSON.stringify(effectiveFilters))

  // Persist filters & pagination across web reloads and native app restarts
  useEffect(() => {
    persistStorageKey(
      ARCHIVE_FILTERS_STORAGE_KEY,
      JSON.stringify({ filters, page, pageSize, globalShowAnswers })
    )
  }, [filters, page, pageSize, globalShowAnswers])

  // Reset pagination only when filters actually change after initial mount
  useEffect(() => {
    const sig = JSON.stringify(effectiveFilters)
    if (prevFiltersSignatureRef.current !== sig) {
      prevFiltersSignatureRef.current = sig
      setPage(1)
    }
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
      if (nextMode === 'map') {
        setMode('map')
        pushAppHash('map', DEFAULT_PREP_ROUTE, { mapLayerId })
        window.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
      setMode(nextMode)
      pushAppHash(nextMode)
    },
    [mode, prepRoute, mapLayerId]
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
      const next = m === 'analytics' || m === 'prep' || m === 'map' ? 'read' : m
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
      const next = m === 'analytics' || m === 'prep' || m === 'map' ? 'read' : m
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
      <div className="flex min-h-screen items-center justify-center bg-[var(--paper-bg)] p-6 pt-safe pb-safe">
        <div className="editorial-card w-full max-w-md rounded-2xl p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="text-base font-bold text-rose-700 dark:text-rose-300">
            ডেটা লোড করা যায়নি
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
            {loadError || 'প্রশ্নব্যাংক ডেটা পড়া সম্ভব হয়নি।'}
          </p>
          <p className="mt-2 text-[11px] text-[var(--ink-muted)]">
            সিঙ্ক ক্যাশ রিসেট করলেও আপনার বুকমার্ক ও পড়ার অগ্রগতি অক্ষত থাকবে।
          </p>
          <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => void loadArchiveData()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-teal-900 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>পুনরায় চেষ্টা করুন</span>
            </button>
            <button
              type="button"
              disabled={resettingCache}
              onClick={() => void handleResetSyncCacheAndRetry()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)] px-4 py-2.5 text-xs font-bold text-[var(--ink-primary)] hover:bg-[var(--paper-border)]/60 disabled:opacity-50"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${resettingCache ? 'animate-spin' : ''}`} />
              <span>{resettingCache ? 'রিসেট হচ্ছে...' : 'সিঙ্ক ক্যাশ রিসেট করুন'}</span>
            </button>
          </div>
        </div>
      </div>
    )
  }

  const activeFilterCount = countActiveFilters(filters)

  return (
    <div className="min-h-screen bg-[var(--paper-bg)] text-[var(--ink-primary)] pb-safe">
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
        onApplyPendingUpdate={applyPendingContentUpdate}
      />

      <div className="mx-auto flex max-w-[1480px]">
        {/* Desktop & Mobile Sidebar (hidden in Preparation, Analytics & Map modes for full width) */}
        {mode !== 'prep' && mode !== 'analytics' && mode !== 'map' && (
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
        <main
          className={`flex-1 min-w-0 ${
            mode === 'map' ? 'px-2.5 sm:px-5 py-3 sm:py-4' : 'px-3 sm:px-6 py-5'
          }`}
        >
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
          ) : mode === 'map' ? (
            <BangladeshMapWorkspace
              allQuestions={allQuestions}
              theme={theme}
              initialLayerId={(mapLayerId as MapLayerId | null) ?? undefined}
              onLayerChange={handleMapLayerChange}
              onRegisterBackHandler={handleRegisterMapBack}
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

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 pb-safe"
        >
          <div className="rounded-full bg-stone-900/92 px-4 py-2 text-xs font-semibold text-amber-50 shadow-lg backdrop-blur-xs dark:bg-stone-100/95 dark:text-stone-950">
            {toastMessage}
          </div>
        </div>
      )}
    </div>
  )
}
