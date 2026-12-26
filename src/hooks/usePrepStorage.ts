import { useCallback, useEffect, useMemo, useState } from 'react'
import type { BCSQuestion, PracticeRecord } from '../types/question'
import type {
  ConceptPracticeRecord,
  FlashcardRating,
  FlashcardSrsState,
  ImportProgressResult,
  OverallReadinessResult,
  PrepBackupPayload,
  PrepIndex,
  PrepLastVisited,
  PrepProgressState,
  PrepSubjectIndexItem,
  PrepTab,
  PrepTopicIndexItem,
  SubjectMasteryResult,
  TopicMasteryResult,
  TopicMiniTestBest,
} from '../types/prep'
import { SUBJECT_MARKS_50PLUS } from '../lib/prepThemes'

export const PREP_STORAGE_KEY = 'bcs_prep_progress_v1'

const ARCHIVE_KEYS = {
  bookmarks: 'bcs_archive_bookmarks_v1',
  mistakes: 'bcs_archive_mistakes_v1',
  practice: 'bcs_archive_practice_v1',
  theme: 'bcs_archive_theme_v1',
} as const

const MINUTE_MS = 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const MAX_STUDY_DAYS_RETAINED = 400
const VALID_TABS: readonly PrepTab[] = ['learn', 'shortcuts', 'flashcards', 'practice']
const VALID_RATINGS: readonly FlashcardRating[] = ['hard', 'good', 'easy']

const EMPTY_PREP_STATE: PrepProgressState = {
  completedTopics: {},
  flashcardSrs: {},
  conceptPracticeMap: {},
  topicMiniTestBest: {},
  lastVisited: null,
  studyDays: [],
}

function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function addTodayToStudyDays(days: string[], now: Date = new Date()): string[] {
  const today = getLocalDateKey(now)
  if (days.includes(today)) return days
  const next = [...days, today].sort()
  return next.length > MAX_STUDY_DAYS_RETAINED
    ? next.slice(next.length - MAX_STUDY_DAYS_RETAINED)
    : next
}

function computeDailyStreak(studyDays: string[], now: Date = new Date()): number {
  if (studyDays.length === 0) return 0
  const daySet = new Set(studyDays)

  const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)

  let cursor: Date | null = null
  if (daySet.has(getLocalDateKey(todayDate))) {
    cursor = todayDate
  } else if (daySet.has(getLocalDateKey(yesterdayDate))) {
    cursor = yesterdayDate
  } else {
    return 0
  }

  let streak = 0
  while (cursor && daySet.has(getLocalDateKey(cursor))) {
    streak += 1
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1)
  }
  return streak
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function sanitizePracticeRecord(raw: unknown): ConceptPracticeRecord | null {
  if (!isPlainObject(raw)) return null
  if (
    typeof raw.selected !== 'string' ||
    typeof raw.isCorrect !== 'boolean' ||
    typeof raw.answeredAt !== 'number' ||
    !Number.isFinite(raw.answeredAt)
  ) {
    return null
  }
  const record: ConceptPracticeRecord = {
    selected: raw.selected,
    isCorrect: raw.isCorrect,
    answeredAt: raw.answeredAt,
  }
  if (typeof raw.topicId === 'string' && raw.topicId.trim()) {
    record.topicId = raw.topicId.trim()
  }
  return record
}

