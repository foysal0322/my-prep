import type { PrepRouteState, PrepTab } from '../types/prep'
import type { StudyMode } from '../types/question'

export const VALID_STUDY_MODES: readonly StudyMode[] = [
  'prep',
  'read',
  'practice',
  'exam',
  'analytics',
  'map',
]

export const VALID_PREP_TABS: readonly PrepTab[] = [
  'learn',
  'shortcuts',
  'flashcards',
  'practice',
]

export const DEFAULT_PREP_ROUTE: PrepRouteState = {
  subjectSlug: null,
  topicId: null,
  tab: 'learn',
}

export interface ParsedAppHash {
  mode: StudyMode
  prepRoute: PrepRouteState
  mapLayerId?: string | null
  hasExplicitHash: boolean
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

function isStudyMode(value: string): value is StudyMode {
  return (VALID_STUDY_MODES as readonly string[]).includes(value)
}

function isPrepTab(value: string): value is PrepTab {
  return (VALID_PREP_TABS as readonly string[]).includes(value)
}

export function arePrepRoutesEqual(a: PrepRouteState, b: PrepRouteState): boolean {
  return (
    a.subjectSlug === b.subjectSlug &&
    a.topicId === b.topicId &&
    a.tab === b.tab
  )
}

/**
 * Parses hashes of the form:
 * - #prep
 * - #prep/<subjectSlug>
 * - #prep/<subjectSlug>/<topicId>
 * - #prep/<subjectSlug>/<topicId>/<tab>
 * - #map
 * - #map/<layerId>
 * - #read | #practice | #exam | #analytics
 */
export function parseAppHash(hash: string): ParsedAppHash {
  const cleaned = hash.replace(/^#\/?/, '').replace(/\/+$/, '').trim()
  if (!cleaned) {
    return {
      mode: 'read',
      prepRoute: { ...DEFAULT_PREP_ROUTE },
      mapLayerId: null,
      hasExplicitHash: false,
    }
  }

  const segments = cleaned
    .split('/')
    .map((part) => safeDecode(part.trim()))
    .filter(Boolean)

  const head = segments[0]
  if (!head || !isStudyMode(head)) {
    return {
      mode: 'read',
      prepRoute: { ...DEFAULT_PREP_ROUTE },
      mapLayerId: null,
      hasExplicitHash: false,
    }
  }

  if (head === 'map') {
    const mapLayerId = segments[1] ?? null
    return {
      mode: 'map',
      prepRoute: { ...DEFAULT_PREP_ROUTE },
      mapLayerId,
      hasExplicitHash: true,
    }
  }

  if (head !== 'prep') {
    return {
      mode: head,
      prepRoute: { ...DEFAULT_PREP_ROUTE },
      mapLayerId: null,
      hasExplicitHash: true,
    }
  }

  const subjectSlug = segments[1] ?? null
  const topicId = subjectSlug ? (segments[2] ?? null) : null
  const rawTab = topicId ? segments[3] : undefined
  const tab: PrepTab = rawTab && isPrepTab(rawTab) ? rawTab : 'learn'

  return {
    mode: 'prep',
    prepRoute: {
      subjectSlug,
      topicId,
      tab,
    },
    mapLayerId: null,
    hasExplicitHash: true,
  }
}

export function buildAppHash(
  mode: StudyMode,
  prepRoute: PrepRouteState = DEFAULT_PREP_ROUTE,
  mapLayerId?: string | null
): string {
  if (mode === 'map') {
    if (mapLayerId) {
      return `#map/${encodeURIComponent(mapLayerId)}`
    }
    return '#map'
  }

  if (mode !== 'prep') {
    return `#${mode}`
  }

  if (!prepRoute.subjectSlug) {
    return '#prep'
  }

  const encSubject = encodeURIComponent(prepRoute.subjectSlug)
  if (!prepRoute.topicId) {
    return `#prep/${encSubject}`
  }

  const encTopic = encodeURIComponent(prepRoute.topicId)
  const tab: PrepTab = isPrepTab(prepRoute.tab) ? prepRoute.tab : 'learn'
  return `#prep/${encSubject}/${encTopic}/${tab}`
}

let lastSyncedHash: string | null = null

/**
 * Updates the browser URL hash safely using History API so native Back/Forward
 * works cleanly without triggering self-induced hashchange loops.
 * Returns true if the URL hash was updated.
 */
export function pushAppHash(
  mode: StudyMode,
  prepRoute: PrepRouteState = DEFAULT_PREP_ROUTE,
  options?: { replace?: boolean; mapLayerId?: string | null }
): boolean {
  if (typeof window === 'undefined') return false

  const nextHash = buildAppHash(mode, prepRoute, options?.mapLayerId)
  const currentParsed = parseAppHash(window.location.hash)
  const currentNormalized = currentParsed.hasExplicitHash
    ? buildAppHash(currentParsed.mode, currentParsed.prepRoute, currentParsed.mapLayerId)
    : ''

  if (window.location.hash === nextHash || currentNormalized === nextHash) {
    lastSyncedHash = window.location.hash
    return false
  }

  try {
    if (options?.replace) {
      window.history.replaceState(null, '', nextHash)
    } else {
      window.history.pushState(null, '', nextHash)
    }
    lastSyncedHash = nextHash
    return true
  } catch {
    // Fallback for restricted environments where History API is unavailable
    lastSyncedHash = nextHash
    window.location.hash = nextHash
    return true
  }
}

/**
 * Subscribes to browser Back/Forward and manual hash navigation cleanly,
 * deduplicating adjacent identical popstate/hashchange events without
 * swallowing Back navigation after pushState.
 */
export function subscribeAppHash(onChange: (parsed: ParsedAppHash) => void): () => void {
  if (typeof window === 'undefined') return () => {}

  lastSyncedHash = window.location.hash

  const handleNavigation = () => {
    const currentHash = window.location.hash
    if (currentHash === lastSyncedHash) return
    lastSyncedHash = currentHash
    onChange(parseAppHash(currentHash))
  }

  window.addEventListener('hashchange', handleNavigation)
  window.addEventListener('popstate', handleNavigation)

  return () => {
    window.removeEventListener('hashchange', handleNavigation)
    window.removeEventListener('popstate', handleNavigation)
  }
}
