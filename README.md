# Languages admin

Create a lesson with one or more texts. Save the source, review sentence breaks and prepare sentence audio, select words or phrases, add Armenian translations, prepare word audio, then publish. Each sentence has a separate recording. Full-text playback joins them in order. Publication makes the lesson available immediately in the learning app and requires prepared audio.

`NEXT_PUBLIC_API_BASE_URL` selects the API. Provider credentials belong only on the server. Use `npm test`, `npm run lint`, `npm run build`, and `npx tsc --noEmit` to verify changes. See [the backend authoring contract](../backend/AUDIO_AUTHORING.md).

## Lesson authoring defaults

Under **Settings → Lesson authoring**, choose whether new lesson texts split at commas, colons and semicolons as well as sentence endings. For an existing text, use **Preview automatic breaks** in the editor, review the changes and save the breaks explicitly.

Under **Settings → Word & phrase audio**, choose the method for missing clips across lessons. Saving this setting keeps existing clips and sentence narration unchanged.

| Method | How it works | ElevenLabs speech credits |
| --- | --- | --- |
| Cut from text | Extract each occurrence from the lesson recording using timestamps. | None |
| Sentence voice | Record each missing occurrence separately with the narrator. | One speech request per missing occurrence |
| Selected voice | Pick an available ElevenLabs voice for new vocabulary recordings. | One speech request per missing occurrence |

In **Selected voice**, search by name, style or voice ID. Choosing a result plays “Hello world”. The first sample for each voice is saved privately on the server. Type a word or sentence of up to 5,000 characters and choose **Generate & play** to hear that text. **Generate again** requests another paid take for custom text. **Replay** plays the last take without spending credits. Only **Save word audio settings** changes the default.

The lesson editor shows the plan before generation. To change one clip, choose **Regenerate** next to the word or phrase. Adjust the cut or create a paid **ElevenLabs** preview. When the configured voice differs from the narrator, both are available in the preview menu. Choose **Use this clip** to save the preview and publish the lesson to update learner audio.

Apply backend migrations `20261230150000_lesson_split_punctuation` and `20261230160000_vocabulary_audio_mode` and run the audio worker.

## Vocabulary workspace

The **Sentence audio** section supports **Split at cursor**, **Join next**, individual listening and explicit single-sentence regeneration. Matching recordings are reused when neighboring sentences change. Same-source audio regeneration preserves matching learning selections and translations. Apply backend migration `20261110100000_sentence_audio` before using these controls. See [the 10–11 November session notes](docs/session-2026-11-11.md) for the related settings fixes and verification.

Deploy the matching backend and run its migrations before rolling out the admin update. When a text edit would lose a saved selection, the editor shows the affected words and keeps your draft for review. If you intend to delete an entry, copy your pending text, discard those edits, then choose **Remove** and confirm the entry. Apply the text change again.

Use **Export saved CSV** to download the selected words and phrases with their Armenian translations and one-based starting positions. The position keeps repeated words separate when you import them into the same text. Audio stays on the server. **Restore missing words** looks for matching selections in an earlier saved version with more entries. It recovers available translations and clips, skips explicit removals and leaves current entries untouched. Review the results before publishing.

Use **Import words & translations** to paste two spreadsheet columns, `word → Armenian translation` pairs, or a UTF-8 CSV with `word,translation` columns (optional header). The preview matches whole words and consecutive phrases in the current text, ignoring case and whitespace differences. Every repeated occurrence has its own checkbox and sentence context. The preview leaves replacements unchecked and reports unmatched rows and overlapping selections. One request applies the checked entries together. If another edit changes the draft, refresh the preview.

For manual phrases, choose **Select a phrase**, click its first and last words in one sentence, then **Add phrase**. Remove overlapping selected words first. A phrase has one translation and one saved recording. The selected audio method applies to the whole phrase. To change a saved range, explicitly remove the old selection first. Previously published lessons remain immutable.

Lesson details, individual texts, and completed vocabulary entries can collapse. Search words or Armenian translations, or show only entries missing translations. Filtering and collapsing preserve unsaved translation drafts and keep publication blocked until they are saved.

The matching backend branch requires migration `20261017090000_vocabulary_phrase_ranges` before these features are used. Existing single-word selections and the schema-version-2 learner API remain supported.

## Shared vocabulary library

Open **Vocabulary** in the desktop navigation, or **More → Vocabulary library** on a phone. Search English words/phrases or Armenian meanings, listen to saved recordings, and expand **Used in … lessons** for source sentences and lesson links. Earlier publication examples are labeled.

Publishing indexes the existing clip files automatically, without generating or copying audio. Meanings are grouped by the saved Armenian translation; different meanings and voices remain separate. **Use for vocabulary practice** makes a recording the preferred clip for that meaning and voice in the learner's standalone vocabulary screen. **Use each lesson’s recording** restores contextual clips. These choices take effect when the learner refreshes their vocabulary list; full lesson playback and pinned lesson publications are unchanged. Unavailable preferred recordings fall back to the lesson clip.

Apply backend migration `20261017140000_shared_vocabulary_library`, then run the documented backend backfill to include already published lessons. The backfill references existing assets and makes no speech-provider calls.

The legacy shared-recording workflow requires migrations `20261018090000_vocabulary_audio_job_kind` and `20261018100000_standalone_vocabulary_audio`, plus the backend audio worker. New vocabulary generation follows the lesson authoring defaults above.
