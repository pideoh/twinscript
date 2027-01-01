import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  deleteFileRequest,
  fileRequest,
  GeminiDiarizer,
  interactionRequest,
  labelSpeakers,
  MODEL,
  readAnswer,
  uploadBytesRequest,
  uploadStartRequest,
} from '../../../../src/session/diarizer.js';
import {
  MAX_EXTRA_REQUESTS,
  MIN_PART_MS,
  MIN_STEP_MS,
  OVERLAP_MS,
  PART_MAX_MS,
  SHORT_ANSWER_FACTOR,
} from '../../../../src/session/speakers.js';
import { addTokens, emptyUsage } from '../../../../src/usage/usage.js';
import { fakeDiarizer, partStartMs, RATE, synthAudio } from '../../../support/speaker-service.js';

const KEY = 'placeholder-key'; // never a real key
const HOST = 'https://generativelanguage.googleapis.com';
const MIN = 60_000;
const conversation = (count, ms = 15_000) => Array.from({ length: count }, (_, i) => ({ speaker: i % 2, ms }));

test('an upload starts with a resumable request that names the size and type, the key in a header only', () => {
  const { url, init } = uploadStartRequest(KEY, { size: 1234, mime: 'audio/wav', displayName: 'part 1' });
  assert.equal(url, `${HOST}/upload/v1beta/files`);
  assert.equal(init.method, 'POST');
  assert.ok(!url.includes(KEY));
  assert.deepEqual(init.headers, {
    'Content-Type': 'application/json',
    'x-goog-api-key': KEY,
    'X-Goog-Upload-Protocol': 'resumable',
    'X-Goog-Upload-Command': 'start',
    'X-Goog-Upload-Header-Content-Length': '1234',
    'X-Goog-Upload-Header-Content-Type': 'audio/wav',
  });
  assert.deepEqual(JSON.parse(init.body), { file: { display_name: 'part 1' } });
});

