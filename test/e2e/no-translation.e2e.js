// Browser tests: a session that is not translated ("Do not translate" in place of the second
// language): listening, what the screen and the settings show, the saved session and its file, and an
// imported or rebuilt recording. Every Gemini endpoint is mocked; a translation request fails the test.

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  chooseAudioFile,
  chooseListening,
  download,
  fileRead,
  listeningChoice,
  mockGemini,
  mockSpeakers,
  REBUILT_LINES,
  rebuildAnswer,
  reload,
  rows,
  saved,
  setup,
  storedSessions,
  translated,
  wavFile,
} from './helpers.js';

const { openApp } = setup();

const SAID = ['それでは会議を始めます。', '次の議題に移りましょう。'];

// Counts the requests of the translation model.
async function countTranslations(page) {
  const seen = [];
  await page.route(/streamGenerateContent/, (route) => {
    seen.push(route.request().postDataJSON());
    route.fulfill({ status: 500, body: '' });
  });
  return seen;
}
const finished = (page, count) =>
  page.waitForFunction((n) => document.querySelectorAll('.seg:not(.live)').length === n, count);
const columns = (page) =>
  page
    .locator('#log .seg')
    .first()
    .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);

test('without translation the transcript is in the language spoken, in one column, and nothing is sent to translate', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key' });
  await chooseListening(page, '#langB', '');
  assert.equal(await page.textContent('#toggle'), '文字起こし開始');
  assert.equal(await page.textContent('#listenSummary'), '日本語 ・ 翻訳なし ・ マイク');
  assert.match(await page.textContent('#emptyMain'), /文字起こし開始/);
  await page.click('#listenChoices');
  assert.ok(await page.isDisabled('#swap'));
  assert.ok(await page.isHidden('#langC'));
  await page.click('#listenChoices');

  await mockGemini(page, [
    [3, 'interim', 'それでは会議を'],
    [5, 'final', SAID[0]],
    [7, 'final', SAID[1]],
  ]);
  const translations = await countTranslations(page);
  await page.click('#toggle');
  await finished(page, 2);
  assert.ok(await page.locator('#nowList .src').first().isVisible());
  assert.ok(await page.locator('#nowList .tgt').first().isHidden());
  await page.click('#toggle');
  assert.equal(await page.textContent('#toggle'), '文字起こし開始');
  assert.ok(await page.isDisabled('#swap'), 'still nothing to swap after listening');

  assert.deepEqual(
    (await rows(page)).map(({ src, tgt }) => [src, tgt]),
    SAID.map((s) => [s, '']),
  );
  assert.equal(await columns(page), 2, 'the time and the text');
  assert.deepEqual(translations, []);

  // Kept: the session and the choice.
  await saved(page);
  const [stored] = await storedSessions(page);
  assert.deepEqual([stored.langA, stored.langB, stored.langC], ['ja-JP', '', undefined]);
  await reload(page);
  assert.deepEqual((await listeningChoice(page)).selects, ['ja-JP', '', '']);
  assert.equal(await columns(page), 2);

  // The file has no translation, and there is no such choice.
  await page.click('#export');
  assert.ok(await page.isHidden('#exportContentField'));
  await page.selectOption('#exportFormat', 'csv');
  const file = await download(page, () => page.click('#exportTranscript'));
  const text = await readFile(await file.path(), 'utf8');
  assert.match(text, /time,source\r\n/);
  assert.deepEqual(errors, []);
  await close();
});

test('the settings about translations are put away while nothing is translated, and come back', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key', langB: '', otherInto: 'B' });
  await page.click('#openSettings');
  for (const id of ['otherIntoField', 'readAloudField', 'captionContentField'])
    assert.ok(await page.isHidden(`#${id}`), id);
  await page.keyboard.press('Escape');

  await chooseListening(page, '#langB', 'en-US');
  assert.equal(await page.textContent('#toggle'), '翻訳開始');
  assert.match(await page.textContent('#emptyMain'), /翻訳開始/);
  await page.click('#openSettings');
  for (const id of ['otherIntoField', 'captionContentField']) assert.ok(await page.isVisible(`#${id}`), id);
  assert.deepEqual(errors, []);
  await close();
});

test('translation switched off between two recordings keeps the translations there are, in their column', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key', interimTranslate: false });
  const live = await mockGemini(page, [[3, 'final', SAID[0]]]);
  await page.click('#toggle');
  await translated(page, 1);
  await page.click('#toggle');
  const [before] = await rows(page);
  assert.ok(before.tgt);

  await chooseListening(page, '#langB', '');
  assert.equal(await columns(page), 3);
  live.restart();
  await page.click('#toggle');
  await finished(page, 2);
  await page.click('#toggle');
  const lines = await rows(page);
  assert.equal(lines[0].tgt, before.tgt);
  assert.equal(lines[1].tgt, '');
  assert.equal(await columns(page), 3);
  assert.deepEqual(errors, []);
  await close();
});

test('an audio file is imported, and its transcript rebuilt, without translation', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key' });
  await mockSpeakers(page, { analyze: () => ({ body: rebuildAnswer() }) });
  const translations = await countTranslations(page);
  await chooseAudioFile(page, wavFile());
  await fileRead(page);
  assert.match(await page.textContent('#importTranscript'), /すべての行を翻訳/);
  await page.selectOption('#importLangB', '');
  assert.match(await page.textContent('#importTranscript'), /翻訳はしません/);
  assert.ok(await page.isDisabled('#importSwap'));
  assert.ok(await page.isHidden('#importLangC'));
  await page.click('#importConfirm');
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('読み込みました'));
  const plain = REBUILT_LINES.map((l) => [l.text, '']);
  const shown = async () => (await rows(page)).map(({ src, tgt }) => [src, tgt]);
  assert.deepEqual(await shown(), plain);
  assert.equal((await storedSessions(page))[0].langB, '');

  await page.click('#rebuild');
  assert.equal(await page.textContent('#rebuildTranslations'), '翻訳はしません。');
  await page.click('#rebuildConfirm');
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('作り直しました'));
  assert.deepEqual(await shown(), plain);
  assert.deepEqual(translations, []);
  assert.deepEqual(errors, []);
  await close();
});
