import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyRebuilt,
  applyRestored,
  canRebuild,
  canRestore,
  keepNames,
  madeBeforeChange,
  putBack,
  snapshot,
  transcriptOf,
  unrecordedLines,
  withUnrecorded,
} from '../../../../src/session/rebuild.js';

const recorded = (extra = {}) => ({
  id: 's',
  title: 'Shall we start with',
  customTitle: false,
  segments: [{ id: 'a', elapsed: 1000, src: 'Shall we start with the budget?', tgt: '予算から？' }],
  recordings: [{ id: 'r1', elapsedStart: 0, durationMs: 20_000 }],
  ...extra,
});

test('rebuilding is offered for a stopped session with a recording, also one without lines, in the demo too', () => {
  assert.equal(canRebuild(recorded(), false), true);
  assert.equal(canRebuild(recorded({ segments: [] }), false), true, 'a recording whose live transcript is empty');
  assert.equal(canRebuild(recorded(), true), false, 'not while listening');
  assert.equal(canRebuild(recorded(), false, true), true, 'the demo flag the rule once took changes nothing');
  assert.equal(canRebuild(recorded({ recordings: [] }), false), false, 'no recording');
  assert.equal(canRebuild(recorded({ recordings: [{ id: 'r', durationMs: 0 }] }), false), false, 'an empty one');
  assert.equal(canRebuild(null, false), false);
});

test('restoring is offered only while the transcript made while listening is kept, and not while listening', () => {
  assert.equal(canRestore(recorded(), false), false);
  assert.equal(canRestore(recorded({ rebuilt: { madeAt: 5 } }), false), true);
  assert.equal(canRestore(recorded({ rebuilt: { madeAt: 5 } }), true), false);
});

test('what was made before the transcript was replaced is told apart from what was made after', () => {
  const sess = recorded({ transcriptChangedAt: 100 });
  assert.equal(madeBeforeChange(sess, 99), true);
  assert.equal(madeBeforeChange(sess, 100), false);
  assert.equal(madeBeforeChange(sess, 150), false);
  assert.equal(madeBeforeChange(recorded(), 99), false, 'never replaced');
});

const labels = { speakers: [{ id: 's1', name: 'Aiko' }], madeAt: 3, uncertain: false, model: 'm' };
const rebuiltLines = [
  { id: 'n1', elapsed: 900, src: 'Shall we start with the budget?', tgt: 'X', speaker: 's1' },
  { id: 'n2', elapsed: 4000, src: 'Yes.', tgt: 'Y', speaker: 's2' },
];
const speakers = [
  { id: 's1', name: 'Aiko' },
  { id: 's2', name: '' },
];

test('a rebuild keeps the transcript made while listening, with its speakers, and takes its place; the title stays', () => {
  const sess = recorded({ speakerLabels: labels });
  const live = sess.segments;
  const kept = applyRebuilt(sess, { segments: rebuiltLines, speakers, uncertain: true, model: 'tx', now: 50 });
  assert.deepEqual(kept, { segments: live, speakerLabels: labels, keptAt: 50 });
  assert.equal(sess.segments, rebuiltLines);
  assert.deepEqual(sess.speakerLabels, { speakers, madeAt: 50, uncertain: true, model: 'tx' });
  assert.deepEqual(sess.rebuilt, { madeAt: 50, model: 'tx' });
  assert.equal(sess.transcriptChangedAt, 50);
  assert.equal(sess.title, 'Shall we start with');
  assert.equal(sess.customTitle, true, 'not made again from the new first line');
});

test('rebuilding a rebuilt transcript keeps the one made while listening as it is', () => {
  const sess = recorded({ rebuilt: { madeAt: 10, model: 'tx' } });
  assert.equal(applyRebuilt(sess, { segments: rebuiltLines, speakers: [], model: 'tx', now: 60 }), undefined);
  assert.equal(sess.speakerLabels, undefined, 'no speakers told apart: no labels');
  assert.equal(sess.rebuilt.madeAt, 60);
});

