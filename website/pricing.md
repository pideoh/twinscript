---
title: Pricing and usage
description: What Twinscript costs on Gemini's free and paid tiers, per feature, and how the app shows what was used and an estimate of its cost.
---

# Pricing

The free tier runs the transcription and translation models, with rate limits. On the paid tier (a key linked to
Google Cloud billing), what you send is not used for training, and the prices are:

| What | Price |
| --- | --- |
| Transcription | about $0.005 per minute for the audio, plus the recognized text: about $0.004 per minute at an ordinary pace, nothing for silence. Together about $0.54 per hour |
| Translation | a small token fee per request. A sentence translated into several languages takes one request per language: every sentence with a third language, and speech in a language you did not select when it goes into all of them. Nothing with "Do not translate" |
| Transcription of a recording, with speakers (`gemini-3.5-transcribe`) | $2.00 per 1M input tokens (about $0.003 per minute of audio) and $12.00 per 1M output tokens for the transcript with word times. The audio sent is somewhat longer than the recording: each part after the first starts with clips of the known speakers, and parts of a long recording overlap by a minute. Where the answer for a part stops early or loses its speakers, the rest is sent again from there, and a part with no speakers at all is asked once more: at most three more requests in a row |
| Rebuilding from the recording | the transcription of the recording, plus a translation request for every line (one per target language where a line has several, none with "Do not translate"), and a request of the translation model for each piece of text that came back with too little punctuation (up to two more for a piece the model leaves without punctuation) |
| Importing an audio file | the same as rebuilding a transcript, for the length of the file |
| Summaries and questions | the translation model's token fee; one request each, its input mostly the session's transcript, so a long meeting costs more per question than a short one |

These are the prices at the time of writing; Google's [pricing page](https://ai.google.dev/gemini-api/docs/pricing) has the current ones.

## Usage and cost

The graph button in the header opens what was used and an estimate of its cost in US dollars: for the session on
screen (listening time, translation, summary, recording and question requests and their tokens), totals for today,
this month, last month and everything recorded, and each saved session.

- Listening time is counted while the transcription is connected. The service does not report the tokens of the live
  transcription, so its text is estimated from the characters recognized; for sessions from before this was counted,
  from the time alone. Translations, summaries, recordings and
  questions are counted by the tokens the API reports for each request. A rebuilt transcript is counted as transcription of recordings (the pass
  over the recording) and translation (its lines, and the punctuation put in), also when it is cancelled or fails after requests were made; so is an
  imported audio file, on its new session (in the daily totals only, when the import is cancelled or fails). A session without a usage record shows "Not recorded".
- The totals are kept in the app per day (the last 400 days) and stay when a session is deleted. The demo (`?mock=1`)
  shows made-up usage for its sessions and never adds it to the totals.
- The trash button on a session's row deletes its usage records, which also takes its amounts out of the totals;
  "Delete all usage records" empties the totals and every session's records. Both ask first. Only the records in the
  app are deleted: what Google has billed is not affected.
- Amounts are estimates at the paid-tier prices listed in the app, with the date they were taken. With a free key
  nothing is charged. Google's billing is what counts.
- The prices can be changed in Settings → Prices for estimates, for example when they change or when you use another
  translation model, which has no price until you add one. "Reset to defaults" brings back the listed prices.
