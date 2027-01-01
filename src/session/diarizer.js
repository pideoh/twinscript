// Tells the speakers of a recording apart with the transcription model: uploads the audio of each
// part (Files API, resumable upload), asks for a verbatim transcript with speaker labels and word
// times (Interactions API), and deletes the upload again. DOM-free; the logic of parts, reference
// clips and labels is in speakers.js.

import { RateLimitError } from '../translation/translator.js';
import { MessageError } from '../ui/message-error.js';
import {
  answerCoverage,
  answerStep,
  chooseClips,
  halfCut,
  isSilence,
  mergeWords,
  nextPart,
  nextPartMax,
  numberSpeakers,
  OVERLAP_MS,
  PART_MAX_MS,
  partAudio,
  piecesMs,
  planParts,
  referenceLayout,
  resolvePart,
  SAMPLE_RATE,
  SHORT_ANSWER_FACTOR,
  takeAnswer,
  usageFromAnswer,
  wavBytes,
  wordsFromAnswer,
} from './speakers.js';

export const MODEL = 'gemini-3.5-transcribe';
export const HOST = 'https://generativelanguage.googleapis.com';
export const WAV = 'audio/wav';
const POLL_MS = 2_000;
const MAX_POLLS = 150; // five minutes

// ---------- requests ----------

/** Starts a resumable upload of `size` bytes; the answer's x-goog-upload-url takes the bytes. */
export function uploadStartRequest(apiKey, { size, mime = WAV, displayName = 'twinscript-speakers' }) {
  return {
    url: `${HOST}/upload/v1beta/files`,
    init: {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
        'X-Goog-Upload-Protocol': 'resumable',
        'X-Goog-Upload-Command': 'start',
        'X-Goog-Upload-Header-Content-Length': String(size),
        'X-Goog-Upload-Header-Content-Type': mime,
      },
      body: JSON.stringify({ file: { display_name: displayName } }),
    },
  };
}

/** Sends all the bytes to the address the start request gave, and finishes the upload. */
export function uploadBytesRequest(uploadUrl, bytes) {
  let url;
  try {
    url = new URL(uploadUrl);
  } catch {
    throw new MessageError('error.speakersUpload', { status: 0, message: 'no upload address' });
  }
  // The recording goes nowhere but the API.
  if (url.origin !== HOST) throw new MessageError('error.speakersUpload', { status: 0, message: 'unexpected address' });
  return {
    url: url.href,
    init: {
      method: 'POST',
      headers: { 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' },
      body: bytes,
    },
  };
}

const fileUrl = (name) => {
  if (!/^files\/[\w-]+$/.test(String(name)))
    throw new MessageError('error.speakersUpload', { status: 0, message: 'bad file name' });
  return `${HOST}/v1beta/${name}`;
};

/** Reads an uploaded file's state. */
export const fileRequest = (apiKey, name) => ({
  url: fileUrl(name),
  init: { method: 'GET', headers: { 'x-goog-api-key': apiKey } },
});

/** Deletes an uploaded file. */
export const deleteFileRequest = (apiKey, name) => ({
  url: fileUrl(name),
  init: { method: 'DELETE', headers: { 'x-goog-api-key': apiKey } },
});

/** Asks for the speakers of an uploaded file, with the time of every word. */
export function interactionRequest(apiKey, { uri, mime = WAV }) {
  return {
    url: `${HOST}/v1beta/interactions`,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        model: `models/${MODEL}`,
        input: [{ type: 'audio', uri, mime_type: mime }],
        generation_config: {
          transcription_config: {
            mode: { type: 'verbatim', diarization_mode: 'speaker', timestamp_granularities: ['word'] },
          },
        },
      }),
    },
  };
}

/** An answer as the labeling uses it: { status, words, usage }; a missing status counts as completed. */
export function readAnswer(answer) {
  const status = typeof answer?.status === 'string' ? answer.status : 'completed';
  return { status, words: wordsFromAnswer(answer), usage: usageFromAnswer(answer) };
}

// ---------- the service ----------

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
      },
      { once: true },
    );
  });

async function failure(res, key) {
  const detail = await res.text().catch(() => '');
  if (res.status === 429) return new RateLimitError('error.speakersRateLimit');
  let message = detail;
  try {
    message = JSON.parse(detail).error.message;
  } catch {
    /* keep raw */
  }
  return new MessageError(key, { status: res.status, message: String(message).slice(0, 200) });
}

export class GeminiDiarizer {
  constructor({ apiKey, fetch = (...args) => globalThis.fetch(...args), pollMs = POLL_MS }) {
    this.apiKey = apiKey;
    this.fetch = fetch;
    this.pollMs = pollMs;
  }

