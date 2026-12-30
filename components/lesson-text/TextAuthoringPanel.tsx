'use client';
import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ApiError } from '../../hooks/useApiClient';
import { VocabularyTools } from './VocabularyTools';
import { useAudioJob } from '../../hooks/useAudioJob';
import { useTextAuthoringMutations, useTextOccurrences, useTextReadiness, useTextWorkspace } from '../../hooks/useTextAuthoring';
import { OccurrenceSelection } from './OccurrenceSelection';
import { TextVocabularyEditor } from './TextVocabularyEditor';
import { TextReadinessPanel } from './TextReadinessPanel';
import { VocabularyImport } from './VocabularyImport';
import { learningOccurrences } from '../../lib/vocabularyImport';
import { SentenceAudioControls } from './SentenceAudioControls';
import { VocabularyAudioControls } from './VocabularyAudioControls';
import { TextLimitNotice } from './TextLimitNotice';
import { readinessIssues, type PublicationIssue } from './publicationIssues';
import { DEFAULT_LESSON_TEXT_LIMIT } from '../../lib/apiTypes';

export function TextAuthoringPanel({ lessonId, textId, textLimit = DEFAULT_LESSON_TEXT_LIMIT, onBusyChange, onIssuesChange, jump }: {
  onIssuesChange?: (id: string, issues: PublicationIssue[]) => void; jump?: PublicationIssue;
  lessonId: string; textId: string; textLimit?: number; onBusyChange?: (textId: string, busy: boolean) => void;
}) {
  const queries = useQueryClient();
  const [draft, setDraft] = useState<{ value: string; version: number } | null>(null);
  const [remove, setRemove] = useState<{ id: string; name: string; version: number; alignmentId: string } | null>(null);
  const [sourceError, setSourceError] = useState('');
  const [jobId, setJobId] = useState<string | null>(null);
  const [savingEntryId, setSavingEntryId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importDirty, setImportDirty] = useState(false);
  const [phraseDirty, setPhraseDirty] = useState(false);
  const [wordAudioBusy, setWordAudioBusy] = useState(false);
  const [sentenceDirty, setSentenceDirty] = useState(false);
  const [explanationsDirty, setExplanationsDirty] = useState<Record<string, boolean>>({});
  const [dirtyTranslations, setDirtyTranslations] = useState<Record<string, boolean>>({});
  const translationsDirty = Object.values(dirtyTranslations).some(Boolean);
  const explanationDirty = Object.values(explanationsDirty).some(Boolean);
  // A background refresh must not remount an editor that has unsaved input.
  const editing = sentenceDirty || translationsDirty || explanationDirty || importDirty || phraseDirty || !!remove;
  const workspaceQuery = useTextWorkspace(lessonId, textId, editing);
  const workspace = workspaceQuery.data?.text;
  const alignmentId = workspace?.alignmentSummary?.id ?? null;
  const occurrencesQuery = useTextOccurrences(lessonId, textId, alignmentId, editing || !!workspace?.activeNarrationJobId);
  const readinessQuery = useTextReadiness(lessonId, textId);
  const mutations = useTextAuthoringMutations(lessonId, textId);
  const jobQuery = useAudioJob(workspace?.activeNarrationJobId ?? jobId ?? workspace?.latestNarrationJobId ?? null);
  const savedText = workspace?.contentRevision?.text ?? '';
  const text = draft?.value ?? savedText;
  const textDirty = text !== savedText;
  const conflict = textDirty && draft?.version !== workspace?.draftVersion;
  const loadFailed = !!workspaceQuery.error || !!occurrencesQuery.error;
  const loadingWords = !!alignmentId && !occurrencesQuery.data && !loadFailed;
  const generating = mutations.requestNarrationJob.isPending || mutations.requestTimingRepair?.isPending || jobQuery.data?.job.status === 'QUEUED' || jobQuery.data?.job.status === 'RUNNING' || Boolean(workspace?.activeNarrationJobId);
  const savingVocabulary = mutations.restoreVocabulary.isPending || wordAudioBusy || mutations.setSelection.isPending || mutations.setTranslations.isPending || mutations.importVocabulary.isPending;
  const busy = mutations.saveSentencePlan.isPending || sentenceDirty || explanationDirty || mutations.saveSentenceExplanation.isPending || savingVocabulary ||
    importDirty || phraseDirty || textDirty || generating || mutations.saveContentRevision.isPending || translationsDirty;

  useEffect(() => {
    onBusyChange?.(textId, busy || loadingWords || loadFailed);
    return () => onBusyChange?.(textId, false);
  }, [onBusyChange, textId, busy, loadingWords, loadFailed]);
  useEffect(() => {
    if (jobQuery.data?.job.status === 'SUCCEEDED' || jobQuery.data?.job.status === 'FAILED') {
      void queries.invalidateQueries({ queryKey: ['text-workspace', lessonId, textId] });
      void queries.invalidateQueries({ queryKey: ['text-occurrences', lessonId, textId] });
      void queries.invalidateQueries({ queryKey: ['text-readiness', lessonId, textId] });
    }
  }, [jobQuery.data?.job.status, jobQuery.data?.job.id, queries, lessonId, textId]);
  const onTranslationDirty = useCallback((id: string, dirty: boolean) => {
    setDirtyTranslations(previous => previous[id] === dirty ? previous : { ...previous, [id]: dirty });
  }, []);
  const onExplanationDirty = useCallback((id: string, dirty: boolean) => {
    setExplanationsDirty(previous => previous[id] === dirty ? previous : { ...previous, [id]: dirty });
  }, []);
  const readiness = readinessQuery.data?.readiness;
  const occurrences = occurrencesQuery.data;
  const recordings = workspace?.sentences;
  useEffect(() => {
    if (!onIssuesChange) return;
    const issues: PublicationIssue[] = [];
    if (loadFailed) issues.push({ target: 'translation', label: 'Reload the saved vocabulary' });
    if (textDirty) issues.push({ target: 'source', label: conflict ? 'Review conflicting text changes' : !text.trim() ? 'Enter text' : text.length > textLimit ? 'Shorten the source text' : 'Save source text' });
    if (sentenceDirty) issues.push({ target: 'sentences', label: 'Save sentence edits or breaks' });
    if (explanationDirty) issues.push({ target: 'sentences', label: 'Save the edited explanation' });
    if (importDirty) issues.push({ target: 'import', label: 'Finish or cancel vocabulary import' });
    if (phraseDirty) issues.push({ target: 'phrase', label: 'Finish or cancel phrase selection' });
    if (translationsDirty) {
      const word = occurrences?.occurrences.find(item => dirtyTranslations[item.id]);
      issues.push({ target: 'translation', wordId: word?.id, label: word ? `Save translation for “${word.text}”` : 'Save translations' });
    }
    if (generating) issues.push({ target: 'sentences', label: 'Generating sentence audio…' });
    if (wordAudioBusy) issues.push({ target: 'clips', label: 'Finish word audio edits or wait for processing' });
    if (!busy && readiness && !readiness.canPublish) {
      issues.push(...readinessIssues(readiness, recordings ?? [], occurrences ? learningOccurrences(occurrences) : []));
    }
    onIssuesChange(textId, issues);
  }, [onIssuesChange, textId, loadFailed, conflict, textDirty, text, textLimit, sentenceDirty, explanationDirty, importDirty, phraseDirty,
    translationsDirty, dirtyTranslations, occurrences, generating, wordAudioBusy, busy, readiness, recordings]);

  useEffect(() => {
    if (!jump) return;
    if (jump.target === 'translation' && jump.wordId) {
      setFocusedId(jump.wordId);
      setFocusRequest(value => value + 1);
      return;
    }
    const panel = document.getElementById(`text-editor-${textId}`);
    const selectors = {
      source: 'details textarea', sentences: jump.index === undefined ? '[aria-label="Sentence audio"]' : `[data-sentence-index="${jump.index}"] textarea`,
      import: '[aria-label="Import words and phrases"] textarea', phrase: '[aria-label="Lesson text"]',
      translation: '[aria-label="Selected words and translations"]', clips: '[aria-label="Word audio"]', readiness: '[data-readiness]',
    };
    const target = (jump.target === 'sentences' && jump.index === undefined && panel?.querySelector<HTMLElement>('[data-dirty=true]'))
      || panel?.querySelector<HTMLElement>(selectors[jump.target]);
    if (!target) return;
    const details = target.closest('details');
    if (details) details.open = true;
    if (target.tabIndex < 0) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView?.({ block: 'center' });
  }, [jump, textId]);

  const run = async (action: () => Promise<void>) => {
    setActionError(null);
    try { await action(); } catch (error) { setActionError(error instanceof Error ? error.message : 'Unable to save changes'); }
  };
  const saveSource = () => {
    if (!workspace) throw new Error('Reload the text before saving.');
    return mutations.saveContentRevision.mutateAsync({
      text, sourceLanguage: workspace.contentRevision?.sourceLanguage ?? 'en',
      expectedDraftVersion: textDirty && draft ? draft.version : workspace.draftVersion,
    });
  };
  const saveFullText = async () => {
    setSourceError('');
    try { await saveSource(); setDraft(null); }
    catch (error) {
      setSourceError(error instanceof Error ? error.message : 'Unable to save this text.');
      if (error instanceof ApiError && error.status === 409) void workspaceQuery.refetch();
    }
  };
  const reloadWords = async () => {
    const fresh = await workspaceQuery.refetch();
    if (fresh.data?.text.alignmentSummary?.id === alignmentId) await occurrencesQuery.refetch();
  };
  const saveAndGenerate = async (sentenceEndOffsets?: number[], sentenceIndex?: number, regenerate?: boolean) => {
    const saved = await saveSource();
    const result = await mutations.requestNarrationJob.mutateAsync({ contentRevisionId: saved.revision.id, sentenceEndOffsets, ...(regenerate ? { regenerateSentenceIndex: sentenceIndex } : { sentenceIndex }), expectedDraftVersion: saved.textVersion });
    setJobId(result.job.id);
  };
  const version = occurrences?.draftVersion ?? workspace?.draftVersion;
  const toggle = async (occurrenceId: string, selected: boolean) => {
    if (!alignmentId || version === undefined || !occurrences) return;
    if (!selected) {
      const word = learningOccurrences(occurrences).find(item => item.id === occurrenceId);
      if (word) setRemove({ id: occurrenceId, alignmentId, version, name: word.text });
      return;
    }
    await mutations.setSelection.mutateAsync({ alignmentId, expectedDraftVersion: version, changes: [{ occurrenceId, selected }] });
  };
  const saveTranslation = async (entryId: string, translation: string) => {
    const word = occurrences?.occurrences.find(item => item.entryId === entryId);
    if (!word || !translation.trim() || version === undefined) return;
    // The API replaces this entry's complete set. Keep unrelated languages
    // and usage examples when the admin only edits the Armenian text.
    const translations = word.translations.map(({ languageCode, translation, usageExample }) => ({
      languageCode, translation, usageExample: usageExample ?? undefined,
    }));
    const current = translations.find(item => ['hy', 'am'].includes(item.languageCode));
    if (current) current.translation = translation.trim();
    else translations.push({ languageCode: 'hy', translation: translation.trim(), usageExample: undefined });
    setSavingEntryId(entryId);
    try { await mutations.setTranslations.mutateAsync({ entryId, expectedDraftVersion: version, translations }); }
    finally { setSavingEntryId(null); }
  };
  if (workspaceQuery.isLoading) return <p className="text-sm text-slate-500">Loading text…</p>;
  if (!workspace) return <p role="alert" className="text-sm text-rose-700">Unable to load text. <button onClick={() => void workspaceQuery.refetch()} className="underline">Try again</button></p>;
  return <section aria-label="Text authoring" className="min-w-0 space-y-4">
    <div>
    <details open className="rounded-lg border border-slate-200 p-3">
      <summary className="cursor-pointer text-sm font-semibold text-slate-800 focus-visible:outline-brand-500">Source text <span className="ml-2 font-normal text-slate-600">{text.length.toLocaleString()} / {textLimit.toLocaleString()} characters</span></summary>
      <div className="mt-3">
      <label htmlFor={`text-${textId}`} className="text-sm font-medium text-slate-700">Full text</label>
      <textarea id={`text-${textId}`} value={text} aria-invalid={text.length > textLimit} onChange={event => {
        const value = event.target.value;
        setSourceError('');
        setDraft(value === savedText ? null : { value, version: textDirty && draft ? draft.version : workspace.draftVersion });
      }} rows={5} disabled={sentenceDirty || translationsDirty || mutations.saveContentRevision.isPending || generating || savingVocabulary || importDirty || phraseDirty || explanationDirty || mutations.saveSentenceExplanation.isPending}
        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      {textDirty ? <TextLimitNotice length={text.length} limit={textLimit} /> : null}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void saveFullText()} disabled={conflict || !textDirty || !text.trim() || text.length > textLimit || generating || mutations.saveContentRevision.isPending || savingVocabulary || translationsDirty || importDirty || phraseDirty}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {mutations.saveContentRevision.isPending ? 'Saving…' : 'Save text'}
        </button>
        {textDirty && <>
          <span className="text-xs text-amber-800">Unsaved text changes</span>
          <button type="button" className="text-xs text-slate-700 underline" disabled={mutations.saveContentRevision.isPending}
            onClick={() => { setDraft(null); setSourceError(''); }}>Discard text edits</button>
        </>}
      </div>
      {conflict ? <div role="alert" className="mt-2 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
        This text changed while you were editing. Copy your changes before discarding these edits and applying them to the latest version.
        <details className="mt-2"><summary className="cursor-pointer font-semibold">View latest saved text</summary>
          <p className="max-h-48 overflow-y-auto whitespace-pre-wrap">{savedText}</p>
        </details>
      </div> : sourceError ? <p role="alert" className="mt-2 text-sm text-rose-700">{sourceError}</p> : null}
      {workspace.narration ? <p className="mt-2 text-xs text-slate-500">Matching sentence recordings are reused. Unchanged words and phrases keep their translations.</p> : null}
      {!workspace.audioGenerationConfigured ? <p className="mt-2 text-sm text-amber-800">Sentence audio generation is not configured. Contact your administrator.</p> : null}
      </div>
    </details>

    </div>
    <SentenceAudioControls key={textId} text={text}
      unsavedText={textDirty} recordings={textDirty ? [] : workspace.sentences ?? []}
      plannedEnds={textDirty ? undefined : workspace.sentenceEndOffsets}
      automaticEnds={workspace.automaticSentenceEndOffsets}
      explanations={workspace.sentenceExplanations}
      actionsDisabled={explanationDirty || mutations.saveSentenceExplanation.isPending}
      disabled={textDirty || generating || mutations.saveSentencePlan.isPending || mutations.saveContentRevision.isPending || savingVocabulary || translationsDirty || importDirty || phraseDirty}
      audioDisabled={!workspace.audioGenerationConfigured}
      textLimit={textLimit}
      onSaveText={async (updatedText, sentenceEndOffsets) => {
        await mutations.saveContentRevision.mutateAsync({
          text: updatedText, sentenceEndOffsets, expectedDraftVersion: workspace.draftVersion,
          sourceLanguage: workspace.contentRevision!.sourceLanguage,
        });
        setDraft(null);
      }}
      onSave={async ends => { await mutations.saveSentencePlan.mutateAsync({ contentRevisionId: workspace.contentRevision!.id, expectedDraftVersion: workspace.draftVersion, sentenceEndOffsets: ends }); }}
      onSaveExplanation={async (sentenceId, explanation, showToLearners) => { await mutations.saveSentenceExplanation.mutateAsync({ contentRevisionId: workspace.contentRevision!.id, expectedDraftVersion: workspace.draftVersion, sentenceId, explanation, showToLearners }); }}
      onExplanationDirtyChange={onExplanationDirty}
      onRepair={index => void run(async () => { const result = await mutations.requestTimingRepair.mutateAsync({ contentRevisionId: workspace.contentRevision!.id, expectedDraftVersion: workspace.draftVersion, sentenceIndex: index }); setJobId(result.job.id); })}
      onDirtyChange={setSentenceDirty} onGenerate={(ends, index, regenerate) => void run(() => saveAndGenerate(ends, index, regenerate))} />
    {workspace.timingRepairAvailable ? <div className="flex flex-wrap items-center gap-3">
      <button type="button" disabled={busy} onClick={() => void run(async () => { const result = await mutations.requestTimingRepair.mutateAsync({ contentRevisionId: workspace.contentRevision!.id, expectedDraftVersion: workspace.draftVersion }); setJobId(result.job.id); })}
        className="rounded-md border border-slate-300 px-3 py-2 text-sm">Repair saved timings</button>
      <p className="text-xs text-slate-600">Keeps existing recordings. Missing audio is not generated.</p>
    </div> : null}
    {generating ? <p role="status" className="text-sm text-slate-600">Preparing audio and timings…</p> : null}
    {jobQuery.data?.job.status === 'FAILED' ? <p role="alert" className="text-sm text-rose-700">{jobQuery.data.job.error?.message ?? 'Sentence generation failed. Try again.'}</p> : null}
    {actionError ? <p role="alert" className="text-sm text-rose-700">{actionError}</p> : null}
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
      <div><h3 className="text-base font-semibold text-slate-900">Learning words &amp; phrases</h3><p className="mt-1 text-sm text-slate-600">Choose from the text, then add Armenian translations.</p></div>
      <VocabularyTools data={occurrences} version={version ?? workspace.draftVersion} busy={busy || loadFailed}
        importOpen={importOpen} onImport={() => setImportOpen(true)}
        pending={mutations.restoreVocabulary.isPending} onRestore={mutations.restoreVocabulary.mutateAsync} />
    </div>
    {loadFailed && <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
      Could not refresh the saved vocabulary. {occurrences ? 'Showing the last loaded version.' : ''}
      {' '}<button type="button" className="underline" onClick={() => void reloadWords()}>Retry loading vocabulary</button>
    </p>}
    {remove && <ConfirmDialog title="Remove this learning entry?" tone="danger" confirmLabel="Remove entry"
      description={`“${remove.name}” and its translation and audio will be removed from the learning list for this occurrence.`}
      isPending={mutations.setSelection.isPending} onCancel={() => setRemove(null)}
      onConfirm={() => void run(async () => {
        try { await mutations.setSelection.mutateAsync({ alignmentId: remove.alignmentId, expectedDraftVersion: remove.version,
          changes: [{ occurrenceId: remove.id, selected: false }] }); }
        finally { setRemove(null); }
      })} />}
    {importOpen && occurrencesQuery.data ? <fieldset className="min-w-0" disabled={sentenceDirty || textDirty || generating || translationsDirty}>
      <VocabularyImport data={occurrencesQuery.data} pending={mutations.importVocabulary.isPending} onDirtyChange={setImportDirty}
        onClose={() => { setImportOpen(false); setImportDirty(false); }} onImport={input => mutations.importVocabulary.mutateAsync(input)} />
    </fieldset> : null}
    {occurrencesQuery.data?.occurrences.some(word => word.selected) ? <VocabularyAudioControls lessonId={lessonId} textId={textId} draftVersion={workspace.draftVersion}
      activeJobId={workspace.activeVocabularyJobId} onBusyChange={setWordAudioBusy}
      disabled={busy} /> : null}
    <fieldset disabled={loadFailed || mutations.restoreVocabulary.isPending || sentenceDirty || wordAudioBusy || textDirty || generating || mutations.saveContentRevision.isPending || mutations.importVocabulary.isPending || importDirty || explanationDirty || mutations.saveSentenceExplanation.isPending} className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <section aria-label="Lesson text" className="min-w-0">
        <h4 className="mb-3 text-sm font-semibold text-slate-800">Text</h4>
        <div className="max-h-[40rem] overflow-y-auto overscroll-contain [contain:layout_paint] pr-2">
        {occurrencesQuery.data ? <OccurrenceSelection key={alignmentId} occurrences={occurrencesQuery.data}
          onDraftChange={setPhraseDirty}
          onCreatePhrase={async (first, last) => {
            if (!alignmentId) return;
            await mutations.setSelection.mutateAsync({ alignmentId, expectedDraftVersion: version ?? workspace.draftVersion, changes: [{ occurrenceId: first, endOccurrenceId: last, selected: true }] });
            setFocusedId(first); setFocusRequest(value => value + 1);
          }}
          pendingOccurrenceId={mutations.setSelection.isPending ? mutations.setSelection.variables?.changes[0]?.occurrenceId ?? null : null}
          onToggle={(id, selected) => void run(() => toggle(id, selected))} focusedOccurrenceId={focusedId}
          onFocusOccurrence={id => { setFocusedId(id); setFocusRequest(value => value + 1); }} />
          : <p className="text-sm text-slate-500">{loadFailed ? 'Saved text unavailable.' : loadingWords ? 'Loading saved text…' : 'Save the text to select words.'}</p>}
        </div>
      </section>
      <section aria-label="Selected words and translations" className="min-w-0">
        <h4 className="mb-3 text-sm font-semibold text-slate-800">Translations &amp; audio</h4>
        {occurrences ? <TextVocabularyEditor audioLocation={{ lessonId, textId }} audioDisabled={busy} key={alignmentId} selectedOccurrences={learningOccurrences(occurrences)}
          sentences={occurrences.sentences} focusedOccurrenceId={focusedId} focusRequest={focusRequest}
          onRemove={id => void run(() => toggle(id, false))} isSelecting={mutations.setSelection.isPending}
          onSaveTranslation={(id, translation) => void run(() => saveTranslation(id, translation))}
          savingEntryId={savingEntryId} onDirtyChange={onTranslationDirty} />
          : <p role="status" className="text-sm text-slate-500">{loadFailed ? 'Vocabulary unavailable.' : loadingWords ? 'Loading translations and audio…' : 'Save the text to load vocabulary.'}</p>}
      </section>
    </fieldset>
    <div data-readiness><TextReadinessPanel readiness={readiness} /></div>
  </section>;
}
