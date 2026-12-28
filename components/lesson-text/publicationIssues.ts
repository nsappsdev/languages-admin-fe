import type { SentenceRecording, TextReadiness, WordOccurrenceDto } from '../../lib/textAuthoringTypes';
import { armenianTranslation } from '../../lib/vocabularyImport';

export type PublicationIssue = {
  label: string;
  target: 'source' | 'sentences' | 'translation' | 'clips' | 'phrase' | 'import' | 'readiness';
  index?: number;
  wordId?: string;
};

export function readinessIssues(readiness: TextReadiness, recordings: SentenceRecording[], words: WordOccurrenceDto[]): PublicationIssue[] {
  if (readiness.canPublish) return [];
  const issues: PublicationIssue[] = [];
  // Older full-track lessons have no individual recording IDs even when playable.
  const audioReady = readiness.narrationValid && readiness.alignmentStatus === 'OK';
  const missing = recordings.flatMap((sentence, i) => sentence.assetId ? [] : [i]);
  const timing = recordings.findIndex(sentence => sentence.alignmentIssue);
  if (!audioReady && missing.length) {
    const numbers = missing.slice(0, 4).map(i => i + 1).join(', ');
    issues.push({ target: 'sentences', index: missing[0],
      label: `Generate sentence${missing.length > 1 ? 's' : ''} ${numbers}${missing.length > 4 ? ` and ${missing.length - 4} more` : ''}` });
  } else if (!audioReady && timing >= 0) {
    issues.push({ target: 'sentences', index: timing, label: `Review timing for sentence ${timing + 1}` });
  } else if (!audioReady) {
    issues.push({ target: 'sentences', label: recordings.length ? 'Check timings and use saved recordings' : 'Generate sentence audio' });
  }
  if (readiness.selectedMissingTranslationCount) {
    const word = words.find(item => !armenianTranslation(item).trim());
    issues.push({ target: 'translation', wordId: word?.id,
      label: `Add Armenian translation${word ? ` for “${word.text}”` : 's'} (${readiness.selectedMissingTranslationCount} missing)` });
  }
  if (readiness.selectedMissingClipCount && audioReady) {
    const word = words.find(item => !item.clipAssetId);
    issues.push({ target: 'clips', label: `Prepare missing word audio${word ? ` for “${word.text}”` : ''} (${readiness.selectedMissingClipCount} missing)` });
  }
  return issues.length ? issues : [{ target: 'readiness', label: 'Review publishing requirements' }];
}
