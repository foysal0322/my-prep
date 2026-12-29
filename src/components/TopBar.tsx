import { useEffect, useRef } from 'react'
import {
  GraduationCap,
  BookOpen,
  CheckCircle2,
  Timer,
  BarChart3,
  Map as MapIcon,
  Search,
  Sun,
  Moon,
  SlidersHorizontal,
  Smartphone,
  X,
} from 'lucide-react'
import type { StudyMode } from '../types/question'
import { isNativePlatform } from '../lib/nativePlatform'
import { SyncStatusControl } from './SyncStatusControl'

const LATEST_APK_DOWNLOAD_URL =
  'https://github.com/foysal0322/my-prep/releases/download/latest-apk/BCS-Archive.apk'

interface TopBarProps {
  mode: StudyMode
  onModeChange: (m: StudyMode) => void
  query: string
  onQueryChange: (q: string) => void
  filteredCount: number
  totalCount: number
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  onOpenMobileFilters: () => void
  activeFilterCount: number
  onApplyPendingUpdate?: () => void | Promise<void>
}

const MODES: { id: StudyMode; label: string; shortLabel: string; icon: typeof BookOpen }[] = [
  { id: 'prep', label: 'প্রস্তুতি', shortLabel: 'প্রস্তুতি', icon: GraduationCap },
  { id: 'read', label: 'পড়া ও ব্যাখ্যা', shortLabel: 'পড়া', icon: BookOpen },
  { id: 'practice', label: 'প্র্যাকটিস', shortLabel: 'প্র্যাকটিস', icon: CheckCircle2 },
  { id: 'exam', label: 'মডেল টেস্ট', shortLabel: 'পরীক্ষা', icon: Timer },
  { id: 'analytics', label: 'সিলেবাস', shortLabel: 'সিলেবাস', icon: BarChart3 },
  { id: 'map', label: 'মানচিত্র', shortLabel: 'মানচিত্র', icon: MapIcon },
]

export function TopBar({
  mode,
  onModeChange,
  query,
  onQueryChange,
  filteredCount,
  totalCount,
  theme,
  onToggleTheme,
  onOpenMobileFilters,
  activeFilterCount,
  onApplyPendingUpdate,
}: TopBarProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const hideArchiveMobileControls = mode === 'prep' || mode === 'analytics' || mode === 'map'

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <header className="sticky top-0 z-30 pt-safe border-b border-[var(--paper-border)] bg-[var(--paper-bg)]/92 backdrop-blur-md">
      <div className="mx-auto max-w-[1480px] px-3 sm:px-5">
        <div className="flex h-16 items-center justify-between gap-2.5 sm:gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5 shrink-0">
            {!hideArchiveMobileControls && (
              <button
                type="button"
                onClick={onOpenMobileFilters}
                className="lg:hidden relative inline-flex items-center justify-center rounded-lg border border-[var(--paper-border)] bg-[var(--paper-card)] p-2 text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)]"
                aria-label="Open filters"
              >
                <SlidersHorizontal className="h-4 w-4" />
                {activeFilterCount > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-teal-700 px-1 text-[10px] font-bold text-white">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            )}
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-800 text-amber-50 font-bold text-sm tracking-tight shadow-sm dark:bg-teal-600">
              BCS
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-[15px] font-bold tracking-tight text-[var(--ink-primary)]">
                  BCS Archive
                </span>
                <span className="hidden sm:inline-block rounded-md bg-teal-900/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-teal-800 dark:bg-teal-400/15 dark:text-teal-300">
                  10th–51st
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-[var(--ink-muted)]">
                প্রশ্নব্যাংক · বিস্তারিত ব্যাখ্যা ও গণিত শর্টকাট
              </p>
            </div>
          </div>

          {/* Search input (Desktop/Tablet) */}
          <div className="hidden md:flex flex-1 max-w-sm xl:max-w-[215px] 2xl:max-w-md items-center relative">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--ink-muted)]" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="প্রশ্ন, উত্তর বা টপিক খুঁজুন (বাংলা / English)... Ctrl+K"
              className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] py-2 pl-9 pr-8 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
            {query && (
              <button
                type="button"
                onClick={() => onQueryChange('')}
                className="absolute right-2.5 rounded p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Mode Tabs */}
          <nav className="hidden xl:flex items-center rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)] p-1 gap-0.5 shrink-0">
            {MODES.map((m) => {
              const Icon = m.icon
              const active = mode === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onModeChange(m.id)}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 2xl:px-2.5 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? 'bg-[var(--paper-card)] text-teal-800 shadow-sm dark:text-teal-300'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{m.label}</span>
                </button>
              )
            })}
          </nav>

          {/* Right controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {mode !== 'prep' && mode !== 'map' && (
              <div className="hidden sm:flex items-center gap-1 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-card)] px-2.5 py-1.5 text-xs">
                <span className="font-mono font-bold text-teal-800 dark:text-teal-300">
                  {filteredCount.toLocaleString()}
                </span>
                <span className="text-[var(--ink-muted)]">/ {totalCount.toLocaleString()}</span>
              </div>
            )}
            {!isNativePlatform() && (
              <a
                href={LATEST_APK_DOWNLOAD_URL}
                download="BCS-Archive.apk"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-teal-700/30 bg-teal-800 px-2.5 text-xs font-semibold text-amber-50 shadow-xs transition-colors hover:bg-teal-900 dark:border-teal-400/30 dark:bg-teal-600 dark:hover:bg-teal-500"
                aria-label="Download Android App (APK)"
                title="অ্যান্ড্রয়েড অ্যাপ ডাউনলোড করুন (Offline APK)"
              >
                <Smartphone className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Download App</span>
                <span className="sm:hidden">অ্যাপ</span>
              </a>
            )}
            <SyncStatusControl onApplyPendingUpdate={onApplyPendingUpdate} />
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]"
              aria-label="Toggle dark mode"
              title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Warm Paper Mode'}
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-amber-400" />}
            </button>
          </div>
        </div>

        {/* Compact Mode Bar + Mobile Search on smaller screens */}
        <div className="flex xl:hidden flex-col gap-2 pb-2.5">
          {!hideArchiveMobileControls && (
            <div className="flex md:hidden items-center relative">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--ink-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder="প্রশ্ন, উত্তর বা টপিক খুঁজুন..."
                className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] py-1.5 pl-9 pr-8 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-teal-600 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => onQueryChange('')}
                  className="absolute right-2.5 text-[var(--ink-muted)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
          <div className="grid grid-cols-6 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)] p-1 gap-0.5 sm:gap-1">
            {MODES.map((m) => {
              const Icon = m.icon
              const active = mode === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onModeChange(m.id)}
                  className={`flex min-w-0 flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 rounded-lg px-1 py-1.5 text-[10px] sm:text-xs font-semibold leading-tight transition-all ${
                    active
                      ? 'bg-[var(--paper-card)] text-teal-800 shadow-sm dark:text-teal-300'
                      : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="max-w-full truncate sm:whitespace-nowrap">{m.shortLabel}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </header>
  )
}
