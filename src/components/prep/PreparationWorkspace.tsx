import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, ArrowLeft, RefreshCw } from 'lucide-react'
import type { BCSQuestion, PracticeRecord } from '../../types/question'
import type {
  PrepConceptMCQ,
  PrepIndex,
  PrepRouteState,
  PrepSubjectBundle,
  PrepTab,
} from '../../types/prep'
import type { usePrepStorage } from '../../hooks/usePrepStorage'
import {
  clearPrepLoaderCache,
  loadPredicted52ndMcqs,
  loadPrepIndex,
  loadSubjectPrepBundle,
  preloadSubjectPrepBundle,
} from '../../lib/prepLoader'
import { PrepHubView } from './PrepHubView'
import { SubjectRoadmapView } from './SubjectRoadmapView'
import { TopicLessonView } from './TopicLessonView'
import { ShortcutVaultModal } from './ShortcutVaultModal'
import { ProgressBackupModal } from './ProgressBackupModal'
import { ConstitutionExplorer } from './ConstitutionExplorer'

export type PrepStorageApi = ReturnType<typeof usePrepStorage>

export interface PreparationWorkspaceProps {
  prepRoute: PrepRouteState
  onNavigatePrep: (
    nextRoute: PrepRouteState,
    options?: { replace?: boolean }
  ) => void
  allQuestions: BCSQuestion[]
  bookmarks: Set<string>
  mistakes: Set<string>
  practiceMap: Record<string, PracticeRecord>
  prepStorage: PrepStorageApi
  onToggleBookmark: (uid: string) => void
  onAnswerPast: (uid: string, selected: string, isCorrect: boolean) => void
  onAddMistakes: (uids: string[]) => void
  onArchiveReload: () => void
  onOpenInArchive: (subjectSlug: string, topicId: string) => void
  onLaunchFullExam: (subjectSlug: string, topicId: string) => void
  onOpenMistakesPractice: () => void
}

function HubLoadingSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-pulse">
      <div className="editorial-card rounded-3xl p-6 sm:p-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex gap-2">
              <div className="h-6 w-48 rounded-full bg-[var(--paper-recessed)]" />
              <div className="h-6 w-32 rounded-full bg-[var(--paper-recessed)]" />
            </div>
            <div className="h-7 w-72 rounded-xl bg-[var(--paper-recessed)]" />
            <div className="h-4 w-full max-w-lg rounded-lg bg-[var(--paper-recessed)]" />
            <div className="flex gap-4 pt-2">
              <div className="h-24 w-60 rounded-2xl bg-[var(--paper-recessed)]" />
              <div className="h-24 flex-1 rounded-2xl bg-[var(--paper-recessed)]" />
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="h-44 rounded-2xl bg-[var(--paper-recessed)]" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="editorial-card h-20 rounded-2xl bg-[var(--paper-recessed)]/50"
          />
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="editorial-card h-48 rounded-2xl bg-[var(--paper-recessed)]/40"
          />
        ))}
      </div>
    </div>
  )
}

function LessonLoadingSkeleton() {
  return (
    <div className="mx-auto max-w-4xl space-y-4 animate-pulse">
      <div className="h-5 w-56 rounded-lg bg-[var(--paper-recessed)]" />
      <div className="editorial-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2 flex-1">
            <div className="h-5 w-32 rounded-md bg-[var(--paper-recessed)]" />
            <div className="h-7 w-72 max-w-full rounded-xl bg-[var(--paper-recessed)]" />
          </div>
          <div className="h-14 w-14 rounded-full bg-[var(--paper-recessed)]" />
        </div>
        <div className="grid grid-cols-4 gap-2 pt-2">
          <div className="h-10 rounded-xl bg-[var(--paper-recessed)]" />
          <div className="h-10 rounded-xl bg-[var(--paper-recessed)]" />
          <div className="h-10 rounded-xl bg-[var(--paper-recessed)]" />
          <div className="h-10 rounded-xl bg-[var(--paper-recessed)]" />
        </div>
      </div>
      <div className="editorial-card h-44 rounded-2xl bg-[var(--paper-recessed)]/40" />
      <div className="editorial-card h-56 rounded-2xl bg-[var(--paper-recessed)]/40" />
    </div>
  )
}

