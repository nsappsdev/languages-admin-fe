'use client';

import { useState } from 'react';
import { hashKey } from '@tanstack/react-query';
import {
  DEFAULT_LESSON_TEXT_LIMIT,
  MAX_LESSON_TEXT_LIMIT,
  ReadingModeSettings,
} from '../../../../lib/apiTypes';
import { useSettings } from '../../../../hooks/useSettings';
import { useEffectTypes } from '../../../../hooks/useEffectTypes';
import { useSettingsMutations, type UpdateSettingsInput } from '../../../../hooks/useSettingsMutations';
import { ReaderAppearance } from '../../../../components/settings/ReaderAppearance';

// Released mobile builds use deep_learning for tap-to-read and teaching for drills.
const DEEP_LEARNING_MODE_ID = 'teaching';
const READ_MODE_ID = 'deep_learning';
const DEFAULT_READING_MODES: ReadingModeSettings[] = [
  { id: 'introduction', enabled: true, displayName: 'Listen', order: 0 },
  { id: READ_MODE_ID, enabled: true, displayName: 'Read', order: 1 },
  {
    id: DEEP_LEARNING_MODE_ID,
    enabled: true,
    displayName: 'Deep Learning',
    order: 2,
    unknownWordRepetitions: 5,
    repeatSentenceWhenUnknownCountAtLeast: 2,
    sentenceRepetitions: 2,
  },
];

function unknownWordEffectId(mode: ReadingModeSettings) {
  return mode.unknownWordEffectTypeId ?? (mode.id === 'introduction' ? 'color_change' : 'heartbeat');
}

function SettingsSectionSave({ label, values, onSaved, disabled }: {
  label: string;
  values: UpdateSettingsInput;
  onSaved: (values: UpdateSettingsInput) => void;
  disabled?: boolean;
}) {
  const { updateSettings } = useSettingsMutations();
  // PostgreSQL can return the keys of a saved reading mode in a different order.
  const saved = updateSettings.isSuccess && hashKey([updateSettings.variables]) === hashKey([values]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => updateSettings.mutate(values, { onSuccess: () => onSaved(values) })}
        disabled={disabled || updateSettings.isPending}
        className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
      >
        {updateSettings.isPending ? 'Saving…' : label}
      </button>
      {saved && <span role="status" className="text-sm text-green-700">Saved.</span>}
      {updateSettings.error && <span role="alert" className="text-sm text-red-600">{updateSettings.error.message}</span>}
    </div>
  );
}

