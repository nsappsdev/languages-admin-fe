import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReadingModeSettings } from '../../../../lib/apiTypes';
import type { UpdateSettingsInput } from '../../../../hooks/useSettingsMutations';
import SettingsPage from './page';

const mutate = jest.fn();
let mockSavedValues: UpdateSettingsInput | undefined;
const mockEffectTypes = [
  { id: 'heartbeat', name: 'Heartbeat' }, { id: 'color_change', name: 'Color Change' },
  { id: 'custom-glow', name: 'Glow' },
];
jest.mock('../../../../hooks/useEffectTypes', () => ({
  useEffectTypes: () => ({ data: { effectTypes: mockEffectTypes } }),
}));
const mockVoices = jest.fn();
const mockPreview = jest.fn();
jest.mock('../../../../hooks/useApiClient', () => ({ useApiClient: () => ({ request: mockPreview }) }));
jest.mock('../../../../hooks/useElevenLabsVoices', () => ({
  useElevenLabsVoices: (enabled: boolean) => mockVoices(enabled),
}));
let mockSettingsData: { settings: {
  wordRepetitionPauseMs: number;
  maxLessonTextCharacters?: number;
  lessonSplitPunctuation?: string;
  vocabularyAudioMode?: UpdateSettingsInput['vocabularyAudioMode'];
  vocabularyVoiceId?: string | null;
  readingModes?: ReadingModeSettings[];
  latestAndroidBuildNumber?: number;
} } = { settings: { wordRepetitionPauseMs: 800 } };
jest.mock('../../../../hooks/useSettings', () => ({ useSettings: () => ({
  data: mockSettingsData, isLoading: false, isError: false,
}) }));
jest.mock('../../../../hooks/useSettingsMutations', () => ({ useSettingsMutations: () => ({
  updateSettings: { mutate, isPending: false, isError: false, isSuccess: !!mockSavedValues, variables: mockSavedValues },
}) }));
jest.mock('../../../../components/settings/ReaderAppearance', () => ({ ReaderAppearance: () => null }));
beforeEach(() => {
  mockPreview.mockReset().mockReturnValue(new Promise(() => {}));
  mutate.mockReset();
  mockVoices.mockReset().mockReturnValue({ data: { voices: [{ voiceId: 'voice-1', name: 'Alice' }] } });
  mockSavedValues = undefined;
  mockSettingsData = { settings: { wordRepetitionPauseMs: 800 } };
});

it('keeps sentence cuts as the default and loads voices only for the selected voice method', () => {
  render(<SettingsPage />);
  const section = within(screen.getByRole('region', { name: 'Word & phrase audio' }));
  const save = section.getByRole('button', { name: 'Save word audio settings' });
  expect(section.getByRole('radio', { name: 'Cut from text' })).toBeChecked();
  expect(save).toBeDisabled();
  fireEvent.click(section.getByRole('radio', { name: 'Generate with the sentence voice' }));
  expect(mockVoices).not.toHaveBeenCalledWith(true);
  expect(section.queryByRole('combobox')).toBeNull();
  fireEvent.click(save);
  expect(mutate.mock.calls[0][0]).toEqual({ vocabularyAudioMode: 'same_voice', vocabularyVoiceId: null });
  fireEvent.click(section.getByRole('radio', { name: 'Generate with a selected voice' }));
  expect(mockVoices).toHaveBeenLastCalledWith(true);
  expect(save).toBeDisabled();
  const voice = section.getByRole('combobox', { name: 'ElevenLabs voice' });
  expect(voice).toHaveValue('');
  fireEvent.click(voice);
  fireEvent.click(section.getByRole('option', { name: /Alice/ }));
  expect(voice).toHaveDisplayValue('Alice');
  fireEvent.click(save);
  expect(mutate.mock.calls[1][0]).toEqual({ vocabularyAudioMode: 'selected_voice', vocabularyVoiceId: 'voice-1' });
});

