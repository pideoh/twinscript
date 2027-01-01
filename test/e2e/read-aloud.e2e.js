// Browser tests: reading translations aloud with the system's speech synthesis.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseListening, fakeDisplayMedia, listening, setup } from './helpers.js';

const { openApp } = setup();

// Stands in for the system's speech synthesis: what the page asks to read is kept in
// window.spoken, and calls to cancel() are counted in window.cancels. Nothing finishes on its own:
// window.finishSpeaking() ends the sentence being read.
function fakeSpeech({ missing = false } = {}) {
  if (window !== top) return;
  if (missing) {
    Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: undefined, configurable: true });
    return;
  }
  window.spoken = [];
  window.cancels = 0;
  let last;
  window.finishSpeaking = () => last?.onend?.();
  const synth = {
    getVoices: () => [],
    speak: (u) => {
      last = u;
      window.spoken.push({ text: u.text, lang: u.lang });
    },
    cancel: () => {
      window.cancels++;
    },
  };
  class Utterance {
    constructor(text) {
      this.text = text;
    }
  }
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true });
}

// The fake speech engine in the Windows desktop app (its user agent), with PC audio standing in too.
const inWindowsApp = { script: { content: `(${fakeSpeech})();(${fakeDisplayMedia})({ desktopApp: 'win' });` } };

// The recognizer is driven by hand; translations are real-looking text in the other language.
async function mockMeeting(page) {
  let ws;
  await page.routeWebSocket(/generativelanguage/, (socket) => {
    ws = socket;
    socket.onMessage((raw) => {
      if (JSON.parse(raw).setup) socket.send(JSON.stringify({ setupComplete: {} }));
    });
  });
  const TRANSLATIONS = [
    ['It is raining today.', '今日は雨が降っています。'],
    ['It is raining', '雨が降っています'],
    ['それでは会議を始めます。', 'Let us begin the meeting.'],
    ['See you next week.', 'また来週お会いしましょう。'],
  ];
  await page.route(/streamGenerateContent/, (route) => {
    const prompt = route.request().postDataJSON().contents[0].parts[0].text;
    const text = prompt.match(/<text>\n([\s\S]*)\n<\/text>/)[1];
    const out = TRANSLATIONS.find(([src]) => text === src)?.[1] ?? '…';
    const body = `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: out }] } }] })}\n\n`;
    route.fulfill({ status: 200, contentType: 'text/event-stream', body });
  });
  return (field, text) => ws.send(JSON.stringify({ serverContent: { [field]: { text } } }));
}
const shownTranslation = (page, text) =>
  page.waitForFunction((t) => [...document.querySelectorAll('.seg .tgt')].some((el) => el.textContent === t), text);
const spoken = (page) => page.evaluate(() => window.spoken);

test('finished translations into the chosen language are read aloud once, and nothing else is', async () => {
  const { page, errors, close } = await openApp(
    '',
    { apiKey: 'test-key', readAloud: 'A', interimInterval: 0.5 },
    { script: fakeSpeech },
  );
  const send = await mockMeeting(page);
  await page.click('#toggle');
  await listening(page);

  send('interimInputTranscription', 'It is raining');
  await shownTranslation(page, '雨が降っています');
  assert.deepEqual(await spoken(page), [], 'a translation of a sentence still being spoken is not read');

  send('inputTranscription', 'It is raining today.');
  await shownTranslation(page, '今日は雨が降っています。');
  send('inputTranscription', 'それでは会議を始めます。');
  await shownTranslation(page, 'Let us begin the meeting.');
  assert.deepEqual(
    await spoken(page),
    [{ text: '今日は雨が降っています。', lang: 'ja-JP' }],
    'only the translation into Japanese, in Japanese',
  );

  const cancels = await page.evaluate(() => window.cancels);
  await page.click('#toggle');
  assert.ok((await page.evaluate(() => window.cancels)) > cancels, 'stopping silences the voice');
  assert.deepEqual(errors, []);
  await close();
});

test('turning reading aloud off silences it at once, also while listening', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key', readAloud: 'both' }, { script: fakeSpeech });
  const send = await mockMeeting(page);
  await page.click('#toggle');
  await listening(page);
  send('inputTranscription', 'それでは会議を始めます。');
  await page.waitForFunction(() => window.spoken.length === 1);
  assert.deepEqual(await spoken(page), [{ text: 'Let us begin the meeting.', lang: 'en-US' }]);

  await page.click('#openSettings');
  await page.selectOption('#readAloud', 'off');
  assert.ok((await page.evaluate(() => window.cancels)) > 0, 'the sentence being read is cut off');
  await page.click('#settings button[value=ok]');
  send('inputTranscription', 'See you next week.');
  await shownTranslation(page, 'また来週お会いしましょう。');
  assert.equal((await spoken(page)).length, 1, 'later sentences are not read');
  await page.click('#toggle');

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('rt-settings')));
  assert.equal(stored.readAloud, 'off', 'the choice is kept');
  assert.deepEqual(errors, []);
  await close();
});

test('in the Windows desktop app reading aloud is not offered while PC audio is captured, and the choice is kept', async () => {
  const { page, errors, close } = await openApp('', { source: 'system', readAloud: 'A' }, inWindowsApp);
  await page.click('#openSettings');
  assert.ok(await page.locator('#readAloud').isDisabled());
  assert.equal(await page.inputValue('#readAloud'), 'off');
  assert.equal(
    await page.locator('#readAloudHeard').textContent(),
    'Windows では、PC音声を取り込んでいる間は使えません。アプリが自分の読み上げを聞き取ってしまうためです。音声入力がマイクなら使えます。',
  );
  assert.ok(await page.locator('#readAloudHeard').isVisible());
  assert.ok(await page.locator('#readAloudUnavailable').isHidden());
  await page.click('#settings button[value=ok]');

  await chooseListening(page, '#source', 'mic');
  await page.click('#openSettings');
  assert.ok(await page.locator('#readAloud').isEnabled());
  assert.equal(await page.inputValue('#readAloud'), 'A', 'the stored choice applies again');
  assert.ok(await page.locator('#readAloudHeard').isHidden());
  await page.click('#settings button[value=ok]');

  await chooseListening(page, '#source', 'both');
  await page.click('#openSettings');
  assert.ok(await page.locator('#readAloud').isDisabled());
  assert.ok(await page.locator('#readAloudHeard').isVisible());
  await page.click('#settings button[value=ok]');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('rt-settings')).readAloud);
  assert.equal(stored, 'A');
  assert.deepEqual(errors, []);
  await close();
});

// Waits until `count` distinct translation lines are finished, the last sentence's included.
const _linesFinished = (page, count) =>
  page.waitForFunction(
    (n) =>
      new Set(
        [...document.querySelectorAll('.seg .tgt-line:not(.pending) .tgt-text')]
          .map((t) => t.textContent)
          .filter((t) => t.startsWith('[')),
      ).size === n,
    count,
  );
const _readAloudOptions = (page) =>
  page.locator('#readAloud option').evaluateAll((os) => os.map((o) => [o.value, o.textContent]));
