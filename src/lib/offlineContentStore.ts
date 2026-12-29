import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { isNativePlatform } from './nativePlatform'

export const SYNCED_DIR = 'bcs_synced'
export const SYNC_TMP_DIR = 'bcs_sync_tmp'
export const SYNCED_MANIFEST_PATH = `${SYNCED_DIR}/manifest.json`

export interface OfflineFsDirEntry {
  name: string
  type: 'file' | 'directory'
  uri?: string
}

export interface OfflineFsAdapter {
  isAvailable(): boolean
  fileExists(path: string): Promise<boolean>
  readTextFile(path: string): Promise<string>
  readBase64File(path: string): Promise<string>
  writeTextFile(path: string, content: string): Promise<void>
  writeBase64File(path: string, base64Data: string): Promise<void>
  deleteFile(path: string): Promise<void>
  rmdir(path: string): Promise<void>
  readdir(path: string): Promise<OfflineFsDirEntry[]>
  getFileSrcUrl(path: string, entryUri?: string): Promise<string | null>
}

export interface BundledFetchResponse {
  ok: boolean
  status: number
  json: () => Promise<unknown>
  text: () => Promise<string>
}

export type BundledFetcher = (url: string) => Promise<BundledFetchResponse>

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function normalizeRelPath(relPath: string): string {
  const normalized = relPath
    .trim()
    .replace(/\\/g, '/')
    .replace(/^(\.\/|\/)+/, '')
    .replace(/\/{2,}/g, '/')

  if (!normalized || normalized.split('/').some((seg) => seg === '..')) {
    throw new Error(`Invalid relative content path: ${relPath}`)
  }

  return normalized
}

export function validateJsonPayload(relPath: string, parsed: unknown): boolean {
  let clean: string
  try {
    clean = normalizeRelPath(relPath)
  } catch {
    return false
  }

  if (clean === 'data/questions.json') {
    if (!Array.isArray(parsed) || parsed.length === 0) return false
    const first = parsed[0]
    return (
      isPlainObject(first) &&
      typeof first.uid === 'string' &&
      typeof first.question === 'string'
    )
  }

  if (clean === 'data/meta.json') {
    return (
      isPlainObject(parsed) &&
      isPlainObject(parsed.stats) &&
      Array.isArray(parsed.exams) &&
      parsed.exams.length > 0 &&
      Array.isArray(parsed.subjects) &&
      parsed.subjects.length > 0
    )
  }

  if (clean === 'data/prep/index.json') {
    return (
      isPlainObject(parsed) &&
      Array.isArray(parsed.subjects) &&
      parsed.subjects.length > 0
    )
  }

  if (clean === 'data/prep/constitution.json' || clean === 'data/prep/predicted_52nd.json') {
    return Array.isArray(parsed) && parsed.length > 0
  }

  if (clean.startsWith('data/prep/') && clean.endsWith('.json')) {
    return (
      isPlainObject(parsed) &&
      typeof parsed.subjectSlug === 'string' &&
      Array.isArray(parsed.topics)
    )
  }

  return parsed !== null && typeof parsed === 'object'
}

async function readResultAsString(data: string | Blob): Promise<string> {
  if (typeof data === 'string') return data
  return data.text()
}

function isNotFoundError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '')
  return /not exist|not found|enoent|no such file/i.test(msg)
}

