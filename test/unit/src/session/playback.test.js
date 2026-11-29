import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  fromBar,
  LIVE_LEAD_MS,
  leadFor,
  lineAt,
  lineCues,
  madeFromRecording,
  nextRecording,
  playbackTimeline,
  RECORDED_LEAD_MS,
  startOfLine,
  toBar,
} from '../../../../src/session/playback.js';
import { SEGMENT_LEAD_MS } from '../../../../src/session/speakers.js';

const rec = (elapsedStart, durationMs) => ({ elapsedStart, durationMs });
const line = (elapsed) => ({ elapsed });

// Two recordings: session time 0–10 s, a pause, then 30–50 s; on the bar 0–10 s and 10–30 s.
const two = () => playbackTimeline([rec(0, 10_000), rec(30_000, 20_000)], [10_000, 20_000]);

test('lines made while listening start a second early, the same assumption as speaker labels', () => {
  assert.equal(LIVE_LEAD_MS, SEGMENT_LEAD_MS);
  assert.ok(RECORDED_LEAD_MS >= 0 && RECORDED_LEAD_MS < LIVE_LEAD_MS);
});

test('a rebuilt or imported transcript is told from one made while listening', () => {
  assert.equal(madeFromRecording({}), false);
  assert.equal(madeFromRecording(null), false);
  assert.equal(madeFromRecording({ rebuilt: { madeAt: 1, model: 'm' } }), true);
  assert.equal(madeFromRecording({ imported: true }), true);
  assert.equal(leadFor({}), LIVE_LEAD_MS);
  assert.equal(leadFor({ rebuilt: { madeAt: 1 } }), RECORDED_LEAD_MS);
  assert.equal(leadFor({ imported: true }), RECORDED_LEAD_MS);
});

test('one recording fills the seek bar', () => {
  const t = playbackTimeline([rec(0, 60_000)], [60_000]);
  assert.deepEqual(t, {
    recordings: [{ elapsedStart: 0, elapsedEnd: 60_000, durationMs: 60_000, audioStartMs: 0 }],
    totalMs: 60_000,
  });
});

test('recordings follow each other on the seek bar, the pauses between them left out', () => {
  const t = two();
  assert.equal(t.totalMs, 30_000);
  assert.deepEqual(
    t.recordings.map((r) => [r.elapsedStart, r.elapsedEnd, r.audioStartMs, r.durationMs]),
    [
      [0, 10_000, 0, 10_000],
      [30_000, 50_000, 10_000, 20_000],
    ],
  );
});

test('the seek bar uses the probed length, whether longer or shorter than the time counted', () => {
  const t = playbackTimeline([rec(0, 10_000), rec(30_000, 20_000)], [10_400, 19_500]);
  assert.equal(t.totalMs, 29_900);
  assert.equal(t.recordings[1].audioStartMs, 10_400);
  // Lines belong to a recording for the longer of the two lengths.
  assert.equal(t.recordings[0].elapsedEnd, 10_400);
  assert.equal(t.recordings[1].elapsedEnd, 50_000);
});

test('a recording longer than its time never takes lines from the next one', () => {
  const t = playbackTimeline([rec(0, 10_000), rec(10_000, 5_000)], [10_600, 5_000]);
  assert.equal(t.recordings[0].elapsedEnd, 10_000);
  assert.deepEqual(startOfLine(line(10_200), t, { leadMs: 0 }), { recording: 1, positionMs: 200 });
});

test('a recording whose length is unknown has nothing to play', () => {
  const t = playbackTimeline([rec(0, 10_000), rec(30_000, 5_000), rec(40_000, 1_000)], [Number.NaN, 5_000]);
  assert.equal(t.recordings[2].durationMs, 0); // no length given
  assert.equal(t.recordings[0].durationMs, 0);
  assert.equal(t.totalMs, 5_000);
  assert.equal(startOfLine(line(5_000), t), null);
  assert.deepEqual(fromBar(t, 0), { recording: 1, positionMs: 0 });
});

test('a session without recordings has an empty seek bar and no line to play', () => {
  const t = playbackTimeline([], []);
  assert.deepEqual(t, { recordings: [], totalMs: 0 });
  assert.equal(fromBar(t, 0), null);
  assert.equal(toBar(t, 0, 0), null);
  assert.equal(startOfLine(line(1_000), t), null);
  assert.deepEqual(lineCues([line(1_000)], t), []);
  assert.equal(lineAt([], 0), null);
});

test('a position in a recording is found on the seek bar and back', () => {
  const t = two();
  assert.equal(toBar(t, 1, 5_000), 15_000);
  assert.deepEqual(fromBar(t, 15_000), { recording: 1, positionMs: 5_000 });
  assert.equal(toBar(t, 2, 0), null);
});

test('a position outside its recording is held to it', () => {
  const t = two();
  assert.equal(toBar(t, 0, -500), 0);
  assert.equal(toBar(t, 0, 12_000), 10_000);
});

test('on a boundary the seek bar is at the start of the next recording; at its end, the end of the last', () => {
  const t = two();
  assert.deepEqual(fromBar(t, 10_000), { recording: 1, positionMs: 0 });
  assert.deepEqual(fromBar(t, 9_999), { recording: 0, positionMs: 9_999 });
  assert.deepEqual(fromBar(t, 30_000), { recording: 1, positionMs: 20_000 });
  assert.deepEqual(fromBar(t, 0), { recording: 0, positionMs: 0 });
});

