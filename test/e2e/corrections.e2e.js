// Browser tests: a line of a stopped session corrected by hand, its translation made again, and what
// becomes of corrections when the transcript is rebuilt, with the Gemini endpoints mocked and a
// recorded session written to the app's storage.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  keptTranscript,
  listening,
  mockGemini,
  mockLineTranslation,
  mockSpeakers,
  RECORDED_LINES,
  rebuildAnswer,
  rebuildIdle,
  reload,
  saved,
  seedNamedSession,
  seedRecordedSession,
  setup,
  showTab,
  storedSessions,
} from './helpers.js';

const { openApp } = setup();

const line = (page, n) => page.locator('#log .seg').nth(n);
const sourceText = (page, n) => line(page, n).locator('.src').textContent();
const translation = (page, n) => line(page, n).locator('.tgt').textContent();
async function edit(page, n, text) {
  await line(page, n).hover();
  await line(page, n).locator('.edit-line').click();
  await line(page, n).locator('.line-editor textarea').fill(text);
}
const translated = (page, n, text) =>
  page.waitForFunction(
    ([n, text]) => document.querySelectorAll('#log .seg')[n].querySelector('.tgt').textContent === text,
    [n, text],
  );

test('a corrected line is translated again, says so, survives a reload, and can go back to what was recognized', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key' });
  await seedNamedSession(page);
  const asked = await mockLineTranslation(page);

  await edit(page, 1, '  Yes, Sato will send\nthe report on Friday. ');
  const editor = line(page, 1).locator('.line-editor');
  assert.match(await editor.textContent(), /認識された文: Yes, I will send the report on Friday\./);
  assert.ok(await editor.getByText('認識された文に戻す').isHidden(), 'nothing to go back to yet');
  await editor.getByText('保存して訳し直す').click();
  await translated(page, 1, '訳:Yes, Sato will send the report on Friday.');
  assert.equal(await sourceText(page, 1), 'Yes, Sato will send the report on Friday. 修正済み');
  assert.deepEqual(asked, ['Yes, Sato will send the report on Friday.'], 'only that line is sent');
  const copied = await line(page, 1).evaluate((el) => {
    getSelection().selectAllChildren(el.querySelector('.src'));
    return getSelection().toString();
  });
  assert.equal(copied.trim(), 'Yes, Sato will send the report on Friday.', 'the mark is not copied with the text');
  assert.ok(
    await line(page, 1)
      .locator('.edit-line')
      .evaluate((el) => el === document.activeElement),
  );

  await saved(page);
  let [stored] = await storedSessions(page);
  assert.equal(stored.segments[1].src, 'Yes, Sato will send the report on Friday.');
  assert.equal(stored.segments[1].was, RECORDED_LINES[1].src);
  assert.equal(stored.segments[1].speaker, 's2', 'the speaker stays');
  assert.equal(Object.values(stored.usage.translation)[0].requests, 1, 'the request is counted');
  await reload(page);
  await page.waitForFunction(() => document.querySelectorAll('#log .seg').length === 4);
  assert.equal(await sourceText(page, 1), 'Yes, Sato will send the report on Friday. 修正済み');

  // What was made from the transcript before says so.
  await showTab(page, 'summary');
  assert.equal(await page.getAttribute('#summaryStale', 'title'), 'この要約の作成後に文字起こしが変わりました');
  await showTab(page, 'questions');
  assert.match(await page.textContent('#questionsList .turn-outdated'), /文字起こしが変わりました/);
  await showTab(page, 'transcript');

  await line(page, 1).hover();
  await line(page, 1).locator('.edit-line').click();
  await editor.getByText('認識された文に戻す').click();
  await editor.locator('textarea').press('Enter');
  await translated(page, 1, `訳:${RECORDED_LINES[1].src}`);
  assert.equal(await sourceText(page, 1), RECORDED_LINES[1].src, 'no mark any more');
  await saved(page);
  [stored] = await storedSessions(page);
  assert.ok(!('was' in stored.segments[1]));
  assert.deepEqual(errors, []);
  await close();
});

test('cancelling, saving without a change and saving an empty line leave the line as it was', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key' });
  await seedRecordedSession(page);
  const asked = await mockLineTranslation(page);
  await edit(page, 0, 'Something else.');
  await line(page, 0).locator('textarea').press('Escape');
  await edit(page, 0, RECORDED_LINES[0].src);
  await line(page, 0).locator('textarea').press('Enter');
  await edit(page, 0, '   ');
  await line(page, 0).locator('textarea').press('Enter');
  assert.ok(await line(page, 0).locator('textarea').isVisible(), 'an empty line is not saved');
  await line(page, 0).getByText('キャンセル').click();
  assert.equal(await sourceText(page, 0), RECORDED_LINES[0].src);
  assert.equal(await translation(page, 0), RECORDED_LINES[0].tgt);
  assert.deepEqual(asked, []);
  assert.deepEqual(errors, []);
  await close();
});

