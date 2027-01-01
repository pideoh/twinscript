import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addListening,
  addTokens,
  addUsage,
  emptyUsage,
  subtractUsage,
  USAGE_VERSION,
  usageFromMetadata,
} from '../../../../src/usage/usage.js';

const LIVE = 'gemini-3.5-transcribe-live';
const LITE = 'gemini-3.5-flash-lite';

test('a new usage record is empty, versioned and plain JSON', () => {
  const usage = emptyUsage();
  assert.deepEqual(usage, {
    version: USAGE_VERSION,
    transcription: {},
    translation: {},
    summary: {},
    diarization: {},
    question: {},
  });
  assert.deepEqual(JSON.parse(JSON.stringify(usage)), usage);
});

test('thinking tokens count as output', () => {
  assert.deepEqual(usageFromMetadata({ promptTokenCount: 10, candidatesTokenCount: 5, thoughtsTokenCount: 7 }), {
    inputTokens: 10,
    outputTokens: 12,
  });
});

test('missing or unusable token counts count as zero', () => {
  for (const md of [undefined, null, 'x', 3, {}]) {
    assert.deepEqual(usageFromMetadata(md), { inputTokens: 0, outputTokens: 0 });
  }
  assert.deepEqual(usageFromMetadata({ promptTokenCount: 4, candidatesTokenCount: '9', thoughtsTokenCount: -1 }), {
    inputTokens: 4,
    outputTokens: 0,
  });
  assert.deepEqual(usageFromMetadata({ promptTokenCount: Number.NaN, candidatesTokenCount: 3 }), {
    inputTokens: 0,
    outputTokens: 3,
  });
});

test('each response adds a request and its tokens to its kind and model, leaving the old record as it was', () => {
  const start = emptyUsage();
  const one = addTokens(start, 'translation', LITE, { promptTokenCount: 100, candidatesTokenCount: 20 });
  const two = addTokens(one, 'translation', LITE, { promptTokenCount: 50, candidatesTokenCount: 10 });
  const three = addTokens(two, 'summary', LITE, { promptTokenCount: 900, thoughtsTokenCount: 30 });
  assert.deepEqual(start, emptyUsage());
  assert.deepEqual(one.translation[LITE], { requests: 1, inputTokens: 100, outputTokens: 20 });
  assert.deepEqual(three.translation[LITE], { requests: 2, inputTokens: 150, outputTokens: 30 });
  assert.deepEqual(three.summary[LITE], { requests: 1, inputTokens: 900, outputTokens: 30 });
  assert.deepEqual(three.transcription, {});
  assert.throws(() => addTokens(start, 'transcription', LITE, {}), TypeError);
  assert.throws(() => addTokens(start, 'translation', '', {}), TypeError);
});

test('listening time adds up per transcription model', () => {
  let usage = addListening(emptyUsage(), LIVE, 1500);
  usage = addListening(usage, LIVE, 2500);
  usage = addListening(usage, LIVE, 0);
  assert.deepEqual(usage.transcription, { [LIVE]: { listeningMs: 4000 } });
  for (const ms of [-1, Number.NaN, Number.POSITIVE_INFINITY, '10']) {
    assert.throws(() => addListening(usage, LIVE, ms), RangeError, String(ms));
  }
});

test('the text recognized while listening is counted with the time it covers, silence included', () => {
  let usage = addListening(emptyUsage(), LIVE, 5000); // from before text was counted
  assert.ok(!('textMs' in usage.transcription[LIVE]));
  usage = addListening(usage, LIVE, 5000, 12.5);
  usage = addListening(usage, LIVE, 5000, 0);
  assert.deepEqual(usage.transcription[LIVE], { listeningMs: 15_000, textMs: 10_000, textTokens: 12.5 });
  const { left, rest } = subtractUsage(usage, addListening(emptyUsage(), LIVE, 5000, 12.5));
  assert.deepEqual(left.transcription[LIVE], { listeningMs: 10_000, textMs: 5000, textTokens: 0 });
  assert.deepEqual(rest.transcription[LIVE], { listeningMs: 0, textMs: 0, textTokens: 0 });
  // What was never counted cannot be taken out, and does not turn the record into nonsense.
  const old = subtractUsage(addListening(emptyUsage(), LIVE, 5000), addListening(emptyUsage(), LIVE, 5000, 3));
  assert.deepEqual(old.left.transcription[LIVE], { listeningMs: 0 });
});

