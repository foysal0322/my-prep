import { ArrowLeft, ArrowRight, CheckCircle2, PlayCircle } from 'lucide-react'
import type { PrepTab, PrepTopicIndexItem } from '../../types/prep'
import type { SubjectTheme } from '../../lib/prepThemes'

export interface MobileStudyBarProps {
  prevTopic: PrepTopicIndexItem | null
  nextTopic: PrepTopicIndexItem | null
  activeTab: PrepTab
  isCompleted: boolean
  theme: SubjectTheme
  onNavigateTopic: (topicId: string, tab?: PrepTab) => void
  onToggleComplete: () => void
  onGoToPractice: () => void
}

export function MobileStudyBar({
  prevTopic,
  nextTopic,
  activeTab,
  isCompleted,
  theme,
  onNavigateTopic,
  onToggleComplete,
  onGoToPractice,
}: MobileStudyBarProps) {
  const showPracticeCta = isCompleted && activeTab !== 'practice'

  return (
    <nav
      aria-label="টপিক দ্রুত নেভিগেশন"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--paper-border)] bg-[var(--paper-card)]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(28,25,23,0.08)] dark:shadow-[0_-4px_20px_rgba(0,0,0,0.35)]"
    >
      <div className="mx-auto grid max-w-xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-2.5 py-2">
        {/* Previous Topic */}
        <button
          type="button"
          disabled={!prevTopic}
          onClick={() => prevTopic && onNavigateTopic(prevTopic.topicId, 'learn')}
          aria-label={prevTopic ? `পূর্ববর্তী টপিক: ${prevTopic.titleBn}` : 'পূর্ববর্তী টপিক নেই'}
          title={prevTopic ? prevTopic.titleBn : 'পূর্ববর্তী টপিক নেই'}
          className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-2.5 text-xs font-semibold transition-colors ${
            prevTopic
              ? 'border-[var(--paper-border)] bg-[var(--paper-recessed)] text-[var(--ink-primary)] active:scale-[0.98]'
              : 'cursor-not-allowed border-transparent bg-[var(--paper-recessed)]/45 text-[var(--ink-muted)] opacity-55'
          }`}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">পূর্ববর্তী</span>
        </button>

        {/* Center Primary Action */}
        {showPracticeCta ? (
          <button
            type="button"
            onClick={onGoToPractice}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap shadow-sm transition-transform active:scale-[0.98] ${theme.buttonSolid}`}
          >
            <PlayCircle className="h-4 w-4 shrink-0" />
            <span>প্র্যাকটিসে যান</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleComplete}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap shadow-sm transition-transform active:scale-[0.98] ${
              isCompleted
                ? 'border border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-200'
                : theme.buttonSolid
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{isCompleted ? 'সম্পন্ন হয়েছে' : 'সম্পন্ন মার্ক করুন'}</span>
          </button>
        )}

        {/* Next Topic */}
        <button
          type="button"
          disabled={!nextTopic}
          onClick={() => nextTopic && onNavigateTopic(nextTopic.topicId, 'learn')}
          aria-label={nextTopic ? `পরবর্তী টপিক: ${nextTopic.titleBn}` : 'পরবর্তী টপিক নেই'}
          title={nextTopic ? nextTopic.titleBn : 'পরবর্তী টপিক নেই'}
          className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-2.5 text-xs font-semibold transition-colors ${
            nextTopic
              ? 'border-[var(--paper-border)] bg-[var(--paper-recessed)] text-[var(--ink-primary)] active:scale-[0.98]'
              : 'cursor-not-allowed border-transparent bg-[var(--paper-recessed)]/45 text-[var(--ink-muted)] opacity-55'
          }`}
        >
          <span className="truncate">পরবর্তী</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
        </button>
      </div>
    </nav>
  )
}