const capacitorFsAdapter: OfflineFsAdapter = {
  isAvailable(): boolean {
    return isNativePlatform()
  },

  async fileExists(path: string): Promise<boolean> {
    try {
      await Filesystem.stat({ path, directory: Directory.Data })
      return true
    } catch {
      return false
    }
  },

  async readTextFile(path: string): Promise<string> {
    const res = await Filesystem.readFile({
      path,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    })
    return readResultAsString(res.data)
  },

  async readBase64File(path: string): Promise<string> {
    const res = await Filesystem.readFile({
      path,
      directory: Directory.Data,
    })
    return readResultAsString(res.data)
  },

  async writeTextFile(path: string, content: string): Promise<void> {
    await Filesystem.writeFile({
      path,
      data: content,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
      recursive: true,
    })
  },

  async writeBase64File(path: string, base64Data: string): Promise<void> {
    await Filesystem.writeFile({
      path,
      data: base64Data,
      directory: Directory.Data,
      recursive: true,
    })
  },

  async deleteFile(path: string): Promise<void> {
    try {
      await Filesystem.deleteFile({ path, directory: Directory.Data })
    } catch (err) {
      if (!isNotFoundError(err)) throw err
    }
  },

  async rmdir(path: string): Promise<void> {
    try {
      await Filesystem.rmdir({
        path,
        directory: Directory.Data,
        recursive: true,
      })
    } catch (err) {
      if (!isNotFoundError(err)) throw err
    }
  },

  async readdir(path: string): Promise<OfflineFsDirEntry[]> {
    try {
      const res = await Filesystem.readdir({ path, directory: Directory.Data })
      return res.files.map((entry) => ({
        name: entry.name,
        type: entry.type,
        uri: entry.uri,
      }))
    } catch (err) {
      if (isNotFoundError(err)) return []
      throw err
    }
  },

  async getFileSrcUrl(path: string, entryUri?: string): Promise<string | null> {
    try {
      const uri =
        entryUri ||
        (await Filesystem.getUri({ path, directory: Directory.Data })).uri
      return uri ? Capacitor.convertFileSrc(uri) : null
    } catch {
      return null
    }
  },
}

let customFsAdapter: OfflineFsAdapter | null = null
let customBundledFetch: BundledFetcher | null = null

export function getOfflineFsAdapter(): OfflineFsAdapter {
  return customFsAdapter ?? capacitorFsAdapter
}

export function setOfflineStoreAdaptersForTesting(adapters: {
  fs?: OfflineFsAdapter | null
  bundledFetch?: BundledFetcher | null
}): void {
  if ('fs' in adapters) {
    customFsAdapter = adapters.fs ?? null
  }
  if ('bundledFetch' in adapters) {
    customBundledFetch = adapters.bundledFetch ?? null
  }
  if (!customFsAdapter) {
    syncedAssetUrlMap.clear()
  }
}

const syncedAssetUrlMap = new Map<string, string>()

async function scanSyncedImagesDir(
  fs: OfflineFsAdapter,
  relSubDir: string,
  targetMap: Map<string, string>
): Promise<void> {
  const fullDir = `${SYNCED_DIR}/${relSubDir}`
  let entries: OfflineFsDirEntry[]
  try {
    entries = await fs.readdir(fullDir)
  } catch {
    return
  }

  for (const entry of entries) {
    if (!entry.name || entry.name.startsWith('.')) continue
    const nextRel = `${relSubDir}/${entry.name}`
    const fullPath = `${SYNCED_DIR}/${nextRel}`
    if (entry.type === 'directory') {
      await scanSyncedImagesDir(fs, nextRel, targetMap)
    } else if (entry.type === 'file') {
      const converted = await fs.getFileSrcUrl(fullPath, entry.uri)
      if (converted) {
        targetMap.set(nextRel, converted)
      }
    }
  }
}

export async function refreshSyncedAssetMap(): Promise<void> {
  const fs = getOfflineFsAdapter()
  if (!fs.isAvailable()) {
    syncedAssetUrlMap.clear()
    return
  }

  const nextMap = new Map<string, string>()
  try {
    await scanSyncedImagesDir(fs, 'images', nextMap)
  } catch {
    // Keep partial or empty map cleanly; bundled assets remain fallback
  }

  syncedAssetUrlMap.clear()
  for (const [k, v] of nextMap.entries()) {
    syncedAssetUrlMap.set(k, v)
  }
}

export async function initOfflineContentStore(): Promise<void> {
  try {
    await refreshSyncedAssetMap()
  } catch {
    /* Never block startup */
  }
}

