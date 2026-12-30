'use client';

import { useEffect, useRef, useState } from 'react';
import { useApiClient } from '../../hooks/useApiClient';
import { useElevenLabsVoices } from '../../hooks/useElevenLabsVoices';
import { useSettingsMutations } from '../../hooks/useSettingsMutations';
import type { AppSettings, VocabularyAudioMode } from '../../lib/apiTypes';
import { primaryButtonClass, Textarea } from '../ui/FormControls';
import { SearchSelect } from '../ui/SearchSelect';
import { SettingsSection } from './SettingsSection';

const methods = [
  { id: 'cut', label: 'Cut from text', title: 'Cut from text', help: 'Extract each clip using sentence timestamps.',
    icon: 'M8 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM7.5 8.5 21 20M7.5 15.5 21 4' },
  { id: 'same_voice', label: 'Generate with the sentence voice', title: 'Sentence voice', help: 'Record each word separately with the narrator.',
    icon: 'M3 10v4m4-8v12m5-16v20m5-15v10m4-8v6' },
  { id: 'selected_voice', label: 'Generate with a selected voice', title: 'Selected voice', help: 'Choose another voice for words and phrases.',
    icon: 'M15 10a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM2 21c1-7 15-7 16 0M18 7q2 3 0 6m3-8q3 5 0 10' },
] as const;

type Choice = { vocabularyAudioMode: VocabularyAudioMode; vocabularyVoiceId: string | null };

export function WordAudioSettings({ settings }: { settings?: AppSettings }) {
  const [draft, setDraft] = useState<Choice>();
  const { updateSettings } = useSettingsMutations();
  const savedMode = settings?.vocabularyAudioMode ?? 'cut';
  const savedId = settings?.vocabularyVoiceId ?? null;
  const mode = draft?.vocabularyAudioMode ?? savedMode;
  const selected = mode === 'selected_voice';
  const voiceId = draft ? draft.vocabularyVoiceId : savedId;
  const voices = useElevenLabsVoices(selected);
  const options = voices.data?.voices ?? [];
  const available = options.some(voice => voice.voiceId === voiceId) && !voices.isError;
  const changed = mode !== savedMode || (selected && voiceId !== savedId);
  const invalid = selected && !available;

  function save() {
    const choice = { vocabularyAudioMode: mode, vocabularyVoiceId: selected ? voiceId : null };
    updateSettings.mutate(choice, { onSuccess: () => setDraft(current => current === draft ? undefined : current) });
  }

  return <SettingsSection id="word-audio" title="Word & phrase audio"
    description="Choose how to prepare missing clips across lessons. Existing clips and sentence narration stay unchanged."
    footer={<>
      <button type="button" className={primaryButtonClass} onClick={save}
        disabled={!changed || invalid || updateSettings.isPending}>
        {updateSettings.isPending ? 'Saving…' : 'Save word audio settings'}
      </button>
      {updateSettings.isSuccess && updateSettings.variables?.vocabularyAudioMode === mode && !changed &&
        <span role="status" className="text-sm text-emerald-700">Saved.</span>}
      {updateSettings.error && <span role="alert" className="text-sm text-rose-700">{updateSettings.error.message}</span>}
    </>}>
    <fieldset className="grid min-w-0 gap-3 sm:grid-cols-3">
      <legend className="sr-only">Default generation method</legend>
      {methods.map(method => <label key={method.id} className={`cursor-pointer rounded-xl border p-3.5 transition-colors focus-within:ring-2 focus-within:ring-brand-100 ${mode === method.id ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500' : 'border-slate-200 hover:border-slate-400'}`}>
        <span className="flex items-center gap-2">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"
            aria-hidden="true" className={`h-5 w-5 shrink-0 ${mode === method.id ? 'text-brand-600' : 'text-slate-500'}`}><path d={method.icon} /></svg>
          <span className="text-sm font-semibold text-slate-900">{method.title}</span>
          <input type="radio" className="ml-auto h-4 w-4 shrink-0 accent-brand-600" name="vocabulary-audio" value={method.id}
            aria-label={method.label} aria-describedby={'method-' + method.id} checked={mode === method.id}
            onChange={() => setDraft({ vocabularyAudioMode: method.id, vocabularyVoiceId: voiceId })} />
        </span>
        <span id={'method-' + method.id} className="mt-2 block text-sm leading-5 text-slate-600">{method.help}</span>
      </label>)}
    </fieldset>
    {selected && <>
      <VoiceTester voices={options} loading={voices.isPending} disabled={!!voices.isError || !options.length}
        voiceId={voiceId} available={available}
        onChoose={id => setDraft({ vocabularyAudioMode: 'selected_voice', vocabularyVoiceId: id })} />
      {!voices.isPending && (voices.isError || !options.length || (voiceId && !available)) && (
        <p role="alert" className="text-sm text-amber-800">
          {voices.error?.message || (!options.length ? 'No ElevenLabs voices are available.' : 'This voice is unavailable. Choose another voice.')}
          {' '}<button type="button" disabled={voices.isFetching} onClick={() => void voices.refetch()} className="underline">Retry voices</button>
        </p>
      )}
    </>}
  </SettingsSection>;
}

const sample = 'Hello world';
const secondary = 'inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-brand-600 shadow-sm enabled:hover:border-brand-500 focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-50';

