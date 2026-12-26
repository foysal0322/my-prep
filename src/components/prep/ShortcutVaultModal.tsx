import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Filter,
  Search,
  Sparkles,
  X,
  Zap,
} from 'lucide-react'
import type {
  PrepSubjectIndexItem,
  PrepTab,
  PrepVaultEntry,
} from '../../types/prep'
import { getSubjectTheme, toBnNum } from '../../lib/prepThemes'
import { MathText } from '../MathText'

type VaultKindFilter = 'all' | 'shortcut' | 'mnemonic' | 'trap'

export interface ShortcutVaultModalProps {
  isOpen: boolean
  vault: PrepVaultEntry[]
  subjects: PrepSubjectIndexItem[]
  initialSubjectSlug?: string | null
  onClose: () => void
  onJumpToTopic: (subjectSlug: string, topicId: string, tab?: PrepTab) => void
}

const PAGE_CHUNK = 48

const KIND_TABS: {
  id: VaultKindFilter
  label: string
  icon: typeof Zap
  activeClass: string
}[] = [
  {
    id: 'all',
    label: 'সব',
    icon: BookOpen,
    activeClass:
      'bg-teal-800 text-white border-teal-800 dark:bg-teal-500 dark:text-slate-950 dark:border-teal-500',
  },
  {
    id: 'shortcut',
    label: 'শর্টকাট ও সূত্র',
    icon: Zap,
    activeClass:
      'bg-amber-600 text-white border-amber-600 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400',
  },
  {
    id: 'mnemonic',
    label: 'ছন্দ ও কৌশল',
    icon: Sparkles,
    activeClass:
      'bg-violet-700 text-white border-violet-700 dark:bg-violet-400 dark:text-slate-950 dark:border-violet-400',
  },
  {
    id: 'trap',
    label: 'ভুল করবেন না',
    icon: AlertTriangle,
    activeClass:
      'bg-rose-700 text-white border-rose-700 dark:bg-rose-400 dark:text-slate-950 dark:border-rose-400',
  },
]

