import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addSpeaker,
  assignLines,
  canAddSpeaker,
  canLabel,
  cleanSpeakerName,
  defaultNumber,
  hasLabels,
  MAX_SPEAKER_NAME,
  mergeSpeakers,
  numberByFirstLine,
  relabel,
  speakerName,
  speakerOfLines,
} from '../../../../src/session/speaker-labels.js';

const t = (key, params) => (params ? `${key} ${JSON.stringify(params)}` : `[${key}]`);
const labelled = (speakers) => ({ speakerLabels: { speakers, madeAt: 1, uncertain: false, model: 'm' } });

test('only a session whose speakers were labelled shows speakers', () => {
  assert.equal(hasLabels(labelled([])), true);
  assert.equal(hasLabels(labelled([{ id: 's1', name: '' }])), true);
  assert.equal(hasLabels({}), false);
  assert.equal(hasLabels({ speakerLabels: {} }), false);
  assert.equal(hasLabels(null), false);
  assert.equal(hasLabels(undefined), false);
});

test('a speaker shows the name the user gave, else "Speaker n" by its place in the list', () => {
  const sess = labelled([
    { id: 's1', name: 'Aiko' },
    { id: 's2', name: '' },
  ]);
  assert.equal(speakerName(sess, 's1', t), 'Aiko');
  assert.equal(speakerName(sess, 's2', t), 'speakers.default {"n":2}');
});

test('a line without a speaker, or one not in the list, shows no name', () => {
  const sess = labelled([{ id: 's1', name: 'Aiko' }]);
  assert.equal(speakerName(sess, undefined, t), '');
  assert.equal(speakerName(sess, 's9', t), '');
  assert.equal(speakerName({}, 's1', t), '');
});

const finished = { segments: [{ src: '' }, { src: 'Hello' }], recordings: [{ durationMs: 5000 }] };

test('a stopped session with speech and a recording can be labelled', () => {
  assert.equal(canLabel(finished, false), true);
});

test('speakers cannot be labelled while listening, without speech or without a recording', () => {
  assert.equal(canLabel(finished, true), false);
  assert.equal(canLabel({ ...finished, segments: [{ src: '' }] }, false), false);
  assert.equal(canLabel({ ...finished, recordings: [] }, false), false);
  assert.equal(canLabel({ ...finished, recordings: [{ durationMs: 0 }] }, false), false);
});

test('labelling is offered by the same rule in the demo: what the screen offers does not depend on the mode', () => {
  // A third argument (the demo flag the rule once took) changes nothing.
  assert.equal(canLabel(finished, false, true), true);
  assert.equal(canLabel(finished, true, true), false);
});

test('a speaker name is kept on one line,trimmed and cut to the longest name allowed', () => {
  assert.equal(cleanSpeakerName('  Aiko \n Tanaka\t'), 'Aiko Tanaka');
  assert.equal(cleanSpeakerName('   '), '');
  assert.equal(cleanSpeakerName('x'.repeat(MAX_SPEAKER_NAME + 5)).length, MAX_SPEAKER_NAME);
});

test('speakers are numbered by their first line and a speaker without lines is left out', () => {
  const { segmentSpeakers, speakers } = numberByFirstLine(['B', null, 'A', 'B', undefined, 'A']);
  assert.deepEqual(segmentSpeakers, ['s1', undefined, 's2', 's1', undefined, 's2']);
  assert.deepEqual(speakers, [
    { id: 's1', name: '' },
    { id: 's2', name: '' },
  ]);
});

test('when no line could be given a speaker, the session has an empty list of speakers', () => {
  assert.deepEqual(numberByFirstLine([null, null]), { segmentSpeakers: [undefined, undefined], speakers: [] });
});

// ---------- Corrections by hand ----------

// A labelled session with lines spoken by `ids` (null: no speaker).
const session = (ids, speakers = [...new Set(ids.filter(Boolean))].map((id) => ({ id, name: '' }))) => ({
  segments: ids.map((id, i) => ({ src: `line ${i}`, ...(id && { speaker: id }) })),
  speakerLabels: { speakers, madeAt: 1, uncertain: false, model: 'm' },
});
const lineIds = (sess) => sess.segments.map((seg) => seg.speaker ?? null);
const ids = (sess) => sess.speakerLabels?.speakers.map((s) => s.id);

test('a speaker keeps its default name when another one is dropped: the number comes from its id', () => {
  const sess = labelled([{ id: 's2', name: '' }]);
  assert.equal(speakerName(sess, 's2', t), 'speakers.default {"n":2}');
  assert.equal(defaultNumber([{ id: 'x' }, { id: 'y' }], 1), 2, 'an id of another form counts by its place');
});

test('a speaker can be added by hand to a stopped session with a line, labelled or not', () => {
  assert.equal(canAddSpeaker({ segments: [{ src: 'Hello' }] }, false), true);
  assert.equal(canAddSpeaker({ segments: [{ src: 'Hello' }] }, true), false);
  assert.equal(canAddSpeaker({ segments: [{ src: '' }] }, false), false);
  assert.equal(canAddSpeaker(null, false), false);
});

test('a speaker added by hand takes the next number, its cleaned name, and the line it is given', () => {
  const sess = session(['s1', 's2', 's1']);
  const id = addSpeaker(sess, '  Carol  ');
  assert.equal(id, 's3');
  assignLines(sess, 1, 1, id);
  assert.deepEqual(lineIds(sess), ['s1', 's3', 's1']);
  assert.deepEqual(sess.speakerLabels.speakers, [
    { id: 's1', name: '' },
    { id: 's3', name: 'Carol', byHand: true },
  ]);
  assert.equal(speakerName(sess, 's3', t), 'Carol');
});

