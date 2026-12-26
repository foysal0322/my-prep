import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  HelpCircle,
  Layers,
  RotateCcw,
  RotateCw,
  Shuffle,
  Sparkles,
  Trophy,
} from 'lucide-react'
import type {
  FlashcardRating,
  FlashcardSrsState,
  PrepFlashcard,
} from '../../types/prep'
import { toBnNum, type SubjectTheme } from '../../lib/prepThemes'
import { MathText } from '../MathText'

export interface FlashcardDeckProps {
  flashcards: PrepFlashcard[]
  flashcardSrs: Record<string, FlashcardSrsState>
  theme: SubjectTheme
  onRateFlashcard: (cardId: string, rating: FlashcardRating) => void
  onGoToPractice?: () => void
}

type DeckFilter = 'all' | 'due'

interface SessionStats {
  hard: number
  good: number
  easy: number
}

function isCardDue(cardId: string, srsMap: Record<string, FlashcardSrsState>, nowMs: number): boolean {
  const srs = srsMap[cardId]
  if (!srs) return true
  return srs.nextReviewAt <= nowMs
}

function getSrsBadge(srs: FlashcardSrsState | undefined, nowMs: number): {
  label: string
  className: string
} {
  if (!srs) {
    return {
      label: 'নতুন কার্ড',
      className:
        'bg-stone-100 text-stone-700 dark:bg-slate-800 dark:text-slate-300',
    }
  }
  if (srs.nextReviewAt <= nowMs) {
    return {
      label: 'রিভিউ বাকি',
      className:
        'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200',
    }
  }
  if (srs.rating === 'easy') {
    return {
      label: 'পারা গেছে',
      className:
        'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200',
    }
  }
  if (srs.rating === 'good') {
    return {
      label: 'মোটামুটি',
      className:
        'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200',
    }
  }
  return {
    label: 'আবার দেখুন',
    className:
      'bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-200',
  }
}

