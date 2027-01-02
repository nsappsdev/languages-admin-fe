# Lezoo admin

The Next.js admin manages lessons, audio, vocabulary, learner summaries and global app settings. Start with the [lesson editor guide](docs/sentence-first-authoring.md) for a complete edit and publication walkthrough.

## Run locally

Use Node 22 and npm. Start the [backend](https://github.com/nsappsdev/languages-be/blob/main/README.md) with a migrated local database. For a new database, use its local seed instructions to create an admin account.

```sh
npm ci
test -f .env || cp .env.example .env
npm run dev
```

Open [localhost:3000](http://localhost:3000) and sign in with the backend admin email and password. The default `NEXT_PUBLIC_API_BASE_URL` is `http://localhost:4000/api`. Leave `NEXT_BASE_PATH` empty locally. For a deployment under `/admin`, configure the base path and public API URL before building. Keep provider credentials on the backend.

If login fails, check [API health](http://localhost:4000/health), the URL including `/api`, and the backend’s `ALLOWED_ORIGINS` entry for the exact browser origin. Restart Next.js after changing the environment.

## Where to work

| Area | Purpose |
| --- | --- |
| Dashboard | Review published and draft lesson counts and recent publication information. |
| Lessons | Create and reorder texts, review breaks, edit explanations, prepare audio and publish the whole lesson. |
| Vocabulary | Inspect contextual recordings and choose preferred clips for Library practice. |
| Learners | Open the progress summary. It counts legacy vocabulary entries and progress events. New reader word states and reading positions are stored separately. |
| Effect types | Manage the effects offered in reading mode settings. The mobile app uses built-in fallbacks for unsupported effects. |
| Settings | Save each section independently. Reopen a lesson or Library on mobile to load updated settings. |

## Lesson authoring defaults

Under **Settings → Lesson authoring**, set the per-text character limit (5,000 by default, up to 20,000) and choose punctuation for shorter units. The default includes periods, commas, colons and semicolons alongside natural sentence endings. Each unit must fit the 5,000-character speech request limit. For an existing text, use **Preview automatic breaks** in the editor, review the changes and save the breaks explicitly.

Under **Settings → Word & phrase audio**, choose the method for missing clips across lessons. Saving this setting keeps existing clips and sentence narration unchanged. To prepare missing clips, first complete sentence recordings and timing, and save the Armenian translations.

| Method | How it works | ElevenLabs speech credits |
| --- | --- | --- |
| Cut from text | Extract each occurrence from the lesson recording using timestamps. | None |
| Sentence voice | Record each missing occurrence separately with the narrator. | One speech request per missing occurrence |
| Selected voice | Pick an available ElevenLabs voice for new vocabulary recordings. | One speech request per missing occurrence |

In **Selected voice**, search by name, style or voice ID. Choosing a result plays “Hello world”. The first sample for each voice is saved privately on the server. Type a word or sentence of up to 5,000 characters and choose **Generate & play** to hear that text. **Generate again** requests another paid take for custom text. **Replay** plays the last take without spending credits. Only **Save word audio settings** changes the default.

The lesson editor shows the plan before generation. To change one clip, choose **Regenerate** next to the word or phrase. Adjust the cut or create a paid **ElevenLabs** preview. When the configured voice differs from the narrator, both are available in the preview menu. Choose **Use this clip** to save the preview and publish the lesson to update learner audio.

## Mobile settings

- **Library review** controls the delay and fade for Armenian translations, each from 0 to 10,000 ms. The two sentence playback switches apply independently after a missed word and on long press.
- **Lesson reader appearance** controls English and Armenian fonts, sizes, spacing and line heights inside the reader. Upload fonts in the font library.
- **Reading modes** controls names, order, availability, effects, practice order, repetitions and the minimum number of unknown words needed for a sentence replay. **Word repetition timing** sets the gap from 0 to 3,000 ms.
- **App update policy** uses separate latest and minimum supported native build numbers for Android and iOS. Use the platform build number here, even when the displayed version is a dotted string such as `1.0.52`.

## Vocabulary workspace

Save the text before selecting words. Import and manual translation work before narration. Each saved word or phrase has its own position in the text. A new recording of that sentence keeps matching saved vocabulary clips. Use **Regenerate** beside a word to change that clip deliberately.

Deploy the matching backend and run its migrations before rolling out the admin update. When a text edit would lose a saved selection, the editor shows the affected words and keeps your draft for review. If you intend to delete an entry, copy your pending text, discard those edits, then choose **Remove** and confirm **Remove entry**. Apply the text change again.

Use **Export saved CSV** to download the selected words and phrases with their Armenian translations and one-based starting positions. The position keeps repeated words separate when you import them into the same text. Audio stays on the server. **Restore missing words** looks for matching selections in an earlier saved version with more entries. It recovers available translations and clips, skips explicit removals and leaves current entries untouched. Review the results before publishing.

Use **Import words & translations** to paste two spreadsheet columns, `word → Armenian translation` pairs, or a UTF-8 CSV with `word,translation` columns (optional header). The preview matches whole words and consecutive phrases in the current text, ignoring case and whitespace differences. Every repeated occurrence has its own checkbox and sentence context. The preview leaves replacements unchecked and reports unmatched rows and overlapping selections. One request applies the checked entries together. If another edit changes the draft, refresh the preview.

For manual phrases, choose **Select a phrase**, click its first and last words in one sentence, then **Add phrase**. Remove overlapping selected words first. A phrase has one translation and one saved recording. The selected audio method applies to the whole phrase. To change a saved range, explicitly remove the old selection first. Previously published lessons remain immutable.

Lesson details, individual texts, and completed vocabulary entries can collapse. Search words or Armenian translations, or show only entries missing translations. Filtering and collapsing preserve unsaved translation drafts and keep publication blocked until they are saved.

Use **Retry loading vocabulary** if the list fails to load. If another editor has saved changes, copy any unsaved work before reloading and compare it with the latest draft.

## Shared vocabulary library

Open **Vocabulary** in the desktop navigation, or **More → Vocabulary library** on a phone. Search English words/phrases or Armenian meanings, listen to saved recordings, and expand **Used in … lessons** for source sentences and lesson links. Earlier publication examples are labeled.

Publishing indexes the existing clip files automatically, without generating or copying audio. Meanings are grouped by the saved Armenian translation; different meanings and voices remain separate. **Use for vocabulary practice** makes a recording the preferred clip for that meaning and voice in the learner's standalone vocabulary screen. **Use each lesson’s recording** restores contextual clips. These choices take effect when the learner refreshes their vocabulary list; full lesson playback and pinned lesson publications are unchanged. Unavailable preferred recordings fall back to the lesson clip.

## Deploy and verify

Deploy the backend with all pending migrations, including `20261230233000_preserve_vocabulary`, before rolling out this editor. Enable its audio worker for generation. The [backend authoring reference](https://github.com/nsappsdev/languages-be/blob/main/AUDIO_AUTHORING.md) covers generation modes, recovery and the optional shared-library backfill.

```sh
npm test
npm run lint
npx tsc --noEmit
npm run build
```

The [lesson editor](components/lesson-text/TextAuthoringPanel.tsx) coordinates the [API hooks](hooks/useTextAuthoring.ts), [publication feedback](components/lesson-text/publicationIssues.ts) and [CSV matching](lib/vocabularyImport.ts). Dated session notes in `docs/` describe earlier releases.
