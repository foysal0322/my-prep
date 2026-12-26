import type { BCSQuestion, FilterState } from '../types/question'

export const DEFAULT_FILTERS: FilterState = {
  query: '',
  examSlugs: [],
  serialPreset: 'all',
  examType: 'all',
  subjectSlug: null,
  topicId: null,
  repeatedOnly: false,
  tier1Only: false,
  shortcutOnly: false,
  imagesOnly: false,
  bookmarkedOnly: false,
  mistakesOnly: false,
  sortBy: 'newest',
  shuffleSeed: 1,
}

function seededHash(str: string, seed: number): number {
  let h = seed ^ 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function matchesPreset(q: BCSQuestion, preset: FilterState['serialPreset']): boolean {
  switch (preset) {
    case 'modern_35_50':
      return !q.isSpecial && q.bcsNumber >= 35 && q.bcsNumber <= 50
    case 'recent_40_51':
      return q.bcsNumber >= 40
    case 'classic_10_34':
      return !q.isSpecial && q.bcsNumber <= 34
    case 'special_only':
      return q.isSpecial
    default:
      return true
  }
}

export function matchesExamType(q: BCSQuestion, examType: FilterState['examType']): boolean {
  switch (examType) {
    case 'general':
      return !q.isSpecial
    case 'special':
      return q.isSpecial
    case 'medical_dental':
      return q.subjectSlug === 'MEDICAL-SCIENCE' || q.subjectSlug === 'DENTAL-SCIENCE'
    default:
      return true
  }
}

export function filterAndSortQuestions(
  allQuestions: BCSQuestion[],
  filters: FilterState,
  bookmarks: Set<string>,
  mistakes: Set<string>
): BCSQuestion[] {
  const qNorm = filters.query.trim().toLowerCase()
  const tokens = qNorm ? qNorm.split(/\s+/).filter(Boolean) : []
  const slugSet = filters.examSlugs.length > 0 ? new Set(filters.examSlugs) : null

  const filtered: BCSQuestion[] = []
  for (let i = 0; i < allQuestions.length; i++) {
    const q = allQuestions[i]

    if (slugSet && !slugSet.has(q.examSlug)) continue
    if (filters.serialPreset !== 'all' && !matchesPreset(q, filters.serialPreset)) continue
    if (filters.examType !== 'all' && !matchesExamType(q, filters.examType)) continue
    if (filters.subjectSlug && q.subjectSlug !== filters.subjectSlug) continue
    if (filters.topicId && q.topicId !== filters.topicId) continue
    if (filters.repeatedOnly && q.clusterSize < 2) continue
    if (filters.tier1Only && q.tier52 !== 1) continue
    if (filters.shortcutOnly && !q.shortcutTechnique) continue
    if (filters.imagesOnly && q.qImages.length === 0 && q.eImages.length === 0) continue
    if (filters.bookmarkedOnly && !bookmarks.has(q.uid)) continue
    if (filters.mistakesOnly && !mistakes.has(q.uid)) continue

    if (tokens.length > 0) {
      let ok = true
      for (let t = 0; t < tokens.length; t++) {
        if (!q.search.includes(tokens[t])) {
          ok = false
          break
        }
      }
      if (!ok) continue
    }

    filtered.push(q)
  }

  switch (filters.sortBy) {
    case 'oldest':
      filtered.sort((a, b) => a.bcsNumber - b.bcsNumber || a.examSlug.localeCompare(b.examSlug) || a.qNum - b.qNum)
      break
    case 'most_repeated':
      filtered.sort((a, b) => b.clusterSize - a.clusterSize || b.bcsNumber - a.bcsNumber || a.qNum - b.qNum)
      break
    case 'tier52_priority':
      filtered.sort((a, b) => b.predicted52Marks - a.predicted52Marks || b.clusterSize - a.clusterSize || b.bcsNumber - a.bcsNumber)
      break
    case 'shuffle':
      filtered.sort((a, b) => seededHash(a.uid, filters.shuffleSeed) - seededHash(b.uid, filters.shuffleSeed))
      break
    case 'newest':
    default:
      // Already pre-sorted newest-first in dataset
      break
  }

  return filtered
}

export function countActiveFilters(f: FilterState): number {
  let c = 0
  if (f.query.trim()) c++
  if (f.examSlugs.length > 0) c++
  if (f.serialPreset !== 'all') c++
  if (f.examType !== 'all') c++
  if (f.subjectSlug) c++
  if (f.topicId) c++
  if (f.repeatedOnly) c++
  if (f.tier1Only) c++
  if (f.shortcutOnly) c++
  if (f.imagesOnly) c++
  if (f.bookmarkedOnly) c++
  if (f.mistakesOnly) c++
  return c
}
