import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Download,
  RefreshCw,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import {
  getSyncState,
  subscribeSyncState,
  triggerManualSync,
  type SyncState,
} from '../lib/syncManager'
import { applyOtaBundleNow } from '../lib/nativePlatform'

interface SyncStatusControlProps {
  onApplyPendingUpdate?: () => void | Promise<void>
}

function formatSyncTime(ts: number | null): string {
  if (!ts) return 'এখনও চেক করা হয়নি'
  try {
    return new Date(ts).toLocaleTimeString('bn-BD', {
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })
  }
}

export function SyncStatusControl({ onApplyPendingUpdate }: SyncStatusControlProps) {
  const [syncState, setSyncState] = useState<SyncState>(() => getSyncState())
  const [open, setOpen] = useState(false)
  const [applying, setApplying] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    return subscribeSyncState(setSyncState)
  }, [])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const isBusy = syncState.status === 'checking' || syncState.status === 'downloading'
  const isOffline = !syncState.isOnline || syncState.status === 'offline'
  const isError = syncState.status === 'error'
  const isSynced = syncState.status === 'up-to-date' || syncState.status === 'updated'

  const downloadPct =
    syncState.totalFiles > 0
      ? Math.min(100, Math.round((syncState.downloadedFiles / syncState.totalFiles) * 100))
      : 0

  const handleManualCheck = async () => {
    if (isBusy) return
    await triggerManualSync()
  }

  const handleApplyUpdate = async () => {
    if (applying || !onApplyPendingUpdate) return
    setApplying(true)
    try {
      await onApplyPendingUpdate()
      setOpen(false)
    } finally {
      setApplying(false)
    }
  }

  let statusTitle = 'অফলাইন ও সিঙ্ক স্ট্যাটাস'
  if (isOffline) statusTitle = 'অফলাইন মোড (সব ডেটা প্রস্তুত)'
  else if (isBusy) statusTitle = 'আপডেট চেক / ডাউনলোড হচ্ছে...'
  else if (isError) statusTitle = 'সিঙ্ক ত্রুটি — বিস্তারিত দেখুন'
  else if (syncState.pendingReload) statusTitle = 'নতুন আপডেট প্রস্তুত — প্রয়োগ করুন'
  else if (isSynced) statusTitle = 'কনটেন্ট আপ-টু-ডেট'

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]"
        aria-label={statusTitle}
        aria-expanded={open}
        title={statusTitle}
      >
        {isBusy ? (
          <RefreshCw className="h-4 w-4 animate-spin text-teal-700 dark:text-teal-400" />
        ) : isOffline ? (
          <WifiOff className="h-4 w-4 text-amber-600 dark:text-amber-400" />
        ) : isError ? (
          <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
        ) : (
          <CheckCircle2 className="h-4 w-4 text-teal-700 dark:text-teal-400" />
        )}

        {syncState.pendingReload && (
          <span
            className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5 rounded-full bg-teal-600 ring-2 ring-[var(--paper-bg)] dark:bg-teal-400"
            aria-hidden="true"
          />
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="অফলাইন ও সিঙ্ক তথ্য"
          className="editorial-card absolute right-0 top-11 z-50 w-72 sm:w-80 rounded-2xl p-3.5 shadow-xl"
        >
          {/* Header Row */}
          <div className="flex items-center justify-between gap-2 border-b border-[var(--paper-border)] pb-2.5">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  isOffline
                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                    : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200'
                }`}
              >
                {isOffline ? (
                  <>
                    <WifiOff className="h-3 w-3" />
                    <span>অফলাইন</span>
                  </>
                ) : (
                  <>
                    <Wifi className="h-3 w-3" />
                    <span>অনলাইন</span>
                  </>
                )}
              </span>
              <span className="text-xs font-bold text-[var(--ink-primary)]">
                কনটেন্ট সিঙ্ক
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]"
              aria-label="পপওভার বন্ধ করুন"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Offline-ready confirmation */}
          <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-teal-900/8 px-3 py-2 text-[11.5px] font-semibold text-teal-900 dark:bg-teal-400/12 dark:text-teal-200">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
            <span>অফলাইন ডেটা প্রস্তুত (১০ম–৫১তম বিসিএস)</span>
          </div>

          {/* Status message & timestamps */}
          <div className="mt-2.5 space-y-1.5 text-xs">
            {syncState.message && (
              <p className="font-medium text-[var(--ink-primary)] leading-snug">
                {syncState.message}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[var(--ink-muted)]">
              <span>সর্বশেষ চেক: {formatSyncTime(syncState.lastCheckedAt)}</span>
              {syncState.lastSyncedAt && (
                <span>সিঙ্ক: {formatSyncTime(syncState.lastSyncedAt)}</span>
              )}
            </div>
          </div>

          {/* Download Progress Bar */}
          {syncState.status === 'downloading' && (
            <div className="mt-3 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                <span>ডাউনলোড হচ্ছে...</span>
                <span className="font-mono">
                  {syncState.downloadedFiles}/{syncState.totalFiles} ({downloadPct}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--paper-recessed)]">
                <div
                  className="h-full rounded-full bg-teal-700 transition-all duration-300 dark:bg-teal-400"
                  style={{ width: `${Math.max(6, downloadPct)}%` }}
                />
              </div>
            </div>
          )}

          {/* Error detail */}
          {isError && syncState.errorDetail && (
            <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-800 dark:bg-rose-950/35 dark:text-rose-200">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="break-words">{syncState.errorDetail}</span>
            </div>
          )}

          {/* Offline helper explanation */}
          {isOffline && (
            <p className="mt-2.5 rounded-xl border border-amber-400/35 bg-amber-50/75 px-2.5 py-2 text-[11px] leading-relaxed text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              ইন্টারনেট সংযোগ না থাকায় নতুন আপডেট চেক করা যাচ্ছে না। অফলাইনেই সব প্রশ্ন, ব্যাখ্যা ও প্র্যাকটিস স্বাভাবিকভাবে ব্যবহার করতে পারবেন।
            </p>
          )}

          {/* Actions */}
          <div className="mt-3 flex flex-col gap-2">
            {syncState.pendingUiReload && (
              <button
                type="button"
                onClick={() => void applyOtaBundleNow()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-amber-700"
              >
                <Download className="h-3.5 w-3.5" />
                <span>নতুন UI আপডেট প্রস্তুত — রিস্টার্ট করুন</span>
              </button>
            )}

            {syncState.pendingReload && onApplyPendingUpdate && (
              <button
                type="button"
                disabled={applying}
                onClick={handleApplyUpdate}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-emerald-800 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{applying ? 'আপডেট প্রয়োগ হচ্ছে...' : 'আপডেট প্রয়োগ করুন'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={isBusy || isOffline}
              onClick={handleManualCheck}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-800 px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
              <span>
                {isBusy
                  ? 'চেক করা হচ্ছে...'
                  : isError
                    ? 'আবার চেষ্টা করুন'
                    : 'আপডেট চেক করুন'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
