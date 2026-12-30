'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AppSettings } from '../lib/apiTypes';
import { useApiClient } from './useApiClient';

export type UpdateSettingsInput = Partial<
  Pick<
    AppSettings,
    | 'readingModes'
    | 'mainTextFontFamily'
    | 'mainTextFontSize'
    | 'translationFontFamily'
    | 'translationFontSize'
    | 'translationFontMinSize'
    | 'translationFontMaxSize'
    | 'translationLetterSpacingMin'
    | 'translationLetterSpacingMax'
    | 'wordRepetitionPauseMs'
    | 'libraryRevealDelayMs'
    | 'libraryFadeDurationMs'
    | 'libraryPlaySentenceAfterMiss'
    | 'libraryPlaySentenceOnLongPress'
    | 'maxLessonTextCharacters'
    | 'lessonSplitPunctuation'
    | 'vocabularyAudioMode'
    | 'vocabularyVoiceId'
    | 'updatePolicyEnabled'
    | 'latestAndroidBuildNumber'
    | 'minAndroidBuildNumber'
    | 'latestIosBuildNumber'
    | 'minIosBuildNumber'
    | 'androidStoreUrl'
    | 'iosStoreUrl'
    | 'updateMessage'
  >
>;

export const useSettingsMutations = () => {
  const { request } = useApiClient();
  const queryClient = useQueryClient();

  const updateSettings = useMutation({
    mutationFn: (data: UpdateSettingsInput) =>
      request<{ settings: AppSettings }>('/settings', {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: (saved, changes) => {
      queryClient.setQueryData<{ settings: AppSettings }>(['settings'], (current) =>
        current && current.settings.updatedAt > saved.settings.updatedAt ? current : saved,
      );
      if ('vocabularyAudioMode' in changes || 'vocabularyVoiceId' in changes) {
        void queryClient.invalidateQueries({ queryKey: ['vocabulary-audio-plan'] });
      }
      if ('lessonSplitPunctuation' in changes) {
        // Each workspace includes automatic breaks computed with the current punctuation.
        void queryClient.invalidateQueries({ queryKey: ['text-workspace'] });
      }
      return queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
  });

  return { updateSettings };
};
