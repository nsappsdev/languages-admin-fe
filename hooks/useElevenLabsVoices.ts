'use client';

import { useQuery } from '@tanstack/react-query';
import { useApiClient } from './useApiClient';

export function useElevenLabsVoices(enabled: boolean) {
  const { request } = useApiClient();
  return useQuery({
    queryKey: ['elevenlabs-voices'],
    queryFn: () => request<{ voices: { voiceId: string; name: string }[] }>('/admin/elevenlabs/voices'),
    enabled,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}
