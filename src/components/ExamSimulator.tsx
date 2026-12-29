import { useEffect, useMemo, useState } from 'react'
import {
  Timer,
  Play,
  Flag,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Award,
  AlertTriangle,
  Zap,
  BookOpen,
  ImageOff,
} from 'lucide-react'
import type { ArchiveMeta, BCSQuestion, ExamResultSummary } from '../types/question'
import {
  getFallbackBundledAssetUrl,
  resolveAssetUrl,
} from '../lib/offlineContentStore'
import { MathText } from './MathText'

function ExamDiagramImage({ rawSrc, alt }: { rawSrc: string; alt: string }) {
  const [currentSrc, setCurrentSrc] = useState(() => resolveAssetUrl(rawSrc))
  const [triedFallback, setTriedFallback] = useState(false)
  const [failed, setFailed] = useState(false)

  if (failed) {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-[var(--paper-border)] bg-[var(--paper-recessed)]/80 px-3 py-2 text-xs font-medium text-[var(--ink-muted)]">
        <ImageOff className="h-3.5 w-3.5 shrink-0" />
        <span>ছবিটি লোড করা যায়নি</span>
      </div>
    )
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      className="max-h-56 rounded-xl border border-[var(--paper-border)] bg-white p-1.5 object-contain"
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

interface ExamSimulatorProps {
  meta: ArchiveMeta
  allQuestions: BCSQuestion[]
  filteredQuestions: BCSQuestion[]
  subjectNameMap: Record<string, string>
  onAddMistakes: (uids: string[]) => void
}

type ExamSource = 'filtered' | 'official_exam' | 'math_sprint' | 'tier1_mock'
type ExamPhase = 'setup' | 'running' | 'result'

function formatMMSS(sec: number): string {
  const s = Math.max(0, sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
  }
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}

function shuffleCopy<T>(arr: T[]): T[] {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function ExamSimulator({
  meta,
  allQuestions,
  filteredQuestions,
  subjectNameMap,
  onAddMistakes,
}: ExamSimulatorProps) {
  const [phase, setPhase] = useState<ExamPhase>('setup')
  const [source, setSource] = useState<ExamSource>('filtered')
  const [selectedExamSlug, setSelectedExamSlug] = useState<string>(meta.exams[0]?.slug || '50th-bcs')
  const [questionLimit, setQuestionLimit] = useState<number>(25)
  const [durationMin, setDurationMin] = useState<number>(20)
  const [negativeMark, setNegativeMark] = useState<number>(0.5)

  // Live session state
  const [examQuestions, setExamQuestions] = useState<BCSQuestion[]>([])
  const [currentIdx, setCurrentIdx] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [flagged, setFlagged] = useState<Set<string>>(new Set())
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [totalSeconds, setTotalSeconds] = useState(0)
  const [mistakesSaved, setMistakesSaved] = useState(false)
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong' | 'unanswered'>('all')

  // Countdown tick
  useEffect(() => {
    if (phase !== 'running') return
    if (secondsLeft <= 0) {
      setPhase('result')
      return
    }
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(id)
  }, [phase, secondsLeft])

  const startExam = () => {
    let pool: BCSQuestion[] = []
    let mins = durationMin

    if (source === 'official_exam') {
      pool = allQuestions
        .filter((q) => q.examSlug === selectedExamSlug)
        .sort((a, b) => a.qNum - b.qNum)
      mins = pool.length >= 150 ? 120 : 60
    } else if (source === 'math_sprint') {
      pool = shuffleCopy(
        allQuestions.filter(
          (q) =>
            q.subjectSlug === 'MATHEMATICAL-REASONING' ||
            q.subjectSlug === 'MENTAL-ABILITY'
        )
      ).slice(0, questionLimit)
    } else if (source === 'tier1_mock') {
      pool = shuffleCopy(allQuestions.filter((q) => q.tier52 === 1)).slice(0, questionLimit)
    } else {
      pool = shuffleCopy(filteredQuestions).slice(0, Math.min(questionLimit, filteredQuestions.length))
    }

    if (pool.length === 0) return
    setExamQuestions(pool)
    setCurrentIdx(0)
    setAnswers({})
    setFlagged(new Set())
    setTotalSeconds(mins * 60)
    setSecondsLeft(mins * 60)
    setMistakesSaved(false)
    setReviewFilter('all')
    setPhase('running')
  }

  const result: ExamResultSummary | null = useMemo(() => {
    if (phase !== 'result' || examQuestions.length === 0) return null
    let correct = 0
    let wrong = 0
    const subjMap: Record<string, { total: number; correct: number; wrong: number }> = {}

    for (const q of examQuestions) {
      const s = q.subjectSlug
      if (!subjMap[s]) subjMap[s] = { total: 0, correct: 0, wrong: 0 }
      subjMap[s].total++

      const picked = answers[q.uid]
      if (!picked) continue
      const isRight =
        q.correctOptions.length > 0
          ? q.correctOptions.includes(picked)
          : picked === q.correctOption
      if (isRight) {
        correct++
        subjMap[s].correct++
      } else {
        wrong++
        subjMap[s].wrong++
      }
    }

    const attempted = correct + wrong
    const unanswered = examQuestions.length - attempted
    const netScore = Math.round((correct - wrong * negativeMark) * 100) / 100
    const accuracyPct = attempted > 0 ? Math.round((correct / attempted) * 100) : 0

    return {
      totalQuestions: examQuestions.length,
      attempted,
      correct,
      wrong,
      unanswered,
      negativeMark,
      netScore,
      accuracyPct,
      elapsedSeconds: Math.max(0, totalSeconds - secondsLeft),
      bySubject: Object.entries(subjMap)
        .map(([slug, st]) => ({
          subjectSlug: slug,
          subjectName: subjectNameMap[slug] || slug,
          ...st,
        }))
        .sort((a, b) => b.total - a.total),
    }
  }, [phase, examQuestions, answers, negativeMark, totalSeconds, secondsLeft, subjectNameMap])

  // ------------------- SETUP PHASE -------------------
  if (phase === 'setup') {
    const selectedExamMeta = meta.exams.find((e) => e.slug === selectedExamSlug)
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="editorial-card rounded-2xl p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-800 text-amber-50 dark:bg-teal-600">
              <Timer className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[var(--ink-primary)]">
                বিসিএস টাইমড মডেল টেস্ট সিমুলেটর
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                আসল বিসিএস পরীক্ষার আদলে কাউন্টডাউন টাইমার, OMR গ্রিড ও −০.৫ নেগেটিভ মার্কিংসহ নিজেকে যাচাই করুন।
              </p>
            </div>
          </div>

          {/* Source Selection */}
          <div className="mb-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setSource('filtered')}
              className={`rounded-xl border p-3.5 text-left transition-all ${
                source === 'filtered'
                  ? 'border-teal-700 bg-teal-50/70 dark:bg-teal-950/35'
                  : 'border-[var(--paper-border)] bg-[var(--paper-bg)] hover:bg-[var(--paper-recessed)]'
              }`}
            >
              <div className="text-sm font-bold text-[var(--ink-primary)]">
                বর্তমান ফিল্টার করা প্রশ্ন থেকে
              </div>
              <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                পাওয়া গেছে <strong className="font-mono">{filteredQuestions.length.toLocaleString()}</strong> টি প্রশ্ন
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSource('official_exam')}
              className={`rounded-xl border p-3.5 text-left transition-all ${
                source === 'official_exam'
                  ? 'border-teal-700 bg-teal-50/70 dark:bg-teal-950/35'
                  : 'border-[var(--paper-border)] bg-[var(--paper-bg)] hover:bg-[var(--paper-recessed)]'
              }`}
            >
              <div className="text-sm font-bold text-[var(--ink-primary)]">
                পূর্ণাঙ্গ বিগত বিসিএস পরীক্ষা
              </div>
              <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                যেকোনো আসল ১০ম–৫১তম বিসিএস সেট (১০০/২০০ নম্বর)
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSource('math_sprint')}
              className={`rounded-xl border p-3.5 text-left transition-all ${
                source === 'math_sprint'
                  ? 'border-amber-600 bg-amber-50/70 dark:bg-amber-950/30'
                  : 'border-[var(--paper-border)] bg-[var(--paper-bg)] hover:bg-[var(--paper-recessed)]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--ink-primary)]">
                <Zap className="h-4 w-4 text-amber-600" />
                গণিত ও মানসিক দক্ষতা স্প্রিন্ট
              </div>
              <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                শর্টকাট প্র্যাকটিসের জন্য র‍্যান্ডম গণিত কুইজ
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSource('tier1_mock')}
              className={`rounded-xl border p-3.5 text-left transition-all ${
                source === 'tier1_mock'
                  ? 'border-orange-600 bg-orange-50/70 dark:bg-orange-950/30'
                  : 'border-[var(--paper-border)] bg-[var(--paper-bg)] hover:bg-[var(--paper-recessed)]'
              }`}
            >
              <div className="text-sm font-bold text-[var(--ink-primary)]">
                ৫২তম বিসিএস Tier-1 স্পেশাল মক
              </div>
              <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                সর্বোচ্চ সম্ভাব্য (Tier-1) টপিক থেকে হাই-ইল্ড টেস্ট
              </div>
            </button>
          </div>

          {/* Exam Settings */}
          <div className="space-y-4 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)]/60 p-4">
            {source === 'official_exam' ? (
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[var(--ink-secondary)]">
                  বিসিএস পরীক্ষা নির্বাচন করুন:
                </label>
                <select
                  value={selectedExamSlug}
                  onChange={(e) => setSelectedExamSlug(e.target.value)}
                  className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:border-teal-600 focus:outline-none"
                >
                  {meta.exams.map((ex) => (
                    <option key={ex.slug} value={ex.slug}>
                      {ex.name} ({ex.examYear || '—'}) — {ex.questionCount} প্রশ্ন · {ex.group}
                    </option>
                  ))}
                </select>
                {selectedExamMeta && (
                  <p className="mt-1.5 text-xs text-[var(--ink-muted)]">
                    সময়: {selectedExamMeta.questionCount >= 150 ? '১২০ মিনিট' : '৬০ মিনিট'} · মোট প্রশ্ন: {selectedExamMeta.questionCount}
                  </p>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[var(--ink-secondary)]">
                    প্রশ্নের সংখ্যা
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[15, 25, 50, 100, 200].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => {
                          setQuestionLimit(n)
                          setDurationMin(Math.max(10, Math.round(n * 0.6)))
                        }}
                        className={`rounded-lg px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                          questionLimit === n
                            ? 'bg-teal-800 text-white dark:bg-teal-600'
                            : 'border border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)]'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[var(--ink-secondary)]">
                    সময় (মিনিট): <span className="font-mono text-teal-800 dark:text-teal-300">{durationMin} min</span>
                  </label>
                  <input
                    type="range"
                    min={5}
                    max={120}
                    step={5}
                    value={durationMin}
                    onChange={(e) => setDurationMin(Number(e.target.value))}
                    className="w-full accent-teal-700"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--paper-border)] pt-3">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                নেগেটিভ মার্কিং (BPSC স্ট্যান্ডার্ড):
              </span>
              <div className="flex items-center gap-1.5">
                {[
                  { val: 0.5, label: '−0.50 (BPSC নিয়ম)' },
                  { val: 0.25, label: '−0.25' },
                  { val: 0, label: 'নেগেটিভ নেই' },
                ].map((nm) => (
                  <button
                    key={nm.val}
                    type="button"
                    onClick={() => setNegativeMark(nm.val)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      negativeMark === nm.val
                        ? 'bg-teal-800 text-white dark:bg-teal-600'
                        : 'border border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    {nm.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={source === 'filtered' && filteredQuestions.length === 0}
            onClick={startExam}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-800 px-5 py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-teal-900 disabled:opacity-40 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            <Play className="h-4 w-4 fill-current" />
            পরীক্ষা শুরু করুন
          </button>
        </div>
      </div>
    )
  }

  // ------------------- RUNNING PHASE -------------------
  if (phase === 'running' && examQuestions.length > 0) {
    const q = examQuestions[currentIdx]
    const answeredCount = Object.keys(answers).length
    const isFlagged = flagged.has(q.uid)
    const lowTime = secondsLeft < 120

    const toggleFlag = () => {
      setFlagged((prev) => {
        const next = new Set(prev)
        if (next.has(q.uid)) next.delete(q.uid)
        else next.add(q.uid)
        return next
      })
    }

    return (
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4">
        {/* Main Question Area */}
        <div className="editorial-card rounded-2xl p-5 sm:p-6">
          {/* Live Top HUD */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--paper-border)] pb-3">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-teal-900/10 px-2.5 py-1 font-mono text-xs font-bold text-teal-900 dark:bg-teal-400/15 dark:text-teal-200">
                প্রশ্ন {currentIdx + 1} / {examQuestions.length}
              </span>
              <span className="text-xs text-[var(--ink-muted)]">
                {subjectNameMap[q.subjectSlug] || q.subjectSlug} · {q.examName}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-xs font-bold ${
                  lowTime
                    ? 'bg-rose-100 text-rose-800 animate-pulse dark:bg-rose-950 dark:text-rose-200'
                    : 'bg-[var(--paper-recessed)] text-[var(--ink-primary)]'
                }`}
              >
                <Timer className="h-3.5 w-3.5" />
                {formatMMSS(secondsLeft)}
              </div>
              <button
                type="button"
                onClick={toggleFlag}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                  isFlagged
                    ? 'border-amber-500 bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                    : 'border-[var(--paper-border)] text-[var(--ink-secondary)]'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                রিভিউ মার্ক
              </button>
            </div>
          </div>

          {/* Question */}
          <div className="mb-4 text-[17px] font-semibold leading-relaxed text-[var(--ink-primary)]">
            <MathText text={q.question} />
          </div>

          {q.qImages.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2">
              {q.qImages.map((src, i) => (
                <ExamDiagramImage
                  key={`${q.uid}-img-${i}-${src}`}
                  rawSrc={src}
                  alt="Diagram"
                />
              ))}
            </div>
          )}

          {/* Options */}
          <div className="space-y-2.5">
            {q.options.map((opt) => {
              const selected = answers[q.uid] === opt.label
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() =>
                    setAnswers((prev) => ({
                      ...prev,
                      [q.uid]: prev[q.uid] === opt.label ? '' : opt.label,
                    }))
                  }
                  className={`flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left text-[15px] transition-all ${
                    selected
                      ? 'border-teal-700 bg-teal-50/90 font-semibold text-teal-950 dark:border-teal-400 dark:bg-teal-950/50 dark:text-teal-50'
                      : 'border-[var(--paper-border)] bg-[var(--paper-bg)]/60 text-[var(--ink-primary)] hover:border-teal-600/50'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold ${
                      selected
                        ? 'bg-teal-700 text-white'
                        : 'bg-[var(--paper-recessed)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    {opt.label}
                  </span>
                  <span className="flex-1">
                    <MathText text={opt.text} />
                  </span>
                </button>
              )
            })}
          </div>

          {/* Prev / Next */}
          <div className="mt-6 flex items-center justify-between border-t border-[var(--paper-border)] pt-4">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="rounded-xl border border-[var(--paper-border)] px-4 py-2 text-xs font-bold text-[var(--ink-primary)] disabled:opacity-40 hover:bg-[var(--paper-recessed)]"
            >
              ← আগের প্রশ্ন
            </button>
            {currentIdx < examQuestions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(examQuestions.length - 1, i + 1))}
                className="rounded-xl bg-teal-800 px-5 py-2 text-xs font-bold text-white hover:bg-teal-900 dark:bg-teal-600"
              >
                পরের প্রশ্ন →
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setPhase('result')}
                className="rounded-xl bg-emerald-700 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
              >
                খাতা জমা দিন ({answeredCount}/{examQuestions.length})
              </button>
            )}
          </div>
        </div>

        {/* OMR Palette Sidebar */}
        <aside className="editorial-card flex flex-col justify-between rounded-2xl p-4 h-fit sticky top-20">
          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-bold text-[var(--ink-primary)]">OMR শিট নেভিগেটর</span>
              <span className="font-mono text-[var(--ink-muted)]">
                {answeredCount}/{examQuestions.length}
              </span>
            </div>
            <div className="grid grid-cols-6 sm:grid-cols-8 lg:grid-cols-5 gap-1.5 max-h-[340px] overflow-y-auto pr-1">
              {examQuestions.map((eq, idx) => {
                const ans = answers[eq.uid]
                const flg = flagged.has(eq.uid)
                const cur = idx === currentIdx
                return (
                  <button
                    key={eq.uid}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-8 rounded-lg font-mono text-xs font-bold transition-all ${
                      cur
                        ? 'ring-2 ring-teal-700 ring-offset-1 dark:ring-teal-400 '
                        : ''
                    }${
                      flg
                        ? 'bg-amber-400 text-amber-950'
                        : ans
                          ? 'bg-teal-800 text-white dark:bg-teal-600'
                          : 'bg-[var(--paper-recessed)] text-[var(--ink-secondary)] hover:bg-stone-200 dark:hover:bg-stone-700'
                    }`}
                  >
                    {idx + 1}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mt-4 space-y-2 border-t border-[var(--paper-border)] pt-3">
            <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-teal-800" /> উত্তর দেওয়া
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-amber-400" /> মার্ক করা
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-[var(--paper-recessed)] border border-[var(--paper-border)]" /> বাকি
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPhase('result')}
              className="w-full rounded-xl bg-emerald-700 py-2.5 text-xs font-bold text-white hover:bg-emerald-800"
            >
              পরীক্ষা শেষ ও ফলাফল দেখুন
            </button>
          </div>
        </aside>
      </div>
    )
  }

  // ------------------- RESULT & REVIEW PHASE -------------------
  if (!result) return null

  const wrongUids = examQuestions
    .filter((q) => {
      const p = answers[q.uid]
      if (!p) return false
      const isRight =
        q.correctOptions.length > 0 ? q.correctOptions.includes(p) : p === q.correctOption
      return !isRight
    })
    .map((q) => q.uid)

  const reviewList = examQuestions.filter((q) => {
    const p = answers[q.uid]
    if (reviewFilter === 'unanswered') return !p
    if (reviewFilter === 'wrong') {
      if (!p) return false
      const isRight =
        q.correctOptions.length > 0 ? q.correctOptions.includes(p) : p === q.correctOption
      return !isRight
    }
    return true
  })

  return (
    <div className="space-y-5">
      {/* Score Summary Card */}
      <div className="editorial-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--paper-border)] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-700 text-white">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[var(--ink-primary)]">
                মডেল টেস্ট ফলাফল বিশ্লেষণ
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                সময় লেগেছে: <strong className="font-mono">{formatMMSS(result.elapsedSeconds)}</strong> · নেগেটিভ মার্কিং: <strong className="font-mono">−{result.negativeMark}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {wrongUids.length > 0 && (
              <button
                type="button"
                disabled={mistakesSaved}
                onClick={() => {
                  onAddMistakes(wrongUids)
                  setMistakesSaved(true)
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50 dark:bg-rose-950/40 dark:text-rose-200"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {mistakesSaved
                  ? `ভুলের খাতায় যোগ হয়েছে (${wrongUids.length})`
                  : `ভুল উত্তরগুলো সেভ করুন (${wrongUids.length})`}
              </button>
            )}
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-800 px-4 py-2 text-xs font-bold text-white hover:bg-teal-900 dark:bg-teal-600"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              নতুন পরীক্ষা দিন
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-xl bg-teal-900/10 p-3 text-center dark:bg-teal-500/15">
            <div className="text-[11px] font-semibold text-teal-900 dark:text-teal-300">নিট স্কোর</div>
            <div className="mt-1 font-mono text-2xl font-bold text-teal-900 dark:text-teal-200">
              {result.netScore}
              <span className="text-xs font-normal opacity-70">/{result.totalQuestions}</span>
            </div>
          </div>
          <div className="rounded-xl bg-emerald-500/10 p-3 text-center">
            <div className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">সঠিক</div>
            <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400">
              {result.correct}
            </div>
          </div>
          <div className="rounded-xl bg-rose-500/10 p-3 text-center">
            <div className="text-[11px] font-semibold text-rose-800 dark:text-rose-300">ভুল</div>
            <div className="mt-1 font-mono text-2xl font-bold text-rose-700 dark:text-rose-400">
              {result.wrong}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--paper-recessed)] p-3 text-center">
            <div className="text-[11px] font-semibold text-[var(--ink-secondary)]">উত্তর দেননি</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[var(--ink-primary)]">
              {result.unanswered}
            </div>
          </div>
          <div className="rounded-xl bg-amber-500/10 p-3 text-center col-span-2 sm:col-span-1">
            <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">সঠিকতার হার</div>
            <div className="mt-1 font-mono text-2xl font-bold text-amber-700 dark:text-amber-400">
              {result.accuracyPct}%
            </div>
          </div>
        </div>

        {/* Subject breakdown */}
        <div className="mt-5">
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            বিষয়ভিত্তিক পারফরম্যান্স
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {result.bySubject.map((sb) => {
              const pct = sb.total > 0 ? Math.round((sb.correct / sb.total) * 100) : 0
              return (
                <div
                  key={sb.subjectSlug}
                  className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--ink-primary)] truncate">
                      {sb.subjectName}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                      {sb.correct}/{sb.total} ({pct}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--paper-recessed)]">
                    <div
                      className="h-full rounded-full bg-teal-700 dark:bg-teal-400"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Review Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[var(--ink-primary)]">
          ব্যাখ্যা ও শর্টকাটসহ উত্তরপত্র রিভিউ ({reviewList.length})
        </h3>
        <div className="flex items-center gap-1.5">
          {[
            { id: 'all' as const, label: `সব (${examQuestions.length})` },
            { id: 'wrong' as const, label: `ভুল (${result.wrong})` },
            { id: 'unanswered' as const, label: `বাকি (${result.unanswered})` },
          ].map((rf) => (
            <button
              key={rf.id}
              type="button"
              onClick={() => setReviewFilter(rf.id)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                reviewFilter === rf.id
                  ? 'bg-teal-800 text-white dark:bg-teal-600'
                  : 'border border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)]'
              }`}
            >
              {rf.label}
            </button>
          ))}
        </div>
      </div>

      {/* Review List */}
      <div className="space-y-3">
        {reviewList.map((q) => {
          const picked = answers[q.uid]
          const isRight =
            picked &&
            (q.correctOptions.length > 0
              ? q.correctOptions.includes(picked)
              : picked === q.correctOption)
          return (
            <div key={q.uid} className="editorial-card rounded-2xl p-4 sm:p-5">
              <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                <span className="font-mono font-semibold text-[var(--ink-muted)]">
                  {q.examName} · Q{q.qNum} · {subjectNameMap[q.subjectSlug] || q.subjectSlug}
                </span>
                {isRight ? (
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" /> সঠিক
                  </span>
                ) : picked ? (
                  <span className="inline-flex items-center gap-1 font-bold text-rose-700 dark:text-rose-400">
                    <XCircle className="h-3.5 w-3.5" /> ভুল (আপনি দিয়েছেন {picked})
                  </span>
                ) : (
                  <span className="font-semibold text-[var(--ink-muted)]">উত্তর দেননি</span>
                )}
              </div>

              <div className="mb-2.5 text-[15.5px] font-semibold text-[var(--ink-primary)]">
                <MathText text={q.question} />
              </div>

              <div className="mb-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                {q.options.map((o) => {
                  const rightOpt =
                    q.correctOptions.length > 0
                      ? q.correctOptions.includes(o.label)
                      : o.label === q.correctOption
                  const userWrong = picked === o.label && !rightOpt
                  return (
                    <div
                      key={o.label}
                      className={`rounded-lg border px-2.5 py-1.5 ${
                        rightOpt
                          ? 'border-emerald-600 bg-emerald-50 font-semibold text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-100'
                          : userWrong
                            ? 'border-rose-500 bg-rose-50 text-rose-950 dark:bg-rose-950/40 dark:text-rose-100'
                            : 'border-[var(--paper-border)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      <span className="font-mono font-bold mr-1.5">({o.label})</span>
                      <MathText text={o.text} />
                    </div>
                  )
                })}
              </div>

              {q.shortcutTechnique && (
                <div className="shortcut-box mb-2.5 rounded-xl p-3 text-xs leading-relaxed">
                  <div className="mb-1 flex items-center gap-1 font-bold text-amber-800 dark:text-amber-300">
                    <Zap className="h-3.5 w-3.5" /> শর্টকাট টেকনিক
                  </div>
                  {q.shortcutFormula && (
                    <div className="mb-1 font-semibold">
                      <MathText text={q.shortcutFormula} />
                    </div>
                  )}
                  <MathText text={q.shortcutTechnique} />
                </div>
              )}

              {q.explanation && (
                <div className="rounded-xl bg-[var(--paper-recessed)]/70 p-3 text-xs leading-relaxed text-[var(--ink-primary)]">
                  <div className="mb-1 flex items-center gap-1 font-bold text-teal-800 dark:text-teal-300">
                    <BookOpen className="h-3.5 w-3.5" /> বিস্তারিত ব্যাখ্যা
                  </div>
                  <MathText text={q.explanation} />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
