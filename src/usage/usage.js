// What a session used of the Gemini API, counted so that its cost can be estimated (src/usage/pricing.js).
// Pure functions, DOM-free. Every function returns a new record and leaves its arguments unchanged.
//
// A usage record is plain JSON:
//   {
//     version: 1,
//     transcription: { [model]: { listeningMs, textMs?, textTokens? } },
//     translation:   { [model]: { requests, inputTokens, outputTokens } },
//     summary:       { [model]: { requests, inputTokens, outputTokens } },
//     diarization:   { [model]: { requests, inputTokens, outputTokens } },  (a transcript made from a recording)
//     question:      { [model]: { requests, inputTokens, outputTokens } },  (questions about a meeting)
//   }
// A record written before `diarization` or `question` existed reads as having none of it; a new kind
// keeps the version, since an older record is still read correctly.
// The live transcription reports no tokens. textTokens is an estimate from the text it recognized
// (src/usage/text-tokens.js) during textMs of the listening time; the rest of it, in records from before
// the text was counted, has no such estimate. Both are left out while they are zero.
// Output tokens include thinking tokens, which are billed as output.

export const USAGE_VERSION = 1;

/** Kinds counted in tokens; transcription is counted in listening time. */
export const TOKEN_KINDS = ['translation', 'summary', 'diarization', 'question'];

const KINDS = ['transcription', ...TOKEN_KINDS];

/** A record with nothing used. */
export function emptyUsage() {
  return { version: USAGE_VERSION, transcription: {}, translation: {}, summary: {}, diarization: {}, question: {} };
}

function count(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

function checkModel(model) {
  if (typeof model !== 'string' || !model || model === '__proto__') throw new TypeError('A model name is needed');
}

/**
 * The tokens of one response, from the API's `usageMetadata` (GenerateContentResponse.usageMetadata):
 * `promptTokenCount` is input; `candidatesTokenCount` plus `thoughtsTokenCount` is output. Missing, negative
 * or non-numeric fields count as 0, and anything but an object gives zeros. For a streamed response, pass the
 * usageMetadata of the last chunk.
 */
export function usageFromMetadata(usageMetadata) {
  const md = usageMetadata && typeof usageMetadata === 'object' ? usageMetadata : {};
  return {
    inputTokens: count(md.promptTokenCount),
    outputTokens: count(md.candidatesTokenCount) + count(md.thoughtsTokenCount),
  };
}

/** Adds one request of `kind` ('translation', 'summary', 'diarization' or 'question') to `model`, with the tokens in `usageMetadata`. */
export function addTokens(usage, kind, model, usageMetadata) {
  if (!TOKEN_KINDS.includes(kind)) throw new TypeError(`Unknown token kind: ${kind}`);
  checkModel(model);
  const { inputTokens, outputTokens } = usageFromMetadata(usageMetadata);
  return addUsage(usage, { [kind]: { [model]: { requests: 1, inputTokens, outputTokens } } });
}

/**
 * Adds `ms` milliseconds of listening with the transcription `model`. textTokens: the tokens estimated for
 * the text recognized meanwhile, 0 for silence; left out when the text was not counted. Throws a
 * RangeError for a bad duration.
 */
export function addListening(usage, model, ms, textTokens) {
  checkModel(model);
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) throw new RangeError('Listening time must be ms >= 0');
  return addUsage(usage, {
    transcription: { [model]: { listeningMs: ms, ...(textTokens !== undefined && { textMs: ms, textTokens }) } },
  });
}

function addEntries(kind, a = {}, b = {}) {
  const fields = kind === 'transcription' ? ['listeningMs'] : ['requests', 'inputTokens', 'outputTokens'];
  const sum = {};
  for (const source of [a, b]) {
    if (!source || typeof source !== 'object') continue;
    for (const [model, entry] of Object.entries(source)) {
      if (model === '__proto__' || !entry || typeof entry !== 'object') continue;
      sum[model] ??= Object.fromEntries(fields.map((field) => [field, 0]));
      for (const field of fields) sum[model][field] += count(entry[field]);
      if (kind !== 'transcription') continue;
      for (const field of ['textMs', 'textTokens']) {
        const total = count(sum[model][field]) + count(entry[field]);
        if (total) sum[model][field] = total;
      }
    }
  }
  return sum;
}

/**
 * The sum of two records, for example to total several sessions. Either may be partial (a missing kind or
 * field counts as nothing; a negative or non-numeric count as 0). Throws a RangeError for a record of a newer
 * version than this code knows.
 */
export function addUsage(a, b) {
  for (const record of [a, b]) {
    if (record?.version > USAGE_VERSION) throw new RangeError(`Usage record version ${record.version} is not known`);
  }
  const result = { version: USAGE_VERSION };
  for (const kind of KINDS) result[kind] = addEntries(kind, a?.[kind], b?.[kind]);
  return result;
}

/**
 * Takes `b` out of `a`, never below zero: `left` is what remains of `a`, `rest` the part of `b` that `a`
 * did not have. Both are records of this version; partial or malformed input reads as in addUsage.
 */
export function subtractUsage(a, b) {
  const left = addUsage(a, emptyUsage());
  const rest = addUsage(b, emptyUsage());
  for (const kind of KINDS) {
    for (const [model, entry] of Object.entries(rest[kind])) {
      const have = left[kind][model];
      if (!have) continue;
      for (const field of Object.keys(entry)) {
        if (!have[field]) continue;
        const taken = Math.min(have[field], entry[field]);
        have[field] -= taken;
        entry[field] -= taken;
      }
    }
  }
  return { left, rest };
}