it('filters with the keyboard, samples on selection and replays custom audio without spending credits', async () => {
  const play = jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  const pause = jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const oldCreate = URL.createObjectURL;
  const oldRevoke = URL.revokeObjectURL;
  URL.createObjectURL = jest.fn(() => 'blob:mock');
  URL.revokeObjectURL = jest.fn();
  try {
    mockVoices.mockReturnValue({ data: { voices: [{ voiceId: 'a', name: 'Alice' }, { voiceId: 'b', name: 'Bella - Warm' }] } });
    mockPreview.mockResolvedValue(new Blob(['test']));
    render(<SettingsPage />);
    const area = within(screen.getByRole('region', { name: 'Word & phrase audio' }));
    fireEvent.click(area.getByRole('radio', { name: 'Generate with a selected voice' }));
    const voice = area.getByRole('combobox');
    fireEvent.change(voice, { target: { value: 'warm' } });
    expect(area.getAllByRole('option')).toHaveLength(1);
    expect(mockPreview).not.toHaveBeenCalled();
    fireEvent.keyDown(voice, { key: 'Enter' });
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    expect(mockPreview).toHaveBeenCalledWith('/admin/elevenlabs/preview', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ voiceId: 'b', text: 'Hello world' }),
    }));
    fireEvent.change(area.getByLabelText('Test a word or sentence'), { target: { value: '  ember  ' } });
    expect(mockPreview).toHaveBeenCalledTimes(1);
    fireEvent.click(area.getByRole('button', { name: 'Generate & play' }));
    await waitFor(() => expect(play).toHaveBeenCalledTimes(2));
    expect(mockPreview.mock.calls[1][1].body).toEqual(JSON.stringify({ voiceId: 'b', text: 'ember' }));
    fireEvent.click(area.getByRole('button', { name: 'Stop preview' }));
    fireEvent.click(area.getByRole('button', { name: 'Replay' }));
    await waitFor(() => expect(play).toHaveBeenCalledTimes(3));
    expect(mockPreview).toHaveBeenCalledTimes(2);
    expect(mutate).not.toHaveBeenCalled();
    fireEvent.click(area.getByRole('radio', { name: 'Cut from text' }));
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(3);
  } finally {
    play.mockRestore();
    pause.mockRestore();
    URL.createObjectURL = oldCreate;
    URL.revokeObjectURL = oldRevoke;
  }
});

it('ignores an older preview result when the admin switches voices quickly', async () => {
  let rejectFirst!: (error: Error) => void;
  mockVoices.mockReturnValue({ data: { voices: [{ voiceId: 'a', name: 'Alice' }, { voiceId: 'b', name: 'Bella' }] } });
  mockPreview.mockReturnValueOnce(new Promise((_resolve, reject) => { rejectFirst = reject; }))
    .mockRejectedValueOnce(new Error('Bella unavailable'));
  render(<SettingsPage />);
  const area = within(screen.getByRole('region', { name: 'Word & phrase audio' }));
  fireEvent.click(area.getByRole('radio', { name: 'Generate with a selected voice' }));
  for (const name of [/Alice/, /Bella/]) {
    fireEvent.click(area.getByRole('combobox'));
    fireEvent.click(area.getByRole('option', { name }));
  }
  await area.findByText('Bella unavailable');
  await act(async () => rejectFirst(new Error('Alice unavailable')));
  expect(area.getByRole('alert')).toHaveTextContent('Bella unavailable');
  expect(mockPreview).toHaveBeenCalledTimes(2);
});

it('keeps an unavailable voice visible, allows retry, and clears the ID when switching back to cuts', () => {
  const refetch = jest.fn();
  mockVoices.mockReturnValue({ isError: true, error: new Error('Voice list unavailable.'), refetch });
  mockSettingsData.settings.vocabularyAudioMode = 'selected_voice';
  mockSettingsData.settings.vocabularyVoiceId = 'old-voice';
  render(<SettingsPage />);
  const section = within(screen.getByRole('region', { name: 'Word & phrase audio' }));
  const save = section.getByRole('button', { name: 'Save word audio settings' });
  expect(section.getByRole('combobox')).toHaveDisplayValue('old-voice');
  expect(section.getByRole('alert')).toHaveTextContent('Voice list unavailable.');
  expect(save).toBeDisabled();
  fireEvent.click(section.getByRole('button', { name: 'Retry voices' }));
  expect(refetch).toHaveBeenCalledTimes(1);
  fireEvent.click(section.getByRole('radio', { name: 'Cut from text' }));
  fireEvent.click(save);
  expect(mutate.mock.calls[0][0]).toEqual({ vocabularyAudioMode: 'cut', vocabularyVoiceId: null });
});

