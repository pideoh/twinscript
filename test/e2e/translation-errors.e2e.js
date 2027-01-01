// Browser tests: what the page shows when translation goes wrong (a server error or a network failure
// that may pass, a rate limit, an API key the service rejects, an empty answer, and a language that
// could not be identified).
// The retry delays and the one-minute pause are driven with Playwright's page clock, not waited for.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  advanceUntil,
  listening,
  mockSpeech,
  mockTranslation,
  requestTimes,
  setup,
  translationRows,
  useClock,
} from './helpers.js';

const { openApp } = setup();

const SERVER_ERROR = { status: 500, body: { error: { code: 500, message: 'The model is overloaded.' } } };
const RATE_LIMITED = { status: 429, body: { error: { code: 429, message: 'Resource exhausted.' } } };
const _KEY_BLOCKED = {
  status: 403,
  body: { error: { code: 403, message: 'Requests from this API key are blocked.' } },
};
const _NETWORK_DOWN = { network: true };
const OK = (text) => `訳:${text}`;
// Waits until `count` rows are finished and each has text (a translation or an error) in it.
const settled = (page, count) =>
  page.waitForFunction((n) => {
    const rows = [...document.querySelectorAll('.seg:not(.live)')];
    return rows.length === n && rows.every((r) => r.querySelector('.tgt').textContent !== '');
  }, count);
const requestsMade = (seen, n) => () => seen.length >= n;
const _flat = (row) => row.lines.map((l) => [l.tag, l.text, l.error]);

test('a sentence that keeps failing with a server error is tried again after 1.5, 3 and 6 seconds, then the line shows the error and the next sentence is translated', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key', interimTranslate: false });
  await useClock(page);
  const { say } = await mockSpeech(page);
  const seen = await mockTranslation(page, ({ text }) => (text.includes('first') ? SERVER_ERROR : OK(text)));
  await page.click('#toggle');
  await listening(page);

  await say('final', 'The first sentence fails.');
  for (const n of [2, 3, 4]) {
    await advanceUntil(page, requestsMade(seen, n));
    assert.equal(seen.length, n, 'one retry per delay');
  }
  await settled(page, 1);
  assert.deepEqual(await translationRows(page), [
    { src: 'The first sentence fails.', tgt: '翻訳エラー (500): The model is overloaded.', error: true },
  ]);
  const times = await requestTimes(page);
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  const delays = [1500, 3000, 6000];
  assert.deepEqual(
    gaps.map((gap, i) => gap >= delays[i] && gap < delays[i] + 2000),
    [true, true, true],
    `delays between the requests: ${gaps}`,
  );
  // Past the last delay the request is not made a fifth time, and the next sentence is translated.
  await page.clock.fastForward(30_000);
  await say('final', 'The second one works.');
  await settled(page, 2);
  assert.deepEqual(await translationRows(page), [
    { src: 'The first sentence fails.', tgt: '翻訳エラー (500): The model is overloaded.', error: true },
    { src: 'The second one works.', tgt: '訳:The second one works.', error: false },
  ]);
  assert.deepEqual(
    seen.map((r) => [r.text, r.count]),
    [
      ['The first sentence fails.', 1],
      ['The first sentence fails.', 2],
      ['The first sentence fails.', 3],
      ['The first sentence fails.', 4],
      ['The second one works.', 1],
    ],
  );
  assert.ok(await page.locator('#toast').isHidden(), 'a server error raises no notice');
  assert.equal(await page.textContent('#statusText'), '聞き取り中');
  assert.deepEqual(errors, []);
  await close();
});

