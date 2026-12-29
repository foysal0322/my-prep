/// <reference types="vite/client" />

import {
  getNetworkStatus,
  getOtaBundleStatus,
  installOtaBundle,
  isAndroidPlatform,
  isNativePlatform,
  onNetworkStatusChange,
  resetOtaBundle,
  type NetworkStatusInfo,
} from './nativePlatform'
import {
  SYNCED_DIR,
  SYNCED_MANIFEST_PATH,
  SYNC_TMP_DIR,
  clearSyncedContentCache,
  getOfflineFsAdapter,
  normalizeRelPath,
  refreshSyncedAssetMap,
  validateJsonPayload,
  type OfflineFsAdapter,
} from './offlineContentStore'

export { validateJsonPayload }

export type SyncStatus =
  | 'idle'
  | 'offline'
  | 'checking'
  | 'downloading'
  | 'up-to-date'
  | 'updated'
  | 'error'

export interface SyncState {
  status: SyncStatus
  isOnline: boolean
  message: string
  errorDetail?: string
  lastCheckedAt: number | null
  lastSyncedAt: number | null
  downloadedFiles: number
  totalFiles: number
  updatedCount: number
  pendingReload: boolean
  pendingUiReload?: boolean
  uiUpdateVersion?: string | null
}

export interface SyncManifestFileEntry {
  sha256: string
  size: number
  type: 'json' | 'image'
}

export interface SyncManifest {
  schemaVersion: 1
  contentVersion: string
  generatedAt: string
  files: Record<string, SyncManifestFileEntry>
}

export interface RemoteFetchResult {
  ok: boolean
  status: number
  bytes: Uint8Array
}

export interface SyncDeps {
  baseUrl: string
  getNetworkStatus: () => Promise<NetworkStatusInfo>
  fetchRemoteBytes: (url: string, timeoutMs: number) => Promise<RemoteFetchResult>
  readBundledManifest: () => Promise<SyncManifest | null>
  fs: OfflineFsAdapter
  refreshAssets: () => Promise<void>
  now: () => number
  manifestTimeoutMs: number
  fileTimeoutMs: number
  maxRetries: number
  retryBaseDelayMs: number
}

export const DEFAULT_SYNC_BASE_URL =
  'https://raw.githubusercontent.com/foysal0322/my-prep/main/public'

export const DEFAULT_OTA_MANIFEST_URL =
  'https://github.com/foysal0322/my-prep/releases/download/latest-apk/ota-manifest.json'

const SYNC_META_STORAGE_KEY = 'bcs_sync_meta_v1'
const MANIFEST_TIMEOUT_MS = 10_000
const FILE_TIMEOUT_MS = 25_000
const MAX_RETRIES = 2
const RETRY_BASE_DELAY_MS = 600
const RECONNECT_DEBOUNCE_MS = 2_000
const SHA256_HEX_RE = /^[a-f0-9]{64}$/i