  async #send({ url, init }, signal, key) {
    const res = await this.fetch(url, { ...init, signal });
    if (!res.ok) throw await failure(res, key);
    return res;
  }

  // Uploads `bytes` and waits until the file can be used. Resolves with { name, uri, mime }.
  async upload(bytes, { mime = WAV, displayName, signal } = {}) {
    const start = await this.#send(
      uploadStartRequest(this.apiKey, { size: bytes.byteLength, mime, displayName }),
      signal,
      'error.speakersUpload',
    );
    const res = await this.#send(
      uploadBytesRequest(start.headers.get('x-goog-upload-url'), bytes),
      signal,
      'error.speakersUpload',
    );
    let file = (await res.json())?.file;
    if (!file?.name) throw new MessageError('error.speakersUpload', { status: res.status, message: 'no file' });
    // From here the file exists: anything that stops the wait deletes it.
    const { name } = file;
    try {
      for (let polls = 0; file.state === 'PROCESSING'; polls++) {
        if (polls >= MAX_POLLS)
          throw new MessageError('error.speakersUpload', { status: 0, message: 'still processing' });
        await sleep(this.pollMs, signal);
        file = await (await this.#send(fileRequest(this.apiKey, name), signal, 'error.speakersUpload')).json();
      }
      if (file.state && file.state !== 'ACTIVE') {
        throw new MessageError('error.speakersUpload', { status: 0, message: `file ${file.state}`.toLowerCase() });
      }
    } catch (err) {
      await this.remove({ name });
      throw err;
    }
    return { name, uri: file.uri, mime };
  }

  // The answer for an uploaded file, as JSON.
  async analyze(file, { signal } = {}) {
    const res = await this.#send(interactionRequest(this.apiKey, file), signal, 'error.speakersAnalyze');
    return res.json();
  }

  // Deletes an upload. Never throws, and is not cancelled with the labeling.
  async remove(file) {
    try {
      const { url, init } = deleteFileRequest(this.apiKey, file.name);
      await this.fetch(url, init);
    } catch {
      /* the service deletes uploads by itself after a while */
    }
  }
}

// ---------- the whole recording ----------

/**
 * Labels the speakers of a recording. pieces: [{ samples: Int16Array }] at `rate`, played one after
 * another (audio time). diarizer: upload / analyze / remove as GeminiDiarizer. onProgress({ step:
 * 'upload' | 'analyze', part, parts }); onUsage(usageMetadata, model) for every answer; onPart(report)
 * with what each answer found and how far it was taken (no speech text). A part whose answer is cut
 * off ('incomplete') is asked again at half the length, and again at half of that, until it cannot be
 * made shorter (halfCut); only then is a cut-off answer an error. A completed answer is taken only as far as it is good, and the next part starts there (see
 * speakers.js: answerCoverage, takeAnswer, answerStep); every request is counted through onUsage,
 * and the number of parts in onProgress grows when that happens. Parts are at most `maxMs` long,
 * less after an answer cut off or taken short (speakers.js: nextPartMax, with `shortAnswerFactor`).
 * Every upload is deleted, also when a request fails or `signal` aborts. requireSpeakers: false
 * accepts a recording in which no word could be given a speaker (for a transcript, which needs the
 * words more than the speakers).
 * Resolves with { speakers: [{ id, name }], words: [{ startMs, endMs, speaker, text, space? }], uncertain },
 * the words in audio time; speaker null: unknown.
 */
