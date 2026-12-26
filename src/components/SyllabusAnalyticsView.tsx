import { ArrowUpRight, Sparkles, Repeat, Zap, BookOpen, GraduationCap } from 'lucide-react'
import type { ArchiveMeta } from '../types/question'
import { SUBJECT_THEMES } from '../lib/prepThemes'

interface SyllabusAnalyticsViewProps {
  meta: ArchiveMeta
  onJumpToSubject: (subjectSlug: string) => void
  onJumpToTopic: (subjectSlug: string, topicId: string) => void
  onJumpToPrepTopic?: (subjectSlug: string, topicId: string) => void
}

export function SyllabusAnalyticsView({
  meta,
  onJumpToSubject,
  onJumpToTopic,
  onJumpToPrepTopic,
}: SyllabusAnalyticsViewProps) {
  const s = meta.stats

  return (
    <div className="space-y-6">
      {/* Top Overview KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="editorial-card rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-muted)]">
            <BookOpen className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            মোট বিসিএস প্রশ্ন
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[var(--ink-primary)]">
            {s.totalQuestions.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
            {s.totalExams} টি পরীক্ষা (১০ম–৫১তম)
          </div>
        </div>

        <div className="editorial-card rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-muted)]">
            <Zap className="h-4 w-4 text-amber-600" />
            গণিত ও মানসিক শর্টকাট
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-amber-700 dark:text-amber-400">
            {s.mathShortcutCount.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
            ধাপে ধাপে সমাধান + ফর্মুলা ও ট্রিক
          </div>
        </div>

        <div className="editorial-card rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-muted)]">
            <Repeat className="h-4 w-4 text-emerald-600" />
            রিপিট হওয়া প্রশ্ন
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            {s.repeatedQuestionsCount.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
            একাধিক বিসিএস-এ আসা কনসেপ্ট
          </div>
        </div>

        <div className="editorial-card rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-muted)]">
            <Sparkles className="h-4 w-4 text-orange-600" />
            ৫২তম Tier-1 প্রশ্ন
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-orange-700 dark:text-orange-400">
            {s.tier1QuestionsCount.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
            সর্বোচ্চ গুরুত্বের মাইক্রো-টপিক
          </div>
        </div>
      </div>

      {/* Subject-by-Subject Interactive Syllabus Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {meta.subjects.map((subj) => (
          <section key={subj.slug} className="editorial-card rounded-2xl p-4 sm:p-5">
            <div className="mb-3 flex items-start justify-between gap-2 border-b border-[var(--paper-border)] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-[15.5px] font-bold text-[var(--ink-primary)]">
                    {subj.nameBn}
                  </h3>
                  <span className="rounded-md bg-teal-900/10 px-2 py-0.5 font-mono text-[11px] font-bold text-teal-900 dark:bg-teal-400/15 dark:text-teal-200">
                    {subj.officialMarks} নম্বর
                  </span>
                </div>
                <p className="text-xs text-[var(--ink-muted)]">
                  {subj.nameEn} · মোট {subj.questionCount}টি বিগত প্রশ্ন · {subj.topics.length}টি টপিক
                </p>
              </div>
              <button
                type="button"
                onClick={() => onJumpToSubject(subj.slug)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--paper-recessed)] px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-800 hover:text-white transition-colors dark:text-teal-300"
              >
                সব পড়ুন
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-1.5">
              {subj.topics.map((tp) => {
                const barWidth = Math.min(100, Math.round((tp.questionCount / Math.max(subj.questionCount, 1)) * 220))
                const showPrepAction = Boolean(onJumpToPrepTopic && subj.isCore && SUBJECT_THEMES[subj.slug])
                return (
                  <div
                    key={tp.topicId}
                    className="group flex items-stretch gap-1.5 rounded-xl border border-transparent bg-[var(--paper-bg)]/70 transition-all hover:border-teal-600/50 hover:bg-[var(--paper-card)]"
                  >
                    <button
                      type="button"
                      onClick={() => onJumpToTopic(subj.slug, tp.topicId)}
                      className="flex-1 min-w-0 px-3 py-2 text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {tp.tier52 === 1 && (
                            <span className="shrink-0 rounded bg-orange-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-orange-800 dark:bg-orange-500/20 dark:text-orange-200">
                              T1
                            </span>
                          )}
                          <span className="truncate text-xs font-semibold text-[var(--ink-primary)] group-hover:text-teal-800 dark:group-hover:text-teal-300">
                            {tp.chapter}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 font-mono text-[11px]">
                          {tp.predicted52Marks > 0 && (
                            <span className="text-orange-700 dark:text-orange-300" title="৫২তম বিসিএস প্রেডিক্টেড প্রশ্ন">
                              52nd: ~{tp.predicted52Marks.toFixed(1)}
                            </span>
                          )}
                          <span className="font-bold text-[var(--ink-primary)]">
                            {tp.questionCount} Qs
                          </span>
                        </div>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--paper-recessed)]">
                          <div
                            className={`h-full rounded-full ${
                              tp.tier52 === 1 ? 'bg-teal-700 dark:bg-teal-400' : 'bg-stone-400 dark:bg-stone-500'
                            }`}
                            style={{ width: `${Math.max(6, barWidth)}%` }}
                          />
                        </div>
                        {tp.repeatRate > 0 && (
                          <span className="text-[10px] font-mono text-[var(--ink-muted)]">
                            Rep {Math.round(tp.repeatRate * 100)}%
                          </span>
                        )}
                      </div>
                    </button>

                    {showPrepAction && onJumpToPrepTopic && (
                      <button
                        type="button"
                        onClick={() => onJumpToPrepTopic(subj.slug, tp.topicId)}
                        title="এই টপিকের প্রস্তুতি লেসন খুলুন"
                        className="my-1.5 mr-1.5 inline-flex shrink-0 items-center gap-1 self-center rounded-lg border border-teal-700/25 bg-teal-900/5 px-2 py-1.5 text-[11px] font-bold text-teal-800 transition-colors hover:bg-teal-800 hover:text-white dark:border-teal-400/30 dark:bg-teal-400/10 dark:text-teal-300 dark:hover:bg-teal-500 dark:hover:text-slate-950"
                      >
                        <GraduationCap className="h-3.5 w-3.5 shrink-0" />
                        <span>প্রস্তুতি</span>
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
