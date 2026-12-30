import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WordAudioEditor } from '../WordAudioEditor';

const mockRequest = jest.fn();
jest.mock('../../../hooks/useApiClient', () => ({ useApiClient: () => ({ request: mockRequest }) }));
jest.mock('../../../hooks/useAudioAsset', () => ({ useAudioAsset: (id: string) => ({ url: id ? 'blob:' + id : null }) }));
const close = jest.fn();
const info = { word: 'look up', original: { startSample: 4800, endSample: 16800 }, sampleRate: 24000, minimumLength: 960, min: 0, max: 24000,
  voiceId: 'voice-one', sourceAssetId: 'source', savedAssetId: 'saved', draftVersion: 7, edit: null };
const path = '/admin/lessons/lesson/texts/text/vocabulary/entry/clip';
const mount = (override = {}) => {
  mockRequest.mockImplementation(async (url, options) => {
    if (options?.method === 'PUT') return { assetId: 'replacement' };
    if (url === path + '/previews') return { job: { id: 'preview' } };
    if (url === '/admin/audio-jobs/preview') return { job: { status: 'SUCCEEDED', resultAssetId: 'generated' } };
    return { ...info, ...override };
  });
  render(<QueryClientProvider client={new QueryClient()}><WordAudioEditor location={{ lessonId: 'lesson', textId: 'text' }}
    number={2} sentence={{ id: 's', charStart: 0, charEnd: 11, occurrenceIds: [0,1,2], text: 'We look up.' }}
    word={{ id: 'w', text: 'look up', ordinal: 1, sentenceId: 's', charStart: 3, charEnd: 10, entryId: 'entry',
      speechStartSample: 4900, speechEndSample: 16000, cutStartSample: 4800, cutEndSample: 16800,
      selected: true, mappingStatus: 'MAPPED', clipAssetId: 'saved', translations: [] }} onClose={close} /></QueryClientProvider>);
};
beforeEach(() => {
  jest.clearAllMocks();
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
const btn = (name: string) => screen.findByRole('button', { name });
it('moves the edges independently by 100 ms and saves only on confirmation', async () => {
  mount();
  await userEvent.click(await btn('Start 0.1 seconds earlier'));
  await userEvent.click(await btn('End 0.1 seconds earlier'));
  expect(await screen.findByText('0.10 s')).toBeInTheDocument();
  expect(await screen.findByText('0.60 s')).toBeInTheDocument();
  expect(mockRequest).toHaveBeenCalledTimes(1);
  await userEvent.click(await btn('Use this clip'));
  await waitFor(() => expect(close).toHaveBeenCalledWith(true));
  expect(mockRequest).toHaveBeenCalledWith(path, { method: 'PUT', body: JSON.stringify({
    expectedDraftVersion: 7, mode: 'trim', startSample: 2400, endSample: 14400,
  }) });
});
it('previews a pronunciation without changing the text and invalidates it on edit', async () => {
  mount();
  await userEvent.click(await btn('ElevenLabs'));
  const field = screen.getByLabelText('Pronunciation text');
  await userEvent.type(field, '!');
  expect(await btn('Use this clip')).toBeDisabled();
  await userEvent.click(await btn('Generate preview'));
  expect(await btn('Generate again')).toBeEnabled();
  expect(mockRequest).toHaveBeenCalledWith(path + '/previews', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ expectedDraftVersion: 7, pronunciation: 'look up!' }),
  }));
  expect(await btn('Use this clip')).toBeEnabled();
  await userEvent.type(field, 's');
  expect(await btn('Use this clip')).toBeDisabled();
  await userEvent.click(await btn('Cancel'));
  expect(close).toHaveBeenCalledWith(false);
  expect(mockRequest.mock.calls.some(([,opts]) => opts?.method === 'PUT')).toBe(false);
});
it('allows cutting an import but never silently chooses a different voice', async () => {
  mount({ speechUnavailable: 'No linked voice.' });
  expect(await btn('Use this clip')).toBeEnabled();
  await userEvent.click(await btn('ElevenLabs'));
  expect(screen.getByText('No linked voice.')).toBeInTheDocument();
  expect(screen.queryByText('Generate preview')).toBeNull();
  expect(await btn('Use this clip')).toBeDisabled();
});
it('defaults to the selected voice and requires a fresh preview after changing to the narrator', async () => {
  mount({ voiceId: 'selected', narrationVoiceId: 'narrator' });
  await userEvent.click(await btn('ElevenLabs'));
  const picker = screen.getByRole('combobox', { name: 'Preview voice' });
  expect(picker).toHaveValue('selected');
  await userEvent.click(await btn('Generate preview'));
  expect(await btn('Generate again')).toBeEnabled();
  expect(mockRequest).toHaveBeenCalledWith(path + '/previews', expect.objectContaining({
    body: JSON.stringify({ expectedDraftVersion: 7, pronunciation: 'look up', voiceId: 'selected' }),
  }));
  await userEvent.selectOptions(picker, 'narrator');
  expect(await btn('Use this clip')).toBeDisabled();
  await userEvent.click(await btn('Generate preview'));
  expect(await btn('Generate again')).toBeEnabled();
  expect(mockRequest).toHaveBeenCalledWith(path + '/previews', expect.objectContaining({
    body: JSON.stringify({ expectedDraftVersion: 7, pronunciation: 'look up', voiceId: 'narrator' }),
  }));
});

it('distinguishes a retained clip from a new trim of the current sentence', async () => {
  mount({ edit: { mode: 'retained', assetId: 'saved', sourceAssetId: 'earlier' } });
  expect(await screen.findByText(/Saved from an earlier sentence recording/)).toBeInTheDocument();
  expect(await btn('Start 0.1 seconds earlier')).toBeEnabled();
});
