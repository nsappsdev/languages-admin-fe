'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApiClient } from '../../hooks/useApiClient';
import { useAudioJob } from '../../hooks/useAudioJob';
import { AudioJob } from '../../lib/textAuthoringTypes';
import type { VocabularyAudioMode } from '../../lib/apiTypes';

interface AudioPlan {
  draftVersion: number; reuseCount: number; generateCount: number; audioGenerationConfigured: boolean;
  mode?: VocabularyAudioMode; voiceId?: string; appliedCount?: number;
  source?: 'sentences' | 'standalone'; extractCount?: number; canPrepare?: boolean; blockedReason?: string | null;
  entries: { entryId: string; text: string; translation: string; recordingId: string | null; assetId: string | null }[];
}
const createKey = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `audio-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export function VocabularyAudioControls({ lessonId, textId, draftVersion, activeJobId, disabled, onBusyChange }: {
  lessonId: string; textId: string; draftVersion: number; activeJobId?: string | null; disabled: boolean; onBusyChange: (busy: boolean) => void;
}) {
  const { request } = useApiClient();
  const queries = useQueryClient();
  const [jobId, setJobId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const key = useRef<{ body: string; value: string } | null>(null);
  const base = `/admin/lessons/${lessonId}/texts/${textId}/vocabulary`;
  const plan = useQuery({ queryKey: ['vocabulary-audio-plan', lessonId, textId, draftVersion], queryFn: () => request<AudioPlan>(base + '/audio-plan?useDefaults=true'), enabled: !disabled, retry: false });
  const mutation = useMutation({ mutationFn: (plan: AudioPlan) => {
    const body = JSON.stringify({
      expectedDraftVersion: plan.draftVersion,
      ...(plan.mode && { expectedMode: plan.mode, expectedVoiceId: plan.voiceId || undefined }),
    });
    if (key.current?.body !== body) key.current = { body, value: createKey() };
    return request<{ job: AudioJob }>(base + '/audio-jobs', { method: 'POST', headers: { 'Idempotency-Key': key.current.value }, body });
  } });
  const jobQuery = useAudioJob(activeJobId ?? jobId);
  const job = jobQuery.data?.job;
  const busy = mutation.isPending || (!!(activeJobId ?? jobId) && !job) || job?.status === 'QUEUED' || job?.status === 'RUNNING';
  useEffect(() => { onBusyChange(busy); return () => onBusyChange(false); }, [busy, onBusyChange]);
  useEffect(() => {
    if (job?.status !== 'SUCCEEDED' && job?.status !== 'FAILED') return;
    if (job.status === 'FAILED') key.current = null;
    for (const queryKey of [['text-workspace', lessonId, textId], ['text-occurrences', lessonId, textId], ['text-readiness', lessonId, textId],
      ['lesson', lessonId], ['vocabulary-library'], ['vocabulary-term'], ['vocabulary-audio-plan', lessonId, textId]]) void queries.invalidateQueries({ queryKey });
  }, [job?.id, job?.status, lessonId, textId, queries]);
  async function prepare() {
    if (!plan.data) return;
    setError('');
    try { const result = await mutation.mutateAsync(plan.data); setJobId(result.job.id); }
    catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to prepare word audio.');
      void plan.refetch();
    }
  }
  const data = plan.data;
  const fromSentences = data?.source === 'sentences';
  let outcome: { reusedCount: number; generatedCount: number; extractedCount?: number } | null = null;
  try { if (job?.status === 'SUCCEEDED' && job.resultId) outcome = JSON.parse(job.resultId); } catch { /* Older jobs may not include a summary. */ }
  const count = data?.entries.length ?? 0;
  const missing = data?.extractCount ?? 0;
  const ready = data?.appliedCount === count;
  const voice = data?.mode === 'selected_voice' ? 'Selected voice' : 'Sentence voice';
  const message = error || job?.error?.message || jobQuery.error?.message || plan.error?.message;
  return <section id={`word-audio-${textId}`} aria-label="Word audio" className="scroll-mt-4 space-y-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h4 className="text-sm font-semibold text-slate-900">Word &amp; phrase audio</h4>
        {data && (fromSentences || ready ? <div className="flex items-center gap-2">
          <progress aria-label="Clips ready" className="h-2 w-24 accent-emerald-600" max={count || 1} value={data.reuseCount} />
          <span className="text-sm text-slate-700">{data.reuseCount} of {count} ready{missing > 0 ? ` · ${missing} missing` : ''}</span>
        </div> : <span className="text-sm text-slate-700">{data.reuseCount} saved · {data.generateCount} to generate with ElevenLabs</span>)}
      </div>
      {data && !ready && (!fromSentences || missing > 0) && <button type="button" disabled={disabled || busy || plan.isFetching || !!plan.error || !count || data.canPrepare === false || (data.generateCount > 0 && !data.audioGenerationConfigured)}
        onClick={() => void prepare()} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
        {fromSentences ? `Prepare ${missing} missing` : data.generateCount ? `Generate ${data.generateCount} recording${data.generateCount === 1 ? '' : 's'}` : 'Use saved vocabulary audio'}
      </button>}
    </div>
    {busy ? <p role="status" className="text-sm text-slate-700">Preparing vocabulary audio…</p>
      : disabled ? <p className="text-xs text-slate-600">Finish pending edits to prepare audio.</p>
      : data?.blockedReason ? <p role="status" className="text-sm text-amber-800">{data.blockedReason}</p>
      : data && data.generateCount > 0 && !data.audioGenerationConfigured ? <p className="text-sm text-amber-800">ElevenLabs is unavailable.</p>
      : !fromSentences && outcome ? <p role="status" className="text-sm text-emerald-800">{outcome.reusedCount} entries reused saved audio. {outcome.generatedCount} new recordings generated.</p> : null}
    {data && !disabled && !busy && <div className="space-y-1 text-xs text-slate-600">
      <p>
        Default for missing clips · {fromSentences ? 'Cut from text' : voice}
        {!fromSentences && data.voiceId && ` · ${data.voiceId}`}{' '}
        <Link href="/dashboard/settings#word-audio" className="font-medium text-brand-700 underline">Audio settings</Link>
      </p>
      <p>Choose Regenerate next to a word to adjust its cut or record it separately.</p>
    </div>}
    {plan.error && <button type="button" className="text-sm underline" disabled={plan.isFetching} onClick={() => void plan.refetch()}>Retry audio plan</button>}
    {message && <p role="alert" className="text-sm text-rose-700">{message}</p>}
  </section>;
}