it('saves only the 400 ms timing preset', () => {
  render(<SettingsPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Use 400 ms' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save word repetition timing' }));
  expect(mutate.mock.calls[0][0]).toEqual({ wordRepetitionPauseMs: 400 });
  expect(screen.getByText('0.40 s')).toBeInTheDocument();
});

it.each(['', '-1', '3001', '12.5'])('prevents saving an invalid pause %s', value => {
  render(<SettingsPage />);
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Pause between repeated words (milliseconds)' }), { target: { value } });
  expect(screen.getByRole('button', { name: 'Save word repetition timing' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Save app update policy' })).toBeEnabled();
  expect(screen.getByRole('alert')).toHaveTextContent('0 to 3000');
  expect(mutate).not.toHaveBeenCalled();
});

it('allows zero without silently replacing it with the default pause', () => {
  render(<SettingsPage />);
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Pause between repeated words (milliseconds)' }), { target: { value: '0' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save word repetition timing' }));
  expect(mutate.mock.calls[0][0].wordRepetitionPauseMs).toBe(0);
});

it('saves edited display names and positions without changing mode identities', () => {
  render(<SettingsPage />);
  const practice = within(screen.getByRole('group', { name: 'Deep Learning' }));
  fireEvent.change(practice.getByRole('textbox', { name: 'Display name' }), { target: { value: 'Word practice' } });
  fireEvent.change(practice.getByRole('spinbutton', { name: 'Order' }), { target: { value: '0' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save reading modes' }));
  expect(mutate.mock.calls[0][0].readingModes[2]).toMatchObject({ id: 'teaching', displayName: 'Word practice', order: 0, unknownWordRepetitions: 5 });
});

it('shows only the three basic fields for Read and keeps repetition controls in Deep Learning', () => {
  render(<SettingsPage />);
  expect(screen.getAllByLabelText('Display name').map(input => (input as HTMLInputElement).value))
    .toEqual(['Listen', 'Read', 'Deep Learning']);
  const read = within(screen.getByRole('group', { name: 'Read' }));
  expect(read.getByRole('textbox', { name: 'Display name' })).toHaveValue('Read');
  expect(read.getAllByRole('spinbutton')).toHaveLength(1);
  expect(read.getByRole('spinbutton', { name: 'Order' })).toHaveValue(1);
  expect(read.getAllByRole('checkbox')).toHaveLength(1);
  expect(read.getByRole('checkbox', { name: 'Enabled' })).toBeChecked();
  expect(read.queryByRole('combobox')).toBeNull();
  expect(read.queryByRole('button')).toBeNull();
  const deep = within(screen.getByRole('group', { name: 'Deep Learning' }));
  expect(deep.queryByRole('button', { name: /^(3|5|20)$/ })).toBeNull();
  expect(deep.getByRole('spinbutton', { name: 'Unknown word repetitions' })).toHaveValue(5);
  expect(deep.getByRole('combobox', { name: 'Playback order' })).toBeEnabled();
  expect(deep.getByRole('spinbutton', { name: 'Sentence repetitions' })).toHaveValue(2);
});

it('saves effects for Listen and Deep Learning and reloads them after reordering', () => {
  const effect = (name: string) => screen.getByRole('combobox', { name: `Unknown-word effect for ${name}` });
  const view = render(<SettingsPage />);
  expect(effect('Listen')).toHaveValue('color_change');
  expect(effect('Deep Learning')).toHaveValue('heartbeat');
  fireEvent.change(effect('Listen'), { target: { value: 'heartbeat' } });
  fireEvent.change(effect('Deep Learning'), { target: { value: 'custom-glow' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save reading modes' }));
  const { readingModes } = mutate.mock.calls[0][0];
  expect(readingModes.map((mode: ReadingModeSettings) => [mode.id, mode.unknownWordEffectTypeId])).toEqual([
    ['introduction', 'heartbeat'], ['deep_learning', undefined], ['teaching', 'custom-glow'],
  ]);
  view.unmount();
  mockSettingsData.settings.readingModes = readingModes.map((mode: ReadingModeSettings) => ({
    ...mode, order: 2 - mode.order,
  }));
  render(<SettingsPage />);
  expect(effect('Deep Learning')).toHaveDisplayValue('Glow');
  expect(effect('Listen')).toHaveDisplayValue('Heartbeat');
});

it('saves and reloads the Deep Learning playback choices with a custom word count', () => {
  const view = render(<SettingsPage />);
  const order = screen.getByRole('combobox', { name: 'Playback order' });
  const replay = screen.getByRole('checkbox', { name: 'Repeat the sentence after word practice' });
  expect(order).toHaveValue('word_practice_first');
  expect(replay).toBeChecked();

  fireEvent.change(screen.getByRole('spinbutton', { name: 'Unknown word repetitions' }), { target: { value: '7' } });
  fireEvent.change(order, { target: { value: 'sentence_first' } });
  fireEvent.click(replay);
  fireEvent.click(screen.getByRole('button', { name: 'Save reading modes' }));
  const { readingModes } = mutate.mock.calls[0][0];
  expect(readingModes[2]).toMatchObject({
    id: 'teaching',
    unknownWordRepetitions: 7,
    playbackOrder: 'sentence_first',
    repeatSentenceAfterWordPractice: false,
    repeatSentenceWhenUnknownCountAtLeast: 2,
    sentenceRepetitions: 2,
  });
  expect(readingModes[1]).toEqual({ id: 'deep_learning', displayName: 'Read', enabled: true, order: 1 });

  view.unmount();
  mockSettingsData.settings.readingModes = readingModes;
  render(<SettingsPage />);
  expect(screen.getByRole('combobox', { name: 'Playback order' })).toHaveValue('sentence_first');
  expect(screen.getByRole('spinbutton', { name: 'Unknown word repetitions' })).toHaveValue(7);
  expect(screen.getByRole('checkbox', { name: 'Repeat the sentence after word practice' })).not.toBeChecked();
});

it('keeps the save confirmation when the server reorders keys and clears it on edits', () => {
  const view = render(<SettingsPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Save reading modes' }));
  const values = mutate.mock.calls[0][0];
  mockSavedValues = values;
  mockSettingsData.settings.readingModes = values.readingModes.map(({ order, ...mode }: ReadingModeSettings) => ({ order, ...mode }));
  view.rerender(<SettingsPage />);
  expect(screen.getByText('Saved.')).toBeVisible();
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Unknown word repetitions' }), { target: { value: '20' } });
  expect(screen.queryByText('Saved.')).toBeNull();
});

it('preserves unsaved playback edits when reader appearance refreshes settings', () => {
  const view = render(<SettingsPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Use 400 ms' }));
  mockSettingsData = { settings: { wordRepetitionPauseMs: 800 } };
  view.rerender(<SettingsPage />);
  expect(screen.getByRole('spinbutton', { name: 'Pause between repeated words (milliseconds)' })).toHaveValue(400);
  fireEvent.click(screen.getByRole('button', { name: 'Save word repetition timing' }));
  expect(mutate.mock.calls[0][0].wordRepetitionPauseMs).toBe(400);
});

it('shows the saved lesson text limit and saves a higher value', () => {
  mockSettingsData.settings.maxLessonTextCharacters = 6000;
  mockSettingsData.settings.lessonSplitPunctuation = '.:';
  render(<SettingsPage />);
  const input = screen.getByRole('spinbutton', { name: 'Maximum characters per lesson text' });
  expect(input).toHaveValue(6000);
  fireEvent.change(input, { target: { value: '10000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save lesson authoring' }));
  expect(mutate.mock.calls[0][0]).toEqual({ maxLessonTextCharacters: 10000 });
});

it('defaults to all four marks and allows only the optional breaks to be removed', () => {
  mockSettingsData.settings.maxLessonTextCharacters = 6000;
  const view = render(<SettingsPage />);
  const lesson = within(screen.getByRole('region', { name: 'Lesson authoring' }));
  const marks = lesson.getAllByRole('checkbox');
  expect(marks).toHaveLength(4);
  marks.forEach(mark => expect(mark).toBeChecked());
  expect(lesson.getByRole('checkbox', { name: /Period/ })).toBeDisabled();
  expect(lesson.getByText(/Preview automatic breaks/)).toBeVisible();
  for (const name of [/Comma/, /Semicolon/, /Colon/]) {
    fireEvent.click(lesson.getByRole('checkbox', { name }));
  }
  fireEvent.click(lesson.getByRole('button', { name: 'Save lesson authoring' }));
  expect(mutate.mock.calls[0][0]).toEqual({ lessonSplitPunctuation: '.' });

  mockSavedValues = mutate.mock.calls[0][0];
  mockSettingsData.settings.lessonSplitPunctuation = '.';
  view.rerender(<SettingsPage />);
  act(() => mutate.mock.calls[0][1].onSuccess());
  expect(lesson.getByText('Saved.')).toBeVisible();
  expect(lesson.getByRole('spinbutton')).toHaveValue(6000);
  fireEvent.click(lesson.getByRole('checkbox', { name: /Comma/ }));
  expect(lesson.queryByText('Saved.')).toBeNull();
});

it('loads saved breaks and saves both authoring edits in canonical punctuation order', () => {
  mockSettingsData.settings.lessonSplitPunctuation = '.;';
  render(<SettingsPage />);
  const lesson = within(screen.getByRole('region', { name: 'Lesson authoring' }));
  const comma = lesson.getByRole('checkbox', { name: /Comma/ });
  const colon = lesson.getByRole('checkbox', { name: /Colon/ });
  expect(comma).not.toBeChecked();
  expect(colon).not.toBeChecked();
  expect(lesson.getByRole('checkbox', { name: /Semicolon/ })).toBeChecked();
  fireEvent.click(colon);
  fireEvent.click(comma);
  fireEvent.change(lesson.getByRole('spinbutton'), { target: { value: '9000' } });
  fireEvent.click(lesson.getByRole('button', { name: 'Save lesson authoring' }));
  expect(mutate.mock.calls[0][0]).toEqual({ maxLessonTextCharacters: 9000, lessonSplitPunctuation: '.,:;' });
});

it.each(['', '0', '5000.5', '20001'])('prevents saving an invalid lesson text limit %s', value => {
  render(<SettingsPage />);
  const input = screen.getByRole('spinbutton', { name: 'Maximum characters per lesson text' });
  expect(input).toHaveValue(5000);
  fireEvent.change(input, { target: { value } });
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByRole('button', { name: 'Save lesson authoring' })).toBeDisabled();
});

it('saves the app version with invalid drafts elsewhere and preserves those drafts after a refresh', () => {
  const view = render(<SettingsPage />);
  const textLimit = screen.getByRole('spinbutton', { name: 'Maximum characters per lesson text' });
  const pause = screen.getByRole('spinbutton', { name: 'Pause between repeated words (milliseconds)' });
  fireEvent.change(textLimit, { target: { value: '0' } });
  fireEvent.click(screen.getByRole('checkbox', { name: /Comma/ }));
  fireEvent.change(pause, { target: { value: '3001' } });
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Latest build' }), { target: { value: '44' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save app update policy' }));
  expect(mutate.mock.calls[0][0]).toEqual({
    updatePolicyEnabled: false,
    latestAndroidBuildNumber: 44,
    minAndroidBuildNumber: 0,
    androidStoreUrl: '',
    updateMessage: 'A newer app version is available.',
  });

  mockSettingsData = { settings: { wordRepetitionPauseMs: 800, latestAndroidBuildNumber: 44 } };
  view.rerender(<SettingsPage />);
  act(() => mutate.mock.calls[0][1].onSuccess());
  expect(textLimit).toHaveValue(0);
  expect(screen.getByRole('checkbox', { name: /Comma/ })).not.toBeChecked();
  expect(pause).toHaveValue(3001);
  expect(screen.getByRole('spinbutton', { name: 'Latest build' })).toHaveValue(44);
});

it('validates and saves only the global Library settings, including zero and false', () => {
  render(<SettingsPage />);
  const review = within(screen.getByRole('region', { name: 'Library review' }));
  const save = review.getByRole('button', { name: 'Save Library settings' });
  const delay = review.getByLabelText('Translation reveal delay (ms)');
  for (const value of ['', '-1', '1.5', '10001']) {
    fireEvent.change(delay, { target: { value } });
    expect(save).toBeDisabled();
  }
  fireEvent.change(delay, { target: { value: '0' } });
  fireEvent.change(review.getByLabelText('Translation fade duration (ms)'), { target: { value: '600' } });
  fireEvent.click(review.getByLabelText(/after a wrong answer/));
  fireEvent.click(save);
  expect(mutate.mock.calls[0][0]).toEqual({
    libraryRevealDelayMs: 0, libraryFadeDurationMs: 600,
    libraryPlaySentenceAfterMiss: false, libraryPlaySentenceOnLongPress: true,
  });
});