test('a speaker can be added to a session without labels; it then has labels of its own only', () => {
  const sess = { segments: [{ src: 'a' }, { src: 'b' }] };
  const id = addSpeaker(sess, 'Dan');
  assignLines(sess, 0, 0, id);
  assert.deepEqual(sess.speakerLabels, { speakers: [{ id: 's1', name: 'Dan', byHand: true }] });
  assert.deepEqual(lineIds(sess), ['s1', null]);
  // Taking its only line away leaves the session without labels again.
  assignLines(sess, 0, 0, '');
  assert.equal(hasLabels(sess), false);
});

test('a range of lines is given a speaker whichever end was chosen first', () => {
  const forward = session(['s1', 's2', 's1', 's2', 's1']);
  assignLines(forward, 1, 3, 's1');
  assert.deepEqual(lineIds(forward), ['s1', 's1', 's1', 's1', 's1']);
  const backward = session(['s1', 's2', 's1', 's2', 's1']);
  assignLines(backward, 3, 1, '');
  assert.deepEqual(lineIds(backward), ['s1', null, null, null, 's1']);
});

test('a speaker left with no line disappears from the list; the labels from the service stay', () => {
  const sess = session(['s1', 's2']);
  assignLines(sess, 0, 1, 's2');
  assert.deepEqual(ids(sess), ['s2']);
  assignLines(sess, 0, 1, '');
  assert.deepEqual(sess.speakerLabels.speakers, [], 'an empty list: the session was still labelled');
});

test('the speaker of a range is the one all its lines have, none, or unknown when they differ', () => {
  const sess = session(['s1', 's1', null, null, 's2']);
  assert.equal(speakerOfLines(sess, 1, 0), 's1');
  assert.equal(speakerOfLines(sess, 2, 3), '');
  assert.equal(speakerOfLines(sess, 0, 4), null);
});

test('merging a speaker into another moves all its lines there and keeps the name of the one kept', () => {
  const sess = session(
    ['s1', 's2', 's3', 's2'],
    [
      { id: 's1', name: 'Aiko' },
      { id: 's2', name: 'Ben' },
      { id: 's3', name: '' },
    ],
  );
  mergeSpeakers(sess, [['s2', 's1']]);
  assert.deepEqual(lineIds(sess), ['s1', 's1', 's3', 's1']);
  assert.deepEqual(sess.speakerLabels.speakers, [
    { id: 's1', name: 'Aiko' },
    { id: 's3', name: '' },
  ]);
});

test('merges chosen together follow each other and never lose lines in a loop', () => {
  const chain = session(['s1', 's2', 's3']);
  mergeSpeakers(chain, [
    ['s1', 's2'],
    ['s2', 's3'],
  ]);
  assert.deepEqual(lineIds(chain), ['s3', 's3', 's3']);
  const loop = session(['s1', 's2']);
  mergeSpeakers(loop, [
    ['s1', 's2'],
    ['s2', 's1'],
  ]);
  assert.deepEqual(lineIds(loop), ['s2', 's2']);
  assert.deepEqual(ids(loop), ['s2']);
});

test('labelling again keeps the lines of speakers added by hand and replaces the rest', () => {
  const sess = session(
    ['s1', 's3', 's2', 's3', 's1'],
    [
      { id: 's1', name: 'Aiko' },
      { id: 's2', name: '' },
      { id: 's3', name: 'Carol', byHand: true },
      { id: 's4', name: 'Gone', byHand: true },
    ],
  );
  // The service hears B, A, B, A, A; the hand-made lines (1 and 3) keep Carol.
  const count = relabel(sess, ['B', 'A', 'B', 'A', 'A'], { uncertain: true, model: 'm2', now: 9 });
  assert.equal(count, 2, 'speakers found by the service on the other lines');
  assert.deepEqual(lineIds(sess), ['s1', 's3', 's1', 's3', 's2']);
  assert.deepEqual(sess.speakerLabels, {
    speakers: [
      { id: 's1', name: '' },
      { id: 's2', name: '' },
      { id: 's3', name: 'Carol', byHand: true },
    ],
    madeAt: 9,
    uncertain: true,
    model: 'm2',
  });
});

test('labelling again renumbers a speaker added by hand after the speakers found', () => {
  const sess = session([null, 's1'], [{ id: 's1', name: 'Dan', byHand: true }]);
  delete sess.speakerLabels.madeAt;
  relabel(sess, ['A', 'B'], { uncertain: false, model: 'm', now: 5 });
  assert.deepEqual(lineIds(sess), ['s1', 's2']);
  assert.deepEqual(sess.speakerLabels.speakers, [
    { id: 's1', name: '' },
    { id: 's2', name: 'Dan', byHand: true },
  ]);
});

test('labelling a session for the first time is numbering the speakers found', () => {
  const sess = { segments: [{ src: 'a' }, { src: 'b' }, { src: 'c' }] };
  relabel(sess, ['B', null, 'A'], { uncertain: false, model: 'm', now: 3 });
  assert.deepEqual(lineIds(sess), ['s1', null, 's2']);
  assert.deepEqual(ids(sess), ['s1', 's2']);
});
