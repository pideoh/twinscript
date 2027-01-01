---
title: After a meeting
description: Sessions and downloads, playing a recording, summaries, questions about a meeting, speaker labels, correcting a line, rebuilding a transcript, and making a session from an audio file.
---

# After a meeting

- The list on the left holds your sessions: create, switch, rename, delete.
- Transcripts and translations are saved automatically and are still there after you close the app.
- The audio is recorded and saved too (can be turned off in settings; about 15 MB per hour).
- The download button exports the transcript with a timeline (text / Markdown table / CSV / SRT subtitles; source and
  translation, source only, or translation only) and the recordings.

Here a recorded session is open, with the speakers' names on its lines and its actions in the header (Speakers, Label
speakers, Rebuild transcript, Download), and the player of its recording at the bottom of the Transcript tab:

![A recorded session between two people: earlier sessions in the list on the left, each line with its time, its speaker's name, the text and its translation, in the header Speakers, Label speakers, Rebuild transcript and Download, and under the transcript the player of the recording](/img/recorded-session.png)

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

- Answers are written by the translation model from the session's transcript (with speaker names once the speakers are
  labeled), its summaries and the earlier questions and answers. When the meeting does not contain the answer, the
  answer says so instead of filling the gap. It is written in the language of the question.
- An answer gives the time of each line it relies on, such as [00:12:34]. Each time that is in the transcript is a
  link: it opens the Transcript tab at that line and marks it for a moment.
- Questions and answers are saved with the session and deleted with it; each one can be deleted on its own. A question
  that was stopped or failed is not saved and stays in the field to ask again.
- A transcript too long to send whole is sent without its translations and, if it is still too long, shortened in the
  middle; the answer then carries a note that it is based on only part of the meeting. An answer that reaches the
  length limit of an answer carries a note that it was cut short. The limits are on the [Limitations](./limits) page.

## Speaker labels

