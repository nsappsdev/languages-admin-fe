import { importMatchesOverlap, learningOccurrences, matchVocabularyImport, parseVocabularyImport, vocabularyCsv } from './vocabularyImport';
import { importFixture } from './testing/vocabularyFixture';


it('reads quoted CSV, BOM, headers, spreadsheet tabs and arrow pairs without damaging Armenian', () => {
  expect(parseVocabularyImport('\uFEFFword,translation\r\n"look after","հոգ տանել, խնամել"').rows[0]).toMatchObject({ term: 'look after', translation: 'հոգ տանել, խնամել' });
  for (const separator of ['\t', ' → ']) expect(parseVocabularyImport(`look after${separator}հոգ տանել`).rows[0].translation).toBe('հոգ տանել');
  expect(parseVocabularyImport('word,translation\nlook after,հոգ տանել').errors).toEqual([]);
});

it('reports malformed, empty, duplicate and oversized imports before matching', () => {
  for (const input of ['', 'cat', 'cat,', 'cat,կատու,extra', 'cat,կատու\nCAT,այլ', 'word,translation', 'x'.repeat(200001)])
    expect(parseVocabularyImport(input).errors.length).toBeGreaterThan(0);
});

it('matches whole phrases case-insensitively and lists repeated occurrences separately', () => {
  const parsed = parseVocabularyImport('look after → հոգ տանել\ncat → կատու');
  const result = matchVocabularyImport(parsed.rows, importFixture);
  expect(result.matches.map(match => [match.first.id, match.last.id])).toEqual([['word-1', 'word-2'], ['word-4', 'word-5']]);
  expect(result.unmatched.map(row => row.term)).toEqual(['cat']); // never match a substring inside cats
});

it('marks existing translation replacements and selected-range conflicts', () => {
  const data = JSON.parse(JSON.stringify(importFixture)) as typeof importFixture;
  Object.assign(data.occurrences[1], { selected: true, endOccurrenceId: 'word-2', entryId: 'entry-1', translations: [{ id: 't', languageCode: 'hy', translation: 'խնամել' }] });
  const rows = parseVocabularyImport('look after → հոգ տանել\nafter → հետո').rows;
  const result = matchVocabularyImport(rows, data);
  expect(result.matches[0].replace).toBe(true);
  expect(result.matches.find(match => match.first.id === 'word-2')?.issue).toContain('Overlaps');
  expect(learningOccurrences(data)[0].text).toBe('look after');
  expect(importMatchesOverlap(result.matches)).toBe(true);
});

it('does not match a phrase across sentence boundaries', () => {
  const data = JSON.parse(JSON.stringify(importFixture)) as typeof importFixture;
  data.sentences = [{ id: 's1', text: 'Look.', charStart: 0, charEnd: 5, occurrenceIds: [0] }, { id: 's2', text: 'After.', charStart: 6, charEnd: 12, occurrenceIds: [1] }];
  data.occurrences = [{ ...data.occurrences[0], text: 'Look', charStart: 0, charEnd: 4 }, { ...data.occurrences[1], text: 'After', sentenceId: 's2', charStart: 6, charEnd: 11 }];
  expect(matchVocabularyImport(parseVocabularyImport('look after → հոգ տանել').rows, data).matches).toEqual([]);
});

it('keeps valid rows when other rows have no translation and matches without audio', () => {
  const parsed = parseVocabularyImport('look after,հոգ տանել\ncats,\nghost,ուրվական');
  expect(parsed.missingTranslations).toBe(1);
  expect(parsed.rows).toHaveLength(2);
  const data = { ...importFixture, status: 'NEEDS_REVIEW' as const,
    occurrences: importFixture.occurrences.map(word => ({ ...word, mappingStatus: 'UNMAPPED' as const, speechStartSample: null, speechEndSample: null })) };
  const result = matchVocabularyImport(parsed.rows, data);
  expect(result.matches).toHaveLength(2);
  expect(result.matches.every(match => !match.issue)).toBe(true);
  expect(result.unmatched.map(row => row.term)).toEqual(['ghost']);
});

it('accepts more than 500 input rows', () => {
  const parsed = parseVocabularyImport(Array.from({ length: 501 }, (_, i) => `word${i},բառ`).join('\n'));
  expect(parsed.errors).toEqual([]);
  expect(parsed.rows).toHaveLength(501);
});

it('exports repeat occurrences with distinct meanings and only matches their saved positions', () => {
  const data = JSON.parse(JSON.stringify(importFixture)) as typeof importFixture;
  for (const [index, translation] of [[1, 'հոգ տանել, խնամել'], [4, 'հսկել']] as const) {
    Object.assign(data.occurrences[index], { selected: true, endOccurrenceId: data.occurrences[index + 1].id,
      translations: [{ languageCode: 'hy', translation }] });
  }
  const parsed = parseVocabularyImport(vocabularyCsv(data));
  expect(parsed.errors).toEqual([]);
  expect(matchVocabularyImport(parsed.rows, importFixture).matches.map(match => [match.first.id, match.row.translation]))
    .toEqual([['word-1', 'հոգ տանել, խնամել'], ['word-4', 'հսկել']]);
  expect(matchVocabularyImport([{ ...parsed.rows[0], position: 3 }], importFixture).matches).toEqual([]);
  expect(parseVocabularyImport('word,translation,position\ncats,կատուներ,0').rows).toEqual([]);
});

it('escapes spreadsheet formulae when exporting vocabulary', () => {
  const data = JSON.parse(JSON.stringify(importFixture)) as typeof importFixture;
  Object.assign(data.occurrences[0], { selected: true, translations: [{ languageCode: 'hy', translation: '=1+1' }] });
  expect(vocabularyCsv(data)).toContain("'=1+1");
});
