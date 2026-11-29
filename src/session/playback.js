// Where a session's transcript lines are in its recordings, for playing them back: which recording
// and what position in it a line starts at, which line is being spoken at a playback position, and
// one seek bar over all the recordings. Pure, DOM-free arithmetic on numbers; the player itself
// (one <audio> element per recording) is the screen's.
//
// Two time bases:
//   session time: a line's `elapsed`, the session's active time (src/session/session-save.js). A
//     recording began at its `elapsedStart`; time inside it is added to that. Between two recordings
//     the session was stopped, or running with recording off, so some session time has no audio.
//   audio time: the position in the recordings played one after another, the pauses between them
//     left out (as in src/session/speakers.js). This is the seek bar: 0 is the start of the first
//     recording and totalMs the end of the last.
// A recording's length is the length of its audio as probed (probeAudio, src/session/audio-reader.js),
// not the time the session counted for it (its `durationMs`), which can be a little longer or
// shorter. Time inside a recording is taken to run from its start in both: position p in recording i
// is session time elapsedStart + p. A line belongs to the recording running at its `elapsed`: from
// its elapsedStart to the longer of the two lengths, but never into the next recording's time.
//
// The lead: how much earlier than a line's `elapsed` its speech began, so playback from a line starts
// that much earlier (never before its recording's start), and the same line is marked from there.
// A line made while listening gets its `elapsed` when the recognizer first heard it, after its first
// words were spoken (LIVE_LEAD_MS); a line of a transcript made from the recording (rebuilt or
// imported) has the time of its first word (RECORDED_LEAD_MS). Which one a session shows is told by
// madeFromRecording.

import { recordingTimeline, SEGMENT_LEAD_MS } from './speakers.js';

// The recognizer's delay before a line made while listening is created. An assumption shared with
// speaker labels (SEGMENT_LEAD_MS), not a measurement: replace both when the delay is measured.
export const LIVE_LEAD_MS = SEGMENT_LEAD_MS;
// A line made from the recording starts at its first word's time as the transcription model gave it.
// Those times are not measured against the audio, so playback starts a quarter second earlier: a word
// whose time is a little late still plays whole, and a quarter second of what came before costs the
// listener nothing.
export const RECORDED_LEAD_MS = 250;

/**
 * Whether the transcript a session shows was made from its recording (its lines carry the time of
 * their first word): it was rebuilt (`rebuilt`, removed when the transcript made while listening is
 * put back, src/session/rebuild.js) or the session was imported from a file (`imported`, whose every
 * transcript is made from the recording).
 */
export const madeFromRecording = (sess) => !!(sess?.imported || sess?.rebuilt);

/** The lead for the lines a session shows. */
export const leadFor = (sess) => (madeFromRecording(sess) ? RECORDED_LEAD_MS : LIVE_LEAD_MS);

const ms = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

/**
 * Where each recording is, in session time and on the seek bar. recordings: [{ elapsedStart,
 * durationMs }] in order (durationMs: the time the session counted for it); lengthsMs: the probed
 * length of each, in ms (a length that is missing or not a number counts as 0: nothing to play).
 * Returns { recordings: [{ elapsedStart, elapsedEnd, durationMs, audioStartMs }], totalMs }, where
 * durationMs is the probed length, audioStartMs where the recording starts on the seek bar, and
 * [elapsedStart, elapsedEnd) the session time whose lines belong to it.
 */
export function playbackTimeline(recordings, lengthsMs = []) {
  const placed = recordingTimeline(
    recordings.map((rec, i) => ({ elapsedStart: rec.elapsedStart ?? 0, durationMs: ms(lengthsMs[i]) })),
  );
  const out = placed.map((rec, i) => {
    const next = placed[i + 1];
    let elapsedEnd = rec.elapsedStart + Math.max(rec.durationMs, ms(recordings[i].durationMs));
    if (next && next.elapsedStart > rec.elapsedStart) elapsedEnd = Math.min(elapsedEnd, next.elapsedStart);
    return { ...rec, elapsedEnd };
  });
  const last = out.at(-1);
  return { recordings: out, totalMs: last ? last.audioStartMs + last.durationMs : 0 };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** The seek bar position of `positionMs` in recording `recording` (clamped to the recording), or null for no such recording. */
export function toBar(timeline, recording, positionMs) {
  const rec = timeline.recordings[recording];
  if (!rec || !Number.isFinite(positionMs)) return null;
  return rec.audioStartMs + clamp(positionMs, 0, rec.durationMs);
}

/**
 * The recording and position at seek bar position `barMs`: { recording, positionMs }, clamped to the
 * bar. A position on a boundary is the start of the recording that begins there; the end of the bar
 * is the end of the last recording. Recordings with no audio are never given. Null when nothing can
 * be played or `barMs` is not a number.
 */
export function fromBar(timeline, barMs) {
  if (!Number.isFinite(barMs)) return null;
  const recs = timeline.recordings;
  const at = clamp(barMs, 0, timeline.totalMs);
  let found = null;
  for (let i = 0; i < recs.length; i++) {
    if (!(recs[i].durationMs > 0)) continue;
    if (found !== null && recs[i].audioStartMs > at) break;
    found = i;
  }
  if (found === null) return null;
  const rec = recs[found];
  return { recording: found, positionMs: clamp(at - rec.audioStartMs, 0, rec.durationMs) };
}

/** The recording that plays after `recording` ends (the next one with audio), or null after the last. */
export function nextRecording(timeline, recording) {
  const recs = timeline.recordings;
  for (let i = recording + 1; i < recs.length; i++) if (recs[i].durationMs > 0) return i;
  return null;
}

/**
 * Where playback of a line starts: { recording, positionMs }, its `elapsed` less `leadMs`, never
 * before its recording's start. Null for a line in no recording (recording was off then, or the
 * session has none), with no `elapsed`, or whose start lies past the end of its recording's audio.
 */
export function startOfLine(segment, timeline, { leadMs = LIVE_LEAD_MS } = {}) {
  const elapsed = segment?.elapsed;
  if (!Number.isFinite(elapsed)) return null;
  const recording = timeline.recordings.findIndex((r) => elapsed >= r.elapsedStart && elapsed < r.elapsedEnd);
  if (recording < 0) return null;
  const rec = timeline.recordings[recording];
  const positionMs = Math.max(0, elapsed - leadMs - rec.elapsedStart);
  return positionMs < rec.durationMs ? { recording, positionMs } : null;
}

/**
 * The lines that can be played, with where they start: [{ index, recording, positionMs, barMs }]
 * (index: the line's place in `segments`), in order of barMs and, for lines that start together, of
 * index. What lineAt searches.
 */
export function lineCues(segments, timeline, { leadMs = LIVE_LEAD_MS } = {}) {
  const cues = [];
  segments.forEach((segment, index) => {
    const start = startOfLine(segment, timeline, { leadMs });
    if (start) cues.push({ index, ...start, barMs: toBar(timeline, start.recording, start.positionMs) });
  });
  return cues.sort((a, b) => a.barMs - b.barMs || a.index - b.index);
}

/**
 * The line being spoken at seek bar position `barMs`: the index of the last line (by lineCues order)
 * that starts at or before it, or null before the first line. Of lines that start together, the last
 * one. Binary search over `cues` (lineCues()).
 */
export function lineAt(cues, barMs) {
  if (!Number.isFinite(barMs)) return null;
  let lo = 0;
  let hi = cues.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].barMs <= barMs) lo = mid + 1;
    else hi = mid;
  }
  return lo ? cues[lo - 1].index : null;
}
