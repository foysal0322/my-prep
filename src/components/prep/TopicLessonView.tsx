import { useEffect, useMemo } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Layers,
  PlayCircle,
  Sparkles,
  Zap,
} from 'lucide-react'
import type { BCSQuestion, PracticeRecord } from '../../types/question'
import type {
  ConceptPracticeRecord,
  FlashcardRating,
  FlashcardSrsState,
  PrepConceptMCQ,
  PrepSubjectIndexItem,
  PrepTab,
  PrepTopicIndexItem,
  PrepTopicLesson,
  TopicMasteryResult,
  TopicMiniTestBest,
} from '../../types/prep'
import { getSubjectTheme, toBnNum } from '../../lib/prepThemes'
import { MasteryRing } from './MasteryRing'
import {
  ComparisonTableCard,
  ConceptAccordionList,
  ExamBriefBanner,
  MnemonicGrid,
  NctbCitationList,
  ReferenceShelfCard,
  ShortcutFormulaGrid,
  TrapAlertGrid,
  VisualTimelineCard,
} from './LessonBlocks'
import { FlashcardDeck } from './FlashcardDeck'
import { ConstitutionExplorer } from './ConstitutionExplorer'
import { MobileStudyBar } from './MobileStudyBar'
import { TopicPracticeArena } from './TopicPracticeArena'

export interface TopicLessonViewProps {
  subject: PrepSubjectIndexItem
  topicIndex: PrepTopicIndexItem
  lesson: PrepTopicLesson
  activeTab: PrepTab
  onTabChange: (tab: PrepTab) => void
  onBackToSubject: () => void
  onBackToHub: () => void
  prevTopic: PrepTopicIndexItem | null
  nextTopic: PrepTopicIndexItem | null
  onNavigateTopic: (topicId: string, tab?: PrepTab) => void
  pastQuestions: BCSQuestion[]
  predictedQuestions: PrepConceptMCQ[]
  bookmarks: Set<string>
  mistakes: Set<string>
  practiceMap: Record<string, PracticeRecord>
  conceptPracticeMap: Record<string, ConceptPracticeRecord>
  flashcardSrs: Record<string, FlashcardSrsState>
  isCompleted: boolean
  miniTestBest?: TopicMiniTestBest
  topicMastery: TopicMasteryResult
  onToggleComplete: (topicId: string) => void
  onRateFlashcard: (cardId: string, rating: FlashcardRating) => void
  onToggleBookmark: (uid: string) => void
  onAnswerPast: (uid: string, selected: string, isCorrect: boolean) => void
  onAnswerConcept: (
    uid: string,
    selected: string,
    isCorrect: boolean,
    topicId?: string
  ) => void
  onAddMistakes: (uids: string[]) => void
  onRecordMiniTest: (
    topicId: string,
    scorePct: number,
    netScore: number,
    total: number
  ) => void
  onOpenInArchive: (subjectSlug: string, topicId: string) => void
  onLaunchFullExam: (subjectSlug: string, topicId: string) => void
}