test('a seek bar position before the start or past the end is held to the bar', () => {
  const t = two();
  assert.deepEqual(fromBar(t, -100), { recording: 0, positionMs: 0 });
  assert.deepEqual(fromBar(t, 99_000), { recording: 1, positionMs: 20_000 });
  assert.equal(fromBar(t, Number.NaN), null);
});

test('after a recording ends, the next one with audio plays', () => {
  const t = playbackTimeline([rec(0, 1_000), rec(2_000, 1_000), rec(4_000, 1_000)], [1_000, 0, 1_000]);
  assert.equal(nextRecording(t, 0), 2);
  assert.equal(nextRecording(t, 2), null);
  assert.deepEqual(fromBar(t, 1_000), { recording: 2, positionMs: 0 });
});

test('pressing a line plays from a little before it, never before its recording', () => {
  const t = two();
  assert.deepEqual(startOfLine(line(5_000), t), { recording: 0, positionMs: 4_000 });
  assert.deepEqual(startOfLine(line(5_000), t, { leadMs: RECORDED_LEAD_MS }), {
    recording: 0,
    positionMs: 5_000 - RECORDED_LEAD_MS,
  });
  assert.deepEqual(startOfLine(line(30_400), t), { recording: 1, positionMs: 0 });
  assert.deepEqual(startOfLine(line(0), t), { recording: 0, positionMs: 0 });
});

test('a line where nothing was recorded has nowhere to play from', () => {
  const t = playbackTimeline([rec(5_000, 10_000), rec(30_000, 10_000)], [10_000, 10_000]);
  assert.equal(startOfLine(line(2_000), t), null); // before the first recording
  assert.equal(startOfLine(line(20_000), t), null); // between recordings
  assert.equal(startOfLine(line(40_000), t), null); // after the last
  assert.equal(startOfLine({}, t), null);
});

test('a line at the end of a recording shorter than its time plays while its speech is in the audio', () => {
  const t = playbackTimeline([rec(0, 10_000)], [9_500]);
  // Created after the audio ends, but its speech began a second earlier.
  assert.deepEqual(startOfLine(line(9_800), t), { recording: 0, positionMs: 8_800 });
  // Its speech too came after the audio's end.
  assert.equal(startOfLine(line(9_800), t, { leadMs: 0 }), null);
});

test('the lines that can be played are listed in order on the seek bar', () => {
  const t = two();
  const segments = [line(500), line(4_000), line(20_000), line(31_000), line(45_000)];
  assert.deepEqual(lineCues(segments, t), [
    { index: 0, recording: 0, positionMs: 0, barMs: 0 },
    { index: 1, recording: 0, positionMs: 3_000, barMs: 3_000 },
    { index: 3, recording: 1, positionMs: 0, barMs: 10_000 },
    { index: 4, recording: 1, positionMs: 14_000, barMs: 24_000 },
  ]);
});

test('the line being spoken is the last one started, and none before the first', () => {
  const t = two();
  const segments = [line(3_000), line(6_000), line(20_000), line(35_000)];
  const cues = lineCues(segments, t);
  assert.equal(lineAt(cues, 0), null);
  assert.equal(lineAt(cues, 1_999), null);
  assert.equal(lineAt(cues, 2_000), 0); // exactly at its start
  assert.equal(lineAt(cues, 4_999), 0);
  assert.equal(lineAt(cues, 5_000), 1);
  // In the next recording, before its first line: still the last line heard.
  assert.equal(lineAt(cues, toBar(t, 1, 1_000)), 1);
  assert.equal(lineAt(cues, toBar(t, 1, 4_000)), 3);
  assert.equal(lineAt(cues, 30_000), 3);
  assert.equal(lineAt(cues, Number.NaN), null);
});

test('pressing a line marks that line', () => {
  const t = two();
  const segments = [line(500), line(1_200), line(6_000), line(30_300), line(31_000)];
  const cues = lineCues(segments, t, { leadMs: LIVE_LEAD_MS });
  for (const cue of cues) {
    const start = startOfLine(segments[cue.index], t);
    const at = lineAt(cues, toBar(t, start.recording, start.positionMs));
    // Lines that start together are marked as the last of them.
    const together = cues.filter((c) => c.barMs === cue.barMs).at(-1).index;
    assert.equal(at, together);
  }
});

test('lines that start together give the same answer every time: the last of them', () => {
  const t = two();
  const cues = lineCues([line(4_000), line(4_000), line(4_000), line(8_000)], t);
  assert.equal(lineAt(cues, 3_000), 2);
  assert.equal(lineAt(cues, 6_999), 2);
  assert.equal(lineAt(cues, 7_000), 3);
});

test('a search over many lines finds the same line as reading them in order', () => {
  const t = playbackTimeline([rec(0, 600_000), rec(700_000, 600_000)], [600_000, 600_000]);
  const segments = Array.from({ length: 500 }, (_, i) => line(i * 2_600 + (i % 3) * 100));
  const cues = lineCues(segments, t);
  for (let bar = -1_000; bar <= t.totalMs + 1_000; bar += 777) {
    const linear = cues.filter((c) => c.barMs <= bar).at(-1)?.index ?? null;
    assert.equal(lineAt(cues, bar), linear);
  }
});
