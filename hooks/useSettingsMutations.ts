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
    onSuccess: (saved) => {
      queryClient.setQueryData<{ settings: AppSettings }>(['settings'], (current) =>
        current && current.settings.updatedAt > saved.settings.updatedAt ? current : saved,
      );
      return queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
  });

  return { updateSettings };
};