function sanitizePrepState(raw: unknown): PrepProgressState | null {
  if (!isPlainObject(raw)) return null

  const completedTopics: Record<string, number> = {}
  if (raw.completedTopics !== undefined) {
    if (!isPlainObject(raw.completedTopics)) return null
    for (const [topicId, ts] of Object.entries(raw.completedTopics)) {
      if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
        completedTopics[topicId] = ts
      }
    }
  }

  const flashcardSrs: Record<string, FlashcardSrsState> = {}
  if (raw.flashcardSrs !== undefined) {
    if (!isPlainObject(raw.flashcardSrs)) return null
    for (const [cardId, item] of Object.entries(raw.flashcardSrs)) {
      if (!isPlainObject(item)) continue
      if (
        typeof item.rating === 'string' &&
        (VALID_RATINGS as readonly string[]).includes(item.rating) &&
        typeof item.repetitions === 'number' &&
        Number.isFinite(item.repetitions) &&
        typeof item.nextReviewAt === 'number' &&
        Number.isFinite(item.nextReviewAt) &&
        typeof item.lastReviewedAt === 'number' &&
        Number.isFinite(item.lastReviewedAt)
      ) {
        flashcardSrs[cardId] = {
          rating: item.rating as FlashcardRating,
          repetitions: Math.max(0, Math.floor(item.repetitions)),
          nextReviewAt: item.nextReviewAt,
          lastReviewedAt: item.lastReviewedAt,
        }
      }
    }
  }

  const conceptPracticeMap: Record<string, ConceptPracticeRecord> = {}
  if (raw.conceptPracticeMap !== undefined) {
    if (!isPlainObject(raw.conceptPracticeMap)) return null
    for (const [uid, rec] of Object.entries(raw.conceptPracticeMap)) {
      const clean = sanitizePracticeRecord(rec)
      if (clean) conceptPracticeMap[uid] = clean
    }
  }

  const topicMiniTestBest: Record<string, TopicMiniTestBest> = {}
  if (raw.topicMiniTestBest !== undefined) {
    if (!isPlainObject(raw.topicMiniTestBest)) return null
    for (const [topicId, rec] of Object.entries(raw.topicMiniTestBest)) {
      if (!isPlainObject(rec)) continue
      if (
        typeof rec.scorePct === 'number' &&
        Number.isFinite(rec.scorePct) &&
        typeof rec.netScore === 'number' &&
        Number.isFinite(rec.netScore) &&
        typeof rec.total === 'number' &&
        Number.isFinite(rec.total) &&
        typeof rec.takenAt === 'number' &&
        Number.isFinite(rec.takenAt)
      ) {
        topicMiniTestBest[topicId] = {
          scorePct: rec.scorePct,
          netScore: rec.netScore,
          total: rec.total,
          takenAt: rec.takenAt,
        }
      }
    }
  }

  let lastVisited: PrepLastVisited | null = null
  if (raw.lastVisited !== undefined && raw.lastVisited !== null) {
    if (!isPlainObject(raw.lastVisited)) return null
    const lv = raw.lastVisited
    if (
      typeof lv.subjectSlug === 'string' &&
      typeof lv.topicId === 'string' &&
      typeof lv.tab === 'string' &&
      (VALID_TABS as readonly string[]).includes(lv.tab) &&
      typeof lv.updatedAt === 'number' &&
      Number.isFinite(lv.updatedAt)
    ) {
      lastVisited = {
        subjectSlug: lv.subjectSlug,
        topicId: lv.topicId,
        tab: lv.tab as PrepTab,
        updatedAt: lv.updatedAt,
      }
    }
  }

  const studyDaysSet = new Set<string>()
  if (raw.studyDays !== undefined) {
    if (!Array.isArray(raw.studyDays)) return null
    for (const entry of raw.studyDays) {
      if (typeof entry === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry)) {
        studyDaysSet.add(entry)
      }
    }
  }

  const studyDays = Array.from(studyDaysSet).sort().slice(-MAX_STUDY_DAYS_RETAINED)

  return {
    completedTopics,
    flashcardSrs,
    conceptPracticeMap,
    topicMiniTestBest,
    lastVisited,
    studyDays,
  }
}

function readPrepStateFromStorage(): PrepProgressState {
  try {
    const raw = localStorage.getItem(PREP_STORAGE_KEY)
    if (!raw) return EMPTY_PREP_STATE
    const parsed: unknown = JSON.parse(raw)
    return sanitizePrepState(parsed) ?? EMPTY_PREP_STATE
  } catch {
    return EMPTY_PREP_STATE
  }
}

function readArchiveJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function calculateTopicMasteryCore(
  state: PrepProgressState,
  topicIndexItem: PrepTopicIndexItem,
  pastTopicQuestions: BCSQuestion[],
  practiceMap: Record<string, PracticeRecord>,
  nowMs: number,
  flashcardIds?: string[]
): TopicMasteryResult {
  const { topicId } = topicIndexItem

  // 1. Lesson read component (30% weight)
  const lessonPct = state.completedTopics[topicId] ? 100 : 0

  // 2. Flashcard SRS mastery component (30% weight)
  const cardPrefix = `${topicId}_FC`
  const matchedSrsEntries: FlashcardSrsState[] = []
  if (flashcardIds && flashcardIds.length > 0) {
    for (const id of flashcardIds) {
      const srs = state.flashcardSrs[id]
      if (srs) matchedSrsEntries.push(srs)
    }
  } else {
    for (const [cardId, srs] of Object.entries(state.flashcardSrs)) {
      if (cardId.startsWith(cardPrefix) && /^_?\d+$/.test(cardId.slice(cardPrefix.length))) {
        matchedSrsEntries.push(srs)
      }
    }
  }

  const totalCards = flashcardIds
    ? flashcardIds.length
    : Math.max(topicIndexItem.flashcardCount, matchedSrsEntries.length)

  let flashcardScoreSum = 0
  let dueFlashcards = 0
  for (const srs of matchedSrsEntries) {
    if (srs.rating === 'easy') {
      flashcardScoreSum += 1.0
    } else if (srs.rating === 'good') {
      flashcardScoreSum += 0.65
    }
    if (srs.nextReviewAt <= nowMs) {
      dueFlashcards += 1
    }
  }

  const flashcardPct =
    totalCards > 0
      ? Math.round(Math.min(1, flashcardScoreSum / totalCards) * 100)
      : 0

  // 3. Topic Practice Ground component (40% weight)
  // Combines past BCS questions (practiceMap) + concept/predicted MCQs (conceptPracticeMap)
  let attempted = 0
  let correct = 0

  for (const q of pastTopicQuestions) {
    const rec = practiceMap[q.uid]
    if (rec) {
      attempted += 1
      if (rec.isCorrect) correct += 1
    }
  }

  const conceptPrefix = `PREP_${topicId}_`
  for (const [uid, rec] of Object.entries(state.conceptPracticeMap)) {
    const matchesByUid =
      uid.startsWith(conceptPrefix) && /^\d+$/.test(uid.slice(conceptPrefix.length))
    if (rec.topicId === topicId || (!rec.topicId && matchesByUid)) {
      attempted += 1
      if (rec.isCorrect) correct += 1
    }
  }

  const topicPoolSize =
    Math.max(pastTopicQuestions.length, topicIndexItem.pastQuestionCount) +
    topicIndexItem.conceptMcqCount
  const coverageTarget = Math.max(1, Math.min(topicPoolSize, 15))

  let practicePct = 0
  if (attempted > 0) {
    const accuracy = correct / attempted
    const coverage = Math.min(attempted / coverageTarget, 1)
    practicePct = Math.round((accuracy * 0.65 + coverage * 0.35) * 100)
  }

  const totalPct = Math.round(
    lessonPct * 0.3 + flashcardPct * 0.3 + practicePct * 0.4
  )

  return {
    totalPct,
    lessonPct,
    flashcardPct,
    practicePct,
    dueFlashcards,
  }
}

function getTierWeight(tier52: number): number {
  if (tier52 === 1) return 1.35
  if (tier52 === 2) return 1.15
  return 1.0
}

