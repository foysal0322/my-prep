import { ChevronLeft, ChevronRight } from 'lucide-react'

interface PaginationBarProps {
  page: number
  totalPages: number
  pageSize: number
  totalItems: number
  onPageChange: (p: number) => void
  onPageSizeChange: (size: number) => void
}

export function PaginationBar({
  page,
  totalPages,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
}: PaginationBarProps) {
  if (totalItems === 0) return null

  const start = (page - 1) * pageSize + 1
  const end = Math.min(totalItems, page * pageSize)

  const pageNumbers: (number | 'ellipsis')[] = []
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pageNumbers.push(i)
  } else {
    pageNumbers.push(1)
    if (page > 3) pageNumbers.push('ellipsis')
    for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) {
      pageNumbers.push(i)
    }
    if (page < totalPages - 2) pageNumbers.push('ellipsis')
    pageNumbers.push(totalPages)
  }

  return (
    <div className="editorial-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs">
      <div className="flex items-center gap-3 text-[var(--ink-secondary)]">
        <span>
          দেখানো হচ্ছে{' '}
          <strong className="font-mono text-[var(--ink-primary)]">
            {start}–{end}
          </strong>{' '}
          (মোট <strong className="font-mono text-[var(--ink-primary)]">{totalItems.toLocaleString()}</strong>)
        </span>
        <select
          value={pageSize}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
          className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-2 py-1 font-mono text-xs text-[var(--ink-primary)] focus:outline-none"
        >
          <option value={20}>20 / page</option>
          <option value={30}>30 / page</option>
          <option value={50}>50 / page</option>
        </select>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] disabled:opacity-40 hover:bg-[var(--paper-recessed)]"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        {pageNumbers.map((pn, idx) =>
          pn === 'ellipsis' ? (
            <span key={`e-${idx}`} className="px-1.5 text-[var(--ink-muted)]">
              …
            </span>
          ) : (
            <button
              key={pn}
              type="button"
              onClick={() => onPageChange(pn)}
              className={`h-8 min-w-8 rounded-lg px-2 font-mono text-xs font-semibold transition-colors ${
                pn === page
                  ? 'bg-teal-800 text-white dark:bg-teal-600'
                  : 'border border-[var(--paper-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)]'
              }`}
            >
              {pn}
            </button>
          )
        )}

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] disabled:opacity-40 hover:bg-[var(--paper-recessed)]"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
