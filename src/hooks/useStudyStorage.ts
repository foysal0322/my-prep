import { useCallback, useEffect, useMemo, useState } from 'react'
import type { PracticeRecord } from '../types/question'
import { persistStorageKey } from '../lib/nativeStorage'

const KEYS = {
  bookmarks: 'bcs_archive_bookmarks_v1',
  mistakes: 'bcs_archive_mistakes_v1',
  practice: 'bcs_archive_practice_v1',
  theme: 'bcs_archive_theme_v1',
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function useStudyStorage() {
  const [bookmarkList, setBookmarkList] = useState<string[]>(() => readJson<string[]>(KEYS.bookmarks, []))
  const [mistakeList, setMistakeList] = useState<string[]>(() => readJson<string[]>(KEYS.mistakes, []))
  const [practiceMap, setPracticeMap] = useState<Record<string, PracticeRecord>>(() =>
    readJson<Record<string, PracticeRecord>>(KEYS.practice, {})
  )
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = readJson<'light' | 'dark' | null>(KEYS.theme, null)
    if (saved === 'light' || saved === 'dark') return saved
    return 'light'
  })

  useEffect(() => {
    persistStorageKey(KEYS.bookmarks, JSON.stringify(bookmarkList))
  }, [bookmarkList])

  useEffect(() => {
    persistStorageKey(KEYS.mistakes, JSON.stringify(mistakeList))
  }, [mistakeList])

  useEffect(() => {
    persistStorageKey(KEYS.practice, JSON.stringify(practiceMap))
  }, [practiceMap])

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    persistStorageKey(KEYS.theme, JSON.stringify(theme))
  }, [theme])

  const bookmarks = useMemo(() => new Set(bookmarkList), [bookmarkList])
  const mistakes = useMemo(() => new Set(mistakeList), [mistakeList])

  const toggleBookmark = useCallback((uid: string) => {
    setBookmarkList((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]))
  }, [])

  const addMistakes = useCallback((uids: string[]) => {
    if (uids.length === 0) return
    setMistakeList((prev) => Array.from(new Set([...prev, ...uids])))
  }, [])

  const removeMistake = useCallback((uid: string) => {
    setMistakeList((prev) => prev.filter((id) => id !== uid))
  }, [])

  const recordPracticeAnswer = useCallback((uid: string, selected: string, isCorrect: boolean) => {
    setPracticeMap((prev) => ({
      ...prev,
      [uid]: { selected, isCorrect, answeredAt: Date.now() },
    }))
    if (!isCorrect) {
      setMistakeList((prev) => (prev.includes(uid) ? prev : [...prev, uid]))
    }
  }, [])

  const clearPracticeSession = useCallback(() => {
    setPracticeMap({})
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
  }, [])

  const reloadFromStorage = useCallback(() => {
    setBookmarkList(readJson<string[]>(KEYS.bookmarks, []))
    setMistakeList(readJson<string[]>(KEYS.mistakes, []))
    setPracticeMap(readJson<Record<string, PracticeRecord>>(KEYS.practice, {}))
    const savedTheme = readJson<'light' | 'dark' | null>(KEYS.theme, null)
    setTheme(savedTheme === 'dark' ? 'dark' : 'light')
  }, [])

  const practiceStats = useMemo(() => {
    const entries = Object.values(practiceMap)
    const correct = entries.filter((e) => e.isCorrect).length
    const total = entries.length
    return {
      total,
      correct,
      wrong: total - correct,
      accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
    }
  }, [practiceMap])

  return {
    bookmarks,
    mistakes,
    practiceMap,
    practiceStats,
    theme,
    toggleTheme,
    toggleBookmark,
    addMistakes,
    removeMistake,
    recordPracticeAnswer,
    clearPracticeSession,
    reloadFromStorage,
  }
}
