import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const pushMock = jest.fn();
const requestMock = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
  }),
}));

jest.mock('../../../../../hooks/useApiClient', () => ({
  useApiClient: () => ({
    request: requestMock,
  }),
}));

jest.mock('../../../../../hooks/useSettings', () => ({
  useSettings: () => ({ data: { settings: { maxLessonTextCharacters: 20000 } } }),
}));

const NewLessonPage = require('./page').default;

describe('NewLessonPage', () => {
  beforeEach(() => {
    pushMock.mockReset();
    requestMock.mockReset();
  });

  it('creates a lesson from item text without requiring manual phrase timings', async () => {
    requestMock.mockResolvedValue({ lesson: { id: 'lesson-1' } });

    render(<NewLessonPage />);

    expect(screen.queryByText('Initialize whole text')).toBeNull();
    expect(screen.queryByText('Phrase Timings')).toBeNull();

    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), {
      target: { value: 'New lesson' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Text' }), {
      target: { value: 'A full pasted lesson text.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create lesson' }));

    await waitFor(() => {
      expect(requestMock).toHaveBeenCalledWith(
        '/lessons',
        expect.objectContaining({
          method: 'POST',
        }),
      );
    });

    const [, options] = requestMock.mock.calls[0];
    const payload = JSON.parse(String(options.body));
    expect(payload.items).toEqual([{ text: 'A full pasted lesson text.' }]);
    expect(payload.status).toBeUndefined();
    expect(pushMock).toHaveBeenCalledWith('/dashboard/lessons/lesson-1');
  });

  it('keeps an oversized paste intact and accepts exactly 20,000 characters', async () => {
    requestMock.mockResolvedValue({ lesson: { id: 'lesson-1' } });
    render(<NewLessonPage />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Long lesson' } });
    const input = screen.getByRole('textbox', { name: 'Text' });
    expect(input).not.toHaveAttribute('maxlength');
    const text = 'A phrase. '.repeat(2000);
    fireEvent.change(input, { target: { value: text + 'x' } });
    expect(input).toHaveValue(text + 'x');
    expect(screen.getByRole('alert')).toHaveTextContent('1 character over the limit');
    expect(screen.getByRole('button', { name: 'Create lesson' })).toBeDisabled();
    fireEvent.change(input, { target: { value: text } });
    fireEvent.click(screen.getByRole('button', { name: 'Create lesson' }));
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/dashboard/lessons/lesson-1'));
    expect(JSON.parse(requestMock.mock.calls[0][1].body).items).toEqual([{ text }]);
  });
});