test('restoring puts the kept transcript back with its speakers and drops the rebuilt one', () => {
  const sess = recorded({ speakerLabels: labels });
  const kept = applyRebuilt(sess, { segments: rebuiltLines, speakers, model: 'tx', now: 50 });
  applyRestored(sess, kept, 70);
  assert.deepEqual(transcriptOf(sess), { segments: kept.segments, speakerLabels: labels });
  assert.equal(sess.rebuilt, undefined);
  assert.equal(sess.transcriptChangedAt, 70);
  applyRestored(sess, { segments: [], speakerLabels: null }, 80);
  assert.equal(sess.speakerLabels, undefined);
});

test('a swap that cannot be saved is put back exactly, fields that were absent included', () => {
  const sess = recorded();
  const before = structuredClone(sess);
  const snap = snapshot(sess);
  applyRebuilt(sess, { segments: rebuiltLines, speakers, model: 'tx', now: 50 });
  putBack(sess, snap);
  assert.deepEqual(sess, before);
});

// ---------- names ----------

// An earlier transcript of a 20-second recording: Aiko speaks the first and third lines, Ben the
// second and fourth (lines five seconds apart).
const earlier = {
  segments: [
    { elapsed: 1000, speaker: 'a' },
    { elapsed: 6000, speaker: 'b' },
    { elapsed: 11_000, speaker: 'a' },
    { elapsed: 16_000, speaker: 'b' },
  ],
  speakerLabels: {
    speakers: [
      { id: 'a', name: 'Aiko' },
      { id: 'b', name: 'Ben' },
    ],
  },
};
const recordings = [{ elapsedStart: 0, durationMs: 20_000 }];
// Words of `speaker` every half second over [fromMs, toMs).
const wordsOf = (speaker, fromMs, toMs) =>
  Array.from({ length: (toMs - fromMs) / 500 }, (_, i) => ({
    startMs: fromMs + i * 500,
    endMs: fromMs + i * 500 + 400,
    speaker,
  }));
const two = [
  { id: 's1', name: '' },
  { id: 's2', name: '' },
];

test('names carry over to the new speakers that match the earlier ones', () => {
  const words = [
    ...wordsOf('s1', 0, 5000),
    ...wordsOf('s2', 5000, 10_000),
    ...wordsOf('s1', 10_000, 15_000),
    ...wordsOf('s2', 15_000, 20_000),
  ];
  assert.deepEqual(keepNames(earlier, { speakers: two, words, recordings }), [
    { id: 's1', name: 'Aiko' },
    { id: 's2', name: 'Ben' },
  ]);
});

test('a speaker added by hand is not carried over to the rebuilt transcript', () => {
  const words = [
    ...wordsOf('s1', 0, 5000),
    ...wordsOf('s2', 5000, 10_000),
    ...wordsOf('s1', 10_000, 15_000),
    ...wordsOf('s2', 15_000, 20_000),
  ];
  const byHand = {
    ...earlier,
    speakerLabels: {
      speakers: [
        { id: 'a', name: 'Aiko' },
        { id: 'b', name: 'Ben', byHand: true },
      ],
    },
  };
  assert.deepEqual(keepNames(byHand, { speakers: two, words, recordings }), [
    { id: 's1', name: 'Aiko' },
    { id: 's2', name: '' },
  ]);
});

test('a new speaker heard about as much in both earlier speakers lines gets no name', () => {
  const words = [...wordsOf('s1', 0, 10_000), ...wordsOf('s2', 10_000, 15_000)];
  assert.deepEqual(keepNames(earlier, { speakers: two, words, recordings }), [
    { id: 's1', name: '' },
    { id: 's2', name: 'Aiko' },
  ]);
});

test('two new speakers that both match one earlier speaker get no name: which one it is cannot be told', () => {
  const words = [...wordsOf('s1', 0, 4000), ...wordsOf('s2', 10_000, 14_000)];
  assert.deepEqual(keepNames(earlier, { speakers: two, words, recordings }), two);
});

