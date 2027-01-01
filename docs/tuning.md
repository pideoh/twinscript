# Tuning how translations appear

Twinscript shows the transcript as soon as the recognizer delivers it, and translates the sentence being spoken
while it is still growing. When those in-progress translations are requested, and how much of a shown translation
changes afterwards, decides how the captions feel: too eager and the text keeps being rewritten, too slow and it
falls behind the speaker. This page describes the tools for measuring that, so a change can be compared on the
same speech instead of by impression.

| Step | Tool | What you get |
| --- | --- | --- |
| 1. Record | the app with `?debug=1` | a trace: what the recognizer delivered, and when |
| 2. Replay | `scripts/tuning/replay.mjs` | a table of delay, flicker and requests per pacing strategy |
| 3. Change | `src/translation/pacer.js` | a new strategy, compared on the same trace |

## 1. Record a trace

The debug tools exist only when the app is opened with `?debug=1`. The desktop app has no address bar, so use the
browser version:

```sh
npm ci
npm start          # then open http://localhost:5173/?debug=1 in Chrome
```

Enter your API key in the settings and select the two languages spoken.

- **From live speech**: start, speak or play audio, stop.
- **From a recording**: choose "Audio file (debug)" as the audio input and press start. Pick the file; it is decoded
  and played silently, in real time, through the same pipeline as the microphone, and the run stops by itself two
  seconds after the file ends. Press stop earlier to keep only the beginning. Nothing is saved to the session.

Then open the download dialog and choose "Download recognizer trace (debug)". The file is named
`twinscript-trace-<yyyymmdd-hhmmss>.json`.

Things to know:

- Five to ten minutes of speech are enough. A recording always plays from its start, so cut out the part you want
  beforehand.
- Recording a trace uses the live transcription model, so it costs what transcribing that much audio costs.
- Choose speech with both languages, and with stretches where one person talks for a long time: that is where
  translations fall behind.
- The whole file is decoded into memory first (about 11 MB per minute of stereo audio). WAV is tested; other formats
  that Chrome plays (MP3, M4A, MP4, WebM) are expected to work.
- **A trace contains what was said.** Keep it on your computer: do not commit it or attach it to an issue.
  `*.trace.json` and `twinscript-trace-*.json` are ignored by Git.

### Trace format

```json
{
  "version": 1,
  "startedAt": "2026-11-23T01:02:03.456Z",
  "langs": ["ja-JP", "en-US"],
  "source": "file",
  "events": [
    { "t": 812, "kind": "interim", "text": "Hello" },
    { "t": 2040, "kind": "final", "text": "Hello everyone." }
  ],
  "durationMs": 5310
}
```

`t` is whole milliseconds since audio capture started; `kind` is `interim` (the utterance so far) or `final`; `text`
is the recognizer's text before the correction rules from the settings. `source` is `mic`, `system`, `both` or `file`.

## 2. Replay and score

```sh
GEMINI_API_KEY=... node scripts/tuning/replay.mjs twinscript-trace-20261123-101500.json
```

The trace is played back on its own timestamps through the app's translation flow (`src/translation/flow.js`, with
its sentence segmentation from `src/speech/segmenter.js` and the pacer from `src/translation/pacer.js`) and the real
translation model, without a browser. In place of the page, the flow is given a view that records what would be shown
and when (`scripts/tuning/recording-view.mjs`), which is what the scores are made from. **A run takes as long as the speech in the
trace**; a line of progress is printed every ten seconds:

```
Trace: 5:12 of speech, 941 recognizer results (58 final), Japanese / English.
Translator: gemini-3.5-flash-lite. Each strategy replays in real time: about 5:12.
  interval: 0:10 / 5:12, 2 sentences, 7 requests
  interval: 0:20 / 5:12, 4 sentences, 15 requests
```

If the first requests all fail (a wrong key, for example), the run stops and prints the error. At the end it prints
one row per strategy:

```
strategy       sentences  first ms mean/med/p90  final ms mean/med/p90  flicker mean/med/p90  erased  updates  requests  rateLimited
interval 1.5s  58         1840/1620/3100         910/840/1500           0.42/0.35/0.90        2310    212      271       0
```

(The numbers in both examples are an illustration of the layout, not a measurement.)

| Column | Meaning | Better |
| --- | --- | --- |
| `first ms` | From a sentence's first words to its first translation on screen | lower |
| `final ms` | From the end of a sentence to its complete final translation | lower |
| `flicker` | Characters of shown translation that were erased rather than extended, divided by the length of the final translation. 0: the translation only ever grew. 1: as much was rewritten as finally remained | lower |
| `erased`, `updates` | The totals behind `flicker`: characters erased, and how often the shown text changed | |
| `requests` | Translation requests sent, in-progress and final: the cost | lower |
| `rateLimited` | Requests refused by the rate limit. More than a few make the other numbers meaningless | 0 |