export default function SettingsPage() {
  const { data, isLoading, isError } = useSettings();
  const effectTypes = useEffectTypes();
  const [draft, setDraft] = useState<UpdateSettingsInput>({});
  const form = { ...data?.settings, ...draft };
  const library = {
    libraryRevealDelayMs: form.libraryRevealDelayMs ?? 500,
    libraryFadeDurationMs: form.libraryFadeDurationMs ?? 250,
    libraryPlaySentenceAfterMiss: form.libraryPlaySentenceAfterMiss ?? true,
    libraryPlaySentenceOnLongPress: form.libraryPlaySentenceOnLongPress ?? true,
  };
  const validTiming = (value: number) => Number.isInteger(value) && value >= 0 && value <= 10000;
  const validLibrary = validTiming(library.libraryRevealDelayMs) && validTiming(library.libraryFadeDurationMs);
  const pauseMs = form.wordRepetitionPauseMs ?? 800;
  const validPause = Number.isInteger(pauseMs) && pauseMs >= 0 && pauseMs <= 3000;
  const textLimit = form.maxLessonTextCharacters ?? DEFAULT_LESSON_TEXT_LIMIT;
  const validTextLimit = Number.isInteger(textLimit) && textLimit >= 1 && textLimit <= MAX_LESSON_TEXT_LIMIT;

  const clearSavedDraft = (values: UpdateSettingsInput) => {
    setDraft(current => {
      const next = { ...current };
      for (const key of Object.keys(values) as (keyof UpdateSettingsInput)[]) {
        // An edit made while the save was running still belongs to the draft.
        if (Object.is(current[key], draft[key])) delete next[key];
      }
      return next;
    });
  };

  if (isLoading) {
    return <p className="text-slate-500 text-sm">Loading settings…</p>;
  }

  if (isError) {
    return <p className="text-red-500 text-sm">Failed to load settings.</p>;
  }

  const readingModes = [...(form.readingModes ?? DEFAULT_READING_MODES)].sort(
    (left, right) => left.order - right.order,
  );
  const wordCount = readingModes.find(mode => mode.id === DEEP_LEARNING_MODE_ID)?.unknownWordRepetitions;
  const validWordCount = wordCount !== undefined && Number.isInteger(wordCount) && wordCount >= 1 && wordCount <= 20;

  const updateReadingMode = (
    modeId: ReadingModeSettings['id'],
    updater: (mode: ReadingModeSettings) => ReadingModeSettings,
  ) => {
    setDraft((current) => ({
      ...current,
      readingModes: (current.readingModes ?? form.readingModes ?? DEFAULT_READING_MODES).map((mode) =>
        mode.id === modeId ? updater(mode) : mode,
      ),
    }));
  };

  return (
    <div className="max-w-4xl space-y-8">
      <h2 className="text-lg font-semibold text-slate-900">App Settings</h2>

      <section aria-labelledby="library-heading" className="space-y-4">
        <h3 id="library-heading" className="text-sm font-semibold uppercase tracking-wide text-slate-700">Library review</h3>
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-600">Applies to all learners the next time they open the Library.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {([
              ['libraryRevealDelayMs', 'Translation reveal delay (ms)'],
              ['libraryFadeDurationMs', 'Translation fade duration (ms)'],
            ] as const).map(([key, label]) => (
              <label key={key} className="block text-sm font-medium text-slate-800">
                {label}
                <input type="number" min={0} max={10000} step={1} value={Number.isNaN(library[key]) ? '' : library[key]}
                  aria-invalid={!validTiming(library[key])} aria-describedby="library-timing-help"
                  onChange={event => {
                    const value = event.target.valueAsNumber;
                    setDraft(current => ({ ...current, [key]: value }));
                  }}
                  className="mt-2 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
            ))}
          </div>
          <p id="library-timing-help" className="text-xs text-slate-500">Use 0 for an immediate reveal or no fade. 1000 ms is one second.</p>
          {!validLibrary && <p role="alert" className="text-sm text-red-600">Enter whole numbers from 0 to 10000 milliseconds.</p>}
          {([
            ['libraryPlaySentenceAfterMiss', 'Play the sentence after a wrong answer'],
            ['libraryPlaySentenceOnLongPress', 'Play the sentence when a learner long-presses a word'],
          ] as const).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 text-sm text-slate-800">
              <input type="checkbox" checked={library[key]} onChange={event => {
                const checked = event.target.checked;
                setDraft(current => ({ ...current, [key]: checked }));
              }} />
              {label}
            </label>
          ))}
        </div>
        <SettingsSectionSave label="Save Library settings" values={library} onSaved={clearSavedDraft} disabled={!validLibrary} />
      </section>

      {data?.settings ? <ReaderAppearance settings={data.settings} /> : null}

      <section className="space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-700">Lesson authoring</h3>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <label htmlFor="lesson-text-limit" className="text-sm font-medium text-slate-700">
            Maximum characters per lesson text
          </label>
          <p id="lesson-text-limit-help" className="mt-1 text-xs text-slate-500">
            Applies to each text you create, add, or edit. Enter a whole number from 1 to {MAX_LESSON_TEXT_LIMIT.toLocaleString()}.
          </p>
          <input
            id="lesson-text-limit"
            type="number"
            min={1}
            max={MAX_LESSON_TEXT_LIMIT}
            step={1}
            value={Number.isFinite(textLimit) ? textLimit : ''}
            aria-describedby="lesson-text-limit-help"
            aria-invalid={!validTextLimit}
            onChange={(event) => {
              const maxLessonTextCharacters = event.target.valueAsNumber;
              setDraft((current) => ({ ...current, maxLessonTextCharacters }));
            }}
            className="mt-2 block w-36 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <SettingsSectionSave
          label="Save lesson authoring"
          values={{ maxLessonTextCharacters: textLimit }}
          onSaved={clearSavedDraft}
          disabled={!validTextLimit}
        />
      </section>

      <section className="space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-700">
          Reading modes
        </h3>
        {effectTypes.isError && (
          <p role="alert" className="text-sm text-red-600">
            Unable to load effect types.{' '}
            <button type="button" onClick={() => void effectTypes.refetch()} className="underline">Try again</button>
          </p>
        )}
        <div className="space-y-3">
          {readingModes.map((mode) => (
            <div
              key={mode.id}
              role="group"
              aria-label={mode.displayName || mode.id}
              className="grid grid-cols-1 items-start gap-x-5 gap-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2"
            >
              <label className="space-y-1">
                <span className="block text-xs font-medium text-slate-600">Display name</span>
                <input
                  value={mode.displayName}
                  onChange={(event) =>
                    updateReadingMode(mode.id, (current) => ({
                      ...current,
                      displayName: event.target.value,
                    }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </label>
              <div className="flex items-end gap-5">
                <label className="min-w-0 flex-1 space-y-1">
                  <span className="block text-xs font-medium text-slate-600">Order</span>
                  <input
                    type="number"
                    min={0}
                    value={mode.order}
                    onChange={(event) =>
                      updateReadingMode(mode.id, (current) => ({
                        ...current,
                        order: Number(event.target.value),
                      }))
                    }
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </label>
                <label className="flex h-10 cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={mode.enabled}
                    onChange={(event) =>
                      updateReadingMode(mode.id, (current) => ({
                        ...current,
                        enabled: event.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-brand-600"
                  />
                  Enabled
                </label>
              </div>
              {mode.id !== READ_MODE_ID && (
                <label className={mode.id === DEEP_LEARNING_MODE_ID ? 'space-y-1' : 'space-y-1 sm:col-span-2'}>
                  <span className="block text-xs font-medium text-slate-600">Unknown-word effect</span>
                  <select
                    aria-label={`Unknown-word effect for ${mode.displayName || mode.id}`}
                    value={effectTypes.data ? unknownWordEffectId(mode) : ''}
                    disabled={!effectTypes.data}
                    onChange={event => {
                      const unknownWordEffectTypeId = event.target.value;
                      updateReadingMode(mode.id, current => ({ ...current, unknownWordEffectTypeId }));
                    }}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:text-slate-500"
                  >
                    {!effectTypes.data && <option value="">{effectTypes.isError ? 'Effect types unavailable' : 'Loading effect types…'}</option>}
                    {effectTypes.data?.effectTypes.map(effect => <option key={effect.id} value={effect.id}>{effect.name}</option>)}
                  </select>
                </label>
              )}

              {mode.id === DEEP_LEARNING_MODE_ID && (
                <>
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-slate-600">Unknown word repetitions</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      aria-invalid={!validWordCount}
                      aria-describedby={!validWordCount ? 'word-count-error' : undefined}
                      value={mode.unknownWordRepetitions ?? ''}
                      onChange={event => {
                        const unknownWordRepetitions = event.target.value === '' ? undefined : event.target.valueAsNumber;
                        updateReadingMode(mode.id, current => ({ ...current, unknownWordRepetitions }));
                      }}
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                    />
                    {!validWordCount && (
                      <span id="word-count-error" role="alert" className="block text-xs text-red-600">
                        Enter a whole number from 1 to 20.
                      </span>
                    )}
                  </label>
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-slate-600">Playback order</span>
                    <select
                      value={mode.playbackOrder ?? 'word_practice_first'}
                      onChange={(event) => {
                        const playbackOrder = event.target.value === 'sentence_first' ? 'sentence_first' : 'word_practice_first';
                        updateReadingMode(mode.id, (current) => ({ ...current, playbackOrder }));
                      }}
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="word_practice_first">Word practice first</option>
                      <option value="sentence_first">Sentence first</option>
                    </select>
                  </label>
                  <label className="flex min-h-10 cursor-pointer items-center gap-2 self-end text-sm font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={mode.repeatSentenceAfterWordPractice ?? true}
                      onChange={(event) => {
                        const repeatSentenceAfterWordPractice = event.target.checked;
                        updateReadingMode(mode.id, (current) => ({ ...current, repeatSentenceAfterWordPractice }));
                      }}
                      className="h-4 w-4 shrink-0 accent-brand-600"
                    />
                    Repeat the sentence after word practice
                  </label>
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-slate-600">
                      Minimum unknown words for replay
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={mode.repeatSentenceWhenUnknownCountAtLeast ?? 2}
                      onChange={(event) =>
                        updateReadingMode(mode.id, (current) => ({
                          ...current,
                          repeatSentenceWhenUnknownCountAtLeast: Number(event.target.value),
                        }))
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-slate-600">
                      Sentence repetitions
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={mode.sentenceRepetitions ?? 2}
                      onChange={(event) =>
                        updateReadingMode(mode.id, (current) => ({
                          ...current,
                          sentenceRepetitions: Number(event.target.value),
                        }))
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                    />
                  </label>
                </>
              )}
            </div>
          ))}
        </div>
        <SettingsSectionSave
          label="Save reading modes"
          disabled={!validWordCount}
          values={{
            readingModes: (form.readingModes ?? DEFAULT_READING_MODES).map((mode) => ({
              ...mode,
              displayName: mode.displayName.trim(),
              ...(mode.id !== READ_MODE_ID && effectTypes.data && { unknownWordEffectTypeId: unknownWordEffectId(mode) }),
            })),
          }}
          onSaved={clearSavedDraft}
        />
      </section>

      <section className="space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-700">
          Word repetition timing
        </h3>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <label className="space-y-1">
            <span className="block text-sm font-medium text-slate-700">
              Pause between repeated words (milliseconds)
            </span>
            <span className="block text-xs text-slate-500">
              Controls the pause between unknown-word repeats in Deep Learning. Reopen the lesson after saving.
            </span>
            <div className="mt-2 flex items-center gap-3">
              <input
                type="number"
                aria-label="Pause between repeated words (milliseconds)"
                aria-describedby="repetition-pause-help"
                aria-invalid={!validPause}
                min={0}
                max={3000}
                step={50}
                value={Number.isFinite(pauseMs) ? pauseMs : ''}
                onChange={(event) => {
                  setDraft((current) => ({
                    ...current,
                    wordRepetitionPauseMs: event.target.value === '' ? NaN : Number(event.target.value),
                  }));
                }}
                className="w-32 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <span className="text-sm text-slate-500">
                {validPause ? `${(pauseMs / 1000).toFixed(2)} s` : 'Enter 0–3000 ms'}
              </span>
            </div>
          </label>
          <p id="repetition-pause-help" className="mt-2 text-xs text-slate-500">0 ms joins repetitions directly. 1000 ms is one second.</p>
          {!validPause && <p role="alert" className="mt-2 text-sm text-red-600">Enter a whole number from 0 to 3000 milliseconds.</p>}
          <button type="button" className="mt-3 text-sm font-medium text-brand-700" onClick={() => {
            setDraft(current => ({ ...current, wordRepetitionPauseMs: 400 }));
          }}>Use 400 ms</button>
        </div>
        <SettingsSectionSave
          label="Save word repetition timing"
          values={{ wordRepetitionPauseMs: pauseMs }}
          onSaved={clearSavedDraft}
          disabled={!validPause}
        />
      </section>

      <section className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">
            App update policy
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Android compares the installed native build number with these values.
          </p>
        </div>

        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={form.updatePolicyEnabled ?? false}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                updatePolicyEnabled: event.target.checked,
              }))
            }
            className="h-4 w-4 accent-brand-600"
          />
          Enable update prompts
        </label>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <h4 className="text-sm font-semibold text-slate-800">Android</h4>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="block text-xs font-medium text-slate-500">Latest build</span>
              <input
                type="number"
                min={0}
                value={form.latestAndroidBuildNumber ?? 0}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    latestAndroidBuildNumber: Number(event.target.value),
                  }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-slate-500">Minimum build</span>
              <input
                type="number"
                min={0}
                value={form.minAndroidBuildNumber ?? 0}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    minAndroidBuildNumber: Number(event.target.value),
                  }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>
          <label className="mt-3 block space-y-1">
            <span className="block text-xs font-medium text-slate-500">Play Store URL</span>
            <input
              value={form.androidStoreUrl ?? ''}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  androidStoreUrl: event.target.value,
                }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="block text-sm font-medium text-slate-700">Update message</span>
          <textarea
            value={form.updateMessage ?? 'A newer app version is available.'}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                updateMessage: event.target.value,
              }))
            }
            rows={3}
            className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <SettingsSectionSave
          label="Save app update policy"
          values={{
            updatePolicyEnabled: form.updatePolicyEnabled ?? false,
            latestAndroidBuildNumber: form.latestAndroidBuildNumber ?? 0,
            minAndroidBuildNumber: form.minAndroidBuildNumber ?? 0,
            androidStoreUrl: form.androidStoreUrl ?? '',
            updateMessage: form.updateMessage?.trim() || 'A newer app version is available.',
          }}
          onSaved={clearSavedDraft}
        />
      </section>
    </div>
  );
}
