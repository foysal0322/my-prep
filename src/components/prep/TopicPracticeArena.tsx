import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  ExternalLink,
  Filter,
  Flag,
  ImageOff,
  Layers,
  LayoutList,
  Lightbulb,
  Play,
  Repeat,
  RotateCcw,
  Shuffle,
  Sparkles,
  SquareStack,
  Target,
  Timer,
  Trophy,
  X,
  XCircle,
  Zap,
  ZoomIn,
} from 'lucide-react'
import type {
  ConceptPracticeRecord,
  PrepConceptMCQ,
  PrepTopicIndexItem,
  PrepTopicLesson,
  TopicMiniTestBest,
} from '../../types/prep'
import type { BCSQuestion, PracticeRecord } from '../../types/question'
import { getSubjectTheme, toBnNum } from '../../lib/prepThemes'
import {
  getFallbackBundledAssetUrl,
  resolveAssetUrl,
} from '../../lib/offlineContentStore'
import { MathText } from '../MathText'

export interface TopicPracticeArenaProps {
  topicLesson: PrepTopicLesson
  topicIndex: PrepTopicIndexItem
  subjectNameBn: string
  pastQuestions: BCSQuestion[]
  predictedQuestions: PrepConceptMCQ[]
  bookmarks: Set<string>
  mistakes: Set<string>
  practiceMap: Record<string, PracticeRecord>
  conceptPracticeMap: Record<string, ConceptPracticeRecord>
  miniTestBest?: TopicMiniTestBest
  onToggleBookmark: (uid: string) => void
  onAnswerPast: (uid: string, selected: string, isCorrect: boolean) => void
  onAnswerConcept: (uid: string, selected: string, isCorrect: boolean, topicId?: string) => void
  onAddMistakes: (uids: string[]) => void
  onRecordMiniTest: (topicId: string, scorePct: number, netScore: number, total: number) => void
  onOpenInArchive: (subjectSlug: string, topicId: string) => void
  onLaunchFullExam: (subjectSlug: string, topicId: string) => void
}

type ArenaMode = 'drill' | 'minitest'
type PracticeItemKind = 'past' | 'concept' | 'predicted'
type DrillSourceFilter = 'all' | 'past' | 'concept_predicted' | 'unattempted' | 'mistakes'
type DrillSortMode = 'most_repeated' | 'newest' | 'shuffle'
type DrillViewMode = 'list' | 'focus'
type MiniTestPhase = 'setup' | 'running' | 'result'
type MiniTestSource = 'all' | 'past' | 'concept_predicted'
type MiniReviewFilter = 'all' | 'wrong' | 'unanswered'

interface NormalizedPracticeItem {
  uid: string
  kind: PracticeItemKind
  question: string
  options: { label: string; text: string }[]
  correctOption: string
  correctOptions: string[]
  explanation: string
  originalExplanation?: string
  shortcutTechnique?: string
  shortcutFormula?: string
  timeSaveTip?: string
  hasMath?: boolean
  examName?: string
  examYear?: number | null
  bcsNumber: number
  qNum?: number
  isSpecial?: boolean
  clusterSize: number
  repeatEditions: number[]
  tier52: number
  qImages: string[]
  eImages: string[]
  sourceLabel?: string
}

type LocalRetryEntry =
  | { state: 'retrying' }
  | { state: 'answered'; selected: string; isCorrect: boolean }

const DRILL_PAGE_SIZE = 10
const MINI_COUNT_PRESETS = [5, 10, 15, 20] as const

function normalizeImgSrc(src: string): string {
  if (!src) return ''
  if (
    src.startsWith('http://') ||
    src.startsWith('https://') ||
    src.startsWith('data:')
  ) {
    return src
  }
  return resolveAssetUrl(src)
}

function ArenaDiagramImage({
  rawSrc,
  alt,
  className,
  loading,
}: {
  rawSrc: string
  alt: string
  className: string
  loading?: 'lazy' | 'eager'
}) {
  const [currentSrc, setCurrentSrc] = useState(() => normalizeImgSrc(rawSrc))
  const [triedFallback, setTriedFallback] = useState(false)
  const [failed, setFailed] = useState(false)

  if (failed) {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[var(--paper-border)] bg-[var(--paper-recessed)]/80 px-3 py-2 text-xs font-medium text-[var(--ink-muted)]">
        <ImageOff className="h-3.5 w-3.5 shrink-0" />
        <span>ছবিটি লোড করা যায়নি</span>
      </div>
    )
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      loading={loading}
      className={className}
      onError={() => {
        const fallback = getFallbackBundledAssetUrl(rawSrc)
        if (!triedFallback && fallback && fallback !== currentSrc) {
          setTriedFallback(true)
          setCurrentSrc(fallback)
          return
        }
        setFailed(true)
      }}
    />
  )
}

function isOptionCorrect(item: NormalizedPracticeItem, label: string): boolean {
  if (item.correctOptions.length > 0) {
    return item.correctOptions.includes(label)
  }
  return label === item.correctOption
}

function formatCorrectLabel(item: NormalizedPracticeItem): string {
  if (item.correctOptions.length > 1) {
    return item.correctOptions.join(', ')
  }
  return item.correctOption || item.correctOptions[0] || '—'
}

function formatMMSS(sec: number): string {
  const safe = Math.max(0, Math.floor(sec))
  const m = Math.floor(safe / 60)
  const r = safe % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}

function formatScoreBn(val: number): string {
  const isNeg = val < 0
  const abs = Math.abs(val)
  const fixed = Number.isInteger(abs) ? String(abs) : abs.toFixed(2)
  return `${isNeg ? '−' : ''}${toBnNum(fixed)}`
}

function seededShuffle<T>(items: T[], seed: number): T[] {
  const copy = [...items]
  let s = (seed || 1) >>> 0
  const nextRand = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function randomShuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function getDefaultMiniCount(poolSize: number): number {
  if (poolSize >= 10) return 10
  if (poolSize >= 5) return 5
  return Math.max(1, poolSize)
}

interface ExplanationPanelProps {
  item: NormalizedPracticeItem
  onOpenLightbox: (src: string) => void
}

const ExplanationPanel = memo(function ExplanationPanel({
  item,
  onOpenLightbox,
}: ExplanationPanelProps) {
  const hasShortcut = Boolean(item.shortcutFormula || item.shortcutTechnique)

  return (
    <div className="mt-3.5 space-y-3 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)]/60 p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--paper-border)] pb-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
          <BookOpen className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
          {hasShortcut ? 'ব্যাখ্যা ও শর্টকাট সমাধান' : 'বিস্তারিত ব্যাখ্যা'}
        </span>
        <span className="text-xs font-semibold text-[var(--ink-secondary)]">
          সঠিক উত্তর:{' '}
          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
            {formatCorrectLabel(item)}
          </span>
        </span>
      </div>

      {hasShortcut && (
        <div className="shortcut-box space-y-2.5 rounded-xl p-3 sm:p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-300">
            <Zap className="h-3.5 w-3.5 shrink-0" />
            <span>শর্টকাট টেকনিক ও সূত্র</span>
          </div>

          {item.shortcutFormula && (
            <div className="rounded-lg border border-amber-400/35 bg-[var(--paper-card)]/85 px-3 py-2 text-[14px] sm:text-[15px] font-semibold text-[var(--ink-primary)] overflow-x-auto">
              <MathText text={item.shortcutFormula} />
            </div>
          )}

          {item.shortcutTechnique && (
            <div className="text-[14px] sm:text-[14.5px] leading-relaxed text-[var(--ink-primary)] break-words">
              <MathText text={item.shortcutTechnique} />
            </div>
          )}

          {item.timeSaveTip && (
            <div className="flex items-start gap-2 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-card)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span className="min-w-0 break-words">
                <strong className="text-[var(--ink-primary)]">সময় বাঁচানোর টিপস: </strong>
                <MathText text={item.timeSaveTip} />
              </span>
            </div>
          )}
        </div>
      )}

      <div className="space-y-2.5">
        {hasShortcut && (
          <div className="text-xs font-bold text-[var(--ink-secondary)]">বিস্তারিত ব্যাখ্যা:</div>
        )}
        <div className="text-[14px] sm:text-[14.5px] leading-relaxed text-[var(--ink-primary)] break-words">
          {item.explanation ? (
            <MathText text={item.explanation} />
          ) : (
            <span className="italic text-[var(--ink-muted)]">
              এই প্রশ্নের বিস্তারিত ব্যাখ্যা যুক্ত করা হচ্ছে।
            </span>
          )}
        </div>

        {item.eImages.length > 0 && (
          <div className="flex flex-wrap gap-2.5 pt-1">
            {item.eImages.map((src, idx) => (
              <button
                key={`${item.uid}-eimg-${idx}-${src}`}
                type="button"
                onClick={() => onOpenLightbox(src)}
                className="group relative overflow-hidden rounded-xl border border-[var(--paper-border)] bg-white p-1.5 transition-shadow hover:shadow-md"
                aria-label={`ব্যাখ্যার চিত্র ${toBnNum(idx + 1)} বড় করে দেখুন`}
              >
                <ArenaDiagramImage
                  rawSrc={src}
                  alt={`ব্যাখ্যার চিত্র ${idx + 1}`}
                  loading="lazy"
                  className="max-h-52 w-auto max-w-full rounded-lg object-contain"
                />
                <span className="absolute bottom-2 right-2 rounded-md bg-black/70 p-1.5 text-white transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                  <ZoomIn className="h-3.5 w-3.5" />
                </span>
              </button>
            ))}
          </div>
        )}

        {item.originalExplanation && item.originalExplanation !== item.explanation && (
          <details className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-card)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
            <summary className="cursor-pointer font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)]">
              মূল প্রশ্নব্যাংকের নোট দেখুন
            </summary>
            <div className="mt-2 leading-relaxed break-words">
              <MathText text={item.originalExplanation} />
            </div>
          </details>
        )}
      </div>
    </div>
  )
})

interface SourceBadgesProps {
  item: NormalizedPracticeItem
  displayNumber: number
  themeBadge: string
}