test('the bytes go to the upload address in one request that finishes the upload, and nowhere else', () => {
  const bytes = new Uint8Array([1, 2, 3]);
  const upload = `${HOST}/upload/v1beta/files?upload_id=abc&upload_protocol=resumable`;
  const { url, init } = uploadBytesRequest(upload, bytes);
  assert.equal(url, upload);
  assert.deepEqual(init.headers, { 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' });
  assert.equal(init.body, bytes);
  for (const elsewhere of [null, '', 'https://example.com/upload', 'http://generativelanguage.googleapis.com/x']) {
    assert.throws(() => uploadBytesRequest(elsewhere, bytes), { key: 'error.speakersUpload' });
  }
});

test('files are read and deleted by name', () => {
  assert.deepEqual(fileRequest(KEY, 'files/abc-1'), {
    url: `${HOST}/v1beta/files/abc-1`,
    init: { method: 'GET', headers: { 'x-goog-api-key': KEY } },
  });
  assert.equal(deleteFileRequest(KEY, 'files/abc-1').init.method, 'DELETE');
  assert.throws(() => deleteFileRequest(KEY, '../models/x'), { key: 'error.speakersUpload' });
});

test('the analysis asks for a verbatim transcript with speakers and word times', () => {
  const { url, init } = interactionRequest(KEY, { uri: 'https://files/x', mime: 'audio/wav' });
  assert.equal(url, `${HOST}/v1beta/interactions`);
  assert.equal(init.headers['x-goog-api-key'], KEY);
  assert.deepEqual(JSON.parse(init.body), {
    model: 'models/gemini-3.5-transcribe',
    input: [{ type: 'audio', uri: 'https://files/x', mime_type: 'audio/wav' }],
    generation_config: {
      transcription_config: {
        mode: { type: 'verbatim', diarization_mode: 'speaker', timestamp_granularities: ['word'] },
      },
    },
  });
});

test('an answer gives its status, its words and what it used', () => {
  const answer = {
    status: 'incomplete',
    usage: { total_input_tokens: 4500, total_output_tokens: 900, total_tokens: 5400 },
    steps: [
      { content: [{ annotations: [{ type: 'word_info', speaker: 'spk:0', start_offset: '1s', end_offset: '1.2s' }] }] },
    ],
  };
  const read = readAnswer(answer);
  assert.equal(read.status, 'incomplete');
  assert.deepEqual(read.words, [{ startMs: 1000, endMs: 1200, label: 'spk:0', text: '' }]);
  assert.deepEqual(addTokens(emptyUsage(), 'diarization', MODEL, read.usage).diarization, {
    [MODEL]: { requests: 1, inputTokens: 4500, outputTokens: 900 },
  });
  assert.equal(readAnswer({}).status, 'completed');
});

// A fetch that answers from a table of handlers and keeps the requests.
function fakeFetch(handlers) {
  const seen = [];
  const fetch = async (url, init = {}) => {
    seen.push({ url, method: init.method ?? 'GET', headers: init.headers, signal: init.signal });
    for (const [match, handler] of handlers) if (match(url, init)) return handler(url, init);
    throw new Error(`unexpected ${init.method} ${url}`);
  };
  return { fetch, seen };
}
const json = (body, { status = 200, headers = {} } = {}) => new Response(JSON.stringify(body), { status, headers });

test('an upload is polled until the file is active', async () => {
  let polls = 0;
  const { fetch, seen } = fakeFetch([
    [
      (u) => u.endsWith('/upload/v1beta/files'),
      () => json({}, { headers: { 'x-goog-upload-url': `${HOST}/upload/x?id=1` } }),
    ],
    [
      (u) => u.startsWith(`${HOST}/upload/x`),
      () => json({ file: { name: 'files/a1', uri: 'u', state: 'PROCESSING' } }),
    ],
    [
      (u) => u.endsWith('/files/a1'),
      () => json({ name: 'files/a1', uri: 'u', state: ++polls < 2 ? 'PROCESSING' : 'ACTIVE' }),
    ],
  ]);
  const diarizer = new GeminiDiarizer({ apiKey: KEY, fetch, pollMs: 1 });
  const file = await diarizer.upload(new Uint8Array(10));
  assert.deepEqual(file, { name: 'files/a1', uri: 'u', mime: 'audio/wav' });
  assert.deepEqual(
    seen.map((r) => r.method),
    ['POST', 'POST', 'GET', 'GET'],
  );
});

test('an upload that fails while processing, or is cancelled while waiting for it, is deleted', async () => {
  for (const ending of ['FAILED', 'cancel']) {
    const controller = new AbortController();
    const { fetch, seen } = fakeFetch([
      [
        (u) => u.endsWith('/upload/v1beta/files'),
        () => json({}, { headers: { 'x-goog-upload-url': `${HOST}/upload/x` } }),
      ],
      [(u) => u.startsWith(`${HOST}/upload/x`), () => json({ file: { name: 'files/a1', state: 'PROCESSING' } })],
      [
        (u, init) => u.endsWith('/files/a1') && init.method === 'GET',
        () => {
          if (ending === 'cancel') controller.abort();
          return json({ name: 'files/a1', state: ending === 'cancel' ? 'PROCESSING' : ending });
        },
      ],
      [(u, init) => u.endsWith('/files/a1') && init.method === 'DELETE', () => json({})],
    ]);
    const diarizer = new GeminiDiarizer({ apiKey: KEY, fetch, pollMs: 1 });
    await assert.rejects(diarizer.upload(new Uint8Array(4), { signal: controller.signal }));
    assert.equal(seen.at(-1).method, 'DELETE', ending);
    assert.equal(seen.at(-1).signal, undefined, 'the deletion is not cancelled with the rest');
  }
});

test('a refused upload or analysis is reported with its status', async () => {
  const { fetch } = fakeFetch([
    [(u) => u.endsWith('/upload/v1beta/files'), () => json({ error: { message: 'too large' } }, { status: 413 })],
    [(u) => u.endsWith('/interactions'), () => json({ error: { message: 'quota' } }, { status: 429 })],
  ]);
  const diarizer = new GeminiDiarizer({ apiKey: KEY, fetch });
  await assert.rejects(diarizer.upload(new Uint8Array(1)), {
    key: 'error.speakersUpload',
    params: { status: 413, message: 'too large' },
  });
  await assert.rejects(diarizer.analyze({ uri: 'u', mime: 'audio/wav' }), { key: 'error.speakersRateLimit' });
});

test('deleting an upload never throws', async () => {
  const diarizer = new GeminiDiarizer({
    apiKey: KEY,
    fetch: async () => {
      throw new TypeError('offline');
    },
  });
  await diarizer.remove({ name: 'files/a1' });
});

test('every request is counted with the model it used', async () => {
  const { pieces } = synthAudio(conversation(8));
  const used = [];
  await labelSpeakers({ pieces, rate: RATE, diarizer: fakeDiarizer(), onUsage: (u, model) => used.push([model, u]) });
  assert.deepEqual(used, [[MODEL, { promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 0 }]]);
});

test('progress is told per part and step', async () => {
  const { pieces } = synthAudio(conversation(120));
  const steps = [];
  await labelSpeakers({
    pieces,
    rate: RATE,
    diarizer: fakeDiarizer(),
    onProgress: (p) => steps.push(`${p.step} ${p.part}/${p.parts}`),
  });
  assert.deepEqual(steps, ['upload 1/2', 'analyze 1/2', 'upload 2/2', 'analyze 2/2']);
});

test('a cut-off answer is tried once more with a shorter part, and the rest follows', async () => {
  const { pieces, totalMs } = synthAudio(conversation(80));
  assert.ok(totalMs < 25 * MIN);
  const service = fakeDiarizer({ status: (request) => (request === 0 ? 'incomplete' : 'completed') });
  const result = await labelSpeakers({ pieces, rate: RATE, diarizer: service });
  const lengths = service.uploads.map((u) => (u.samples.length * 1000) / RATE);
  assert.ok(Math.abs(lengths[1] - totalMs / 2) < 1000, 'the retry covers half as much');
  assert.equal(service.uploads.length, 4, 'then the rest, in parts of that length with reference clips');
  assert.deepEqual(service.removed, service.analyzed);
  assert.equal(result.speakers.length, 2);
});

test('answers cut off several times in a row are asked again shorter each time, and the whole recording is covered', async () => {
  const { pieces, truth, totalMs } = synthAudio(conversation(160)); // about 41 minutes
  // The first part comes through; the second is cut off at three lengths in a row.
  const service = fakeDiarizer({ status: (request) => (request >= 1 && request <= 3 ? 'incomplete' : 'completed') });
  const reports = [];
  const result = await labelSpeakers({ pieces, rate: RATE, diarizer: service, onPart: (r) => reports.push(r) });
  assert.equal(reports[0].durationMs, PART_MAX_MS);
  const second = totalMs - (PART_MAX_MS - OVERLAP_MS);
  assert.ok(Math.abs(reports[1].durationMs - second / 8) < 1000, 'half, a quarter, then an eighth of it');
  assert.deepEqual(uncovered(result.words, truth), []);
  assert.equal(result.speakers.length, 2);
  assert.deepEqual(service.removed, service.analyzed, 'every upload is deleted');
});

test('only the stretch that was cut off is sent in very short parts, the rest of the recording is not', async () => {
  const { pieces, truth, totalMs } = synthAudio(conversation(280)); // about 72 minutes
  // The second part is cut off at 25, 12.5, 6.3 and 3.1 minutes.
  const service = fakeDiarizer({ status: (request) => (request >= 1 && request <= 4 ? 'incomplete' : 'completed') });
  const reports = [];
  const result = await labelSpeakers({ pieces, rate: RATE, diarizer: service, onPart: (r) => reports.push(r) });
  const lengths = reports.map((r) => r.durationMs);
  assert.ok(lengths[1] < 2 * MIN, 'the stretch itself');
  for (const ms of lengths.slice(2, -1)) assert.equal(ms, MIN_PART_MS);
  assert.ok(lengths.at(-1) <= MIN_PART_MS);
  assert.ok(service.uploads.length < 20, `${service.uploads.length} requests`);
  assert.deepEqual(uncovered(result.words, truth), []);
  assert.ok(result.words.at(-1).endMs > totalMs - 1000);
});

test('an answer still cut off at the shortest length is an error, after a bounded number of requests', async () => {
  const { pieces, totalMs } = synthAudio(conversation(80));
  const service = fakeDiarizer({ status: () => 'incomplete' });
  await assert.rejects(labelSpeakers({ pieces, rate: RATE, diarizer: service }), { key: 'error.speakersIncomplete' });
  const lengths = service.uploads.map((u) => Math.round((u.samples.length * 1000) / RATE));
  assert.ok(Math.abs(lengths[0] - totalMs) < 1000);
  assert.equal(lengths.at(-1), OVERLAP_MS + MIN_STEP_MS);
  lengths.slice(1).forEach((ms, i) => {
    assert.ok(ms < lengths[i], `${ms} after ${lengths[i]}`);
  });
  assert.ok(lengths.length <= 5, `${lengths.length} requests`);
  assert.deepEqual(service.removed, service.analyzed);
});

test('a part that is already short is sent once more as it is before a cut-off answer is an error', async () => {
  const { pieces } = synthAudio(conversation(4));
  const service = fakeDiarizer({ status: () => 'incomplete' });
  await assert.rejects(labelSpeakers({ pieces, rate: RATE, diarizer: service }), { key: 'error.speakersIncomplete' });
  assert.equal(service.uploads.length, 2);
});

test('an answer with another status is an error', async () => {
  const { pieces } = synthAudio(conversation(4));
  await assert.rejects(labelSpeakers({ pieces, rate: RATE, diarizer: fakeDiarizer({ status: () => 'failed' }) }), {
    key: 'error.speakersStatus',
    params: { status: 'failed' },
  });
});

test('the upload is deleted when the analysis fails', async () => {
  const { pieces } = synthAudio(conversation(4));
  const service = fakeDiarizer({ fail: () => true });
  await assert.rejects(labelSpeakers({ pieces, rate: RATE, diarizer: service }), /analysis failed/);
  assert.deepEqual(service.removed, ['files/f1']);
});

test('cancelling stops before the next request and deletes what was uploaded', async () => {
  const { pieces } = synthAudio(conversation(120));
  const controller = new AbortController();
  const service = fakeDiarizer();
  const analyze = service.analyze;
  service.analyze = async (file, options) => {
    const answer = await analyze(file, options);
    controller.abort();
    return answer;
  };
  await assert.rejects(labelSpeakers({ pieces, rate: RATE, diarizer: service, signal: controller.signal }), {
    name: 'AbortError',
  });
  assert.equal(service.uploads.length, 1);
  assert.deepEqual(service.removed, ['files/f1']);
});

test('when the reference clips come back swapped, the overlap keeps each speaker under one label', async () => {
  const { pieces, truth } = synthAudio(conversation(60));
  const service = fakeDiarizer();
  const analyze = service.analyze;
  // From the second request on, the words of the clips (before the 2 s of silence that precedes the
  // part) get each other's label, as the service did in some runs.
  service.analyze = async (file, options) => {
    const answer = await analyze(file, options);
    const words = answer.steps[0].content[0].annotations;
    const part = words.findIndex(
      (w, i) => i && parseFloat(w.start_offset) - parseFloat(words[i - 1].end_offset) >= 1.9,
    );
    if (service.requests > 1 && part > 0) {
      const [a, b] = [...new Set(words.slice(0, part).map((w) => w.speaker))];
      for (const w of words.slice(0, part)) w.speaker = w.speaker === a ? b : a;
    }
    return answer;
  };
  const reports = [];
  const result = await labelSpeakers({
    pieces,
    rate: RATE,
    diarizer: service,
    maxMs: 10 * MIN,
    onPart: (r) => reports.push(r),
  });
  assert.equal(reports.length, 2);
  assert.deepEqual(
    reports[1].labels.map((l) => l.by),
    ['overlap', 'overlap'],
  );
  assert.equal(result.uncertain, false);
  // Every word of one real speaker has one label, and no label is used for two.
  const idOf = new Map();
  for (const w of result.words) {
    const real = truth.find((t) => t.startMs <= w.startMs && w.endMs <= t.endMs)?.speaker;
    if (real === undefined) continue;
    if (!idOf.has(real)) idOf.set(real, w.speaker);
    assert.equal(w.speaker, idOf.get(real), `at ${w.startMs} ms`);
  }
  assert.equal(new Set(idOf.values()).size, 2);
});

test('what decided each label is reported per part, with counts and no speech text', async () => {
  const { pieces } = synthAudio(conversation(60));
  const reports = [];
  await labelSpeakers({
    pieces,
    rate: RATE,
    diarizer: fakeDiarizer(),
    maxMs: 10 * MIN,
    onPart: (r) => reports.push(r),
  });
  assert.deepEqual(
    reports[0].labels.map((l) => l.by),
    ['new', 'new'],
  );
  for (const label of reports[1].labels) {
    assert.deepEqual(Object.keys(label), ['label', 'speaker', 'by', 'overlapWords', 'overlapShare']);
    assert.equal(label.by, 'overlap');
    assert.ok(label.overlapWords >= 20 && label.overlapShare === 1);
  }
  assert.ok(!JSON.stringify(reports).includes('"text"'), 'no text of the words');
});

// ---------- answers that are not whole ----------

// The turns of `truth` that the words do not cover: less than 90 % of a turn's length lies in words.
function uncovered(words, truth) {
  return truth.filter((turn) => {
    let ms = 0;
    for (const w of words) ms += Math.max(0, Math.min(w.endMs, turn.endMs) - Math.max(w.startMs, turn.startMs));
    return ms < 0.9 * (turn.endMs - turn.startMs);
  });
}
// Every real speaker has one label, no label is used for two, and no word is left without one.
function sameSpeakers(words, truth) {
  const idOf = new Map();
  for (const w of words) {
    assert.notEqual(w.speaker, null, `a speaker at ${w.startMs} ms`);
    const real = truth.find((t) => t.startMs <= w.startMs && w.endMs <= t.endMs)?.speaker;
    if (real === undefined) continue;
    if (!idOf.has(real)) idOf.set(real, w.speaker);
    assert.equal(w.speaker, idOf.get(real), `at ${w.startMs} ms`);
  }
  assert.equal(new Set(idOf.values()).size, idOf.size);
}
const steps = (reports) => reports.map((r) => `${r.taken.reason} ${r.taken.step}`);
// Answers whose words stop `ms` into the part (request time, after the clips).
const stopAfter = (ms, requests = () => true) => ({
  edit: (words, request) => {
    if (!requests(request)) return words;
    const from = partStartMs(words);
    return words.filter((w) => w.startMs < from + ms);
  },
});
const unlabelled = (words) => words.map((w) => ({ ...w, label: null }));

test('an answer that stops early with speech after it is gone on from its last word, and the words cover the whole recording', async () => {
  const { pieces, truth, totalMs } = synthAudio(conversation(60)); // about 15 minutes
  // The first answer stops at 290 s of the 600 s sent, as measured.
  const service = fakeDiarizer(stopAfter(290_000, (request) => request === 0));
  const reports = [];
  const progress = [];
  const used = [];
  const result = await labelSpeakers({
    pieces,
    rate: RATE,
    diarizer: service,
    maxMs: 10 * MIN,
    onPart: (r) => reports.push(r),
    onProgress: (p) => p.step === 'upload' && progress.push(`${p.part}/${p.parts}`),
    onUsage: (u) => used.push(u),
  });
  assert.equal(service.requests, 3, 'one more than the two parts planned');
  assert.equal(used.length, 3, 'every request is counted');
  assert.deepEqual(steps(reports), ['words resume', 'whole take', 'whole take']);
  assert.ok(Math.abs(reports[0].taken.takenMs - 289_000) <= 1000, 'taken up to just before the last word');
  assert.deepEqual(progress, ['1/2', '2/3', '3/3'], 'the number of parts grows, never below the part shown');
  assert.deepEqual(uncovered(result.words, truth), []);
  assert.ok(result.words.at(-1).endMs > totalMs - 1000);
  sameSpeakers(result.words, truth);
});

test('an answer that stops where the recording falls silent is whole', async () => {
  // Eight minutes of speech, two and a half of silence across the end of the first part, then speech.
  const turns = [...conversation(32), { speaker: null, ms: 150_000 }, ...conversation(10)];
  const { pieces, truth } = synthAudio(turns);
  const service = fakeDiarizer();
  const reports = [];
  const result = await labelSpeakers({
    pieces,
    rate: RATE,
    diarizer: service,
    maxMs: 10 * MIN,
    onPart: (r) => reports.push(r),
  });
  assert.equal(service.requests, 2, 'the parts planned, and no more');
  assert.deepEqual(steps(reports), ['whole take', 'whole take']);
  assert.ok(reports[0].taken.wordsMs < 9 * MIN, 'the words of the first part stopped well before its end');
  assert.deepEqual(uncovered(result.words, truth), []);
});

test('an answer whose labels stop early is used up to there, and the rest is labelled from there on', async () => {
  const { pieces, truth } = synthAudio(conversation(60));
  const service = fakeDiarizer({
    edit: (words, request) =>
      request === 0 ? words.map((w) => (w.startMs >= 200_000 ? { ...w, label: null } : w)) : words,
  });
  const reports = [];
  const result = await labelSpeakers({
    pieces,
    rate: RATE,
    diarizer: service,
    maxMs: 10 * MIN,
    onPart: (r) => reports.push(r),
  });
  // The parts after it are one and a half times as long as what was taken: 5 minutes, not 10.
  assert.equal(service.requests, 4);
  assert.deepEqual(steps(reports), ['labels resume', 'whole take', 'whole take', 'whole take']);
  assert.ok(Math.abs(reports[0].taken.takenMs - 200_000) <= 500);
  const next = Math.round(reports[0].taken.takenMs * SHORT_ANSWER_FACTOR);
  assert.ok(Math.abs(next - 5 * MIN) <= 1000);
  assert.deepEqual(
    reports.map((r) => r.maxMs),
    [10 * MIN, next, next, next],
  );
  assert.equal(reports[0].unknownWords, 0, 'the unlabelled words of that answer are not kept');
  // The reference clips and the overlap decide the speakers across the new joint.
  assert.ok(reports[1].referenceMs > 0);
  assert.deepEqual(
    reports[1].labels.map((l) => l.by),
    ['overlap', 'overlap'],
  );
  assert.equal(result.uncertain, false);
  assert.deepEqual(uncovered(result.words, truth), []);
  sameSpeakers(result.words, truth);
});

test('a few unlabelled words in the middle and at the end of an answer are kept without a speaker', async () => {
  const { pieces } = synthAudio(conversation(30));
  const service = fakeDiarizer({
    edit: (words) => words.map((w, i) => ((i >= 100 && i < 106) || i >= words.length - 10 ? { ...w, label: null } : w)),
  });
  const reports = [];
  const result = await labelSpeakers({ pieces, rate: RATE, diarizer: service, onPart: (r) => reports.push(r) });
  assert.equal(service.requests, 1);
  assert.deepEqual(steps(reports), ['whole take']);
  assert.equal(result.words.filter((w) => w.speaker == null).length, 16);
});

test('a part without labels is asked once more with a shorter cut, and its labels are used', async () => {
  const { pieces, truth } = synthAudio(conversation(30)); // about 7.5 minutes
  const service = fakeDiarizer({ edit: (words, request) => (request === 0 ? unlabelled(words) : words) });
  const reports = [];
  const used = [];
  const result = await labelSpeakers({
    pieces,
    rate: RATE,
    diarizer: service,
    onPart: (r) => reports.push(r),
    onUsage: (u) => used.push(u),
  });
  assert.equal(service.requests, 3, 'the first part again at half the length, then the rest');
  assert.equal(used.length, 3);
  assert.deepEqual(steps(reports), ['none retry', 'whole take', 'whole take']);
  const lengths = service.uploads.map((u) => (u.samples.length * 1000) / RATE);
  assert.ok(Math.abs(lengths[1] - lengths[0] / 2) < 1000);
  assert.deepEqual(service.removed, service.analyzed);
  assert.deepEqual(uncovered(result.words, truth), []);
  sameSpeakers(result.words, truth);
});

test('a part that comes back without labels twice keeps its words without a speaker, with two requests per part', async () => {
  const { pieces, truth } = synthAudio(conversation(60));
  const service = fakeDiarizer({ edit: unlabelled });
  const reports = [];
  const result = await labelSpeakers({
    pieces,
    rate: RATE,
    diarizer: service,
    maxMs: 10 * MIN,
    requireSpeakers: false,
    onPart: (r) => reports.push(r),
  });
  assert.equal(service.requests, 4);
  assert.deepEqual(steps(reports), ['none retry', 'none keepFirst', 'none retry', 'none keepFirst']);
  assert.ok(result.words.every((w) => w.speaker == null));
  assert.deepEqual(uncovered(result.words, truth), [], 'the first, longer answers are kept');
  // Labelling, which needs speakers, says none were found.
  await assert.rejects(labelSpeakers({ pieces, rate: RATE, diarizer: fakeDiarizer({ edit: unlabelled }) }), {
    key: 'error.speakersNone',
  });
});

test('answers that keep stopping early move on by at least the minimum step and stop being asked again', async () => {
  const { pieces, totalMs } = synthAudio(conversation(120)); // about 30 minutes, two parts planned
  const service = fakeDiarizer(stopAfter(100_000));
  const reports = [];
  await labelSpeakers({ pieces, rate: RATE, diarizer: service, onPart: (r) => reports.push(r) });
  // Three parts started where an answer stopped, then one is kept as it came, again and again; after
  // the first, the parts are of the shortest length an answer taken short leads to.
  const stretch = ['words resume', 'words resume', 'words resume', 'words keep'];
  assert.deepEqual(steps(reports), Array(5).fill(stretch).flat());
  assert.equal(service.requests, 20);
  assert.equal(MAX_EXTRA_REQUESTS, 3);
  assert.deepEqual(
    reports.map((r) => r.maxMs),
    [PART_MAX_MS, ...Array(19).fill(MIN_PART_MS)],
  );
  for (const r of reports.filter((r) => r.taken.step === 'resume')) {
    assert.ok(r.taken.takenMs >= OVERLAP_MS + MIN_STEP_MS, 'each part moves on');
  }
  assert.ok(service.uploads.every((u) => u.samples.length > 0));
  assert.ok(totalMs > 25 * MIN);
});

test('a shorter cut that comes back cut off keeps the first answer for that part', async () => {
  const { pieces, truth } = synthAudio(conversation(30));
  const service = fakeDiarizer({
    edit: (words, request) => (request === 0 ? unlabelled(words) : words),
    status: (request) => (request === 1 ? 'incomplete' : 'completed'),
  });
  const result = await labelSpeakers({ pieces, rate: RATE, diarizer: service, requireSpeakers: false });
  assert.equal(service.requests, 2);
  assert.deepEqual(uncovered(result.words, truth), []);
  assert.ok(result.words.every((w) => w.speaker == null));
});

test('a recording without speech or without audio is an error', async () => {
  const silent = synthAudio([{ speaker: null, ms: 5000 }]);
  await assert.rejects(labelSpeakers({ pieces: silent.pieces, rate: RATE, diarizer: fakeDiarizer() }), {
    key: 'error.speakersNone',
  });
  await assert.rejects(labelSpeakers({ pieces: [], rate: RATE, diarizer: fakeDiarizer() }), {
    key: 'error.speakersNoAudio',
  });
});

// ---------- the length of the parts ----------

// Minutes of audio sent, clips included.
const sentMinutes = (service) => service.uploads.reduce((n, u) => n + u.samples.length, 0) / RATE / 60;

// A service like the one measured on a 32.3-minute recording: a part over 23 minutes comes back with
// labels for its first 6.1 minutes only (the first request) or words for its first 6.3 minutes only
// (later ones); shorter parts come back whole.
function measuredService() {
  const service = fakeDiarizer({
    edit: (words, request) => {
      const from = partStartMs(words);
      const partMs = (service.uploads[request].samples.length * 1000) / RATE - from;
      if (partMs <= 23 * MIN) return words;
      if (request === 0) return words.map((w) => (w.startMs >= from + 6.1 * MIN ? { ...w, label: null } : w));
      return words.filter((w) => w.startMs < from + 6.3 * MIN);
    },
  });
  return service;
}

test('after an answer labelled for 6 of 25 minutes, the next parts are near that length and less audio is sent', async () => {
  const { pieces, truth, totalMs } = synthAudio(conversation(127));
  assert.ok(Math.abs(totalMs - 32.4 * MIN) < 0.1 * MIN);

  // Before: every part was sent at the full length again.
  const before = measuredService();
  const old = [];
  await labelSpeakers({
    pieces,
    rate: RATE,
    diarizer: before,
    shortAnswerFactor: Number.POSITIVE_INFINITY,
    onPart: (r) => old.push(r),
  });
  assert.deepEqual(steps(old), ['labels resume', 'words resume', 'whole take'], 'as measured');

  const service = measuredService();
  const reports = [];
  const progress = [];
  const result = await labelSpeakers({
    pieces,
    rate: RATE,
    diarizer: service,
    onPart: (r) => reports.push(r),
    onProgress: (p) => p.step === 'upload' && progress.push(`${p.part}/${p.parts}`),
  });
  assert.deepEqual(steps(reports), ['labels resume', 'whole take', 'whole take', 'whole take', 'whole take']);
  const next = Math.round(reports[0].taken.takenMs * SHORT_ANSWER_FACTOR);
  assert.ok(Math.abs(next - 9.15 * MIN) < 0.1 * MIN);
  assert.deepEqual(
    reports.map((r) => r.maxMs),
    [PART_MAX_MS, next, next, next, next],
  );
  assert.deepEqual(progress, ['1/2', '2/5', '3/5', '4/5', '5/5'], 'the count grows once, when the length changes');

  const [was, now] = [sentMinutes(before), sentMinutes(service)];
  assert.ok(was > 2.2 * (totalMs / MIN), `${was} minutes sent before`);
  assert.ok(now < 0.85 * was, `${now} minutes sent now, ${was} before`);
  assert.deepEqual(uncovered(result.words, truth), []);
  assert.ok(result.words.at(-1).endMs > totalMs - 1000);
  sameSpeakers(result.words, truth);
});

// Where the parts reported got to in the recording: each starts an overlap before the end of what
// was used of the one before (a part asked again starts where it did).
function reached(reports) {
  let startMs = 0;
  let endMs = 0;
  let first = 0;
  for (const r of reports) {
    const { step, takenMs } = r.taken;
    if (step === 'retry') {
      first = r.durationMs;
      continue;
    }
    endMs = startMs + (step === 'resume' ? takenMs : step === 'keepFirst' ? first : r.durationMs);
    startMs = endMs - OVERLAP_MS;
  }
  return endMs;
}

test('whatever the factor and wherever answers stop, the parts move on to the end of the recording', async () => {
  const { pieces, truth, totalMs } = synthAudio(conversation(160)); // about 41 minutes
  for (const factor of [1, 1.5, 2]) {
    for (const share of [0.2, 0.5, 0.9]) {
      for (const stop of ['labels', 'words']) {
        // Every answer stops `share` of the way into its part.
        const service = fakeDiarizer({
          edit: (words) => {
            const from = partStartMs(words);
            const cut = from + share * (words.at(-1).endMs - from);
            if (stop === 'words') return words.filter((w) => w.startMs < cut);
            return words.map((w) => (w.startMs >= cut ? { ...w, label: null } : w));
          },
        });
        const reports = [];
        const result = await labelSpeakers({
          pieces,
          rate: RATE,
          diarizer: service,
          shortAnswerFactor: factor,
          requireSpeakers: false,
          onPart: (r) => reports.push(r),
        });
        const name = `factor ${factor}, ${stop} stopping at ${share}`;
        assert.ok(service.requests < 60, `${name}: ${service.requests} requests`);
        assert.equal(reached(reports), totalMs, name);
        // The words of an answer kept as it came stop where they stopped; labels leave them all.
        if (stop === 'labels') assert.deepEqual(uncovered(result.words, truth), [], name);
        // The length never grows, and an answer taken short never leads below the minimum.
        const lengths = reports.filter((_, i) => reports[i - 1]?.taken.step !== 'retry').map((r) => r.maxMs);
        lengths.forEach((ms, i) => {
          assert.ok(ms >= MIN_PART_MS && ms <= (lengths[i - 1] ?? PART_MAX_MS), name);
        });
      }
    }
  }
});
