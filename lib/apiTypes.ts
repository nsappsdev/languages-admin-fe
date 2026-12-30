export type LessonStatus = 'DRAFT' | 'PUBLISHED';
export interface LessonItem {
  id: string;
  lessonId: string;
  text: string;
  order: number;
}
export interface LessonSummary {
  id: string;
  title: string;
  description?: string | null;
  currentPublicationId: string | null;
  status: LessonStatus;
  items: LessonItem[];
}

export interface LearnerSummary {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  vocabularySaved: number;
  progressEvents: number;
}

export interface LearnerLessonProgressSummary {
  lessonId: string;
  lessonTitle: string | null;
  lessonStatus: string | null;
  totalEvents: number;
  itemsStarted: number;
  itemsCompleted: number;
  bestCompletion: number | null;
  lastCompletion: number | null;
  lastActivityAt: string;
}

export interface LearnerProgressSummaryResponse {
  learner: LearnerSummary;
  lessonSummaries: LearnerLessonProgressSummary[];
}

export const DEFAULT_LESSON_TEXT_LIMIT = 5000;
export const MAX_LESSON_TEXT_LIMIT = 20_000;
export const DEFAULT_LESSON_SPLIT_PUNCTUATION = '.,:;';
export type ReadingModeId = 'introduction' | 'teaching' | 'deep_learning';

export interface ReadingModeSettings {
  id: ReadingModeId;
  enabled: boolean;
  displayName: string;
  order: number;
  unknownWordEffectTypeId?: string;
  unknownWordRepetitions?: number;
  repeatSentenceWhenUnknownCountAtLeast?: number;
  sentenceRepetitions?: number;
  repeatSentenceAfterWordPractice?: boolean;
  playbackOrder?: 'word_practice_first' | 'sentence_first';
}

export const MAIN_FONT_OPTIONS = [
  'System',
  'Georgia',
  'Times New Roman',
  'Arial',
  'Helvetica Neue',
  'Courier New',
] as const;
export type MainFontOption = (typeof MAIN_FONT_OPTIONS)[number];

export const TRANSLATION_FONT_OPTIONS = [
  'System',
  'Noto Sans Armenian',
  'Noto Serif Armenian',
  'Mshtakan',
  'Arian AMU',
  'Arial AMU',
  'Arial',
  'Georgia',
] as const;
export type TranslationFontOption = (typeof TRANSLATION_FONT_OPTIONS)[number];

export type VocabularyAudioMode = 'cut' | 'same_voice' | 'selected_voice';

export interface AppSettings {
  mainTextFontId?: string | null;
  translationFontId?: string | null;
  mainTextLineHeight?: number;
  translationLineHeight?: number;
  translationGap?: number;
  readingRowGap?: number;
  readerFonts?: { mainText: ReaderFont | null; translation: ReaderFont | null };
  id: string;
  readingModes: ReadingModeSettings[];
  mainTextFontFamily: MainFontOption;
  mainTextFontSize: number;
  translationFontFamily: TranslationFontOption;
  translationFontSize: number;
  translationFontMinSize: number;
  translationFontMaxSize: number;
  translationLetterSpacingMin: number;
  translationLetterSpacingMax: number;
  wordRepetitionPauseMs: number;
  libraryRevealDelayMs?: number;
  libraryFadeDurationMs?: number;
  libraryPlaySentenceAfterMiss?: boolean;
  libraryPlaySentenceOnLongPress?: boolean;
  maxLessonTextCharacters?: number;
  lessonSplitPunctuation?: string;
  vocabularyAudioMode?: VocabularyAudioMode;
  vocabularyVoiceId?: string | null;
  updatePolicyEnabled: boolean;
  latestAndroidBuildNumber: number;
  minAndroidBuildNumber: number;
  latestIosBuildNumber: number;
  minIosBuildNumber: number;
  androidStoreUrl: string;
  iosStoreUrl: string;
  updateMessage: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReaderFont {
  id: string; label: string; familyName: string; subfamilyName: string;
  format: string; sha256: string; byteLength: number;
  supportsEnglish: boolean; supportsArmenian: boolean;
  archivedAt: string | null; available: boolean; inUse?: boolean;
}
