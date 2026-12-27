---
layout: home
title: Twinscript
titleTemplate: Real-time transcription and two-way translation for meetings
description: A desktop app for macOS and Windows that transcribes a meeting in real time and translates it between two languages, or three. No server, your own Gemini API key.

hero:
  name: Twinscript
  text: Real-time transcription and two-way translation for meetings
  tagline: A desktop app for macOS and Windows that transcribes a meeting in real time and translates it between two languages, or three.
  image:
    src: /img/demo.png
    alt: A Japanese and English meeting turning into text as it is spoken, with the translation next to it; after it is stopped, a summary of the meeting is written on the Summary tab and a question about it is answered on the Questions tab
  actions:
    - theme: brand
      text: Download
      link: https://github.com/pideoh/twinscript/releases/latest
    - theme: alt
      text: Get an API key
      link: /api-key
    - theme: alt
      text: GitHub
      link: https://github.com/pideoh/twinscript

features:
  - title: Translates the way an interpreter does
    details: Speak in any of the selected languages, with no switching. What is shown is continued, not rewritten.
    link: /how-it-translates
    linkText: How it translates
  - title: No server
    details: Your own API key, stored encrypted on your computer. Sessions, recordings and settings are stored on your computer only.
    link: /privacy
    linkText: Privacy
  - title: Captions over any app
    details: A caption window stays above slides and meeting apps, including full screen.
    link: /during-a-meeting
    linkText: During a meeting
  - title: After the meeting
    details: Summaries, answers to questions about the meeting, speaker labels, and playback of the recording.
    link: /after-a-meeting
    linkText: After a meeting
---

## What it is and is not

**It is for**

- Meetings in two languages, or three: Twinscript detects which one is being spoken, writes it down and shows the translation beside it.
- Meetings in one language, without translation: the transcript, the summary and the questions.
- A meeting in the room, with the microphone, or the other participants in Zoom, Teams or Meet, with the audio playing on the computer.

**You need**

- A Mac with Apple silicon or an Intel processor, or Windows on an Intel, AMD or Arm processor. On macOS, PC audio needs macOS 14.2 or later.
- A Gemini API key, created in Google AI Studio.
- On the paid tier, transcription is about $0.54 an hour; there is a free tier.

**Limits**

- Speaker labels, rebuilding the transcript and questions work only after a session, not while listening.
- Answers come from the transcript, so what was misheard is answered as heard; check a cited line when it matters.
- The app is not notarized by Apple or signed with a Windows publisher certificate, so the system warns the first time.
- On Gemini's free tier, what you send is used to improve Google's products. Use a paid key for confidential meetings.
- To update, download the new zip and replace the app with it.
- Recording or transcribing other people may require their consent.

[All limitations](./limits)

## Where to go next

- [Install it](./install): which zip to download, and how to open it the first time on macOS and Windows.
- [Get an API key](./api-key): create a Gemini API key in Google AI Studio, step by step.
- [See what it does after a meeting](./after-a-meeting): playback, summaries, questions, speaker labels, rebuilding a transcript, importing an audio file.
- [Read how it translates](./how-it-translates): four habits of a simultaneous interpreter, and how they were measured.
- [Build from source](https://github.com/pideoh/twinscript#development): run the desktop app, build the zips and run the tests.

## What it does

### During a meeting

- Two-way: speak in any of the selected languages, with no switching.
- Hears the microphone, the audio playing on the computer (the other participants in Zoom, Teams, Meet), or both.
- Translates the way an interpreter does: what is shown is continued, not rewritten.
- Shows captions in a window that stays above slides and meeting apps, including full screen.
- Reads finished translations aloud with your system's voices.
- Recognizes the company and product names you register, and corrects mishearings with `wrong => right` rules.

![A meeting in Japanese, English and Chinese: each sentence with its translations into the other two languages, each on a line led by its language code](/img/three-languages.png)

A meeting in three languages: every sentence is translated into the other two, each translation on its own line with a tag for its language.

### After a meeting

- Keeps each session with its audio, and exports the transcript as text, Markdown, CSV or SRT.
- Plays a session's recording, marking the line being spoken; pressing a line's time plays from there.
- Summarizes a session with a template, at the length and in the language you choose.
- Answers questions about the meeting, citing the lines of the transcript it relies on.
- Tells the speakers apart from the recording and labels each line with who said it.
- Makes the transcript again from the recording, with speakers and translations, keeping the one made while listening.
- Makes a session from an audio file recorded elsewhere, with speakers and translations.

![A recorded session between two people: earlier sessions in the list on the left, each line with its time, its speaker's name, the text and its translation, in the header Speakers, Label speakers, Rebuild transcript and Download, and under the transcript the player of the recording](/img/recorded-session.png)

A recorded session, with the speakers' names on its lines and the player of its recording at the bottom of the Transcript tab.

![The Summary tab with a quick summary of a meeting: overview, key points, decisions and action items](/img/summary.png)

The Summary tab with a quick summary.

![The Questions tab with two questions about a meeting, each answer citing the times of the lines it relies on as links](/img/questions.png)

The Questions tab: an answer gives the time of each line it relies on, as a link to that line.

## What is sent where

Twinscript has no server. Audio and text go directly from your computer to Google's Gemini API with your own API key. Everything else is stored on your computer, inside the app, and is not synced anywhere. The desktop app also asks GitHub for the number of the latest version, at most once a day; nothing about you or your sessions is sent.

[What is sent, where and when](./privacy) · [The models it uses](./how-it-works)

## What it costs

You pay Google for what you use. The free tier runs the transcription and translation models, with rate limits. On the paid tier (a key linked to Google Cloud billing), what you send is not used for training.

| What | Price on the paid tier |
| --- | --- |
| Transcription | about $0.009 per minute (about $0.54 per hour) |
| Translation | a small token fee per request |
| Speaker labels | $2.00 per 1M input tokens (about $0.003 per minute of audio) and $12.00 per 1M output tokens |
| Summaries and questions | the translation model's token fee |

These are the prices at the time of writing; Google's [pricing page](https://ai.google.dev/gemini-api/docs/pricing) has the current ones. [All prices, and the usage the app shows](./pricing)

## Get Twinscript

Download the zip for your computer, then create a Gemini API key and enter it in the settings.

[Download the latest release](https://github.com/pideoh/twinscript/releases/latest) · [Install it](./install) · [Get an API key](./api-key)