export function TopicLessonView({
  subject,
  topicIndex,
  lesson,
  activeTab,
  onTabChange,
  onBackToSubject,
  onBackToHub,
  prevTopic,
  nextTopic,
  onNavigateTopic,
  pastQuestions,
  predictedQuestions,
  bookmarks,
  mistakes,
  practiceMap,
  conceptPracticeMap,
  flashcardSrs,
  isCompleted,
  miniTestBest,
  topicMastery,
  onToggleComplete,
  onRateFlashcard,
  onToggleBookmark,
  onAnswerPast,
  onAnswerConcept,
  onAddMistakes,
  onRecordMiniTest,
  onOpenInArchive,
  onLaunchFullExam,
}: TopicLessonViewProps) {
  const theme = getSubjectTheme(subject.slug)

  // Scroll cleanly to top when switching topics
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [lesson.topicId])

  const pastShortcutCount = useMemo(
    () =>
      pastQuestions.filter(
        (q) =>
          Boolean(q.shortcutTechnique?.trim()) ||
          Boolean(q.shortcutFormula?.trim())
      ).length,
    [pastQuestions]
  )

  const shortcutsTabTotal =
    lesson.shortcuts.length +
    lesson.mnemonics.length +
    lesson.traps.length +
    pastShortcutCount

  const practiceTabTotal =
    pastQuestions.length +
    lesson.conceptMcqs.length +
    predictedQuestions.length

  const tabs: {
    id: PrepTab
    label: string
    shortLabel: string
    icon: typeof BookOpen
    count: number
    hasDueDot?: boolean
  }[] = [
    {
      id: 'learn',
      label: 'পড়ুন',
      shortLabel: 'পড়ুন',
      icon: BookOpen,
      count: lesson.concepts.length,
    },
    {
      id: 'shortcuts',
      label: 'শর্টকাট ও ছন্দ',
      shortLabel: 'শর্টকাট',
      icon: Zap,
      count: shortcutsTabTotal,
    },
    {
      id: 'flashcards',
      label: 'ফ্ল্যাশকার্ড',
      shortLabel: 'কার্ড',
      icon: Layers,
      count: lesson.flashcards.length,
      hasDueDot: topicMastery.dueFlashcards > 0,
    },
    {
      id: 'practice',
      label: 'প্র্যাকটিস',
      shortLabel: 'প্র্যাকটিস',
      icon: PlayCircle,
      count: practiceTabTotal,
    },
  ]

  const isConstitutionTopic = lesson.topicId === 'BD_CONSTITUTION_T'

  return (
    <div className="mx-auto max-w-4xl space-y-4 sm:space-y-5 pb-mobile-study-bar">
      {/* Breadcrumb */}
      <nav
        aria-label="ব্রেডক্রাম্ব"
        className="flex flex-wrap items-center gap-1 text-xs sm:text-sm text-[var(--ink-secondary)]"
      >
        <button
          type="button"
          onClick={onBackToHub}
          className="rounded-md px-1.5 py-1 font-semibold hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]"
        >
          প্রস্তুতি
        </button>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
        <button
          type="button"
          onClick={onBackToSubject}
          className="max-w-[170px] sm:max-w-none truncate rounded-md px-1.5 py-1 font-semibold hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]"
        >
          {subject.nameBn}
        </button>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
        <span className={`font-bold ${theme.textAccent} truncate max-w-[200px] sm:max-w-xs`}>
          {lesson.titleBn}
        </span>
      </nav>

      {/* Topic Header Card */}
      <header className="editorial-card rounded-2xl overflow-hidden">
        <div className={`h-1.5 w-full ${theme.accentBar}`} />

        <div className="p-4 sm:p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${theme.badge}`}>
                {lesson.syllabusUnit || subject.nameBn}
              </span>
              {isCompleted && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">
                  <CheckCircle2 className="h-3 w-3" />
                  সম্পন্ন হয়েছে
                </span>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight leading-snug text-[var(--ink-primary)] break-words">
              {lesson.titleBn}
            </h1>
            {lesson.titleEn && lesson.titleEn !== lesson.titleBn && (
              <p className="text-xs sm:text-sm font-medium text-[var(--ink-secondary)]">
                {lesson.titleEn}
              </p>
            )}

            {/* Compact Mastery Breakdown */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] font-medium text-[var(--ink-muted)]">
              <span>পাঠ: {toBnNum(topicMastery.lessonPct)}%</span>
              <span>·</span>
              <span>ফ্ল্যাশকার্ড: {toBnNum(topicMastery.flashcardPct)}%</span>
              <span>·</span>
              <span>প্র্যাকটিস: {toBnNum(topicMastery.practicePct)}%</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-[var(--paper-border)] pt-3 sm:border-t-0 sm:pt-0 sm:justify-end">
            <MasteryRing
              percent={topicMastery.totalPct}
              size="md"
              strokeClass={theme.ringStroke}
            />

            <button
              type="button"
              onClick={() => onToggleComplete(lesson.topicId)}
              aria-pressed={isCompleted}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs sm:text-sm font-bold transition-colors ${
                isCompleted
                  ? 'border-emerald-300 bg-emerald-100 text-emerald-900 hover:bg-emerald-200/80 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-200'
                  : 'border-[var(--paper-border)] bg-[var(--paper-recessed)] text-[var(--ink-primary)] hover:border-emerald-400/70'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{isCompleted ? 'সম্পন্ন হয়েছে' : 'সম্পন্ন মার্ক করুন'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* 4-Tab Switcher Bar (sticky on desktop, clean full-width grid on mobile) */}
      <div
        role="tablist"
        aria-label="টপিক লার্নিং ট্যাবসমূহ"
        className="xl:sticky xl:top-[68px] z-20 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-card)]/95 p-1.5 shadow-sm backdrop-blur-md"
      >
        <div className="grid grid-cols-4 gap-1 sm:gap-1.5">
          {tabs.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onTabChange(tab.id)}
                className={`relative flex min-h-[44px] flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-xl px-1.5 sm:px-3 py-1.5 text-[11px] sm:text-xs md:text-sm font-bold transition-all ${
                  isActive
                    ? theme.activeTab
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <div className="relative flex items-center gap-1">
                  <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                  <span className="sm:hidden truncate">{tab.shortLabel}</span>
                  <span className="hidden sm:inline truncate">{tab.label}</span>
                  {tab.hasDueDot && !isActive && (
                    <span
                      className="h-2 w-2 rounded-full bg-amber-500"
                      title="রিভিউ কার্ড বাকি আছে"
                    />
                  )}
                </div>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none ${
                    isActive
                      ? 'bg-white/20 text-white dark:bg-slate-950/20 dark:text-slate-950'
                      : 'bg-[var(--paper-recessed)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {toBnNum(tab.count)}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Tab Content Panel */}
      <div role="tabpanel" className="space-y-5 min-w-0">
        {activeTab === 'learn' && (
          <>
            <ExamBriefBanner
              lesson={lesson}
              topicIndex={topicIndex}
              theme={theme}
            />

            <ConceptAccordionList concepts={lesson.concepts} theme={theme} />

            {/* Embedded Interactive Constitution Explorer for BD_CONSTITUTION_T */}
            {isConstitutionTopic && <ConstitutionExplorer compact />}

            {lesson.tables.length > 0 && (
              <div className="space-y-4">
                {lesson.tables.map((table, idx) => (
                  <ComparisonTableCard
                    key={`${table.title}-${idx}`}
                    table={table}
                    theme={theme}
                  />
                ))}
              </div>
            )}

            {lesson.timelines.length > 0 && (
              <VisualTimelineCard items={lesson.timelines} theme={theme} />
            )}

            {lesson.nctbExcerpts.length > 0 && (
              <NctbCitationList excerpts={lesson.nctbExcerpts} />
            )}

            {lesson.resources.length > 0 && (
              <ReferenceShelfCard resources={lesson.resources} theme={theme} />
            )}

            {/* Next Step Action Strip */}
            <div className="editorial-card rounded-2xl p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-extrabold text-[var(--ink-primary)]">
                  মূল পাঠ পড়া শেষ? এবার ঝালাই করে নিন
                </p>
                <p className="text-xs text-[var(--ink-secondary)]">
                  শর্টকাট ও ছন্দ দেখে ফ্ল্যাশকার্ড বা প্র্যাকটিস গ্রাউন্ডে নিজেকে যাচাই করুন।
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onTabChange('shortcuts')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-amber-300/80 bg-amber-50/90 px-3.5 text-xs sm:text-sm font-bold text-amber-950 hover:bg-amber-100 dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-200"
                >
                  <Zap className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <span>শর্টকাট ও ছন্দ</span>
                </button>
                <button
                  type="button"
                  onClick={() => onTabChange('practice')}
                  className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs sm:text-sm font-bold shadow-sm ${theme.buttonSolid}`}
                >
                  <span>প্র্যাকটিস শুরু করুন</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}

        {activeTab === 'shortcuts' && (
          <>
            <ShortcutFormulaGrid
              shortcuts={lesson.shortcuts}
              pastQuestions={pastQuestions}
              theme={theme}
            />

            <MnemonicGrid mnemonics={lesson.mnemonics} />

            <TrapAlertGrid traps={lesson.traps} />

            {shortcutsTabTotal === 0 && (
              <div className="editorial-card rounded-2xl p-6 text-center">
                <Sparkles className="mx-auto h-7 w-7 text-[var(--ink-muted)]" />
                <p className="mt-2 text-sm font-semibold text-[var(--ink-primary)]">
                  এই টপিকের জন্য আলাদা শর্টকাট বা ছন্দ এখনও যোগ করা হয়নি।
                </p>
              </div>
            )}

            <div className="editorial-card rounded-2xl p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-extrabold text-[var(--ink-primary)]">
                  মনে রাখার কৌশলগুলো ঝালাই হয়ে গেছে?
                </p>
                <p className="text-xs text-[var(--ink-secondary)]">
                  এখন ফ্ল্যাশকার্ড দিয়ে অ্যাক্টিভ রিকল করুন অথবা সরাসরি প্র্যাকটিস দিন।
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onTabChange('flashcards')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)] px-3.5 text-xs sm:text-sm font-bold text-[var(--ink-primary)]"
                >
                  <Layers className="h-4 w-4" />
                  <span>ফ্ল্যাশকার্ড ({toBnNum(lesson.flashcards.length)})</span>
                </button>
                <button
                  type="button"
                  onClick={() => onTabChange('practice')}
                  className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs sm:text-sm font-bold shadow-sm ${theme.buttonSolid}`}
                >
                  <span>প্র্যাকটিস গ্রাউন্ড</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}

        {activeTab === 'flashcards' && (
          <FlashcardDeck
            flashcards={lesson.flashcards}
            flashcardSrs={flashcardSrs}
            theme={theme}
            onRateFlashcard={onRateFlashcard}
            onGoToPractice={() => onTabChange('practice')}
          />
        )}

        {activeTab === 'practice' && (
          <TopicPracticeArena
            topicLesson={lesson}
            topicIndex={topicIndex}
            subjectNameBn={subject.nameBn}
            pastQuestions={pastQuestions}
            predictedQuestions={predictedQuestions}
            bookmarks={bookmarks}
            mistakes={mistakes}
            practiceMap={practiceMap}
            conceptPracticeMap={conceptPracticeMap}
            miniTestBest={miniTestBest}
            onToggleBookmark={onToggleBookmark}
            onAnswerPast={onAnswerPast}
            onAnswerConcept={onAnswerConcept}
            onAddMistakes={onAddMistakes}
            onRecordMiniTest={onRecordMiniTest}
            onOpenInArchive={onOpenInArchive}
            onLaunchFullExam={onLaunchFullExam}
          />
        )}
      </div>

      {/* Desktop Prev / Roadmap / Next Footer */}
      <footer className="hidden lg:grid grid-cols-[1fr_auto_1fr] items-center gap-3 pt-4 border-t border-[var(--paper-border)]">
        <div>
          {prevTopic ? (
            <button
              type="button"
              onClick={() => onNavigateTopic(prevTopic.topicId, 'learn')}
              className="group flex w-full items-center gap-3 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-card)] p-3.5 text-left transition-colors hover:bg-[var(--paper-recessed)]/60"
            >
              <ArrowLeft className="h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform group-hover:-translate-x-0.5" />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                  পূর্ববর্তী টপিক
                </div>
                <div className="truncate text-sm font-bold text-[var(--ink-primary)]">
                  {prevTopic.titleBn}
                </div>
              </div>
            </button>
          ) : (
            <div />
          )}
        </div>

        <button
          type="button"
          onClick={onBackToSubject}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] px-4 text-xs font-bold text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]"
        >
          সব টপিক দেখুন
        </button>

        <div>
          {nextTopic ? (
            <button
              type="button"
              onClick={() => onNavigateTopic(nextTopic.topicId, 'learn')}
              className="group flex w-full items-center justify-end gap-3 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-card)] p-3.5 text-right transition-colors hover:bg-[var(--paper-recessed)]/60"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                  পরবর্তী টপিক
                </div>
                <div className="truncate text-sm font-bold text-[var(--ink-primary)]">
                  {nextTopic.titleBn}
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform group-hover:translate-x-0.5" />
            </button>
          ) : (
            <div />
          )}
        </div>
      </footer>

      {/* Mobile Sticky Bottom Thumb-Bar */}
      <MobileStudyBar
        prevTopic={prevTopic}
        nextTopic={nextTopic}
        activeTab={activeTab}
        isCompleted={isCompleted}
        theme={theme}
        onNavigateTopic={onNavigateTopic}
        onToggleComplete={() => onToggleComplete(lesson.topicId)}
        onGoToPractice={() => onTabChange('practice')}
      />
    </div>
  )
}