export function usePrepStorage() {
  const [state, setState] = useState<PrepProgressState>(() => readPrepStateFromStorage())

  useEffect(() => {
    try {
      localStorage.setItem(PREP_STORAGE_KEY, JSON.stringify(state))
    } catch {
      /* ignore localStorage quota errors */
    }
  }, [state])

  const toggleTopicComplete = useCallback((topicId: string) => {
    setState((prev) => {
      const nextCompleted = { ...prev.completedTopics }
      const wasCompleted = Boolean(nextCompleted[topicId])
      if (wasCompleted) {
        delete nextCompleted[topicId]
      } else {
        nextCompleted[topicId] = Date.now()
      }
      return {
        ...prev,
        completedTopics: nextCompleted,
        studyDays: wasCompleted ? prev.studyDays : addTodayToStudyDays(prev.studyDays),
      }
    })
  }, [])

  const rateFlashcard = useCallback((cardId: string, rating: FlashcardRating) => {
    const now = Date.now()
    setState((prev) => {
      const existing = prev.flashcardSrs[cardId]
      const prevReps = existing?.repetitions ?? 0

      let nextReps = 0
      let intervalMs = 10 * MINUTE_MS

      if (rating === 'hard') {
        nextReps = 0
        intervalMs = 10 * MINUTE_MS
      } else if (rating === 'good') {
        nextReps = prevReps + 1
        intervalMs = 2 * DAY_MS * Math.max(1, nextReps)
      } else {
        nextReps = prevReps + 1
        intervalMs = 6 * DAY_MS * Math.max(1, nextReps)
      }

      const nextCardState: FlashcardSrsState = {
        rating,
        repetitions: nextReps,
        nextReviewAt: now + intervalMs,
        lastReviewedAt: now,
      }

      return {
        ...prev,
        flashcardSrs: {
          ...prev.flashcardSrs,
          [cardId]: nextCardState,
        },
        studyDays: addTodayToStudyDays(prev.studyDays),
      }
    })
  }, [])

  const recordConceptAnswer = useCallback(
    (uid: string, selected: string, isCorrect: boolean, topicId?: string) => {
      const now = Date.now()
      setState((prev) => ({
        ...prev,
        conceptPracticeMap: {
          ...prev.conceptPracticeMap,
          [uid]: {
            selected,
            isCorrect,
            answeredAt: now,
            ...(topicId ? { topicId } : {}),
          },
        },
        studyDays: addTodayToStudyDays(prev.studyDays),
      }))
    },
    []
  )

  const recordMiniTestResult = useCallback(
    (topicId: string, scorePct: number, netScore: number, total: number) => {
      const now = Date.now()
      setState((prev) => {
        const existing = prev.topicMiniTestBest[topicId]
        const isBetter =
          !existing ||
          scorePct > existing.scorePct ||
          (scorePct === existing.scorePct && netScore >= existing.netScore)

        return {
          ...prev,
          topicMiniTestBest: isBetter
            ? {
                ...prev.topicMiniTestBest,
                [topicId]: { scorePct, netScore, total, takenAt: now },
              }
            : prev.topicMiniTestBest,
          studyDays: addTodayToStudyDays(prev.studyDays),
        }
      })
    },
    []
  )

  const setLastVisited = useCallback(
    (subjectSlug: string, topicId: string, tab: PrepTab) => {
      const now = Date.now()
      setState((prev) => {
        const lv = prev.lastVisited
        if (
          lv &&
          lv.subjectSlug === subjectSlug &&
          lv.topicId === topicId &&
          lv.tab === tab &&
          now - lv.updatedAt < 5000
        ) {
          return prev
        }
        return {
          ...prev,
          lastVisited: {
            subjectSlug,
            topicId,
            tab,
            updatedAt: now,
          },
          studyDays: addTodayToStudyDays(prev.studyDays),
        }
      })
    },
    []
  )

  const computeTopicMastery = useCallback(
    (
      topicIndexItem: PrepTopicIndexItem,
      pastTopicQuestions: BCSQuestion[],
      practiceMap: Record<string, PracticeRecord>,
      flashcardIds?: string[]
    ): TopicMasteryResult => {
      return calculateTopicMasteryCore(
        state,
        topicIndexItem,
        pastTopicQuestions,
        practiceMap,
        Date.now(),
        flashcardIds
      )
    },
    [state]
  )

  const computeSubjectMastery = useCallback(
    (
      subjectItem: PrepSubjectIndexItem,
      allQuestions: BCSQuestion[],
      practiceMap: Record<string, PracticeRecord>
    ): SubjectMasteryResult => {
      const nowMs = Date.now()
      const questionsByTopic = new Map<string, BCSQuestion[]>()
      for (const q of allQuestions) {
        if (q.subjectSlug !== subjectItem.slug) continue
        const bucket = questionsByTopic.get(q.topicId)
        if (bucket) {
          bucket.push(q)
        } else {
          questionsByTopic.set(q.topicId, [q])
        }
      }

      let weightedSum = 0
      let totalWeight = 0
      let completedTopics = 0
      let dueFlashcards = 0

      for (const topic of subjectItem.topics) {
        const topicQs = questionsByTopic.get(topic.topicId) ?? []
        const m = calculateTopicMasteryCore(state, topic, topicQs, practiceMap, nowMs)
        const w = getTierWeight(topic.tier52)
        weightedSum += m.totalPct * w
        totalWeight += w
        if (state.completedTopics[topic.topicId]) completedTopics += 1
        dueFlashcards += m.dueFlashcards
      }

      return {
        pct: totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0,
        completedTopics,
        dueFlashcards,
      }
    },
    [state]
  )

  const computeOverallReadiness = useCallback(
    (
      prepIndex: PrepIndex,
      allQuestions: BCSQuestion[],
      practiceMap: Record<string, PracticeRecord>
    ): OverallReadinessResult => {
      const nowMs = Date.now()
      const questionsByTopic = new Map<string, BCSQuestion[]>()
      for (const q of allQuestions) {
        const bucket = questionsByTopic.get(q.topicId)
        if (bucket) {
          bucket.push(q)
        } else {
          questionsByTopic.set(q.topicId, [q])
        }
      }

      const bySubject: Record<string, SubjectMasteryResult> = {}
      let weightedMarksSum = 0
      let totalMarksWeight = 0
      let totalCompletedTopics = 0
      let totalTopics = 0
      let totalDueFlashcards = 0

      for (const subject of prepIndex.subjects) {
        let subjWeightedSum = 0
        let subjWeight = 0
        let subjCompleted = 0
        let subjDue = 0

        for (const topic of subject.topics) {
          const topicQs = questionsByTopic.get(topic.topicId) ?? []
          const m = calculateTopicMasteryCore(state, topic, topicQs, practiceMap, nowMs)
          const w = getTierWeight(topic.tier52)
          subjWeightedSum += m.totalPct * w
          subjWeight += w
          if (state.completedTopics[topic.topicId]) subjCompleted += 1
          subjDue += m.dueFlashcards
        }

        const subjectPct = subjWeight > 0 ? Math.round(subjWeightedSum / subjWeight) : 0
        bySubject[subject.slug] = {
          pct: subjectPct,
          completedTopics: subjCompleted,
          dueFlashcards: subjDue,
        }

        const marksWeight = SUBJECT_MARKS_50PLUS[subject.slug] ?? subject.marks50Plus
        weightedMarksSum += subjectPct * marksWeight
        totalMarksWeight += marksWeight

        totalCompletedTopics += subjCompleted
        totalTopics += subject.topics.length
        totalDueFlashcards += subjDue
      }

      const denominator = totalMarksWeight > 0 ? totalMarksWeight : 200
      return {
        readinessPct: Math.round(weightedMarksSum / denominator),
        completedTopics: totalCompletedTopics,
        totalTopics,
        dueFlashcards: totalDueFlashcards,
        bySubject,
      }
    },
    [state]
  )

  const dailyStreak = useMemo(() => computeDailyStreak(state.studyDays), [state.studyDays])

  const totalDueFlashcards = useMemo(() => {
    const nowMs = Date.now()
    let count = 0
    for (const srs of Object.values(state.flashcardSrs)) {
      if (srs.nextReviewAt <= nowMs) count += 1
    }
    return count
  }, [state.flashcardSrs])

  const exportAllProgress = useCallback((): string => {
    const bookmarks = readArchiveJson<string[]>(ARCHIVE_KEYS.bookmarks, [])
    const mistakes = readArchiveJson<string[]>(ARCHIVE_KEYS.mistakes, [])
    const practice = readArchiveJson<Record<string, PracticeRecord>>(ARCHIVE_KEYS.practice, {})
    const rawTheme = readArchiveJson<string | null>(ARCHIVE_KEYS.theme, 'light')
    const theme: 'light' | 'dark' = rawTheme === 'dark' ? 'dark' : 'light'

    const payload: PrepBackupPayload = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      app: 'bcs-question-bank-web',
      prep: state,
      archive: {
        bookmarks: Array.isArray(bookmarks) ? bookmarks : [],
        mistakes: Array.isArray(mistakes) ? mistakes : [],
        practice: isPlainObject(practice) ? (practice as Record<string, PracticeRecord>) : {},
        theme,
      },
    }

    return JSON.stringify(payload, null, 2)
  }, [state])

  const importAllProgress = useCallback(
    (rawJson: string, onArchiveReload?: () => void): ImportProgressResult => {
      let parsed: unknown
      try {
        parsed = JSON.parse(rawJson)
      } catch {
        return { ok: false, error: 'অবৈধ JSON ফাইল। অনুগ্রহ করে সঠিক ব্যাকআপ ফাইল নির্বাচন করুন।' }
      }

      if (!isPlainObject(parsed)) {
        return { ok: false, error: 'ব্যাকআপ ফাইলের কাঠামো সঠিক নয়।' }
      }

      if (parsed.schemaVersion !== 1) {
        return { ok: false, error: 'অসমর্থিত ব্যাকআপ ভার্সন (schemaVersion: 1 প্রয়োজন)।' }
      }

      const cleanPrep = sanitizePrepState(parsed.prep)
      if (!cleanPrep) {
        return { ok: false, error: 'প্রস্তুতি অগ্রগতি ডেটা (prep) সঠিক ফরম্যাটে নেই।' }
      }

      if (!isPlainObject(parsed.archive)) {
        return { ok: false, error: 'আর্কাইভ ডেটা (archive) সঠিক ফরম্যাটে নেই।' }
      }

      const rawArchive = parsed.archive
      if (!Array.isArray(rawArchive.bookmarks) || !Array.isArray(rawArchive.mistakes)) {
        return { ok: false, error: 'বুকমার্ক বা মিস্টেক তালিকা সঠিক ফরম্যাটে নেই।' }
      }
      if (!isPlainObject(rawArchive.practice)) {
        return { ok: false, error: 'প্র্যাকটিস রেকর্ড সঠিক ফরম্যাটে নেই।' }
      }

      const cleanBookmarks = Array.from(
        new Set(rawArchive.bookmarks.filter((item): item is string => typeof item === 'string'))
      )
      const cleanMistakes = Array.from(
        new Set(rawArchive.mistakes.filter((item): item is string => typeof item === 'string'))
      )

      const cleanPractice: Record<string, PracticeRecord> = {}
      for (const [uid, rec] of Object.entries(rawArchive.practice)) {
        const clean = sanitizePracticeRecord(rec)
        if (clean) {
          cleanPractice[uid] = {
            selected: clean.selected,
            isCorrect: clean.isCorrect,
            answeredAt: clean.answeredAt,
          }
        }
      }

      const cleanTheme: 'light' | 'dark' = rawArchive.theme === 'dark' ? 'dark' : 'light'

      try {
        localStorage.setItem(PREP_STORAGE_KEY, JSON.stringify(cleanPrep))
        localStorage.setItem(ARCHIVE_KEYS.bookmarks, JSON.stringify(cleanBookmarks))
        localStorage.setItem(ARCHIVE_KEYS.mistakes, JSON.stringify(cleanMistakes))
        localStorage.setItem(ARCHIVE_KEYS.practice, JSON.stringify(cleanPractice))
        localStorage.setItem(ARCHIVE_KEYS.theme, JSON.stringify(cleanTheme))
      } catch {
        return { ok: false, error: 'ব্রাউজার স্টোরেজে ডেটা সংরক্ষণ করা যায়নি।' }
      }

      setState(cleanPrep)
      onArchiveReload?.()

      return {
        ok: true,
        summary: {
          completedTopics: Object.keys(cleanPrep.completedTopics).length,
          flashcardsReviewed: Object.keys(cleanPrep.flashcardSrs).length,
          conceptAnswers: Object.keys(cleanPrep.conceptPracticeMap).length,
          bookmarks: cleanBookmarks.length,
          mistakes: cleanMistakes.length,
          archiveAnswers: Object.keys(cleanPractice).length,
        },
      }
    },
    []
  )

  const reloadFromStorage = useCallback(() => {
    setState(readPrepStateFromStorage())
  }, [])

  return {
    completedTopics: state.completedTopics,
    flashcardSrs: state.flashcardSrs,
    conceptPracticeMap: state.conceptPracticeMap,
    topicMiniTestBest: state.topicMiniTestBest,
    lastVisited: state.lastVisited,
    studyDays: state.studyDays,
    dailyStreak,
    totalDueFlashcards,
    toggleTopicComplete,
    rateFlashcard,
    recordConceptAnswer,
    recordMiniTestResult,
    setLastVisited,
    computeTopicMastery,
    computeSubjectMastery,
    computeOverallReadiness,
    exportAllProgress,
    importAllProgress,
    reloadFromStorage,
  }
}
