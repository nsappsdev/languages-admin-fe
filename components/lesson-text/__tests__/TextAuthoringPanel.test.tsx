import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { AuthProvider } from '../../providers/AuthProvider';
import { TextAuthoringPanel } from '../TextAuthoringPanel';

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
    json: async () => body,
    blob: async () => new Blob(['fake-audio-bytes']),
  } as unknown as Response;
}

function createWrapper(queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <AuthProvider>
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      </AuthProvider>
    );
  };
}

/** A tiny in-memory fake server so refetches after mutations see updated state. */
function createFakeServer() {
  const state = {
    version: 1,
    contentRevision: { id: 'rev-1', text: 'Hello world.' } as null | { id: string; text: string },
    narration: null as null | { id: string; assetId: string; provider: string; model: string; voiceId: string; createdAt: string },
    alignmentId: null as string | null,
    entries: {} as Record<string, { selected: boolean; translations: { languageCode: string; translation: string; usageExample?: string }[]; clipAssetId: string | null }>,
    explanations: {} as Record<string, { explanation: string; showToLearners: boolean }>,
  };

  const OCCURRENCE_ID = 'occ-1';

  const handle = async (url: string, init?: RequestInit): Promise<Response> => {
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url.endsWith('/admin/lessons/lesson-1/texts/item-1') && method === 'GET') {
      return jsonResponse(200, {
        text: {
          id: 'item-1',
          lessonId: 'lesson-1',
          draftVersion: state.version,
          contentRevision: state.contentRevision,
          narration: state.narration,
          alignmentSummary: state.alignmentId ? { id: state.alignmentId, status: 'OK' } : null,
          audioGenerationConfigured: true,
          sentenceExplanations: Object.entries(state.explanations).map(([sentenceId, note]) => ({ sentenceId, charStart: 0, charEnd: 12, ...note })),
        },
      });
    }

    if (url.includes('/content-revisions') && method === 'POST') {
      const body = JSON.parse(String(init?.body ?? '{}'));
      state.contentRevision = { id: 'rev-1', text: body.text };
      return jsonResponse(201, { revision: { id: 'rev-1', textId: 'item-1', sequence: 1, text: body.text, textSha256: 'x', sourceLanguage: 'en' }, textVersion: 2 });
    }

    if (url.includes('/sentences/sentence-0/explanation') && method === 'PUT') {
      const body = JSON.parse(String(init?.body ?? '{}'));
      if (body.explanation.trim()) state.explanations[body.sentenceId] = { explanation: body.explanation.trim(), showToLearners: body.showToLearners };
      else delete state.explanations[body.sentenceId];
      return jsonResponse(200, { sentenceId: body.sentenceId, ...(state.explanations[body.sentenceId] ?? { explanation: null, showToLearners: false }) });
    }

    if (url.includes('/narration-jobs') && method === 'POST') {
      state.narration = { id: 'narration-1', assetId: 'asset-narration-1', provider: 'elevenlabs', model: 'eleven_multilingual_v2', voiceId: 'v1', createdAt: new Date().toISOString() };
      state.alignmentId = 'alignment-1';
      state.entries[OCCURRENCE_ID] = { selected: false, translations: [], clipAssetId: null };
      return jsonResponse(202, { job: { id: 'job-narration-1', status: 'QUEUED' }, replay: false });
    }

    if (url.includes('/audio-jobs/job-narration-1') && method === 'GET') {
      return jsonResponse(200, { job: { id: 'job-narration-1', textId: 'item-1', kind: 'GENERATE_NARRATION', status: 'SUCCEEDED', attempt: 1, resultAssetId: 'asset-narration-1', resultId: 'alignment-1', error: null } });
    }

    if (url.includes('/occurrences') && method === 'GET') {
      const entry = state.entries[OCCURRENCE_ID];
      return jsonResponse(200, {
        alignmentId: state.alignmentId,
        draftVersion: state.version,
        status: 'OK',
        sentences: [{ id: 'sentence-0', text: 'Hello world.', charStart: 0, charEnd: 12, occurrenceIds: [0] }],
        occurrences: [
          {
            id: OCCURRENCE_ID,
            ordinal: 0,
            text: 'Hello',
            charStart: 0,
            charEnd: 5,
            sentenceId: 'sentence-0',
            speechStartSample: 0,
            speechEndSample: 100,
            cutStartSample: null,
            cutEndSample: null,
            mappingStatus: 'MAPPED',
            entryId: entry?.selected ? 'entry-1' : null,
            selected: entry?.selected ?? false,
            translations: entry?.translations.map((t, i) => ({ id: `tr-${i}`, ...t })) ?? [],
            clipAssetId: entry?.clipAssetId ?? null,
          },
        ],
      });
    }

    if (url.includes('/selection') && method === 'PATCH') {
      const body = JSON.parse(String(init?.body ?? '{}'));
      const change = body.changes[0];
      state.entries[change.occurrenceId] = {
        selected: change.selected,
        translations: state.entries[change.occurrenceId]?.translations ?? [],
        clipAssetId: state.entries[change.occurrenceId]?.clipAssetId ?? null,
      };
      return jsonResponse(200, { entries: [] });
    }

    if (url.includes('/vocabulary/entry-1') && method === 'PATCH') {
      const body = JSON.parse(String(init?.body ?? '{}'));
      state.entries[OCCURRENCE_ID].translations = body.translations;
      return jsonResponse(200, { entry: {} });
    }

    if (url.includes('/audio-assets/') && url.includes('/content')) {
      return jsonResponse(200, {});
    }

    if (url.includes('/readiness') && method === 'GET') {
      const entry = state.entries[OCCURRENCE_ID];
      const selected = entry?.selected ? 1 : 0;
      const hasTranslation = Boolean(entry?.translations.length);
      const hasClip = Boolean(entry?.clipAssetId);
      return jsonResponse(200, {
        readiness: {
          narrationValid: Boolean(state.narration),
          alignmentStatus: state.alignmentId ? 'OK' : 'MISSING',
          selectedCount: selected,
          selectedMissingTranslationCount: selected && !hasTranslation ? 1 : 0,
          selectedMissingClipCount: selected && !hasClip ? 1 : 0,
          eligibleEntryIds: selected && hasTranslation && hasClip ? ['entry-1'] : [],
          canPublish: Boolean(state.narration) && (!selected || (hasTranslation && hasClip)),
          readyForPublication: Boolean(state.narration) && (!selected || (hasTranslation && hasClip)),
          reasonCodes: !state.narration ? ['NARRATION_MISSING'] : !selected ? ['NO_WORDS_SELECTED'] : [],
        },
      });
    }

    throw new Error(`Unhandled fake server request: ${method} ${url}`);
  };

  return { handle, state, OCCURRENCE_ID };
}