const SourceBadges = memo(function SourceBadges({
  item,
  displayNumber,
  themeBadge,
}: SourceBadgesProps) {
  const hasShortcut = Boolean(item.shortcutFormula || item.shortcutTechnique)

  return (
    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
      <span className="font-mono text-xs font-bold text-[var(--ink-muted)]">
        #{toBnNum(displayNumber)}
      </span>

      {item.kind === 'past' && (
        <span
          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
            item.isSpecial
              ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
              : 'bg-teal-900/10 text-teal-900 dark:bg-teal-400/15 dark:text-teal-200'
          }`}
        >
          {item.examName}
          {item.examYear ? ` · ${toBnNum(item.examYear)}` : ''}
          {item.qNum ? ` · প্রশ্ন ${toBnNum(item.qNum)}` : ''}
        </span>
      )}

      {item.kind === 'concept' && (
        <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${themeBadge}`}>
          {item.sourceLabel || 'কনসেপ্ট চেক'}
        </span>
      )}

      {item.kind === 'predicted' && (
        <span className="inline-flex items-center gap-1 rounded-md border border-orange-300/80 bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-900 dark:border-orange-500/35 dark:bg-orange-500/15 dark:text-orange-200">
          <Sparkles className="h-3 w-3 shrink-0" />
          <span>{item.sourceLabel || '৫২তম প্রেডিক্টেড'}</span>
        </span>
      )}

      {item.kind === 'past' && item.clusterSize >= 2 && (
        <span
          className="inline-flex items-center gap-1 rounded-md bg-emerald-100/90 px-2 py-0.5 text-[11px] font-semibold text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200"
          title={
            item.repeatEditions.length > 0
              ? `রিপিট হয়েছে: ${item.repeatEditions.map((n) => `${toBnNum(n)}তম`).join(', ')}`
              : undefined
          }
        >
          <Repeat className="h-3 w-3 shrink-0" />
          <span>রিপিট {toBnNum(item.clusterSize)}×</span>
        </span>
      )}

      {item.kind === 'past' && item.tier52 === 1 && (
        <span className="inline-flex items-center gap-1 rounded-md bg-orange-100/90 px-2 py-0.5 text-[11px] font-semibold text-orange-900 dark:bg-orange-500/20 dark:text-orange-200">
          <Sparkles className="h-3 w-3 shrink-0" />
          <span>৫২তম Tier-1</span>
        </span>
      )}

      {hasShortcut && (
        <span className="inline-flex items-center gap-1 rounded-md bg-amber-100/90 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
          <Zap className="h-3 w-3 shrink-0" />
          <span>শর্টকাট</span>
        </span>
      )}
    </div>
  )
})

interface DrillCardProps {
  item: NormalizedPracticeItem
  displayNumber: number
  savedRecord?: PracticeRecord
  localRetry?: LocalRetryEntry
  isBookmarked: boolean
  isMistake: boolean
  themeBadge: string
  themeBorderHover: string
  onSelectOption: (item: NormalizedPracticeItem, label: string) => void
  onStartLocalRetry: (uid: string) => void
  onCancelLocalRetry: (uid: string) => void
  onToggleBookmark: (uid: string) => void
  onOpenLightbox: (src: string) => void
}