function readConfiguredSyncBaseUrl(): string {
  try {
    const configured =
      typeof import.meta !== 'undefined' && import.meta.env
        ? import.meta.env.VITE_SYNC_BASE_URL
        : undefined
    const trimmed = typeof configured === 'string' ? configured.trim() : ''
    return (trimmed || DEFAULT_SYNC_BASE_URL).replace(/\/+$/, '')
  } catch {
    return DEFAULT_SYNC_BASE_URL
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function validateManifestSchema(raw: unknown): raw is SyncManifest {
  if (!isPlainObject(raw)) return false
  if (raw.schemaVersion !== 1) return false
  if (typeof raw.contentVersion !== 'string' || !raw.contentVersion.trim()) return false
  if (typeof raw.generatedAt !== 'string' || !raw.generatedAt.trim()) return false
  if (!isPlainObject(raw.files)) return false

  for (const [relPath, entry] of Object.entries(raw.files)) {
    let clean: string
    try {
      clean = normalizeRelPath(relPath)
    } catch {
      return false
    }
    if (clean !== relPath) return false
    if (!clean.startsWith('data/') && !clean.startsWith('images/')) return false

    if (!isPlainObject(entry)) return false
    if (typeof entry.sha256 !== 'string' || !SHA256_HEX_RE.test(entry.sha256)) {
      return false
    }
    if (
      typeof entry.size !== 'number' ||
      !Number.isFinite(entry.size) ||
      !Number.isInteger(entry.size) ||
      entry.size < 0
    ) {
      return false
    }
    if (entry.type !== 'json' && entry.type !== 'image') {
      return false
    }
  }

  return true
}

export function diffManifestFiles(
  localManifest: SyncManifest | null,
  remoteManifest: SyncManifest
): string[] {
  const localFiles = localManifest?.files ?? {}
  const changed: string[] = []

  for (const relPath of Object.keys(remoteManifest.files).sort()) {
    const remoteEntry = remoteManifest.files[relPath]
    const localEntry = localFiles[relPath]
    if (
      !localEntry ||
      localEntry.sha256.toLowerCase() !== remoteEntry.sha256.toLowerCase() ||
      localEntry.size !== remoteEntry.size
    ) {
      changed.push(relPath)
    }
  }

  return changed
}

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle
  if (!subtle) {
    throw new Error('Web Crypto SHA-256 unavailable in this environment.')
  }
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const digest = await subtle.digest('SHA-256', copy.buffer)
  const view = new Uint8Array(digest)
  let hex = ''
  for (let i = 0; i < view.length; i += 1) {
    hex += view[i].toString(16).padStart(2, '0')
  }
  return hex
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x2000
  let binary = ''
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK_SIZE, bytes.length))
    binary += String.fromCharCode(...slice)
  }
  if (typeof btoa === 'function') {
    return btoa(binary)
  }
  // Node.js fallback for unit testing
  const maybeBuffer = (globalThis as { Buffer?: { from: (b: Uint8Array) => { toString: (enc: string) => string } } }).Buffer
  if (maybeBuffer) {
    return maybeBuffer.from(bytes).toString('base64')
  }
  throw new Error('Base64 encoder unavailable.')
}

