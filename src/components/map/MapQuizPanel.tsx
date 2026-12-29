import { useMemo } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  Flame,
  Gamepad2,
  Lightbulb,
  RotateCcw,
  Target,
  Trophy,
  X,
  XCircle,
} from 'lucide-react'
import type { DistrictGeo, MapLayerId, MapQuizQuestion } from '../../types/map'

interface MapQuizPanelProps {
  quizBank: MapQuizQuestion[]
  districts: DistrictGeo[]
  selectedCategory: string
  currentQuestion: MapQuizQuestion | null
  questionIndex: number
  totalInPool: number
  status: 'answering' | 'correct' | 'wrong'
  guessedDistrictId: string | null
  hintVisible: boolean
  score: number
  attempted: number
  streak: number
  bestStreak: number
  onSelectCategory: (cat: string) => void
  onRevealHint: () => void
  onNextQuestion: () => void
  onRestartQuiz: () => void
  onSwitchToRecommendedLayer: (layerId: MapLayerId) => void
  onExitQuiz: () => void
}

function toBnDigits(input: number | string): string {
  const digits = '০১২৩৪৫৬৭৮৯'
  return String(input).replace(/\d/g, (d) => digits[Number(d)] ?? d)
}

export function MapQuizPanel({
  quizBank,
  districts,
  selectedCategory,
  currentQuestion,
  questionIndex,
  totalInPool,
  status,
  guessedDistrictId,
  hintVisible,
  score,
  attempted,
  streak,
  bestStreak,
  onSelectCategory,
  onRevealHint,
  onNextQuestion,
  onRestartQuiz,
  onSwitchToRecommendedLayer,
  onExitQuiz,
}: MapQuizPanelProps) {
  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const q of quizBank) {
      if (q.categoryBn) set.add(q.categoryBn)
    }
    return ['সব বিষয়', ...Array.from(set)]
  }, [quizBank])

  const districtNameMap = useMemo(
    () => new Map(districts.map((d) => [d.id, d.nameBn])),
    [districts]
  )

  const accuracyPct = attempted > 0 ? Math.round((score / attempted) * 100) : 0
  const guessedNameBn = guessedDistrictId
    ? districtNameMap.get(guessedDistrictId) ?? guessedDistrictId
    : null
  const targetNamesBn = currentQuestion
    ? currentQuestion.targetDistrictIds.map((id) => districtNameMap.get(id) ?? id)
    : []

  return (
    <aside className="editorial-card rounded-2xl overflow-hidden flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[var(--paper-border)] bg-gradient-to-r from-amber-500/12 via-orange-500/8 to-transparent dark:from-amber-500/18 dark:via-orange-500/10">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500 text-white shadow-xs shrink-0">
            <Gamepad2 className="h-4 w-4" />
          </div>
          <div className="min-w-0 leading-tight">
            <h2 className="text-sm font-bold text-[var(--ink-primary)] truncate">
              ম্যাপ কুইজ (Tap-to-Find)
            </h2>
            <p className="text-[11px] text-[var(--ink-muted)] truncate">
              প্রশ্ন {toBnDigits(Math.min(questionIndex + 1, Math.max(totalInPool, 1)))} /{' '}
              {toBnDigits(totalInPool)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRestartQuiz}
            title="কুইজ রিসেট ও শাফল"
            aria-label="কুইজ রিসেট"
            className="rounded-lg p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onExitQuiz}
            title="কুইজ বন্ধ করুন"
            aria-label="কুইজ বন্ধ করুন"
            className="rounded-lg p-1.5 text-[var(--ink-secondary)] hover:bg-rose-500/12 hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Score & Streak Ribbon */}
      <div className="grid grid-cols-3 gap-1.5 px-3.5 py-2 border-b border-[var(--paper-border)]/70 bg-[var(--paper-recessed)]/45 text-center">
        <div className="rounded-lg bg-[var(--paper-card)] border border-[var(--paper-border)]/70 px-2 py-1">
          <div className="text-[10px] text-[var(--ink-muted)]">স্কোর</div>
          <div className="text-xs sm:text-[13px] font-bold text-teal-800 dark:text-teal-300">
            {toBnDigits(score)}/{toBnDigits(attempted)}
          </div>
        </div>
        <div className="rounded-lg bg-[var(--paper-card)] border border-[var(--paper-border)]/70 px-2 py-1">
          <div className="text-[10px] text-[var(--ink-muted)]">স্ট্রিক</div>
          <div className="text-xs sm:text-[13px] font-bold text-amber-700 dark:text-amber-300 inline-flex items-center justify-center gap-0.5">
            <Flame className="h-3 w-3 text-orange-500" />
            {toBnDigits(streak)}
            {bestStreak > 1 && (
              <span className="text-[10px] font-normal text-[var(--ink-muted)]">
                (সেরা {toBnDigits(bestStreak)})
              </span>
            )}
          </div>
        </div>
        <div className="rounded-lg bg-[var(--paper-card)] border border-[var(--paper-border)]/70 px-2 py-1">
          <div className="text-[10px] text-[var(--ink-muted)]">নির্ভুলতা</div>
          <div className="text-xs sm:text-[13px] font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center gap-0.5">
            <Trophy className="h-3 w-3" />
            {toBnDigits(accuracyPct)}%
          </div>
        </div>
      </div>

      {/* Category Filter Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto px-3.5 py-2 border-b border-[var(--paper-border)]/60">
        {categories.map((cat) => {
          const active = cat === selectedCategory
          return (
            <button
              key={cat}
              type="button"
              onClick={() => onSelectCategory(cat)}
              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-all cursor-pointer ${
                active
                  ? 'border-amber-600 bg-amber-600 text-white dark:border-amber-500 dark:bg-amber-500'
                  : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)]'
              }`}
            >
              {cat}
            </button>
          )
        })}
      </div>

      {/* Active Question Prompt */}
      <div className="p-3.5 space-y-3">
        {!currentQuestion ? (
          <div className="text-center py-6 text-xs text-[var(--ink-muted)]">
            এই বিভাগে কোনো কুইজ প্রশ্ন নেই।
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-teal-700/12 px-2 py-0.5 text-[10.5px] font-semibold text-teal-800 dark:bg-teal-400/15 dark:text-teal-300">
                  {currentQuestion.categoryBn}
                </span>
                {currentQuestion.bcsRef && (
                  <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-900 dark:text-amber-200">
                    {currentQuestion.bcsRef}
                  </span>
                )}
              </div>

              <p className="text-[14.5px] sm:text-[15px] font-bold leading-relaxed text-[var(--ink-primary)]">
                {currentQuestion.promptBn}
              </p>

              {status === 'answering' && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-300">
                    <Target className="h-3.5 w-3.5 animate-pulse" />
                    মানচিত্রে সঠিক জেলায় ট্যাপ করুন
                  </span>

                  {!hintVisible && currentQuestion.hintBn && (
                    <button
                      type="button"
                      onClick={onRevealHint}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11.5px] font-semibold text-amber-900 hover:bg-amber-500/20 dark:text-amber-200 cursor-pointer"
                    >
                      <Lightbulb className="h-3.5 w-3.5" />
                      ইঙ্গিত দেখুন
                    </button>
                  )}
                </div>
              )}

              {hintVisible && currentQuestion.hintBn && (
                <div className="shortcut-box rounded-xl px-3 py-2 text-xs leading-relaxed text-[var(--ink-primary)]">
                  <span className="font-bold text-amber-800 dark:text-amber-300">ইঙ্গিত: </span>
                  {currentQuestion.hintBn}
                </div>
              )}
            </div>

            {/* Instant Feedback after District Tap */}
            {status !== 'answering' && (
              <div
                className={`rounded-xl border p-3 space-y-2 ${
                  status === 'correct'
                    ? 'border-emerald-500/45 bg-emerald-500/10 dark:bg-emerald-500/15'
                    : 'border-rose-500/45 bg-rose-500/10 dark:bg-rose-500/15'
                }`}
              >
                <div className="flex items-start gap-2">
                  {status === 'correct' ? (
                    <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <XCircle className="h-4 w-4 mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
                  )}
                  <div className="min-w-0 space-y-0.5">
                    <div
                      className={`text-xs sm:text-[13px] font-bold ${
                        status === 'correct'
                          ? 'text-emerald-800 dark:text-emerald-200'
                          : 'text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      {status === 'correct'
                        ? `সঠিক উত্তর! (${targetNamesBn.join(', ')})`
                        : `আপনি বেছে নিয়েছেন: ${guessedNameBn} · সঠিক উত্তর: ${targetNamesBn.join(', ')}`}
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--ink-primary)]">
                      {currentQuestion.explanationBn}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onSwitchToRecommendedLayer(currentQuestion.recommendedLayerId)
                    }
                    className="text-[11.5px] font-semibold text-teal-800 hover:underline dark:text-teal-300 cursor-pointer"
                  >
                    সংশ্লিষ্ট লেয়ার দেখুন
                  </button>

                  <button
                    type="button"
                    onClick={onNextQuestion}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 cursor-pointer"
                  >
                    <span>পরবর্তী প্রশ্ন</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  )
}
