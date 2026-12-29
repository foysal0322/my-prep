import { Capacitor, registerPlugin } from '@capacitor/core'
import { App } from '@capacitor/app'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Network } from '@capacitor/network'
import { Share } from '@capacitor/share'
import { SplashScreen } from '@capacitor/splash-screen'
import { StatusBar, Style } from '@capacitor/status-bar'

interface SystemBarsPlugin {
  setTheme(options: { dark: boolean }): Promise<void>
}

interface WebBundleStatus {
  activeVersion: string
  nativeVersion: number
  pendingVerify: boolean
}

interface WebBundlePlugin {
  getStatus(): Promise<WebBundleStatus>
  installBundle(options: { url: string; sha256: string; version: string }): Promise<{ installed: boolean; version: string }>
  confirmBoot(): Promise<void>
  applyNow(): Promise<void>
  resetToBuiltin(): Promise<void>
}

const SystemBars = registerPlugin<SystemBarsPlugin>('SystemBars')
const WebBundle = registerPlugin<WebBundlePlugin>('WebBundle')

export interface NetworkStatusInfo {
  connected: boolean
  connectionType: string
}

export interface NativeShareResult {
  shared: boolean
  cancelled?: boolean
  error?: string
}

export function isNativePlatform(): boolean {
  try {
    return typeof window !== 'undefined' && Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

export function isAndroidPlatform(): boolean {
  try {
    return isNativePlatform() && Capacitor.getPlatform() === 'android'
  } catch {
    return false
  }
}

export async function getNetworkStatus(): Promise<NetworkStatusInfo> {
  if (isNativePlatform()) {
    try {
      const status = await Network.getStatus()
      return {
        connected: Boolean(status.connected),
        connectionType: status.connectionType || (status.connected ? 'unknown' : 'none'),
      }
    } catch {
      // Fall through to navigator.onLine fallback
    }
  }

  const connected =
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : true

  return {
    connected,
    connectionType: connected ? 'unknown' : 'none',
  }
}

export async function onNetworkStatusChange(
  cb: (connected: boolean) => void
): Promise<() => void> {
  if (isNativePlatform()) {
    try {
      const handle = await Network.addListener('networkStatusChange', (status) => {
        try {
          cb(Boolean(status.connected))
        } catch {
          /* isolate subscriber errors */
        }
      })
      return () => {
        void handle.remove().catch(() => {
          /* ignore */
        })
      }
    } catch {
      // Fall through to window events
    }
  }

  if (typeof window === 'undefined') {
    return () => {}
  }

  const onOnline = () => {
    try {
      cb(true)
    } catch {
      /* ignore */
    }
  }
  const onOffline = () => {
    try {
      cb(false)
    } catch {
      /* ignore */
    }
  }

  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)

  return () => {
    window.removeEventListener('online', onOnline)
    window.removeEventListener('offline', onOffline)
  }
}

export async function syncStatusBarTheme(theme: 'light' | 'dark'): Promise<void> {
  if (!isNativePlatform()) return

  if (isAndroidPlatform()) {
    try {
      await SystemBars.setTheme({ dark: theme === 'dark' })
    } catch {
      /* Fallback to StatusBar plugin below */
    }
  }

  try {
    // Style.Dark = light text for dark backgrounds; Style.Light = dark text for light backgrounds
    await StatusBar.setStyle({
      style: theme === 'dark' ? Style.Dark : Style.Light,
    })
  } catch {
    /* StatusBar style unsupported on this device/API */
  }

  if (isAndroidPlatform()) {
    try {
      await StatusBar.setBackgroundColor({
        color: theme === 'dark' ? '#111318' : '#faf8f4',
      })
    } catch {
      /* Edge-to-edge Android 15+ may ignore setBackgroundColor */
    }
  }
}

export async function hideSplashScreen(): Promise<void> {
  if (!isNativePlatform()) return
  try {
    await SplashScreen.hide()
  } catch {
    /* ignore if already hidden or unavailable */
  }
}

export async function registerAndroidBackButton(
  handler: () => boolean | Promise<boolean>
): Promise<() => void> {
  if (!isAndroidPlatform()) {
    return () => {}
  }

  try {
    const handle = await App.addListener('backButton', () => {
      void Promise.resolve()
        .then(() => handler())
        .catch(() => {
          /* prevent unhandled rejection in back button listener */
        })
    })
    return () => {
      void handle.remove().catch(() => {
        /* ignore */
      })
    }
  } catch {
    return () => {}
  }
}

export async function exitNativeApp(): Promise<void> {
  if (!isNativePlatform()) return
  try {
    await App.exitApp()
  } catch {
    /* ignore */
  }
}

function sanitizeShareFileName(fileName: string): string {
  const cleaned = fileName
    .replace(/[/\\:*?"<>|]/g, '_')
    .replace(/\.\.+/g, '.')
    .trim()
  return cleaned || 'bcs-archive-backup.json'
}

function isUserCancellationError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '')
  return /cancel|abort|dismiss/i.test(msg)
}

export async function shareTextFileNative(
  fileName: string,
  content: string,
  title?: string
): Promise<NativeShareResult> {
  if (!isNativePlatform()) {
    return {
      shared: false,
      error: 'নেটিভ শেয়ার শুধুমাত্র মোবাইল অ্যাপে পাওয়া যায়।',
    }
  }

  const safeName = sanitizeShareFileName(fileName)
  const shareTitle = title?.trim() || 'BCS Archive Progress Backup'

  try {
    const writeRes = await Filesystem.writeFile({
      path: safeName,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
      recursive: true,
    })

    let fileUri = writeRes.uri
    if (!fileUri) {
      const uriRes = await Filesystem.getUri({
        path: safeName,
        directory: Directory.Cache,
      })
      fileUri = uriRes.uri
    }

    await Share.share({
      title: shareTitle,
      text: shareTitle,
      files: [fileUri],
      dialogTitle: shareTitle,
    })

    return { shared: true }
  } catch (err) {
    if (isUserCancellationError(err)) {
      return { shared: false, cancelled: true }
    }
    const detail = err instanceof Error ? err.message : String(err ?? 'Unknown share error')
    return { shared: false, error: detail }
  }
}

export async function getOtaBundleStatus(): Promise<WebBundleStatus | null> {
  if (!isAndroidPlatform()) return null
  try {
    return await WebBundle.getStatus()
  } catch {
    return null
  }
}

export async function installOtaBundle(options: {
  url: string
  sha256: string
  version: string
}): Promise<{ installed: boolean; version: string }> {
  return WebBundle.installBundle(options)
}

export async function confirmOtaBoot(): Promise<void> {
  if (!isAndroidPlatform()) return
  try {
    await WebBundle.confirmBoot()
  } catch {
    /* ignore */
  }
}

export async function applyOtaBundleNow(): Promise<void> {
  if (!isAndroidPlatform()) return
  await WebBundle.applyNow()
}

export async function resetOtaBundle(): Promise<void> {
  if (!isAndroidPlatform()) return
  try {
    await WebBundle.resetToBuiltin()
  } catch {
    /* ignore */
  }
}
