'use client';

import { useEffect, useRef, useState } from 'react';
import { useAudioAsset } from '../../hooks/useAudioAsset';
import { OccurrenceSentence, WordOccurrenceDto } from '../../lib/textAuthoringTypes';
import { armenianTranslation } from '../../lib/vocabularyImport';
import { WordAudioEditor, type AudioLocation } from './WordAudioEditor';

function stopOtherClips() {
  document.querySelectorAll<HTMLAudioElement>('audio[data-word-clip]').forEach(audio => { if (!audio.paused) audio.pause(); });
}

/** Clip controls stay small; duration comes from the actual authenticated audio. */
function ClipPlayer({ assetId, occurrenceId, word }: { assetId: string; occurrenceId: string; word: string }) {
  const { url, error, isLoading } = useAudioAsset(assetId);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState<number | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const togglePlayback = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    setPlaybackError(null);
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      stopOtherClips();
      audio.currentTime = 0;
      await audio.play();
    } catch {
      setPlaybackError('Could not play this clip. Try again.');
    }
  };

  return (
    <>
      <button type="button" onClick={() => void togglePlayback()} disabled={!url || isLoading || Boolean(error)}
        aria-label={`${playing ? 'Pause' : 'Play'} clip for ${word} `}
        title={playing ? 'Pause clip' : 'Play saved word audio'}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 hover:border-brand-300 hover:text-brand-700 focus-visible:outline-brand-500 disabled:opacity-50">
        <span aria-hidden="true">{playing ? 'Ⅱ' : '▶'}</span>
        {duration !== null ? `${duration.toFixed(2)}s` : isLoading ? 'Loading' : 'Clip'}
      </button>
      {url ? <audio data-word-clip ref={audioRef} src={url} preload="metadata" data-testid={`clip-player-${occurrenceId}`}
        onLoadedMetadata={(event) => {
          const value = event.currentTarget.duration;
          setDuration(Number.isFinite(value) ? value : null);
        }}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
        onError={() => { setPlaying(false); setPlaybackError('Unable to decode this audio clip.'); }}
      /> : null}
      {error || playbackError ? <span role="alert" className="basis-full text-xs text-rose-700">{error ?? playbackError}</span> : null}
    </>
  );
}

interface TextVocabularyEditorProps {
  audioLocation?: AudioLocation;
  audioDisabled?: boolean;
  selectedOccurrences: WordOccurrenceDto[];
  onSaveTranslation: (entryId: string, translation: string) => void;
  savingEntryId: string | null;
  sentences: OccurrenceSentence[];
  focusedOccurrenceId: string | null;
  focusRequest: number;
  onRemove: (occurrenceId: string) => void;
  isSelecting: boolean;
  onDirtyChange?: (occurrenceId: string, dirty: boolean) => void;
}

