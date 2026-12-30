import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VocabularyAudioControls } from '../VocabularyAudioControls';

const mockRequest = jest.fn();
const mockBusy = jest.fn();
let mockJob: { job?: unknown };
jest.mock('../../../hooks/useApiClient', () => ({ useApiClient: () => ({ request: mockRequest }) }));
jest.mock('../../../hooks/useAudioJob', () => ({ useAudioJob: () => ({ data: mockJob }) }));
const plan = { draftVersion: 8, voiceId: 'legacy-voice', reuseCount: 1, generateCount: 1, audioGenerationConfigured: true, entries: [
  { entryId: 'one', text: 'bus stop', translation: 'կանգառ', recordingId: 'saved', assetId: 'saved-audio' },
  { entryId: 'two', text: 'shelter', translation: 'ապաստարան', recordingId: null, assetId: null },
] };
function mount(disabled = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><VocabularyAudioControls lessonId="lesson" textId="text" draftVersion={8} disabled={disabled} onBusyChange={mockBusy} /></QueryClientProvider>);
}
beforeEach(() => { jest.clearAllMocks(); mockJob = {}; mockRequest.mockImplementation(async (_url, options) => options?.method === 'POST' ? { job: { id: 'word-job', status: 'QUEUED' } } : plan); });

it('shows reuse and generation decisions before queuing one explicit job', async () => {
  mount();
  await screen.findByText('1 saved · 1 to generate with ElevenLabs');
  expect(screen.queryByText('bus stop')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Generate 1 recording' }));
  await waitFor(() => expect(mockBusy).toHaveBeenCalledWith(true));
  expect(mockRequest).toHaveBeenCalledWith('/admin/lessons/lesson/texts/text/vocabulary/audio-jobs', expect.objectContaining({ method: 'POST',
    headers: { 'Idempotency-Key': expect.any(String) }, body: JSON.stringify({ expectedDraftVersion: 8 }) }));
  expect(screen.getByRole('button', { name: 'Generate 1 recording' })).toBeDisabled();
});

it.each([['same_voice', 'Sentence voice'], ['selected_voice', 'Selected voice']])(
  'confirms the displayed %s rule and voice', async (mode, label) => {
    mockRequest.mockResolvedValueOnce({ ...plan, mode, voiceId: 'voice-42', source: 'standalone', appliedCount: 1 });
    mount();
    expect(await screen.findByText(new RegExp(label + ' · voice-42'))).toBeVisible();
    expect(screen.getByRole('link', { name: 'Audio settings' })).toHaveAttribute('href', '/dashboard/settings#word-audio');
    await userEvent.click(screen.getByRole('button', { name: 'Generate 1 recording' }));
    expect(mockRequest).toHaveBeenCalledWith(expect.stringContaining('/audio-jobs'), expect.objectContaining({
      body: JSON.stringify({ expectedDraftVersion: 8, expectedMode: mode, expectedVoiceId: 'voice-42' }),
    }));
  },
);

it('refreshes a stale plan without resubmitting when the default changed', async () => {
  mockRequest.mockResolvedValueOnce({ ...plan, mode: 'cut', source: 'sentences', voiceId: 'narrator', generateCount: 0, extractCount: 1 })
    .mockRejectedValueOnce(new Error('The audio settings changed.'))
    .mockResolvedValueOnce({ ...plan, mode: 'selected_voice', source: 'standalone', voiceId: 'other' });
  mount();
  await userEvent.click(await screen.findByRole('button', { name: 'Prepare 1 missing' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('The audio settings changed.');
  expect(await screen.findByText(/Selected voice · other/)).toBeVisible();
  expect(mockRequest.mock.calls.filter(([,options]) => options?.method === 'POST')).toHaveLength(1);
});

it('keeps existing clips after a mode change without a redundant generation job', async () => {
  mockRequest.mockResolvedValue({ ...plan, mode: 'selected_voice', source: 'standalone', voiceId: 'other', appliedCount: 2, generateCount: 0, reuseCount: 2 });
  mount();
  expect(await screen.findByText('2 of 2 ready')).toBeInTheDocument();
  expect(screen.queryByRole('button')).toBeNull();
});

it('allows all saved recordings to be reused without provider configuration', async () => {
  mockRequest.mockResolvedValue({ ...plan, generateCount: 0, reuseCount: 2, audioGenerationConfigured: false });
  mount();
  expect(await screen.findByRole('button', { name: 'Use saved vocabulary audio' })).toBeEnabled();
});

it('blocks changes when translations or the source text are unsaved', () => {
  mount(true); expect(screen.getByText(/Finish pending edits/)).toBeInTheDocument();
  expect(mockRequest).not.toHaveBeenCalled();
});

it('shows the reuse and generation totals after a finished job', () => {
  mockJob = { job: { id: 'job', status: 'SUCCEEDED', resultId: JSON.stringify({ reusedCount: 3, generatedCount: 2 }) } };
  mount(); expect(screen.getByRole('status')).toHaveTextContent('3 entries reused saved audio. 2 new recordings generated');
});

it('prepares clips from sentences without requiring a speech provider', async () => {
  mockRequest.mockImplementation(async (_url, options) => options?.method === 'POST' ? { job: { id: 'clip-job', status: 'QUEUED' } } :
    { ...plan, mode: 'cut', source: 'sentences', voiceId: 'narrator', generateCount: 0, extractCount: 1, canPrepare: true, audioGenerationConfigured: false });
  mount();
  expect(await screen.findByText('1 of 2 ready · 1 missing')).toBeInTheDocument();
  expect(mockRequest).toHaveBeenCalledWith('/admin/lessons/lesson/texts/text/vocabulary/audio-plan?useDefaults=true');
  expect(screen.getByText(/Cut from text/)).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Prepare 1 missing' }));
  await waitFor(() => expect(mockRequest).toHaveBeenCalledWith(expect.stringContaining('/audio-jobs'), expect.objectContaining({
    method: 'POST', body: JSON.stringify({ expectedDraftVersion: 8, expectedMode: 'cut', expectedVoiceId: 'narrator' }),
  })));
});

it('explains why sentence audio must be ready first', async () => {
  mockRequest.mockResolvedValue({ ...plan, source: 'sentences', generateCount: 0, extractCount: 1, canPrepare: false,
    blockedReason: 'Generate all sentence recordings before preparing word audio.' });
  mount();
  expect(await screen.findByRole('button', { name: 'Prepare 1 missing' })).toBeDisabled();
  expect(screen.getByRole('status')).toHaveTextContent('Generate all sentence recordings');
});

it('shows all clips ready without offering a redundant preparation job', async () => {
  mockRequest.mockResolvedValue({ ...plan, source: 'sentences', generateCount: 0, reuseCount: 2, extractCount: 0 });
  mount();
  expect(await screen.findByText('2 of 2 ready')).toBeInTheDocument();
  expect(screen.queryByRole('button')).toBeNull();
});
