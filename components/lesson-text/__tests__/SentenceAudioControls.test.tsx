import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SentenceAudioControls } from '../SentenceAudioControls';
jest.mock('../../vocabulary/RecordingPreview', () => ({ RecordingPreview: () => null }));

it('repairs timing without requesting regeneration and keeps failed attempts visible', () => {
  const onRepair = jest.fn(), onGenerate = jest.fn();
  const recording = { text: 'Saved sentence.', charStart: 0, charEnd: 15, assetId: 'saved-audio', startSample: 0, endSample: 24000,
    alignmentIssue: 'Timing data needs repair.', canRepair: true };
  const props = { text: recording.text, recordings: [recording], disabled: false, onSave: jest.fn(), onDirtyChange: jest.fn(), onGenerate, onRepair };
  const { rerender } = render(<SentenceAudioControls {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Repair timings for sentence 1' }));
  expect(onRepair).toHaveBeenCalledWith(0);
  expect(onGenerate).not.toHaveBeenCalled();
  expect(screen.queryByText(/Regenerate this sentence before publishing/)).not.toBeInTheDocument();
  rerender(<SentenceAudioControls {...props} recordings={[{ ...recording, canRepair: false, repairError: 'Repair outcome needs review.' }]} />);
  expect(screen.getByRole('button', { name: 'Repair timings for sentence 1' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Listen to sentence 1' })).toBeEnabled();
  expect(screen.getByText(/Repair outcome needs review/)).toBeInTheDocument();
});

it('generates one sentence before any audio exists and distinguishes regeneration', () => {
  const onGenerate = jest.fn();
  const props = { text: 'One sentence. Another sentence.', recordings: [], disabled: false, onSave: jest.fn(), onDirtyChange: jest.fn(), onGenerate };
  const { rerender } = render(<SentenceAudioControls {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Generate sentence 2' }));
  expect(onGenerate).toHaveBeenCalledWith([14, 31], 1, false);
  fireEvent.click(screen.getByRole('button', { name: 'Generate all sentences' }));
  expect(onGenerate).toHaveBeenLastCalledWith([14, 31]);
  rerender(<SentenceAudioControls {...props} recordings={[{ text: 'One sentence.', charStart: 0, charEnd: 13, assetId: 'sentence-a', startSample: 0, endSample: 100 }]} plannedEnds={[14, 31]} />);
  expect(screen.queryByRole('button', { name: 'Generate all sentences' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Generate 1 missing sentence' }));
  expect(onGenerate).toHaveBeenLastCalledWith([14, 31]);
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate sentence 1' }));
  expect(onGenerate.mock.calls.at(-1)?.slice(1)).toEqual([0, true]);
});

it('saves a join without generating audio and preserves an unsuccessful save for retry', async () => {
  const onSave = jest.fn().mockRejectedValueOnce(new Error('Please retry')).mockResolvedValueOnce(undefined);
  const onGenerate = jest.fn();
  render(<SentenceAudioControls text="One sentence. Another sentence." recordings={[]} disabled={false} onSave={onSave} onGenerate={onGenerate} onDirtyChange={jest.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Join sentence 1 with next' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save sentence breaks' }));
  await screen.findByText('Please retry');
  expect(screen.getByRole('button', { name: 'Save sentence breaks' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Save sentence breaks' }));
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
  expect(onSave).toHaveBeenCalledWith([31]);
  expect(onGenerate).not.toHaveBeenCalled();
});

it('edits one sentence explanation, saves, reloads and clears it', async () => {
  const onSaveExplanation = jest.fn().mockResolvedValue(undefined);
  const props = { text: 'Same sentence. Same sentence.', plannedEnds: [15, 29], recordings: [], disabled: false,
    onSave: jest.fn(), onGenerate: jest.fn(), onDirtyChange: jest.fn(), onSaveExplanation };
  const { rerender } = render(<SentenceAudioControls {...props} explanations={[{ sentenceId: 'sentence-1', charStart: 15, charEnd: 29, explanation: 'Existing note' }]} />);
  expect(screen.getByRole('textbox', { name: 'Explanation for sentence 2' })).toHaveValue('Existing note');
  fireEvent.change(screen.getByRole('textbox', { name: 'Explanation for sentence 1' }), { target: { value: 'New note' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save explanation for sentence 1' }));
  await waitFor(() => expect(onSaveExplanation).toHaveBeenCalledWith('sentence-0', 'New note', true));
  rerender(<SentenceAudioControls {...props} explanations={[{ sentenceId: 'sentence-0', charStart: 0, charEnd: 14, explanation: 'New note', showToLearners: true }, { sentenceId: 'sentence-1', charStart: 15, charEnd: 29, explanation: 'Existing note' }]} />);
  expect(screen.getByRole('textbox', { name: 'Explanation for sentence 1' })).toHaveValue('New note');
  expect(screen.getByRole('textbox', { name: 'Explanation for sentence 2' })).toHaveValue('Existing note');
  const share = screen.getByRole('checkbox', { name: /Show explanation for sentence 2/ });
  expect(share).not.toBeChecked();
  fireEvent.click(share);
  fireEvent.click(screen.getByRole('button', { name: 'Save explanation for sentence 2' }));
  await waitFor(() => expect(onSaveExplanation).toHaveBeenCalledWith('sentence-1', 'Existing note', true));
  fireEvent.change(screen.getByRole('textbox', { name: 'Explanation for sentence 2' }), { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save explanation for sentence 2' }));
  await waitFor(() => expect(onSaveExplanation).toHaveBeenCalledWith('sentence-1', '', false));
});

it('shows the original error and reserves the charge warning for ambiguous failures', () => {
  const row = { text: 'One sentence.', charStart: 0, charEnd: 13, assetId: null, startSample: 0, endSample: 0,
    generationError: 'Voice access denied.' };
  const props = { text: row.text, disabled: false, onSave: jest.fn(), onDirtyChange: jest.fn(), onGenerate: jest.fn() };
  const { rerender } = render(<SentenceAudioControls {...props} recordings={[row]} />);
  expect(screen.getByText(row.generationError)).toBeInTheDocument();
  expect(screen.queryByText(/Check ElevenLabs history/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Generate sentence 1' }));
  expect(props.onGenerate.mock.calls.at(-1)?.slice(1)).toEqual([0, false]);
  rerender(<SentenceAudioControls {...props} recordings={[{ ...row, requiresRegeneration: true, generationError: 'Connection lost.' }]} />);
  expect(screen.getByText('Connection lost.')).toBeInTheDocument();
  expect(screen.getByText(/Check ElevenLabs history/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate sentence 1' }));
  expect(props.onGenerate.mock.calls.at(-1)?.slice(1)).toEqual([0, true]);
});

it('waits for saved recording matches before reporting missing sentences', () => {
  const props = { text: 'Updated.', recordings: [], disabled: false, onSave: jest.fn(), onDirtyChange: jest.fn(), onGenerate: jest.fn() };
  const { rerender } = render(<SentenceAudioControls {...props} unsavedText />);
  expect(screen.queryByText('Needs audio')).toBeNull();
  expect(screen.getByText(/Save the text to check/)).toBeInTheDocument();
  rerender(<SentenceAudioControls {...props} recordings={[
    { text: 'Updated.', charStart: 0, charEnd: 8, assetId: 'saved', startSample: 0, endSample: 10 },
  ]} />);
  expect(screen.getByRole('button', { name: 'Use saved recordings' })).toBeEnabled();
});

it('applies the speech limit per sentence and leaves neighboring controls available', () => {
  const onGenerate = jest.fn();
  const text = 'A'.repeat(5000) + '. Short.';
  render(<SentenceAudioControls text={text} recordings={[]} disabled={false} onSave={jest.fn()}
    onDirtyChange={jest.fn()} onGenerate={onGenerate} />);
  expect(screen.getByRole('alert')).toHaveTextContent('Sentence 1 has 5,001 characters');
  expect(screen.getByRole('button', { name: 'Generate sentence 1' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Generate sentence 2' }));
  expect(onGenerate).toHaveBeenCalledWith([5002, text.length], 1, false);
});

it('edits the first sentence without merging a reviewed split or generating speech', async () => {
  const onSaveText = jest.fn().mockResolvedValue(undefined), onGenerate = jest.fn();
  render(<SentenceAudioControls text={'Birds sing at dawn.\nWe look up.'} plannedEnds={[11, 20, 31]} recordings={[]}
    disabled={false} onSave={jest.fn()} onSaveText={onSaveText} onGenerate={onGenerate} onDirtyChange={jest.fn()} />);
  const field = screen.getByRole('textbox', { name: /Sentence 1 ·/ });
  expect(field).not.toHaveAttribute('readonly');
  fireEvent.change(field, { target: { value: 'The birds sing' } });
  expect(screen.getByRole('button', { name: 'Generate all sentences' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Save sentence' }));
  await waitFor(() => expect(onSaveText).toHaveBeenCalledWith('The birds sing at dawn.\nWe look up.', [15, 24, 35]));
  expect(onGenerate).not.toHaveBeenCalled();
});

it('keeps failed edits for retry and cancels without changing other sentences', async () => {
  const onSaveText = jest.fn().mockRejectedValue(new Error('Draft changed'));
  render(<SentenceAudioControls text="One. Two." recordings={[]} textLimit={10} disabled={false}
    onSave={jest.fn()} onSaveText={onSaveText} onGenerate={jest.fn()} onDirtyChange={jest.fn()} />);
  const field = screen.getByRole('textbox', { name: /Sentence 1 ·/ });
  fireEvent.change(field, { target: { value: 'First.' } });
  expect(screen.getByRole('button', { name: 'Save sentence' })).toBeDisabled();
  fireEvent.change(field, { target: { value: '' } });
  expect(screen.getByRole('button', { name: 'Save sentence' })).toBeDisabled();
  fireEvent.change(field, { target: { value: 'New.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save sentence' }));
  await screen.findByText('Draft changed');
  expect(field).toHaveValue('New.');
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(field).toHaveValue('One.');
  expect(screen.queryByText('Draft changed')).toBeNull();
  expect(screen.getByRole('button', { name: 'Generate sentence 2' })).toBeEnabled();
});

it('keeps the sentence list at the edited row across split, save, join, wording and recording refresh', async () => {
  const text = 'One. Two. Three. Four. Five six. Seven.';
  const props = { text, recordings: [], disabled: false, onSave: jest.fn().mockResolvedValue(undefined),
    onSaveText: jest.fn().mockResolvedValue(undefined), onGenerate: jest.fn(), onDirtyChange: jest.fn() };
  const { rerender } = render(<SentenceAudioControls {...props} />);
  const list = () => screen.getByRole('list');
  list().scrollTop = 680;
  const row = screen.getByLabelText(/Sentence 5 ·/) as HTMLTextAreaElement;
  row.setSelectionRange(5, 5);
  fireEvent.select(row);
  fireEvent.click(screen.getByRole('button', { name: 'Split sentence 5 at cursor' }));
  expect(row).toHaveValue('Five');
  expect(screen.getByLabelText(/Sentence 6 ·/)).toHaveValue('six.');
  expect(list().scrollTop).toBe(680);
  fireEvent.click(screen.getByRole('button', { name: 'Save sentence breaks' }));
  await waitFor(() => expect(props.onSave).toHaveBeenCalledTimes(1));
  rerender(<SentenceAudioControls {...props} plannedEnds={props.onSave.mock.calls[0][0]} />);
  expect(list().scrollTop).toBe(680);
  fireEvent.click(screen.getByRole('button', { name: 'Join sentence 5 with next' }));
  const joined = screen.getByLabelText(/Sentence 5 ·/);
  expect(joined).toHaveValue('Five six.');
  expect(list().scrollTop).toBe(680);
  fireEvent.change(joined, { target: { value: 'Five and six.' } });
  expect(joined).toHaveAttribute('data-dirty', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Save sentence' }));
  await waitFor(() => expect(props.onSaveText).toHaveBeenCalledTimes(1));
  const [updatedText, plannedEnds] = props.onSaveText.mock.calls[0];
  const updated = { ...props, text: updatedText, plannedEnds };
  rerender(<SentenceAudioControls {...updated} />);
  expect(list().scrollTop).toBe(680);
  expect(screen.getByLabelText(/Sentence 5 ·/)).toHaveValue('Five and six.');
  rerender(<SentenceAudioControls {...updated} recordings={[
    { text: 'One.', charStart: 0, charEnd: 4, assetId: 'a', startSample: 0, endSample: 200 },
  ]} />);
  expect(list().scrollTop).toBe(680);
});

it('previews, resets and explicitly saves punctuation breaks without requesting paid speech', async () => {
  const text = 'One, two: three; four.';
  const automaticEnds = [4, 9, 16, text.length];
  const onSave = jest.fn(async () => {});
  const onGenerate = jest.fn();
  render(<SentenceAudioControls text={text} recordings={[]} plannedEnds={[text.length]} automaticEnds={automaticEnds}
    explanations={[{ sentenceId: 'sentence-0', charStart: 0, charEnd: text.length, explanation: 'Original note' }]}
    disabled={false} onSave={onSave} onDirtyChange={jest.fn()} onGenerate={onGenerate} />);
  expect(screen.getByDisplayValue(text)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Preview automatic breaks' }));
  expect(screen.getByText(/1 → 4 units/)).toBeInTheDocument();
  expect(screen.getByText(/1 explanation belongs/)).toBeInTheDocument();
  for (const part of ['One,', 'two:', 'three;', 'four.']) expect(screen.getByDisplayValue(part)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Reset sentence breaks' }));
  expect(screen.getByDisplayValue(text)).toBeInTheDocument();
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Preview automatic breaks' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save sentence breaks' }));
  await waitFor(() => expect(onSave).toHaveBeenCalledWith(automaticEnds));
  expect(onGenerate).not.toHaveBeenCalled();
});

it('keeps original notes copyable and matches unchanged notes after preview changes sentence numbers', () => {
  const text = 'One, two. Three.';
  render(<SentenceAudioControls text={text} recordings={[]} plannedEnds={[9, text.length]} automaticEnds={[4, 9, text.length]}
    explanations={[
      { sentenceId: 'sentence-0', charStart: 0, charEnd: 9, explanation: 'Original note' },
      { sentenceId: 'sentence-1', charStart: 10, charEnd: text.length, explanation: 'Keep me', showToLearners: true },
    ]}
    disabled={false} onSave={jest.fn()} onSaveExplanation={jest.fn()} onDirtyChange={jest.fn()} onGenerate={jest.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Preview automatic breaks' }));
  fireEvent.click(screen.getByText(/1 explanation belongs/));
  const original = screen.getByLabelText('One, two.');
  expect(original).toHaveValue('Original note');
  expect(original).toHaveAttribute('readonly');
  expect(original).toBeEnabled();
  expect(screen.getByLabelText('Explanation for sentence 3')).toHaveValue('Keep me');
  expect(screen.getByLabelText('Explanation for sentence 3')).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Reset sentence breaks' }));
  expect(screen.queryByText(/1 explanation belongs/)).toBeNull();
  expect(screen.getByLabelText('Explanation for sentence 1')).toHaveValue('Original note');
  expect(screen.getByLabelText('Explanation for sentence 2')).toHaveValue('Keep me');
});

it('does not offer to replace equivalent breaks when whitespace is counted differently', () => {
  const text = 'One,  two. ';
  render(<SentenceAudioControls text={text} recordings={[]} plannedEnds={[6, text.length]} automaticEnds={[4, text.length]}
    disabled={false} onSave={jest.fn()} onDirtyChange={jest.fn()} onGenerate={jest.fn()} />);
  expect(screen.queryByRole('button', { name: 'Preview automatic breaks' })).toBeNull();
});
