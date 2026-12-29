import { memo, useEffect, useState } from 'react'
import {
  Bookmark,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronUp,
  Zap,
  BookOpen,
  Repeat,
  Sparkles,
  Lightbulb,
  Eye,
  EyeOff,
  ZoomIn,
  X,
  ImageOff,
} from 'lucide-react'
import type { BCSQuestion, PracticeRecord } from '../types/question'
import {
  getFallbackBundledAssetUrl,
  resolveAssetUrl,
} from '../lib/offlineContentStore'
import { MathText } from './MathText'

function DiagramImage({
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
  const resolved = resolveAssetUrl(rawSrc)
  const [currentSrc, setCurrentSrc] = useState(resolved)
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

interface QuestionCardProps {
  q: BCSQuestion
  displayIndex: number
  mode: 'read' | 'practice'
  subjectNameBn: string
  globalShowAnswers: boolean
  isBookmarked: boolean
  practiceRecord?: PracticeRecord
  onToggleBookmark: (uid: string) => void
  onAnswerPractice: (uid: string, selected: string, isCorrect: boolean) => void
  onFilterByTopic: (subjectSlug: string, topicId: string) => void
  onFilterByExam: (examSlug: string) => void
  onInspectCluster?: (clusterId: string) => void
}

export const QuestionCard = memo(function QuestionCard({
  q,
  displayIndex,
  mode,
  subjectNameBn,
  globalShowAnswers,
  isBookmarked,
  practiceRecord,
  onToggleBookmark,
  onAnswerPractice,
  onFilterByTopic,
  onFilterByExam,
  onInspectCluster,
}: QuestionCardProps) {
  const hasShortcut = Boolean(q.shortcutTechnique)
  const [localReveal, setLocalReveal] = useState(false)
  const [showExp, setShowExp] = useState(false)
  const [expTab, setExpTab] = useState<'detail' | 'shortcut'>(hasShortcut ? 'shortcut' : 'detail')
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null)

  useEffect(() => {
    if (!lightboxSrc) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxSrc(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightboxSrc])

  const answerVisible =
    mode === 'read' ? globalShowAnswers || localReveal : Boolean(practiceRecord)
  const explanationVisible = showExp || (mode === 'practice' && Boolean(practiceRecord))

  const handleOptionClick = (label: string) => {
    if (mode !== 'practice') return
    if (practiceRecord) return
    const isCorrect =
      q.correctOptions.length > 0
        ? q.correctOptions.includes(label)
        : label === q.correctOption
    onAnswerPractice(q.uid, label, isCorrect)
    setShowExp(true)
  }

  return (
    <article className="editorial-card rounded-2xl p-4 sm:p-5 transition-shadow hover:shadow-md">
      {/* Top Meta Bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-xs font-bold text-[var(--ink-muted)]">
            #{displayIndex}
          </span>
          <button
            type="button"
            onClick={() => onFilterByExam(q.examSlug)}
            className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
              q.isSpecial
                ? 'bg-amber-100 text-amber-900 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-200'
                : 'bg-teal-900/10 text-teal-900 hover:bg-teal-900/20 dark:bg-teal-400/15 dark:text-teal-200'
            }`}
            title="এই বিসিএস-এর সব প্রশ্ন দেখুন"
          >
            {q.examName} {q.examYear ? `· ${q.examYear}` : ''} · Q{q.qNum}
          </button>

          <button
            type="button"
            onClick={() => onFilterByTopic(q.subjectSlug, q.topicId)}
            className="rounded-md bg-[var(--paper-recessed)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-teal-800 dark:hover:text-teal-300"
            title={`${subjectNameBn} → ${q.chapter}`}
          >
            {subjectNameBn}
            {q.chapter ? ` · ${q.chapter}` : ''}
          </button>

          {q.clusterSize >= 2 && q.clusterId && (
            <button
              type="button"
              onClick={() => onInspectCluster?.(q.clusterId!)}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-100/90 px-2 py-0.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200"
              title={`রিপিট হয়েছে: ${q.repeatEditions.map((n) => `${n}th`).join(', ')}`}
            >
              <Repeat className="h-3 w-3" />
              <span>রিপিট {q.clusterSize}×</span>
            </button>
          )}

          {q.tier52 === 1 && (
            <span
              className="inline-flex items-center gap-1 rounded-md bg-orange-100/90 px-2 py-0.5 text-[11px] font-semibold text-orange-900 dark:bg-orange-500/20 dark:text-orange-200"
              title="৫২তম বিসিএস প্রেডিকশন: Tier-1 Must Master টপিক"
            >
              <Sparkles className="h-3 w-3" />
              52nd Tier-1
            </span>
          )}

          {hasShortcut && (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100/90 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
              <Zap className="h-3 w-3" />
              শর্টকাট আছে
            </span>
          )}
        </div>

        {/* Bookmark & Reveal Controls */}
        <div className="flex items-center gap-1.5">
          {mode === 'read' && !globalShowAnswers && (
            <button
              type="button"
              onClick={() => setLocalReveal((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--paper-border)] px-2 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)]"
            >
              {localReveal ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              {localReveal ? 'উত্তর লুকান' : 'উত্তর দেখুন'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleBookmark(q.uid)}
            className={`rounded-lg p-1.5 transition-colors ${
              isBookmarked
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                : 'text-[var(--ink-muted)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]'
            }`}
            aria-label="Bookmark question"
            title={isBookmarked ? 'Remove bookmark' : 'Bookmark for revision'}
          >
            <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Question Stem */}
      <div className="mb-3.5 text-[16px] sm:text-[17px] font-semibold leading-relaxed text-[var(--ink-primary)]">
        <MathText text={q.question} />
      </div>

      {/* Question Images */}
      {q.qImages.length > 0 && (
        <div className="mb-3.5 flex flex-wrap gap-2.5">
          {q.qImages.map((src, i) => (
            <button
              key={`${q.uid}-qimg-${i}-${src}`}
              type="button"
              onClick={() => setLightboxSrc(src)}
              className="group relative overflow-hidden rounded-xl border border-[var(--paper-border)] bg-white p-1.5"
            >
              <DiagramImage
                rawSrc={src}
                alt={`Question diagram ${i + 1}`}
                loading="lazy"
                className="max-h-52 w-auto object-contain rounded-lg"
              />
              <span className="absolute bottom-2 right-2 rounded-md bg-black/65 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100">
                <ZoomIn className="h-3.5 w-3.5" />
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Options Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {q.options.map((opt) => {
          const isCorrectOpt =
            q.correctOptions.length > 0
              ? q.correctOptions.includes(opt.label)
              : opt.label === q.correctOption
          const isPicked = practiceRecord?.selected === opt.label

          let style =
            'border-[var(--paper-border)] bg-[var(--paper-bg)]/60 text-[var(--ink-primary)]'
          if (mode === 'practice' && !practiceRecord) {
            style += ' cursor-pointer hover:border-teal-600/70 hover:bg-teal-50/40 dark:hover:bg-teal-950/30'
          }
          if (answerVisible && isCorrectOpt) {
            style =
              'border-emerald-600 bg-emerald-50/90 text-emerald-950 font-semibold dark:border-emerald-500/80 dark:bg-emerald-950/40 dark:text-emerald-100'
          } else if (mode === 'practice' && isPicked && !isCorrectOpt) {
            style =
              'border-rose-500 bg-rose-50/90 text-rose-950 dark:border-rose-500/80 dark:bg-rose-950/40 dark:text-rose-100'
          }

          return (
            <button
              key={opt.label}
              type="button"
              disabled={mode === 'read' || Boolean(practiceRecord)}
              onClick={() => handleOptionClick(opt.label)}
              className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left text-[14.5px] leading-snug transition-all ${style}`}
            >
              <span
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                  answerVisible && isCorrectOpt
                    ? 'bg-emerald-600 text-white'
                    : mode === 'practice' && isPicked && !isCorrectOpt
                      ? 'bg-rose-600 text-white'
                      : 'bg-[var(--paper-recessed)] text-[var(--ink-secondary)]'
                }`}
              >
                {opt.label}
              </span>
              <span className="flex-1 min-w-0">
                <MathText text={opt.text} />
              </span>
              {answerVisible && isCorrectOpt && (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              )}
              {mode === 'practice' && isPicked && !isCorrectOpt && (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              )}
            </button>
          )
        })}
      </div>

      {/* Action Footer */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--paper-border)] pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowExp((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--paper-recessed)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-teal-900/10 hover:text-teal-900 dark:hover:text-teal-200"
          >
            <BookOpen className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
            <span>
              {explanationVisible
                ? 'ব্যাখ্যা লুকান'
                : hasShortcut
                  ? 'ব্যাখ্যা ও শর্টকাট দেখুন'
                  : 'বিস্তারিত ব্যাখ্যা দেখুন'}
            </span>
            {explanationVisible ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {hasShortcut && !explanationVisible && (
            <button
              type="button"
              onClick={() => {
                setExpTab('shortcut')
                setShowExp(true)
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/70 bg-amber-50/80 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-200"
            >
              <Zap className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              শর্টকাট ট্রিক
            </button>
          )}
        </div>

        {answerVisible && (
          <div className="text-xs font-medium text-[var(--ink-muted)]">
            সঠিক উত্তর:{' '}
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
              {q.correctOptions.length > 1 ? q.correctOptions.join(', ') : q.correctOption}
            </span>
          </div>
        )}
      </div>

      {/* Expandable Explanation & Math Shortcut Panel */}
      {explanationVisible && (
        <div className="mt-3 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)]/55 p-3.5 sm:p-4">
          {/* Tabs when Math Shortcut exists */}
          {hasShortcut && (
            <div className="mb-3 flex items-center gap-1.5 border-b border-[var(--paper-border)] pb-2.5">
              <button
                type="button"
                onClick={() => setExpTab('shortcut')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  expTab === 'shortcut'
                    ? 'bg-amber-500 text-white shadow-sm'
                    : 'bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                শর্টকাট টেকনিক ও সূত্র
              </button>
              <button
                type="button"
                onClick={() => setExpTab('detail')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  expTab === 'detail'
                    ? 'bg-teal-800 text-white shadow-sm dark:bg-teal-600'
                    : 'bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                ধাপে ধাপে বিস্তারিত সমাধান
              </button>
            </div>
          )}

          {/* Shortcut Tab */}
          {hasShortcut && expTab === 'shortcut' ? (
            <div className="space-y-3">
              {q.shortcutFormula && (
                <div className="shortcut-box rounded-xl px-3.5 py-2.5">
                  <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    মূল সূত্র / শর্টকাট ফর্মুলা
                  </div>
                  <div className="text-[14.5px] font-semibold text-[var(--ink-primary)]">
                    <MathText text={q.shortcutFormula} />
                  </div>
                </div>
              )}

              <div className="text-[14.5px] leading-relaxed text-[var(--ink-primary)]">
                <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                  <Zap className="h-3.5 w-3.5" />
                  দ্রুত সমাধানের কৌশল (Exam-Hall Shortcut):
                </div>
                <MathText text={q.shortcutTechnique} />
              </div>

              {q.timeSaveTip && (
                <div className="flex items-start gap-2 rounded-lg bg-[var(--paper-card)] px-3 py-2 text-xs text-[var(--ink-secondary)] border border-[var(--paper-border)]">
                  <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                  <span>
                    <strong className="text-[var(--ink-primary)]">সময় বাঁচানোর টিপস: </strong>
                    <MathText text={q.timeSaveTip} />
                  </span>
                </div>
              )}
            </div>
          ) : (
            /* Detailed Explanation Tab */
            <div className="space-y-3">
              <div className="text-[14.5px] leading-relaxed text-[var(--ink-primary)]">
                {q.explanation ? (
                  <MathText text={q.explanation} />
                ) : (
                  <span className="italic text-[var(--ink-muted)]">
                    বিস্তারিত ব্যাখ্যা লোড হচ্ছে...
                  </span>
                )}
              </div>

              {q.eImages.length > 0 && (
                <div className="flex flex-wrap gap-2.5 pt-1">
                  {q.eImages.map((src, i) => (
                    <button
                      key={`${q.uid}-eimg-${i}-${src}`}
                      type="button"
                      onClick={() => setLightboxSrc(src)}
                      className="group relative overflow-hidden rounded-xl border border-[var(--paper-border)] bg-white p-1.5"
                    >
                      <DiagramImage
                        rawSrc={src}
                        alt={`Explanation diagram ${i + 1}`}
                        loading="lazy"
                        className="max-h-56 w-auto object-contain rounded-lg"
                      />
                      <span className="absolute bottom-2 right-2 rounded-md bg-black/65 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100">
                        <ZoomIn className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {q.originalExplanation && (
                <details className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-card)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
                  <summary className="cursor-pointer font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)]">
                    মূল প্রশ্নব্যাংকের নোট দেখুন
                  </summary>
                  <div className="mt-2 leading-relaxed">
                    <MathText text={q.originalExplanation} />
                  </div>
                </details>
              )}
            </div>
          )}

          {/* Repeat Siblings Strip */}
          {q.siblings.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--paper-border)] pt-2.5 text-xs">
              <span className="font-semibold text-[var(--ink-muted)]">
                একই কনসেপ্ট আরও এসেছে:
              </span>
              {q.siblings.map((sb) => (
                <button
                  key={sb.uid}
                  type="button"
                  onClick={() => onFilterByExam(sb.examSlug)}
                  className="rounded-md border border-[var(--paper-border)] bg-[var(--paper-card)] px-2 py-0.5 font-mono text-[11px] font-medium text-teal-800 hover:border-teal-600 dark:text-teal-300"
                >
                  {sb.examName} (Q{sb.qNum})
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Lightbox Modal for Diagrams */}
      {lightboxSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setLightboxSrc(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Enlarged diagram"
        >
          <div className="relative max-h-[90vh] max-w-4xl rounded-2xl bg-white p-3 shadow-2xl">
            <button
              type="button"
              onClick={() => setLightboxSrc(null)}
              className="absolute -right-3 -top-3 rounded-full bg-stone-900 p-1.5 text-white shadow-lg hover:bg-stone-700"
            >
              <X className="h-4 w-4" />
            </button>
            <DiagramImage
              key={lightboxSrc}
              rawSrc={lightboxSrc}
              alt="Enlarged diagram"
              className="max-h-[82vh] w-auto object-contain rounded-lg"
            />
          </div>
        </div>
      )}
    </article>
  )
})