A second table says whether each run was sound:

| Column | Meaning |
| --- | --- |
| `failed` | Requests that ended in an error other than the rate limit; `last error` shows the most recent one |
| `answer ms` | How long the model took to answer a request (mean / median / p90) |
| `live` | Sentences that had a translation on screen before they were finished, out of all sentences |
| `settled` | Sentences whose final translation was the in-progress one, with no final request (only `settle` has any), out of all sentences |

Read it before the scores. A strategy whose requests failed, were answered slowly, or that showed few sentences
live did not flicker simply because little was shown; its low flicker is not a result.

Each cell with three numbers is mean / median / p90 over the sentences. The table goes to standard output and
everything else to standard error, so `... > result.txt` saves the table alone.

### Options

| Option | |
| --- | --- |
| `--strategy a,b` | Pacing strategies to compare, one run after another on the same trace (default `interval`; the strategies are listed under [3](#3-try-another-pacing-strategy)) |
| `--interval 1.5` | Seconds between in-progress translations for the `interval`, `steady`, `carry` and `settle` strategies |
| `--limit 120` | Replay only the first N seconds of the trace: a quick check of the setup or of the model's speed |
| `--together` | Run the strategies at the same time instead of one after another, so they meet the same model speed |
| `--out file.json` | Also write every sentence's timeline: what was shown, and when. It contains what was said |
| `--speed 4` | Play the speech faster. The model answers no faster, so delays are not comparable: for a dry run only |
| `--mock` | A fake translator on a simulated clock. No key, instant, the same numbers every time. It answers with the target and the text, so flicker is 0 |
| `--mock=rephrase` | The same, but the fake translator reorders like a real model: it puts the newest word (or character) first, so its answer for a longer text is not an extension of its answer for a shorter one. Given the translation on screen, it keeps it and adds the rest. Shows the difference between strategies that carry the shown translation and those that do not |
| `--quiet` | Print only the table |
| `--help` | The usage text |

To check that the tool works at all, without a key:

```sh
node scripts/tuning/replay.mjs test/fixtures/replay-trace.json --mock
```

### Reading the results

- The model's speed changes over time: answers that take 0.6 s in one run can take 3 s in the next. Strategies
  replayed one after another may not have met the same conditions, so check `answer ms` in the second table, and use
  `--together` when comparing.
- Answers from the real model differ from run to run. Compare strategies on the same trace and run each more than
  once before trusting a difference.
- Delay and flicker pull against each other: waiting longer rewrites less. Look at both columns together, and at
  `requests`, which is what a strategy costs.
- Only the first two languages of a trace are replayed, with the app's default settings for them: in-progress
  translation on, every language other than the two translated into both, reading aloud off.
- The replay runs the app's own translation flow, so a change to `src/translation/flow.js` is measured as it is. With
  `--mock` the flow and the pacer run on the simulated clock they are given.

### When answers are slow

If `answer ms` is in the seconds, every strategy is late and few sentences are shown live, whatever the pacing.
Check the model by itself:

```sh
GEMINI_API_KEY=... node scripts/tuning/latency.mjs
```

It sends one fixed sentence a few times with the request options the app uses and with alternatives, and reports
for each how long the first text and the whole answer took, and how many tokens the model spent thinking. A second
table times the app's own requests one feature at a time (plain, with earlier lines as context, continuing a shown
translation, the model picking the direction, identifying the language), which shows what part of a request is slow. The rows
are asked in turn, round after round, and `fastest-slowest` shows the spread: the model's speed drifts from minute to
minute, so a difference between two rows only means something when it is larger than the spread within each. `served by` shows the service tier the response names. The app uses the Standard tier, which is documented as
answering in "seconds to minutes": slow answers at busy times are expected on it, and the pacing has to live with them. An answer to
one sentence normally takes well under a second; thinking tokens above 0 mean the model is reasoning before it
translates, which is where seconds go.

## 3. Try another pacing strategy

`src/translation/pacer.js` decides when the sentence being spoken is translated. A strategy is a function registered in
`STRATEGIES` there. Each one below builds on the one before:

| Strategy | |
| --- | --- |
| `interval` | What the app used before `carry`; the baseline. A request at most every `interval` seconds while the text keeps changing, never two at once; the timing is shared across sentences, so a new sentence can wait for the previous one |
| `steady` | `interval` with the timing per sentence: a new sentence's first request goes out at once, even while a request for the finished one is still on its way, and text that was already sent for the sentence is not sent again |
| `carry` | What the app used before `settle`. `steady`, and each request passes the translation shown for the sentence (one per line with several targets), and the model is told to keep its wording and extend it. The final translation gets the last one shown |
| `chunk` | `carry`, but a request when the text gains a clause boundary (`、。，,.;:!?！？` and the like; a sentence end as the last character does not count, since the final result follows) or grows enough, instead of on a fixed interval |
| `settle` | What the app uses. `carry`, but when a sentence is finished and the last in-progress request for it was made from the same text (ignoring case, spacing, commas and full stops: the final result often adds only a full stop; a question mark, a percent sign or the like counts as a difference), that request's answer becomes the final translation without another request; if it is still on its way, its answer is the final one when it arrives (and the final translation is asked for if it fails). With one line per target, only when every line has such an answer. The settled translation may lack the source's closing punctuation |

`chunk` takes these options (in seconds and characters; `createPacer({ options })`):

| Option | Default | |
| --- | --- | --- |
| `growthDense` | 12 | Characters of growth that make a request, for kana, Han, Hangul and Thai |
| `growthSpaced` | 28 | The same for Latin, Devanagari and other scripts |
| `minGap` | 0.8 | Seconds at least between two requests for the same sentence |
| `maxWait` | 2.5 | Seconds the text may stand still without being sent before it is sent anyway |

To try one in the app, open it with `?debug=1&pacer=<name>`, for example
http://localhost:5173/?debug=1&pacer=chunk. It applies to that page load only; without `?debug=1` the parameter is
ignored, and an unknown name falls back to `interval` with a warning in the console.

Add a strategy, cover it in `test/unit/src/translation/pacer.test.js`, and compare:

```sh
GEMINI_API_KEY=... node scripts/tuning/replay.mjs trace.json --strategy interval,steady,carry,chunk,settle
```

Make it the app's default only when the numbers and a look at the captions agree.

`carry` became the default on such a comparison. On a 132-sentence meeting trace, replayed together with `interval`
(so both met the same model speed), it erased 4,081 characters of shown translation against 17,770 (flicker 0.20
against 0.93 on average, median 0.00 against 0.54), showed its first translation after 2.4 s against 3.0 s, had a
translation on screen before the end of 94 sentences against 80, and sent 558 requests against 515. The model
answered in about 1.9 s on average during that run.

`settle` then replaced `carry` the same way. On a 58-sentence trace, replayed together with `carry` while the model
answered in about 0.7 s, 27 sentences settled without a final request; the final translation came after 455 ms on
average against 668 ms, with 207 requests against 239 and the same flicker (0.30 against 0.27). The slower the model
answers, the more a settled sentence saves.

## Speakers across parts

A recording longer than 25 minutes is transcribed in parts, and each part after the first starts with reference clips
of the speakers found so far (`src/session/speakers.js` explains how). With `?debug=1`, "Rebuild from recording" logs one line per
part to the console, `[speakers]` followed by JSON with numbers only, never speech:

| Field | |
| --- | --- |
| `part`, `parts` | Which part, of how many (the count grows when an answer is taken short) |
| `maxMs`, `durationMs`, `referenceMs` | The longest the part could be (shorter after an answer cut off or taken short), the length of the part, and of the reference clips sent before it |
| `taken` | How far the answer was taken (`takenMs` into the part) and why: `reason` is `whole`, `words` (they stop `wordsMs` into the part with sound after them), `labels` (they stop `labelsMs` into the part, before `tailWords` unlabelled words) or `none` (no labels); `step` is `take`, `resume` (the next part starts there), `retry` (asked again with a shorter cut), `keep` (taken as it came) or `keepFirst` (this answer is not used: the first one for that part is taken as it came). A part asked again logs one line per answer |
| `words`, `unknownWords` | Words in the part, and those left without a speaker |
| `speakers` | Speakers heard in the part |
| `clips` | Per reference clip: its speaker, its words, `share` (the part of them that got the clip's top label), `ok`, and `reason` when not ok: `empty`, `split` (share under 70 %) or `clash` (two clips with one label) |
| `overlap` | The cross-check on the minute shared with the previous part: `compared` labels and whether they `agreed` (null when nothing could be compared) |
| `uncertain` | Whether the part was marked uncertain |

Shares close to 1 and `agreed: true` mean the parts were joined as intended. To judge the matching on a real
meeting, check a few lines of each part by ear against these numbers.