export async function readJsonContent<T>(relPath: string, label: string): Promise<T> {
  const cleanPath = normalizeRelPath(relPath)
  const fs = getOfflineFsAdapter()

  // 1. On native (or test adapter), prefer verified synced override
  if (fs.isAvailable()) {
    const syncedPath = `${SYNCED_DIR}/${cleanPath}`
    let hasOverride = false
    try {
      hasOverride = await fs.fileExists(syncedPath)
    } catch {
      hasOverride = false
    }

    if (hasOverride) {
      try {
        const rawText = await fs.readTextFile(syncedPath)
        const parsed: unknown = JSON.parse(rawText)
        if (validateJsonPayload(cleanPath, parsed)) {
          return parsed as T
        }
        console.warn(
          `[offlineContentStore] Invalid synced JSON schema for ${cleanPath}; self-healing and falling back to bundled asset.`
        )
      } catch (err) {
        console.warn(
          `[offlineContentStore] Unreadable or corrupt synced override for ${cleanPath}; self-healing and falling back to bundled asset.`,
          err
        )
      }

      // Self-heal: remove corrupted override and clear its manifest entry so next sync re-fetches it
      try {
        await fs.deleteFile(syncedPath)
      } catch {
        /* ignore cleanup error */
      }
      try {
        if (await fs.fileExists(SYNCED_MANIFEST_PATH)) {
          const manifestRaw = await fs.readTextFile(SYNCED_MANIFEST_PATH)
          const manifestObj = JSON.parse(manifestRaw) as {
            files?: Record<string, unknown>
          }
          if (manifestObj && manifestObj.files && cleanPath in manifestObj.files) {
            delete manifestObj.files[cleanPath]
            await fs.writeTextFile(SYNCED_MANIFEST_PATH, JSON.stringify(manifestObj))
          }
        }
      } catch {
        try {
          await fs.deleteFile(SYNCED_MANIFEST_PATH)
        } catch {
          /* ignore */
        }
      }
    }
  }

  // 2. Fallback to bundled APK / web asset
  const bundledUrl = `./${cleanPath}`
  const fetcher: BundledFetcher = customBundledFetch ?? ((url) => fetch(url))

  let res: BundledFetchResponse
  try {
    res = await fetcher(bundledUrl)
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Network error'
    throw new Error(`${label} লোড করা যায়নি (${bundledUrl}): ${detail}`)
  }

  if (!res.ok) {
    throw new Error(`${label} পাওয়া যায়নি (HTTP ${res.status}: ${bundledUrl})`)
  }

  try {
    return (await res.json()) as T
  } catch {
    throw new Error(`${label} ডেটা ফরম্যাট সঠিক নয় (${bundledUrl})`)
  }
}

function isDirectExternalOrInlineUrl(relPath: string): boolean {
  return /^(https?:|data:|blob:|capacitor:|file:)/i.test(relPath.trim())
}

export function resolveAssetUrl(relPath: string): string {
  const trimmed = relPath.trim()
  if (!trimmed || isDirectExternalOrInlineUrl(trimmed)) {
    return trimmed
  }

  try {
    const clean = normalizeRelPath(trimmed)
    const syncedUrl = syncedAssetUrlMap.get(clean)
    if (syncedUrl) return syncedUrl
    return `./${clean}`
  } catch {
    return trimmed
  }
}

export function getFallbackBundledAssetUrl(relPath: string): string {
  const trimmed = relPath.trim()
  if (!trimmed || isDirectExternalOrInlineUrl(trimmed)) {
    return trimmed
  }

  try {
    return `./${normalizeRelPath(trimmed)}`
  } catch {
    return trimmed
  }
}

export async function clearSyncedContentCache(): Promise<void> {
  syncedAssetUrlMap.clear()
  const fs = getOfflineFsAdapter()
  if (!fs.isAvailable()) return

  try {
    await fs.rmdir(SYNC_TMP_DIR)
  } catch {
    /* ignore */
  }
  try {
    await fs.rmdir(SYNCED_DIR)
  } catch {
    /* ignore */
  }
}
