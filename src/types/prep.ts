import type { PracticeRecord } from './question'

export type PrepTab = 'learn' | 'shortcuts' | 'flashcards' | 'practice'

export interface PrepRouteState {
  subjectSlug: string | null
  topicId: string | null
  tab: PrepTab
}

export interface PrepConceptBlock {
  id: string
  title: string
  summary: string
  bullets: string[]
  highlight?: string
  examTip?: string
}

export interface PrepTable {
  title: string
  subtitle?: string
  headers: string[]
  rows: string[][]
}

export interface PrepTimelineItem {
  period: string
  title: string
  detail: string
  tag?: string
}

export interface PrepShortcutCard {
  id: string
  title: string
  formula?: string
  technique: string
  example?: string
  whenItBreaks?: string
  timeSaveSec?: number
}

export interface PrepMnemonicCard {
  id: string
  title: string
  cue: string
  decoding: string[]
  usageNote?: string
}

export interface PrepTrapAlert {
  id: string
  title: string
  commonMistake: string
  correctFact: string
  whyTricky: string
}

export interface PrepNctbExcerpt {
  bookTitle: string
  grade: string
  chapter: string
  pageRange: string
  excerpt: string
}

export interface PrepFlashcard {
  id: string
  front: string
  back: string
  hint?: string
  tag?: string
}

export interface PrepConceptMCQ {
  uid: string
  topicId: string
  subjectSlug: string
  sourceLabel: string
  question: string
  options: { label: string; text: string }[]
  correctOption: string
  explanation: string
  shortcutTechnique?: string
  shortcutFormula?: string
  hasMath?: boolean
}

export interface PrepResourceLink {
  kind: 'nctb' | 'book' | 'youtube' | 'web'
  title: string
  subtitle: string
  url?: string
}

export interface PrepTopicLesson {
  topicId: string
  subjectSlug: string
  titleBn: string
  titleEn?: string
  syllabusUnit: string
  estimatedMinutes: number
  overview: string
  highYieldPoints: string[]
  concepts: PrepConceptBlock[]
  tables: PrepTable[]
  timelines: PrepTimelineItem[]
  shortcuts: PrepShortcutCard[]
  mnemonics: PrepMnemonicCard[]
  traps: PrepTrapAlert[]
  nctbExcerpts: PrepNctbExcerpt[]
  flashcards: PrepFlashcard[]
  conceptMcqs: PrepConceptMCQ[]
  resources: PrepResourceLink[]
}

export interface PrepSubjectBundle {
  subjectSlug: string
  generatedAt: string
  topics: Record<string, PrepTopicLesson>
}

export interface PrepVaultEntry {
  id: string
  kind: 'shortcut' | 'mnemonic' | 'trap'
  subjectSlug: string
  topicId: string
  topicTitle: string
  title: string
  preview: string
  formula?: string
  searchText: string
}

export interface PrepTopicIndexItem {
  topicId: string
  subjectSlug: string
  titleBn: string
  syllabusUnit: string
  estimatedMinutes: number
  tier52: number
  predicted52Marks: number
  repeatRate: number
  pastQuestionCount: number
  flashcardCount: number
  shortcutCount: number
  mnemonicCount: number
  trapCount: number
  conceptMcqCount: number
  nctbCount: number
}

export interface PrepSubjectIndexItem {
  slug: string
  nameBn: string
  nameEn: string
  marks50Plus: number
  marksClassic: number
  topicCount: number
  pastQuestionCount: number
  totalEstimatedMinutes: number
  recommendedBooks: string[]
  nctbBooks: string[]
  topChannels: string[]
  topics: PrepTopicIndexItem[]
}

export interface PrepIndex {
  version: string
  generatedAt: string
  syllabusNote: string
  totalSubjects: number
  totalTopics: number
  totalMarks50Plus: number
  subjects: PrepSubjectIndexItem[]
  vault: PrepVaultEntry[]
}

export interface ConstitutionArticle {
  articleNo: string
  part: string
  title: string
  textEn: string
  summaryBn: string
  isHighYield: boolean
  bcsNotes?: string
}

export type FlashcardRating = 'hard' | 'good' | 'easy'

export interface FlashcardSrsState {
  rating: FlashcardRating
  repetitions: number
  nextReviewAt: number
  lastReviewedAt: number
}

export interface ConceptPracticeRecord extends PracticeRecord {
  topicId?: string
}

export interface TopicMiniTestBest {
  scorePct: number
  netScore: number
  total: number
  takenAt: number
}

export interface PrepLastVisited {
  subjectSlug: string
  topicId: string
  tab: PrepTab
  updatedAt: number
}

export interface PrepProgressState {
  completedTopics: Record<string, number>
  flashcardSrs: Record<string, FlashcardSrsState>
  conceptPracticeMap: Record<string, ConceptPracticeRecord>
  topicMiniTestBest: Record<string, TopicMiniTestBest>
  lastVisited: PrepLastVisited | null
  studyDays: string[]
}

export type PrepProgressStore = PrepProgressState

export interface TopicMasteryResult {
  totalPct: number
  lessonPct: number
  flashcardPct: number
  practicePct: number
  dueFlashcards: number
}

export interface SubjectMasteryResult {
  pct: number
  completedTopics: number
  dueFlashcards: number
}

export interface OverallReadinessResult {
  readinessPct: number
  completedTopics: number
  totalTopics: number
  dueFlashcards: number
  bySubject: Record<string, SubjectMasteryResult>
}

export interface PrepBackupArchiveSection {
  bookmarks: string[]
  mistakes: string[]
  practice: Record<string, PracticeRecord>
  theme: 'light' | 'dark'
}

export interface PrepBackupPayload {
  schemaVersion: 1
  exportedAt: string
  app: 'bcs-question-bank-web'
  prep: PrepProgressState
  archive: PrepBackupArchiveSection
}

export interface ImportProgressResult {
  ok: boolean
  error?: string
  summary?: {
    completedTopics: number
    flashcardsReviewed: number
    conceptAnswers: number
    bookmarks: number
    mistakes: number
    archiveAnswers: number
  }
}
