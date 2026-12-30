import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { useSettingsMutations } from '../useSettingsMutations';

const request = jest.fn();
jest.mock('../useApiClient', () => ({ useApiClient: () => ({ request }) }));

it('invalidates cached automatic sentence breaks only after saving punctuation changes', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30000 } } });
  const workspace = ['text-workspace', 'lesson-1', 'text-1'];
  client.setQueryData(workspace, { text: { automaticSentenceEndOffsets: [9] } });
  request.mockResolvedValue({ settings: { updatedAt: '2026-01-01' } });
  const { result } = renderHook(useSettingsMutations, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });

  await act(async () => { await result.current.updateSettings.mutateAsync({ maxLessonTextCharacters: 10000 }); });
  expect(client.getQueryState(workspace)?.isInvalidated).toBe(false);
  await act(async () => { await result.current.updateSettings.mutateAsync({ lessonSplitPunctuation: '.,' }); });
  expect(client.getQueryState(workspace)?.isInvalidated).toBe(true);
});
