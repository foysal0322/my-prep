export interface QuestionOption {
  label: string
  text: string
}

export interface SiblingRef {
  uid: string
  examSlug: string
  examName: string
  bcsNumber: number
  qNum: number
}

export interface BCSQuestion {
  uid: string
  examSlug: string
  examName: string
  bcsNumber: number
  examYear: number | null
  examDate: string
  regime: string
  isSpecial: boolean
  isCancelled: boolean
  qNum: number
  subjectSlug: string
  topicId: string
  chapter: string
  tier52: number
  predicted52Marks: number
  question: string
  options: QuestionOption[]
  correctOption: string
  correctOptions: string[]
  correctAnswerText: string
  explanation: string
  originalExplanation: string
  shortcutTechnique: string
  shortcutFormula: string
  timeSaveTip: string
  aiEnriched: boolean
  qImages: string[]
  eImages: string[]
  hasMath: boolean
  clusterId: string | null
  clusterSize: number
  repeatEditions: number[]
  siblings: SiblingRef[]
  isCurrentAffairs: boolean
  search: string
}

export interface ExamMeta {
  slug: string
  bcsNumber: number
  name: string
  group: string
  regime: string
  isSpecial: boolean
  isCancelled: boolean
  examYear: number | null
  examDate: string
  totalMarks: number
  negativeMark: number
  questionCount: number
}

export interface TopicMeta {
  topicId: string
  subjectSlug: string
  chapter: string
  microTopic: string
  predicted52Marks: number
  appearanceProb52: number
  tier52: number
  isDynamic: boolean
  repeatRate: number
  questionCount: number
}

export interface SubjectMeta {
  slug: string
  nameBn: string
  nameEn: string
  officialMarks: number
  isCore: boolean
  questionCount: number
  topics: TopicMeta[]
}

export interface ArchiveStats {
  totalQuestions: number
  totalExams: number
  totalSubjects: number
  totalTopics: number
  mathShortcutCount: number
  aiEnrichedCount: number
  missingExplanationCount: number
  repeatedQuestionsCount: number
  withImagesCount: number
  tier1QuestionsCount: number
}

export interface ArchiveMeta {
  generatedAt: string
  stats: ArchiveStats
  exams: ExamMeta[]
  subjects: SubjectMeta[]
}

export type StudyMode = 'prep' | 'read' | 'practice' | 'exam' | 'analytics' | 'map'

export type ExamTypeFilter = 'all' | 'general' | 'special' | 'medical_dental'

export type SerialRangePreset = 'all' | 'modern_35_50' | 'recent_40_51' | 'classic_10_34' | 'special_only'

export type SortOrder = 'newest' | 'oldest' | 'most_repeated' | 'tier52_priority' | 'shuffle'

export interface FilterState {
  query: string
  examSlugs: string[]
  serialPreset: SerialRangePreset
  examType: ExamTypeFilter
  subjectSlug: string | null
  topicId: string | null
  repeatedOnly: boolean
  tier1Only: boolean
  shortcutOnly: boolean
  imagesOnly: boolean
  bookmarkedOnly: boolean
  mistakesOnly: boolean
  sortBy: SortOrder
  shuffleSeed: number
}

export interface PracticeRecord {
  selected: string
  isCorrect: boolean
  answeredAt: number
}

export interface ExamResultSummary {
  totalQuestions: number
  attempted: number
  correct: number
  wrong: number
  unanswered: number
  negativeMark: number
  netScore: number
  accuracyPct: number
  elapsedSeconds: number
  bySubject: {
    subjectSlug: string
    subjectName: string
    total: number
    correct: number
    wrong: number
  }[]
}
