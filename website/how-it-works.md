---
title: How it works
description: The Gemini models Twinscript uses for transcription, translation, summaries, questions and speaker labels, and what the app is built with.
---

# How it works

| Role | Model |
| --- | --- |
| Transcription (streaming, with interim results) | Gemini Live API `gemini-3.5-transcribe-live` |
| Translation (streaming) | `gemini-3.5-flash-lite` (can be changed in settings) |
| Summaries and questions about a meeting, and punctuation missing from a rebuilt or imported transcript | the translation model |
| Speaker labels and rebuilt transcripts (after a session, from its recording) | `gemini-3.5-transcribe` |

The app is built with web technology and packaged with Electron. It has one runtime library,
[Mediabunny](https://github.com/Vanilagy/mediabunny) (MPL-2.0), which reads audio files a piece at a time; the audio
is decoded by the browser's own decoders.

The source code, how to build it and how to contribute are on [GitHub](https://github.com/pideoh/twinscript).