export function ShortcutVaultModal({
  isOpen,
  vault,
  subjects,
  initialSubjectSlug = null,
  onClose,
  onJumpToTopic,
}: ShortcutVaultModalProps) {
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL')
  const [kindFilter, setKindFilter] = useState<VaultKindFilter>('all')
  const [query, setQuery] = useState('')
  const [visibleLimit, setVisibleLimit] = useState(PAGE_CHUNK)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!isOpen) return
    setSelectedSubject(initialSubjectSlug || 'ALL')
    setKindFilter('all')
    setQuery('')
    setVisibleLimit(PAGE_CHUNK)
  }, [isOpen, initialSubjectSlug])

  useEffect(() => {
    setVisibleLimit(PAGE_CHUNK)
  }, [selectedSubject, kindFilter, query])

  useEffect(() => {
    if (!isOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)

    if (window.innerWidth >= 768) {
      window.setTimeout(() => searchRef.current?.focus(), 60)
    }

    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose])

  const subjectMap = useMemo(() => {
    const map: Record<string, PrepSubjectIndexItem> = {}
    for (const s of subjects) map[s.slug] = s
    return map
  }, [subjects])

  const tokens = useMemo(
    () =>
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [query]
  )

  const subjectFiltered = useMemo(() => {
    if (selectedSubject === 'ALL') return vault
    return vault.filter((entry) => entry.subjectSlug === selectedSubject)
  }, [vault, selectedSubject])

  const searchFiltered = useMemo(() => {
    if (tokens.length === 0) return subjectFiltered
    return subjectFiltered.filter((entry) => {
      const hay = `${entry.searchText} ${entry.title} ${entry.preview} ${entry.topicTitle} ${entry.formula ?? ''}`.toLowerCase()
      for (let i = 0; i < tokens.length; i++) {
        if (!hay.includes(tokens[i])) return false
      }
      return true
    })
  }, [subjectFiltered, tokens])

  const kindCounts = useMemo(() => {
    let shortcut = 0
    let mnemonic = 0
    let trap = 0
    for (const item of searchFiltered) {
      if (item.kind === 'shortcut') shortcut += 1
      else if (item.kind === 'mnemonic') mnemonic += 1
      else if (item.kind === 'trap') trap += 1
    }
    return {
      all: searchFiltered.length,
      shortcut,
      mnemonic,
      trap,
    }
  }, [searchFiltered])

  const visibleItems = useMemo(() => {
    const matching =
      kindFilter === 'all'
        ? searchFiltered
        : searchFiltered.filter((entry) => entry.kind === kindFilter)
    return {
      total: matching.length,
      slice: matching.slice(0, visibleLimit),
    }
  }, [searchFiltered, kindFilter, visibleLimit])

  const subjectCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const entry of vault) {
      counts[entry.subjectSlug] = (counts[entry.subjectSlug] ?? 0) + 1
    }
    return counts
  }, [vault])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="শর্টকাট ও ছন্দ ভল্ট"
      onClick={onClose}
    >
      <div
        className="editorial-card relative flex h-[92vh] sm:h-auto sm:max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--paper-border)] bg-[var(--paper-card)] px-4 sm:px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
              <Zap className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-[var(--ink-primary)]">
                  শর্টকাট, সূত্র ও ছন্দ ভল্ট
                </h2>
                <span className="rounded-full bg-teal-900/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-teal-900 dark:bg-teal-400/15 dark:text-teal-200">
                  {toBnNum(vault.length)}টি এন্ট্রি
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)] truncate">
                সকল ১৫১টি টপিকের শর্টকাট, মনে রাখার ছন্দ এবং পরীক্ষার বিভ্রান্তিকর ট্র্যাপ খুঁজুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--paper-border)] text-[var(--ink-muted)] transition-colors hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]"
            aria-label="ভল্ট বন্ধ করুন"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sticky Filter & Search Controls */}
        <div className="space-y-3 border-b border-[var(--paper-border)] bg-[var(--paper-bg)]/90 px-4 sm:px-6 py-3.5">
          {/* Search + Subject Dropdown Row */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="শর্টকাট, ছন্দ, সূত্র বা টপিক খুঁজুন (বাংলা / English)..."
                className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] py-2.5 pl-9 pr-9 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--ink-muted)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]"
                  aria-label="সার্চ মুছুন"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] px-3 py-2 sm:w-64">
              <Filter className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
              <select
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                aria-label="বিষয় নির্বাচন করুন"
                className="w-full bg-transparent text-xs font-semibold text-[var(--ink-primary)] focus:outline-none"
              >
                <option value="ALL">
                  সব ১২টি বিষয় ({toBnNum(vault.length)})
                </option>
                {subjects.map((subj) => (
                  <option key={subj.slug} value={subj.slug}>
                    {subj.nameBn} ({toBnNum(subjectCounts[subj.slug] ?? 0)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Horizontal Quick Subject Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedSubject('ALL')}
              className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                selectedSubject === 'ALL'
                  ? 'border-teal-700 bg-teal-800 text-white dark:border-teal-400 dark:bg-teal-500 dark:text-slate-950'
                  : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)]'
              }`}
            >
              সব বিষয়
            </button>
            {subjects.map((subj) => {
              const theme = getSubjectTheme(subj.slug)
              const active = selectedSubject === subj.slug
              return (
                <button
                  key={subj.slug}
                  type="button"
                  onClick={() => setSelectedSubject(subj.slug)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? theme.activeTab + ' border-transparent'
                      : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)]'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      active ? 'bg-current opacity-85' : theme.accentBar
                    }`}
                  />
                  <span>{subj.nameBn}</span>
                </button>
              )
            })}
          </div>

          {/* Kind Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {KIND_TABS.map((tab) => {
              const Icon = tab.icon
              const active = kindFilter === tab.id
              const count = kindCounts[tab.id]
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setKindFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? tab.activeClass + ' shadow-xs'
                      : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[10.5px] ${
                      active
                        ? 'bg-black/15 text-current'
                        : 'bg-[var(--paper-recessed)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {toBnNum(count)}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Results Feed */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
          {visibleItems.total === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--paper-border)] bg-[var(--paper-bg)] px-6 py-12 text-center">
              <Search className="h-8 w-8 text-[var(--ink-muted)] opacity-60" />
              <div className="mt-3 text-sm font-bold text-[var(--ink-primary)]">
                কোনো শর্টকাট বা ছন্দ পাওয়া যায়নি
              </div>
              <p className="mt-1 max-w-sm text-xs text-[var(--ink-muted)]">
                অনুগ্রহ করে অন্য কোনো কিওয়ার্ড দিয়ে খুঁজুন অথবা বিষয়/ক্যাটাগরি ফিল্টার পরিবর্তন করুন।
              </p>
              {(query || selectedSubject !== 'ALL' || kindFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('')
                    setSelectedSubject('ALL')
                    setKindFilter('all')
                  }}
                  className="mt-4 rounded-xl bg-teal-800 px-4 py-2 text-xs font-bold text-white hover:bg-teal-900 dark:bg-teal-500 dark:text-slate-950"
                >
                  ফিল্টার রিসেট করুন
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink-muted)]">
                <span>
                  মোট <strong className="text-[var(--ink-primary)]">{toBnNum(visibleItems.total)}</strong>টি ফলাফল পাওয়া গেছে
                </span>
                <span>Esc চাপলে বন্ধ হবে</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {visibleItems.slice.map((entry) => {
                  const theme = getSubjectTheme(entry.subjectSlug)
                  const subjectName =
                    subjectMap[entry.subjectSlug]?.nameBn ?? theme.nameBn
                  const boxClass =
                    entry.kind === 'shortcut'
                      ? 'shortcut-box'
                      : entry.kind === 'mnemonic'
                        ? 'prep-mnemonic-box'
                        : 'prep-trap-box'
                  const kindMeta =
                    entry.kind === 'shortcut'
                      ? {
                          label: 'শর্টকাট ও সূত্র',
                          Icon: Zap,
                          chipClass:
                            'bg-amber-200/70 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300',
                        }
                      : entry.kind === 'mnemonic'
                        ? {
                            label: 'ছন্দ ও কৌশল',
                            Icon: Sparkles,
                            chipClass:
                              'bg-violet-200/70 text-violet-900 dark:bg-violet-500/20 dark:text-violet-300',
                          }
                        : {
                            label: 'ভুল করবেন না',
                            Icon: AlertTriangle,
                            chipClass:
                              'bg-rose-200/70 text-rose-900 dark:bg-rose-500/20 dark:text-rose-300',
                          }
                  const KindIcon = kindMeta.Icon

                  return (
                    <article
                      key={`${entry.subjectSlug}-${entry.topicId}-${entry.id}`}
                      className={`${boxClass} flex flex-col justify-between rounded-2xl p-4 transition-shadow hover:shadow-sm`}
                    >
                      <div>
                        {/* Badges */}
                        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-bold ${theme.badge}`}
                          >
                            {subjectName}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-bold ${kindMeta.chipClass}`}
                          >
                            <KindIcon className="h-3 w-3" />
                            {kindMeta.label}
                          </span>
                        </div>

                        {/* Title */}
                        <h3 className="text-sm font-bold leading-snug text-[var(--ink-primary)]">
                          <MathText text={entry.title} />
                        </h3>

                        {/* Formula highlight if present */}
                        {entry.formula && (
                          <div className="mt-2 overflow-x-auto rounded-xl border border-amber-500/25 bg-[var(--paper-card)]/90 px-3 py-2 text-xs font-semibold text-[var(--ink-primary)]">
                            <MathText text={entry.formula} />
                          </div>
                        )}

                        {/* Preview text */}
                        <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                          <MathText text={entry.preview} />
                        </p>
                      </div>

                      {/* Footer Jump Action */}
                      <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-black/8 dark:border-white/10 pt-2.5">
                        <span className="truncate text-[11px] font-semibold text-[var(--ink-muted)]">
                          {entry.topicTitle}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToTopic(
                              entry.subjectSlug,
                              entry.topicId,
                              'shortcuts'
                            )
                            onClose()
                          }}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--paper-card)] px-2.5 py-1.5 text-[11px] font-bold text-teal-800 shadow-xs transition-colors hover:bg-teal-800 hover:text-white dark:text-teal-300 dark:hover:bg-teal-500 dark:hover:text-slate-950"
                        >
                          <span>টপিকে যান</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>

              {visibleItems.total > visibleLimit && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + PAGE_CHUNK)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] px-4 py-2 text-xs font-bold text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)]"
                  >
                    আরো দেখুন ({toBnNum(visibleItems.total - visibleLimit)}টি বাকি)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
