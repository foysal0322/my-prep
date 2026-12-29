import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  HardDriveDownload,
  Share2,
  Upload,
  X,
} from 'lucide-react'
import type { ImportProgressResult } from '../../types/prep'
import { toBnNum } from '../../lib/prepThemes'
import { isNativePlatform, shareTextFileNative } from '../../lib/nativePlatform'

export interface ProgressBackupModalProps {
  isOpen: boolean
  onClose: () => void
  exportAllProgress: () => string
  importAllProgress: (
    rawJson: string,
    onArchiveReload?: () => void
  ) => ImportProgressResult
  onArchiveReload?: () => void
  statsSummary?: {
    completedTopics: number
    totalTopics: number
    flashcardsReviewed: number
    bookmarks: number
    mistakes: number
    dailyStreak: number
  }
}

function getBackupDateStamp(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function ProgressBackupModal({
  isOpen,
  onClose,
  exportAllProgress,
  importAllProgress,
  onArchiveReload,
  statsSummary,
}: ProgressBackupModalProps) {
  const [rawJsonInput, setRawJsonInput] = useState('')
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null)
  const [downloadNotice, setDownloadNotice] = useState<{
    kind: 'success' | 'info' | 'error'
    text: string
  } | null>(null)
  const [exporting, setExporting] = useState(false)
  const [copied, setCopied] = useState(false)
  const [importResult, setImportResult] = useState<ImportProgressResult | null>(
    null
  )
  const fileInputRef = useRef<HTMLInputElement>(null)
  const nativeApp = isNativePlatform()

  useEffect(() => {
    if (!isOpen) return
    setDownloadNotice(null)
    setCopied(false)
    setImportResult(null)
  }, [isOpen])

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
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  const handleDownloadBackup = async () => {
    if (exporting) return
    try {
      const json = exportAllProgress()
      const fileName = `bcs-prep-backup-${getBackupDateStamp()}.json`

      if (nativeApp) {
        setExporting(true)
        const result = await shareTextFileNative(
          fileName,
          json,
          'BCS Archive Progress Backup'
        )
        if (result.shared) {
          setDownloadNotice({
            kind: 'success',
            text: `${fileName} শেয়ার শিট সম্পন্ন হয়েছে। পছন্দের ফোল্ডার বা অ্যাপে সংরক্ষণ করুন।`,
          })
        } else if (result.cancelled) {
          setDownloadNotice({
            kind: 'info',
            text: 'ব্যাকআপ শেয়ার বাতিল করা হয়েছে। প্রয়োজনে আবার চেষ্টা করুন বা JSON কপি করুন।',
          })
        } else {
          setDownloadNotice({
            kind: 'error',
            text: `ব্যাকআপ শেয়ার করা যায়নি${result.error ? ` (${result.error})` : ''}। নিচের কপি বাটন ব্যবহার করুন।`,
          })
        }
        return
      }

      const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = fileName
      document.body.appendChild(anchor)
      anchor.click()
      document.body.removeChild(anchor)
      URL.revokeObjectURL(url)
      setDownloadNotice({
        kind: 'success',
        text: `${fileName} ডাউনলোড সম্পন্ন হয়েছে।`,
      })
    } catch {
      setDownloadNotice({
        kind: 'error',
        text: 'ব্যাকআপ এক্সপোর্ট করা যায়নি; নিচের কপি বাটন ব্যবহার করুন।',
      })
    } finally {
      setExporting(false)
    }
  }

  const handleCopyJson = async () => {
    try {
      const json = exportAllProgress()
      await navigator.clipboard.writeText(json)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      setDownloadNotice({
        kind: 'error',
        text: 'ক্লিপবোর্ডে কপি করা যায়নি। অনুগ্রহ করে ব্যাকআপ এক্সপোর্ট বাটন ব্যবহার করুন।',
      })
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setSelectedFileName(file.name)
    setImportResult(null)

    const reader = new FileReader()
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : ''
      setRawJsonInput(content)
    }
    reader.onerror = () => {
      setImportResult({
        ok: false,
        error: 'ফাইল পড়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      })
    }
    reader.readAsText(file, 'utf-8')
  }

  const handleRestore = () => {
    const trimmed = rawJsonInput.trim()
    if (!trimmed) {
      setImportResult({
        ok: false,
        error: 'রিস্টোর করার জন্য একটি JSON ফাইল নির্বাচন করুন অথবা JSON টেক্সট পেস্ট করুন।',
      })
      return
    }
    const result = importAllProgress(trimmed, onArchiveReload)
    setImportResult(result)
    if (result.ok) {
      setRawJsonInput('')
      setSelectedFileName(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="অগ্রগতি ব্যাকআপ ও রিস্টোর"
      onClick={onClose}
    >
      <div
        className="editorial-card relative flex max-h-[92vh] sm:max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--paper-border)] px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300">
              <HardDriveDownload className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--ink-primary)]">
                অগ্রগতি ব্যাকআপ ও রিস্টোর
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                প্রস্তুতি, ফ্ল্যাশকার্ড SRS, বুকমার্ক ও মিস্টেক তালিকা JSON ফাইলে সংরক্ষণ করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]"
            aria-label="বন্ধ করুন"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-5 py-4 space-y-5">
          {/* Current Device Summary */}
          {statsSummary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2">
                <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">
                  সম্পন্ন টপিক
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold text-[var(--ink-primary)]">
                  {toBnNum(statsSummary.completedTopics)}/{toBnNum(statsSummary.totalTopics)}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2">
                <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">
                  ফ্ল্যাশকার্ড SRS
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold text-violet-700 dark:text-violet-300">
                  {toBnNum(statsSummary.flashcardsReviewed)}টি
                </div>
              </div>
              <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2">
                <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">
                  বুকমার্ক
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold text-teal-800 dark:text-teal-300">
                  {toBnNum(statsSummary.bookmarks)}টি
                </div>
              </div>
              <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2">
                <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">
                  মিস্টেক তালিকা
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold text-rose-700 dark:text-rose-300">
                  {toBnNum(statsSummary.mistakes)}টি
                </div>
              </div>
            </div>
          )}

          {/* Export Section */}
          <section className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-bg)]/80 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Download className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                ১. ব্যাকআপ এক্সপোর্ট (ডাউনলোড)
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              মোবাইল বা ব্রাউজার পরিবর্তন করলে অগ্রগতি হারানো এড়াতে নিয়মিত ব্যাকআপ ডাউনলোড করে রাখুন।
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={exporting}
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-800 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-teal-900 disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
              >
                {nativeApp ? (
                  <Share2 className="h-3.5 w-3.5" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>
                  {exporting
                    ? 'প্রস্তুত হচ্ছে...'
                    : nativeApp
                      ? 'JSON ব্যাকআপ শেয়ার / সেভ করুন'
                      : 'JSON ব্যাকআপ ডাউনলোড করুন'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] px-3.5 py-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-recessed)]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span className="text-emerald-700 dark:text-emerald-400">
                      কপি হয়েছে!
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    <span>JSON কপি করুন</span>
                  </>
                )}
              </button>
            </div>
            {downloadNotice && (
              <div
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  downloadNotice.kind === 'error'
                    ? 'border-rose-500/35 bg-rose-50 text-rose-800 dark:bg-rose-950/35 dark:text-rose-200'
                    : downloadNotice.kind === 'info'
                      ? 'border-amber-500/35 bg-amber-50 text-amber-900 dark:bg-amber-950/35 dark:text-amber-200'
                      : 'border-emerald-500/30 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/35 dark:text-emerald-300'
                }`}
              >
                {downloadNotice.kind === 'error' ? (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{downloadNotice.text}</span>
              </div>
            )}
          </section>

          {/* Import / Restore Section */}
          <section className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-bg)]/80 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Upload className="h-4 w-4 text-amber-700 dark:text-amber-400" />
              <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                ২. ব্যাকআপ রিস্টোর (ইমপোর্ট)
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              আগে সংরক্ষিত <code className="rounded bg-[var(--paper-recessed)] px-1 py-0.5 text-[11px]">.json</code> ব্যাকআপ ফাইল নির্বাচন করুন অথবা নিচের ঘরে JSON পেস্ট করে রিস্টোর করুন।
            </p>

            {/* File Picker */}
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
                id="bcs-prep-backup-file-input"
              />
              <label
                htmlFor="bcs-prep-backup-file-input"
                className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--paper-border)] bg-[var(--paper-card)] px-4 py-3 transition-colors hover:border-teal-600/60 hover:bg-[var(--paper-recessed)]/50"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileJson className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
                  <span className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                    {selectedFileName
                      ? `নির্বাচিত ফাইল: ${selectedFileName}`
                      : 'JSON ব্যাকআপ ফাইল নির্বাচন করুন...'}
                  </span>
                </div>
                <span className="shrink-0 rounded-lg bg-[var(--paper-recessed)] px-2.5 py-1 text-[11px] font-bold text-teal-800 dark:text-teal-300">
                  ব্রাউজ করুন
                </span>
              </label>
            </div>

            {/* Paste JSON Textarea */}
            <div>
              <label
                htmlFor="bcs-prep-backup-json-textarea"
                className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)]"
              >
                অথবা ব্যাকআপ JSON সরাসরি পেস্ট করুন
              </label>
              <textarea
                id="bcs-prep-backup-json-textarea"
                rows={4}
                value={rawJsonInput}
                onChange={(e) => {
                  setRawJsonInput(e.target.value)
                  if (importResult) setImportResult(null)
                }}
                placeholder='{"schemaVersion": 1, "app": "bcs-question-bank-web", ...}'
                className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] p-3 font-mono text-[11.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            {/* Result Banner */}
            {importResult && (
              <div
                className={`rounded-xl border p-3.5 text-xs ${
                  importResult.ok
                    ? 'border-emerald-500/35 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-200'
                    : 'border-rose-500/35 bg-rose-50 text-rose-900 dark:bg-rose-950/35 dark:text-rose-200'
                }`}
              >
                {importResult.ok && importResult.summary ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 font-bold">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>অগ্রগতি সফলভাবে রিস্টোর করা হয়েছে!</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px]">
                      <div className="rounded-lg bg-white/70 dark:bg-black/20 px-2.5 py-1">
                        সম্পন্ন টপিক:{' '}
                        <strong>{toBnNum(importResult.summary.completedTopics)}</strong>
                      </div>
                      <div className="rounded-lg bg-white/70 dark:bg-black/20 px-2.5 py-1">
                        ফ্ল্যাশকার্ড:{' '}
                        <strong>{toBnNum(importResult.summary.flashcardsReviewed)}</strong>
                      </div>
                      <div className="rounded-lg bg-white/70 dark:bg-black/20 px-2.5 py-1">
                        কনসেপ্ট উত্তর:{' '}
                        <strong>{toBnNum(importResult.summary.conceptAnswers)}</strong>
                      </div>
                      <div className="rounded-lg bg-white/70 dark:bg-black/20 px-2.5 py-1">
                        আর্কাইভ উত্তর:{' '}
                        <strong>{toBnNum(importResult.summary.archiveAnswers)}</strong>
                      </div>
                      <div className="rounded-lg bg-white/70 dark:bg-black/20 px-2.5 py-1">
                        বুকমার্ক:{' '}
                        <strong>{toBnNum(importResult.summary.bookmarks)}</strong>
                      </div>
                      <div className="rounded-lg bg-white/70 dark:bg-black/20 px-2.5 py-1">
                        মিস্টেক:{' '}
                        <strong>{toBnNum(importResult.summary.mistakes)}</strong>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2 font-semibold">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                    <span>
                      {importResult.error || 'ব্যাকআপ ফাইলটি রিস্টোর করা যায়নি।'}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-[var(--ink-muted)]">
                রিস্টোর করলে বর্তমান লোকাল ডেটা ব্যাকআপের ডেটা দিয়ে আপডেট হবে।
              </span>
              <button
                type="button"
                onClick={handleRestore}
                disabled={!rawJsonInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>অগ্রগতি রিস্টোর করুন</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
