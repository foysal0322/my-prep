import { X, Repeat, CheckCircle2 } from 'lucide-react'
import type { BCSQuestion } from '../types/question'
import { MathText } from './MathText'

interface ClusterModalProps {
  clusterId: string | null
  allQuestions: BCSQuestion[]
  onClose: () => void
}

export function ClusterModal({ clusterId, allQuestions, onClose }: ClusterModalProps) {
  if (!clusterId) return null

  const members = allQuestions
    .filter((q) => q.clusterId === clusterId)
    .sort((a, b) => b.bcsNumber - a.bcsNumber || a.qNum - b.qNum)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="editorial-card relative flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--paper-border)] px-5 py-4">
          <div className="flex items-center gap-2">
            <Repeat className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-[var(--ink-primary)]">
              একই কনসেপ্ট যেসব বিসিএস-এ রিপিট হয়েছে ({members.length} বার)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-3">
          {members.map((m) => (
            <div
              key={m.uid}
              className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] p-3.5"
            >
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="rounded-md bg-teal-900/10 px-2 py-0.5 font-mono font-bold text-teal-900 dark:bg-teal-400/15 dark:text-teal-200">
                  {m.examName} ({m.examYear || '—'}) · Q{m.qNum}
                </span>
                <span className="text-[var(--ink-muted)]">{m.chapter}</span>
              </div>
              <div className="text-sm font-semibold text-[var(--ink-primary)]">
                <MathText text={m.question} />
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  উত্তর ({m.correctOption}): <MathText text={m.correctAnswerText} />
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
