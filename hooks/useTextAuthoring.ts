'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApiClient } from './useApiClient';
import {
  AudioJob,
  OccurrencesResponse,
  TextContentRevision,
  TextReadiness,
  TextVocabularyEntryDto,
  TextWorkspaceDetail,
} from '../lib/textAuthoringTypes';

export function useTextWorkspace(lessonId: string, textId: string, editing = false) {
  const { request } = useApiClient();
  return useQuery({
    refetchOnWindowFocus: !editing, refetchOnReconnect: !editing,
    queryKey: ['text-workspace', lessonId, textId],
    queryFn: () => request<{ text: TextWorkspaceDetail }>(`/admin/lessons/${lessonId}/texts/${textId}`),
    enabled: Boolean(lessonId && textId),
  });
}

export function useTextOccurrences(lessonId: string, textId: string, alignmentId: string | null, editing = false) {
  const { request } = useApiClient();
  return useQuery({
    refetchOnWindowFocus: !editing, refetchOnReconnect: !editing,
    queryKey: ['text-occurrences', lessonId, textId, alignmentId],
    queryFn: () =>
      request<OccurrencesResponse>(
        `/admin/lessons/${lessonId}/texts/${textId}/occurrences?alignmentId=${alignmentId}`,
      ),
    enabled: Boolean(lessonId && textId && alignmentId),
  });
}

export function useTextReadiness(lessonId: string, textId: string) {
  const { request } = useApiClient();
  return useQuery({
    queryKey: ['text-readiness', lessonId, textId],
    queryFn: () => request<{ readiness: TextReadiness }>(`/admin/lessons/${lessonId}/texts/${textId}/readiness`),
    enabled: Boolean(lessonId && textId),
  });
}

const createIdempotencyKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `key-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function useTextAuthoringMutations(lessonId: string, textId: string) {
  const { request } = useApiClient();
  const queryClient = useQueryClient();

  const invalidateWorkspace = () => {
    const refreshed = queryClient.invalidateQueries({ queryKey: ['text-workspace', lessonId, textId] });
    queryClient.invalidateQueries({ queryKey: ['text-readiness', lessonId, textId] });
    queryClient.invalidateQueries({ queryKey: ['lesson', lessonId] });
    return refreshed;
  };
  const invalidateSelectionState = () => {
    return Promise.all([
      invalidateWorkspace(),
      queryClient.invalidateQueries({ queryKey: ['text-occurrences', lessonId, textId] }),
    ]);
  };

  const saveContentRevision = useMutation({
    mutationFn: (input: { text: string; sentenceEndOffsets?: number[]; expectedDraftVersion: number; sourceLanguage: string }) =>
      request<{ revision: TextContentRevision; textVersion: number }>(
        `/admin/lessons/${lessonId}/texts/${textId}/content-revisions`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: invalidateWorkspace,
  });

  const saveSentencePlan = useMutation({
    mutationFn: (input: { contentRevisionId: string; expectedDraftVersion: number; sentenceEndOffsets: number[] }) =>
      request<{ saved: boolean }>(`/admin/lessons/${lessonId}/texts/${textId}/sentences`, {
        method: 'PUT', body: JSON.stringify(input),
      }),
    onSuccess: invalidateSelectionState,
  });

  const saveSentenceExplanation = useMutation({
    mutationFn: (input: { contentRevisionId: string; expectedDraftVersion: number; sentenceId: string; explanation: string; showToLearners: boolean }) =>
      request<{ sentenceId: string; explanation: string | null; showToLearners: boolean }>(`/admin/lessons/${lessonId}/texts/${textId}/sentences/${input.sentenceId}/explanation`, {
        method: 'PUT', body: JSON.stringify(input),
      }),
    onSuccess: invalidateSelectionState,
  });

  const requestNarrationJob = useMutation({
    mutationFn: (input: { contentRevisionId: string; sentenceEndOffsets?: number[]; sentenceIndex?: number; regenerateSentenceIndex?: number; expectedDraftVersion?: number }) =>
      request<{ job: AudioJob; replay: boolean }>(`/admin/lessons/${lessonId}/texts/${textId}/narration-jobs`, {
        method: 'POST',
        headers: { 'Idempotency-Key': createIdempotencyKey() },
        body: JSON.stringify(input),
      }),
    onSuccess: invalidateWorkspace,
  });

  const requestTimingRepair = useMutation({
    mutationFn: (input: { contentRevisionId: string; expectedDraftVersion: number; sentenceIndex?: number }) =>
      request<{ job: AudioJob; replay: boolean }>(`/admin/lessons/${lessonId}/texts/${textId}/timing-repair-jobs`, {
        method: 'POST', headers: { 'Idempotency-Key': createIdempotencyKey() }, body: JSON.stringify(input),
      }),
    onSuccess: invalidateWorkspace,
  });

  const restoreVocabulary = useMutation({
    mutationFn: (expectedDraftVersion: number) =>
      request<{ restoredCount: number }>(`/admin/lessons/${lessonId}/texts/${textId}/vocabulary/restore`, {
        method: 'POST', body: JSON.stringify({ expectedDraftVersion }),
      }),
    onSuccess: invalidateSelectionState,
  });

  const setSelection = useMutation({
    mutationFn: ({
      alignmentId, expectedDraftVersion,
      changes,
    }: {
      alignmentId: string; expectedDraftVersion: number;
      changes: Array<{ occurrenceId: string; endOccurrenceId?: string | null; selected: boolean }>;
    }) =>
      request<{ entries: TextVocabularyEntryDto[] }>(`/admin/lessons/${lessonId}/texts/${textId}/selection`, {
        method: 'PATCH',
        body: JSON.stringify({ alignmentId, expectedDraftVersion, changes }),
      }),
    onSuccess: invalidateSelectionState,
  });

  const setTranslations = useMutation({
    mutationFn: ({
      entryId, expectedDraftVersion,
      translations,
    }: {
      entryId: string; expectedDraftVersion: number;
      translations: Array<{ languageCode: string; translation: string; usageExample?: string }>;
    }) =>
      request<{ entry: TextVocabularyEntryDto }>(
        `/admin/lessons/${lessonId}/texts/${textId}/vocabulary/${entryId}`,
        { method: 'PATCH', body: JSON.stringify({ expectedDraftVersion, translations }) },
      ),
    onSuccess: invalidateSelectionState,
  });

  const importVocabulary = useMutation({
    mutationFn: (input: { alignmentId: string; expectedDraftVersion: number; entries: Array<{ occurrenceId: string; endOccurrenceId?: string | null; translation: string }> }) =>
      request<{ importedCount: number }>(`/admin/lessons/${lessonId}/texts/${textId}/vocabulary/import`, {
        method: 'POST', body: JSON.stringify(input),
      }),
    onSuccess: invalidateSelectionState,
  });

  return { saveSentencePlan, saveSentenceExplanation, saveContentRevision, requestNarrationJob, requestTimingRepair, setSelection, setTranslations, importVocabulary, restoreVocabulary };
}
