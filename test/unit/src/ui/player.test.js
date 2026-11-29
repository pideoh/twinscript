import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lengthMs, positionText, resumeAt } from '../../../../src/ui/player.js';

// A stand-in for t: the key and its parameters.
const t = (key, params) => `${key} ${JSON.stringify(params)}`;

test('a recording is as long as the probe found', () => {
  assert.equal(lengthMs({ seconds: 20 }, undefined), 20_000);
  assert.equal(lengthMs({ seconds: 3.4567 }, Number.POSITIVE_INFINITY), 3457);
});

test('a recording the probe cannot measure is as long as the player element says', () => {
  assert.equal(lengthMs(null, 12.5), 12_500);
  assert.equal(lengthMs({ seconds: Number.NaN }, 12.5), 12_500);
});

test('a recording whose length nobody can tell cannot be played', () => {
  // Chrome reports the app's WebM as endless; a file it cannot read, as NaN.
  assert.equal(lengthMs(null, Number.POSITIVE_INFINITY), null);
  assert.equal(lengthMs({ seconds: Number.NaN }, Number.NaN), null);
  assert.equal(lengthMs(null, undefined), null);
  assert.equal(lengthMs({ seconds: 0 }, 0), null);
});

test('play goes on from where playback is, and starts over once it reached the end', () => {
  assert.equal(resumeAt(0, 60_000), 0);
  assert.equal(resumeAt(12_000, 60_000), 12_000);
  assert.equal(resumeAt(60_000, 60_000), 0);
  assert.equal(resumeAt(59_900, 60_000), 0, 'a moment before the end counts as the end');
  assert.equal(resumeAt(-5, 60_000), 0);
});

test('the player shows the time played and the length in the form of the transcript times', () => {
  const shown = positionText(t, 754_000, 3_723_000);
  assert.equal(shown.current, '00:12:34');
  assert.equal(shown.total, '01:02:03');
  assert.equal(shown.valueText, 'player.position {"current":"00:12:34","total":"01:02:03"}');
});

test('the time played never shows more than the length', () => {
  assert.equal(positionText(t, 20_400, 20_000).current, '00:00:20');
  assert.equal(positionText(t, 0, 0).total, '00:00:00');
});