function VoiceTester({ voices, loading, disabled, voiceId, available, onChoose }: {
  voices: { voiceId: string; name: string }[]; loading: boolean; disabled: boolean; voiceId: string | null;
  available: boolean; onChoose: (id: string) => void;
}) {
  const { request } = useApiClient();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [custom, setCustom] = useState<{ voiceId: string; text: string; blob: Blob }>();
  const [loadingClip, setLoadingClip] = useState<'sample' | 'custom'>();
  const [playing, setPlaying] = useState<'sample' | 'custom'>();
  const player = useRef<HTMLAudioElement | null>(null);
  const seq = useRef(0);
  const phrase = text.trim();
  const canReplay = custom && custom.voiceId === voiceId && custom.text === phrase;
  const options = voices.map(({ name, voiceId }) => {
    const [label, ...traits] = name.split(' - ');
    return { value: voiceId, label, description: traits.join(' - '), initial: label[0] };
  });

  function release() {
    const audio = player.current;
    if (!audio) return;
    audio.onended = audio.onerror = null;
    audio.pause();
    URL.revokeObjectURL(audio.src);
    player.current = null;
  }
  useEffect(() => () => { seq.current++; release(); }, []);

  async function play(id: string, kind: 'sample' | 'custom', replay?: Blob) {
    const ticket = ++seq.current;
    release();
    setPlaying(undefined);
    setError('');
    const words = kind === 'sample' ? sample : phrase;
    setLoadingClip(kind);
    try {
      const blob = replay ?? await request<Blob>('/admin/elevenlabs/preview', {
        method: 'POST', body: JSON.stringify({ voiceId: id, text: words }),
      });
      if (ticket !== seq.current) return;
      if (kind === 'custom') setCustom({ voiceId: id, text: words, blob });
      const audio = new Audio(URL.createObjectURL(blob));
      player.current = audio;
      audio.onended = () => { release(); setPlaying(undefined); };
      audio.onerror = () => { release(); setPlaying(undefined); setError('Unable to play the preview. Try replaying it.'); };
      await audio.play();
      if (ticket === seq.current && player.current === audio) setPlaying(kind);
    } catch (reason) {
      if (ticket !== seq.current) return;
      const blocked = !!player.current;
      release();
      setError(blocked ? 'Playback was blocked. Press play to listen.' : reason instanceof Error ? reason.message : 'Unable to prepare the preview.');
    } finally {
      if (ticket === seq.current) setLoadingClip(undefined);
    }
  }

  function stop() {
    ++seq.current;
    release();
    setPlaying(undefined);
    setLoadingClip(undefined);
  }

  return <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
    <div>
      <div className="mb-2 flex items-center justify-between text-sm font-medium text-slate-800">
        ElevenLabs voice
        {!!voices.length && <span className="text-xs font-normal text-slate-500">{voices.length} voices</span>}
      </div>
      <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <SearchSelect label="ElevenLabs voice" value={voiceId} options={options} disabled={disabled || loadingClip === 'custom'}
          placeholder={loading ? 'Loading voices…' : 'Search name, style or ID'}
          onChange={id => { onChoose(id); void play(id, 'sample'); }} />
        <button type="button" className={secondary} disabled={!available || !!loadingClip}
          onClick={() => playing === 'sample' ? stop() : voiceId && void play(voiceId, 'sample')}>
          <PlayIcon stop={playing === 'sample'} />
          {loadingClip === 'sample' ? 'Loading sample…' : playing === 'sample' ? 'Stop sample' : 'Play “Hello world”'}
        </button>
      </div>
      <p className="mt-2 text-xs leading-5 text-slate-600">Selecting a voice plays “Hello world”.</p>
    </div>
    <div>
      <label htmlFor="voice-test-text" className="mb-2 block text-sm font-medium text-slate-800">Test a word or sentence</label>
      <Textarea id="voice-test-text" value={text} maxLength={5000} rows={2} placeholder="Try a word like ember, or paste a sentence…"
        disabled={loadingClip === 'custom'} onChange={event => {
          if (playing === 'custom') stop();
          setText(event.target.value);
          setError('');
        }} />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button className={secondary} type="button" disabled={!available || !phrase || !!loadingClip}
          onClick={() => voiceId && void play(voiceId, 'custom')}>
          {loadingClip === 'custom' ? 'Generating…' : canReplay ? 'Generate again' : 'Generate & play'}
        </button>
        {canReplay && <button type="button" className={secondary} disabled={!!loadingClip}
          onClick={() => playing === 'custom' ? stop() : voiceId && void play(voiceId, 'custom', custom.blob)}>
          <PlayIcon stop={playing === 'custom'} />{playing === 'custom' ? 'Stop preview' : 'Replay'}
        </button>}
        {phrase && <span className="text-xs text-slate-600">
          {phrase.length.toLocaleString()}{phrase.length === 1 ? ' character' : ' characters'}
        </span>}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-rose-700">{error}</p>}
    </div>
  </div>;
}

function PlayIcon({ stop }: { stop: boolean }) {
  return <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 fill-current">
    <path d={stop ? 'M4 4h12v12H4z' : 'M5 3v14l12-7z'} />
  </svg>;
}
