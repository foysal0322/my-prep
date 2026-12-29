import type { BangladeshGeometryData, BangladeshLayersData } from '../types/map'
import type { BCSQuestion } from '../types/question'
import { readJsonContent } from './offlineContentStore'

const MAP_DATA_BASE = 'data/map'

let geometryPromise: Promise<BangladeshGeometryData> | null = null
let layersPromise: Promise<BangladeshLayersData> | null = null

export function loadBangladeshGeometry(): Promise<BangladeshGeometryData> {
  if (!geometryPromise) {
    geometryPromise = readJsonContent<BangladeshGeometryData>(
      `${MAP_DATA_BASE}/bd-geometry.json`,
      'বাংলাদেশের মানচিত্র জ্যামিতি'
    ).catch((err) => {
      geometryPromise = null
      throw err
    })
  }
  return geometryPromise
}

export function loadBangladeshLayers(): Promise<BangladeshLayersData> {
  if (!layersPromise) {
    layersPromise = readJsonContent<BangladeshLayersData>(
      `${MAP_DATA_BASE}/bd-layers.json`,
      'বাংলাদেশের মানচিত্র তথ্য-লেয়ার'
    ).catch((err) => {
      layersPromise = null
      throw err
    })
  }
  return layersPromise
}

export function clearMapLoaderCache(): void {
  geometryPromise = null
  layersPromise = null
}

const BD_PRIORITY_SUBJECTS = new Set([
  'bangladesh',
  'bangladesh_affairs',
  'geography',
  'geography_disaster',
  'bangla_literature',
  'bangla_grammar',
  'bangla',
  'general_knowledge',
])

function normalizeKeyword(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * Matches past BCS questions relevant to the currently inspected district, marker, or layer.
 * Deduplicates repeat clusters and ranks direct question/answer hits highest.
 */
export function matchQuestionsForMapContext(
  allQuestions: BCSQuestion[],
  keywords: string[],
  limit = 12
): BCSQuestion[] {
  if (!allQuestions || allQuestions.length === 0 || !keywords || keywords.length === 0 || limit <= 0) {
    return []
  }

  const uniqueKeywords: string[] = []
  const seenKw = new Set<string>()
  for (const raw of keywords) {
    const kw = normalizeKeyword(raw)
    if (kw.length < 2 || seenKw.has(kw)) continue
    seenKw.add(kw)
    uniqueKeywords.push(kw)
  }

  if (uniqueKeywords.length === 0) return []

  const scored: { question: BCSQuestion; score: number }[] = []

  for (let i = 0; i < allQuestions.length; i++) {
    const q = allQuestions[i]
    const searchBlob = q.search ? q.search.toLowerCase() : ''
    const qText = q.question ? q.question.toLowerCase() : ''
    const ansText = q.correctAnswerText ? q.correctAnswerText.toLowerCase() : ''
    const chapterText = q.chapter ? q.chapter.toLowerCase() : ''
    const expText = q.explanation ? q.explanation.toLowerCase() : ''

    let score = 0
    let matchedCount = 0

    for (let k = 0; k < uniqueKeywords.length; k++) {
      const kw = uniqueKeywords[k]
      // Fast reject if searchBlob exists and doesn't contain kw, and qText/expText don't either
      const inSearch = searchBlob ? searchBlob.includes(kw) : false
      const inQ = qText.includes(kw)
      const inAns = ansText.includes(kw)
      const inChapter = chapterText.includes(kw)

      if (!inSearch && !inQ && !inAns && !inChapter && !expText.includes(kw)) {
        continue
      }

      matchedCount++
      // Earlier keywords in the caller's list carry slightly higher priority (e.g. district name first)
      const priorityWeight = k < 3 ? 1.25 : 1.0
      if (inQ) score += 5.0 * priorityWeight
      if (inAns) score += 4.0 * priorityWeight
      if (inChapter) score += 2.5 * priorityWeight
      if (!inQ && !inAns && !inChapter) score += 1.5 * priorityWeight
    }

    if (matchedCount === 0) continue

    if (matchedCount >= 2) {
      score += Math.min(matchedCount - 1, 4) * 2.0
    }
    if (BD_PRIORITY_SUBJECTS.has(q.subjectSlug)) {
      score += 1.5
    }
    if (q.clusterSize > 1) {
      score += Math.min(q.clusterSize, 5) * 0.4
    }
    if (q.bcsNumber >= 35) {
      score += 0.3
    }

    scored.push({ question: q, score })
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    if (b.question.clusterSize !== a.question.clusterSize) {
      return b.question.clusterSize - a.question.clusterSize
    }
    return b.question.bcsNumber - a.question.bcsNumber
  })

  const results: BCSQuestion[] = []
  const seenClusters = new Set<string>()
  for (let i = 0; i < scored.length && results.length < limit; i++) {
    const q = scored[i].question
    const dedupeKey = q.clusterId || q.uid
    if (seenClusters.has(dedupeKey)) continue
    seenClusters.add(dedupeKey)
    results.push(q)
  }

  return results
}
