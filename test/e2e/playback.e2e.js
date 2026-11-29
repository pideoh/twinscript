// Browser tests: playing a session's recording in the Transcript tab. Recordings come from the fake
// microphone (the app's own WebM), from WAV files written the way the app stores them, and from an
// imported file; the Gemini endpoints are mocked.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  chooseAudioFile,
  fileRead,
  lineInView,
  listening,
  manyLines,
  mockGemini,
  mockLineTranslation,
  mockSpeakers,
  playedPast,
  playerReady,
  playerState,
  REBUILT_LINES,
  RECORDED_LINES,
  rebuildAnswer,
  saved,
  seedPlayableSession,
  seedRecordedSession,
  setup,
  spokenLine,
  storedSessions,
  translated,
  urlWatch,
  wavFile,
  wheelTranscript,
} from './helpers.js';

const { openApp } = setup();

const near = (actual, expected, tolerance, what) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual} is not within ${tolerance} of ${expected}`);
const timeButton = (page, line) => page.locator('#log .seg').nth(line).locator('.time button');
const clockPast = (page, text) => page.waitForFunction((t) => document.getElementById('clock').textContent >= t, text);
// Waits until line `index` is wholly in the transcript's visible area (it may be scrolled there smoothly).
const inView = (page, index) =>
  page.waitForFunction((i) => {
    const log = document.getElementById('log').getBoundingClientRect();
    const line = document.querySelectorAll('#log .seg')[i].getBoundingClientRect();
    return line.top >= log.top - 1 && line.bottom <= log.bottom + 1;
  }, index);
const paused = (page) =>
  page.waitForFunction(() => [...document.querySelectorAll('#player audio')].every((a) => a.paused));

test('a session recorded from the microphone plays once listening stops: play, pause, seek, speed, its length and a line from its time', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key' });
  await mockGemini(page, [
    [15, 'final', 'First line.'],
    [35, 'final', 'Second line.'],
  ]);
  assert.ok(await page.isHidden('#player'), 'nothing to play in a new session');
  await page.click('#toggle');
  await listening(page);
  await translated(page, 2);
  await clockPast(page, '00:00:05');
  assert.ok(await page.isHidden('#player'), 'no player while listening');
  assert.equal(await page.locator('#log .seg .time button').count(), 0, 'no time to press while listening');
  await page.click('#toggle');

  await playerReady(page);
  await saved(page);
  const [stored] = await storedSessions(page);
  assert.equal(stored.recordings.length, 1);
  let state = await playerState(page);
  near(state.seek.max, stored.recordings[0].durationMs, 600, 'the length is the recording’s');
  assert.equal(state.current, '00:00:00');
  assert.equal(state.toggle, '再生');
  assert.equal(await page.getAttribute('#playerToggle', 'title'), '再生');
  assert.match(state.seek.valueText, /^00:00:00 \/ 00:00:0\d$/);
  assert.equal(await page.locator('#log .seg .time button').count(), 2, 'each line can be played from its time');
  assert.equal(state.spoken, -1, 'no line is marked before playback');
  assert.equal(
    await timeButton(page, 1).getAttribute('aria-label'),
    `${await timeButton(page, 1).textContent()} から再生`,
  );

  // Play, then pause: the time runs, then stands.
  await page.click('#playerToggle');
  await playedPast(page, 0, 0.5);
  assert.equal((await playerState(page)).toggle, '一時停止');
  await page.click('#playerToggle');
  await paused(page);
  const stopped = (await playerState(page)).audios[0].time;
  assert.ok(stopped > 0.5);
  state = await playerState(page);
  assert.equal(state.toggle, '再生');
  assert.equal(state.audios[0].time, stopped, 'paused where it was');

  // The seek bar moves with the keyboard and the sound follows.
  await page.focus('#playerSeek');
  await page.keyboard.press('Home');
  near((await playerState(page)).audios[0].time, 0, 0.05, 'Home seeks to the start');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  state = await playerState(page);
  near(state.audios[0].time, 2, 0.05, 'two steps of a second');
  assert.equal(state.current, '00:00:02');
  assert.ok(state.audios[0].paused, 'seeking does not start playback');

  // Speed.
  await page.selectOption('#playerRate', '1.5');
  assert.equal((await playerState(page)).audios[0].rate, 1.5);

  // A line's time plays from that line, a second before it was heard (the recognizer's delay).
  const elapsed = stored.segments[1].elapsed;
  await timeButton(page, 1).click();
  await playedPast(page, 0, (elapsed - 1000) / 1000);
  state = await playerState(page);
  near(state.audios[0].time, (elapsed - 1000) / 1000, 0.6, 'started at the line less its lead');
  assert.equal(state.audios[0].rate, 1.5, 'at the speed chosen');
  assert.equal(state.spoken, 1, 'the line is marked');
  assert.equal(state.ariaCurrent, 1, 'and is the current one for screen readers');
  await page.keyboard.press('Space'); // the focus is on the line's time: Space presses it again
  await page.focus('#playerToggle');
  await page.keyboard.press('Space');
  await paused(page);
  assert.deepEqual(errors, []);
  await close();
});

test('the line being spoken is marked and kept in view while playing, until the reader scrolls themselves', async () => {
  const { page, errors, close } = await openApp('', {});
  await page.setViewportSize({ width: 1280, height: 600 });
  await seedPlayableSession(page, { recordings: [{ elapsedStart: 0, seconds: 120 }], lines: manyLines(60) });
  await playerReady(page);
  assert.equal(await page.locator('#log .seg .time button').count(), 60);

  // Line 3 starts at 5 s, played from 4 s; playback reaches line 4 (cue at 6 s) by itself.
  await timeButton(page, 2).click();
  await spokenLine(page, 2);
  await spokenLine(page, 3);
  assert.ok(await lineInView(page, 3));
  await page.click('#playerToggle');
  await paused(page);

  // Far down (line 51 is played from 100 s): the line is scrolled into view.
  await page.fill('#playerSeek', '100000');
  await spokenLine(page, 50);
  await inView(page, 50);

  // The reader scrolls: the transcript is left where they put it.
  await wheelTranscript(page, -300);
  await page.fill('#playerSeek', '20000');
  await spokenLine(page, 10);
  assert.ok(!(await lineInView(page, 10)), 'not brought back into view');
  // "Latest" still goes to the end.
  await page.click('#jump');
  await page.waitForFunction(() => {
    const log = document.getElementById('log');
    return log.scrollHeight - log.scrollTop - log.clientHeight < 2;
  });

  // Pressing a line's time follows again.
  await timeButton(page, 55).click();
  await page.click('#playerToggle');
  await paused(page);
  await page.fill('#playerSeek', '30000');
  await spokenLine(page, 15);
  await inView(page, 15);
  // And so does pressing play, after the reader scrolled away.
  await wheelTranscript(page, 2000);
  await page.fill('#playerSeek', '8000');
  await spokenLine(page, 4);
  assert.ok(!(await lineInView(page, 4)));
  await page.click('#playerToggle');
  await inView(page, 4);
  await page.click('#playerToggle');
  await paused(page);

  // The text of a line stays text: it can be selected.
  const selected = await page.evaluate(() => {
    const src = document.querySelectorAll('#log .seg .src')[0];
    getSelection().selectAllChildren(src);
    return getSelection().toString();
  });
  assert.equal(selected, 'Line 1 of the meeting.');
  assert.deepEqual(errors, []);
  await close();
});

test('a session stopped and started again plays its recordings on one bar, from one into the next', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key' });
  await mockGemini(page, [[10, 'final', 'Before the break.']]);
  await page.click('#toggle');
  await listening(page);
  await clockPast(page, '00:00:02');
  await page.click('#toggle');
  await playerReady(page);
  assert.equal((await playerState(page)).audios.length, 1);

  await page.click('#toggle');
  await listening(page);
  assert.ok(await page.isHidden('#player'));
  assert.equal(await page.locator('#player audio').count(), 0, 'its sound is let go while listening');
  await clockPast(page, '00:00:05');
  await page.click('#toggle');
  await page.waitForFunction(() => document.querySelectorAll('#player audio').length === 2);
  await playerReady(page);
  await saved(page);
  const [stored] = await storedSessions(page);
  const [first, second] = stored.recordings;
  const state = await playerState(page);
  near(state.seek.max, first.durationMs + second.durationMs, 1000, 'one bar over both, without the pause');

  // From the last whole second (the bar's step) at least half a second before the end of the first,
  // then on into the second. The bar is in the recordings' audio, which is up to a quarter second
  // shorter than the time the session counted for them (durationMs): this is still inside the first.
  const from = Math.floor((first.durationMs - 500) / 1000) * 1000;
  await page.fill('#playerSeek', String(from));
  await page.click('#playerToggle');
  // The first plays to its end, the second on from its start, and the bar (whole seconds, moved when
  // the playing element reports its time) goes on past where playback began.
  await page.waitForFunction((from) => {
    const [one, two] = document.querySelectorAll('#player audio');
    const bar = Number(document.getElementById('playerSeek').value);
    return one.ended && !two.paused && two.currentTime > 0.3 && bar > from;
  }, from);
  const after = await playerState(page);
  assert.equal(after.playing, 1);
  assert.ok(after.audios[0].paused, 'the first one is done');
  await page.click('#playerToggle');
  await paused(page);
  assert.deepEqual(errors, []);
  await close();
});

test('two recordings of a stored session: one bar, lines in each, and playback crosses from one into the next', async () => {
  const { page, errors, close } = await openApp('', {});
  await seedPlayableSession(page, {
    recordings: [
      { elapsedStart: 0, seconds: 4 },
      { elapsedStart: 30_000, seconds: 4 },
    ],
    lines: [
      { elapsed: 2000, src: 'Before the break.', tgt: '休憩の前。' },
      { elapsed: 20_000, src: 'Said while recording was off.', tgt: '録音を止めていた間。' },
      { elapsed: 32_000, src: 'After the break.', tgt: '休憩の後。' },
    ],
  });
  await playerReady(page);
  const state = await playerState(page);
  assert.equal(state.total, '00:00:08');
  assert.equal(state.seek.max, 8000);
  assert.equal(await page.locator('#log .seg .time button').count(), 2);
  assert.equal(await timeButton(page, 1).count(), 0, 'a line with nothing recorded keeps a plain time');
  assert.equal(await page.locator('#log .seg').nth(1).locator('.time').textContent(), '00:00:20');

  await timeButton(page, 2).click();
  await playedPast(page, 1, 1.05);
  assert.equal((await playerState(page)).spoken, 2);
  await page.click('#playerToggle');

  await page.fill('#playerSeek', '3000');
  await page.click('#playerToggle');
  await playedPast(page, 1, 0.2);
  await spokenLine(page, 2);
  const crossed = await playerState(page);
  assert.ok(crossed.audios[0].paused);
  assert.ok(crossed.seek.value >= 4000);
  await page.click('#playerToggle');
  await paused(page);
  assert.deepEqual(errors, []);
  await close();
});

test('an imported audio file plays, its lines from the time of their first word', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key' });
  await mockSpeakers(page, { analyze: () => ({ body: rebuildAnswer() }) });
  await mockLineTranslation(page);
  await chooseAudioFile(page, wavFile());
  await fileRead(page);
  await page.click('#importConfirm');
  await page.waitForFunction(() => document.querySelectorAll('#log .seg').length === 4);
  await playerReady(page);
  assert.equal((await playerState(page)).total, '00:00:20');
  await timeButton(page, 1).click();
  await playedPast(page, 0, 5);
  near((await playerState(page)).audios[0].time, (REBUILT_LINES[1].at - 250) / 1000, 0.5, 'a quarter second early');
  await page.click('#playerToggle');
  await paused(page);
  assert.deepEqual(errors, []);
  await close();
});

test('a rebuilt transcript plays from the time of its first words, and the one put back from a second early', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key' });
  await seedRecordedSession(page);
  await mockSpeakers(page, { analyze: () => ({ body: rebuildAnswer() }) });
  await mockLineTranslation(page);
  await playerReady(page);
  const from = async (line) => {
    await timeButton(page, line).click();
    await page.waitForFunction(() => [...document.querySelectorAll('#player audio')].some((a) => !a.paused));
    const time = (await playerState(page)).audios[0].time;
    await page.click('#playerToggle');
    await paused(page);
    return time;
  };
  near(await from(1), (RECORDED_LINES[1].elapsed - 1000) / 1000, 0.5, 'made while listening');

  await page.click('#rebuild');
  await page.waitForSelector('#rebuildDialog[open]');
  await page.click('#rebuildConfirm');
  await page.waitForSelector('#restoreTranscript:not([hidden])');
  await page.waitForFunction(() => document.querySelectorAll('#log .seg .time button').length === 4);
  near(await from(1), (REBUILT_LINES[1].at - 250) / 1000, 0.5, 'rebuilt');

  page.on('dialog', (dialog) => dialog.accept());
  await page.click('#restoreTranscript');
  await page.waitForSelector('#restoreTranscript', { state: 'hidden' });
  await page.waitForFunction(() => document.querySelectorAll('#log .seg .time button').length === 4);
  near(await from(1), (RECORDED_LINES[1].elapsed - 1000) / 1000, 0.5, 'put back');
  assert.deepEqual(errors, []);
  await close();
});

test('no player for a session without a recording, nor while listening, which stops playback', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key' });
  await seedRecordedSession(page, { extra: { recordings: [] } });
  assert.ok(await page.isHidden('#player'));
  assert.equal(await page.locator('#log .seg .time button').count(), 0, 'plain times');

  await seedRecordedSession(page);
  await playerReady(page);
  await page.click('#playerToggle');
  await playedPast(page, 0, 0.2);
  const audio = await page.evaluateHandle(() => document.querySelector('#player audio'));
  await mockGemini(page, []);
  await page.click('#toggle');
  await listening(page);
  assert.ok(await page.isHidden('#player'));
  assert.ok(await audio.evaluate((a) => a.paused && !a.isConnected), 'the sound stops');
  assert.equal(await page.locator('#log .seg .time button').count(), 0, 'plain times while listening');
  assert.equal(await page.locator('#log .seg.spoken').count(), 0);
  await page.click('#toggle');
  await playerReady(page);
  assert.deepEqual(errors, []);
  await close();
});

test('opening another session or deleting the one playing stops the sound and lets go of its recordings', async () => {
  const { page, errors, close } = await openApp('', {}, urlWatch);
  page.on('dialog', (dialog) => dialog.accept());
  await seedRecordedSession(page);
  await playerReady(page);
  const playing = async () => {
    await page.click('#playerToggle');
    await playedPast(page, 0, 0.2);
    return {
      audio: await page.evaluateHandle(() => document.querySelector('#player audio')),
      url: await page.evaluate(() => document.querySelector('#player audio').src),
    };
  };
  const letGo = async ({ audio, url }, what) => {
    assert.ok(await audio.evaluate((a) => a.paused && !a.isConnected && !a.src), `${what}: the sound stops`);
    assert.ok(await page.evaluate((u) => window.__urls.revoked.includes(u), url), `${what}: the URL is revoked`);
  };

  let shown = await playing();
  await page.click('#newSession');
  await page.waitForFunction(() => document.querySelectorAll('#log .seg').length === 0);
  assert.ok(await page.isHidden('#player'));
  await letGo(shown, 'another session');

  await page.click('#sessionList .session:not(.current) .open');
  await playerReady(page);
  shown = await playing();
  await page.click('#sessionList .session.current .act[aria-label="削除"]');
  await page.waitForFunction(() => document.querySelectorAll('#log .seg').length === 0);
  await letGo(shown, 'deleted');
  const made = await page.evaluate(() => window.__urls.made);
  const revoked = await page.evaluate(() => window.__urls.revoked);
  assert.deepEqual(
    made.filter((u) => !revoked.includes(u)),
    [],
    'every URL made for a recording is revoked',
  );
  assert.deepEqual(errors, []);
  await close();
});
