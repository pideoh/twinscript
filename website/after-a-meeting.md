---
title: After a meeting
description: Sessions and downloads, playing a recording, summaries, questions about a meeting, speakers, correcting a line, rebuilding from the recording, and making a session from an audio file.
---

# After a meeting

- The list on the left holds your sessions: create, switch, rename, delete.
- Transcripts and translations are saved automatically and are still there after you close the app.
- The audio is recorded and saved too (can be turned off in settings; about 15 MB per hour).
- The download button exports the transcript with a timeline (text / Markdown table / CSV / SRT subtitles; source and
  translation, source only, or translation only) and the recordings.

Here a recorded session is open, with the speakers' names on its lines and its actions in the header (Speakers, Rebuild
from recording, Download), and the player of its recording at the bottom of the Transcript tab:

![A recorded session between two people: earlier sessions in the list on the left, each line with its time, its speaker's name, the text and its translation, in the header Speakers, Rebuild from recording and Download, and under the transcript the player of the recording](/img/recorded-session.png)

## Playing a recording

A session with a recording has a player at the bottom of the Transcript tab: play and pause, the time played and the
length, a seek bar, and the speed (0.75× to 2×). While it plays, the line being spoken is marked and kept in view; if
you scroll the transcript yourself, it stays where you put it until you press play or a line's time again. The time at
the left of each line plays the recording from a moment before that line, so that its first words are heard. A session that was stopped and started again plays its recordings
one after another, without the pauses between them. The player is not shown while listening, and the recording is
played from your computer: nothing is sent anywhere.

## Summaries

The Summary tab, next to the Transcript tab, summarizes a finished session with a template: quick summary, executive
summary, meeting minutes, action items, customer meeting, sales call (BANT), 1:1, stand-up, seminar / lecture notes, or
your own. You choose the length and the language it is written in. Seminar / lecture notes are for a recorded talk:
rather than a short summary, they give the outline with times and, topic by topic, the claims, reasons, figures,
examples and terms as the speaker gave them. Here it shows a quick summary:

![The Summary tab with a quick summary of a meeting: overview, key points, decisions and action items](/img/summary.png)

Every summary is kept with the session, so you can switch between them, copy one as Markdown or download it as `.md`.
A summary of only part of a long transcript, or one that reached the length limit of an answer, carries a note that
says so.
Your own templates are written under "Summary templates" in the settings, and export to and import from a JSON file.

## Questions about a meeting

After a session, the Questions tab (next to Summary) answers questions about it: what was decided, who will do what,
what a number was. Type a question and press Enter (Shift+Enter for a new line); the answer is written as it arrives
and can be stopped. Here it has answered two questions:

![The Questions tab with two questions about a meeting, each answer citing the times of the lines it relies on as links](/img/questions.png)

- Answers are written by the translation model from the session's transcript (with the names of the speakers, where it has
  them), its summaries and the earlier questions and answers. When the meeting does not contain the answer, the
  answer says so instead of filling the gap. It is written in the language of the question.
- An answer gives the time of each line it relies on, such as [00:12:34]. Each time that is in the transcript is a
  link: it opens the Transcript tab at that line and marks it for a moment.
- Questions and answers are saved with the session and deleted with it; each one can be deleted on its own. A question
  that was stopped or failed is not saved and stays in the field to ask again.
- A transcript too long to send whole is sent without its translations and, if it is still too long, shortened in the
  middle; the answer then carries a note that it is based on only part of the meeting. An answer that reaches the
  length limit of an answer carries a note that it was cut short. The limits are on the [Limitations](./limits) page.

## Speakers

