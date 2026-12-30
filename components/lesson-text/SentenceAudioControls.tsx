'use client';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { SentenceExplanation, SentenceRecording } from '../../lib/textAuthoringTypes';
import { TextLimitNotice } from './TextLimitNotice';
import { RecordingPreview } from '../vocabulary/RecordingPreview';

const MAX_SENTENCE_CHARACTERS = 5000;

function sentenceEnds(text: string) {
  if (!text.trim()) return [];
  const parts = [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)];
  const ends = parts.filter((part, index) => /[\p{L}\p{N}]/u.test(part.segment) && (index === parts.length - 1 ||
    !/\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St)\.$/i.test(part.segment.trimEnd())))
    .map(part => part.index + part.segment.length);
  if (ends.length) ends[ends.length - 1] = text.length;
  return ends;
}

type SaveExplanation = (sentenceId: string, explanation: string, showToLearners: boolean) => Promise<void>;

function ExplanationEditor({ index, saved, disabled, onSave, onDirtyChange }: {
  index: number; saved?: SentenceExplanation; disabled: boolean;
  onSave: SaveExplanation;
  onDirtyChange?: (sentenceId: string, dirty: boolean) => void;
}) {
  const sentenceId = `sentence-${index}`;
  const text = saved?.explanation ?? '';
  const shared = saved ? saved.showToLearners === true : true;
  const [value, setValue] = useState(text);
  const [visible, setVisible] = useState(shared);
  const [persisted, setPersisted] = useState({ text, shared });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const dirty = value !== persisted.text || visible !== persisted.shared;
  useEffect(() => {
    if (!dirty) { setValue(text); setVisible(shared); setPersisted({ text, shared }); }
    // Keep an unsaved draft while workspace queries refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, shared]);
  useEffect(() => { onDirtyChange?.(sentenceId, dirty); return () => onDirtyChange?.(sentenceId, false); }, [sentenceId, dirty, onDirtyChange]);
  return <div className="space-y-1">
    <label htmlFor={`explanation-${sentenceId}`} className="text-xs font-semibold text-slate-600">Explanation for sentence {index + 1}</label>
    <textarea id={`explanation-${sentenceId}`} aria-label={`Explanation for sentence ${index + 1}`} value={value} data-dirty={dirty || undefined}
      maxLength={5000} rows={2} disabled={disabled || pending} placeholder="Explain the meaning or context of this sentence"
      onChange={event => setValue(event.target.value)} className="w-full resize-y rounded-md border border-slate-300 px-2 py-1 text-sm" />
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="flex items-center gap-2 text-xs text-slate-700">
        <input type="checkbox" checked={visible} disabled={disabled || pending || !value.trim()}
          aria-label={`Show explanation for sentence ${index + 1} to learners when published`}
          onChange={event => setVisible(event.target.checked)} />
        Show to learners when published
      </label>
      <button type="button" className="rounded-md border border-slate-300 px-3 py-1 text-xs disabled:opacity-50"
        disabled={disabled || pending || !dirty} aria-label={`Save explanation for sentence ${index + 1}`}
        onClick={() => {
          const next = { text: value.trim(), shared: value.trim() ? visible : true };
          setError(''); setPending(true);
          void onSave(sentenceId, next.text, !!next.text && visible).then(() => {
            setValue(next.text); setVisible(next.shared); setPersisted(next);
          }).catch(e => setError(e instanceof Error ? e.message : 'Unable to save explanation.')).finally(() => setPending(false));
        }}>
        {pending ? 'Saving…' : 'Save explanation'}
      </button>
    </div>
    {error ? <p role="alert" className="text-sm text-rose-700">{error}</p> : null}
  </div>;
}

interface SentenceAudioProps {
  text: string;
  recordings: SentenceRecording[];
  unsavedText?: boolean;
  plannedEnds?: number[];
  automaticEnds?: number[];
  explanations?: SentenceExplanation[];
  audioDisabled?: boolean;
  onSave: (endOffsets: number[]) => Promise<void>;
  onSaveText?: (text: string, ends: number[]) => Promise<void>;
  textLimit?: number;
  onSaveExplanation?: SaveExplanation;
  disabled: boolean;
  actionsDisabled?: boolean;
  onGenerate: (endOffsets: number[], sentenceIndex?: number, regenerate?: boolean) => void;
  onRepair?: (sentenceIndex: number) => void;
  onDirtyChange: (dirty: boolean) => void;
  onExplanationDirtyChange?: (sentenceId: string, dirty: boolean) => void;
}

export function SentenceAudioControls(props: SentenceAudioProps) {
  // A newly saved plan must reset local drafts, but keep this text's scroll position.
  const scrollTop = useRef(0);
  const keepPosition = useCallback((list: HTMLOListElement | null) => {
    if (!list) return;
    list.scrollTop = scrollTop.current;
    // Saving below the list can put its first visible row behind the sticky header.
    const header = document.querySelector('[data-publish-header]');
    const bounds = list.getBoundingClientRect();
    if (scrollTop.current && header && bounds.bottom > 0 && bounds.top < header.getBoundingClientRect().bottom) {
      list.scrollIntoView?.({ block: 'center' });
    }
    return () => { scrollTop.current = list.scrollTop; };
  }, []);
  return <SentenceEditor key={JSON.stringify([props.text, props.plannedEnds])} {...props} listRef={keepPosition} />;
}

function SentenceEditor({ listRef, text, unsavedText, recordings, plannedEnds, automaticEnds, explanations, disabled, actionsDisabled, audioDisabled, onSave, onSaveText, textLimit, onSaveExplanation, onGenerate, onRepair, onDirtyChange, onExplanationDirtyChange }: SentenceAudioProps & {
  listRef: React.RefCallback<HTMLOListElement>;
}) {
  const id = useId();
  const initialEnds = plannedEnds ?? (recordings.length
    ? recordings.map((sentence, index) => index === recordings.length - 1 ? text.length : sentence.charEnd)
    : automaticEnds ?? sentenceEnds(text));
  const [edit, setEdit] = useState<{ index: number; value: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [editedEnds, setEditedEnds] = useState<number[] | null>(null);
  const [splitAt, setSplitAt] = useState<{ index: number; offset: number } | null>(null);
  const [saveError, setSaveError] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const ends = editedEnds ?? initialEnds;
  const dirty = editedEnds !== null && JSON.stringify(editedEnds) !== JSON.stringify(initialEnds);
  const editing = edit !== null;
  const locked = disabled || actionsDisabled || editing;
  useEffect(() => { onDirtyChange(dirty || editing); return () => onDirtyChange(false); }, [dirty, editing, onDirtyChange]);
  const spans = ends.map((end, index) => {
    const start = ends[index - 1] ?? 0;
    const raw = text.slice(start, end);
    return { text: raw.trim(), charStart: start + raw.length - raw.trimStart().length, charEnd: end - (raw.length - raw.trimEnd().length) };
  });
  // Saved offsets may include trailing spaces. Only offer a preview for real changes.
  const differentBreaks = automaticEnds && (automaticEnds.length !== spans.length ||
    spans.some((span, i) => i < spans.length - 1 && span.charEnd !== automaticEnds[i]));
  const affectedNotes = dirty && explanations ? explanations.filter(note => !spans.some(span =>
    span.charStart === note.charStart && span.charEnd === note.charEnd)) : [];
  const changed = edit && spans[edit.index];
  const replacement = edit?.value.trim() ?? '';
  const delta = changed ? replacement.length - changed.text.length : 0;
  const canSave = changed && replacement !== changed.text && /[\p{L}\p{N}]/u.test(replacement)
    && (textLimit === undefined || text.length + delta <= textLimit);
  async function saveWording() {
    if (!onSaveText || !edit || !changed || !canSave || saving) return;
    setSaving(true);
    setSaveError('');
    try {
      const source = text.slice(0, changed.charStart) + replacement + text.slice(changed.charEnd);
      const offsets = ends.map((end, i) => i < edit.index ? end : end + delta);
      await onSaveText(source, offsets);
      setEdit(null);
      setEditedEnds(null);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to save sentence.');
    } finally { setSaving(false); }
  }
  const matched = spans.map(span => recordings.find(item =>
    item.charStart === span.charStart && item.charEnd === span.charEnd && item.text === span.text));
  const missing = matched.filter(item => !item?.assetId).length;
  const oversized = spans.some((span, i) => !matched[i]?.assetId && span.text.length > MAX_SENTENCE_CHARACTERS);
  const batchLabel = dirty ? 'Prepare updated sentence audio'
    : missing === 0 ? 'Use saved recordings'
    : missing === spans.length ? 'Generate all sentences'
    : `Generate ${missing} missing ${missing === 1 ? 'sentence' : 'sentences'}`;
  const buttonClass = 'rounded-md border border-slate-300 px-3 py-2 text-xs disabled:opacity-50';
  if (unsavedText) return <p className="text-sm text-slate-600">Save the text to check which sentences need audio. Unchanged recordings will be reused.</p>;
  return <section aria-label="Sentence audio" className="space-y-3 rounded-lg border border-slate-200 p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="text-base font-semibold text-slate-900">Sentence audio</h3>
        <p className="mt-1 text-sm text-slate-600">Review {spans.length} {spans.length === 1 ? 'sentence' : 'sentences'}. {dirty ? 'Save sentence breaks to check for matching recordings.' : `${spans.length - missing} recorded · ${missing} missing`}</p></div>
      {dirty ? <button type="button" disabled={locked} onClick={() => { setEditedEnds(null); setSplitAt(null); setSaveError(''); }} className={buttonClass}>Reset sentence breaks</button>
        : differentBreaks && automaticEnds ? <button type="button" disabled={locked}
          onClick={() => { setEditedEnds(automaticEnds); setSplitAt(null); setSaveError(''); }}
          className={buttonClass}>Preview automatic breaks</button> : null}
    </div>
    {dirty && <div role="status" className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950">
      <p>Unsaved preview · {initialEnds.length} → {spans.length} units. Save the breaks or reset to keep the original units.</p>
      {affectedNotes.length > 0 && <details className="mt-2">
        <summary className="cursor-pointer font-medium">{affectedNotes.length} {affectedNotes.length === 1 ? 'explanation belongs' : 'explanations belong'} to changed units. Open to copy before saving.</summary>
        <p className="my-2">These explanations won’t appear on the new units. Copy any you want to reuse.</p>
        <div className="max-h-64 space-y-2 overflow-y-auto">
          {affectedNotes.map(note => <label key={note.sentenceId} className="block break-words">
            {text.slice(note.charStart, note.charEnd)}
            <textarea readOnly rows={2} value={note.explanation} className="mt-1 w-full resize-y rounded border border-amber-300 bg-white p-2" />
          </label>)}
        </div>
      </details>}
    </div>}
    <p className="text-xs text-slate-500">Edit a sentence below and save it before generating audio. To split, place the cursor between words. Use Join next to combine sentences.</p>
    <ol ref={listRef} className="scroll-mt-32 max-h-96 overscroll-contain [overflow-anchor:none] divide-y divide-slate-200 overflow-y-auto rounded-md border border-slate-200">
      {spans.map((span, index) => {
        const recording = matched[index];
        const active = edit?.index === index;
        const value = active ? edit.value : span.text;
        const tooLong = value.trim().length > MAX_SENTENCE_CHARACTERS;
        let status = dirty ? 'Check after saving' : 'Needs audio';
        if (recording?.assetId) status = recording.alignmentIssue ? 'Timing needs review' : 'Ready';
        if (recording?.generationError) status = recording.assetId ? 'Previous recording available' : 'Generation failed';
        if (active) status = 'Unsaved changes';
        const regenerate = Boolean(recording?.assetId || recording?.requiresRegeneration);
        const offset = splitAt?.index === index ? splitAt.offset : -1;
        const canSplit = offset > span.charStart && offset < span.charEnd &&
          /\s/.test(text[offset - 1] ?? '') && /[\p{L}\p{N}]/u.test(text.slice(span.charStart, offset)) && /[\p{L}\p{N}]/u.test(text.slice(offset, span.charEnd));
        return <li key={span.charStart} data-sentence-index={index} className="space-y-2 p-3">
          <label htmlFor={`${id}-${index}`} className="text-xs font-semibold text-slate-600">Sentence {index + 1} · {status}</label>
          <textarea id={`${id}-${index}`} data-dirty={active || undefined} value={value} rows={2}
            disabled={disabled || actionsDisabled || saving || (editing && !active)}
            onChange={event => {
              const next = event.target.value;
              setSaveError('');
              setSplitAt(null);
              setPreview(null);
              setEdit(next === span.text ? null : { index, value: next });
            }}
            onSelect={event => setSplitAt({ index, offset: span.charStart + event.currentTarget.selectionStart })}
            className="w-full resize-y rounded-md border border-slate-300 bg-white px-2 py-1 text-sm focus-visible:outline-brand-500" />
          {active ? <>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={disabled || saving || !canSave} onClick={() => void saveWording()}
                className={buttonClass + ' bg-slate-900 text-white'}>{saving ? 'Saving…' : 'Save sentence'}</button>
              <button type="button" disabled={saving} onClick={() => { setEdit(null); setSplitAt(null); setSaveError(''); }}
                className={buttonClass}>Cancel</button>
              {dirty ? <span className="text-xs text-slate-600">Saving also keeps your new sentence breaks.</span> : null}
            </div>
            {!/[\p{L}\p{N}]/u.test(replacement) ? <p role="alert" className="text-sm text-rose-700">Enter a word or remove the sentence in Full text.</p> : null}
            {textLimit !== undefined ? <TextLimitNotice length={text.length + delta} limit={textLimit} /> : null}
            {saveError ? <p role="alert" className="text-sm text-rose-700">{saveError}</p> : null}
          </> : <div className="flex flex-wrap gap-2">
            <button type="button" disabled={locked || !canSplit} onClick={() => { setEditedEnds([...ends.slice(0, index), offset, ...ends.slice(index)]); setSplitAt(null); }}
              aria-label={`Split sentence ${index + 1} at cursor`} className={buttonClass}>Split at cursor</button>
            {index < spans.length - 1 ? <button type="button" disabled={locked} onClick={() => { setEditedEnds(ends.filter((_, position) => position !== index)); setSplitAt(null); }}
              aria-label={`Join sentence ${index + 1} with next`} className={buttonClass}>Join next</button> : null}
            {recording?.assetId ? <button type="button" onClick={() => setPreview(preview === recording.assetId ? null : recording.assetId)}
              aria-label={`Listen to sentence ${index + 1}`} className={buttonClass}>{preview === recording.assetId ? 'Close preview' : 'Listen'}</button> : null}
            {recording?.alignmentIssue && onRepair ? <button type="button" disabled={locked || dirty || recording.canRepair === false}
              onClick={() => onRepair(index)} aria-label={`Repair timings for sentence ${index + 1}`} className={buttonClass}>Repair timings</button> : null}
            <button type="button" disabled={locked || audioDisabled || tooLong} onClick={() => onGenerate(ends, index, regenerate)}
              aria-label={`${regenerate ? 'Regenerate' : 'Generate'} sentence ${index + 1}`} className={buttonClass}>{regenerate ? 'Regenerate sentence' : 'Generate sentence'}</button>
          </div>}
          {tooLong ? <p role="alert" className="text-sm text-amber-800">
            Sentence {index + 1} has {value.trim().length.toLocaleString()} characters. Split it before generating audio.
            {' '}Each sentence can have up to {MAX_SENTENCE_CHARACTERS.toLocaleString()} characters.
          </p> : null}
          {recording?.generationError ? <p className="break-words text-sm text-rose-700">{recording.generationError}</p> : null}
          {recording?.requiresRegeneration ? <p className="text-sm text-amber-800">Check ElevenLabs history before regenerating.</p> : null}
          {recording?.alignmentIssue ? <p className="text-sm text-amber-800">{recording.alignmentIssue} {recording.repairError ?? 'The recording is saved. Repair timings keeps the same audio.'}</p> : null}
          {recording?.assetId && preview === recording.assetId ? <RecordingPreview key={recording.assetId} assetId={recording.assetId} word={`sentence ${index + 1}`} /> : null}
          {onSaveExplanation ? <ExplanationEditor index={index} saved={explanations?.find(item =>
            (dirty || item.sentenceId === `sentence-${index}`) && item.charStart === span.charStart && item.charEnd === span.charEnd)}
            disabled={disabled || dirty || editing} onSave={onSaveExplanation} onDirtyChange={onExplanationDirtyChange} /> : null}
        </li>;
      })}
    </ol>
    <div className="flex flex-wrap gap-3">
    {dirty ? <button type="button" data-dirty="true" disabled={locked} onClick={() => { setSaveError(''); void onSave(ends).then(() => setEditedEnds(null)).catch(error => setSaveError(error instanceof Error ? error.message : 'Unable to save sentence breaks.')); }} className={buttonClass}>Save sentence breaks</button> : null}
    <button type="button" disabled={locked || audioDisabled || !spans.length || oversized} onClick={() => onGenerate(ends)}
      className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{batchLabel}</button>
    </div>
    {!editing && saveError ? <p role="alert" className="text-sm text-rose-700">{saveError}</p> : null}
    <p className="text-xs text-slate-500">Editing a sentence keeps its neighbors’ recordings. New recordings use the same voice as the rest of this text. Timing repair keeps the original audio.</p>
  </section>;
}
