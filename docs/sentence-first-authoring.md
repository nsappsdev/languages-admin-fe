# Editing and publishing a lesson

## Start with the saved text

1. Open **Lessons** and create or open a lesson. A lesson can have several ordered texts. Save the source before selecting words.
2. In **Sentence audio**, review the units. Place the cursor between words and use **Split at cursor**, or use **Join next**. **Save sentence breaks** saves the plan without starting generation. **Preview automatic breaks** lets you review the current defaults before saving.
3. Edit one unit with **Save sentence**. To delete an entire sentence, edit **Full text**. If that would remove selected vocabulary, the editor will ask you to handle those entries first.
4. Add a sentence explanation if needed. Check **Show to learners when published** and choose **Save explanation**. The small question bubble appears after publication. Intact sentences keep their notes. Copy any notes affected by a split or rewrite before saving.

## Select and translate vocabulary

The saved word map is available even without narration. Select an individual word or use **Select a phrase** and choose the first and last words in the same unit. Avoid overlapping selections. Save the Armenian translation.

**Import words & translations** accepts pasted pairs and UTF-8 CSV files up to 200,000 bytes. A translation can contain up to 2,000 characters. For example, use this CSV for the text “We look up. We look up.”

```csv
word,translation,position
look up,վեր նայել,2
look up,փնտրել,5
```

The optional position counts words from one across the saved text. It identifies the start of the phrase. Without the position column, review each match in context. Existing translation replacements start unchecked. Correct or skip invalid rows and submit the checked matches together. An old preview must be refreshed after a conflicting save.

**Export saved CSV** includes positions and saved translations. Keep a copy before a major rewrite. The CSV contains no recordings. If an older draft is missing selections, try **Restore missing words** and review the recovered entries before publishing. This action requires matching history and skips occupied ranges and recorded removals.

## Prepare and check audio

1. Generate all missing sentences or choose a single unit. **Regenerate** requests another take of an existing recording. Splitting a unit usually leaves two new recordings to prepare. The surrounding units keep their matching takes.
2. If timing is invalid, **Repair timings** uses the saved recording. An uncertain generation result needs a check in the provider history before you request another paid take.
3. In **Word & phrase audio**, review the ready and missing counts. The [word audio setting](../README.md#lesson-authoring-defaults) determines whether missing clips are extracted locally or synthesized individually. Changing the default leaves existing clips intact.
4. If a word includes part of its neighbor, choose **Regenerate** next to the word. Adjust the start or end in 0.1-second steps and preview the cut. Alternatively, preview a new ElevenLabs pronunciation. **Use this clip** applies the chosen recording to the draft. The sentence audio stays unchanged.

## Publish and troubleshoot

Choose **Publish** or **Update published lesson**. Follow the highlighted issues to the affected text, word, explanation or audio control. Every active text must pass. A failed update leaves the previous publication available.

| Symptom | Action |
| --- | --- |
| A split divides a phrase | Move the split outside the phrase or deliberately remove the phrase first. |
| An edit would remove saved vocabulary | Copy the pending text, discard that edit, confirm **Remove** for the intended entry, then reapply the text. |
| Vocabulary fails to load | Use **Retry loading vocabulary**. Avoid reimporting while the saved list is unavailable. |
| Someone else updated the draft | Copy unsaved work, reload the current version and reconcile the edits. |
| A word is missing after an older update | Try recovery, then verify its translation and clip. If no earlier match exists, add it manually. |
| A note is absent on mobile | Check the current unit, visibility and publication, then reopen the lesson. |

**Unpublish** withdraws the lesson and previous reader sessions. Republishing carries matched word choices forward. **Remove from lesson** archives a single text. Deleting a lesson archives the whole lesson and withdraws all publications. There is no lesson undelete control.