A transcript made from a recording has the speaker on each line: "Speaker 1", "Speaker 2", … in the order they first
speak. That is the case for a session you [rebuild from its recording](#rebuilding-the-transcript-from-the-recording)
and for one made from an audio file. While listening, speakers are not told apart.

- "Speakers" opens the names: a name applies to every line of that speaker in the session. A speaker can also be
  merged into another there: all its lines move to that speaker. Activating the name on a line opens the same editor,
  where that line's speaker can be corrected (or set to none).
- The line's choices end with "Add a speaker…", which asks for a name and gives the line to the new speaker. A speaker
  added this way is listed, renamed, summarized and downloaded like the others, and can be chosen for other lines.
- "Choose a range from here" changes many lines at once: a bar above the transcript asks for the last line of the
  range, which is chosen by activating its speaker (before or after the first one). The lines between are marked and
  the same choices open for all of them. Escape or the bar's Cancel ends the choice.
- A speaker left with no lines is removed from the list.
- A session whose speakers were not told apart, or that has no recording, can get speakers by hand too: "Speakers" then shows the
  speaker space on each line, where the first speaker is added.
- Summaries made afterwards name who said, decided or will do what; a summary made before is marked
  outdated. Downloads carry the speaker: before the text in `.txt` and `.srt`, in a column of its own in `.md` and
  `.csv`.

## Correcting a line

When a name, a term or a number was misheard, correct the text of its line after you stop listening: point at the
line and press the pencil at the end of its text, change it, and press Enter or "Save and translate again".

- The line is translated again. Until the new translation arrives it has none, and if the translation fails it shows
  the error; save the line again to ask again. In a session without translation the text is only saved.
- A corrected line is marked "corrected". The text that was recognized is kept with it: open the line again and
  choose "Use the recognized text" to go back.
- Summaries, answers and downloads made from then on use the corrected text; downloads do not carry the mark.
  Summaries and answers made earlier stay as they are and are marked as made before the transcript changed.
- Rebuilding the transcript does not carry corrections over (see below).
- Lines cannot be corrected while listening, and a translation cannot be corrected on its own.

## Rebuilding the transcript from the recording

The transcript made while listening is written fast: it keeps what was misheard and does not say who spoke. After a
session with a recording, "Rebuild from recording" (in the header) transcribes the whole recording again and makes the
lines anew, with their times, their speakers and their translations. The app first shows what will change and asks.

What is made anew:

- **Lines**: their wording, number and times. Your [corrections](./during-a-meeting#terms-and-corrections)
  (`wrong => right`) are applied before the lines are translated.
- **Speakers**: up to 8 can be told apart; with three or more, check the lines. Where a speaker cannot be told with
  certainty, the lines are left without one and the app says so.
- **Names** you gave are kept where the speaker can be matched with certainty; otherwise the default name is shown.

What is not carried over:

- Lines you corrected, speakers you added, and speakers you chose for a line.

What stays:

- The original transcript, with its translations, speakers and corrections. "Restore the original transcript" puts it
  back and drops the rebuilt one. Rebuilding again replaces only the rebuilt one.
- Lines from a stretch without a recording (recording was turned off for a while).
- Summaries and answers made earlier. They are marked as made from an earlier transcript.

It takes one more pass over the recording and a translation of every line ([prices](./pricing)). You can cancel it, and
a cancelled or failed rebuild leaves the session as it was. Meanwhile the rest of the session can be read, but its
speakers cannot be edited and listening to it cannot be started. The recording is sent to Google's Gemini API in parts,
and each part is deleted there as soon as it has been analyzed.

## Making a session from an audio file

A meeting recorded elsewhere (a recorder, a phone, a download of an online meeting) can be brought in as a session. The
button beside "New session" opens a file picker. The file is transcribed with its speakers, as in a rebuild, and every
line is translated.

- Formats: WAV, MP3, M4A and MP4 (AAC), AAC, FLAC, Ogg and WebM, up to 2 hours and 2000 MB. Vorbis (some Ogg and WebM
  files) up to 1 hour and 500 MB. AIFF and CAF cannot be read.
- Choose the languages in the dialog: two, three, or one with "Do not translate". They apply to this session only.
- The dialog shows the progress, and Cancel stops it. Nothing is added until all of it is done.
- The session is named after the file and dated when it was imported. Its recording is the audio converted to 16 kHz
  mono (about 115 MB an hour); the original file is not kept.
- It is sent and deleted like a recording, and costs the same as rebuilding a transcript of that length.
- Not offered while listening.
