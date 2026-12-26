import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileText,
  Flame,
  Landmark,
  Lightbulb,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import type { ConstitutionArticle } from '../../types/prep'
import { loadConstitutionArticles } from '../../lib/prepLoader'
import { toBnNum } from '../../lib/prepThemes'
import { MathText } from '../MathText'

export interface ConstitutionExplorerProps {
  initialSearch?: string
  compact?: boolean
  onClose?: () => void
}

const BN_TO_EN_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
}

function normalizeDigitsToAscii(input: string): string {
  return input.replace(/[০-৯]/g, (ch) => BN_TO_EN_DIGITS[ch] ?? ch)
}

function normalizeArticleNo(articleNo: string): string {
  return normalizeDigitsToAscii(articleNo).trim().toLowerCase()
}

const ROMAN_ORDER: Record<string, number> = {
  I: 1,
  II: 2,
  IIA: 2.5,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VIA: 6.5,
  VII: 7,
  VIII: 8,
  IX: 9,
  IXA: 9.5,
  X: 10,
  XI: 11,
}

function partSortKey(part: string, fallbackIndex: number): number {
  const match = part.match(/\bPart\s+([IVX]+A?)\b/i)
  if (match) {
    const key = match[1].toUpperCase()
    if (key in ROMAN_ORDER) return ROMAN_ORDER[key]
  }
  const numMatch = normalizeDigitsToAscii(part).match(/\d+/)
  if (numMatch) return Number(numMatch[0])
  return 100 + fallbackIndex
}

function shortPartLabel(part: string): string {
  const clean = part.trim()
  if (clean.length <= 28) return clean
  const colonIdx = clean.indexOf(':')
  if (colonIdx > 0 && colonIdx <= 18) {
    return clean.slice(0, colonIdx).trim()
  }
  const dashIdx = clean.indexOf('—')
  if (dashIdx > 0 && dashIdx <= 18) {
    return clean.slice(0, dashIdx).trim()
  }
  return `${clean.slice(0, 26)}…`
}

