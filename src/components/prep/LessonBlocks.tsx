import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flame,
  Globe,
  HelpCircle,
  History,
  Info,
  Library,
  Lightbulb,
  MoveHorizontal,
  PlayCircle,
  Repeat,
  Sparkles,
  Table2,
  Timer,
  XCircle,
  Zap,
} from 'lucide-react'
import type { BCSQuestion } from '../../types/question'
import type {
  PrepConceptBlock,
  PrepMnemonicCard,
  PrepNctbExcerpt,
  PrepResourceLink,
  PrepShortcutCard,
  PrepTable,
  PrepTimelineItem,
  PrepTopicIndexItem,
  PrepTopicLesson,
  PrepTrapAlert,
} from '../../types/prep'
import { toBnNum, type SubjectTheme } from '../../lib/prepThemes'
import { MathText } from '../MathText'

function formatRepeatPct(rate: number): number {
  if (!Number.isFinite(rate) || rate <= 0) return 0
  return Math.round(rate <= 1 ? rate * 100 : rate)
}

function formatPredictedMarks(marks: number): string {
  if (!Number.isFinite(marks) || marks <= 0) return '০'
  const rounded = Math.round(marks * 10) / 10
  return toBnNum(Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1))
}

function isSafeExternalUrl(url?: string): url is string {
  if (!url) return false
  return /^https?:\/\//i.test(url.trim())
}

/* -------------------------------------------------------------------------- */
/* 1. ExamBriefBanner                                                         */
/* -------------------------------------------------------------------------- */

export interface ExamBriefBannerProps {
  lesson: PrepTopicLesson
  topicIndex: PrepTopicIndexItem
  theme: SubjectTheme
}

