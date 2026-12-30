'use client';

import { useState } from 'react';
import { hashKey } from '@tanstack/react-query';
import {
  DEFAULT_LESSON_SPLIT_PUNCTUATION,
  DEFAULT_LESSON_TEXT_LIMIT,
  MAX_LESSON_TEXT_LIMIT,
  ReadingModeSettings,
} from '../../../../lib/apiTypes';
import { useSettings } from '../../../../hooks/useSettings';
import { useEffectTypes } from '../../../../hooks/useEffectTypes';
import { Checkbox, Input, Select, Textarea, Toggle, primaryButtonClass } from '../../../../components/ui/FormControls';
import { SettingsNavigation } from '../../../../components/settings/SettingsNavigation';
import { SettingsSection } from '../../../../components/settings/SettingsSection';
import { WordAudioSettings } from '../../../../components/settings/WordAudioSettings';
import { useSettingsMutations, type UpdateSettingsInput } from '../../../../hooks/useSettingsMutations';
import { ReaderAppearance } from '../../../../components/settings/ReaderAppearance';

// Released mobile builds use deep_learning for tap-to-read and teaching for drills.
const DEEP_LEARNING_MODE_ID = 'teaching';
const READ_MODE_ID = 'deep_learning';
const BREAK_MARKS = [
  ['.', 'Period'],
  [',', 'Comma'],
  [':', 'Colon'],
  [';', 'Semicolon'],
] as const;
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

