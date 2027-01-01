import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canCorrect,
  cleanLine,
  correctedCount,
  correctLine,
  dropTranslation,
  isCorrected,
  needsTranslation,
  recognizedText,
} from '../../../../src/session/corrections.js';

test('a line can be corrected in a stopped session with something said in it', () => {
  const sess = { segments: [{ src: 'Hello.' }] };
  assert.equal(canCorrect(sess, false), true);
  assert.equal(canCorrect(sess, true), false, 'not while listening');
  assert.equal(canCorrect({ segments: [] }, false), false);
  assert.equal(canCorrect({}, false), false, 'its lines are not loaded');
  assert.equal(canCorrect(null, false), false);
});

test('a corrected line keeps what was recognized, however often it is corrected, until that is put back', () => {
  const seg = { src: 'We use twin script.' };
  assert.equal(correctLine(seg, 'We use Twinscript.'), true);
  assert.deepEqual(seg, { src: 'We use Twinscript.', was: 'We use twin script.' });
  assert.equal(correctLine(seg, 'We all use Twinscript.'), true);
  assert.equal(recognizedText(seg), 'We use twin script.');
  assert.equal(correctedCount({ segments: [seg, { src: 'Yes.' }] }), 1);
  assert.equal(correctLine(seg, 'We use twin script.'), true);
  assert.deepEqual(seg, { src: 'We use twin script.' });
  assert.equal(isCorrected(seg), false);
});

test('saving a line as it is, or empty, changes nothing', () => {
  const seg = { src: 'Yes.' };
  assert.equal(correctLine(seg, 'Yes.'), false);
  assert.equal(correctLine(seg, ''), false);
  assert.deepEqual(seg, { src: 'Yes.' });
});

test('a line stays one paragraph, whatever is pasted into it', () => {
  assert.equal(cleanLine('  first\n\nsecond\t third '), 'first second third');
  assert.equal(cleanLine(' \n '), '');
});

test('a line is translated when its text changed or it has no translation, in a translated session only', () => {
  const seg = { src: 'Yes.', tgt: 'はい。' };
  assert.equal(needsTranslation(seg, 'Yes.', true), false);
  assert.equal(needsTranslation(seg, 'No.', true), true);
  assert.equal(needsTranslation({ src: 'Yes.', tgt: '' }, 'Yes.', true), true, 'an earlier attempt failed');
  assert.equal(needsTranslation(seg, 'No.', false), false);
});

test('a translation is dropped whatever its shape', () => {
  const seg = { src: 'Yes.', tgt: 'はい。\n是。', lang: 'en-US', tgts: [{ lang: 'ja-JP', text: 'はい。' }] };
  dropTranslation(seg);
  assert.deepEqual(seg, { src: 'Yes.', tgt: '' });
});
