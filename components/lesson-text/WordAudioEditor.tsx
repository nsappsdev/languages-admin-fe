'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useApiClient } from '../../hooks/useApiClient';
import { useAudioJob } from '../../hooks/useAudioJob';
import { useAudioAsset } from '../../hooks/useAudioAsset';
import type { WordOccurrenceDto, OccurrenceSentence } from '../../lib/textAuthoringTypes';

type Cut = { startSample: number; endSample: number };
type Info = {
  draftVersion: number; sourceAssetId: string; savedAssetId: string | null; sampleRate: number; minimumLength: number;
  min: number; max: number; original: Cut; word: string; voiceId: string | null; speechUnavailable: string | null;
  narrationVoiceId?: string | null;
  edit: null | { mode: 'retained'; assetId: string; sourceAssetId: string } | ({ mode: 'trim' } & Cut) | { mode: 'speech'; pronunciation: string; voiceId: string };
};
export type AudioLocation = { lessonId: string; textId: string };
const button = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50';
const primary = 'rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-900 disabled:opacity-50';

export function WordAudioEditor({ location, word, sentence, number, onClose }: {
  location: AudioLocation; word: WordOccurrenceDto; sentence?: OccurrenceSentence; number: number; onClose: (saved: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { request } = useApiClient();
  const path = `/admin/lessons/${location.lessonId}/texts/${location.textId}/vocabulary/${word.entryId}/clip`;
  const info = useQuery({ queryKey: ['word-audio', path, word.clipAssetId], queryFn: () => request<Info>(path),
    retry: false, gcTime: 0, refetchOnWindowFocus: false });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={dialog} aria-labelledby="word-audio-title" onCancel={e => { e.preventDefault(); if (!saving) onClose(false); }}
    className="m-auto max-h-[92dvh] w-[min(34rem,94vw)] overflow-y-auto rounded-2xl bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/45">
    <div className="space-y-4 p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div><p className="text-xs font-medium text-slate-500">Word audio · Sentence {number}</p>
          <h2 id="word-audio-title" className="mt-1 break-words text-xl font-semibold">{word.text}</h2></div>
        <button type="button" className={button} aria-label="Close audio editor" disabled={saving} onClick={() => onClose(false)}>✕</button>
      </div>
      {sentence && <p className="max-h-24 overflow-auto rounded-lg bg-slate-50 p-3 text-sm leading-relaxed text-slate-700">
        {sentence.text.slice(0, word.charStart - sentence.charStart)}<mark className="rounded bg-brand-100 font-semibold text-brand-900">{word.text}</mark>
        {sentence.text.slice(word.charEnd - sentence.charStart)}
      </p>}
      {info.isPending && <p role="status">Loading clip…</p>}
      {info.error && <p role="alert" className="text-sm text-rose-700">{info.error.message}</p>}
      {info.data && <Editor info={info.data} location={location} path={path} saving={saving} setSaving={setSaving} onClose={onClose} />}
    </div>
  </dialog>;
}

function Editor({ info, location, path, saving, setSaving, onClose }: {
  info: Info; location: AudioLocation; path: string; saving: boolean; setSaving: (saving: boolean) => void; onClose: (saved: boolean) => void;
}) {
  const { request } = useApiClient();
  const queries = useQueryClient();
  const [mode, setMode] = useState<'trim' | 'speech'>('trim');
  const [cut, setCut] = useState<Cut>(info.edit?.mode === 'trim' ? { startSample: info.edit.startSample, endSample: info.edit.endSample } : info.original);
  const [pronunciation, setPronunciation] = useState(info.edit?.mode === 'speech' ? info.edit.pronunciation : info.word);
  const [voiceId, setVoiceId] = useState(info.voiceId);
  const canChooseVoice = info.narrationVoiceId && info.voiceId && info.narrationVoiceId !== info.voiceId;
  const [pending, setPending] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const key = useRef<string | null>(null);
  const poll = useAudioJob(jobId);
  const job = poll.data?.job;
  const generating = pending || (!!jobId && !poll.error && (!job || job.status === 'QUEUED' || job.status === 'RUNNING'));
  const previewLocked = generating || !!poll.error;
  const speechReady = job?.status === 'SUCCEEDED' && !!job.resultAssetId;
  const saved = useAudioAsset(info.savedAssetId);
  const source = useAudioAsset(info.sourceAssetId);
  const generated = useAudioAsset(speechReady ? job.resultAssetId : null);
  const player = useRef<AudioBufferSourceNode | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const sequence = useRef(0);
  const [playing, setPlaying] = useState('');
  const { sampleRate, min, max, minimumLength, original, draftVersion } = info;
  const step = Math.round(sampleRate / 10);
  useEffect(() => () => {
    sequence.current++;
    player.current?.stop();
    void audio.current?.close();
  }, []);
  function stop() {
    sequence.current++;
    player.current?.stop();
    player.current = null;
    setPlaying('');
  }
  async function play(label: string, url: string, range?: Cut) {
    stop();
    if (playing === label) return;
    const id = sequence.current;
    setError('');
    setPlaying(label);
    try {
      const ctx = audio.current ??= new AudioContext();
      await ctx.resume();
      const buffer = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
      if (sequence.current !== id) return;
      const node = ctx.createBufferSource();
      player.current = node;
      node.buffer = buffer;
      node.connect(ctx.destination);
      node.onended = () => { if (sequence.current === id) setPlaying(''); };
      if (range) node.start(0, range.startSample / sampleRate, (range.endSample - range.startSample) / sampleRate);
      else node.start();
    } catch {
      if (sequence.current === id) { setPlaying(''); setError('Unable to play this clip. Try again.'); }
    }
  }
  function listen(label: string, url: string | null, range?: Cut) {
    return <button type="button" disabled={!url} className={button} onClick={() => url && void play(label, url, range)}>
      {playing === label ? '■ Stop' : '▶ ' + label}</button>;
  }
  async function preview() {
    stop(); setPending(true); setError(''); setJobId(null);
    key.current ??= crypto.randomUUID?.() ?? `preview-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try {
      const result = await request<{job: {id: string}}>(path + '/previews', { method: 'POST',
        headers: { 'Idempotency-Key': key.current }, body: JSON.stringify({
          expectedDraftVersion: draftVersion, pronunciation: pronunciation.trim(),
          ...(info.narrationVoiceId !== undefined && voiceId && { voiceId }),
        }) });
      key.current = null;
      setJobId(result.job.id);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to start the preview.'); }
    finally { setPending(false); }
  }
  async function save() {
    stop(); setSaving(true); setError('');
    try {
      await request(path, { method: 'PUT', body: JSON.stringify({ expectedDraftVersion: draftVersion, mode, ...(mode === 'trim' ? cut : { jobId }) }) });
      await Promise.all(['text-workspace','text-occurrences','text-readiness','vocabulary-audio-plan'].map(name =>
        queries.invalidateQueries({ queryKey: [name, location.lessonId, location.textId] })));
      onClose(true);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save this clip.'); setSaving(false); }
  }
  const time = (value: number) => ((value - min) / sampleRate).toFixed(2) + ' s';
  function boundary(label: string, field: keyof Cut, low: number, high: number) {
    const value = cut[field];
    function change(next: number) {
      stop();
      setCut({ ...cut, [field]: Math.max(low, Math.min(high, next)) });
    }
    return <div className="rounded-lg border border-slate-200 p-3">
      <div className="flex items-center justify-between text-sm"><span className="font-semibold">{label}</span>
        <output className="tabular-nums text-slate-600">{time(value)}</output></div>
      <input className="my-2 w-full accent-brand-600" type="range" min={low} max={high} step={1} value={value}
        aria-label={label + ' time'} aria-valuetext={time(value)} onChange={e => change(Number(e.target.value))} />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={button} disabled={value <= low} aria-label={label + ' 0.1 seconds earlier'} onClick={() => change(value - step)}>−0.1 s</button>
        <button type="button" className={button} disabled={value >= high} aria-label={label + ' 0.1 seconds later'} onClick={() => change(value + step)}>+0.1 s</button>
      </div>
    </div>;
  }
  const issue = error || saved.error || (mode === 'trim' ? source.error : generated.error || job?.error?.message || poll.error?.message);
  return <>
    <fieldset disabled={saving} className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {info.savedAssetId && listen('Saved clip', saved.url)}
        {listen('Sentence', source.url, { startSample: min, endSample: max })}
        {info.edit && <span className="text-xs text-slate-600">Saved from {info.edit.mode === 'speech' ? `ElevenLabs · ${info.edit.voiceId}` : info.edit.mode === 'retained' ? 'an earlier sentence recording' : 'a custom cut'}</span>}
      </div>
      <div className="flex rounded-lg bg-slate-100 p-1">
        {(['trim','speech'] as const).map(option => <button key={option} type="button" aria-pressed={mode === option}
          onClick={() => { stop(); setMode(option); setError(''); }}
          className={`flex-1 rounded-md py-2 text-sm font-semibold ${mode === option ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-600'}`}>
          {option === 'trim' ? 'Adjust cut' : 'ElevenLabs'}</button>)}
      </div>
      {mode === 'trim' ? <>
        <div className="grid gap-3 min-[440px]:grid-cols-2">
          {boundary('Start', 'startSample', min, Math.min(original.endSample - 1, cut.endSample - minimumLength))}
          {boundary('End', 'endSample', Math.max(original.startSample + 1, cut.startSample + minimumLength), max)}
        </div>
        <p className="text-xs leading-5 text-slate-600">Hearing the next word? Move End earlier. Missing the first sound? Move Start earlier.</p>
        <div className="flex flex-wrap items-center gap-3">
          {listen('Preview cut', source.url, cut)}
          <span className="text-xs tabular-nums text-slate-600">{((cut.endSample - cut.startSample) / sampleRate).toFixed(2)} s</span>
          <button type="button" className="ml-auto text-sm font-medium text-brand-600" onClick={() => { stop(); setCut(original); }}>Reset to original</button>
        </div>
      </> : info.speechUnavailable ? <p role="status" className="text-sm text-amber-800">{info.speechUnavailable}</p> : <>
        <label className="block text-sm font-semibold">Pronunciation text
          <input value={pronunciation} disabled={previewLocked} maxLength={300} onChange={event => {
            stop(); setPronunciation(event.target.value); setJobId(null); key.current = null; setError('');
          }} className="mt-2 block w-full rounded-lg border border-slate-300 p-2 font-normal" />
        </label>
        {canChooseVoice && <label className="block text-sm font-semibold">Preview voice
          <select value={voiceId ?? ''} disabled={previewLocked} onChange={event => {
            stop(); setVoiceId(event.target.value); setJobId(null); key.current = null; setError('');
          }} className="mt-2 block w-full rounded-lg border border-slate-300 p-2 font-normal">
            <option value={info.voiceId ?? ''}>Selected voice · {info.voiceId}</option>
            <option value={info.narrationVoiceId ?? ''}>Sentence voice · {info.narrationVoiceId}</option>
          </select>
        </label>}
        <p className="text-xs leading-5 text-slate-600">Spelling changes affect pronunciation only. {!canChooseVoice && voiceId && `Voice · ${voiceId}`}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} disabled={previewLocked || !pronunciation.trim() || pronunciation.trim().length > 300}
            onClick={() => void preview()}>{generating ? 'Generating…' : speechReady ? 'Generate again' : 'Generate preview'}</button>
          {speechReady && listen('Preview voice', generated.url)}
          {poll.error && <button type="button" className={button} onClick={() => void poll.refetch()}>Check preview status</button>}
        </div>
      </>}
    </fieldset>
    {issue && <p role="alert" className="text-sm text-rose-700">{issue}</p>}
    <div className="border-t border-slate-200 pt-4">
      <p className="mb-3 text-xs text-slate-600">Only this occurrence changes. Publish the lesson to update learner audio.</p>
      <div className="flex justify-end gap-2">
        <button type="button" className={button} disabled={saving} onClick={() => onClose(false)}>Cancel</button>
        <button type="button" className={primary} disabled={saving || generating || (mode === 'speech' ? !speechReady || !generated.url : !source.url)}
          onClick={() => void save()}>{saving ? 'Saving…' : 'Use this clip'}</button>
      </div>
    </div>
  </>;
}