test('a speaker heard for too few words is not matched; unnamed earlier speakers give nothing', () => {
  const words = [...wordsOf('s1', 0, 1000), ...wordsOf('s2', 5000, 10_000)];
  assert.deepEqual(keepNames(earlier, { speakers: two, words, recordings }), [
    { id: 's1', name: '' },
    { id: 's2', name: 'Ben' },
  ]);
  const unnamed = { ...earlier, speakerLabels: { speakers: [{ id: 'a', name: '' }] } };
  assert.deepEqual(keepNames(unnamed, { speakers: two, words, recordings }), two);
  assert.deepEqual(keepNames({ segments: [], speakerLabels: null }, { speakers: two, words, recordings }), two);
});

// A session recorded from 0 to 10 s and from 30 to 40 s; listened to without recording in between.
const GAP = [
  { elapsedStart: 0, durationMs: 10_000 },
  { elapsedStart: 30_000, durationMs: 10_000 },
];
const line = (id, elapsed, extra) => ({ id, elapsed, src: `${id}.`, tgt: `訳:${id}`, ...extra });

test('the lines of a stretch without a recording are told from the recorded ones', () => {
  const segments = [
    line('a', 0),
    line('b', 9999),
    line('c', 10_000),
    line('d', 29_999),
    line('e', 30_000),
    line('f', 50_000),
  ];
  assert.deepEqual(
    unrecordedLines({ segments, recordings: GAP }).map((s) => s.id),
    ['c', 'd', 'f'],
  );
  assert.deepEqual(unrecordedLines({ segments: undefined, recordings: GAP }), []);
});

test('lines without a recording stay in their place, with their translation and correction', () => {
  const shown = { el: {}, srcEl: {} }; // what the page put on a line
  const before = {
    segments: [line('a', 1000), line('b', 15_000, { at: 7, was: 'bee.', ...shown }), line('c', 31_000)],
    speakerLabels: null,
  };
  const made = [line('n1', 900), line('n2', 30_500)];
  const { segments, speakers } = withUnrecorded(before, { segments: made, speakers: [], recordings: GAP });
  assert.deepEqual(segments, [
    made[0],
    { id: 'b', at: 7, elapsed: 15_000, src: 'b.', was: 'bee.', tgt: '訳:b' },
    made[1],
  ]);
  assert.deepEqual(speakers, []);
});

test('a kept line keeps its speaker by name; a speaker without a name is not guessed', () => {
  const before = {
    segments: [
      line('b', 15_000, { speaker: 's1' }),
      line('c', 16_000, { speaker: 's2' }),
      line('d', 17_000, { speaker: 's3' }),
      line('e', 18_000, { speaker: 's3' }),
    ],
    speakerLabels: {
      speakers: [
        { id: 's1', name: 'Aiko' },
        { id: 's2', name: '' },
        { id: 's3', name: 'Carol', byHand: true },
      ],
    },
  };
  const made = {
    segments: [line('n1', 900, { speaker: 's1' }), line('n2', 30_500, { speaker: 's2' })],
    speakers: [
      { id: 's1', name: '' },
      { id: 's2', name: 'Aiko' },
    ],
    recordings: GAP,
  };
  const { segments, speakers } = withUnrecorded(before, made);
  assert.deepEqual(
    segments.map((s) => s.speaker),
    ['s1', 's2', undefined, 's3', 's3', 's2'],
  );
  assert.deepEqual(speakers, [...made.speakers, { id: 's3', name: 'Carol', byHand: true }]);
  assert.equal(made.speakers.length, 2, 'the list given is not changed');
});

test('a session recorded from start to end is made anew as a whole', () => {
  const made = { segments: [line('n1', 900)], speakers: [], recordings: [{ elapsedStart: 0, durationMs: 20_000 }] };
  const before = { segments: [line('a', 1000), line('b', 15_000)], speakerLabels: null };
  assert.deepEqual(withUnrecorded(before, made), { segments: made.segments, speakers: [] });
});
