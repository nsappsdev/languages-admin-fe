export interface TextContentRevision {
  id: string;
  textId: string;
  sequence: number;
  text: string;
  textSha256: string;
  sourceLanguage: string;
}

export interface TextNarrationSummary {
  id: string;
  assetId: string | null;
  provider: string;
  model: string;
  voiceId: string;
  createdAt: string;
  sentences?: SentenceRecording[];
}

export interface SentenceRecording {
  requiresRegeneration?: boolean;
  generationError?: string;
  alignmentIssue?: string;
  canRepair?: boolean;
  repairError?: string;
  text: string;
  charStart: number;
  charEnd: number;
  assetId: string | null;
  startSample: number;
  endSample: number;
}

export type AlignmentStatus = 'OK' | 'NEEDS_REVIEW';

export interface TextAlignmentSummary {
  id: string;
  status: AlignmentStatus;
}

export interface TextWorkspaceDetail {
  id: string;
  lessonId: string;
  draftVersion: number;
  contentRevision: TextContentRevision | null;
  narration: TextNarrationSummary | null;
  alignmentSummary: TextAlignmentSummary | null;
  audioGenerationConfigured: boolean;
  timingRepairAvailable?: boolean;
  activeNarrationJobId?: string | null;
  latestNarrationJobId?: string | null;
  sentenceEndOffsets?: number[];
  automaticSentenceEndOffsets?: number[];
  sentences?: SentenceRecording[];
  sentenceExplanations?: SentenceExplanation[];
  activeVocabularyJobId?: string | null;
}

export interface SentenceExplanation {
  sentenceId: string;
  charStart: number;
  charEnd: number;
  explanation: string;
  showToLearners?: boolean;
}

export type AudioJobKind = 'GENERATE_NARRATION' | 'EXTRACT_CLIPS' | 'GENERATE_VOCABULARY';
export type AudioJobStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';

export interface AudioJobError {
  code: string;
  message: string;
  retryable: boolean;
}

export interface AudioJob {
  id: string;
  textId: string;
  kind: AudioJobKind;
  status: AudioJobStatus;
  attempt: number;
  resultAssetId: string | null;
  resultId: string | null;
  error: AudioJobError | null;
}

export interface OccurrenceSentence {
  id: string;
  text: string;
  charStart: number;
  charEnd: number;
  occurrenceIds: number[];
}

export interface WordOccurrenceDto {
  id: string;
  ordinal: number;
  text: string;
  charStart: number;
  charEnd: number;
  sentenceId: string;
  speechStartSample: number | null;
  speechEndSample: number | null;
  cutStartSample: number | null;
  cutEndSample: number | null;
  mappingStatus: 'MAPPED' | 'UNMAPPED';
  entryId: string | null;
  endOccurrenceId?: string | null;
  selected: boolean;
  translations: TextVocabularyTranslationDto[];
  clipAssetId: string | null;
}

export interface OccurrencesResponse {
  alignmentId: string;
  draftVersion?: number;
  status: AlignmentStatus;
  sentences: OccurrenceSentence[];
  occurrences: WordOccurrenceDto[];
}

export interface TextVocabularyTranslationDto {
  id: string;
  languageCode: string;
  translation: string;
  usageExample?: string | null;
}

export interface TextVocabularyEntryDto {
  id: string;
  occurrenceId: string;
  endOccurrenceId?: string | null;
  selected: boolean;
  translations: TextVocabularyTranslationDto[];
}

export interface TextReadiness {
  narrationValid: boolean;
  alignmentStatus: AlignmentStatus | 'MISSING';
  selectedCount: number;
  selectedMissingTranslationCount: number;
  selectedMissingClipCount: number;
  eligibleEntryIds: string[];
  canPublish: boolean;
  readyForPublication: boolean;
  reasonCodes: string[];
}