test('when the translation fails the correction is kept without one, and saving the line again asks again', async () => {
  const { page, close } = await openApp('', { apiKey: 'test-key' });
  await seedRecordedSession(page);
  let fail = true;
  await mockLineTranslation(page, () => fail && { status: 400, body: { error: { message: 'bad request' } } });
  await edit(page, 2, 'Good, then the timeline.');
  await line(page, 2).locator('textarea').press('Enter');
  await page.waitForFunction(() => document.querySelector('#log .tgt.error'));
  assert.match(await translation(page, 2), /bad request/);
  await saved(page);
  const [stored] = await storedSessions(page);
  assert.equal(stored.segments[2].src, 'Good, then the timeline.');
  assert.equal(stored.segments[2].tgt, '', 'no translation of the old text');
  fail = false;
  await line(page, 2).hover();
  await line(page, 2).locator('.edit-line').click();
  await line(page, 2).locator('textarea').press('Enter');
  await translated(page, 2, '訳:Good, then the timeline.');
  assert.equal(await page.locator('#log .tgt.error').count(), 0);
  await close();
});

test('without an API key nothing is saved and the typed text stays; a session without translation needs none', async () => {
  const { page, errors, close } = await openApp('');
  await seedRecordedSession(page);
  await edit(page, 0, 'Shall we start with the plan?');
  await line(page, 0).locator('textarea').press('Enter');
  await page.waitForSelector('#settings[open]');
  await page.keyboard.press('Escape');
  assert.equal(await line(page, 0).locator('textarea').inputValue(), 'Shall we start with the plan?');

  await seedRecordedSession(page, {
    lines: RECORDED_LINES.map((l) => ({ ...l, tgt: '' })),
    extra: { langB: '' },
  });
  await edit(page, 0, 'Shall we start with the plan?');
  await line(page, 0).getByText('保存', { exact: true }).click();
  assert.equal(await sourceText(page, 0), 'Shall we start with the plan? 修正済み');
  assert.ok(await page.isHidden('#settings'));
  assert.deepEqual(errors, []);
  await close();
});

test('lines cannot be corrected while listening; after stopping they can, the new one too', async () => {
  const { page, close } = await openApp('', { apiKey: 'test-key' });
  await seedRecordedSession(page);
  await mockGemini(page, [[10, 'final', 'One more thing.']]);
  assert.equal(await page.locator('#log .edit-line').count(), 4);
  await page.click('#toggle');
  await listening(page);
  await page.waitForFunction(() => document.querySelector('#nowList .src')?.textContent === 'One more thing.');
  assert.equal(await page.locator('.edit-line').count(), 0);
  await page.click('#toggle');
  await page.waitForFunction(() => document.querySelectorAll('#log .edit-line').length === 5);
  await close();
});

test('a rebuild says how many corrections it leaves behind; restoring the original brings them back', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key' });
  const id = await seedNamedSession(page);
  page.on('dialog', (dialog) => dialog.accept());
  await mockSpeakers(page, { analyze: () => ({ body: rebuildAnswer() }) });
  await mockLineTranslation(page);
  await page.click('#rebuild');
  assert.ok(await page.isHidden('#rebuildCorrections'), 'not a word about corrections when there are none');
  await page.keyboard.press('Escape');

  await edit(page, 3, 'It is right on track.');
  await line(page, 3).locator('textarea').press('Enter');
  await translated(page, 3, '訳:It is right on track.');
  await page.click('#rebuild');
  assert.equal(
    await page.textContent('#rebuildCorrections'),
    '修正した 1 行は引き継がれません。元の文字起こしに戻すと、修正も戻ります。',
  );
  await page.click('#rebuildConfirm');
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('作り直しました'));
  await rebuildIdle(page);
  assert.equal(await page.locator('.corrected-mark').count(), 0);
  assert.equal((await keptTranscript(page, id)).segments[3].was, RECORDED_LINES[3].src);

  await edit(page, 0, 'Shall we begin?');
  await line(page, 0).locator('textarea').press('Enter');
  await translated(page, 0, '訳:Shall we begin?');
  await page.click('#rebuild');
  assert.equal(await page.textContent('#rebuildCorrections'), '修正した 1 行は引き継がれず、修正は失われます。');
  await page.keyboard.press('Escape');

  await page.click('#restoreTranscript');
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('戻しました'));
  assert.equal(await sourceText(page, 3), 'It is right on track. 修正済み');
  assert.equal(await translation(page, 3), '訳:It is right on track.');
  assert.deepEqual(errors, []);
  await close();
});