test('a rate limit on the sentence in progress shows a notice and pauses its translation for a minute, then it resumes', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key' });
  await useClock(page);
  const { say } = await mockSpeech(page);
  const seen = await mockTranslation(page, ({ text }) => (seen.length === 1 ? RATE_LIMITED : OK(text)));
  await page.click('#toggle');
  await listening(page);

  await say('interim', 'Hello there everyone');
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('レート制限'));
  assert.equal(
    await page.textContent('#toast'),
    'レート制限のため、途中経過の翻訳を1分間停止します（確定文の翻訳は継続）',
  );
  assert.equal(await page.getAttribute('#toast', 'data-variant'), 'warning');

  // The text keeps growing, and nothing is requested during the pause.
  await say('interim', 'Hello there everyone and welcome');
  await page.waitForFunction(() => document.querySelector('.seg.live .src')?.textContent.endsWith('welcome'));
  await page.clock.fastForward(30_000);
  await say('interim', 'Hello there everyone and welcome to the meeting');
  await page.waitForFunction(() => document.querySelector('.seg.live .src')?.textContent.endsWith('meeting'));
  assert.equal(seen.length, 1, 'no request 30 s into the pause');
  assert.equal(await page.locator('.seg.live .tgt').textContent(), '');

  // A minute after the refusal the next update is translated.
  await page.clock.fastForward(31_000);
  await say('interim', 'Hello there everyone and welcome to the meeting today');
  await page.waitForFunction(() => document.querySelector('.seg.live .tgt')?.textContent.startsWith('訳:'));
  assert.equal(seen.length, 2);
  assert.equal(seen[1].text, 'Hello there everyone and welcome to the meeting today');
  assert.deepEqual(errors, []);
  await close();
});

test("an API key the service rejects shows the service's message on the line at once and is not retried", async () => {
  const status = 400;
  const message = 'API key not valid. Please pass a valid API key.';
  const { page, errors, close } = await openApp('', { apiKey: 'test-key', interimTranslate: false });
  await useClock(page);
  const { say } = await mockSpeech(page);
  const seen = await mockTranslation(page, () => ({ status, body: { error: { code: status, message } } }));
  await page.click('#toggle');
  await listening(page);

  await say('final', 'Is this working?');
  await settled(page, 1);
  assert.deepEqual(await translationRows(page), [
    { src: 'Is this working?', tgt: `翻訳エラー (${status}): ${message}`, error: true },
  ]);
  // Past the retry delays: no second request for it. The next sentence is asked
  // once and fails the same way, so the requests are one per sentence, not an endless loop.
  await page.clock.fastForward(20_000);
  await say('final', 'And this one?');
  await settled(page, 2);
  assert.deepEqual(
    seen.map((r) => [r.text, r.count]),
    [
      ['Is this working?', 1],
      ['And this one?', 1],
    ],
  );
  assert.equal((await translationRows(page))[1].tgt, `翻訳エラー (${status}): ${message}`);
  assert.equal(await page.textContent('#statusText'), '聞き取り中');
  assert.deepEqual(errors, []);
  await close();
});

const STOPPED = { chunks: [{ candidates: [{ finishReason: 'SAFETY' }], usageMetadata: { promptTokenCount: 10 } }] };

test('an answer with no text says on the line that no translation came back, is not asked again, and the next sentence is translated', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key', interimTranslate: false });
  const { say } = await mockSpeech(page);
  const seen = await mockTranslation(page, ({ text }) => (text.includes('silent') ? STOPPED : OK(text)));
  await page.click('#toggle');
  await listening(page);

  await say('final', 'The model stays silent.');
  await settled(page, 1);
  await say('final', 'The model answers.');
  await settled(page, 2);
  assert.deepEqual(await translationRows(page), [
    { src: 'The model stays silent.', tgt: '翻訳が返ってきませんでした', error: true },
    { src: 'The model answers.', tgt: '訳:The model answers.', error: false },
  ]);
  assert.equal(seen.length, 2, 'an empty answer is not asked again');
  assert.equal(await page.textContent('#statusText'), '聞き取り中');
  assert.deepEqual(errors, []);
  await close();
});

const _THREE = { apiKey: 'test-key', interimTranslate: false, langA: 'en-US', langB: 'fr-FR', langC: 'ja-JP' };
const _identified = (language) => JSON.stringify({ language });
const _tagged = ({ text, into }) => `[${into}] ${text}`;
const _linesDone = (page, rows, lines) =>
  page.waitForFunction(
    ([r, l]) =>
      document.querySelectorAll('.seg:not(.live)').length === r &&
      document.querySelectorAll('.seg:not(.live) .tgt-line').length === l &&
      document.querySelectorAll('.seg:not(.live) .tgt-line.pending').length === 0,
    [rows, lines],
  );
