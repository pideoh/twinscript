import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  followBroken,
  lineBefore,
  sameTargets,
  scrollToShow,
  singleLineLang,
  sourceLineLang,
} from '../../../../src/ui/transcript-view.js';

const JA = 'ja-JP';
const EN = 'en-US';
const ES = 'es-ES';
const KO = 'ko-KR';

test('a translation is tagged with the language its writing system shows', () => {
  assert.equal(singleLineLang('今日は晴れです。', 'It is sunny today.', [JA, EN]), JA);
  assert.equal(singleLineLang('It is sunny today.', '今日は晴れです。', [JA, EN]), EN);
});

test('a translation whose writing system does not tell is tagged as the other language than its source', () => {
  // Digits alone settle nothing; the Japanese source does.
  assert.equal(singleLineLang('2026', '二〇二六年です。', [JA, EN]), EN);
});

test('a translation gets no tag when the two languages share a writing system or there is no text yet', () => {
  assert.equal(singleLineLang('Hace sol hoy.', 'It is sunny today.', [ES, EN]), null);
  assert.equal(singleLineLang('', '今日は晴れです。', [JA, EN]), null);
  assert.equal(singleLineLang('今日は晴れです。', 'x', ['xx-XX', EN]), null);
});

test('the source is tagged with the language found when it was translated', () => {
  const selected = [JA, EN, KO];
  assert.equal(sourceLineLang({ lang: KO, text: 'It is sunny.', translation: '', selected, multi: true }), KO);
});

test('speech in none of the selected languages gets no source tag', () => {
  const selected = [JA, EN, KO];
  assert.equal(sourceLineLang({ lang: 'other', text: 'Hace sol.', translation: '', selected, multi: true }), null);
});

test('without a language found yet the source is tagged from its own writing system', () => {
  const selected = [JA, EN, ''];
  assert.equal(sourceLineLang({ text: '今日は晴れです。', translation: '', selected, multi: false }), JA);
});

test('a source whose writing system does not tell is tagged as the other language than its single translation', () => {
  const selected = [JA, EN, ''];
  assert.equal(sourceLineLang({ text: '2026', translation: '二〇二六年です。', selected, multi: false }), EN);
  // With a line per target language, the translation does not tell.
  assert.equal(sourceLineLang({ text: '2026', translation: '二〇二六年です。', selected, multi: true }), null);
});

test('a segment keeps its translation lines when they are for the same languages in the same order', () => {
  const tgts = [
    { lang: EN, text: 'Hi' },
    { lang: KO, text: '' },
  ];
  assert.equal(sameTargets(tgts, [EN, KO]), true);
  assert.equal(sameTargets(tgts, [KO, EN]), false);
  assert.equal(sameTargets(tgts, [EN]), false);
  assert.equal(sameTargets(undefined, [EN, KO]), false);
});

test('translation lines stay in the order of the target languages, whichever arrives first', () => {
  // KO is shown; EN comes before it.
  assert.equal(lineBefore([EN, KO], [KO], EN), KO);
  // EN is shown; KO goes last.
  assert.equal(lineBefore([EN, KO], [EN], KO), undefined);
  assert.equal(lineBefore([JA, EN, KO], [KO], EN), KO);
  assert.equal(lineBefore([JA, EN, KO], [EN, KO], JA), EN);
});

test('following the line being spoken stops when the reader scrolls the transcript', () => {
  assert.equal(followBroken({ type: 'wheel', deltaY: 120 }), true);
  assert.equal(followBroken({ type: 'wheel', deltaX: -40 }), true);
  assert.equal(followBroken({ type: 'touchmove' }), true);
  for (const key of ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']) {
    assert.equal(followBroken({ type: 'keydown', key }), true, key);
  }
  assert.equal(followBroken({ type: 'pointerdown', onScrollbar: true }), true);
});

test('following goes on through what does not scroll the transcript', () => {
  assert.equal(followBroken({ type: 'wheel', deltaX: 0, deltaY: 0 }), false, 'a pinch with no scroll');
  assert.equal(followBroken({ type: 'pointerdown' }), false, 'pressing a line, or selecting its text');
  assert.equal(followBroken({ type: 'keydown', key: 'c' }), false, 'copying');
  assert.equal(followBroken({ type: 'keydown', key: 'Tab' }), false);
  // A key a control takes: the seek bar's arrows, Space on the play button or on a line's time.
  assert.equal(followBroken({ type: 'keydown', key: 'ArrowRight', onControl: true }), false);
  assert.equal(followBroken({ type: 'keydown', key: 'ArrowDown', onControl: true }), false);
  assert.equal(followBroken({ type: 'keydown', key: ' ', onControl: true }), false);
  assert.equal(followBroken({ type: 'scroll' }), false, 'the scroll that following makes itself');
});

test('a line in view is left where it is; one out of view is scrolled to the middle', () => {
  assert.equal(scrollToShow({ top: 0, bottom: 40 }, 400), 0);
  assert.equal(scrollToShow({ top: 360, bottom: 400 }, 400), 0);
  assert.equal(scrollToShow({ top: 380, bottom: 420 }, 400), 200, 'cut off at the bottom');
  assert.equal(scrollToShow({ top: -10, bottom: 30 }, 400), -190, 'cut off at the top');
  assert.equal(scrollToShow({ top: 1000, bottom: 1040 }, 400), 820, 'far below');
});