export function PreparationWorkspace({
  prepRoute,
  onNavigatePrep,
  allQuestions,
  bookmarks,
  mistakes,
  practiceMap,
  prepStorage,
  onToggleBookmark,
  onAnswerPast,
  onAddMistakes,
  onArchiveReload,
  onOpenInArchive,
  onLaunchFullExam,
  onOpenMistakesPractice,
}: PreparationWorkspaceProps) {
  const [prepIndex, setPrepIndex] = useState<PrepIndex | null>(null)
  const [indexLoading, setIndexLoading] = useState(true)
  const [indexError, setIndexError] = useState<string | null>(null)
  const [indexRetryNonce, setIndexRetryNonce] = useState(0)

  const [bundlesBySubject, setBundlesBySubject] = useState<
    Record<string, PrepSubjectBundle>
  >({})
  const [bundleLoadingSlug, setBundleLoadingSlug] = useState<string | null>(null)
  const [bundleError, setBundleError] = useState<string | null>(null)
  const [bundleRetryNonce, setBundleRetryNonce] = useState(0)

  const [predictedMcqs, setPredictedMcqs] = useState<PrepConceptMCQ[] | null>(
    null
  )

  const [vaultOpen, setVaultOpen] = useState(false)
  const [vaultSubjectSlug, setVaultSubjectSlug] = useState<string | null>(null)
  const [backupOpen, setBackupOpen] = useState(false)
  const [constitutionOpen, setConstitutionOpen] = useState(false)

  // 1. Load PrepIndex once (with retry support)
  useEffect(() => {
    let cancelled = false
    setIndexLoading(true)
    setIndexError(null)

    loadPrepIndex()
      .then((data) => {
        if (cancelled) return
        setPrepIndex(data)
        setIndexLoading(false)
      })
      .catch((err) => {
        if (cancelled) return
        setIndexError(
          err instanceof Error
            ? err.message
            : 'প্রস্তুতি ইনডেক্স লোড করা যায়নি।'
        )
        setIndexLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [indexRetryNonce])

  const activeSubject = useMemo(() => {
    if (!prepIndex || !prepRoute.subjectSlug) return null
    return (
      prepIndex.subjects.find((s) => s.slug === prepRoute.subjectSlug) ?? null
    )
  }, [prepIndex, prepRoute.subjectSlug])

  const activeTopicInfo = useMemo(() => {
    if (!activeSubject || !prepRoute.topicId) return null
    const idx = activeSubject.topics.findIndex(
      (t) => t.topicId === prepRoute.topicId
    )
    if (idx === -1) return null
    return {
      topic: activeSubject.topics[idx],
      prevTopic: idx > 0 ? activeSubject.topics[idx - 1] : null,
      nextTopic:
        idx < activeSubject.topics.length - 1
          ? activeSubject.topics[idx + 1]
          : null,
    }
  }, [activeSubject, prepRoute.topicId])

  // Preload subject bundle as soon as learner opens its Subject Roadmap
  useEffect(() => {
    if (activeSubject && !activeTopicInfo) {
      preloadSubjectPrepBundle(activeSubject.slug)
    }
  }, [activeSubject, activeTopicInfo])

  // 2. Lazy load active subject bundle when entering a Topic
  const neededSubjectSlug =
    activeSubject && activeTopicInfo ? activeSubject.slug : null
  const loadedBundle = neededSubjectSlug
    ? bundlesBySubject[neededSubjectSlug] ?? null
    : null

  useEffect(() => {
    if (!neededSubjectSlug) {
      setBundleLoadingSlug(null)
      setBundleError(null)
      return
    }
    if (bundlesBySubject[neededSubjectSlug]) {
      setBundleLoadingSlug(null)
      setBundleError(null)
      return
    }

    let cancelled = false
    setBundleLoadingSlug(neededSubjectSlug)
    setBundleError(null)

    loadSubjectPrepBundle(neededSubjectSlug)
      .then((bundle) => {
        if (cancelled) return
        setBundlesBySubject((prev) => ({
          ...prev,
          [neededSubjectSlug]: bundle,
        }))
        setBundleLoadingSlug(null)
      })
      .catch((err) => {
        if (cancelled) return
        setBundleError(
          err instanceof Error
            ? err.message
            : 'টপিক স্টাডি মডিউল লোড করা যায়নি।'
        )
        setBundleLoadingSlug(null)
      })

    return () => {
      cancelled = true
    }
  }, [neededSubjectSlug, bundlesBySubject, bundleRetryNonce])

  // 3. Lazy load 52nd Predicted MCQs once when entering any Topic
  useEffect(() => {
    if (!neededSubjectSlug || predictedMcqs !== null) return
    let cancelled = false
    loadPredicted52ndMcqs()
      .then((items) => {
        if (!cancelled) setPredictedMcqs(items)
      })
      .catch(() => {
        if (!cancelled) setPredictedMcqs([])
      })
    return () => {
      cancelled = true
    }
  }, [neededSubjectSlug, predictedMcqs])

  // 4. Normalize invalid deep-link routes once prepIndex is available
  useEffect(() => {
    if (!prepIndex) return
    if (prepRoute.subjectSlug && !activeSubject) {
      onNavigatePrep(
        { subjectSlug: null, topicId: null, tab: 'learn' },
        { replace: true }
      )
      return
    }
    if (activeSubject && prepRoute.topicId && !activeTopicInfo) {
      onNavigatePrep(
        { subjectSlug: activeSubject.slug, topicId: null, tab: 'learn' },
        { replace: true }
      )
    }
  }, [prepIndex, prepRoute, activeSubject, activeTopicInfo, onNavigatePrep])

  const activeLesson =
    activeTopicInfo && loadedBundle
      ? loadedBundle.topics[activeTopicInfo.topic.topicId] ?? null
      : null

  // 5. Persist lastVisited whenever viewing a valid Topic lesson
  const { setLastVisited } = prepStorage
  useEffect(() => {
    if (!activeSubject || !activeTopicInfo || !activeLesson) return
    setLastVisited(
      activeSubject.slug,
      activeTopicInfo.topic.topicId,
      prepRoute.tab
    )
  }, [
    activeSubject,
    activeTopicInfo,
    activeLesson,
    prepRoute.tab,
    setLastVisited,
  ])

  // Escape-to-close for standalone Constitution Explorer modal
  useEffect(() => {
    if (!constitutionOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setConstitutionOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [constitutionOpen])

  // Computed readiness for Hub
  const overallReadiness = useMemo(() => {
    if (!prepIndex) {
      return {
        readinessPct: 0,
        completedTopics: 0,
        totalTopics: 0,
        dueFlashcards: 0,
        bySubject: {},
      }
    }
    return prepStorage.computeOverallReadiness(
      prepIndex,
      allQuestions,
      practiceMap
    )
  }, [prepIndex, allQuestions, practiceMap, prepStorage])

  // Filtered past + predicted MCQs for active topic
  const topicPastQuestions = useMemo(() => {
    if (!activeTopicInfo) return []
    const targetId = activeTopicInfo.topic.topicId
    return allQuestions.filter((q) => q.topicId === targetId)
  }, [allQuestions, activeTopicInfo])

  const topicPredictedQuestions = useMemo(() => {
    if (!activeTopicInfo || !predictedMcqs) return []
    const targetId = activeTopicInfo.topic.topicId
    return predictedMcqs.filter((q) => q.topicId === targetId)
  }, [predictedMcqs, activeTopicInfo])

  const topicMastery = useMemo(() => {
    if (!activeTopicInfo) {
      return {
        totalPct: 0,
        lessonPct: 0,
        flashcardPct: 0,
        practicePct: 0,
        dueFlashcards: 0,
      }
    }
    const flashcardIds = activeLesson
      ? activeLesson.flashcards.map((fc) => fc.id)
      : undefined
    return prepStorage.computeTopicMastery(
      activeTopicInfo.topic,
      topicPastQuestions,
      practiceMap,
      flashcardIds
    )
  }, [
    activeTopicInfo,
    activeLesson,
    topicPastQuestions,
    practiceMap,
    prepStorage,
  ])

  // Navigation helpers
  const goToHub = useCallback(() => {
    onNavigatePrep({ subjectSlug: null, topicId: null, tab: 'learn' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [onNavigatePrep])

  const goToSubject = useCallback(
    (subjectSlug: string) => {
      onNavigatePrep({ subjectSlug, topicId: null, tab: 'learn' })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [onNavigatePrep]
  )

  const goToTopic = useCallback(
    (subjectSlug: string, topicId: string, tab: PrepTab = 'learn') => {
      onNavigatePrep({ subjectSlug, topicId, tab })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [onNavigatePrep]
  )

  const handleOpenVault = useCallback((subjectSlug?: string | null) => {
    setVaultSubjectSlug(subjectSlug ?? null)
    setVaultOpen(true)
  }, [])

  // Loading & error states for PrepIndex
  if (indexLoading) {
    return <HubLoadingSkeleton />
  }

  if (indexError || !prepIndex) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <div className="editorial-card rounded-2xl p-6 text-center space-y-3">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
            <AlertCircle className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-[var(--ink-primary)]">
            প্রস্তুতি মডিউল লোড করা যায়নি
          </h2>
          <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
            {indexError || 'ইন্টারনেট সংযোগ বা ডেটা ফাইল পরীক্ষা করে আবার চেষ্টা করুন।'}
          </p>
          <button
            type="button"
            onClick={() => {
              clearPrepLoaderCache()
              setIndexRetryNonce((n) => n + 1)
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-800 px-4 py-2 text-xs font-bold text-white hover:bg-teal-900 dark:bg-teal-500 dark:text-slate-950"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            আবার চেষ্টা করুন
          </button>
        </div>
      </div>
    )
  }

  // Determine active route view
  let content: React.ReactNode

  if (!activeSubject) {
    content = (
      <PrepHubView
        prepIndex={prepIndex}
        completedTopics={prepStorage.completedTopics}
        flashcardSrs={prepStorage.flashcardSrs}
        lastVisited={prepStorage.lastVisited}
        dailyStreak={prepStorage.dailyStreak}
        mistakeCount={mistakes.size}
        readiness={overallReadiness}
        onSelectSubject={goToSubject}
        onSelectTopic={goToTopic}
        onOpenVault={handleOpenVault}
        onOpenConstitution={() => setConstitutionOpen(true)}
        onOpenBackup={() => setBackupOpen(true)}
        onOpenMistakesPractice={onOpenMistakesPractice}
      />
    )
  } else if (!activeTopicInfo) {
    content = (
      <SubjectRoadmapView
        subject={activeSubject}
        allQuestions={allQuestions}
        practiceMap={practiceMap}
        completedTopics={prepStorage.completedTopics}
        computeTopicMastery={prepStorage.computeTopicMastery}
        computeSubjectMastery={prepStorage.computeSubjectMastery}
        onBackToHub={goToHub}
        onSelectTopic={(topicId: string, tab: PrepTab = 'learn') =>
          goToTopic(activeSubject.slug, topicId, tab)
        }
        onOpenConstitution={
          activeSubject.slug === 'BANGLADESH-AFFAIRS'
            ? () => setConstitutionOpen(true)
            : undefined
        }
        onOpenVault={(slug: string) => handleOpenVault(slug)}
      />
    )
  } else if (bundleError) {
    content = (
      <div className="mx-auto max-w-lg py-10">
        <div className="editorial-card rounded-2xl p-6 text-center space-y-3">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
            <AlertCircle className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-[var(--ink-primary)]">
            {activeSubject.nameBn} মডিউল লোড করা যায়নি
          </h2>
          <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
            {bundleError}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => goToSubject(activeSubject.slug)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3.5 py-2 text-xs font-bold text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              বিষয়ে ফিরে যান
            </button>
            <button
              type="button"
              onClick={() => {
                clearPrepLoaderCache(activeSubject.slug)
                setBundleError(null)
                setBundleRetryNonce((n) => n + 1)
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-800 px-4 py-2 text-xs font-bold text-white hover:bg-teal-900 dark:bg-teal-500 dark:text-slate-950"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              আবার চেষ্টা করুন
            </button>
          </div>
        </div>
      </div>
    )
  } else if (
    bundleLoadingSlug === activeSubject.slug ||
    !loadedBundle
  ) {
    content = <LessonLoadingSkeleton />
  } else if (!activeLesson) {
    content = (
      <div className="mx-auto max-w-lg py-10">
        <div className="editorial-card rounded-2xl p-6 text-center space-y-3">
          <h2 className="text-base font-bold text-[var(--ink-primary)]">
            এই টপিকের পাঠ্যসূচি খুঁজে পাওয়া যায়নি
          </h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            টপিক আইডি: <code className="font-mono">{activeTopicInfo.topic.topicId}</code>
          </p>
          <button
            type="button"
            onClick={() => goToSubject(activeSubject.slug)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-800 px-4 py-2 text-xs font-bold text-white hover:bg-teal-900 dark:bg-teal-500 dark:text-slate-950"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {activeSubject.nameBn} রোডম্যাপে ফিরুন
          </button>
        </div>
      </div>
    )
  } else {
    content = (
      <TopicLessonView
        subject={activeSubject}
        topicIndex={activeTopicInfo.topic}
        lesson={activeLesson}
        activeTab={prepRoute.tab}
        onTabChange={(nextTab: PrepTab) =>
          onNavigatePrep({
            subjectSlug: activeSubject.slug,
            topicId: activeTopicInfo.topic.topicId,
            tab: nextTab,
          })
        }
        onBackToSubject={() => goToSubject(activeSubject.slug)}
        onBackToHub={goToHub}
        prevTopic={activeTopicInfo.prevTopic}
        nextTopic={activeTopicInfo.nextTopic}
        onNavigateTopic={(topicId: string, tab: PrepTab = 'learn') =>
          goToTopic(activeSubject.slug, topicId, tab)
        }
        pastQuestions={topicPastQuestions}
        predictedQuestions={topicPredictedQuestions}
        bookmarks={bookmarks}
        mistakes={mistakes}
        practiceMap={practiceMap}
        conceptPracticeMap={prepStorage.conceptPracticeMap}
        flashcardSrs={prepStorage.flashcardSrs}
        isCompleted={Boolean(
          prepStorage.completedTopics[activeTopicInfo.topic.topicId]
        )}
        miniTestBest={
          prepStorage.topicMiniTestBest[activeTopicInfo.topic.topicId]
        }
        topicMastery={topicMastery}
        onToggleComplete={prepStorage.toggleTopicComplete}
        onRateFlashcard={prepStorage.rateFlashcard}
        onToggleBookmark={onToggleBookmark}
        onAnswerPast={onAnswerPast}
        onAnswerConcept={prepStorage.recordConceptAnswer}
        onAddMistakes={onAddMistakes}
        onRecordMiniTest={prepStorage.recordMiniTestResult}
        onOpenInArchive={onOpenInArchive}
        onLaunchFullExam={onLaunchFullExam}
      />
    )
  }

  return (
    <>
      {content}

      {/* Global Shortcut & ছন্দ Vault Modal */}
      <ShortcutVaultModal
        isOpen={vaultOpen}
        vault={prepIndex.vault}
        subjects={prepIndex.subjects}
        initialSubjectSlug={vaultSubjectSlug}
        onClose={() => setVaultOpen(false)}
        onJumpToTopic={(subjectSlug, topicId, tab = 'shortcuts') =>
          goToTopic(subjectSlug, topicId, tab)
        }
      />

      {/* Progress JSON Backup / Restore Modal */}
      <ProgressBackupModal
        isOpen={backupOpen}
        onClose={() => setBackupOpen(false)}
        exportAllProgress={prepStorage.exportAllProgress}
        importAllProgress={prepStorage.importAllProgress}
        onArchiveReload={onArchiveReload}
        statsSummary={{
          completedTopics: overallReadiness.completedTopics,
          totalTopics: overallReadiness.totalTopics,
          flashcardsReviewed: Object.keys(prepStorage.flashcardSrs).length,
          bookmarks: bookmarks.size,
          mistakes: mistakes.size,
          dailyStreak: prepStorage.dailyStreak,
        }}
      />

      {/* Standalone Constitution Explorer Modal (from Hub or Bangladesh Affairs Roadmap) */}
      {constitutionOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 sm:p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="বাংলাদেশের সংবিধান এক্সপ্লোরার"
          onClick={() => setConstitutionOpen(false)}
        >
          <div
            className="relative max-h-[92vh] sm:max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-t-3xl sm:rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <ConstitutionExplorer
              onClose={() => setConstitutionOpen(false)}
            />
          </div>
        </div>
      )}
    </>
  )
}