function withSelection() {
  const server = createFakeServer();
  server.state.alignmentId = 'align-1';
  server.state.entries[server.OCCURRENCE_ID] = {
    selected: true, translations: [{ languageCode: 'hy', translation: 'բարեւ' }], clipAssetId: 'clip-preserved',
  };
  return server;
}

describe('TextAuthoringPanel', () => {
  const fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  it('saves and generates, then flags the missing audio for a newly selected word without launching a clip job', async () => {
    const server = createFakeServer();
    fetchMock.mockImplementation(((input: RequestInfo | URL, init?: RequestInit) => server.handle(String(input), init)) as typeof fetch);
    const onBusyChange = jest.fn();
    const user = userEvent.setup();
    render(<TextAuthoringPanel lessonId="lesson-1" textId="item-1" onBusyChange={onBusyChange} />, { wrapper: createWrapper() });
    const generate = await screen.findByRole('button', { name: 'Generate all sentences' });
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('narration-jobs'))).toBe(false);
    await user.click(generate);
    const select = await screen.findByRole('button', { name: /select occurrence "hello"/i });
    expect(select.getAttribute('aria-pressed')).toBe('false');
    await user.click(select);
    const input = await screen.findByRole('textbox', { name: /translation for hello/i });
    await user.type(input, 'բարեւ');
    await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith('item-1', true));
    await user.click(screen.getByRole('button', { name: /save translation/i }));
    await waitFor(() => expect(server.state.entries['occ-1'].translations).toEqual([{ languageCode: 'hy', translation: 'բարեւ' }]));
    await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith('item-1', false));
    expect(await screen.findByText(/1 learning entry needs word audio/)).toBeInTheDocument();
    expect(screen.queryByText('Ready to publish')).toBeNull();
    expect(screen.queryByRole('button', { name: /approve|extract/i })).toBeNull();
    expect(fetchMock.mock.calls.some(([url]) => /clip-jobs|releases/.test(String(url)))).toBe(false);
    const text = screen.getByRole('textbox', { name: 'Full text' });
    await user.type(text, ' Edited.');
    await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith('item-1', true));
    expect(screen.getByRole('button', { name: /show occurrence/i })).toBeDisabled();
  });

  it('guides the author to a filtered translation and reports pending edits', async () => {
    const server = createFakeServer();
    fetchMock.mockImplementation(((input: RequestInfo | URL, init?: RequestInit) => server.handle(String(input), init)) as typeof fetch);
    const report = jest.fn();
    const user = userEvent.setup();
    const panel = <TextAuthoringPanel lessonId="lesson-1" textId="item-1" onIssuesChange={report} />;
    const { rerender } = render(panel, { wrapper: createWrapper() });
    await user.click(await screen.findByRole('button', { name: 'Generate all sentences' }));
    await user.click(await screen.findByRole('button', { name: /select occurrence "hello"/i }));
    const translation = await screen.findByRole('textbox', { name: /translation for hello/i });
    const jump = { target: 'translation' as const, wordId: 'occ-1', label: 'Add Armenian translation for “Hello” (1 missing)' };
    await waitFor(() => expect(report).toHaveBeenLastCalledWith('item-1', expect.arrayContaining([jump])));
    await user.type(screen.getByRole('searchbox'), 'absent');
    expect(translation).not.toBeVisible();
    rerender(React.cloneElement(panel, { jump }));
    await waitFor(() => expect(translation).toHaveFocus());
    expect(translation).toHaveAttribute('aria-invalid', 'true');
    await user.type(translation, 'բարեւ');
    await waitFor(() => expect(report).toHaveBeenLastCalledWith('item-1', [{ ...jump, label: 'Save translation for “Hello”' }]));
  });

  it('saves an admin explanation against the current sentence and reloads it', async () => {
    const server = createFakeServer();
    fetchMock.mockImplementation(((input: RequestInfo | URL, init?: RequestInit) => server.handle(String(input), init)) as typeof fetch);
    const user = userEvent.setup();
    const view = render(<TextAuthoringPanel lessonId="lesson-1" textId="item-1" />, { wrapper: createWrapper() });
    await user.type(await screen.findByRole('textbox', { name: 'Explanation for sentence 1' }), 'Why this sentence matters');
    await user.click(screen.getByRole('button', { name: 'Save explanation for sentence 1' }));
    await waitFor(() => expect(server.state.explanations['sentence-0']).toEqual({ explanation: 'Why this sentence matters', showToLearners: true }));
    view.unmount();
    render(<TextAuthoringPanel lessonId="lesson-1" textId="item-1" />, { wrapper: createWrapper() });
    expect(await screen.findByRole('textbox', { name: 'Explanation for sentence 1' })).toHaveValue('Why this sentence matters');
    const share = screen.getByRole('checkbox', { name: /Show explanation for sentence 1/ });
    expect(share).toBeChecked();
    await user.click(share);
    await user.click(screen.getByRole('button', { name: 'Save explanation for sentence 1' }));
    await waitFor(() => expect(server.state.explanations['sentence-0'].showToLearners).toBe(false));
    expect(fetchMock.mock.calls.some(([url, init]) => String(url).includes('/sentences/sentence-0/explanation') && init?.method === 'PUT')).toBe(true);
  });

  it('keeps generation disabled when ElevenLabs is not configured', async () => {
    const server = createFakeServer();
    fetchMock.mockImplementation((async (input, init) => {
      const result = await server.handle(String(input), init);
      if (String(input).endsWith('/texts/item-1')) {
        const body = await result.json(); body.text.audioGenerationConfigured = false;
        return jsonResponse(200, body);
      }
      return result;
    }) as typeof fetch);
    render(<TextAuthoringPanel lessonId="lesson-1" textId="item-1" />, { wrapper: createWrapper() });
    expect(await screen.findByText(/Sentence audio generation is not configured/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate all sentences' })).toBeDisabled();
  });

  it('keeps translations distinct from loading or failed responses after an edit', async () => {
    const server = withSelection();
    let finish!: (res: Response) => void;
    const delayed = new Promise<Response>(resolve => { finish = resolve; });
    let broken = true;
    fetchMock.mockImplementation(async (input, init) => {
      if (String(input).includes('/content-revisions')) server.state.alignmentId = 'align-2';
      if (broken && String(input).includes('/occurrences?alignmentId=align-2')) return delayed;
      return server.handle(String(input), init);
    });
    const user = userEvent.setup();
    render(<TextAuthoringPanel lessonId="lesson-1" textId="item-1" />, { wrapper: createWrapper() });
    expect(await screen.findByRole('textbox', { name: /translation for hello/i })).toHaveValue('բարեւ');
    await user.type(screen.getByLabelText('Full text'), ' Next.');
    await user.click(screen.getByRole('button', { name: 'Save text' }));
    expect(await screen.findByText(/Loading translations and audio/)).toBeInTheDocument();
    expect(screen.queryByText(/Select words or a phrase/)).toBeNull();
    await act(async () => finish(jsonResponse(409, { message: 'Text alignment changed' })));
    const retry = await screen.findByRole('button', { name: 'Retry loading vocabulary' });
    expect(screen.queryByText(/Select words or a phrase/)).toBeNull();
    expect(screen.getByText('Export saved CSV')).toBeDisabled();
    broken = false;
    await user.click(retry);
    expect(await screen.findByRole('textbox', { name: /translation for hello/i })).toHaveValue('բարեւ');
    expect(screen.getByRole('button', { name: 'Play clip for Hello' })).toBeInTheDocument();
  });

  it('prevents saving stale text with a newer draft version without losing typed changes', async () => {
    const server = withSelection();
    fetchMock.mockImplementation((input, init) => server.handle(String(input), init));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const user = userEvent.setup();
    render(<TextAuthoringPanel lessonId="lesson-1" textId="item-1" />, { wrapper: createWrapper(client) });
    const text = await screen.findByLabelText('Full text');
    await user.type(text, ' A.');
    server.state.version++;
    server.state.contentRevision = { id: 'rev-2', text: 'Hello world. B.' };
    await act(async () => { await client.invalidateQueries({ queryKey: ['text-workspace'] }); });
    expect(await screen.findByText(/This text changed while you were editing/)).toBeInTheDocument();
    expect(text).toHaveValue('Hello world. A.');
    const save = screen.getByText('Save text');
    expect(save).toBeDisabled();
    await user.click(save);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/content-revisions'))).toBe(false);
    await user.click(screen.getByText('Discard text edits'));
    expect(text).toHaveValue('Hello world. B.');
  });

  it('shows blocked saves beside the draft and only removes a word after explicit confirmation', async () => {
    const server = withSelection();
    const reason = 'This edit would remove “Hello”. Remove it from the learning list first.';
    fetchMock.mockImplementation(async (input, init) => String(input).includes('/content-revisions')
      ? jsonResponse(422, { message: reason }) : server.handle(String(input), init));
    const user = userEvent.setup();
    render(<TextAuthoringPanel lessonId="lesson-1" textId="item-1" />, { wrapper: createWrapper() });
    const text = await screen.findByLabelText('Full text');
    await user.clear(text);
    await user.type(text, 'World.');
    await user.click(screen.getByText('Save text'));
    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(text).toHaveValue('World.');
    await user.click(screen.getByText('Discard text edits'));
    const remove = screen.getByRole('button', { name: /Remove occurrence/i });
    await user.click(remove);
    await user.click(screen.getByText('Cancel'));
    expect(screen.getByRole('textbox', { name: /translation for hello/i })).toHaveValue('բարեւ');
    const selection = () => fetchMock.mock.calls.find(([url]) => String(url).endsWith('/selection'));
    expect(selection()).toBeUndefined();
    await user.click(remove);
    await user.click(screen.getByText('Remove entry'));
    await screen.findByText(/Select words or a phrase/);
    expect(JSON.parse(String(selection()?.[1]?.body))).toEqual({
      alignmentId: 'align-1', expectedDraftVersion: 1, changes: [{ occurrenceId: 'occ-1', selected: false }],
    });
  });

  it('requires a nonempty Armenian translation and preserves other translations and examples', async () => {
    const server = withSelection();
    const other = { languageCode: 'fr', translation: 'Bonjour', usageExample: 'Bonjour !' };
    server.state.entries['occ-1'].translations.push(other);
    fetchMock.mockImplementation((input, init) => server.handle(String(input), init));
    const user = userEvent.setup();
    render(<TextAuthoringPanel lessonId="lesson-1" textId="item-1" />, { wrapper: createWrapper() });
    const input = await screen.findByRole('textbox', { name: /translation for hello/i });
    await user.clear(input);
    await user.type(input, ' {Enter}');
    expect(screen.getByText('Save')).toBeDisabled();
    const patch = () => fetchMock.mock.calls.find(([url]) => String(url).endsWith('/vocabulary/entry-1'));
    expect(patch()).toBeUndefined();
    await user.type(input, 'ողջույն');
    await user.click(screen.getByText('Save'));
    await waitFor(() => expect(JSON.parse(String(patch()?.[1]?.body))).toEqual({
      expectedDraftVersion: 1, translations: [{ languageCode: 'hy', translation: 'ողջույն' }, other],
    }));
    expect(await screen.findByDisplayValue('ողջույն')).toBeInTheDocument();
  });

  it('only restores missing entries when confirmed and reloads their translations and clips', async () => {
    const server = withSelection();
    server.state.entries['occ-1'].selected = false;
    fetchMock.mockImplementation(async (input, init) => {
      if (String(input).endsWith('/vocabulary/restore')) {
        server.state.entries['occ-1'].selected = true;
        return jsonResponse(200, { restoredCount: 1 });
      }
      return server.handle(String(input), init);
    });
    const user = userEvent.setup();
    render(<TextAuthoringPanel lessonId="lesson-1" textId="item-1" />, { wrapper: createWrapper() });
    await screen.findByText(/Select words or a phrase/);
    await user.click(screen.getByText('Restore missing words'));
    const restore = () => fetchMock.mock.calls.find(([url]) => String(url).endsWith('/vocabulary/restore'));
    expect(restore()).toBeUndefined();
    await user.click(screen.getByText('Restore vocabulary'));
    expect(await screen.findByText(/Restored 1 entry/)).toBeInTheDocument();
    expect(restore()?.[1]).toMatchObject({ method: 'POST', body: JSON.stringify({ expectedDraftVersion: 1 }) });
    expect(await screen.findByRole('textbox', { name: /translation for hello/i })).toHaveValue('բարեւ');
    expect(screen.getByRole('button', { name: 'Play clip for Hello' })).toBeInTheDocument();
  });
});
