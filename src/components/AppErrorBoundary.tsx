import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react'
import { resetSyncCacheAndState } from '../lib/syncManager'

interface AppErrorBoundaryProps {
  children: ReactNode
}

interface AppErrorBoundaryState {
  hasError: boolean
  errorMessage: string
  errorStack: string
  resettingCache: boolean
  resetNotice: string | null
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  constructor(props: AppErrorBoundaryProps) {
    super(props)
    this.state = {
      hasError: false,
      errorMessage: '',
      errorStack: '',
      resettingCache: false,
      resetNotice: null,
    }
  }

  static getDerivedStateFromError(error: Error): Partial<AppErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'অপ্রত্যাশিত ত্রুটি ঘটেছে (Unexpected application error)',
      errorStack: error?.stack || '',
    }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[AppErrorBoundary] Uncaught render error:', error, errorInfo)
  }

  private handleReload = () => {
    window.location.reload()
  }

  private handleResetSyncCache = async () => {
    if (this.state.resettingCache) return
    this.setState({ resettingCache: true, resetNotice: null })
    try {
      await resetSyncCacheAndState()
      window.location.reload()
    } catch (err) {
      this.setState({
        resettingCache: false,
        resetNotice:
          err instanceof Error
            ? `ক্যাশ রিসেট ব্যর্থ হয়েছে: ${err.message}`
            : 'সিঙ্ক ক্যাশ রিসেট করা যায়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।',
      })
    }
  }

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--paper-bg)] px-4 py-8 text-[var(--ink-primary)] pt-safe pb-safe">
        <div className="editorial-card w-full max-w-md rounded-2xl p-6 shadow-md">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[var(--ink-primary)]">
                অ্যাপ লোড করতে সমস্যা হয়েছে
              </h1>
              <p className="text-xs text-[var(--ink-muted)]">
                Something went wrong while rendering this screen
              </p>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
            অপ্রত্যাশিত ত্রুটির কারণে এই অংশটি দেখানো যায়নি। নিচের বাটনে ট্যাপ করে আবার চেষ্টা করুন অথবা সিঙ্ক ক্যাশ রিসেট করে বিল্ট-ইন অফলাইন ডেটায় ফিরে যান।
          </p>

          <div className="mt-3 rounded-xl border border-teal-600/25 bg-teal-50/70 px-3 py-2 text-[11.5px] font-medium text-teal-900 dark:bg-teal-950/35 dark:text-teal-200">
            আপনার সব বুকমার্ক, ভুলের তালিকা ও পড়ার অগ্রগতি নিরাপদ ও অক্ষত থাকবে।
          </div>

          {this.state.resetNotice && (
            <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:bg-rose-950/35 dark:text-rose-200">
              {this.state.resetNotice}
            </div>
          )}

          <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-800 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-teal-900 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>পুনরায় চেষ্টা করুন</span>
            </button>
            <button
              type="button"
              disabled={this.state.resettingCache}
              onClick={this.handleResetSyncCache}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)] px-4 py-2.5 text-xs font-bold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-border)]/60 disabled:opacity-50"
            >
              <RotateCcw
                className={`h-3.5 w-3.5 ${this.state.resettingCache ? 'animate-spin' : ''}`}
              />
              <span>
                {this.state.resettingCache ? 'রিসেট হচ্ছে...' : 'সিঙ্ক ক্যাশ রিসেট করুন'}
              </span>
            </button>
          </div>

          {this.state.errorMessage && (
            <details className="mt-4 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-[11px] text-[var(--ink-muted)]">
              <summary className="cursor-pointer font-semibold hover:text-[var(--ink-primary)]">
                কারিগরি বিবরণ (Technical Details)
              </summary>
              <p className="mt-2 break-words font-mono text-[11px] text-rose-700 dark:text-rose-300">
                {this.state.errorMessage}
              </p>
              {this.state.errorStack && (
                <pre className="mt-1.5 max-h-28 overflow-auto whitespace-pre-wrap break-all font-mono text-[10px] opacity-80">
                  {this.state.errorStack}
                </pre>
              )}
            </details>
          )}
        </div>
      </div>
    )
  }
}