export function ExamBriefBanner({
  lesson,
  topicIndex,
  theme,
}: ExamBriefBannerProps) {
  const repeatPct = formatRepeatPct(topicIndex.repeatRate)

  return (
    <section
      aria-label="পরীক্ষার সারসংক্ষেপ ও হাই-ইয়েল্ড পয়েন্ট"
      className={`editorial-card rounded-2xl overflow-hidden ${theme.heroGradient}`}
    >
      <div className={`h-1.5 w-full ${theme.accentBar}`} />

      <div className="p-4 sm:p-5 space-y-4">
        {/* Top Exam Yield Badges */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {topicIndex.tier52 === 1 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-1 text-[11px] sm:text-xs font-bold text-orange-900 dark:bg-orange-500/20 dark:text-orange-200">
              <Flame className="h-3.5 w-3.5 shrink-0" />
              ৫২তম Tier-1 (অত্যন্ত গুরুত্বপূর্ণ)
            </span>
          )}
          {topicIndex.tier52 === 2 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] sm:text-xs font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              ৫২তম Tier-2 (গুরুত্বপূর্ণ)
            </span>
          )}

          <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] sm:text-xs font-semibold ${theme.badge}`}>
            সম্ভাব্য নম্বর: ~{formatPredictedMarks(topicIndex.predicted52Marks)}
          </span>

          {repeatPct > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Repeat className="h-3 w-3 shrink-0" />
              রিপিট হার: {toBnNum(repeatPct)}%
            </span>
          )}

          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--paper-border)] bg-[var(--paper-card)]/90 px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-[var(--ink-secondary)]">
            বিগত বিসিএস: {toBnNum(topicIndex.pastQuestionCount)}টি
          </span>

          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--paper-border)] bg-[var(--paper-card)]/90 px-2.5 py-1 text-[11px] sm:text-xs font-medium text-[var(--ink-secondary)]">
            <Clock className="h-3 w-3 shrink-0" />
            ~{toBnNum(lesson.estimatedMinutes)} মিনিট
          </span>
        </div>

        {/* Overview */}
        {lesson.overview && (
          <div className="space-y-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              টপিক পরিচিতি ও পরীক্ষার গুরুত্ব
            </h2>
            <p className="text-sm sm:text-[15px] leading-relaxed text-[var(--ink-primary)]">
              <MathText text={lesson.overview} />
            </p>
          </div>
        )}

        {/* High-Yield Pill Checklist */}
        {lesson.highYieldPoints.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
              <Sparkles className={`h-3.5 w-3.5 shrink-0 ${theme.textAccent}`} />
              <span>হাই-ইয়েল্ড চেকলিস্ট (পরীক্ষার আগে অবশ্যই ঝালাই করুন)</span>
            </div>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {lesson.highYieldPoints.map((point, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)]/90 px-3 py-2 text-xs sm:text-sm leading-snug text-[var(--ink-primary)]"
                >
                  <CheckCircle2 className={`mt-0.5 h-4 w-4 shrink-0 ${theme.textAccent}`} />
                  <span className="min-w-0 break-words">
                    <MathText text={point} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/* 2. ConceptAccordionList                                                    */
/* -------------------------------------------------------------------------- */

export interface ConceptAccordionListProps {
  concepts: PrepConceptBlock[]
  theme: SubjectTheme
}

function getInitialOpenConceptIds(concepts: PrepConceptBlock[]): Set<string> {
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768
  if (isMobile) {
    return new Set(concepts.slice(0, 2).map((c) => c.id))
  }
  return new Set(concepts.map((c) => c.id))
}

export function ConceptAccordionList({
  concepts,
  theme,
}: ConceptAccordionListProps) {
  const [openIds, setOpenIds] = useState<Set<string>>(() =>
    getInitialOpenConceptIds(concepts)
  )

  useEffect(() => {
    setOpenIds(getInitialOpenConceptIds(concepts))
  }, [concepts])

  if (concepts.length === 0) return null

  const allOpen = concepts.every((c) => openIds.has(c.id))

  const toggleAll = () => {
    if (allOpen) {
      setOpenIds(new Set())
    } else {
      setOpenIds(new Set(concepts.map((c) => c.id)))
    }
  }

  const toggleOne = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <section aria-label="মূল ধারণা ও বিশ্লেষণ" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${theme.iconBg}`}>
            <BookOpen className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-[var(--ink-primary)]">
              মূল ধারণা ও বিশ্লেষণ
            </h2>
          </div>
          <span className="rounded-full bg-[var(--paper-recessed)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--ink-secondary)]">
            {toBnNum(concepts.length)}টি
          </span>
        </div>

        <button
          type="button"
          onClick={toggleAll}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] px-3 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]"
        >
          {allOpen ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              <span>সব বন্ধ করুন</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              <span>সব খুলুন</span>
            </>
          )}
        </button>
      </div>

      <div className="space-y-3">
        {concepts.map((concept, idx) => {
          const isOpen = openIds.has(concept.id)
          const stepNum = toBnNum(String(idx + 1).padStart(2, '0'))

          return (
            <article
              key={concept.id}
              className={`editorial-card rounded-2xl border-l-4 ${theme.accentStripe} overflow-hidden`}
            >
              <button
                type="button"
                onClick={() => toggleOne(concept.id)}
                aria-expanded={isOpen}
                className="flex w-full min-h-[54px] items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--paper-recessed)]/45"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${theme.iconBg}`}
                  >
                    {stepNum}
                  </span>
                  <h3 className="text-sm sm:text-base font-bold leading-snug text-[var(--ink-primary)] break-words">
                    <MathText text={concept.title} />
                  </h3>
                </div>

                <span className="shrink-0 rounded-lg p-1 text-[var(--ink-muted)]">
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </span>
              </button>

              {isOpen && (
                <div className="space-y-3 border-t border-[var(--paper-border)] px-4 pb-4 pt-3.5">
                  {concept.summary && (
                    <p className="text-sm sm:text-[15px] leading-relaxed text-[var(--ink-primary)]">
                      <MathText text={concept.summary} />
                    </p>
                  )}

                  {concept.bullets.length > 0 && (
                    <ul className="space-y-2">
                      {concept.bullets.map((bullet, bIdx) => (
                        <li
                          key={bIdx}
                          className="flex items-start gap-2.5 text-sm leading-relaxed text-[var(--ink-primary)]"
                        >
                          <span
                            className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${theme.accentBar}`}
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1 break-words">
                            <MathText text={bullet} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {concept.highlight && (
                    <div className={`rounded-xl border px-3.5 py-2.5 ${theme.softSurface}`}>
                      <div className={`mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${theme.textAccent}`}>
                        <Sparkles className="h-3.5 w-3.5 shrink-0" />
                        <span>বিশেষভাবে মনে রাখুন</span>
                      </div>
                      <p className="text-xs sm:text-sm font-medium leading-relaxed text-[var(--ink-primary)]">
                        <MathText text={concept.highlight} />
                      </p>
                    </div>
                  )}

                  {concept.examTip && (
                    <div className="shortcut-box rounded-xl px-3.5 py-2.5">
                      <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold text-amber-900 dark:text-amber-200">
                        <Lightbulb className="h-3.5 w-3.5 shrink-0" />
                        <span>বিসিএস পরীক্ষার টিপস</span>
                      </div>
                      <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-primary)]">
                        <MathText text={concept.examTip} />
                      </p>
                    </div>
                  )}
                </div>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/* 3. ComparisonTableCard                                                     */
/* -------------------------------------------------------------------------- */

export interface ComparisonTableCardProps {
  table: PrepTable
  theme: SubjectTheme
}

export function ComparisonTableCard({
  table,
  theme,
}: ComparisonTableCardProps) {
  if (!table.headers.length && !table.rows.length) return null
  const isWide = table.headers.length >= 3

  return (
    <section className="editorial-card rounded-2xl overflow-hidden max-w-full">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--paper-border)] px-4 py-3.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${theme.iconBg}`}>
            <Table2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold leading-snug text-[var(--ink-primary)]">
              <MathText text={table.title} />
            </h3>
            {table.subtitle && (
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                <MathText text={table.subtitle} />
              </p>
            )}
          </div>
        </div>

        {isWide && (
          <span className="sm:hidden inline-flex items-center gap-1 rounded-full bg-[var(--paper-recessed)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ink-muted)]">
            <MoveHorizontal className="h-3 w-3" />
            ডানে সোয়াইপ করুন
          </span>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs sm:text-sm">
          <thead>
            <tr className={`border-b border-[var(--paper-border)] ${theme.softSurface}`}>
              {table.headers.map((header, idx) => (
                <th
                  key={idx}
                  scope="col"
                  className={`px-3.5 py-2.5 font-bold text-[var(--ink-primary)] whitespace-nowrap ${
                    idx === 0
                      ? 'sticky left-0 z-10 bg-[var(--paper-recessed)] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]'
                      : ''
                  }`}
                >
                  <MathText text={header} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--paper-border)]">
            {table.rows.map((row, rIdx) => {
              const isStriped = rIdx % 2 === 1
              return (
                <tr
                  key={rIdx}
                  className={
                    isStriped
                      ? 'bg-[var(--paper-recessed)]/45'
                      : 'bg-[var(--paper-card)]'
                  }
                >
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-3.5 py-2.5 align-top leading-relaxed text-[var(--ink-primary)] min-w-[115px] ${
                        cIdx === 0
                          ? `sticky left-0 z-10 font-semibold shadow-[2px_0_4px_-2px_rgba(0,0,0,0.07)] ${
                              isStriped
                                ? 'bg-[var(--paper-recessed)]'
                                : 'bg-[var(--paper-card)]'
                            }`
                          : ''
                      }`}
                    >
                      <MathText text={cell} />
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/* 4. VisualTimelineCard                                                      */
/* -------------------------------------------------------------------------- */