const DrillQuestionCard = memo(function DrillQuestionCard({
  item,
  displayNumber,
  savedRecord,
  localRetry,
  isBookmarked,
  isMistake,
  themeBadge,
  themeBorderHover,
  onSelectOption,
  onStartLocalRetry,
  onCancelLocalRetry,
  onToggleBookmark,
  onOpenLightbox,
}: DrillCardProps) {
  const [peekExplanation, setPeekExplanation] = useState(false)

  const isRetryingNow = localRetry?.state === 'retrying'
  const effectiveAnswer =
    localRetry?.state === 'answered'
      ? { selected: localRetry.selected, isCorrect: localRetry.isCorrect, isRetryResult: true }
      : isRetryingNow
        ? null
        : savedRecord
          ? { selected: savedRecord.selected, isCorrect: savedRecord.isCorrect, isRetryResult: false }
          : null

  const isGraded = Boolean(effectiveAnswer)
  const showExplanation = isGraded || peekExplanation

  return (
    <article
      className={`editorial-card min-w-0 rounded-2xl p-4 sm:p-5 transition-all ${themeBorderHover}`}
    >
      {/* Top Meta & Controls */}
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <SourceBadges item={item} displayNumber={displayNumber} themeBadge={themeBadge} />

        <div className="flex items-center gap-1.5 shrink-0">
          {isRetryingNow && savedRecord && (
            <button
              type="button"
              onClick={() => onCancelLocalRetry(item.uid)}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)]"
            >
              আগের উত্তর
            </button>
          )}

          {isGraded && (
            <button
              type="button"
              onClick={() => {
                setPeekExplanation(false)
                onStartLocalRetry(item.uid)
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-recessed)]"
              title="সামগ্রিক পরিসংখ্যান না হারিয়ে এই প্রশ্নটি আবার অনুশীলন করুন"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>আবার চেষ্টা করুন</span>
            </button>
          )}

          {item.kind === 'past' && (
            <button
              type="button"
              onClick={() => onToggleBookmark(item.uid)}
              className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border transition-colors ${
                isBookmarked
                  ? 'border-amber-400/70 bg-amber-100 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300'
                  : 'border-[var(--paper-border)] bg-[var(--paper-bg)] text-[var(--ink-muted)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]'
              }`}
              aria-label={isBookmarked ? 'বুকমার্ক সরান' : 'বুকমার্ক করুন'}
              title={isBookmarked ? 'বুকমার্ক সরান' : 'রিভিশনের জন্য বুকমার্ক করুন'}
            >
              <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* Retry mode subtle prompt */}
      {isRetryingNow && (
        <div className="mb-3 flex items-center gap-2 rounded-xl border border-amber-300/70 bg-amber-50/70 px-3 py-2 text-xs font-semibold text-amber-900 dark:border-amber-500/35 dark:bg-amber-950/30 dark:text-amber-200">
          <RotateCcw className="h-3.5 w-3.5 shrink-0" />
          <span>লোকাল রিট্রাই মোড: নতুন করে উত্তর বাছাই করুন (মোট স্কোর অপরিবর্তিত থাকবে)</span>
        </div>
      )}

      {/* Question Stem */}
      <div className="mb-3.5 text-[15.5px] sm:text-[17px] font-semibold leading-relaxed text-[var(--ink-primary)] break-words">
        <MathText text={item.question} />
      </div>

      {/* Question Diagrams */}
      {item.qImages.length > 0 && (
        <div className="mb-3.5 flex flex-wrap gap-2.5">
          {item.qImages.map((src, idx) => (
            <button
              key={`${item.uid}-qimg-${idx}-${src}`}
              type="button"
              onClick={() => onOpenLightbox(src)}
              className="group relative overflow-hidden rounded-xl border border-[var(--paper-border)] bg-white p-1.5 transition-shadow hover:shadow-md"
              aria-label={`প্রশ্নের চিত্র ${toBnNum(idx + 1)} বড় করে দেখুন`}
            >
              <ArenaDiagramImage
                rawSrc={src}
                alt={`প্রশ্নের চিত্র ${idx + 1}`}
                loading="lazy"
                className="max-h-52 w-auto max-w-full rounded-lg object-contain"
              />
              <span className="absolute bottom-2 right-2 rounded-md bg-black/70 p-1.5 text-white transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                <ZoomIn className="h-3.5 w-3.5" />
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Options Grid: stacked >=48px on mobile, 2-column on desktop */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {item.options.map((opt) => {
          const isCorrectOpt = isOptionCorrect(item, opt.label)
          const isPicked = effectiveAnswer?.selected === opt.label

          let optionClass =
            'border-[var(--paper-border)] bg-[var(--paper-bg)]/75 text-[var(--ink-primary)]'

          if (!isGraded) {
            optionClass +=
              ' cursor-pointer hover:border-teal-600/70 hover:bg-[var(--paper-recessed)]/75 active:scale-[0.99]'
          } else if (isCorrectOpt) {
            optionClass =
              'border-emerald-600 bg-emerald-50/90 text-emerald-950 font-semibold dark:border-emerald-500/80 dark:bg-emerald-950/40 dark:text-emerald-100'
          } else if (isPicked && !isCorrectOpt) {
            optionClass =
              'border-rose-500 bg-rose-50/90 text-rose-950 font-medium dark:border-rose-500/80 dark:bg-rose-950/40 dark:text-rose-100'
          } else {
            optionClass += ' opacity-75'
          }

          return (
            <button
              key={opt.label}
              type="button"
              disabled={isGraded}
              onClick={() => onSelectOption(item, opt.label)}
              className={`flex min-h-[48px] w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left text-[14.5px] leading-snug transition-all ${optionClass}`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold ${
                  isGraded && isCorrectOpt
                    ? 'bg-emerald-600 text-white'
                    : isGraded && isPicked && !isCorrectOpt
                      ? 'bg-rose-600 text-white'
                      : 'bg-[var(--paper-recessed)] text-[var(--ink-secondary)]'
                }`}
              >
                {opt.label}
              </span>
              <span className="min-w-0 flex-1 break-words">
                <MathText text={opt.text} />
              </span>
              {isGraded && isCorrectOpt && (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              )}
              {isGraded && isPicked && !isCorrectOpt && (
                <XCircle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
              )}
            </button>
          )
        })}
      </div>

      {/* Verdict Banner */}
      {effectiveAnswer && (
        <div
          className={`mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-semibold ${
            effectiveAnswer.isCorrect
              ? 'border-emerald-300/80 bg-emerald-50/90 text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/35 dark:text-emerald-200'
              : 'border-rose-300/80 bg-rose-50/90 text-rose-900 dark:border-rose-500/35 dark:bg-rose-950/35 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {effectiveAnswer.isCorrect ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <XCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            )}
            <span className="break-words">
              {effectiveAnswer.isCorrect
                ? effectiveAnswer.isRetryResult
                  ? 'পুনরায় চেষ্টায় সঠিক উত্তর হয়েছে!'
                  : 'সঠিক উত্তর! চমৎকার অনুশীলন।'
                : effectiveAnswer.isRetryResult
                  ? `পুনরায় চেষ্টায় ভুল হয়েছে — সঠিক উত্তর: (${formatCorrectLabel(item)})`
                  : `ভুল উত্তর — সঠিক উত্তর: (${formatCorrectLabel(item)})`}
            </span>
          </div>
          {!effectiveAnswer.isCorrect && item.kind === 'past' && isMistake && (
            <span className="rounded-md bg-rose-200/70 px-2 py-0.5 text-[11px] font-bold text-rose-900 dark:bg-rose-500/25 dark:text-rose-200">
              ভুলের তালিকায় যুক্ত
            </span>
          )}
        </div>
      )}

      {/* Optional Peek Explanation Toggle for Unanswered Cards */}
      {!isGraded && (
        <div className="mt-3 flex items-center justify-between border-t border-[var(--paper-border)] pt-2.5">
          <button
            type="button"
            onClick={() => setPeekExplanation((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--paper-recessed)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{peekExplanation ? 'ব্যাখ্যা লুকান' : 'উত্তর ও ব্যাখ্যা দেখুন'}</span>
            {peekExplanation ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
          <span className="text-[11px] text-[var(--ink-muted)]">অপশন ট্যাপ করে উত্তর দিন</span>
        </div>
      )}

      {/* Auto-revealed Explanation & Shortcut Box */}
      {showExplanation && <ExplanationPanel item={item} onOpenLightbox={onOpenLightbox} />}
    </article>
  )
})

export function TopicPracticeArena({
  topicLesson,
  topicIndex,
  subjectNameBn,
  pastQuestions,
  predictedQuestions,
  bookmarks,
  mistakes,
  practiceMap,
  conceptPracticeMap,
  miniTestBest,
  onToggleBookmark,
  onAnswerPast,
  onAnswerConcept,
  onAddMistakes,
  onRecordMiniTest,
  onOpenInArchive,
  onLaunchFullExam,
}: TopicPracticeArenaProps) {
  const theme = useMemo(
    () => getSubjectTheme(topicLesson.subjectSlug),
    [topicLesson.subjectSlug]
  )

  // Mode Switcher
  const [arenaMode, setArenaMode] = useState<ArenaMode>('drill')

  // Lightbox Modal State
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null)

  // ------------------- MODE A: GUIDED DRILL STATE -------------------
  const [drillFilter, setDrillFilter] = useState<DrillSourceFilter>('all')
  const [drillSort, setDrillSort] = useState<DrillSortMode>('most_repeated')
  const [drillShuffleSeed, setDrillShuffleSeed] = useState<number>(1)
  const [drillView, setDrillView] = useState<DrillViewMode>('list')
  const [drillPage, setDrillPage] = useState<number>(1)
  const [focusIndex, setFocusIndex] = useState<number>(0)
  const [localRetryMap, setLocalRetryMap] = useState<Record<string, LocalRetryEntry>>({})
  // Keeps newly answered cards pinned in 'unattempted' filter so verdicts & explanations don't vanish mid-read
  const [sessionRevealedUids, setSessionRevealedUids] = useState<Set<string>>(() => new Set())

  // ------------------- MODE B: MINI-TEST STATE -------------------
  const [miniPhase, setMiniPhase] = useState<MiniTestPhase>('setup')
  const [miniSource, setMiniSource] = useState<MiniTestSource>('all')
  const [miniCount, setMiniCount] = useState<number>(10)
  const [miniNegMark, setMiniNegMark] = useState<number>(0.5)
  const [miniQuestions, setMiniQuestions] = useState<NormalizedPracticeItem[]>([])
  const [miniIdx, setMiniIdx] = useState<number>(0)
  const [miniAnswers, setMiniAnswers] = useState<Record<string, string>>({})
  const [miniFlagged, setMiniFlagged] = useState<Set<string>>(new Set())
  const [miniSecondsLeft, setMiniSecondsLeft] = useState<number>(0)
  const [miniTotalSeconds, setMiniTotalSeconds] = useState<number>(0)
  const [miniConfirmSubmit, setMiniConfirmSubmit] = useState<boolean>(false)
  const [miniMistakesSaved, setMiniMistakesSaved] = useState<boolean>(false)
  const [miniReviewFilter, setMiniReviewFilter] = useState<MiniReviewFilter>('all')
  const [miniBeatBest, setMiniBeatBest] = useState<boolean>(false)

  const miniSessionIdRef = useRef<number>(0)
  const miniRecordedSessionRef = useRef<number>(0)
  const omrRailRef = useRef<HTMLDivElement | null>(null)

  // Normalize all question sources into one unified model (deduplicated by uid)
  const allItems = useMemo<NormalizedPracticeItem[]>(() => {
    const seen = new Set<string>()
    const result: NormalizedPracticeItem[] = []

    for (const q of pastQuestions) {
      if (seen.has(q.uid)) continue
      seen.add(q.uid)
      result.push({
        uid: q.uid,
        kind: 'past',
        question: q.question,
        options: q.options,
        correctOption: q.correctOption,
        correctOptions: q.correctOptions ?? [],
        explanation: q.explanation,
        originalExplanation: q.originalExplanation || undefined,
        shortcutTechnique: q.shortcutTechnique || undefined,
        shortcutFormula: q.shortcutFormula || undefined,
        timeSaveTip: q.timeSaveTip || undefined,
        hasMath: q.hasMath,
        examName: q.examName,
        examYear: q.examYear,
        bcsNumber: q.bcsNumber,
        qNum: q.qNum,
        isSpecial: q.isSpecial,
        clusterSize: q.clusterSize || 1,
        repeatEditions: q.repeatEditions ?? [],
        tier52: q.tier52,
        qImages: q.qImages ?? [],
        eImages: q.eImages ?? [],
      })
    }

    for (const mcq of topicLesson.conceptMcqs ?? []) {
      if (seen.has(mcq.uid)) continue
      seen.add(mcq.uid)
      result.push({
        uid: mcq.uid,
        kind: 'concept',
        question: mcq.question,
        options: mcq.options,
        correctOption: mcq.correctOption,
        correctOptions: mcq.correctOption ? [mcq.correctOption] : [],
        explanation: mcq.explanation,
        shortcutTechnique: mcq.shortcutTechnique || undefined,
        shortcutFormula: mcq.shortcutFormula || undefined,
        hasMath: mcq.hasMath,
        bcsNumber: 0,
        clusterSize: 1,
        repeatEditions: [],
        tier52: topicIndex.tier52,
        qImages: [],
        eImages: [],
        sourceLabel: mcq.sourceLabel || 'কনসেপ্ট চেক',
      })
    }

    for (const pred of predictedQuestions ?? []) {
      if (seen.has(pred.uid)) continue
      seen.add(pred.uid)
      result.push({
        uid: pred.uid,
        kind: 'predicted',
        question: pred.question,
        options: pred.options,
        correctOption: pred.correctOption,
        correctOptions: pred.correctOption ? [pred.correctOption] : [],
        explanation: pred.explanation,
        shortcutTechnique: pred.shortcutTechnique || undefined,
        shortcutFormula: pred.shortcutFormula || undefined,
        hasMath: pred.hasMath,
        bcsNumber: 0,
        clusterSize: 1,
        repeatEditions: [],
        tier52: 1,
        qImages: [],
        eImages: [],
        sourceLabel: pred.sourceLabel || '৫২তম বিসিএস প্রেডিক্টেড',
      })
    }

    return result
  }, [pastQuestions, topicLesson.conceptMcqs, predictedQuestions, topicIndex.tier52])

  const getSavedRecord = useCallback(
    (item: NormalizedPracticeItem): PracticeRecord | undefined => {
      return item.kind === 'past' ? practiceMap[item.uid] : conceptPracticeMap[item.uid]
    },
    [practiceMap, conceptPracticeMap]
  )

  const isItemMistake = useCallback(
    (item: NormalizedPracticeItem): boolean => {
      const rec = getSavedRecord(item)
      if (item.kind === 'past') {
        return mistakes.has(item.uid) || Boolean(rec && !rec.isCorrect)
      }
      return Boolean(rec && !rec.isCorrect)
    },
    [getSavedRecord, mistakes]
  )

  // Reset transient state cleanly when switching topics
  useEffect(() => {
    setDrillFilter('all')
    setDrillSort('most_repeated')
    setDrillPage(1)
    setFocusIndex(0)
    setLocalRetryMap({})
    setSessionRevealedUids(new Set())
    setMiniPhase('setup')
    setMiniSource('all')
    setMiniCount(getDefaultMiniCount(allItems.length))
    setMiniQuestions([])
    setMiniIdx(0)
    setMiniAnswers({})
    setMiniFlagged(new Set())
    setMiniSecondsLeft(0)
    setMiniTotalSeconds(0)
    setMiniConfirmSubmit(false)
    setMiniMistakesSaved(false)
    setMiniReviewFilter('all')
    setMiniBeatBest(false)
    setLightboxSrc(null)
  }, [topicLesson.topicId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Close lightbox on Escape
  useEffect(() => {
    if (!lightboxSrc) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxSrc(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightboxSrc])

  // ------------------- DRILL COUNTS & FILTERED LIST -------------------
  const drillCounts = useMemo(() => {
    let past = 0
    let conceptPredicted = 0
    let unattempted = 0
    let mistakeCount = 0
    let correct = 0
    let wrong = 0

    for (const item of allItems) {
      if (item.kind === 'past') past += 1
      else conceptPredicted += 1

      const rec = getSavedRecord(item)
      if (!rec) {
        unattempted += 1
      } else if (rec.isCorrect) {
        correct += 1
      } else {
        wrong += 1
      }

      if (isItemMistake(item)) {
        mistakeCount += 1
      }
    }

    const attempted = correct + wrong
    const accuracyPct = attempted > 0 ? Math.round((correct / attempted) * 100) : 0
    const progressPct = allItems.length > 0 ? Math.round((attempted / allItems.length) * 100) : 0

    return {
      all: allItems.length,
      past,
      conceptPredicted,
      unattempted,
      mistakes: mistakeCount,
      attempted,
      correct,
      wrong,
      accuracyPct,
      progressPct,
    }
  }, [allItems, getSavedRecord, isItemMistake])

  const filteredDrillItems = useMemo(() => {
    const base = allItems.filter((item) => {
      if (drillFilter === 'past') return item.kind === 'past'
      if (drillFilter === 'concept_predicted') return item.kind !== 'past'
      if (drillFilter === 'unattempted') {
        return !getSavedRecord(item) || sessionRevealedUids.has(item.uid)
      }
      if (drillFilter === 'mistakes') {
        return isItemMistake(item) || sessionRevealedUids.has(item.uid)
      }
      return true
    })

    if (drillSort === 'shuffle') {
      return seededShuffle(base, drillShuffleSeed)
    }

    const pastPart = base.filter((i) => i.kind === 'past')
    const otherPart = base.filter((i) => i.kind !== 'past')

    pastPart.sort((a, b) => {
      if (drillSort === 'most_repeated') {
        if (b.clusterSize !== a.clusterSize) return b.clusterSize - a.clusterSize
        if (b.bcsNumber !== a.bcsNumber) return b.bcsNumber - a.bcsNumber
        return (a.qNum ?? 0) - (b.qNum ?? 0)
      }
      // newest (51 -> 10)
      if (b.bcsNumber !== a.bcsNumber) return b.bcsNumber - a.bcsNumber
      return (a.qNum ?? 0) - (b.qNum ?? 0)
    })

    return [...pastPart, ...otherPart]
  }, [allItems, drillFilter, drillSort, drillShuffleSeed, getSavedRecord, isItemMistake, sessionRevealedUids])

  const totalDrillPages = Math.max(1, Math.ceil(filteredDrillItems.length / DRILL_PAGE_SIZE))

  // Keep page & focusIndex clamped when filtered list shrinks
  useEffect(() => {
    if (drillPage > totalDrillPages) {
      setDrillPage(totalDrillPages)
    }
  }, [drillPage, totalDrillPages])

  useEffect(() => {
    if (filteredDrillItems.length === 0) {
      setFocusIndex(0)
    } else if (focusIndex >= filteredDrillItems.length) {
      setFocusIndex(filteredDrillItems.length - 1)
    }
  }, [filteredDrillItems.length, focusIndex])

  const pagedDrillItems = useMemo(() => {
    const start = (drillPage - 1) * DRILL_PAGE_SIZE
    return filteredDrillItems.slice(start, start + DRILL_PAGE_SIZE)
  }, [filteredDrillItems, drillPage])

  // ------------------- DRILL HANDLERS -------------------
  const handleSelectDrillOption = useCallback(
    (item: NormalizedPracticeItem, label: string) => {
      const isCorrect = isOptionCorrect(item, label)
      const currentRetry = localRetryMap[item.uid]

      if (currentRetry?.state === 'retrying') {
        // Local retry keeps persistent overall stats untouched
        setLocalRetryMap((prev) => ({
          ...prev,
          [item.uid]: { state: 'answered', selected: label, isCorrect },
        }))
        return
      }

      if (item.kind === 'past') {
        onAnswerPast(item.uid, label, isCorrect)
      } else {
        onAnswerConcept(item.uid, label, isCorrect, topicLesson.topicId)
      }
      setSessionRevealedUids((prev) => {
        if (prev.has(item.uid)) return prev
        const next = new Set(prev)
        next.add(item.uid)
        return next
      })
    },
    [localRetryMap, onAnswerPast, onAnswerConcept, topicLesson.topicId]
  )

  const handleStartLocalRetry = useCallback((uid: string) => {
    setLocalRetryMap((prev) => ({
      ...prev,
      [uid]: { state: 'retrying' },
    }))
  }, [])

  const handleCancelLocalRetry = useCallback((uid: string) => {
    setLocalRetryMap((prev) => {
      const next = { ...prev }
      delete next[uid]
      return next
    })
  }, [])

  const hasActiveDrillOverrides =
    drillFilter !== 'all' ||
    drillSort !== 'most_repeated' ||
    Object.keys(localRetryMap).length > 0

  const handleResetDrillFilters = useCallback(() => {
    setDrillFilter('all')
    setDrillSort('most_repeated')
    setDrillPage(1)
    setFocusIndex(0)
    setLocalRetryMap({})
    setSessionRevealedUids(new Set())
  }, [])

  // ------------------- MINI-TEST POOL & LIFECYCLE -------------------
  const miniPoolBySource = useMemo(() => {
    const past = allItems.filter((i) => i.kind === 'past')
    const conceptPred = allItems.filter((i) => i.kind !== 'past')
    return {
      all: allItems,
      past,
      concept_predicted: conceptPred,
    }
  }, [allItems])

  const activeMiniPool = miniPoolBySource[miniSource]
  const effectiveMiniCount =
    activeMiniPool.length === 0 ? 0 : Math.min(miniCount, activeMiniPool.length)
  const computedMiniMinutes = Math.max(3, Math.ceil(effectiveMiniCount * 0.6))

  // Keep miniSource valid if a source becomes empty
  useEffect(() => {
    if (miniPhase !== 'setup') return
    if (miniPoolBySource[miniSource].length === 0 && allItems.length > 0) {
      setMiniSource('all')
    }
  }, [miniPhase, miniSource, miniPoolBySource, allItems.length])

  // Clamp miniCount to available pool when source changes in setup
  useEffect(() => {
    if (miniPhase !== 'setup') return
    const size = activeMiniPool.length
    if (size > 0 && miniCount > size) {
      const largestPreset = [...MINI_COUNT_PRESETS].reverse().find((n) => n <= size)
      setMiniCount(largestPreset ?? size)
    } else if (size >= 5 && miniCount < 5) {
      setMiniCount(5)
    }
  }, [miniPhase, activeMiniPool.length, miniCount])

  const finishMiniTest = useCallback(
    (
      questions: NormalizedPracticeItem[],
      answersMap: Record<string, string>,
      negMark: number
    ) => {
      const sessionId = miniSessionIdRef.current
      if (questions.length === 0) {
        setMiniPhase('setup')
        return
      }

      if (miniRecordedSessionRef.current !== sessionId) {
        miniRecordedSessionRef.current = sessionId
        let correct = 0
        let wrong = 0
        for (const q of questions) {
          const picked = answersMap[q.uid]
          if (!picked) continue
          if (isOptionCorrect(q, picked)) correct += 1
          else wrong += 1
        }
        const netScore = Math.round((correct - wrong * negMark) * 100) / 100
        const scorePct = Math.max(0, Math.round((netScore / questions.length) * 100))

        const isNewBest =
          !miniTestBest ||
          scorePct > miniTestBest.scorePct ||
          (scorePct === miniTestBest.scorePct && netScore >= miniTestBest.netScore)
        setMiniBeatBest(isNewBest)
        onRecordMiniTest(topicLesson.topicId, scorePct, netScore, questions.length)
      }

      setMiniConfirmSubmit(false)
      setMiniPhase('result')
    },
    [miniTestBest, onRecordMiniTest, topicLesson.topicId]
  )

  // Countdown Timer Effect (stable 1s interval, never reset by option clicks)
  useEffect(() => {
    if (miniPhase !== 'running') return
    const id = window.setInterval(() => {
      setMiniSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(id)
  }, [miniPhase])

  // Auto-submit when timer hits zero
  useEffect(() => {
    if (miniPhase === 'running' && miniSecondsLeft === 0 && miniQuestions.length > 0) {
      finishMiniTest(miniQuestions, miniAnswers, miniNegMark)
    }
  }, [miniPhase, miniSecondsLeft, miniQuestions, miniAnswers, miniNegMark, finishMiniTest])

  // Auto-center active OMR pill in horizontal rail
  useEffect(() => {
    if (miniPhase !== 'running' || !omrRailRef.current) return
    const activeBtn = omrRailRef.current.querySelector<HTMLButtonElement>(
      `[data-omr-idx="${miniIdx}"]`
    )
    activeBtn?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [miniIdx, miniPhase])

  const startMiniTest = () => {
    if (activeMiniPool.length === 0) return
    const count = Math.min(miniCount, activeMiniPool.length)
    const picked = randomShuffle(activeMiniPool).slice(0, count)
    const durationSec = Math.max(3, Math.ceil(count * 0.6)) * 60

    miniSessionIdRef.current += 1
    setMiniQuestions(picked)
    setMiniIdx(0)
    setMiniAnswers({})
    setMiniFlagged(new Set())
    setMiniTotalSeconds(durationSec)
    setMiniSecondsLeft(durationSec)
    setMiniConfirmSubmit(false)
    setMiniMistakesSaved(false)
    setMiniReviewFilter('all')
    setMiniBeatBest(false)
    setMiniPhase('running')
  }

  const miniResult = useMemo(() => {
    if (miniPhase !== 'result' || miniQuestions.length === 0) return null
    let correct = 0
    let wrong = 0
    const pastWrongUids: string[] = []
    let conceptWrongCount = 0

    for (const q of miniQuestions) {
      const picked = miniAnswers[q.uid]
      if (!picked) continue
      if (isOptionCorrect(q, picked)) {
        correct += 1
      } else {
        wrong += 1
        if (q.kind === 'past') pastWrongUids.push(q.uid)
        else conceptWrongCount += 1
      }
    }

    const attempted = correct + wrong
    const unanswered = miniQuestions.length - attempted
    const netScore = Math.round((correct - wrong * miniNegMark) * 100) / 100
    const scorePct = Math.max(0, Math.round((netScore / miniQuestions.length) * 100))
    const accuracyPct = attempted > 0 ? Math.round((correct / attempted) * 100) : 0
    const elapsedSeconds = Math.max(0, miniTotalSeconds - miniSecondsLeft)

    return {
      total: miniQuestions.length,
      attempted,
      correct,
      wrong,
      unanswered,
      netScore,
      scorePct,
      accuracyPct,
      elapsedSeconds,
      pastWrongUids,
      conceptWrongCount,
    }
  }, [miniPhase, miniQuestions, miniAnswers, miniNegMark, miniTotalSeconds, miniSecondsLeft])

  const miniReviewList = useMemo(() => {
    if (miniPhase !== 'result') return []
    return miniQuestions
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        const picked = miniAnswers[item.uid]
        if (miniReviewFilter === 'unanswered') return !picked
        if (miniReviewFilter === 'wrong') {
          if (!picked) return false
          return !isOptionCorrect(item, picked)
        }
        return true
      })
  }, [miniPhase, miniQuestions, miniAnswers, miniReviewFilter])

  const drillPageNumbers = useMemo(() => {
    const pages: (number | 'ellipsis')[] = []
    if (totalDrillPages <= 5) {
      for (let i = 1; i <= totalDrillPages; i++) pages.push(i)
    } else {
      pages.push(1)
      if (drillPage > 3) pages.push('ellipsis')
      for (
        let i = Math.max(2, drillPage - 1);
        i <= Math.min(totalDrillPages - 1, drillPage + 1);
        i++
      ) {
        pages.push(i)
      }
      if (drillPage < totalDrillPages - 2) pages.push('ellipsis')
      pages.push(totalDrillPages)
    }
    return pages
  }, [drillPage, totalDrillPages])

  const miniAnsweredCount = useMemo(
    () => Object.values(miniAnswers).filter(Boolean).length,
    [miniAnswers]
  )

  return (
    <section
      className="w-full max-w-full min-w-0 space-y-5"
      aria-label="টপিক প্র্যাকটিস গ্রাউন্ড"
    >
      {/* 1. TOP MODE SWITCHER & PERSONAL BEST HEADER */}
      <div className={`editorial-card rounded-2xl p-4 sm:p-5 ${theme.heroGradient}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${theme.badge}`}>
                <Target className="h-3 w-3 shrink-0" />
                <span>প্র্যাকটিস গ্রাউন্ড</span>
              </span>
              <span className="text-xs font-medium text-[var(--ink-secondary)]">
                মোট {toBnNum(allItems.length)}টি প্রশ্ন
              </span>
            </div>
            <h2 className="mt-1.5 text-base sm:text-lg font-bold text-[var(--ink-primary)] break-words">
              {topicLesson.titleBn}
            </h2>
          </div>

          {miniTestBest && (
            <div
              className="inline-flex items-center gap-2 rounded-xl border border-amber-300/80 bg-amber-50/90 px-3 py-2 text-xs font-semibold text-amber-950 shadow-xs dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-200"
              title="এই টপিকের টাইমড মিনি-টেস্টে আপনার ব্যক্তিগত সেরা ফলাফল"
            >
              <Trophy className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="leading-tight">
                <div className="text-[10px] font-bold uppercase tracking-wide text-amber-800/80 dark:text-amber-300/80">
                  ব্যক্তিগত সেরা
                </div>
                <div className="font-bold">
                  {toBnNum(miniTestBest.scorePct)}% · {formatScoreBn(miniTestBest.netScore)}/
                  {toBnNum(miniTestBest.total)}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Mode Switcher Tabs (>= 48px touch targets) */}
        <div
          className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)]/85 p-1.5"
          role="tablist"
          aria-label="অনুশীলনের ধরন"
        >
          <button
            type="button"
            role="tab"
            aria-selected={arenaMode === 'drill'}
            onClick={() => setArenaMode('drill')}
            className={`flex min-h-[48px] items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-bold transition-all ${
              arenaMode === 'drill'
                ? theme.activeTab
                : 'text-[var(--ink-secondary)] hover:bg-[var(--paper-card)]/70 hover:text-[var(--ink-primary)]'
            }`}
          >
            <Zap className="h-4 w-4 shrink-0" />
            <span>গাইডেড ড্রিল</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                arenaMode === 'drill'
                  ? 'bg-white/20 text-current'
                  : 'bg-[var(--paper-card)] text-[var(--ink-muted)]'
              }`}
            >
              {toBnNum(allItems.length)}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={arenaMode === 'minitest'}
            onClick={() => setArenaMode('minitest')}
            className={`flex min-h-[48px] items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-bold transition-all ${
              arenaMode === 'minitest'
                ? theme.activeTab
                : 'text-[var(--ink-secondary)] hover:bg-[var(--paper-card)]/70 hover:text-[var(--ink-primary)]'
            }`}
          >
            <Timer className="h-4 w-4 shrink-0" />
            <span>টাইমড মিনি-টেস্ট</span>
            {miniPhase === 'running' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 font-mono text-[11px] font-bold text-white animate-pulse">
                {toBnNum(formatMMSS(miniSecondsLeft))}
              </span>
            ) : (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  arenaMode === 'minitest'
                    ? 'bg-white/20 text-current'
                    : 'bg-[var(--paper-card)] text-[var(--ink-muted)]'
                }`}
              >
                −০.৫০
              </span>
            )}
          </button>
        </div>
      </div>

      {/* EMPTY POOL GUARD */}
      {allItems.length === 0 ? (
        <div className="editorial-card rounded-2xl p-6 text-center">
          <p className="text-sm font-semibold text-[var(--ink-primary)]">
            এই টপিকের জন্য এখনো অনুশীলন প্রশ্ন লোড হয়নি।
          </p>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            নিচের বাটন থেকে মূল প্রশ্নব্যাংকে টপিকটি খুঁজে দেখতে বা ফুল মডেল টেস্ট দিতে পারেন।
          </p>
        </div>
      ) : arenaMode === 'drill' ? (
        /* ============================================================== */
        /* MODE A — GUIDED INSTANT DRILL                                  */
        /* ============================================================== */
        <div className="space-y-4">
          {/* Live Session HUD */}
          <div className={`editorial-card border-l-4 rounded-2xl p-4 sm:p-5 ${theme.accentStripe}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-secondary)]">
                <Layers className={`h-4 w-4 shrink-0 ${theme.textAccent}`} />
                <span>ড্রিল অগ্রগতি ও নির্ভুলতা</span>
              </div>
              {hasActiveDrillOverrides && (
                <button
                  type="button"
                  onClick={handleResetDrillFilters}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>ড্রিল ফিল্টার রিসেট</span>
                </button>
              )}
            </div>

            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl bg-emerald-500/10 px-3 py-2.5 text-center">
                <div className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                  সঠিক
                </div>
                <div className="mt-0.5 text-xl font-bold text-emerald-700 dark:text-emerald-400">
                  {toBnNum(drillCounts.correct)}
                </div>
              </div>
              <div className="rounded-xl bg-rose-500/10 px-3 py-2.5 text-center">
                <div className="text-[11px] font-semibold text-rose-800 dark:text-rose-300">
                  ভুল
                </div>
                <div className="mt-0.5 text-xl font-bold text-rose-700 dark:text-rose-400">
                  {toBnNum(drillCounts.wrong)}
                </div>
              </div>
              <div className="rounded-xl bg-amber-500/10 px-3 py-2.5 text-center">
                <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  নির্ভুলতা
                </div>
                <div className="mt-0.5 text-xl font-bold text-amber-700 dark:text-amber-400">
                  {drillCounts.attempted > 0 ? `${toBnNum(drillCounts.accuracyPct)}%` : '—'}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--paper-recessed)] px-3 py-2.5 text-center">
                <div className="text-[11px] font-semibold text-[var(--ink-secondary)]">
                  সমাধানকৃত
                </div>
                <div className="mt-0.5 text-xl font-bold text-[var(--ink-primary)]">
                  {toBnNum(drillCounts.attempted)}
                  <span className="text-xs font-medium text-[var(--ink-muted)]">
                    /{toBnNum(drillCounts.all)}
                  </span>
                </div>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-[var(--ink-muted)]">
                <span>টপিক কভারেজ</span>
                <span className="font-bold text-[var(--ink-primary)]">
                  {toBnNum(drillCounts.progressPct)}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--paper-recessed)]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${theme.progressBg}`}
                  style={{ width: `${drillCounts.progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Filter Pills + Sort + View Controls */}
          <div className="editorial-card space-y-3.5 rounded-2xl p-3.5 sm:p-4">
            {/* Source Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: 'সব মিশ্রিত', count: drillCounts.all },
                  { id: 'past', label: 'বিগত বিসিএস', count: drillCounts.past },
                  {
                    id: 'concept_predicted',
                    label: 'কনসেপ্ট চেক ও ৫২তম',
                    count: drillCounts.conceptPredicted,
                  },
                  { id: 'unattempted', label: 'অসমাধিত', count: drillCounts.unattempted },
                  { id: 'mistakes', label: 'শুধু ভুলগুলো', count: drillCounts.mistakes },
                ] as const
              ).map((pill) => {
                const active = drillFilter === pill.id
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => {
                      setDrillFilter(pill.id)
                      setSessionRevealedUids(new Set())
                      setDrillPage(1)
                      setFocusIndex(0)
                    }}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
                      active
                        ? `border-transparent ${theme.activeTab}`
                        : 'border-[var(--paper-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-bold ${
                        active
                          ? 'bg-white/20 text-current'
                          : 'bg-[var(--paper-recessed)] text-[var(--ink-muted)]'
                      }`}
                    >
                      {toBnNum(pill.count)}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Sort Selector & List/Focus View Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--paper-border)] pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--ink-muted)] mr-1">
                  <Filter className="h-3.5 w-3.5" />
                  ক্রম:
                </span>
                {(
                  [
                    { id: 'most_repeated', label: 'সবচেয়ে বেশি রিপিট' },
                    { id: 'newest', label: 'নতুন আগে (৫১→১০)' },
                    { id: 'shuffle', label: 'র‍্যান্ডম শাফল' },
                  ] as const
                ).map((s) => {
                  const active = drillSort === s.id
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setDrillSort(s.id)
                        if (s.id === 'shuffle') {
                          setDrillShuffleSeed((prev) => prev + 1)
                        }
                        setDrillPage(1)
                        setFocusIndex(0)
                      }}
                      className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? `border-transparent ${theme.activeTab}`
                          : 'border-[var(--paper-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)]'
                      }`}
                    >
                      {s.id === 'shuffle' && <Shuffle className="h-3 w-3 shrink-0" />}
                      <span>{s.label}</span>
                    </button>
                  )
                })}
              </div>

              {/* View Mode Toggle: List vs Focus Card */}
              <div className="inline-flex items-center rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)] p-1">
                <button
                  type="button"
                  onClick={() => setDrillView('list')}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                    drillView === 'list'
                      ? 'bg-[var(--paper-card)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <LayoutList className="h-3.5 w-3.5" />
                  <span>তালিকা</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrillView('focus')}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                    drillView === 'focus'
                      ? 'bg-[var(--paper-card)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <SquareStack className="h-3.5 w-3.5" />
                  <span>ফোকাস কার্ড</span>
                </button>
              </div>
            </div>
          </div>

          {/* Drill Items Body */}
          {filteredDrillItems.length === 0 ? (
            <div className="editorial-card rounded-2xl p-6 text-center space-y-3">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-[var(--ink-primary)]">
                  {drillFilter === 'mistakes'
                    ? 'দারুণ! এই টপিকে কোনো ভুল প্রশ্ন বাকি নেই।'
                    : drillFilter === 'unattempted'
                      ? 'অভিনন্দন! এই টপিকের সব প্রশ্ন অনুশীলন করা হয়ে গেছে।'
                      : 'এই ফিল্টারে কোনো প্রশ্ন পাওয়া যায়নি।'}
                </p>
                <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                  সব প্রশ্ন দেখতে বা নতুন করে প্র্যাকটিস করতে ফিল্টার পরিবর্তন করুন।
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetDrillFilters}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${theme.buttonSolid}`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>সব প্রশ্ন দেখুন ({toBnNum(allItems.length)})</span>
              </button>
            </div>
          ) : drillView === 'focus' ? (
            /* FOCUS CARD VIEW (1 question at a time) */
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] px-3.5 py-2.5 text-xs">
                <span className="font-bold text-[var(--ink-primary)]">
                  ফোকাস কার্ড: {toBnNum(focusIndex + 1)} / {toBnNum(filteredDrillItems.length)}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nextUnanswered = filteredDrillItems.findIndex(
                        (it, idx) => idx > focusIndex && !getSavedRecord(it)
                      )
                      if (nextUnanswered !== -1) {
                        setFocusIndex(nextUnanswered)
                      } else {
                        const firstUnanswered = filteredDrillItems.findIndex(
                          (it) => !getSavedRecord(it)
                        )
                        if (firstUnanswered !== -1) setFocusIndex(firstUnanswered)
                      }
                    }}
                    className={`font-semibold hover:underline ${theme.textAccent}`}
                  >
                    পরের অসমাধিত →
                  </button>
                </div>
              </div>

              {filteredDrillItems[focusIndex] && (
                <DrillQuestionCard
                  key={filteredDrillItems[focusIndex].uid}
                  item={filteredDrillItems[focusIndex]}
                  displayNumber={focusIndex + 1}
                  savedRecord={getSavedRecord(filteredDrillItems[focusIndex])}
                  localRetry={localRetryMap[filteredDrillItems[focusIndex].uid]}
                  isBookmarked={bookmarks.has(filteredDrillItems[focusIndex].uid)}
                  isMistake={isItemMistake(filteredDrillItems[focusIndex])}
                  themeBadge={theme.badge}
                  themeBorderHover={theme.cardBorderHover}
                  onSelectOption={handleSelectDrillOption}
                  onStartLocalRetry={handleStartLocalRetry}
                  onCancelLocalRetry={handleCancelLocalRetry}
                  onToggleBookmark={onToggleBookmark}
                  onOpenLightbox={setLightboxSrc}
                />
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={focusIndex <= 0}
                  onClick={() => setFocusIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] px-4 py-2.5 text-sm font-bold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-recessed)] disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>আগের প্রশ্ন</span>
                </button>
                <button
                  type="button"
                  disabled={focusIndex >= filteredDrillItems.length - 1}
                  onClick={() =>
                    setFocusIndex((i) => Math.min(filteredDrillItems.length - 1, i + 1))
                  }
                  className={`inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors disabled:opacity-40 ${theme.buttonSolid}`}
                >
                  <span>পরের প্রশ্ন</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            /* PAGINATED LIST VIEW (10 / page) */
            <div className="space-y-3.5">
              {pagedDrillItems.map((item, idx) => (
                <DrillQuestionCard
                  key={item.uid}
                  item={item}
                  displayNumber={(drillPage - 1) * DRILL_PAGE_SIZE + idx + 1}
                  savedRecord={getSavedRecord(item)}
                  localRetry={localRetryMap[item.uid]}
                  isBookmarked={bookmarks.has(item.uid)}
                  isMistake={isItemMistake(item)}
                  themeBadge={theme.badge}
                  themeBorderHover={theme.cardBorderHover}
                  onSelectOption={handleSelectDrillOption}
                  onStartLocalRetry={handleStartLocalRetry}
                  onCancelLocalRetry={handleCancelLocalRetry}
                  onToggleBookmark={onToggleBookmark}
                  onOpenLightbox={setLightboxSrc}
                />
              ))}

              {/* Pagination Bar */}
              {totalDrillPages > 1 && (
                <div className="editorial-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs">
                  <div className="text-[var(--ink-secondary)]">
                    দেখানো হচ্ছে{' '}
                    <strong className="text-[var(--ink-primary)]">
                      {toBnNum((drillPage - 1) * DRILL_PAGE_SIZE + 1)}–
                      {toBnNum(Math.min(drillPage * DRILL_PAGE_SIZE, filteredDrillItems.length))}
                    </strong>{' '}
                    (মোট{' '}
                    <strong className="text-[var(--ink-primary)]">
                      {toBnNum(filteredDrillItems.length)}
                    </strong>
                    )
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={drillPage <= 1}
                      onClick={() => setDrillPage((p) => Math.max(1, p - 1))}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)] disabled:opacity-40"
                      aria-label="আগের পৃষ্ঠা"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>

                    {drillPageNumbers.map((pn, i) =>
                      pn === 'ellipsis' ? (
                        <span key={`el-${i}`} className="px-1.5 text-[var(--ink-muted)]">
                          …
                        </span>
                      ) : (
                        <button
                          key={pn}
                          type="button"
                          onClick={() => setDrillPage(pn)}
                          className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl px-2.5 text-xs font-bold transition-colors ${
                            pn === drillPage
                              ? theme.activeTab
                              : 'border border-[var(--paper-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)]'
                          }`}
                        >
                          {toBnNum(pn)}
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      disabled={drillPage >= totalDrillPages}
                      onClick={() => setDrillPage((p) => Math.min(totalDrillPages, p + 1))}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)] disabled:opacity-40"
                      aria-label="পরের পৃষ্ঠা"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* ============================================================== */
        /* MODE B — TIMED TOPIC MINI-TEST (SETUP -> RUNNING -> RESULT)    */
        /* ============================================================== */
        <div className="space-y-4">
          {/* SETUP PHASE */}
          {miniPhase === 'setup' && (
            <div className="editorial-card rounded-2xl p-4 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${theme.iconBg}`}
                  >
                    <Timer className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-bold text-[var(--ink-primary)]">
                      টপিক টাইমড মিনি-টেস্ট
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                      BPSC পরীক্ষার নিয়মে কাউন্টডাউন টাইমার ও −০.৫০ নেগেটিভ মার্কিংসহ নিজেকে ঝালাই করুন।
                    </p>
                  </div>
                </div>

                <span className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${theme.badge}`}>
                  উপলব্ধ: {toBnNum(activeMiniPool.length)}টি প্রশ্ন
                </span>
              </div>

              {/* Source Picker */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-[var(--ink-secondary)]">প্রশ্নের উৎস</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'all',
                        label: 'সব মিশ্রিত',
                        count: miniPoolBySource.all.length,
                      },
                      {
                        id: 'past',
                        label: 'শুধু বিগত বিসিএস',
                        count: miniPoolBySource.past.length,
                      },
                      {
                        id: 'concept_predicted',
                        label: 'কনসেপ্ট ও ৫২তম',
                        count: miniPoolBySource.concept_predicted.length,
                      },
                    ] as const
                  ).map((src) => {
                    const disabled = src.count === 0
                    const active = miniSource === src.id
                    return (
                      <button
                        key={src.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => setMiniSource(src.id)}
                        className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs sm:text-sm font-bold transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
                          active
                            ? `border-transparent ${theme.activeTab}`
                            : 'border-[var(--paper-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)]'
                        }`}
                      >
                        <span className="truncate">{src.label}</span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            active
                              ? 'bg-white/20 text-current'
                              : 'bg-[var(--paper-recessed)] text-[var(--ink-muted)]'
                          }`}
                        >
                          {toBnNum(src.count)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Question Count & Negative Marking */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)]/60 p-3.5 sm:p-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--ink-secondary)]">
                      প্রশ্নের সংখ্যা
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                      নির্বাচিত: {toBnNum(effectiveMiniCount)}টি
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {MINI_COUNT_PRESETS.map((n) => {
                      const tooLarge = n > activeMiniPool.length
                      const active = effectiveMiniCount === n && !tooLarge
                      return (
                        <button
                          key={n}
                          type="button"
                          disabled={tooLarge}
                          onClick={() => setMiniCount(n)}
                          className={`min-h-[44px] min-w-[52px] rounded-xl border px-3 py-2 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                            active
                              ? `border-transparent ${theme.activeTab}`
                              : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-primary)] hover:bg-[var(--paper-bg)]'
                          }`}
                        >
                          {toBnNum(n)}
                        </button>
                      )
                    })}
                    {activeMiniPool.length > 0 &&
                      activeMiniPool.length < 20 &&
                      !(MINI_COUNT_PRESETS as readonly number[]).includes(
                        activeMiniPool.length
                      ) && (
                        <button
                          type="button"
                          onClick={() => setMiniCount(activeMiniPool.length)}
                          className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                            effectiveMiniCount === activeMiniPool.length
                              ? `border-transparent ${theme.activeTab}`
                              : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-primary)] hover:bg-[var(--paper-bg)]'
                          }`}
                        >
                          সব ({toBnNum(activeMiniPool.length)})
                        </button>
                      )}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-[var(--ink-secondary)]">
                    নেগেটিভ মার্কিং
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { val: 0.5, label: '−০.৫০ (BPSC)' },
                      { val: 0.25, label: '−০.২৫' },
                      { val: 0, label: '০ (নেই)' },
                    ].map((nm) => {
                      const active = miniNegMark === nm.val
                      return (
                        <button
                          key={nm.val}
                          type="button"
                          onClick={() => setMiniNegMark(nm.val)}
                          className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                            active
                              ? `border-transparent ${theme.activeTab}`
                              : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:bg-[var(--paper-bg)]'
                          }`}
                        >
                          {nm.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>

              {/* Auto-computed Duration Summary */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${theme.softSurface}`}
              >
                <div className="flex items-center gap-2 font-semibold text-[var(--ink-primary)]">
                  <Clock className={`h-4 w-4 shrink-0 ${theme.textAccent}`} />
                  <span>
                    নির্ধারিত সময়: <strong>{toBnNum(computedMiniMinutes)} মিনিট</strong>
                  </span>
                </div>
                <span className="text-[var(--ink-secondary)]">
                  প্রতি সঠিক +১ · প্রতি ভুল{' '}
                  {miniNegMark === 0 ? '০' : `−${toBnNum(miniNegMark.toFixed(2))}`}
                </span>
              </div>

              <button
                type="button"
                disabled={effectiveMiniCount === 0}
                onClick={startMiniTest}
                className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold shadow-xs transition-all disabled:opacity-40 ${theme.buttonSolid}`}
              >
                <Play className="h-4 w-4 fill-current" />
                <span>
                  মিনি-টেস্ট শুরু করুন ({toBnNum(effectiveMiniCount)} প্রশ্ন ·{' '}
                  {toBnNum(computedMiniMinutes)} মিনিট)
                </span>
              </button>
            </div>
          )}

          {/* RUNNING PHASE */}
          {miniPhase === 'running' && miniQuestions.length > 0 && (() => {
            const q = miniQuestions[miniIdx]
            const isFlagged = miniFlagged.has(q.uid)
            const isLowTime = miniSecondsLeft < 60
            const unansweredLeft = miniQuestions.length - miniAnsweredCount

            return (
              <div className="space-y-3.5">
                {/* Sticky-feel Live Exam HUD & OMR Rail */}
                <div className="editorial-card rounded-2xl p-3.5 sm:p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${theme.badge}`}>
                        প্রশ্ন {toBnNum(miniIdx + 1)} / {toBnNum(miniQuestions.length)}
                      </span>
                      <span className="text-xs font-medium text-[var(--ink-secondary)]">
                        উত্তর: <strong className="text-[var(--ink-primary)]">{toBnNum(miniAnsweredCount)}</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1 font-mono text-sm font-bold tabular-nums ${
                          isLowTime
                            ? 'bg-rose-600 text-white animate-pulse shadow-xs'
                            : 'bg-[var(--paper-recessed)] text-[var(--ink-primary)]'
                        }`}
                        role="timer"
                        aria-live="off"
                      >
                        <Timer className="h-4 w-4 shrink-0" />
                        <span>{toBnNum(formatMMSS(miniSecondsLeft))}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setMiniFlagged((prev) => {
                            const next = new Set(prev)
                            if (next.has(q.uid)) next.delete(q.uid)
                            else next.add(q.uid)
                            return next
                          })
                        }}
                        title="রিভিউয়ের জন্য মার্ক করুন"
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                          isFlagged
                            ? 'border-amber-500 bg-amber-100 text-amber-950 dark:bg-amber-500/25 dark:text-amber-200'
                            : 'border-[var(--paper-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)]'
                        }`}
                      >
                        <Flag className="h-3.5 w-3.5 shrink-0" />
                        <span>রিভিউ</span>
                      </button>
                    </div>
                  </div>

                  {/* Horizontal Scrollable Compact OMR Pill Rail */}
                  <div
                    ref={omrRailRef}
                    className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full"
                    aria-label="OMR প্রশ্ন নেভিগেশন"
                  >
                    {miniQuestions.map((mq, idx) => {
                      const answered = Boolean(miniAnswers[mq.uid])
                      const flaggedItem = miniFlagged.has(mq.uid)
                      const isCurrent = idx === miniIdx

                      let pillStyle =
                        'border-[var(--paper-border)] bg-[var(--paper-recessed)] text-[var(--ink-secondary)]'
                      if (flaggedItem) {
                        pillStyle = 'border-amber-500 bg-amber-400 text-amber-950'
                      } else if (answered) {
                        pillStyle = `border-transparent ${theme.activeTab}`
                      }

                      return (
                        <button
                          key={mq.uid}
                          type="button"
                          data-omr-idx={idx}
                          onClick={() => {
                            setMiniIdx(idx)
                            setMiniConfirmSubmit(false)
                          }}
                          className={`flex h-9 min-w-[38px] shrink-0 items-center justify-center rounded-lg border text-xs font-bold transition-all ${pillStyle} ${
                            isCurrent
                              ? 'ring-2 ring-stone-900 ring-offset-1 dark:ring-white dark:ring-offset-[#181c24]'
                              : ''
                          }`}
                          aria-label={`প্রশ্ন ${toBnNum(idx + 1)}`}
                          aria-current={isCurrent ? 'step' : undefined}
                        >
                          {toBnNum(idx + 1)}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Active Exam Question Card */}
                <div className="editorial-card min-w-0 rounded-2xl p-4 sm:p-6">
                  <div className="mb-3">
                    <SourceBadges
                      item={q}
                      displayNumber={miniIdx + 1}
                      themeBadge={theme.badge}
                    />
                  </div>

                  <div className="mb-4 text-[16px] sm:text-[17.5px] font-semibold leading-relaxed text-[var(--ink-primary)] break-words">
                    <MathText text={q.question} />
                  </div>

                  {q.qImages.length > 0 && (
                    <div className="mb-4 flex flex-wrap gap-2.5">
                      {q.qImages.map((src, i) => (
                        <button
                          key={`${q.uid}-mqimg-${i}-${src}`}
                          type="button"
                          onClick={() => setLightboxSrc(src)}
                          className="group relative overflow-hidden rounded-xl border border-[var(--paper-border)] bg-white p-1.5"
                        >
                          <ArenaDiagramImage
                            rawSrc={src}
                            alt={`প্রশ্নের চিত্র ${i + 1}`}
                            className="max-h-52 w-auto max-w-full rounded-lg object-contain"
                          />
                          <span className="absolute bottom-2 right-2 rounded-md bg-black/70 p-1.5 text-white">
                            <ZoomIn className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Options (>= 48px tap targets) */}
                  <div className="space-y-2.5">
                    {q.options.map((opt) => {
                      const selected = miniAnswers[q.uid] === opt.label
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() =>
                            setMiniAnswers((prev) => ({
                              ...prev,
                              [q.uid]: prev[q.uid] === opt.label ? '' : opt.label,
                            }))
                          }
                          className={`flex min-h-[48px] w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left text-[15px] leading-snug transition-all ${
                            selected
                              ? `border-transparent font-semibold shadow-xs ${theme.activeTab}`
                              : 'border-[var(--paper-border)] bg-[var(--paper-bg)]/75 text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)]'
                          }`}
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold ${
                              selected
                                ? 'bg-white/25 text-current'
                                : 'bg-[var(--paper-recessed)] text-[var(--ink-secondary)]'
                            }`}
                          >
                            {opt.label}
                          </span>
                          <span className="min-w-0 flex-1 break-words">
                            <MathText text={opt.text} />
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  <p className="mt-2.5 text-[11px] text-[var(--ink-muted)]">
                    টিপস: নেগেটিভ মার্ক এড়াতে নির্বাচিত অপশনে পুনরায় ট্যাপ করে উত্তর মুছে দিতে পারবেন।
                  </p>

                  {/* Submit Confirmation Banner if unanswered remain */}
                  {miniConfirmSubmit && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-400/70 bg-amber-50/90 p-3 text-xs dark:border-amber-500/40 dark:bg-amber-950/35">
                      <span className="font-semibold text-amber-950 dark:text-amber-200">
                        এখনো {toBnNum(unansweredLeft)}টি প্রশ্ন উত্তরহীন রয়েছে — খাতা জমা দেবেন?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setMiniConfirmSubmit(false)}
                          className="min-h-[40px] rounded-lg border border-[var(--paper-border)] bg-[var(--paper-card)] px-3 py-1.5 font-bold text-[var(--ink-primary)]"
                        >
                          ফিরে যান
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            finishMiniTest(miniQuestions, miniAnswers, miniNegMark)
                          }
                          className="min-h-[40px] rounded-lg bg-emerald-700 px-3.5 py-1.5 font-bold text-white hover:bg-emerald-800"
                        >
                          হ্যাঁ, জমা দিন
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Bottom Prev / Next / Submit Controls */}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--paper-border)] pt-4">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={miniIdx === 0}
                        onClick={() => {
                          setMiniIdx((i) => Math.max(0, i - 1))
                          setMiniConfirmSubmit(false)
                        }}
                        className="inline-flex min-h-[48px] items-center gap-1 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3.5 py-2 text-xs sm:text-sm font-bold text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)] disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        <span>আগের</span>
                      </button>

                      {miniIdx < miniQuestions.length - 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setMiniIdx((i) => Math.min(miniQuestions.length - 1, i + 1))
                            setMiniConfirmSubmit(false)
                          }}
                          className={`inline-flex min-h-[48px] items-center gap-1 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold ${theme.buttonSolid}`}
                        >
                          <span>পরের</span>
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (unansweredLeft > 0 && !miniConfirmSubmit) {
                          setMiniConfirmSubmit(true)
                        } else {
                          finishMiniTest(miniQuestions, miniAnswers, miniNegMark)
                        }
                      }}
                      className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-xs transition-colors hover:bg-emerald-800"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        খাতা জমা দিন ({toBnNum(miniAnsweredCount)}/
                        {toBnNum(miniQuestions.length)})
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )
          })()}

          {/* RESULT & REVIEW PHASE */}
          {miniPhase === 'result' && miniResult && (
            <div className="space-y-4">
              {/* Scorecard */}
              <div className="editorial-card rounded-2xl p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--paper-border)] pb-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white">
                      <Award className="h-6 w-6" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base sm:text-lg font-bold text-[var(--ink-primary)]">
                          মিনি-টেস্ট ফলাফল
                        </h3>
                        {miniBeatBest && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                            <Trophy className="h-3 w-3" />
                            নতুন সেরা স্কোর!
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                        সময় লেগেছে:{' '}
                        <strong className="font-mono text-[var(--ink-primary)]">
                          {toBnNum(formatMMSS(miniResult.elapsedSeconds))}
                        </strong>{' '}
                        · নেগেটিভ মার্কিং:{' '}
                        <strong className="text-[var(--ink-primary)]">
                          {miniNegMark === 0 ? '০' : `−${toBnNum(miniNegMark.toFixed(2))}`}
                        </strong>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setMiniPhase('setup')}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${theme.buttonSolid}`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>নতুন মিনি-টেস্ট দিন</span>
                  </button>
                </div>

                {/* KPI Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div className={`col-span-2 sm:col-span-1 rounded-xl border p-3 text-center ${theme.softSurface}`}>
                    <div className={`text-[11px] font-bold ${theme.textAccent}`}>নিট স্কোর</div>
                    <div className="mt-1 text-2xl font-bold text-[var(--ink-primary)]">
                      {formatScoreBn(miniResult.netScore)}
                      <span className="text-xs font-medium text-[var(--ink-muted)]">
                        {' '}
                        / {toBnNum(miniResult.total)}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-emerald-500/10 p-3 text-center">
                    <div className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                      সঠিক
                    </div>
                    <div className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                      {toBnNum(miniResult.correct)}
                    </div>
                  </div>

                  <div className="rounded-xl bg-rose-500/10 p-3 text-center">
                    <div className="text-[11px] font-semibold text-rose-800 dark:text-rose-300">
                      ভুল
                    </div>
                    <div className="mt-1 text-2xl font-bold text-rose-700 dark:text-rose-400">
                      {toBnNum(miniResult.wrong)}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[var(--paper-recessed)] p-3 text-center">
                    <div className="text-[11px] font-semibold text-[var(--ink-secondary)]">
                      উত্তরহীন
                    </div>
                    <div className="mt-1 text-2xl font-bold text-[var(--ink-primary)]">
                      {toBnNum(miniResult.unanswered)}
                    </div>
                  </div>

                  <div className="col-span-2 sm:col-span-1 rounded-xl bg-amber-500/10 p-3 text-center">
                    <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      নির্ভুলতা
                    </div>
                    <div className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-400">
                      {toBnNum(miniResult.accuracyPct)}%
                    </div>
                  </div>
                </div>

                {/* 1-Click Save Past BCS Mistakes */}
                {miniResult.pastWrongUids.length > 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-rose-300/80 bg-rose-50/75 p-3 dark:border-rose-500/35 dark:bg-rose-950/30">
                    <div className="flex items-center gap-2 text-xs font-semibold text-rose-900 dark:text-rose-200">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                      <span>
                        বিগত বিসিএস-এর {toBnNum(miniResult.pastWrongUids.length)}টি প্রশ্ন ভুল হয়েছে
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={miniMistakesSaved}
                      onClick={() => {
                        onAddMistakes(miniResult.pastWrongUids)
                        setMiniMistakesSaved(true)
                      }}
                      className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-rose-700 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-rose-800 disabled:bg-emerald-700 disabled:opacity-90"
                    >
                      {miniMistakesSaved ? (
                        <>
                          <CheckCircle2 className="h-4 w-4" />
                          <span>মিস্টেক লিস্টে সেভ হয়েছে</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="h-4 w-4" />
                          <span>ভুলগুলো মিস্টেক লিস্টে সেভ করুন</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : miniResult.conceptWrongCount > 0 ? (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-300/70 bg-amber-50/70 px-3.5 py-2.5 text-xs font-semibold text-amber-950 dark:border-amber-500/35 dark:bg-amber-950/30 dark:text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      কনসেপ্ট ও ৫২তম অংশে {toBnNum(miniResult.conceptWrongCount)}টি প্রশ্ন ভুল হয়েছে — নিচের রিভিউ তালিকা থেকে ব্যাখ্যা দেখে নিন।
                    </span>
                  </div>
                ) : null}
              </div>

              {/* Review Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-[var(--ink-primary)]">
                  ব্যাখ্যা ও শর্টকাটসহ উত্তরপত্র রিভিউ ({toBnNum(miniReviewList.length)})
                </h4>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `সব (${toBnNum(miniResult.total)})` },
                      { id: 'wrong', label: `ভুল (${toBnNum(miniResult.wrong)})` },
                      { id: 'unanswered', label: `উত্তরহীন (${toBnNum(miniResult.unanswered)})` },
                    ] as const
                  ).map((rf) => (
                    <button
                      key={rf.id}
                      type="button"
                      onClick={() => setMiniReviewFilter(rf.id)}
                      className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                        miniReviewFilter === rf.id
                          ? `border-transparent ${theme.activeTab}`
                          : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)]'
                      }`}
                    >
                      {rf.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Review Question Cards */}
              {miniReviewList.length === 0 ? (
                <div className="editorial-card rounded-2xl p-5 text-center text-xs font-semibold text-[var(--ink-secondary)]">
                  এই ক্যাটাগরিতে কোনো প্রশ্ন নেই।
                </div>
              ) : (
                <div className="space-y-3.5">
                  {miniReviewList.map(({ item, idx }) => {
                    const picked = miniAnswers[item.uid]
                    const isRight = Boolean(picked && isOptionCorrect(item, picked))
                    const isBookmarked = bookmarks.has(item.uid)

                    return (
                      <article
                        key={item.uid}
                        className="editorial-card min-w-0 rounded-2xl p-4 sm:p-5"
                      >
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <SourceBadges
                            item={item}
                            displayNumber={idx + 1}
                            themeBadge={theme.badge}
                          />

                          <div className="flex items-center gap-2">
                            {isRight ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                সঠিক (+১)
                              </span>
                            ) : picked ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-800 dark:bg-rose-500/20 dark:text-rose-300">
                                <XCircle className="h-3.5 w-3.5" />
                                ভুল (আপনি: {picked})
                              </span>
                            ) : (
                              <span className="rounded-md bg-[var(--paper-recessed)] px-2 py-0.5 text-xs font-semibold text-[var(--ink-muted)]">
                                উত্তরহীন
                              </span>
                            )}

                            {item.kind === 'past' && (
                              <button
                                type="button"
                                onClick={() => onToggleBookmark(item.uid)}
                                className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                                  isBookmarked
                                    ? 'border-amber-400/70 bg-amber-100 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300'
                                    : 'border-[var(--paper-border)] text-[var(--ink-muted)] hover:bg-[var(--paper-recessed)]'
                                }`}
                                aria-label="বুকমার্ক করুন"
                              >
                                <Bookmark
                                  className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`}
                                />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="mb-3 text-[15.5px] font-semibold leading-relaxed text-[var(--ink-primary)] break-words">
                          <MathText text={item.question} />
                        </div>

                        {item.qImages.length > 0 && (
                          <div className="mb-3 flex flex-wrap gap-2">
                            {item.qImages.map((src, i) => (
                              <button
                                key={`${item.uid}-rqimg-${i}-${src}`}
                                type="button"
                                onClick={() => setLightboxSrc(src)}
                                className="overflow-hidden rounded-xl border border-[var(--paper-border)] bg-white p-1"
                              >
                                <ArenaDiagramImage
                                  rawSrc={src}
                                  alt={`প্রশ্নের চিত্র ${i + 1}`}
                                  loading="lazy"
                                  className="max-h-44 w-auto max-w-full rounded-lg object-contain"
                                />
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                          {item.options.map((opt) => {
                            const rightOpt = isOptionCorrect(item, opt.label)
                            const userWrong = picked === opt.label && !rightOpt
                            return (
                              <div
                                key={opt.label}
                                className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 ${
                                  rightOpt
                                    ? 'border-emerald-600 bg-emerald-50/90 font-semibold text-emerald-950 dark:border-emerald-500/80 dark:bg-emerald-950/40 dark:text-emerald-100'
                                    : userWrong
                                      ? 'border-rose-500 bg-rose-50/90 text-rose-950 dark:border-rose-500/80 dark:bg-rose-950/40 dark:text-rose-100'
                                      : 'border-[var(--paper-border)] bg-[var(--paper-bg)]/50 text-[var(--ink-secondary)]'
                                }`}
                              >
                                <span className="font-mono text-xs font-bold mt-0.5 shrink-0">
                                  ({opt.label})
                                </span>
                                <span className="min-w-0 flex-1 break-words">
                                  <MathText text={opt.text} />
                                </span>
                              </div>
                            )
                          })}
                        </div>

                        <ExplanationPanel item={item} onOpenLightbox={setLightboxSrc} />
                      </article>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. SEAMLESS ARCHIVE HANDOFF FOOTER */}
      <footer className="editorial-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wide text-[var(--ink-muted)]">
              পরবর্তী ধাপ · {subjectNameBn}
            </div>
            <p className="mt-0.5 text-sm font-semibold text-[var(--ink-primary)] break-words">
              মূল প্রশ্নব্যাংকে ফিল্টার করে পড়ুন অথবা পূর্ণাঙ্গ মডেল টেস্টে নিজেকে যাচাই করুন
            </p>
          </div>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenInArchive(topicLesson.subjectSlug, topicLesson.topicId)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-4 py-2.5 text-xs sm:text-sm font-bold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-recessed)]"
            >
              <ExternalLink className="h-4 w-4 shrink-0" />
              <span>প্রশ্নব্যাংকে এই টপিক খুলুন</span>
            </button>

            <button
              type="button"
              onClick={() => onLaunchFullExam(topicLesson.subjectSlug, topicLesson.topicId)}
              className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold shadow-xs transition-all ${theme.buttonSolid}`}
            >
              <span>ফুল মডেল টেস্ট দিন</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          </div>
        </div>
      </footer>

      {/* LIGHTBOX MODAL FOR DIAGRAMS */}
      {lightboxSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setLightboxSrc(null)}
          role="dialog"
          aria-modal="true"
          aria-label="বড় চিত্র প্রদর্শন"
        >
          <div
            className="relative max-h-[90vh] max-w-4xl rounded-2xl bg-white p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxSrc(null)}
              className="absolute -right-3 -top-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-stone-900 text-white shadow-lg hover:bg-stone-700"
              aria-label="ছবি বন্ধ করুন"
            >
              <X className="h-5 w-5" />
            </button>
            <ArenaDiagramImage
              key={lightboxSrc}
              rawSrc={lightboxSrc}
              alt="বড় চিত্র"
              className="max-h-[82vh] w-auto max-w-full rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </section>
  )
}