test('sessions add up to a total, including partial and stored records', () => {
  const a = addListening(addTokens(emptyUsage(), 'translation', LITE, { promptTokenCount: 10 }), LIVE, 1000);
  const b = addTokens(addListening(emptyUsage(), LIVE, 2000), 'translation', 'other-model', { promptTokenCount: 5 });
  const total = addUsage(a, JSON.parse(JSON.stringify(b)));
  assert.deepEqual(total, {
    version: USAGE_VERSION,
    transcription: { [LIVE]: { listeningMs: 3000 } },
    translation: {
      [LITE]: { requests: 1, inputTokens: 10, outputTokens: 0 },
      'other-model': { requests: 1, inputTokens: 5, outputTokens: 0 },
    },
    summary: {},
    diarization: {},
    question: {},
  });
  assert.deepEqual(addUsage(a, undefined), a);
  assert.deepEqual(addUsage({ translation: { [LITE]: { requests: 2 } } }, {}).translation[LITE], {
    requests: 2,
    inputTokens: 0,
    outputTokens: 0,
  });
  assert.deepEqual([emptyUsage(), a, b].reduce(addUsage, emptyUsage()), total);
  assert.throws(() => addUsage(a, { version: USAGE_VERSION + 1 }), RangeError);
});

test('speaker labels are counted as a kind of their own, and records from before them read as having none', () => {
  const old = { version: USAGE_VERSION, transcription: {}, translation: {}, summary: {} };
  const usage = addTokens(old, 'diarization', 'gemini-3.5-transcribe', {
    promptTokenCount: 900,
    candidatesTokenCount: 80,
  });
  assert.deepEqual(usage.diarization, { 'gemini-3.5-transcribe': { requests: 1, inputTokens: 900, outputTokens: 80 } });
  assert.deepEqual(addUsage(old, {}).diarization, {});
});

test('questions about a meeting are counted as a kind of their own, and records from before them read as having none', () => {
  const old = { version: USAGE_VERSION, transcription: {}, translation: {}, summary: {}, diarization: {} };
  const usage = addTokens(old, 'question', LITE, { promptTokenCount: 20_000, candidatesTokenCount: 150 });
  assert.deepEqual(usage.question, { [LITE]: { requests: 1, inputTokens: 20_000, outputTokens: 150 } });
  assert.deepEqual(addUsage(old, {}).question, {});
  assert.equal(usage.version, USAGE_VERSION, 'a new kind keeps the record version');
  const twice = addUsage(usage, addTokens(emptyUsage(), 'question', LITE, { promptTokenCount: 1 }));
  assert.deepEqual(twice.question[LITE], { requests: 2, inputTokens: 20_001, outputTokens: 150 });
});

test('taking one record out of another never goes below zero and says what could not be taken', () => {
  const a = addListening(
    addTokens(emptyUsage(), 'translation', LITE, { promptTokenCount: 100, candidatesTokenCount: 20 }),
    LIVE,
    5000,
  );
  const b = addListening(addTokens(emptyUsage(), 'summary', LITE, { promptTokenCount: 5 }), LIVE, 7000);
  const before = structuredClone(a);
  const { left, rest } = subtractUsage(a, b);
  assert.deepEqual(left.transcription[LIVE], { listeningMs: 0 });
  assert.deepEqual(left.translation[LITE], { requests: 1, inputTokens: 100, outputTokens: 20 });
  assert.deepEqual(rest.transcription[LIVE], { listeningMs: 2000 });
  assert.deepEqual(rest.summary[LITE], { requests: 1, inputTokens: 5, outputTokens: 0 }, 'a has no summaries');
  assert.deepEqual(a, before, 'the arguments are not changed');
});