export interface VisualTimelineCardProps {
  items: PrepTimelineItem[]
  title?: string
  theme: SubjectTheme
}

export function VisualTimelineCard({
  items,
  title = 'কালক্রম ও গুরুত্বপূর্ণ মাইলফলক',
  theme,
}: VisualTimelineCardProps) {
  if (items.length === 0) return null

  return (
    <section
      aria-label={title}
      className="editorial-card rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${theme.iconBg}`}>
            <History className="h-4 w-4" />
          </div>
          <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-[var(--ink-primary)]">
            {title}
          </h3>
        </div>
        <span className="rounded-full bg-[var(--paper-recessed)] px-2.5 py-0.5 font-mono text-xs font-bold text-[var(--ink-secondary)]">
          {toBnNum(items.length)}টি ধাপ
        </span>
      </div>

      <ol className="relative ml-2.5 border-l-2 border-[var(--paper-border)] pl-5 space-y-4">
        {items.map((item, idx) => (
          <li key={`${item.period}-${idx}`} className="relative">
            {/* Milestone Dot */}
            <span
              className={`absolute -left-[27px] top-1.5 h-3 w-3 rounded-full ring-4 ring-[var(--paper-card)] ${theme.accentBar}`}
              aria-hidden="true"
            />

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${theme.badge}`}
                >
                  <MathText text={item.period} />
                </span>
                {item.tag && (
                  <span className="rounded-md bg-[var(--paper-recessed)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
                    {item.tag}
                  </span>
                )}
              </div>

              <h4 className="text-sm sm:text-[15px] font-bold text-[var(--ink-primary)]">
                <MathText text={item.title} />
              </h4>
              <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-secondary)]">
                <MathText text={item.detail} />
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/* 5. ShortcutFormulaGrid                                                     */
/* -------------------------------------------------------------------------- */

export interface ShortcutFormulaGridProps {
  shortcuts: PrepShortcutCard[]
  pastQuestions?: BCSQuestion[]
  theme: SubjectTheme
}

export function ShortcutFormulaGrid({
  shortcuts,
  pastQuestions = [],
  theme,
}: ShortcutFormulaGridProps) {
  const pastShortcuts = useMemo(
    () =>
      pastQuestions.filter(
        (q) =>
          Boolean(q.shortcutTechnique?.trim()) ||
          Boolean(q.shortcutFormula?.trim())
      ),
    [pastQuestions]
  )

  const [pastOpen, setPastOpen] = useState(false)

  if (shortcuts.length === 0 && pastShortcuts.length === 0) return null

  return (
    <section aria-label="শর্টকাট ও সূত্র" className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
            <Zap className="h-4 w-4" />
          </div>
          <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-[var(--ink-primary)]">
            শর্টকাট ও সূত্র
          </h2>
          <span className="rounded-full bg-amber-100 px-2 py-0.5 font-mono text-xs font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
            {toBnNum(shortcuts.length)}টি
          </span>
        </div>
      </div>

      {shortcuts.length > 0 && (
        <div
          className={`grid grid-cols-1 gap-3.5 ${
            shortcuts.length > 1 ? 'md:grid-cols-2' : ''
          }`}
        >
          {shortcuts.map((card) => (
            <article
              key={card.id}
              className="shortcut-box flex flex-col gap-3 rounded-2xl p-4 sm:p-5"
            >
              {/* Title + Time Saved */}
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm sm:text-[15px] font-extrabold leading-snug text-amber-950 dark:text-amber-100">
                  <MathText text={card.title} />
                </h3>
                {card.timeSaveSec && card.timeSaveSec > 0 && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-200/80 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-950 dark:bg-amber-500/25 dark:text-amber-200">
                    <Timer className="h-3 w-3" />
                    {toBnNum(card.timeSaveSec)} সে. সাশ্রয়
                  </span>
                )}
              </div>

              {/* Track 1: Formula */}
              {card.formula && (
                <div className="rounded-xl border border-amber-300/70 bg-white/90 px-3.5 py-2.5 dark:border-amber-500/30 dark:bg-black/30 overflow-x-auto">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    সূত্র (Formula)
                  </div>
                  <div className="text-sm sm:text-[15px] font-semibold text-[var(--ink-primary)]">
                    <MathText text={card.formula} />
                  </div>
                </div>
              )}

              {/* Track 2: 15-Second Shortcut */}
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-amber-900 dark:text-amber-300">
                  ১৫-সেকেন্ডের শর্টকাট কৌশল
                </div>
                <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-primary)]">
                  <MathText text={card.technique} />
                </p>
              </div>

              {/* Track 3: Worked Example */}
              {card.example && (
                <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)]/90 px-3 py-2.5">
                  <div className="mb-1 text-[11px] font-bold text-[var(--ink-secondary)]">
                    উদাহরণ
                  </div>
                  <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-primary)]">
                    <MathText text={card.example} />
                  </p>
                </div>
              )}

              {/* Track 4: Edge Case / Warning */}
              {card.whenItBreaks && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200/90 bg-rose-50/90 px-3 py-2 text-xs leading-relaxed text-rose-950 dark:border-rose-500/30 dark:bg-rose-950/35 dark:text-rose-100">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                  <div className="min-w-0">
                    <span className="font-bold">ব্যতিক্রম / সতর্কতা: </span>
                    <MathText text={card.whenItBreaks} />
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Auto-pulled Verified Past BCS Shortcuts */}
      {pastShortcuts.length > 0 && (
        <div className="editorial-card rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setPastOpen((v) => !v)}
            aria-expanded={pastOpen}
            className="flex w-full min-h-[54px] items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[var(--paper-recessed)]/50"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${theme.iconBg}`}>
                <Zap className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm sm:text-[15px] font-bold text-[var(--ink-primary)]">
                    বিগত বিসিএস থেকে বাছাইকৃত শর্টকাট
                  </span>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                    {toBnNum(pastShortcuts.length)}টি প্রশ্ন
                  </span>
                </div>
                <p className="text-xs text-[var(--ink-secondary)]">
                  ১০ম–৫১তম বিসিএস-এর প্রকৃত প্রশ্ন ও পরীক্ষিত শর্টকাট সমাধান
                </p>
              </div>
            </div>

            <span className="shrink-0 rounded-lg p-1 text-[var(--ink-muted)]">
              {pastOpen ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          </button>

          {pastOpen && (
            <div className="divide-y divide-[var(--paper-border)] border-t border-[var(--paper-border)]">
              {pastShortcuts.map((q) => (
                <div key={q.uid} className="space-y-2.5 p-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-teal-900/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-teal-900 dark:bg-teal-400/15 dark:text-teal-200">
                      {q.examName} · Q{toBnNum(q.qNum)}
                    </span>
                    {q.timeSaveTip && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-100/90 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                        <Timer className="h-3 w-3" />
                        {q.timeSaveTip}
                      </span>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm font-semibold leading-relaxed text-[var(--ink-primary)]">
                    <MathText text={q.question} />
                  </p>

                  {q.shortcutFormula && (
                    <div className="rounded-lg border border-amber-300/60 bg-amber-50/70 px-3 py-2 text-xs sm:text-sm dark:border-amber-500/30 dark:bg-amber-950/25 overflow-x-auto">
                      <MathText text={q.shortcutFormula} />
                    </div>
                  )}

                  {q.shortcutTechnique && (
                    <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-secondary)]">
                      <strong className="text-amber-800 dark:text-amber-300">শর্টকাট: </strong>
                      <MathText text={q.shortcutTechnique} />
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/* 6. MnemonicGrid                                                            */
/* -------------------------------------------------------------------------- */

export interface MnemonicGridProps {
  mnemonics: PrepMnemonicCard[]
}

export function MnemonicGrid({ mnemonics }: MnemonicGridProps) {
  if (mnemonics.length === 0) return null

  return (
    <section aria-label="মনে রাখার ছন্দ ও কৌশল" className="space-y-3.5">
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
          <Sparkles className="h-4 w-4" />
        </div>
        <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-[var(--ink-primary)]">
          মনে রাখার ছন্দ ও কৌশল
        </h2>
        <span className="rounded-full bg-violet-100 px-2 py-0.5 font-mono text-xs font-bold text-violet-900 dark:bg-violet-500/20 dark:text-violet-200">
          {toBnNum(mnemonics.length)}টি
        </span>
      </div>

      <div
        className={`grid grid-cols-1 gap-3.5 ${
          mnemonics.length > 1 ? 'md:grid-cols-2' : ''
        }`}
      >
        {mnemonics.map((item) => (
          <article
            key={item.id}
            className="prep-mnemonic-box flex flex-col gap-3 rounded-2xl p-4 sm:p-5"
          >
            <h3 className="text-sm sm:text-[15px] font-extrabold leading-snug text-violet-950 dark:text-violet-100">
              <MathText text={item.title} />
            </h3>

            {/* Highlighted Cue / Rhyme Banner */}
            <div className="rounded-xl border border-violet-300/80 bg-violet-600/10 px-3.5 py-3 dark:border-violet-400/35 dark:bg-violet-400/15">
              <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                ছন্দ / Acronym
              </div>
              <div className="text-base sm:text-lg font-extrabold leading-snug text-violet-900 dark:text-violet-100 break-words">
                <MathText text={item.cue} />
              </div>
            </div>

            {/* Decoding Breakdown */}
            {item.decoding.length > 0 && (
              <ul className="space-y-1.5">
                {item.decoding.map((line, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs sm:text-sm leading-relaxed text-[var(--ink-primary)]"
                  >
                    <span
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-600 dark:bg-violet-400"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 break-words">
                      <MathText text={line} />
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {/* Usage Note */}
            {item.usageNote && (
              <div className="mt-auto flex items-start gap-1.5 border-t border-violet-300/50 pt-2.5 text-xs text-violet-900/90 dark:border-violet-400/25 dark:text-violet-200/90">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="leading-relaxed">
                  <MathText text={item.usageNote} />
                </span>
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/* 7. TrapAlertGrid                                                           */
/* -------------------------------------------------------------------------- */

export interface TrapAlertGridProps {
  traps: PrepTrapAlert[]
}

export function TrapAlertGrid({ traps }: TrapAlertGridProps) {
  if (traps.length === 0) return null

  return (
    <section aria-label="ভুল করবেন না (Trap Alerts)" className="space-y-3.5">
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
          <AlertTriangle className="h-4 w-4" />
        </div>
        <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-[var(--ink-primary)]">
          ভুল করবেন না (BPSC Trap Alert)
        </h2>
        <span className="rounded-full bg-rose-100 px-2 py-0.5 font-mono text-xs font-bold text-rose-900 dark:bg-rose-500/20 dark:text-rose-200">
          {toBnNum(traps.length)}টি
        </span>
      </div>

      <div className="space-y-3.5">
        {traps.map((trap) => (
          <article
            key={trap.id}
            className="prep-trap-box rounded-2xl p-4 sm:p-5 space-y-3"
          >
            <h3 className="text-sm sm:text-[15px] font-extrabold leading-snug text-rose-950 dark:text-rose-100">
              <MathText text={trap.title} />
            </h3>

            {/* Side-by-side Avoid vs BPSC Correct */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl border border-rose-300/80 bg-rose-100/75 p-3 dark:border-rose-500/35 dark:bg-rose-950/45">
                <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-rose-800 dark:text-rose-300">
                  <XCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>ভুল ধারণা (Avoid)</span>
                </div>
                <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-primary)]">
                  <MathText text={trap.commonMistake} />
                </p>
              </div>

              <div className="rounded-xl border border-emerald-300/80 bg-emerald-50/95 p-3 dark:border-emerald-500/35 dark:bg-emerald-950/40">
                <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>সঠিক তথ্য (BPSC Correct)</span>
                </div>
                <p className="text-xs sm:text-sm font-medium leading-relaxed text-[var(--ink-primary)]">
                  <MathText text={trap.correctFact} />
                </p>
              </div>
            </div>

            {trap.whyTricky && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200/70 bg-white/75 px-3 py-2 text-xs sm:text-sm leading-relaxed text-[var(--ink-secondary)] dark:border-rose-500/25 dark:bg-black/20">
                <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <div className="min-w-0">
                  <span className="font-bold text-[var(--ink-primary)]">কেন বিভ্রান্তিকর? </span>
                  <MathText text={trap.whyTricky} />
                </div>
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/* 8. NctbCitationList                                                        */
/* -------------------------------------------------------------------------- */

export interface NctbCitationListProps {
  excerpts: PrepNctbExcerpt[]
}

export function NctbCitationList({ excerpts }: NctbCitationListProps) {
  const [expandedIndices, setExpandedIndices] = useState<Set<number>>(() => new Set())

  if (excerpts.length === 0) return null

  const toggleExcerpt = (idx: number) => {
    setExpandedIndices((prev) => {
      const next = new Set(prev)
      if (next.has(idx)) next.delete(idx)
      else next.add(idx)
      return next
    })
  }

  return (
    <section aria-label="NCTB পাঠ্যবই সরাসরি তথ্য" className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
          <BookOpenCheck className="h-4 w-4" />
        </div>
        <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-[var(--ink-primary)]">
          NCTB পাঠ্যবই সরাসরি তথ্য
        </h2>
        <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-xs font-bold text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">
          {toBnNum(excerpts.length)}টি সূত্র
        </span>
      </div>

      <div className="space-y-3">
        {excerpts.map((item, idx) => {
          const isLong = item.excerpt.length > 460
          const isExpanded = expandedIndices.has(idx)
          const displayText =
            isLong && !isExpanded
              ? `${item.excerpt.slice(0, 440).trimEnd()}…`
              : item.excerpt

          return (
            <article
              key={`${item.bookTitle}-${item.chapter}-${idx}`}
              className="prep-nctb-box rounded-2xl p-4 sm:p-5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                {item.grade && (
                  <span className="rounded-md bg-emerald-700 px-2 py-0.5 text-white dark:bg-emerald-500 dark:text-slate-950">
                    {item.grade}
                  </span>
                )}
                {item.bookTitle && (
                  <span className="rounded-md border border-emerald-300/80 bg-white/85 px-2 py-0.5 text-emerald-950 dark:border-emerald-500/35 dark:bg-black/25 dark:text-emerald-100">
                    {item.bookTitle}
                  </span>
                )}
                {item.chapter && (
                  <span className="rounded-md bg-emerald-100/90 px-2 py-0.5 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">
                    {item.chapter}
                  </span>
                )}
                {item.pageRange && (
                  <span className="rounded-md bg-[var(--paper-card)]/85 px-2 py-0.5 font-mono text-[var(--ink-secondary)]">
                    পৃষ্ঠা: {toBnNum(item.pageRange)}
                  </span>
                )}
              </div>

              <blockquote className="border-l-2 border-emerald-600/75 pl-3.5 text-xs sm:text-sm leading-relaxed text-[var(--ink-primary)] dark:border-emerald-400/75">
                <MathText text={displayText} />
              </blockquote>

              {isLong && (
                <button
                  type="button"
                  onClick={() => toggleExcerpt(idx)}
                  className="text-xs font-bold text-emerald-800 hover:underline dark:text-emerald-300"
                >
                  {isExpanded ? 'সংক্ষিপ্ত করুন' : 'সম্পূর্ণ অংশ পড়ুন'}
                </button>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/* 9. ReferenceShelfCard                                                      */
/* -------------------------------------------------------------------------- */

export interface ReferenceShelfCardProps {
  resources: PrepResourceLink[]
  theme: SubjectTheme
}

const RESOURCE_META: Record<
  PrepResourceLink['kind'],
  { label: string; icon: typeof BookOpen; badgeClass: string }
> = {
  nctb: {
    label: 'NCTB পাঠ্যবই',
    icon: BookOpenCheck,
    badgeClass:
      'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200',
  },
  book: {
    label: 'রেফারেন্স বই',
    icon: BookMarked,
    badgeClass:
      'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200',
  },
  youtube: {
    label: 'YouTube',
    icon: PlayCircle,
    badgeClass:
      'bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-200',
  },
  web: {
    label: 'ওয়েব পোর্টাল',
    icon: Globe,
    badgeClass:
      'bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200',
  },
}

export function ReferenceShelfCard({
  resources,
  theme,
}: ReferenceShelfCardProps) {
  if (resources.length === 0) return null

  return (
    <section
      aria-label="সহায়ক বই ও রিসোর্স"
      className="editorial-card rounded-2xl p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${theme.iconBg}`}>
            <Library className="h-4 w-4" />
          </div>
          <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-[var(--ink-primary)]">
            সহায়ক বই ও রিসোর্স শেল্ফ
          </h2>
        </div>
        <span className="rounded-full bg-[var(--paper-recessed)] px-2.5 py-0.5 font-mono text-xs font-bold text-[var(--ink-secondary)]">
          {toBnNum(resources.length)}টি
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {resources.map((res, idx) => {
          const meta = RESOURCE_META[res.kind] ?? RESOURCE_META.web
          const KindIcon = meta.icon
          const hasLink = isSafeExternalUrl(res.url)

          const inner = (
            <div className="flex h-full items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                >
                  <KindIcon className="h-3 w-3 shrink-0" />
                  {meta.label}
                </span>
                <div className="text-sm font-bold leading-snug text-[var(--ink-primary)] break-words">
                  <MathText text={res.title} />
                </div>
                {res.subtitle && (
                  <p className="text-xs leading-relaxed text-[var(--ink-secondary)] break-words">
                    <MathText text={res.subtitle} />
                  </p>
                )}
              </div>

              {hasLink && (
                <ExternalLink className="mt-1 h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              )}
            </div>
          )

          if (hasLink) {
            return (
              <a
                key={`${res.kind}-${idx}`}
                href={res.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`group block min-h-[48px] rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)]/70 p-3.5 transition-colors hover:bg-[var(--paper-card)] ${theme.cardBorderHover}`}
              >
                {inner}
              </a>
            )
          }

          return (
            <div
              key={`${res.kind}-${idx}`}
              className="min-h-[48px] rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)]/55 p-3.5"
            >
              {inner}
            </div>
          )
        })}
      </div>
    </section>
  )
}
