import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReadingModeSettings } from '../../../../lib/apiTypes';
import SettingsPage from './page';

const mutate = jest.fn();
let mockSettingsData: { settings: {
  wordRepetitionPauseMs: number;
  maxLessonTextCharacters?: number;
  readingModes?: ReadingModeSettings[];
  latestAndroidBuildNumber?: number;
} } = { settings: { wordRepetitionPauseMs: 800 } };
jest.mock('../../../../hooks/useSettings', () => ({ useSettings: () => ({
  data: mockSettingsData, isLoading: false, isError: false,
}) }));
jest.mock('../../../../hooks/useSettingsMutations', () => ({ useSettingsMutations: () => ({ updateSettings: { mutate, isPending: false, isError: false } }) }));
jest.mock('../../../../components/settings/ReaderAppearance', () => ({ ReaderAppearance: () => null }));
beforeEach(() => { mutate.mockReset(); mockSettingsData = { settings: { wordRepetitionPauseMs: 800 } }; });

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
  fireEvent.change(screen.getAllByRole('textbox', { name: 'Display name' })[1], { target: { value: 'Word practice' } });
  fireEvent.change(screen.getAllByRole('spinbutton', { name: 'Order' })[1], { target: { value: '0' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save reading modes' }));
  expect(mutate.mock.calls[0][0].readingModes[1]).toMatchObject({ id: 'teaching', displayName: 'Word practice', order: 0, unknownWordRepetitions: 5 });
});

it('saves and reloads the Deep Learning playback choices with the existing repeat counts', () => {
  const view = render(<SettingsPage />);
  const order = screen.getByRole('combobox', { name: 'Playback order' });
  const replay = screen.getByRole('checkbox', { name: 'Repeat the sentence after word practice' });
  expect(order).toHaveValue('word_practice_first');
  expect(replay).toBeChecked();

  fireEvent.change(order, { target: { value: 'sentence_first' } });
  fireEvent.click(replay);
  fireEvent.click(screen.getByRole('button', { name: 'Save reading modes' }));
  const { readingModes } = mutate.mock.calls[0][0];
  expect(readingModes[2]).toMatchObject({
    id: 'deep_learning',
    playbackOrder: 'sentence_first',
    repeatSentenceAfterWordPractice: false,
    repeatSentenceWhenUnknownCountAtLeast: 2,
    sentenceRepetitions: 2,
  });
  expect(readingModes[1]).not.toHaveProperty('playbackOrder');
  expect(readingModes[1]).not.toHaveProperty('repeatSentenceAfterWordPractice');

  view.unmount();
  mockSettingsData.settings.readingModes = readingModes;
  render(<SettingsPage />);
  expect(screen.getByRole('combobox', { name: 'Playback order' })).toHaveValue('sentence_first');
  expect(screen.getByRole('checkbox', { name: 'Repeat the sentence after word practice' })).not.toBeChecked();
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
  render(<SettingsPage />);
  const input = screen.getByRole('spinbutton', { name: 'Maximum characters per lesson text' });
  expect(input).toHaveValue(6000);
  fireEvent.change(input, { target: { value: '10000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save lesson authoring' }));
  expect(mutate.mock.calls[0][0]).toEqual({ maxLessonTextCharacters: 10000 });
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
  expect(pause).toHaveValue(3001);
  expect(screen.getByRole('spinbutton', { name: 'Latest build' })).toHaveValue(44);
});