function SettingsSectionSave({ label, values, changes = values, onSaved, disabled }: {
  label: string;
  values: UpdateSettingsInput;
  changes?: UpdateSettingsInput;
  onSaved: (values: UpdateSettingsInput) => void;
  disabled?: boolean;
}) {
  const { updateSettings } = useSettingsMutations();
  const [submitted, setSubmitted] = useState<UpdateSettingsInput>();
  // PostgreSQL can return the keys of a saved reading mode in a different order.
  const saved = updateSettings.isSuccess && hashKey([submitted]) === hashKey([values]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => {
          setSubmitted(values);
          updateSettings.mutate(changes, { onSuccess: () => onSaved(values) });
        }}
        disabled={disabled || updateSettings.isPending || !Object.keys(changes).length}
        className={primaryButtonClass}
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
  const savedLimit = data?.settings.maxLessonTextCharacters ?? DEFAULT_LESSON_TEXT_LIMIT;
  const savedPunctuation = data?.settings.lessonSplitPunctuation ?? DEFAULT_LESSON_SPLIT_PUNCTUATION;
  const textLimit = draft.maxLessonTextCharacters ?? savedLimit;
  const punctuation = draft.lessonSplitPunctuation ?? savedPunctuation;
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

  const update = (changes: UpdateSettingsInput) => setDraft(current => ({ ...current, ...changes }));
  const updateMode = (id: ReadingModeSettings['id'], changes: Partial<ReadingModeSettings>) => {
    setDraft(current => ({
      ...current,
      readingModes: (current.readingModes ?? form.readingModes ?? DEFAULT_READING_MODES)
        .map(mode => mode.id === id ? { ...mode, ...changes } : mode),
    }));
  };
  const field = 'block min-w-0 space-y-1.5 text-sm font-medium text-slate-700';
  const toggleRow = 'flex min-h-12 cursor-pointer items-center justify-between gap-4 py-2 text-sm font-medium text-slate-700';

  return (
    <div className="mx-auto max-w-[960px] pb-6 sm:px-2 sm:pt-3">
      <h2 className="mb-2 px-1 text-2xl font-semibold tracking-tight text-slate-900">App settings</h2>
      <SettingsNavigation />
      <div className="mt-5 space-y-6">
        <WordAudioSettings settings={data?.settings} />

        <SettingsSection id="lesson-authoring" title="Lesson authoring"
          description="Set the length of each lesson text and choose where new texts split into recording units."
          footer={
            <SettingsSectionSave
              label="Save lesson authoring"
              values={{ maxLessonTextCharacters: textLimit, lessonSplitPunctuation: punctuation }}
              changes={{
                ...(textLimit !== savedLimit && { maxLessonTextCharacters: textLimit }),
                ...(punctuation !== savedPunctuation && { lessonSplitPunctuation: punctuation }),
              }}
              onSaved={clearSavedDraft}
              disabled={!validTextLimit}
            />
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <label htmlFor="lesson-text-limit" className="text-sm font-medium text-slate-700">Maximum characters per lesson text</label>
              <p id="lesson-text-limit-help" className={`mt-1 text-xs ${validTextLimit ? 'text-slate-500' : 'text-rose-700'}`}>
                Enter a whole number from 1 to {MAX_LESSON_TEXT_LIMIT.toLocaleString()}.
              </p>
            </div>
            <Input id="lesson-text-limit" type="number" min={1} max={MAX_LESSON_TEXT_LIMIT} step={1} className="max-w-40"
              value={Number.isFinite(textLimit) ? textLimit : ''}
              aria-describedby="lesson-text-limit-help" aria-invalid={!validTextLimit}
              onChange={event => update({ maxLessonTextCharacters: event.target.valueAsNumber })} />
          </div>
          <fieldset aria-describedby="lesson-break-help" className="min-w-0">
            <legend className="text-sm font-medium text-slate-700">Automatic breaks for new lesson texts</legend>
            <div className="my-2 grid grid-cols-2 gap-2 lg:grid-cols-4">
              {BREAK_MARKS.map(([mark, label]) => (
                <label key={mark} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-2 text-sm font-medium text-slate-700 has-[:checked]:border-brand-100 has-[:checked]:bg-brand-50 has-[:checked]:text-brand-900 has-[:disabled]:cursor-default sm:px-3">
                  <Checkbox checked={mark === '.' || punctuation.includes(mark)} disabled={mark === '.'}
                    onChange={event => {
                      const lessonSplitPunctuation = [...DEFAULT_LESSON_SPLIT_PUNCTUATION]
                        .filter(char => char === '.' || (char === mark ? event.target.checked : punctuation.includes(char)))
                        .join('');
                      update({ lessonSplitPunctuation });
                    }} />
                  {label}
                  <span className="ml-auto font-mono text-lg font-bold">{mark}</span>
                </label>
              ))}
            </div>
            <p id="lesson-break-help" className="text-xs leading-relaxed text-slate-600">
              Sentence endings always split. For an existing text, choose “Preview automatic breaks” in the editor, then save the changes.
            </p>
          </fieldset>
        </SettingsSection>

        <SettingsSection id="library" title="Library review"
          description="These settings apply to all learners the next time they open the Library."
          footer={<SettingsSectionSave label="Save Library settings" values={library} onSaved={clearSavedDraft} disabled={!validLibrary} />}
        >
          <div>
            <div className="grid gap-4 sm:grid-cols-2">
              {([
                ['libraryRevealDelayMs', 'Translation reveal delay (ms)'],
                ['libraryFadeDurationMs', 'Translation fade duration (ms)'],
              ] as const).map(([key, label]) => (
                <label key={key} className={field}>
                  <span className="block">{label}</span>
                  <Input type="number" min={0} max={10000} step={1} value={Number.isNaN(library[key]) ? '' : library[key]}
                    aria-invalid={!validTiming(library[key])} aria-describedby="library-timing-help"
                    onChange={event => update({ [key]: event.target.valueAsNumber })} />
                </label>
              ))}
            </div>
            <p id="library-timing-help" className="mt-2 text-xs text-slate-500">Use 0 for an immediate reveal or no fade. 1000 ms is one second.</p>
            {!validLibrary && <p role="alert" className="mt-2 text-sm text-rose-700">Enter whole numbers from 0 to 10000 milliseconds.</p>}
          </div>
          <div className="divide-y divide-slate-100">
            {([
              ['libraryPlaySentenceAfterMiss', 'Play the sentence after a wrong answer'],
              ['libraryPlaySentenceOnLongPress', 'Play the sentence when a learner long-presses a word'],
            ] as const).map(([key, label]) => (
              <label key={key} className={toggleRow}>
                {label}
                <Toggle checked={library[key]} onChange={event => update({ [key]: event.target.checked })} />
              </label>
            ))}
          </div>
        </SettingsSection>

        {data?.settings && <ReaderAppearance settings={data.settings} />}

        <SettingsSection id="reading-modes" title="Reading modes"
          description="Choose which modes learners can use, how they appear and how often words repeat."
          footer={
            <SettingsSectionSave
              label="Save reading modes"
              disabled={!validWordCount}
              values={{
                readingModes: (form.readingModes ?? DEFAULT_READING_MODES).map(mode => ({
                  ...mode,
                  displayName: mode.displayName.trim(),
                  ...(mode.id !== READ_MODE_ID && effectTypes.data && { unknownWordEffectTypeId: unknownWordEffectId(mode) }),
                })),
              }}
              onSaved={clearSavedDraft}
            />
          }
        >
          {effectTypes.isError && (
            <p role="alert" className="text-sm text-rose-700">
              Unable to load effect types.{' '}
              <button type="button" onClick={() => void effectTypes.refetch()} className="underline">Try again</button>
            </p>
          )}
          <div className="divide-y divide-slate-200">
            {readingModes.map(mode => (
              <div key={mode.id} role="group" aria-label={mode.displayName || mode.id}
                className="grid grid-cols-1 gap-4 py-5 first:pt-0 last:pb-0 lg:grid-cols-2">
                <div className="flex flex-wrap items-center justify-between gap-x-3 lg:col-span-2">
                  <h4 className="break-words text-sm font-semibold text-slate-900">
                    {DEFAULT_READING_MODES.find(item => item.id === mode.id)?.displayName}
                  </h4>
                  <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
                    Enabled
                    <Toggle checked={mode.enabled} onChange={event => updateMode(mode.id, { enabled: event.target.checked })} />
                  </label>
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-3">
                  <label className={field}>
                    <span className="block">Display name</span>
                    <Input value={mode.displayName} maxLength={40} onChange={event => updateMode(mode.id, { displayName: event.target.value })} />
                  </label>
                  <label className={field}>
                    <span className="block">Order</span>
                    <Input type="number" min={0} max={20} value={mode.order}
                      onChange={event => updateMode(mode.id, { order: Number(event.target.value) })} />
                  </label>
                </div>
                {mode.id !== READ_MODE_ID && (
                  <label className={field}>
                    <span className="block">Unknown-word effect</span>
                    <Select aria-label={`Unknown-word effect for ${mode.displayName || mode.id}`}
                      value={effectTypes.data ? unknownWordEffectId(mode) : ''} disabled={!effectTypes.data}
                      onChange={event => updateMode(mode.id, { unknownWordEffectTypeId: event.target.value })}>
                      {!effectTypes.data && <option value="">{effectTypes.isError ? 'Effect types unavailable' : 'Loading effect types…'}</option>}
                      {effectTypes.data?.effectTypes.map(effect => <option key={effect.id} value={effect.id}>{effect.name}</option>)}
                    </Select>
                  </label>
                )}
                {mode.id === DEEP_LEARNING_MODE_ID && (
                  <>
                    <label className={field}>
                      <span className="block">Unknown word repetitions</span>
                      <Input type="number" min={1} max={20} value={mode.unknownWordRepetitions ?? ''}
                        aria-invalid={!validWordCount} aria-describedby={!validWordCount ? 'word-count-error' : undefined}
                        onChange={event => updateMode(mode.id, {
                          unknownWordRepetitions: event.target.value === '' ? undefined : event.target.valueAsNumber,
                        })} />
                      {!validWordCount && <span id="word-count-error" role="alert" className="block text-xs text-rose-700">
                        Enter a whole number from 1 to 20.
                      </span>}
                    </label>
                    <label className={field}>
                      <span className="block">Playback order</span>
                      <Select value={mode.playbackOrder ?? 'word_practice_first'}
                        onChange={event => updateMode(mode.id, {
                          playbackOrder: event.target.value === 'sentence_first' ? 'sentence_first' : 'word_practice_first',
                        })}>
                        <option value="word_practice_first">Word practice first</option>
                        <option value="sentence_first">Sentence first</option>
                      </Select>
                    </label>
                    <label className={field}>
                      <span className="block">Minimum unknown words for replay</span>
                      <Input type="number" min={1} max={20} value={mode.repeatSentenceWhenUnknownCountAtLeast ?? 2}
                        onChange={event => updateMode(mode.id, { repeatSentenceWhenUnknownCountAtLeast: Number(event.target.value) })} />
                    </label>
                    <label className={field}>
                      <span className="block">Sentence repetitions</span>
                      <Input type="number" min={1} max={20} value={mode.sentenceRepetitions ?? 2}
                        onChange={event => updateMode(mode.id, { sentenceRepetitions: Number(event.target.value) })} />
                    </label>
                    <label className={`${toggleRow} lg:col-span-2`}>
                      Repeat the sentence after word practice
                      <Toggle checked={mode.repeatSentenceAfterWordPractice ?? true}
                        onChange={event => updateMode(mode.id, { repeatSentenceAfterWordPractice: event.target.checked })} />
                    </label>
                  </>
                )}
              </div>
            ))}
          </div>
        </SettingsSection>

        <SettingsSection id="timing" title="Word repetition timing"
          description="Deep Learning uses this pause between unknown-word repeats when learners reopen the lesson."
          footer={<SettingsSectionSave label="Save word repetition timing" values={{ wordRepetitionPauseMs: pauseMs }}
            onSaved={clearSavedDraft} disabled={!validPause} />}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <label className="text-sm font-medium text-slate-700" htmlFor="repetition-pause">Pause between repeated words (milliseconds)</label>
              <p id="repetition-pause-help" className="mt-1 text-xs text-slate-500">Set to 0 to repeat without a pause.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Input id="repetition-pause" type="number" min={0} max={3000} step={50} className="max-w-28"
                aria-describedby="repetition-pause-help" aria-invalid={!validPause} value={Number.isFinite(pauseMs) ? pauseMs : ''}
                onChange={event => update({ wordRepetitionPauseMs: event.target.valueAsNumber })} />
              <span className="text-sm tabular-nums text-slate-500">{validPause ? `${(pauseMs / 1000).toFixed(2)} s` : 'Enter 0–3000 ms'}</span>
              <button type="button" className="min-h-10 text-sm font-medium text-brand-600 hover:underline"
                onClick={() => update({ wordRepetitionPauseMs: 400 })}>Use 400 ms</button>
            </div>
          </div>
          {!validPause && <p role="alert" className="text-sm text-rose-700">Enter a whole number from 0 to 3000 milliseconds.</p>}
        </SettingsSection>

        <SettingsSection id="app-updates" title="App update policy"
          description="Android compares the installed native build number with these values."
          footer={
            <SettingsSectionSave label="Save app update policy"
              values={{
                updatePolicyEnabled: form.updatePolicyEnabled ?? false,
                latestAndroidBuildNumber: form.latestAndroidBuildNumber ?? 0,
                minAndroidBuildNumber: form.minAndroidBuildNumber ?? 0,
                androidStoreUrl: form.androidStoreUrl ?? '',
                updateMessage: form.updateMessage?.trim() || 'A newer app version is available.',
              }}
              onSaved={clearSavedDraft}
            />
          }
        >
          <label className={toggleRow}>
            Enable update prompts
            <Toggle checked={form.updatePolicyEnabled ?? false}
              onChange={event => update({ updatePolicyEnabled: event.target.checked })} />
          </label>
          <div className="grid grid-cols-2 gap-4">
            {([['latestAndroidBuildNumber', 'Latest build'], ['minAndroidBuildNumber', 'Minimum build']] as const)
              .map(([key, label]) => (
                <label className={field} key={key}>
                  <span className="block">{label}</span>
                  <Input type="number" min={0} value={form[key] ?? 0} onChange={event => update({ [key]: Number(event.target.value) })} />
                </label>
              ))}
          </div>
          <label className={field}>
            <span className="block">Play Store URL</span>
            <Input type="url" value={form.androidStoreUrl ?? ''} onChange={event => update({ androidStoreUrl: event.target.value })} />
          </label>
          <label className={field}>
            <span className="block">Update message</span>
            <Textarea rows={3} maxLength={240} value={form.updateMessage ?? 'A newer app version is available.'}
              onChange={event => update({ updateMessage: event.target.value })} />
          </label>
        </SettingsSection>
      </div>
    </div>
  );
}
