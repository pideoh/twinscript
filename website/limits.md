---
title: Limitations
description: What Twinscript does not do, or does only in part, during and after a meeting.
---

# Limitations

- Speaker labels, rebuilding the transcript and questions work only after a session, not while listening. Answers
  come from the transcript, so what was misheard is answered as heard; check a cited line when it matters.
- A rebuilt transcript is only as good as the recording: speech that was not recorded (recording turned off, a part
  that cannot be decoded) is missing from it. Its translations use the setting for other languages as it is when the
  rebuild starts.
- After a transcript is rebuilt or restored, a time cited in an earlier answer may no longer point at the same line.
- An imported audio file is transcribed after the fact: there are no live captions for it. Files longer than 2 hours
  or larger than 2000 MB are refused. A file is read and decoded a piece at a time; a two-hour import needs about
  1.3 GB of memory. Files in Vorbis are decoded whole, which takes several gigabytes for an hour of stereo audio, so
  they are limited to 1 hour and 500 MB. The original file is not kept: the recording is the converted 16 kHz mono audio.
- A transcription session lasts at most 10 minutes, so the app switches to a new connection in the background, at a pause in speech.
- When the free tier hits its rate limit, translation of sentences in progress pauses for a minute; finished sentences are still translated.
- With a third language, the language of a sentence is told from its writing system. Languages that share it with
  another selected one (such as English and French, or Simplified and Traditional Chinese) are told apart by the
  translation model, which takes one more request for such a sentence. A language that is not selected but is written
  like a selected one (French when only English uses the Latin alphabet) is taken for that one.
- In the desktop app on Windows, translations are not read aloud while PC audio is captured ([why](./during-a-meeting#reading-translations-aloud)).
- Downloaded recordings (WebM) carry no duration information, so some other players cannot seek in them. The app's
  own player can.
