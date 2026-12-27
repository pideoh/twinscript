# Twinscript

English | [日本語](README.ja.md)

A desktop app for macOS and Windows that transcribes a meeting in real time and translates it between two languages,
or three. Choose the languages and press "Start translating": Twinscript detects which one is being spoken, writes it
down and shows the translation beside it. The interface is available in English, Japanese and Simplified Chinese.

**Website and documentation: https://pideoh.github.io/twinscript/**

![A Japanese and English meeting turning into text as it is spoken, with the translation next to it; after it is stopped, a summary of the meeting is written on the Summary tab and a question about it is answered on the Questions tab](docs/demo.png)

- Two-way: speak in any of the selected languages, with no switching. What is shown is continued, not rewritten.
- One language works too: the transcript, summaries and questions, without translation.
- Captions in a window that stays above slides and meeting apps, including full screen.
- After the meeting: summaries, answers to questions about the meeting, speaker labels, and playback of the recording.
- No server: the app talks to Google's Gemini API directly, with your own API key, stored encrypted on your computer.
  Sessions, recordings and settings are stored on your computer only.
- You pay Google for what you use: transcription is about $0.54 an hour on the paid tier, and there is a free tier.

## Install

1. Download the zip for your computer from [Releases](https://github.com/pideoh/twinscript/releases/latest).
2. Open the app. The system warns the first time; [Install](https://pideoh.github.io/twinscript/install) says what to do on macOS and Windows.
3. Create a Gemini API key ([step by step](https://pideoh.github.io/twinscript/api-key)) and enter it in the settings (gear button, top right).

## Documentation

| | |
| --- | --- |
| [Install](https://pideoh.github.io/twinscript/install) | Which zip to download, opening it the first time, updates |
| [Get an API key](https://pideoh.github.io/twinscript/api-key) | Creating a Gemini API key, free and paid keys, what to do when it does not work |
| [During a meeting](https://pideoh.github.io/twinscript/during-a-meeting) | Languages, audio input, captions over other apps, reading aloud, shortcuts, terms and corrections |
| [After a meeting](https://pideoh.github.io/twinscript/after-a-meeting) | Playback, summaries, questions, speaker labels, rebuilding a transcript, importing an audio file |
| [How it translates](https://pideoh.github.io/twinscript/how-it-translates) | Four habits of a simultaneous interpreter, and how they were measured |
| [Privacy](https://pideoh.github.io/twinscript/privacy) | What is sent where and when, and how the API key is stored |
| [Pricing and usage](https://pideoh.github.io/twinscript/pricing) | Prices per feature, and the usage and cost the app shows |
| [Limitations](https://pideoh.github.io/twinscript/limits) | What it does not do, or does only in part |
| [How it works](https://pideoh.github.io/twinscript/how-it-works) | The models it uses, and what it is built with |

The site is built from [`website/`](website/) in this repository.

## Development

```sh
npm install
npm run app        # run the desktop app
npm run dist:mac   # macOS zips in dist/ (Apple silicon / Intel)
npm run dist:win   # Windows zips in dist/ (x64 and arm64)
npm start          # the interface in a browser, at http://localhost:5173
npm test           # unit tests, no dependencies
npm run test:e2e   # browser tests with the installed Chrome and a fake microphone
npm run test:e2e:desktop   # the same tests against the desktop app; they open real windows
npm run test:app   # desktop app smoke tests; they open real windows
```

The Gemini API is mocked in all the tests, so no API key is needed. `http://localhost:5173/?mock=1` is a demo mode
that needs no API key either. It shows the same screen as the app, including the controls for speaker labels, rebuilding
a transcript and importing an audio file; pressing one of them says that it needs the real service and is not part of
the demo. The browser is for development and testing:
there, PC audio comes from sharing a tab or screen with its audio, an API key is kept in memory only, until the page is
closed, and the caption window is a picture-in-picture window (Chrome and Edge), which is always opaque.

## Questions, ideas and plans

- Questions and ideas: [Discussions](https://github.com/pideoh/twinscript/discussions).
- Bugs: [Issues](https://github.com/pideoh/twinscript/issues).
- What is planned, in progress and done: the [project board](https://github.com/users/pideoh/projects/1).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)

The UI uses design tokens from Primer Primitives and icons from Octicons (both MIT, © GitHub Inc.), and the seminar / lecture notes summary template is adapted in part from patterns of [Fabric](https://github.com/danielmiessler/Fabric) (MIT); see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
