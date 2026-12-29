import { Preferences } from '@capacitor/preferences'
import { isNativePlatform } from './nativePlatform'

export const MANAGED_STORAGE_KEYS: readonly string[] = [
  'bcs_archive_bookmarks_v1',
  'bcs_archive_mistakes_v1',
  'bcs_archive_practice_v1',
  'bcs_archive_theme_v1',
  'bcs_archive_filters_v1',
  'bcs_prep_progress_v1',
] as const

type StorageWarningListener = (msg: string) => void

const warningListeners = new Set<StorageWarningListener>()

function emitStorageWarning(msg: string): void {
  for (const listener of warningListeners) {
    try {
      listener(msg)
    } catch {
      /* isolate subscriber errors */
    }
  }
}

export function onStorageWarning(cb: (msg: string) => void): () => void {
  warningListeners.add(cb)
  return () => {
    warningListeners.delete(cb)
  }
}

function hasLocalStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null
  } catch {
    return false
  }
}

async function hydrateAllKeys(): Promise<void> {
  if (!hasLocalStorage()) return

  await Promise.all(
    MANAGED_STORAGE_KEYS.map(async (key) => {
      try {
        let localVal: string | null = null
        try {
          localVal = localStorage.getItem(key)
        } catch {
          localVal = null
        }

        const prefRes = await Preferences.get({ key })
        const prefVal = prefRes.value

        if (localVal === null && prefVal !== null) {
          // Restore key evicted from WebView localStorage
          try {
            localStorage.setItem(key, prefVal)
          } catch {
            emitStorageWarning('ডিভাইস স্টোরেজ থেকে অগ্রগতি পুনরুদ্ধারে সমস্যা হয়েছে।')
          }
        } else if (localVal !== null && prefVal !== localVal) {
          // Backfill Preferences so native store matches localStorage
          await Preferences.set({ key, value: localVal })
        }
      } catch {
        /* Keep startup resilient if a single key fails */
      }
    })
  )
}

export async function hydrateStorageFromNative(timeoutMs: number = 1500): Promise<void> {
  if (!isNativePlatform() || !hasLocalStorage()) {
    return
  }

  let timer: ReturnType<typeof setTimeout> | null = null
  const timeoutPromise = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, Math.max(100, timeoutMs))
  })

  try {
    await Promise.race([hydrateAllKeys(), timeoutPromise])
  } catch {
    /* Never block app startup on hydration errors */
  } finally {
    if (timer !== null) {
      clearTimeout(timer)
    }
  }
}

export function persistStorageKey(key: string, serializedValue: string): void {
  if (hasLocalStorage()) {
    try {
      localStorage.setItem(key, serializedValue)
    } catch (err) {
      const isQuota =
        err instanceof Error &&
        (err.name === 'QuotaExceededError' || /quota/i.test(err.message))
      emitStorageWarning(
        isQuota
          ? 'ডিভাইস স্টোরেজ পূর্ণ হয়ে গেছে — অগ্রগতি সংরক্ষণ করা যায়নি।'
          : 'লোকাল স্টোরেজে অগ্রগতি সংরক্ষণ করতে সমস্যা হয়েছে।'
      )
    }
  }

  if (isNativePlatform()) {
    void Preferences.set({ key, value: serializedValue }).catch(() => {
      emitStorageWarning('অফলাইন ব্যাকআপ স্টোরেজে অগ্রগতি মিরর করতে সমস্যা হয়েছে।')
    })
  }
}

export function removeStorageKey(key: string): void {
  if (hasLocalStorage()) {
    try {
      localStorage.removeItem(key)
    } catch {
      /* ignore */
    }
  }

  if (isNativePlatform()) {
    void Preferences.remove({ key }).catch(() => {
      /* ignore */
    })
  }
}