export async function labelSpeakers({
  pieces,
  rate = SAMPLE_RATE,
  diarizer,
  signal,
  onProgress = () => {},
  onUsage = () => {},
  onPart = () => {},
  maxMs = PART_MAX_MS,
  overlapMs = OVERLAP_MS,
  shortAnswerFactor = SHORT_ANSWER_FACTOR,
  requireSpeakers = true,
}) {
  const totalMs = Math.floor(piecesMs(pieces, rate));
  if (totalMs <= 0) throw new MessageError('error.speakersNoAudio');
  let words = [];
  let order = []; // speaker ids in the order they were first heard
  let uncertain = false;
  let startMs = 0;
  let partMax = maxMs; // the longest part from here on (nextPartMax)
  let index = 0;
  let extra = 0; // requests made in this stretch because an answer was not whole
  const silentAfter = (fromMs, toMs) => isSilence(pieces, fromMs, toMs, rate);
  for (;;) {
    let cutMs = partMax; // the longest this request's part may be
    let part = nextPart(startMs, totalMs, { maxMs: cutMs, overlapMs });
    let retried = false;
    let first = null; // the first answer for this start, when it was asked again with a shorter cut
    let result;
    let endMs;
    for (;;) {
      signal?.throwIfAborted();
      // This part and the ones still planned after it: grows when an answer is taken short.
      const rest =
        part.endMs >= totalMs ? 0 : planParts(totalMs - (part.endMs - overlapMs), { maxMs: partMax, overlapMs }).length;
      const parts = index + 1 + rest;
      const clips = index ? chooseClips(words, { speakers: order }) : [];
      const layout = referenceLayout(clips);
      const bytes = wavBytes(partAudio(pieces, part, layout, rate), rate);
      onProgress({ step: 'upload', part: index + 1, parts });
      const file = await diarizer.upload(bytes, { mime: WAV, displayName: `twinscript-part-${index + 1}`, signal });
      let answer;
      try {
        onProgress({ step: 'analyze', part: index + 1, parts });
        answer = readAnswer(await diarizer.analyze(file, { signal }));
      } finally {
        await diarizer.remove(file);
      }
      try {
        onUsage(answer.usage, MODEL);
      } catch {
        /* counting must never break the labeling */
      }
      if (answer.status === 'incomplete' && first) {
        // The shorter cut came back cut off: the first answer for this start is kept as it came.
        ({ result, part } = first);
        endMs = part.endMs;
        extra = 0;
        order = [...order, ...result.added];
        break;
      }
      if (answer.status === 'incomplete') {
        // Again with half as much, as often as that is shorter (a part that is short already is sent
        // once more as it is). Later parts get shorter too, but not as short as this one may have to.
        const sentMs = part.endMs - part.startMs;
        partMax = nextPartMax(partMax, { reason: 'incomplete', sentMs }, { overlapMs });
        cutMs = halfCut(sentMs, { overlapMs });
        const shorter = nextPart(startMs, totalMs, { maxMs: cutMs, overlapMs });
        if (retried && shorter.endMs >= part.endMs) throw new MessageError('error.speakersIncomplete');
        retried = true;
        part = shorter;
        continue;
      }
      if (answer.status !== 'completed') throw new MessageError('error.speakersStatus', { status: answer.status });
      let count = order.length;
      result = resolvePart(answer.words, layout, part, {
        previous: words,
        overlapMs,
        newSpeaker: () => `p${++count}`,
      });
      const coverage = answerCoverage(answer.words, layout, part);
      const take = takeAnswer(coverage, part, { silentAfter, overlapMs });
      // A different cut of the same start: half as long (as for a cut-off answer), this time only.
      const shorterMs = halfCut(part.endMs - part.startMs, { overlapMs });
      const shorter = nextPart(startMs, totalMs, { maxMs: shorterMs, overlapMs });
      let step = answerStep(take, { retried, extra, canRetry: shorter.endMs < part.endMs });
      // When the shorter cut does not help either, the first answer for this start is kept as it came.
      if (step === 'keep' && first) step = 'keepFirst';
      endMs = step === 'resume' ? take.endMs : part.endMs;
      if (step === 'resume') result.words = result.words.filter((w) => (w.startMs + w.endMs) / 2 < endMs);
      onPart({
        part: index + 1,
        parts,
        maxMs: cutMs, // the longest this part could be; durationMs is shorter at the end of the recording
        durationMs: part.endMs - part.startMs,
        // How far this answer was taken and why: reason 'whole', 'words' (they stopped), 'labels' (they
        // stopped) or 'none' (no labels); step 'take', 'resume' (the next part starts takenMs into
        // this one, less the overlap), 'retry' (asked again with a shorter cut), 'keep' (taken as it
        // came) or 'keepFirst' (not used: the first answer for this start is taken as it came).
        taken: {
          reason: take.reason,
          step,
          takenMs: step === 'keepFirst' ? 0 : endMs - part.startMs,
          wordsMs: coverage.wordsEndMs - part.startMs,
          labelsMs: coverage.labelsEndMs - part.startMs,
          tailWords: coverage.tail?.words ?? 0,
        },
        referenceMs: layout.refMs,
        words: result.words.length,
        speakers: new Set(result.words.map((w) => w.speaker).filter((s) => s != null)).size,
        unknownWords: result.words.filter((w) => w.speaker == null).length,
        clips: result.clips.map(({ speaker, words: n, share, ok, reason }) => ({
          speaker,
          words: n,
          share,
          ok,
          reason,
        })),
        labels: result.labels, // what decided each label: overlap, clip, unknown or new
        overlap: result.overlap,
        uncertain: result.uncertain,
      });
      if (step === 'retry') {
        first = { result, part };
        retried = true;
        extra++;
        cutMs = shorterMs;
        part = shorter;
        continue;
      }
      if (step === 'keepFirst') {
        ({ result, part } = first);
        endMs = part.endMs;
      }
      // A part started where this answer stopped is one more request of this stretch, and it and
      // the parts after it are sent near the length this answer was taken to; an answer taken as it
      // came ends the stretch.
      if (step === 'resume') {
        const sentMs = part.endMs - part.startMs;
        const taken = { reason: take.reason, sentMs, takenMs: endMs - part.startMs };
        partMax = nextPartMax(partMax, taken, { factor: shortAnswerFactor, overlapMs });
      }
      extra = step === 'resume' ? extra + 1 : 0;
      order = [...order, ...result.added];
      break;
    }
    uncertain ||= result.uncertain;
    words = index ? mergeWords(words, result.words, part.startMs, part.startMs + overlapMs) : result.words;
    index++;
    if (endMs >= totalMs) break;
    startMs = endMs - overlapMs;
  }
  if (requireSpeakers ? !words.some((w) => w.speaker != null) : !words.length) {
    throw new MessageError('error.speakersNone');
  }
  const numbered = numberSpeakers(words);
  return { speakers: numbered.speakers, words: numbered.words, uncertain };
}