export function FlashcardDeck({
  flashcards,
  flashcardSrs,
  theme,
  onRateFlashcard,
  onGoToPractice,
}: FlashcardDeckProps) {
  const [filterMode, setFilterMode] = useState<DeckFilter>('all')
  const [sessionQueue, setSessionQueue] = useState<string[]>(() =>
    flashcards.map((c) => c.id)
  )
  const [currentIndex, setCurrentIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [showHint, setShowHint] = useState(false)
  const [sessionComplete, setSessionComplete] = useState(false)
  const [stats, setStats] = useState<SessionStats>({ hard: 0, good: 0, easy: 0 })

  const cardById = useMemo(() => {
    const map = new Map<string, PrepFlashcard>()
    for (const c of flashcards) map.set(c.id, c)
    return map
  }, [flashcards])

  const nowMs = Date.now()
  const dueCardIds = useMemo(
    () => flashcards.filter((c) => isCardDue(c.id, flashcardSrs, nowMs)).map((c) => c.id),
    [flashcards, flashcardSrs, nowMs]
  )

  // Reset queue whenever topic's flashcards array identity changes
  useEffect(() => {
    setFilterMode('all')
    setSessionQueue(flashcards.map((c) => c.id))
    setCurrentIndex(0)
    setFlipped(false)
    setShowHint(false)
    setSessionComplete(false)
    setStats({ hard: 0, good: 0, easy: 0 })
  }, [flashcards])

  const startSession = useCallback(
    (mode: DeckFilter, shuffle = false) => {
      const now = Date.now()
      const base =
        mode === 'due'
          ? flashcards.filter((c) => isCardDue(c.id, flashcardSrs, now)).map((c) => c.id)
          : flashcards.map((c) => c.id)

      const nextQueue = [...base]
      if (shuffle && nextQueue.length > 1) {
        for (let i = nextQueue.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1))
          const tmp = nextQueue[i]
          nextQueue[i] = nextQueue[j]
          nextQueue[j] = tmp
        }
      }

      setFilterMode(mode)
      setSessionQueue(nextQueue)
      setCurrentIndex(0)
      setFlipped(false)
      setShowHint(false)
      setSessionComplete(false)
      setStats({ hard: 0, good: 0, easy: 0 })
    },
    [flashcards, flashcardSrs]
  )

  const currentCardId = sessionQueue[currentIndex]
  const currentCard = currentCardId ? cardById.get(currentCardId) ?? null : null

  const handleRate = useCallback(
    (rating: FlashcardRating) => {
      if (!currentCard) return
      onRateFlashcard(currentCard.id, rating)
      setStats((prev) => ({ ...prev, [rating]: prev[rating] + 1 }))
      setFlipped(false)
      setShowHint(false)

      if (currentIndex + 1 >= sessionQueue.length) {
        setSessionComplete(true)
      } else {
        setCurrentIndex((prev) => prev + 1)
      }
    },
    [currentCard, currentIndex, onRateFlashcard, sessionQueue.length]
  )

  const goPrev = useCallback(() => {
    if (currentIndex <= 0) return
    setFlipped(false)
    setShowHint(false)
    setCurrentIndex((prev) => Math.max(0, prev - 1))
  }, [currentIndex])

  const goNext = useCallback(() => {
    if (currentIndex + 1 >= sessionQueue.length) return
    setFlipped(false)
    setShowHint(false)
    setCurrentIndex((prev) => Math.min(sessionQueue.length - 1, prev + 1))
  }, [currentIndex, sessionQueue.length])

  // Keyboard shortcuts: Space to flip, 1/2/3 to rate when flipped, ArrowLeft/Right to browse
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      if (sessionComplete || !currentCard) return

      if (e.code === 'Space') {
        e.preventDefault()
        setFlipped((v) => !v)
      } else if (flipped && e.key === '1') {
        e.preventDefault()
        handleRate('hard')
      } else if (flipped && e.key === '2') {
        e.preventDefault()
        handleRate('good')
      } else if (flipped && e.key === '3') {
        e.preventDefault()
        handleRate('easy')
      } else if (e.key === 'ArrowLeft') {
        goPrev()
      } else if (e.key === 'ArrowRight') {
        goNext()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [sessionComplete, currentCard, flipped, handleRate, goPrev, goNext])

  if (flashcards.length === 0) {
    return (
      <div className="editorial-card rounded-2xl p-6 text-center">
        <Layers className="mx-auto h-8 w-8 text-[var(--ink-muted)]" />
        <p className="mt-2 text-sm font-semibold text-[var(--ink-primary)]">
          এই টপিকে এখনও কোনো ফ্ল্যাশকার্ড যোগ করা হয়নি।
        </p>
        {onGoToPractice && (
          <button
            type="button"
            onClick={onGoToPractice}
            className={`mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-sm font-bold ${theme.buttonSolid}`}
          >
            <span>প্র্যাকটিস গ্রাউন্ডে যান</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>
    )
  }

  const totalReviewedThisSession = stats.hard + stats.good + stats.easy
  const progressPct =
    sessionQueue.length > 0
      ? Math.round(
          ((sessionComplete ? sessionQueue.length : currentIndex + 1) /
            sessionQueue.length) *
            100
        )
      : 100

  return (
    <div className="space-y-4">
      {/* Top Filter + Controls Bar */}
      <div className="editorial-card flex flex-wrap items-center justify-between gap-2.5 rounded-2xl p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => startSession('all')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs sm:text-sm font-semibold transition-colors ${
              filterMode === 'all'
                ? theme.activeTab + ' border-transparent'
                : 'border-[var(--paper-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <span>সব কার্ড ({toBnNum(flashcards.length)})</span>
          </button>

          <button
            type="button"
            onClick={() => startSession('due')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs sm:text-sm font-semibold transition-colors ${
              filterMode === 'due'
                ? theme.activeTab + ' border-transparent'
                : 'border-[var(--paper-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>রিভিউ বাকি (Due: {toBnNum(dueCardIds.length)})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => startSession(filterMode, true)}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]"
          title="কার্ড এলোমেলো করুন"
        >
          <Shuffle className="h-3.5 w-3.5" />
          <span>শাফল</span>
        </button>
      </div>

      {/* Empty Due Queue Celebration */}
      {!sessionComplete && sessionQueue.length === 0 ? (
        <div className="editorial-card rounded-2xl p-6 sm:p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h3 className="mt-3 text-lg font-extrabold text-[var(--ink-primary)]">
            সব কার্ডের রিভিউ শেষ!
          </h3>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            এই টপিকে বর্তমানে কোনো বকেয়া রিভিউ কার্ড নেই। চাইলে সব কার্ড আবার রিভিশন দিতে পারেন।
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => startSession('all')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)] px-4 text-sm font-bold text-[var(--ink-primary)] hover:opacity-90"
            >
              <RotateCcw className="h-4 w-4" />
              <span>সব কার্ড আবার রিভিশন</span>
            </button>
            {onGoToPractice && (
              <button
                type="button"
                onClick={onGoToPractice}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-sm font-bold ${theme.buttonSolid}`}
              >
                <span>প্র্যাকটিস গ্রাউন্ডে যান</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      ) : sessionComplete ? (
        /* Session Completion Celebration Card */
        <div className="editorial-card rounded-2xl overflow-hidden">
          <div className={`h-1.5 w-full ${theme.accentBar}`} />
          <div className="p-6 sm:p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
              <Trophy className="h-7 w-7" />
            </div>
            <h3 className="mt-3 text-xl font-extrabold text-[var(--ink-primary)]">
              দারুণ! ফ্ল্যাশকার্ড সেশন সম্পন্ন হয়েছে
            </h3>
            <p className="mt-1 text-sm text-[var(--ink-secondary)]">
              মোট {toBnNum(totalReviewedThisSession)}টি কার্ড অ্যাক্টিভ রিকলের মাধ্যমে রিভিশন দিয়েছেন।
            </p>

            {/* Session Stats Breakdown */}
            <div className="mx-auto mt-5 grid max-w-md grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-rose-200/80 bg-rose-50/80 p-3 dark:border-rose-500/30 dark:bg-rose-950/25">
                <div className="font-mono text-xl font-extrabold text-rose-700 dark:text-rose-300">
                  {toBnNum(stats.hard)}
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-rose-900 dark:text-rose-200">
                  আবার দেখুন
                </div>
              </div>
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/80 p-3 dark:border-amber-500/30 dark:bg-amber-950/25">
                <div className="font-mono text-xl font-extrabold text-amber-700 dark:text-amber-300">
                  {toBnNum(stats.good)}
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                  মোটামুটি
                </div>
              </div>
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/80 p-3 dark:border-emerald-500/30 dark:bg-emerald-950/25">
                <div className="font-mono text-xl font-extrabold text-emerald-700 dark:text-emerald-300">
                  {toBnNum(stats.easy)}
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
                  পারা গেছে
                </div>
              </div>
            </div>

            {/* CTAs */}
            <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => startSession('all')}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)] px-5 text-sm font-bold text-[var(--ink-primary)] hover:opacity-90"
              >
                <RotateCcw className="h-4 w-4" />
                <span>সব কার্ড আবার রিভিশন</span>
              </button>
              {onGoToPractice && (
                <button
                  type="button"
                  onClick={onGoToPractice}
                  className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold shadow-sm ${theme.buttonSolid}`}
                >
                  <span>প্র্যাকটিস গ্রাউন্ডে যান</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      ) : currentCard ? (
        /* Active Interactive 3D Flashcard */
        <div className="space-y-4">
          {/* Progress Rail */}
          <div className="flex items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-secondary)]">
              <span className="font-mono font-bold text-[var(--ink-primary)]">
                কার্ড {toBnNum(currentIndex + 1)} / {toBnNum(sessionQueue.length)}
              </span>
              {currentCard.tag && (
                <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${theme.badge}`}>
                  {currentCard.tag}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentIndex <= 0}
                onClick={goPrev}
                aria-label="আগের কার্ড"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] disabled:opacity-40 hover:bg-[var(--paper-recessed)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={currentIndex + 1 >= sessionQueue.length}
                onClick={goNext}
                aria-label="পরের কার্ড"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] disabled:opacity-40 hover:bg-[var(--paper-recessed)]"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--paper-recessed)]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${theme.progressBg}`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* 3D Flip Scene */}
          <div className="flashcard-scene">
            <div
              role="button"
              tabIndex={0}
              aria-label={
                flipped
                  ? 'ফ্ল্যাশকার্ডের উত্তর দেখানো হচ্ছে। প্রশ্ন দেখতে ট্যাপ করুন।'
                  : 'ফ্ল্যাশকার্ডের প্রশ্ন। উত্তর দেখতে ট্যাপ করুন বা Space চাপুন।'
              }
              onClick={() => setFlipped((v) => !v)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  setFlipped((v) => !v)
                }
              }}
              data-flipped={flipped ? 'true' : 'false'}
              className={`flashcard-inner grid cursor-pointer select-none focus:outline-none ${
                flipped ? 'is-flipped' : ''
              }`}
            >
              {/* FRONT FACE */}
              <div className="flashcard-face col-start-1 row-start-1 editorial-card flex min-h-[260px] sm:min-h-[300px] flex-col justify-between rounded-2xl overflow-hidden">
                <div className={`h-1.5 w-full ${theme.accentBar}`} />

                <div className="flex flex-1 flex-col justify-between p-5 sm:p-7">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--paper-recessed)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink-secondary)]">
                      <Sparkles className="h-3 w-3" />
                      প্রশ্ন / রিকল প্রম্পট
                    </span>
                    {(() => {
                      const badge = getSrsBadge(flashcardSrs[currentCard.id], nowMs)
                      return (
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}>
                          {badge.label}
                        </span>
                      )
                    })()}
                  </div>

                  <div className="my-5 text-center">
                    <div className="text-base sm:text-xl font-bold leading-relaxed text-[var(--ink-primary)]">
                      <MathText text={currentCard.front} />
                    </div>

                    {currentCard.hint && (
                      <div className="mt-4 flex flex-col items-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setShowHint((v) => !v)
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-50/80 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-500/35 dark:bg-amber-950/30 dark:text-amber-200"
                        >
                          <HelpCircle className="h-3.5 w-3.5" />
                          <span>{showHint ? 'ইঙ্গিত লুকান' : 'ইঙ্গিত দেখুন'}</span>
                        </button>
                        {showHint && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="mt-2.5 max-w-lg rounded-xl border border-amber-200/80 bg-amber-50/90 px-3.5 py-2 text-xs sm:text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/35 dark:text-amber-100"
                          >
                            <MathText text={currentCard.hint} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-[var(--ink-muted)]">
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>উত্তর দেখতে কার্ডে ট্যাপ করুন (বা Space চাপুন)</span>
                  </div>
                </div>
              </div>

              {/* BACK FACE */}
              <div
                className={`flashcard-face flashcard-back col-start-1 row-start-1 editorial-card flex min-h-[260px] sm:min-h-[300px] flex-col justify-between rounded-2xl overflow-hidden ${theme.heroGradient}`}
              >
                <div className={`h-1.5 w-full ${theme.accentBar}`} />

                <div className="flex flex-1 flex-col justify-between p-5 sm:p-7">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold ${theme.badge}`}>
                      <CheckCircle2 className="h-3 w-3" />
                      সঠিক উত্তর ও ব্যাখ্যা
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ink-muted)]">
                      <RotateCw className="h-3 w-3" />
                      প্রশ্নে ফিরুন
                    </span>
                  </div>

                  <div className="my-5 space-y-3 text-center">
                    <div className="text-base sm:text-lg font-bold leading-relaxed text-[var(--ink-primary)]">
                      <MathText text={currentCard.back} />
                    </div>
                    <div className="mx-auto max-w-lg rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)]/75 px-3 py-2 text-xs text-[var(--ink-secondary)]">
                      <span className="font-semibold text-[var(--ink-muted)]">প্রশ্ন: </span>
                      <MathText text={currentCard.front} />
                    </div>
                  </div>

                  <div className="text-center text-xs font-medium text-[var(--ink-secondary)]">
                    নিচে আপনার মনে থাকার মান নির্বাচন করুন
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Action Area: Flip Button OR 3-Button SRS Rating Bar */}
          {!flipped ? (
            <button
              type="button"
              onClick={() => setFlipped(true)}
              className={`flex w-full min-h-[52px] items-center justify-center gap-2 rounded-2xl px-4 text-sm sm:text-base font-bold shadow-sm transition-transform active:scale-[0.99] ${theme.buttonSolid}`}
            >
              <RotateCw className="h-4 w-4" />
              <span>উত্তর দেখুন</span>
              <span className="hidden sm:inline-block rounded bg-white/20 px-1.5 py-0.5 font-mono text-[11px] dark:bg-slate-950/20">
                Space
              </span>
            </button>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => handleRate('hard')}
                  className="flex min-h-[60px] flex-col items-center justify-center rounded-2xl border border-rose-300 bg-rose-50 px-2 py-2.5 text-center transition-all hover:bg-rose-100 active:scale-[0.98] dark:border-rose-500/40 dark:bg-rose-950/40 dark:hover:bg-rose-950/65"
                >
                  <span className="flex items-center gap-1 text-xs sm:text-sm font-extrabold text-rose-800 dark:text-rose-200">
                    <span>আবার দেখুন</span>
                    <kbd className="hidden sm:inline-block rounded bg-rose-200/80 px-1 font-mono text-[10px] dark:bg-rose-500/30">
                      1
                    </kbd>
                  </span>
                  <span className="mt-0.5 text-[11px] font-medium text-rose-700/90 dark:text-rose-300/90">
                    ১০ মিনিট পর
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRate('good')}
                  className="flex min-h-[60px] flex-col items-center justify-center rounded-2xl border border-amber-300 bg-amber-50 px-2 py-2.5 text-center transition-all hover:bg-amber-100 active:scale-[0.98] dark:border-amber-500/40 dark:bg-amber-950/40 dark:hover:bg-amber-950/65"
                >
                  <span className="flex items-center gap-1 text-xs sm:text-sm font-extrabold text-amber-900 dark:text-amber-200">
                    <span>মোটামুটি</span>
                    <kbd className="hidden sm:inline-block rounded bg-amber-200/80 px-1 font-mono text-[10px] dark:bg-amber-500/30">
                      2
                    </kbd>
                  </span>
                  <span className="mt-0.5 text-[11px] font-medium text-amber-800/90 dark:text-amber-300/90">
                    ২ দিন পর
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRate('easy')}
                  className="flex min-h-[60px] flex-col items-center justify-center rounded-2xl border border-emerald-300 bg-emerald-50 px-2 py-2.5 text-center transition-all hover:bg-emerald-100 active:scale-[0.98] dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/65"
                >
                  <span className="flex items-center gap-1 text-xs sm:text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
                    <span>পারা গেছে</span>
                    <kbd className="hidden sm:inline-block rounded bg-emerald-200/80 px-1 font-mono text-[10px] dark:bg-emerald-500/30">
                      3
                    </kbd>
                  </span>
                  <span className="mt-0.5 text-[11px] font-medium text-emerald-800/90 dark:text-emerald-300/90">
                    ৬ দিন পর
                  </span>
                </button>
              </div>
              <p className="hidden sm:block text-center text-[11px] text-[var(--ink-muted)]">
                কীবোর্ড শর্টকাট: Space = উল্টান · 1 = আবার দেখুন · 2 = মোটামুটি · 3 = পারা গেছে
              </p>
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}