function OccurrenceRow({
  onEditAudio, audioDisabled,
  occurrence,
  onSaveTranslation,
  savingEntryId,
  sentence,
  sentenceNumber,
  focused,
  focusRequest,
  onRemove,
  isSelecting,
  onDirtyChange,
}: {
  onEditAudio?: () => void; audioDisabled?: boolean;
  occurrence: WordOccurrenceDto;
  onSaveTranslation: (entryId: string, translation: string) => void;
  savingEntryId: string | null;
  sentence?: OccurrenceSentence;
  sentenceNumber: number;
  focused: boolean;
  focusRequest: number;
  onRemove: (occurrenceId: string) => void;
  isSelecting: boolean;
  onDirtyChange?: (occurrenceId: string, dirty: boolean) => void;
}) {
  const saved = armenianTranslation(occurrence);
  const [edit, setEdit] = useState<{ original: string; value: string } | null>(null);
  const draft = edit?.value ?? saved;
  const conflict = !!edit && edit.original !== saved && edit.value.trim() !== saved;
  // A successful save can trim the draft. Keep a different local edit visible
  // if another administrator saved an unrelated value during a refresh.
  useEffect(() => {
    if (edit && edit.original !== saved && edit.value.trim() === saved) setEdit(null);
  }, [edit, saved]);
  const rowRef = useRef<HTMLDivElement>(null);
  const translationRef = useRef<HTMLInputElement>(null);
  const missingTranslation = !saved.trim();
  const hasChanged = draft !== saved;
  const saving = savingEntryId === occurrence.entryId;
  const canSave = !conflict && draft.trim() !== saved && !!draft.trim() && !!occurrence.entryId && !savingEntryId && !isSelecting;

  useEffect(() => {
    onDirtyChange?.(occurrence.id, hasChanged || saving);
    return () => onDirtyChange?.(occurrence.id, false);
  }, [onDirtyChange, occurrence.id, hasChanged, saving]);

  useEffect(() => {
    if (focused) {
      rowRef.current?.scrollIntoView?.({ block: 'center' });
      translationRef.current?.focus({ preventScroll: true });
    }
  }, [focused, focusRequest]);

  return (
    <div ref={rowRef} data-testid={`vocabulary-${occurrence.id}`} className={`space-y-2 px-2 py-3 ${focused ? 'bg-brand-50' : 'hover:bg-slate-50'}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="min-w-0 flex-1 break-words text-sm font-semibold text-slate-900">
          {occurrence.text} <span className="ml-1 whitespace-nowrap text-xs font-normal text-slate-500" title={`Sentence ${sentenceNumber}, occurrence ${occurrence.ordinal + 1}`}>S{sentenceNumber}{occurrence.endOccurrenceId ? ' · Phrase' : ''}</span>
        </h4>
        {occurrence.clipAssetId ? <ClipPlayer key={occurrence.clipAssetId} assetId={occurrence.clipAssetId} occurrenceId={occurrence.id} word={occurrence.text} />
          : <span className="text-xs font-medium text-amber-700">No audio</span>}
        {onEditAudio && <button type="button" disabled={audioDisabled || !occurrence.entryId}
          onClick={() => { stopOtherClips(); onEditAudio(); }}
          aria-label={`${occurrence.clipAssetId ? 'Regenerate' : 'Create'} audio for ${occurrence.text} in sentence ${sentenceNumber}`}
          className="rounded-md border border-brand-100 bg-brand-50 px-2 py-1.5 text-xs font-semibold text-brand-600 hover:bg-brand-100 disabled:opacity-50">
          {occurrence.clipAssetId ? 'Regenerate' : 'Create clip'}
        </button>}
      </div>
      {sentence && (focused || missingTranslation) ? <p className="truncate text-[11px] text-slate-500" title={sentence.text}>{sentence.text}</p> : null}
      <div className="flex items-center gap-1.5">
        <input
          ref={translationRef}
          aria-invalid={!draft.trim()}
          type="text"
          value={draft}
          disabled={saving || isSelecting}
          onChange={event => setEdit(event.target.value === saved ? null : { original: edit?.original ?? saved, value: event.target.value })}
          placeholder="Armenian translation"
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              if (occurrence.entryId && canSave) onSaveTranslation(occurrence.entryId, draft);
            }
          }}
          className="w-full min-w-0 flex-auto rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-base outline-none aria-invalid:border-amber-500 aria-invalid:bg-amber-50 focus:ring-2 focus:ring-brand-400 sm:text-sm"
          aria-label={`Translation for ${occurrence.text} at position ${occurrence.ordinal}`}
        />
        {(hasChanged || saving) && <button
          type="button"
          onClick={() => occurrence.entryId && onSaveTranslation(occurrence.entryId, draft)}
          disabled={!canSave}
          aria-label={`Save translation for ${occurrence.text} at position ${occurrence.ordinal}`}
          className="rounded-md px-2 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-100 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>}
        <button type="button" onClick={() => onRemove(occurrence.id)} disabled={isSelecting || !!savingEntryId || hasChanged}
          className="shrink-0 rounded px-2 py-2 text-xs text-rose-700 hover:bg-rose-50 focus-visible:outline-brand-500 disabled:opacity-50"
          title="Remove learning word" aria-label={`Remove occurrence "${occurrence.text}" (position ${occurrence.ordinal})`}>Remove</button>
      </div>
      {hasChanged && <span className="text-[11px] text-amber-700">
        {conflict ? `The saved translation changed to “${saved}”. Copy your edits before canceling.`
          : !draft.trim() ? 'Enter a translation or cancel the edit.' : draft.trim() === saved ? 'Cancel the extra spaces.' : 'Unsaved translation'}
        {' '}<button type="button" className="underline" disabled={saving} onClick={() => setEdit(null)}>Cancel edit</button>
      </span>}
      {!hasChanged && missingTranslation && <span className="text-[11px] text-amber-700">Translation missing</span>}
    </div>
  );
}

/**
 * One entry per occurrence, never per spelling: the same word selected
 * twice in one text (or in a different text entirely) always gets its own
 * translation field and clip here.
 */
export function TextVocabularyEditor({
  audioLocation, audioDisabled,
  selectedOccurrences,
  onSaveTranslation,
  savingEntryId,
  sentences,
  focusedOccurrenceId,
  focusRequest,
  onRemove,
  isSelecting,
  onDirtyChange,
}: TextVocabularyEditorProps) {
  const [search, setSearch] = useState({ value: '', focusRequest });
  const [editing, setEditing] = useState<WordOccurrenceDto | null>(null);
  const [notice, setNotice] = useState('');
  const [missingAudio, setMissingAudio] = useState(false);
  const [missingOnly, setMissingOnly] = useState(false);
  const query = (search.focusRequest === focusRequest ? search.value : '').trim().toLocaleLowerCase();
  const isVisible = (word: WordOccurrenceDto) => (word.id === focusedOccurrenceId && search.focusRequest !== focusRequest) ||
    ((!missingAudio || !word.clipAssetId) && (!missingOnly || !armenianTranslation(word).trim()) && `${word.text} ${armenianTranslation(word)}`.toLocaleLowerCase().includes(query));
  const visibleCount = selectedOccurrences.filter(isVisible).length;

  if (!selectedOccurrences.length) {
    return <p className="px-3 py-6 text-sm leading-relaxed text-slate-500">Select words or a phrase in the text, or import a list with Armenian translations.</p>;
  }

  return (
    <div>
      <div className="space-y-3 border-b border-slate-200 pb-3">
        <input type="search" aria-label="Search learning words and translations" placeholder="Find a word or translation" value={search.focusRequest === focusRequest ? search.value : ''}
          onChange={event => setSearch({ value: event.target.value, focusRequest })} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-brand-500" />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>{selectedOccurrences.length} selected · {selectedOccurrences.filter(word => !armenianTranslation(word).trim()).length} need translation</span>
          <label className="flex items-center gap-2 py-1"><input type="checkbox" checked={missingAudio} onChange={event => setMissingAudio(event.target.checked)} />Missing audio</label>
          <label className="flex items-center gap-2 py-1"><input type="checkbox" checked={missingOnly} onChange={event => setMissingOnly(event.target.checked)} />Missing translation</label>
        </div>
      </div>
      {notice && <p role="status" className="py-2 text-sm text-emerald-800">{notice}</p>}
      {editing && audioLocation && <WordAudioEditor location={audioLocation} word={editing}
        sentence={sentences.find(sentence => sentence.id === editing.sentenceId)}
        number={sentences.findIndex(sentence => sentence.id === editing.sentenceId) + 1}
        onClose={saved => { setEditing(null); if (saved) setNotice(`Saved audio for “${editing.text}”.`); }} />}
      {!visibleCount ? <p role="status" className="py-4 text-sm text-slate-600">No learning entries match this filter.</p> : null}
      <div className="max-h-[34rem] overflow-y-auto overscroll-contain [contain:layout_paint] divide-y divide-slate-200">{selectedOccurrences.map((occurrence) => (
        <div key={`${occurrence.id}:${occurrence.endOccurrenceId ?? ''}`} hidden={!isVisible(occurrence)}>
        <OccurrenceRow
          occurrence={occurrence} audioDisabled={audioDisabled}
          onEditAudio={audioLocation ? () => { setNotice(''); setEditing(occurrence); } : undefined}
          onSaveTranslation={onSaveTranslation}
          savingEntryId={savingEntryId}
          sentence={sentences.find((sentence) => sentence.id === occurrence.sentenceId)}
          sentenceNumber={sentences.findIndex((sentence) => sentence.id === occurrence.sentenceId) + 1}
          focused={focusedOccurrenceId === occurrence.id}
          focusRequest={focusRequest}
          onRemove={onRemove}
          isSelecting={isSelecting}
          onDirtyChange={onDirtyChange}
        />
        </div>
      ))}</div>
    </div>
  );
}