async function defaultFetchRemoteBytes(
  url: string,
  timeoutMs: number
): Promise<RemoteFetchResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    })
    if (!res.ok) {
      return { ok: false, status: res.status, bytes: new Uint8Array(0) }
    }
    const buf = await res.arrayBuffer()
    return { ok: true, status: res.status, bytes: new Uint8Array(buf) }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s`)
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

async function defaultReadBundledManifest(): Promise<SyncManifest | null> {
  try {
    const res = await fetch('./data/sync-manifest.json', { cache: 'no-store' })
    if (!res.ok) return null
    const parsed: unknown = await res.json()
    return validateManifestSchema(parsed) ? parsed : null
  } catch {
    return null
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isNonRetryableHttpStatus(status: number): boolean {
  return status === 400 || status === 401 || status === 403 || status === 404 || status === 410
}

async function fetchBytesWithRetry(
  url: string,
  timeoutMs: number,
  deps: Pick<SyncDeps, 'fetchRemoteBytes' | 'getNetworkStatus' | 'maxRetries' | 'retryBaseDelayMs'>
): Promise<Uint8Array> {
  let lastError: Error = new Error('Network request failed')

  for (let attempt = 0; attempt <= deps.maxRetries; attempt += 1) {
    if (attempt > 0) {
      const net = await deps.getNetworkStatus()
      if (!net.connected) {
        throw new Error('OFFLINE_DURING_SYNC')
      }
      await delay(deps.retryBaseDelayMs * Math.pow(2, attempt - 1))
    }

    try {
      const res = await deps.fetchRemoteBytes(url, timeoutMs)
      if (res.ok) {
        return res.bytes
      }
      lastError = new Error(`HTTP ${res.status}`)
      if (isNonRetryableHttpStatus(res.status)) {
        throw lastError
      }
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err ?? 'Unknown error'))
      if (lastError.message === 'OFFLINE_DURING_SYNC') {
        throw lastError
      }
      if (/^HTTP (400|401|403|404|410)$/.test(lastError.message)) {
        throw lastError
      }
    }
  }

  throw lastError
}

interface PersistedSyncMeta {
  lastCheckedAt: number | null
  lastSyncedAt: number | null
}

function loadPersistedSyncMeta(): PersistedSyncMeta {
  try {
    if (typeof localStorage === 'undefined') {
      return { lastCheckedAt: null, lastSyncedAt: null }
    }
    const raw = localStorage.getItem(SYNC_META_STORAGE_KEY)
    if (!raw) return { lastCheckedAt: null, lastSyncedAt: null }
    const parsed: unknown = JSON.parse(raw)
    if (!isPlainObject(parsed)) return { lastCheckedAt: null, lastSyncedAt: null }
    return {
      lastCheckedAt:
        typeof parsed.lastCheckedAt === 'number' && Number.isFinite(parsed.lastCheckedAt)
          ? parsed.lastCheckedAt
          : null,
      lastSyncedAt:
        typeof parsed.lastSyncedAt === 'number' && Number.isFinite(parsed.lastSyncedAt)
          ? parsed.lastSyncedAt
          : null,
    }
  } catch {
    return { lastCheckedAt: null, lastSyncedAt: null }
  }
}

function savePersistedSyncMeta(meta: PersistedSyncMeta): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(SYNC_META_STORAGE_KEY, JSON.stringify(meta))
  } catch {
    /* ignore quota errors */
  }
}

const initialMeta = loadPersistedSyncMeta()
const initialOnline =
  typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
    ? navigator.onLine
    : true

let syncState: SyncState = {
  status: initialOnline ? 'idle' : 'offline',
  isOnline: initialOnline,
  message: initialOnline
    ? 'অফলাইন ডেটা প্রস্তুত'
    : 'অফলাইন মোডে চলছে — সব কনটেন্ট ডিভাইসে প্রস্তুত',
  lastCheckedAt: initialMeta.lastCheckedAt,
  lastSyncedAt: initialMeta.lastSyncedAt,
  downloadedFiles: 0,
  totalFiles: 0,
  updatedCount: 0,
  pendingReload: false,
}

type StateListener = (state: SyncState) => void
type ContentUpdatedListener = (updatedPaths: string[]) => void

const stateListeners = new Set<StateListener>()
const contentUpdatedListeners = new Set<ContentUpdatedListener>()

function emitState(): void {
  const snapshot: SyncState = { ...syncState }
  for (const listener of stateListeners) {
    try {
      listener(snapshot)
    } catch {
      /* isolate subscriber errors */
    }
  }
}

function updateState(patch: Partial<SyncState>): SyncState {
  syncState = { ...syncState, ...patch }
  emitState()
  return { ...syncState }
}

function emitContentUpdated(updatedPaths: string[]): void {
  const copy = [...updatedPaths]
  for (const listener of contentUpdatedListeners) {
    try {
      listener(copy)
    } catch {
      /* isolate subscriber errors */
    }
  }
}

async function readSyncedManifest(fs: OfflineFsAdapter): Promise<SyncManifest | null> {
  if (!fs.isAvailable()) return null
  try {
    const exists = await fs.fileExists(SYNCED_MANIFEST_PATH)
    if (!exists) return null
    const raw = await fs.readTextFile(SYNCED_MANIFEST_PATH)
    const parsed: unknown = JSON.parse(raw)
    return validateManifestSchema(parsed) ? parsed : null
  } catch {
    return null
  }
}

async function loadBaselineManifest(deps: SyncDeps): Promise<SyncManifest | null> {
  const [synced, bundled] = await Promise.all([
    readSyncedManifest(deps.fs),
    deps.readBundledManifest(),
  ])

  if (synced && bundled) {
    // If APK was updated with newer bundled content than previous synced manifest, prefer bundled
    if (
      bundled.contentVersion !== synced.contentVersion &&
      bundled.generatedAt > synced.generatedAt
    ) {
      return bundled
    }
    return synced
  }

  return synced ?? bundled
}

interface StagedFileRecord {
  relPath: string
  type: 'json' | 'image'
  textContent?: string
  base64Content?: string
}

async function commitStagedFilesAtomically(
  fs: OfflineFsAdapter,
  stagedFiles: StagedFileRecord[],
  remoteManifestText: string
): Promise<void> {
  const backupPrefix = `${SYNC_TMP_DIR}/__backup__`
  const backedUp: Array<{ relPath: string; type: 'json' | 'image' }> = []
  const newlyCreated: string[] = []

  const allTargets: Array<{
    relPath: string
    destPath: string
    type: 'json' | 'image'
    textContent?: string
    base64Content?: string
  }> = [
    ...stagedFiles.map((f) => ({
      relPath: f.relPath,
      destPath: `${SYNCED_DIR}/${f.relPath}`,
      type: f.type,
      textContent: f.textContent,
      base64Content: f.base64Content,
    })),
    {
      relPath: 'manifest.json',
      destPath: SYNCED_MANIFEST_PATH,
      type: 'json' as const,
      textContent: remoteManifestText,
    },
  ]

  try {
    // Phase 1: Back up any existing targets in bcs_synced before overwriting
    for (const target of allTargets) {
      const exists = await fs.fileExists(target.destPath)
      if (exists) {
        const backupPath = `${backupPrefix}/${target.relPath}`
        if (target.type === 'json') {
          const prevText = await fs.readTextFile(target.destPath)
          await fs.writeTextFile(backupPath, prevText)
        } else {
          const prevB64 = await fs.readBase64File(target.destPath)
          await fs.writeBase64File(backupPath, prevB64)
        }
        backedUp.push({ relPath: target.relPath, type: target.type })
      } else {
        newlyCreated.push(target.destPath)
      }
    }

    // Phase 2: Commit staged files into bcs_synced/
    for (const target of allTargets) {
      if (target.type === 'json') {
        const stagedPath = `${SYNC_TMP_DIR}/${target.relPath}`
        const stagedText = await fs.readTextFile(stagedPath)
        await fs.writeTextFile(target.destPath, stagedText)
      } else {
        const stagedPath = `${SYNC_TMP_DIR}/${target.relPath}`
        const stagedB64 = await fs.readBase64File(stagedPath)
        await fs.writeBase64File(target.destPath, stagedB64)
      }
    }
  } catch (commitErr) {
    // Full rollback: restore previous files and delete newly created files
    for (const item of backedUp) {
      try {
        const backupPath = `${backupPrefix}/${item.relPath}`
        const destPath =
          item.relPath === 'manifest.json'
            ? SYNCED_MANIFEST_PATH
            : `${SYNCED_DIR}/${item.relPath}`
        if (item.type === 'json') {
          const prevText = await fs.readTextFile(backupPath)
          await fs.writeTextFile(destPath, prevText)
        } else {
          const prevB64 = await fs.readBase64File(backupPath)
          await fs.writeBase64File(destPath, prevB64)
        }
      } catch {
        /* best-effort rollback */
      }
    }

    for (const createdPath of newlyCreated) {
      try {
        await fs.deleteFile(createdPath)
      } catch {
        /* best-effort cleanup */
      }
    }

    throw commitErr
  }
}

function buildDefaultSyncDeps(): SyncDeps {
  return {
    baseUrl: readConfiguredSyncBaseUrl(),
    getNetworkStatus,
    fetchRemoteBytes: defaultFetchRemoteBytes,
    readBundledManifest: defaultReadBundledManifest,
    fs: getOfflineFsAdapter(),
    refreshAssets: refreshSyncedAssetMap,
    now: () => Date.now(),
    manifestTimeoutMs: MANIFEST_TIMEOUT_MS,
    fileTimeoutMs: FILE_TIMEOUT_MS,
    maxRetries: MAX_RETRIES,
    retryBaseDelayMs: RETRY_BASE_DELAY_MS,
  }
}

export async function runSyncCycle(
  overrideDeps?: Partial<SyncDeps>,
  options?: { mutateGlobalState?: boolean }
): Promise<{ state: SyncState; updatedPaths: string[] }> {
  const deps: SyncDeps = { ...buildDefaultSyncDeps(), ...overrideDeps }
  const mutateGlobal = options?.mutateGlobalState ?? false

  let localState: SyncState = mutateGlobal
    ? { ...syncState }
    : {
        status: 'idle',
        isOnline: true,
        message: 'অফলাইন ডেটা প্রস্তুত',
        lastCheckedAt: null,
        lastSyncedAt: null,
        downloadedFiles: 0,
        totalFiles: 0,
        updatedCount: 0,
        pendingReload: false,
      }

  const applyPatch = (patch: Partial<SyncState>): SyncState => {
    localState = { ...localState, ...patch }
    if (mutateGlobal) {
      updateState(patch)
    }
    return localState
  }

  // 1. Offline short-circuit: zero network calls when offline
  const net = await deps.getNetworkStatus()
  if (!net.connected) {
    applyPatch({
      status: 'offline',
      isOnline: false,
      message: 'অফলাইন মোডে চলছে — সব কনটেন্ট ডিভাইসে প্রস্তুত',
      errorDetail: undefined,
      downloadedFiles: 0,
      totalFiles: 0,
    })
    return { state: localState, updatedPaths: [] }
  }

  applyPatch({
    status: 'checking',
    isOnline: true,
    message: 'নতুন আপডেট চেক করা হচ্ছে...',
    errorDetail: undefined,
    downloadedFiles: 0,
    totalFiles: 0,
  })

  const utf8Decoder = new TextDecoder('utf-8', { fatal: true })

  try {
    // 2. Fetch & validate remote manifest
    const manifestUrl = `${deps.baseUrl}/data/sync-manifest.json`
    const manifestBytes = await fetchBytesWithRetry(
      manifestUrl,
      deps.manifestTimeoutMs,
      deps
    )

    let remoteManifestRaw: unknown
    try {
      const manifestText = utf8Decoder.decode(manifestBytes)
      remoteManifestRaw = JSON.parse(manifestText)
    } catch {
      throw new Error('রিমোট ম্যানিফেস্ট JSON ফরম্যাট অবৈধ')
    }

    if (!validateManifestSchema(remoteManifestRaw)) {
      throw new Error('রিমোট ম্যানিফেস্ট স্কিমা অবৈধ')
    }

    const remoteManifest = remoteManifestRaw
    const localManifest = await loadBaselineManifest(deps)
    const changedPaths = diffManifestFiles(localManifest, remoteManifest)

    if (changedPaths.length === 0) {
      const checkedAt = deps.now()
      if (mutateGlobal) {
        savePersistedSyncMeta({
          lastCheckedAt: checkedAt,
          lastSyncedAt: localState.lastSyncedAt,
        })
      }
      applyPatch({
        status: 'up-to-date',
        isOnline: true,
        message: 'সর্বশেষ কনটেন্ট ইতিমধ্যেই আপডেট আছে',
        errorDetail: undefined,
        lastCheckedAt: checkedAt,
        downloadedFiles: 0,
        totalFiles: 0,
        updatedCount: 0,
      })
      return { state: localState, updatedPaths: [] }
    }

    // 3. Download, hash-verify, JSON-validate, and stage into bcs_sync_tmp/
    const fsAvailable = deps.fs.isAvailable()
    applyPatch({
      status: 'downloading',
      isOnline: true,
      message: `${changedPaths.length}টি ফাইল ডাউনলোড হচ্ছে...`,
      errorDetail: undefined,
      downloadedFiles: 0,
      totalFiles: changedPaths.length,
    })

    if (fsAvailable) {
      await deps.fs.rmdir(SYNC_TMP_DIR)
    }

    const stagedFiles: StagedFileRecord[] = []

    for (let i = 0; i < changedPaths.length; i += 1) {
      const relPath = changedPaths[i]
      const entry = remoteManifest.files[relPath]
      const fileUrl = `${deps.baseUrl}/${relPath}`

      const bytes = await fetchBytesWithRetry(fileUrl, deps.fileTimeoutMs, deps)

      // Byte size check
      if (bytes.byteLength !== entry.size) {
        throw new Error(
          `ফাইলের সাইজ মেলেনি (${relPath}: পাওয়া গেছে ${bytes.byteLength}B, প্রত্যাশিত ${entry.size}B)`
        )
      }

      // SHA-256 verification
      const actualHash = await computeSha256Hex(bytes)
      if (actualHash.toLowerCase() !== entry.sha256.toLowerCase()) {
        throw new Error(`SHA-256 যাচাই ব্যর্থ হয়েছে (${relPath})`)
      }

      if (entry.type === 'json') {
        let text: string
        let parsed: unknown
        try {
          text = utf8Decoder.decode(bytes)
          parsed = JSON.parse(text)
        } catch {
          throw new Error(`ডাউনলোড করা JSON ফাইল ক্ষতিগ্রস্ত (${relPath})`)
        }

        if (!validateJsonPayload(relPath, parsed)) {
          throw new Error(`JSON ডেটার কাঠামো সঠিক নয় (${relPath})`)
        }

        if (fsAvailable) {
          await deps.fs.writeTextFile(`${SYNC_TMP_DIR}/${relPath}`, text)
        }
        stagedFiles.push({ relPath, type: 'json', textContent: text })
      } else {
        const b64 = uint8ArrayToBase64(bytes)
        if (fsAvailable) {
          await deps.fs.writeBase64File(`${SYNC_TMP_DIR}/${relPath}`, b64)
        }
        stagedFiles.push({ relPath, type: 'image', base64Content: b64 })
      }

      applyPatch({
        downloadedFiles: i + 1,
        totalFiles: changedPaths.length,
        message: `ডাউনলোড হচ্ছে (${i + 1}/${changedPaths.length})...`,
      })
    }

    // 4. Atomic commit on native / FS adapter
    if (fsAvailable) {
      const serializedManifest = JSON.stringify(remoteManifest)
      await deps.fs.writeTextFile(`${SYNC_TMP_DIR}/manifest.json`, serializedManifest)
      await commitStagedFilesAtomically(deps.fs, stagedFiles, serializedManifest)
      await deps.fs.rmdir(SYNC_TMP_DIR)
      await deps.refreshAssets()
    }

    const syncedAt = deps.now()
    if (mutateGlobal) {
      savePersistedSyncMeta({
        lastCheckedAt: syncedAt,
        lastSyncedAt: syncedAt,
      })
    }

    applyPatch({
      status: 'updated',
      isOnline: true,
      message: `${changedPaths.length}টি ফাইল সফলভাবে আপডেট হয়েছে`,
      errorDetail: undefined,
      lastCheckedAt: syncedAt,
      lastSyncedAt: syncedAt,
      downloadedFiles: changedPaths.length,
      totalFiles: changedPaths.length,
      updatedCount: changedPaths.length,
    })

    if (mutateGlobal) {
      emitContentUpdated(changedPaths)
    }

    return { state: localState, updatedPaths: changedPaths }
  } catch (err) {
    // Always clean up staging directory on any failure; previous bcs_synced/ stays untouched
    if (deps.fs.isAvailable()) {
      try {
        await deps.fs.rmdir(SYNC_TMP_DIR)
      } catch {
        /* ignore cleanup failure */
      }
    }

    const detail = err instanceof Error ? err.message : String(err ?? 'Unknown sync error')
    const wentOffline =
      detail === 'OFFLINE_DURING_SYNC' || !(await deps.getNetworkStatus()).connected

    if (wentOffline) {
      applyPatch({
        status: 'offline',
        isOnline: false,
        message: 'ইন্টারনেট সংযোগ বিচ্ছিন্ন — আগের অফলাইন ডেটা অক্ষত আছে',
        errorDetail: undefined,
        downloadedFiles: 0,
        totalFiles: 0,
      })
      return { state: localState, updatedPaths: [] }
    }

    applyPatch({
      status: 'error',
      isOnline: true,
      message: 'আপডেট সিঙ্ক ব্যর্থ হয়েছে — আগের অফলাইন ডেটা নিরাপদ আছে',
      errorDetail: detail,
      lastCheckedAt: deps.now(),
      downloadedFiles: 0,
      totalFiles: 0,
    })
    return { state: localState, updatedPaths: [] }
  }
}

let inFlightSync: Promise<SyncState> | null = null

interface OtaManifest {
  schemaVersion: number
  bundleVersion: string
  minNativeVersion: number
  sha256: string
  size: number
  downloadUrl: string
}

function readConfiguredOtaManifestUrl(): string {
  try {
    const configured =
      typeof import.meta !== 'undefined' && import.meta.env
        ? (import.meta.env.VITE_OTA_MANIFEST_URL as string | undefined)
        : undefined
    return (configured?.trim() || DEFAULT_OTA_MANIFEST_URL)
  } catch {
    return DEFAULT_OTA_MANIFEST_URL
  }
}

async function checkAndStageOtaUiUpdate(): Promise<{ staged: boolean; version: string | null }> {
  if (!isAndroidPlatform()) return { staged: false, version: null }
  try {
    const status = await getOtaBundleStatus()
    if (!status) return { staged: false, version: null }

    const res = await defaultFetchRemoteBytes(readConfiguredOtaManifestUrl(), MANIFEST_TIMEOUT_MS)
    if (!res.ok) return { staged: false, version: null }

    const parsed = JSON.parse(new TextDecoder().decode(res.bytes)) as Partial<OtaManifest>
    if (
      parsed.schemaVersion !== 1 ||
      typeof parsed.bundleVersion !== 'string' ||
      !parsed.bundleVersion ||
      typeof parsed.minNativeVersion !== 'number' ||
      typeof parsed.sha256 !== 'string' ||
      typeof parsed.downloadUrl !== 'string'
    ) {
      return { staged: false, version: null }
    }

    if (status.nativeVersion < parsed.minNativeVersion) {
      return { staged: false, version: null }
    }

    if (status.activeVersion === parsed.bundleVersion) {
      return { staged: false, version: null }
    }

    await installOtaBundle({
      url: parsed.downloadUrl,
      sha256: parsed.sha256,
      version: parsed.bundleVersion,
    })

    return { staged: true, version: parsed.bundleVersion }
  } catch {
    return { staged: false, version: null }
  }
}

export function triggerManualSync(): Promise<SyncState> {
  if (inFlightSync) {
    return inFlightSync
  }

  const run = runSyncCycle(undefined, { mutateGlobalState: true })
    .then(async ({ state }) => {
      if (state.isOnline && (state.status === 'up-to-date' || state.status === 'updated')) {
        const ota = await checkAndStageOtaUiUpdate()
        if (ota.staged) {
          updateState({
            pendingUiReload: true,
            uiUpdateVersion: ota.version,
          })
        }
      }
      return getSyncState()
    })
    .finally(() => {
      inFlightSync = null
    })

  inFlightSync = run
  return run
}

export function getSyncState(): SyncState {
  return { ...syncState }
}

export function subscribeSyncState(cb: (state: SyncState) => void): () => void {
  stateListeners.add(cb)
  return () => {
    stateListeners.delete(cb)
  }
}

export function onContentUpdated(cb: (updatedPaths: string[]) => void): () => void {
  contentUpdatedListeners.add(cb)
  return () => {
    contentUpdatedListeners.delete(cb)
  }
}

export function markPendingReload(pending: boolean): void {
  if (syncState.pendingReload === pending) return
  updateState({ pendingReload: pending })
}

export async function resetSyncCacheAndState(): Promise<void> {
  await clearSyncedContentCache()
  await resetOtaBundle()
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(SYNC_META_STORAGE_KEY)
    }
  } catch {
    /* ignore */
  }

  const net = await getNetworkStatus()
  updateState({
    status: net.connected ? 'idle' : 'offline',
    isOnline: net.connected,
    message: net.connected
      ? 'সিঙ্ক ক্যাশ রিসেট করা হয়েছে — বিল্ট-ইন অফলাইন ডেটা চালু'
      : 'অফলাইন মোডে চলছে — বিল্ট-ইন ডেটা প্রস্তুত',
    errorDetail: undefined,
    lastCheckedAt: null,
    lastSyncedAt: null,
    downloadedFiles: 0,
    totalFiles: 0,
    updatedCount: 0,
    pendingReload: false,
    pendingUiReload: false,
    uiUpdateVersion: null,
  })
}

export function startSyncLifecycle(): () => void {
  let disposed = false
  let prevOnline = syncState.isOnline
  let launchTimer: ReturnType<typeof setTimeout> | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let removeNetListener: (() => void) | null = null

  const clearTimers = () => {
    if (launchTimer !== null) {
      clearTimeout(launchTimer)
      launchTimer = null
    }
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
  }

  // Initial network status & auto-check after first paint
  void getNetworkStatus()
    .then((net) => {
      if (disposed) return
      prevOnline = net.connected
      if (!net.connected) {
        updateState({
          status: 'offline',
          isOnline: false,
          message: 'অফলাইন মোডে চলছে — সব কনটেন্ট ডিভাইসে প্রস্তুত',
          errorDetail: undefined,
        })
        return
      }

      updateState({ isOnline: true })
      // Auto-check shortly after mount so offline startup stays instantaneous
      const delayMs = isNativePlatform() ? 250 : 400
      launchTimer = setTimeout(() => {
        launchTimer = null
        if (!disposed) {
          void triggerManualSync()
        }
      }, delayMs)
    })
    .catch(() => {
      /* ignore */
    })

  // Listen for offline -> online transitions with 2s debounce
  void onNetworkStatusChange((connected) => {
    if (disposed) return

    if (!connected) {
      prevOnline = false
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer)
        reconnectTimer = null
      }
      if (syncState.status !== 'downloading') {
        updateState({
          status: 'offline',
          isOnline: false,
          message: 'অফলাইন মোডে চলছে — সব কনটেন্ট ডিভাইসে প্রস্তুত',
          errorDetail: undefined,
        })
      } else {
        updateState({ isOnline: false })
      }
      return
    }

    const wasOffline = !prevOnline
    prevOnline = true
    updateState({
      isOnline: true,
      ...(syncState.status === 'offline'
        ? { status: 'idle', message: 'অনলাইন সংযোগ পাওয়া গেছে' }
        : {}),
    })

    if (wasOffline) {
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer)
      }
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null
        if (!disposed) {
          void triggerManualSync()
        }
      }, RECONNECT_DEBOUNCE_MS)
    }
  })
    .then((cleanup) => {
      if (disposed) {
        cleanup()
      } else {
        removeNetListener = cleanup
      }
    })
    .catch(() => {
      /* ignore */
    })

  return () => {
    disposed = true
    clearTimers()
    if (removeNetListener) {
      removeNetListener()
      removeNetListener = null
    }
  }
}
