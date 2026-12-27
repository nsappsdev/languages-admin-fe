import { readinessIssues } from '../publicationIssues';
import type { TextReadiness } from '../../../lib/textAuthoringTypes';

const pending: TextReadiness = {
  canPublish: false, readyForPublication: false, narrationValid: false, alignmentStatus: 'MISSING',
  eligibleEntryIds: [], reasonCodes: ['NARRATION_MISSING', 'SELECTED_MISSING_CLIP'],
  selectedCount: 2, selectedMissingClipCount: 2, selectedMissingTranslationCount: 0,
};
const saved = { text: 'Saved.', assetId: 'ok', charStart: 0, charEnd: 6, startSample: 0, endSample: 100 };
const split = { ...saved, assetId: null };

it('targets the first split half and defers clip instructions until the narration is ready', () => {
  expect(readinessIssues(pending, [saved, split, split, saved], [])).toEqual([
    { target: 'sentences', index: 1, label: 'Generate sentences 2, 3' },
  ]);
  const ready = { ...pending, narrationValid: true, alignmentStatus: 'OK' as const };
  expect(readinessIssues(ready, [saved], [])).toEqual([{ target: 'clips', label: 'Prepare missing word audio (2 missing)' }]);
  expect(readinessIssues({ ...ready, canPublish: true, selectedMissingClipCount: 0 }, [saved], [])).toEqual([]);
});

it('points to the exact recording with invalid timing', () => {
  expect(readinessIssues(pending, [saved, { ...saved, alignmentIssue: 'Invalid timing' }], [])).toEqual([
    { target: 'sentences', index: 1, label: 'Review timing for sentence 2' },
  ]);
});

it('does not recommend sentence generation for a valid full-track narration with missing vocabulary', () => {
  const readiness = { ...pending, narrationValid: true, alignmentStatus: 'OK' as const, selectedMissingTranslationCount: 1 };
  expect(readinessIssues(readiness, [split, split], []).map(issue => issue.target)).toEqual(['translation', 'clips']);
});
