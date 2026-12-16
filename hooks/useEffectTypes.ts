'use client';

import { useQuery } from '@tanstack/react-query';
import { useApiClient } from './useApiClient';

export type EffectType = { id: string; name: string };
export const effectTypesEndpoint = '/admin/effect-types';
export const effectTypesQueryKey = ['effect-types'];

export function useEffectTypes() {
  const { request } = useApiClient();
  return useQuery({
    queryKey: effectTypesQueryKey,
    queryFn: () => request<{ effectTypes: EffectType[] }>(effectTypesEndpoint),
  });
}
