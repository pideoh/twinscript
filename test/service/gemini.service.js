// The app's own code against the real Gemini API, one test per thing the app asks of it: that the
// service still takes these requests and answers in the form the app reads. Not how good the answers
// are. Run by hand before a release, never in CI: it needs an API key and costs about a cent.
//
//   read -s GEMINI_API_KEY && export GEMINI_API_KEY && npm run test:service
//
// The speech is made by the macOS `say` command, so this runs on a Mac; nothing in it is a person's.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { before, describe, test } from 'node:test';
import { GeminiAsker, splitTimes } from '../../src/session/ask.js';
import { GeminiDiarizer } from '../../src/session/diarizer.js';
import { GeminiPunctuator } from '../../src/session/punctuate.js';
import { transcribeRecording } from '../../src/session/recording-transcript.js';
import { GeminiSummarizer } from '../../src/session/summarizer.js';
import { presetById } from '../../src/session/summary-templates.js';
import { GeminiLiveTranscriber } from '../../src/speech/transcriber.js';
import { DEFAULTS } from '../../src/storage/settings.js';
import { translatorFor } from '../../src/translation/translator.js';
import { LANGS } from '../../src/ui/langs.js';

const apiKey = process.env.GEMINI_API_KEY;
const skip = !apiKey
  ? 'set GEMINI_API_KEY to run it'
  : process.platform !== 'darwin' && 'the speech is made with the macOS say command';
const RATE = 16_000;
const CHUNK = RATE / 10; // samples per message, as the app sends them
const model = DEFAULTS.translateModel;
const langs = ['en-US', 'ja-JP'].map((code) => LANGS.find((l) => l.code === code));
const SAID = [
  ['Samantha', 'Good morning. Shall we start with the budget? It was approved last week.'],
  ['Daniel', 'Yes. Then the report goes out to the customer on Friday. I will write it myself.'],
  ['Samantha', 'Thank you. Please send me a copy before that, so that I can check the numbers.'],
];
const SEGMENTS = [
  { elapsed: 1000, src: SAID[0][1], tgt: '', speaker: 'Aiko' },
  { elapsed: 8000, src: SAID[1][1], tgt: '', speaker: 'Ben' },
  { elapsed: 15_000, src: SAID[2][1], tgt: '', speaker: 'Aiko' },
];
const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;

function speech() {
  const dir = mkdtempSync(join(tmpdir(), 'twinscript-speech-'));
  try {
    const parts = SAID.map(([voice, text], i) => {
      const [aiff, wav] = [join(dir, `${i}.aiff`), join(dir, `${i}.wav`)];
      execFileSync('say', ['-v', voice, '-o', aiff, text]);
      execFileSync('afconvert', ['-f', 'WAVE', '-d', `LEI16@${RATE}`, '-c', '1', aiff, wav]);
      const bytes = readFileSync(wav);
      const at = bytes.indexOf('data', 12, 'latin1');
      return Buffer.concat([bytes.subarray(at + 8, at + 8 + bytes.readUInt32LE(at + 4)), Buffer.alloc(RATE)]);
    });
    const all = Buffer.concat(parts);
    return new Int16Array(all.buffer.slice(all.byteOffset, all.byteOffset + all.length));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('the real Gemini API', { skip, concurrency: true }, () => {
  let samples;
  before(() => {
    samples = speech();
  });

  test('listening: speech sent as it is spoken comes back as interim and final text', async () => {
    const finals = [];
    let interims = 0;
    let error = null;
    await new Promise((resolve, reject) => {
      const transcriber = new GeminiLiveTranscriber({
        apiKey,
        languageCodes: langs.map((l) => l.code),
        smart: DEFAULTS.smart,
        onInterim: () => interims++,
        onFinal: (text) => finals.push(text),
        onState: async (state) => {
          if (state !== 'listening') return;
          for (let at = 0; at < samples.length; at += CHUNK) {
            const chunk = samples.subarray(at, at + CHUNK);
            transcriber.sendAudio(Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength).toString('base64'));
            await new Promise((r) => setTimeout(r, 100));
          }
          await new Promise((r) => setTimeout(r, 4000));
          transcriber.stop();
          resolve();
        },
        onError: (err) => {
          error = err;
          reject(err);
        },
      });
      transcriber.start();
    });
    assert.equal(error, null);
    assert.ok(interims > 5, `${interims} interim results`);
    assert.match(finals.join(' '), /budget/i);
    assert.match(finals.join(' '), /Friday/i);
  });

  test('translation: a sentence is streamed in the other language, and its tokens are reported', async () => {
    const used = [];
    const shown = [];
    const translator = translatorFor({
      apiKey,
      model,
      langs,
      otherInto: 'all',
      onUsage: (usage) => used.push(usage),
    });
    const ja = await translator.translate(SAID[1][1], { onDelta: (text) => shown.push(text) });
    assert.match(ja, JAPANESE);
    assert.equal(shown.at(-1).trim(), ja);
    assert.match(await translator.translate('予算は先週、承認されました。'), /budget/i);
    assert.ok(used.length === 2 && used.every((u) => u.promptTokenCount > 0 && u.candidatesTokenCount > 0));
  });

  test('a summary follows its template and is complete', async () => {
    const { markdown, cutShort } = await new GeminiSummarizer({ apiKey, model }).summarize(SEGMENTS, {
      template: presetById('preset:quick'),
      language: 'English',
      langs: langs.map((l) => l.name),
    });
    assert.match(markdown, /^#+ /m);
    assert.match(markdown, /budget/i);
    assert.equal(cutShort, false);
  });

  test('a question is answered with the time of the line it relies on', async () => {
    const { answer } = await new GeminiAsker({ apiKey, model }).ask({
      segments: SEGMENTS,
      question: 'When does the report go out?',
      langs: langs.map((l) => l.name),
    });
    assert.match(answer, /Friday/i);
    assert.ok(
      splitTimes(answer).some((piece) => piece.seconds === 8),
      answer,
    );
  });

  test('a recording becomes lines with their times, two speakers and translations', async () => {
    const used = [];
    let id = 0;
    const { segments, speakers, failures } = await transcribeRecording({
      pieces: [{ samples, elapsedStart: 0 }],
      langs,
      diarizer: new GeminiDiarizer({ apiKey }),
      punctuator: new GeminiPunctuator({ apiKey, model }),
      translator: translatorFor({ apiKey, model, langs, otherInto: 'all' }),
      uid: () => String(++id),
      onUsage: (usage) => used.push(usage),
    });
    assert.deepEqual(failures, []);
    assert.equal(speakers.length, 2);
    assert.match(segments.map((s) => s.src).join(' '), /budget.*Friday.*numbers/is);
    assert.ok(segments.every((s) => JAPANESE.test(s.tgt)));
    assert.ok(segments.every((s, i) => !i || s.elapsed >= segments[i - 1].elapsed));
    assert.ok(used[0].promptTokenCount > 0);
  });

  test('a key the service does not know is refused with its message', async () => {
    const translator = translatorFor({ apiKey: 'AIza-not-a-key', model, langs, otherInto: 'all' });
    await assert.rejects(translator.translate('Hello.'), (err) => {
      assert.equal(err.params.status, 400);
      assert.match(err.params.message, /API key/i);
      return true;
    });
  });
});
