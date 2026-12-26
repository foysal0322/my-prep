import type {
  ConstitutionArticle,
  PrepConceptMCQ,
  PrepIndex,
  PrepSubjectBundle,
} from '../types/prep'

const PREP_DATA_BASE = './data/prep'

let indexPromise: Promise<PrepIndex> | null = null
let constitutionPromise: Promise<ConstitutionArticle[]> | null = null
let predicted52ndPromise: Promise<PrepConceptMCQ[]> | null = null
const subjectBundleCache = new Map<string, Promise<PrepSubjectBundle>>()

async function fetchJson<T>(url: string, label: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(url)
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Network error'
    throw new Error(`${label} লোড করা যায়নি (${url}): ${detail}`)
  }

  if (!res.ok) {
    throw new Error(`${label} পাওয়া যায়নি (HTTP ${res.status}: ${url})`)
  }

  try {
    return (await res.json()) as T
  } catch {
    throw new Error(`${label} ডেটা ফরম্যাট সঠিক নয় (${url})`)
  }
}

export function loadPrepIndex(): Promise<PrepIndex> {
  if (!indexPromise) {
    indexPromise = fetchJson<PrepIndex>(
      `${PREP_DATA_BASE}/index.json`,
      'প্রস্তুতি সিলেবাস ইনডেক্স'
    ).catch((err) => {
      indexPromise = null
      throw err
    })
  }
  return indexPromise
}

export function loadSubjectPrepBundle(subjectSlug: string): Promise<PrepSubjectBundle> {
  const key = subjectSlug.trim()
  if (!key) {
    return Promise.reject(new Error('সঠিক বিষয় নির্বাচন করা হয়নি।'))
  }

  const cached = subjectBundleCache.get(key)
  if (cached) return cached

  const promise = fetchJson<PrepSubjectBundle>(
    `${PREP_DATA_BASE}/${encodeURIComponent(key)}.json`,
    `${key} স্টাডি মডিউল`
  ).catch((err) => {
    subjectBundleCache.delete(key)
    throw err
  })

  subjectBundleCache.set(key, promise)
  return promise
}

export function preloadSubjectPrepBundle(subjectSlug: string): void {
  const key = subjectSlug.trim()
  if (!key || subjectBundleCache.has(key)) return
  void loadSubjectPrepBundle(key).catch(() => {
    /* Silent hover/focus prefetch failure; explicit load surfaces errors */
  })
}

export function loadConstitutionArticles(): Promise<ConstitutionArticle[]> {
  if (!constitutionPromise) {
    constitutionPromise = fetchJson<ConstitutionArticle[]>(
      `${PREP_DATA_BASE}/constitution.json`,
      'বাংলাদেশের সংবিধান'
    ).catch((err) => {
      constitutionPromise = null
      throw err
    })
  }
  return constitutionPromise
}

export function loadPredicted52ndMcqs(): Promise<PrepConceptMCQ[]> {
  if (!predicted52ndPromise) {
    predicted52ndPromise = fetchJson<PrepConceptMCQ[]>(
      `${PREP_DATA_BASE}/predicted_52nd.json`,
      '৫২তম বিসিএস প্রেডিক্টেড প্রশ্ন'
    ).catch((err) => {
      predicted52ndPromise = null
      throw err
    })
  }
  return predicted52ndPromise
}

export function clearPrepLoaderCache(subjectSlug?: string): void {
  if (subjectSlug) {
    subjectBundleCache.delete(subjectSlug.trim())
    return
  }
  indexPromise = null
  constitutionPromise = null
  predicted52ndPromise = null
  subjectBundleCache.clear()
}