After a session, "Label speakers" (in the header, next to the session's name) tells the speakers apart from the
session's recording and labels each line of the transcript with its speaker: "Speaker 1", "Speaker 2", … in the order
they first speak. Only sessions with a recording can be labeled.

- The recording is uploaded to Google's Gemini API for this (`gemini-3.5-transcribe`) and deleted there as soon as it
  has been analyzed, also when the analysis fails or is cancelled (a file whose upload was interrupted is removed by
  Google on its own after two days). The app explains this and asks once before the first use.
- Progress is shown per step (preparing the audio, uploading, analyzing part 1 of n) and it can be cancelled.
- "Speakers" opens the names: a name applies to every line of that speaker in the session. A speaker can also be
  merged into another there: all its lines move to that speaker. Activating the name on a line opens the same editor,
  where that line's speaker can be corrected (or set to none).
- The line's choices end with "Add a speaker…", which asks for a name and gives the line to the new speaker. A speaker
  added this way is listed, renamed, summarized and downloaded like the others, and can be chosen for other lines.
- "Choose a range from here" changes many lines at once: a bar above the transcript asks for the last line of the
  range, which is chosen by activating its speaker (before or after the first one). The lines between are marked and
  the same choices open for all of them. Escape or the bar's Cancel ends the choice.
- A speaker left with no lines is removed from the list.
- A session that has not been labeled, or has no recording, can get speakers by hand too: "Speakers" then shows the
  speaker space on each line, where the first speaker is added.
- Summaries made afterwards name who said, decided or will do what; a summary made before the labels is marked
  outdated. Downloads carry the speaker: before the text in `.txt` and `.srt`, in a column of its own in `.md` and
  `.csv`.
- Up to 8 speakers can be told apart; with three or more the result is less reliable, so check the lines.
- A recording longer than 25 minutes is analyzed in parts. Each part starts with short clips of the speakers found so
  far, so that a speaker keeps one label across parts. When that match is not certain, the speakers concerned are left
  without a label in that part rather than guessed, and the editor says so.
- The model's answer for a part can stop before the end of its speech, or give speakers only for its beginning. The
  answer is then used as far as it goes, and the rest of the recording is sent again from there. A part that comes
  back with no speakers at all is asked once more with a different cut; if it still has none, its words are kept
  without a speaker. At most three such requests are made in a row before a part is taken as it came. When the service
  cuts an answer off, the part is sent again at half the length, and halved again if needed.
- Labeling again replaces the labels, names and corrections, after asking. Lines given to a speaker you added keep
  that speaker.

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

The transcript made while listening is made fast, and keeps what the live model misheard or missed. After a session
with a recording, "Rebuild transcript" (next to "Label speakers") transcribes the recording again with the model
that transcribes after the fact (`gemini-3.5-transcribe`) and makes the session's lines anew from it: sentence-sized
lines with their times and their speakers, each translated again into the session's languages.

- Where the transcription model returns speech with too little punctuation for its length (judged on pieces of up to
  about 300 characters), that piece is sent to the translation model to put punctuation in. Only
  the punctuation is taken from the answer, and only where the six characters on each side of a mark are the
  transcript's own, unchanged; the words are always kept as they came. An answer that shares less than half its text
  with the transcript is not used.
- The corrections registered under [Terms and corrections](./during-a-meeting#terms-and-corrections) (`wrong => right`)
  are applied to the new lines before they are translated. The same goes for a session made from an audio file.
- Before it starts, the app says what changes: the wording, number and times of the lines; every line is translated
  again; speakers are labeled again; summaries and answers made earlier are marked as made from an earlier
  transcript; it costs one more pass over the recording and the translations, and more where an answer for a part of
  the recording stops early and the rest is sent again; the recording is uploaded for it.
- The recording is sent in parts and deleted from the Gemini API after each analysis, as for speaker labels; agreeing
  here also covers speaker labels, and the reverse.
- Progress is shown (uploading and transcribing part 1 of n, adding punctuation where it is missing, then the lines
  translated so far) and it can be
  cancelled. Meanwhile the rest of the session can be read, but its speakers cannot be edited and listening to it
  cannot be started. A cancelled or failed rebuild leaves the session as it was.
- The new lines replace the old ones all at once, when they and their translations are ready. A line whose translation
  failed shows its error, as while listening.
- Speaker names you gave are kept for a speaker who can be matched with certainty to one of the earlier lines'
  speakers; otherwise the default name is shown. Speakers you added are not carried over; the confirmation says so.
- Lines you corrected are not carried over; the confirmation says how many there are. Corrections to the original
  transcript are kept with it and come back when you restore it. Those made to a rebuilt transcript are lost when it
  is rebuilt again or the original is restored.
- The transcript made while listening (or, for an imported audio file, the one made on import) is kept, with its
  translations and speakers. "Restore the original transcript" puts it back and drops the rebuilt one. Rebuilding a
  rebuilt transcript keeps the original one and replaces only the rebuilt one.
- The session's title, recording and earlier usage stay as they are; what the rebuild used is added.

## Making a session from an audio file

A meeting recorded elsewhere (a recorder, a phone, a download of an online meeting) can be brought in as a session. The
button beside "New session" opens a file picker. The file is transcribed after the fact, as when a transcript is
rebuilt (`gemini-3.5-transcribe`, with speakers), and every line is translated.

- Formats: WAV, MP3, M4A and MP4 (AAC), AAC, FLAC, Ogg and WebM, up to 2 hours and 2000 MB. AIFF and CAF cannot be
  read. Files in Vorbis (some Ogg and WebM files) are decoded whole and can be at most 1 hour and 500 MB.
- The languages are chosen in the dialog: two, and an optional third, or one with "Do not translate" (the lines are
  then not translated), from the same list and with the same rules as in
  the bottom bar, starting from the ones selected there. They apply to this import and the session it makes; the
  languages selected in the bottom bar stay as they are until the new session is shown, which, like any session
  opened, shows its own.
- Before it starts, the app shows the file's name and length, the languages, and what happens: the file is uploaded to
  the Gemini API in parts and each upload is deleted after the analysis; the transcript is made with speakers and every
  line is translated; it costs one pass over the recording with the transcription model and the translation of every
  line, and more where an answer for a part of the recording stops early and the rest is sent again; the audio is kept in the app as the session's recording, converted to 16 kHz mono (the file itself is not
  kept). Agreeing here also covers speaker labels and rebuilding.
- The dialog shows the progress (reading the file, uploading and transcribing part 1 of n, adding punctuation where it
  is missing, the lines translated so far)
  and Cancel stops it. Nothing is added until all of it is done: a cancelled or failed import, or closing the app
  meanwhile, leaves no session and no audio behind. A failure says why (a file that cannot be read, a silent or too
  short file, no speech found, an API error or the rate limit).
- The new session is named after the file and dated when it was imported (a file's own date says when it was last
  copied or converted rather than when the meeting took place); its length is the file's. Its recording is the audio
  converted to a 16 kHz mono WAV (about 115 MB an hour): it can be downloaded, its speakers labeled again and its
  transcript rebuilt like any other session's.
- Lines whose translation failed show their error, as while listening.
- Not offered while listening.