export function ConstitutionExplorer({
  initialSearch = '',
  compact = false,
  onClose,
}: ConstitutionExplorerProps) {
  const [articles, setArticles] = useState<ConstitutionArticle[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [query, setQuery] = useState(initialSearch)
  const [highYieldOnly, setHighYieldOnly] = useState(false)
  const [selectedPart, setSelectedPart] = useState<string>('ALL')
  const [expandedNos, setExpandedNos] = useState<Set<string>>(() => new Set())
  const [englishOpenNos, setEnglishOpenNos] = useState<Set<string>>(() => new Set())
  const [visibleLimit, setVisibleLimit] = useState<number>(compact ? 12 : 30)

  const fetchArticles = useCallback(() => {
    let active = true
    setLoading(true)
    setError(null)
    loadConstitutionArticles()
      .then((data) => {
        if (!active) return
        const safeList = Array.isArray(data) ? data : []
        setArticles(safeList)
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'সংবিধানের অনুচ্ছেদ লোড করা যায়নি।'
        )
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const cleanup = fetchArticles()
    return cleanup
  }, [fetchArticles])

  useEffect(() => {
    if (initialSearch) {
      setQuery(initialSearch)
    }
  }, [initialSearch])

  // Reset pagination when filters change
  useEffect(() => {
    setVisibleLimit(compact ? 12 : 30)
  }, [query, highYieldOnly, selectedPart, compact])

  const parts = useMemo(() => {
    const seen = new Map<string, number>()
    articles.forEach((a, idx) => {
      const p = a.part?.trim()
      if (p && !seen.has(p)) {
        seen.set(p, partSortKey(p, idx))
      }
    })
    return Array.from(seen.entries())
      .sort((a, b) => a[1] - b[1])
      .map(([name]) => name)
  }, [articles])

  const highYieldCount = useMemo(
    () => articles.filter((a) => a.isHighYield).length,
    [articles]
  )

  const filteredArticles = useMemo(() => {
    const rawTrimmed = query.trim()
    const normalizedQuery = normalizeDigitsToAscii(rawTrimmed).toLowerCase()
    const numericOnly = normalizedQuery.replace(/^(article|art\.?|অনুচ্ছেদ)\s*/i, '').trim()

    const list = articles.filter((art) => {
      if (highYieldOnly && !art.isHighYield) return false
      if (selectedPart !== 'ALL' && art.part !== selectedPart) return false
      if (!normalizedQuery) return true

      const normNo = normalizeArticleNo(art.articleNo)
      const bnNo = toBnNum(normNo)
      if (
        normNo === numericOnly ||
        normNo.startsWith(numericOnly) ||
        bnNo.includes(rawTrimmed)
      ) {
        return true
      }

      const haystack = [
        art.articleNo,
        normNo,
        art.part,
        art.title,
        art.summaryBn,
        art.bcsNotes ?? '',
        art.textEn,
      ]
        .join(' ')
        .toLowerCase()

      return (
        haystack.includes(normalizedQuery) ||
        haystack.includes(rawTrimmed.toLowerCase())
      )
    })

    if (!numericOnly) return list

    // Prioritize exact article number matches when searching by number
    return [...list].sort((a, b) => {
      const aExact = normalizeArticleNo(a.articleNo) === numericOnly ? 0 : 1
      const bExact = normalizeArticleNo(b.articleNo) === numericOnly ? 0 : 1
      if (aExact !== bExact) return aExact - bExact
      const aStarts = normalizeArticleNo(a.articleNo).startsWith(numericOnly) ? 0 : 1
      const bStarts = normalizeArticleNo(b.articleNo).startsWith(numericOnly) ? 0 : 1
      return aStarts - bStarts
    })
  }, [articles, query, highYieldOnly, selectedPart])

  const visibleArticles = useMemo(
    () => filteredArticles.slice(0, visibleLimit),
    [filteredArticles, visibleLimit]
  )

  const toggleExpand = (articleNo: string) => {
    setExpandedNos((prev) => {
      const next = new Set(prev)
      if (next.has(articleNo)) next.delete(articleNo)
      else next.add(articleNo)
      return next
    })
  }

  const toggleEnglishText = (articleNo: string) => {
    setEnglishOpenNos((prev) => {
      const next = new Set(prev)
      if (next.has(articleNo)) next.delete(articleNo)
      else next.add(articleNo)
      return next
    })
  }

  return (
    <section
      aria-label="বাংলাদেশের সংবিধান এক্সপ্লোরার"
      className={`editorial-card rounded-2xl overflow-hidden ${
        compact ? 'border-emerald-300/70 dark:border-emerald-500/35' : ''
      }`}
    >
      {/* Top Heritage Strip */}
      <div className="h-1.5 w-full bg-emerald-600 dark:bg-emerald-400" />

      {/* Header */}
      <div
        className={`flex items-start justify-between gap-3 border-b border-[var(--paper-border)] bg-gradient-to-br from-emerald-50/90 via-white to-emerald-50/40 dark:from-emerald-950/35 dark:via-[#181c24] dark:to-emerald-950/15 ${
          compact ? 'p-4' : 'p-4 sm:p-5'
        }`}
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
            <Landmark className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-[var(--ink-primary)]">
                বাংলাদেশের সংবিধান এক্সপ্লোরার
              </h3>
              {!loading && articles.length > 0 && (
                <span className="rounded-full border border-emerald-300/80 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                  {toBnNum(articles.length)} অনুচ্ছেদ
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs sm:text-sm text-[var(--ink-secondary)]">
              অনুচ্ছেদ নম্বর (যেমন ২৭, ৭০, ১১৮) বা বাংলা/ইংরেজি কীওয়ার্ড দিয়ে তাৎক্ষণিক খুঁজুন
            </p>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="সংবিধান এক্সপ্লোরার বন্ধ করুন"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Controls */}
      <div className={`space-y-3 border-b border-[var(--paper-border)] bg-[var(--paper-bg)]/60 ${compact ? 'p-3.5' : 'p-4 sm:p-5'}`}>
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          {/* Search Input */}
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="অনুচ্ছেদ ২৭ / 70 / 118 / মৌলিক অধিকার / Election..."
              className="w-full min-h-[44px] rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] py-2 pl-9 pr-9 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="সার্চ মুছুন"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--ink-muted)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* High-Yield Toggle Pill */}
          <button
            type="button"
            onClick={() => setHighYieldOnly((v) => !v)}
            aria-pressed={highYieldOnly}
            className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs sm:text-sm font-semibold transition-colors ${
              highYieldOnly
                ? 'border-emerald-600 bg-emerald-700 text-white shadow-sm dark:border-emerald-400 dark:bg-emerald-500 dark:text-slate-950'
                : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-primary)] hover:border-emerald-400/70'
            }`}
          >
            <Flame className="h-4 w-4 shrink-0" />
            <span>শুধু বিসিএস গুরুত্বপূর্ণ</span>
            {!loading && highYieldCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] font-bold ${
                  highYieldOnly
                    ? 'bg-white/20 text-white dark:bg-slate-950/20 dark:text-slate-950'
                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                }`}
              >
                {toBnNum(highYieldCount)}
              </span>
            )}
          </button>
        </div>

        {/* Horizontal Scrollable Part I–XI Filter Pills */}
        {parts.length > 0 && (
          <div
            role="tablist"
            aria-label="সংবিধানের ভাগসমূহ"
            className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
          >
            <button
              type="button"
              onClick={() => setSelectedPart('ALL')}
              className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                selectedPart === 'ALL'
                  ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                  : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              সব ভাগ ({toBnNum(articles.length)})
            </button>
            {parts.map((part) => {
              const active = selectedPart === part
              return (
                <button
                  key={part}
                  type="button"
                  title={part}
                  onClick={() => setSelectedPart(part)}
                  className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                      : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {shortPartLabel(part)}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Body */}
      <div className={compact ? 'p-3.5' : 'p-4 sm:p-5'}>
        {loading ? (
          <div className="space-y-3" aria-busy="true" aria-label="সংবিধান লোড হচ্ছে">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="animate-pulse rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)]/60 p-4"
              >
                <div className="flex items-center gap-2">
                  <div className="h-5 w-20 rounded-md bg-stone-300/70 dark:bg-slate-700" />
                  <div className="h-4 w-32 rounded-md bg-stone-200/80 dark:bg-slate-800" />
                </div>
                <div className="mt-2.5 h-4 w-3/4 rounded-md bg-stone-200/80 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-300/70 bg-rose-50/80 p-5 text-center dark:border-rose-500/35 dark:bg-rose-950/25">
            <AlertCircle className="mx-auto h-7 w-7 text-rose-600 dark:text-rose-400" />
            <p className="mt-2 text-sm font-semibold text-rose-900 dark:text-rose-200">
              {error}
            </p>
            <button
              type="button"
              onClick={() => fetchArticles()}
              className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-700 px-4 text-xs font-bold text-white hover:bg-rose-800 dark:bg-rose-500 dark:text-slate-950"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>আবার চেষ্টা করুন</span>
            </button>
          </div>
        ) : filteredArticles.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--paper-border)] bg-[var(--paper-recessed)]/45 p-6 text-center">
            <BookOpen className="mx-auto h-7 w-7 text-[var(--ink-muted)]" />
            <p className="mt-2 text-sm font-semibold text-[var(--ink-primary)]">
              কোনো অনুচ্ছেদ খুঁজে পাওয়া যায়নি
            </p>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              অনুচ্ছেদ নম্বর (যেমন ২৭, ৭০, ১১৮) অথবা ভিন্ন কীওয়ার্ড দিয়ে চেষ্টা করুন।
            </p>
            {(query || highYieldOnly || selectedPart !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  setHighYieldOnly(false)
                  setSelectedPart('ALL')
                }}
                className="mt-3 inline-flex min-h-[38px] items-center rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] px-3.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)]"
              >
                সব ফিল্টার মুছুন
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {/* Count meta */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
              <span>
                মোট <strong className="text-[var(--ink-primary)]">{toBnNum(filteredArticles.length)}</strong>টি অনুচ্ছেদ পাওয়া গেছে
                {visibleArticles.length < filteredArticles.length && (
                  <span> (দেখানো হচ্ছে {toBnNum(visibleArticles.length)}টি)</span>
                )}
              </span>
              {expandedNos.size > 0 && (
                <button
                  type="button"
                  onClick={() => setExpandedNos(new Set())}
                  className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                >
                  সব সংকুচিত করুন
                </button>
              )}
            </div>

            {/* Article List */}
            <div className="space-y-2">
              {visibleArticles.map((art) => {
                const isOpen =
                  expandedNos.has(art.articleNo) ||
                  (filteredArticles.length === 1 && Boolean(query.trim()))
                const showEn = englishOpenNos.has(art.articleNo)

                return (
                  <article
                    key={`${art.part}-${art.articleNo}`}
                    className={`rounded-xl border transition-colors ${
                      isOpen
                        ? 'border-emerald-400/70 bg-[var(--paper-card)] shadow-sm dark:border-emerald-500/45'
                        : 'border-[var(--paper-border)] bg-[var(--paper-card)] hover:border-emerald-400/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleExpand(art.articleNo)}
                      aria-expanded={isOpen}
                      className="flex w-full min-h-[54px] items-start justify-between gap-3 p-3.5 text-left"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-mono text-xs font-bold text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">
                            অনুচ্ছেদ {toBnNum(art.articleNo)}
                          </span>
                          <span className="rounded-md bg-[var(--paper-recessed)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                            {shortPartLabel(art.part)}
                          </span>
                          {art.isHighYield && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100/90 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                              <Flame className="h-3 w-3" />
                              বিসিএস গুরুত্বপূর্ণ
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm sm:text-[15px] font-bold leading-snug text-[var(--ink-primary)]">
                          <MathText text={art.title} />
                        </h4>
                        {!isOpen && art.summaryBn && (
                          <p className="line-clamp-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                            {art.summaryBn}
                          </p>
                        )}
                      </div>

                      <span className="mt-1 shrink-0 rounded-lg p-1 text-[var(--ink-muted)]">
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="space-y-3 border-t border-[var(--paper-border)] px-3.5 pb-4 pt-3">
                        {/* Bangla Summary */}
                        <div className="space-y-1">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                            বাংলা সারসংক্ষেপ
                          </div>
                          <p className="text-sm leading-relaxed text-[var(--ink-primary)]">
                            <MathText text={art.summaryBn} />
                          </p>
                        </div>

                        {/* BCS Exam Note */}
                        {art.bcsNotes && (
                          <div className="shortcut-box rounded-xl p-3">
                            <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200">
                              <Lightbulb className="h-3.5 w-3.5 shrink-0" />
                              <span>বিসিএস পরীক্ষার নোট</span>
                            </div>
                            <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-primary)]">
                              <MathText text={art.bcsNotes} />
                            </p>
                          </div>
                        )}

                        {/* Official English Text Toggle */}
                        {art.textEn && (
                          <div>
                            <button
                              type="button"
                              onClick={() => toggleEnglishText(art.articleNo)}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-recessed)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:border-emerald-400/70"
                            >
                              <FileText className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                              <span>
                                {showEn
                                  ? 'মূল ইংরেজি পাঠ লুকান'
                                  : 'মূল ইংরেজি পাঠ (Official English Text)'}
                              </span>
                            </button>

                            {showEn && (
                              <div className="mt-2 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] p-3 text-xs sm:text-sm leading-relaxed text-[var(--ink-secondary)] whitespace-pre-line">
                                {art.textEn}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                )
              })}
            </div>

            {/* Load More Pagination */}
            {visibleArticles.length < filteredArticles.length && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleLimit((prev) => prev + (compact ? 25 : 40))
                  }
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-emerald-300/80 bg-emerald-50/80 px-4 text-xs sm:text-sm font-bold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200"
                >
                  <span>
                    আরও দেখুন (বাকি{' '}
                    {toBnNum(filteredArticles.length - visibleArticles.length)}টি
                    অনুচ্ছেদ)
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
