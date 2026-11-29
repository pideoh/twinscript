// Playing a session's recording: sessions with recordings written the way the app stores them
// (several recordings, many lines), a session recorded from the fake microphone, and readers of the
// player and its <audio> elements.

import { reload } from './app.js';

// Writes a stopped session to IndexedDB and reloads the page to show it. recordings: [{ elapsedStart,
// seconds }], each stored as a WAV of a quiet tone that long; lines: [{ elapsed, src, tgt }]. Returns
// the session's id.
export async function seedPlayableSession(page, { recordings, lines, title = 'Playback', extra = {} }) {
  const id = await page.evaluate(
    ({ recordings, lines, title, extra }) => {
      const wav = (seconds) => {
        const rate = 8000;
        const n = rate * seconds;
        const bytes = new DataView(new ArrayBuffer(44 + n * 2));
        const text = (at, s) => {
          for (let i = 0; i < s.length; i++) bytes.setUint8(at + i, s.charCodeAt(i));
        };
        text(0, 'RIFF');
        bytes.setUint32(4, 36 + n * 2, true);
        text(8, 'WAVEfmt ');
        bytes.setUint32(16, 16, true);
        bytes.setUint16(20, 1, true);
        bytes.setUint16(22, 1, true);
        bytes.setUint32(24, rate, true);
        bytes.setUint32(28, rate * 2, true);
        bytes.setUint16(32, 2, true);
        bytes.setUint16(34, 16, true);
        text(36, 'data');
        bytes.setUint32(40, n * 2, true);
        for (let i = 0; i < n; i++)
          bytes.setInt16(44 + i * 2, Math.round(3000 * Math.sin((i / rate) * 2 * Math.PI * 220)), true);
        return new Blob([bytes.buffer], { type: 'audio/wav' });
      };
      const now = Date.now();
      const sessionId = `playback-${now}`;
      const recs = recordings.map((r, i) => ({
        id: `rec-${i + 1}`,
        startedAt: now + i,
        elapsedStart: r.elapsedStart,
        durationMs: r.seconds * 1000,
        mime: 'audio/wav',
      }));
      const last = recordings.at(-1);
      const session = {
        id: sessionId,
        title,
        customTitle: true,
        createdAt: now,
        updatedAt: now,
        langA: 'en-US',
        langB: 'ja-JP',
        activeMs: last ? last.elapsedStart + last.seconds * 1000 : 0,
        usage: { version: 1, transcription: {}, translation: {}, summary: {} },
        recordings: recs,
        segmentCount: lines.length,
        ...extra,
      };
      return new Promise((resolve, reject) => {
        const open = indexedDB.open('twinscript');
        open.onsuccess = () => {
          const tx = open.result.transaction(['sessions', 'segments', 'audio'], 'readwrite');
          tx.objectStore('sessions').put(session);
          for (const [pos, line] of lines.entries()) {
            tx.objectStore('segments').put({ sessionId, pos, id: `l${pos}`, at: now + line.elapsed, ...line });
          }
          for (const [i, r] of recordings.entries()) {
            tx.objectStore('audio').add({ sessionId, recId: recs[i].id, blob: wav(r.seconds) });
          }
          tx.oncomplete = () => {
            open.result.close();
            localStorage.setItem('rt-current', sessionId);
            resolve(sessionId);
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    },
    { recordings, lines, title, extra },
  );
  await reload(page);
  await page.waitForFunction((n) => document.querySelectorAll('#log .seg').length === n, lines.length);
  return id;
}

// `count` lines, one every `everyMs` from `firstMs`, as { elapsed, src, tgt }.
export const manyLines = (count, { firstMs = 1000, everyMs = 2000 } = {}) =>
  Array.from({ length: count }, (_, i) => ({
    elapsed: firstMs + i * everyMs,
    src: `Line ${i + 1} of the meeting.`,
    tgt: `会議の ${i + 1} 行目。`,
  }));

// Waits until the player is shown with its controls usable (the recordings were read and measured).
export const playerReady = (page) => page.waitForSelector('#player:not([hidden]) #playerToggle:not(:disabled)');

// What the player and its <audio> elements are doing: each element's { time (s), paused, rate,
// src }, which one plays, the position and length shown, the seek bar, the play button's name, and the
// line marked as spoken by its look and for screen readers (its index among the lines, or -1).
export const playerState = (page) =>
  page.evaluate(() => {
    const audios = [...document.querySelectorAll('#player audio')];
    const seek = document.getElementById('playerSeek');
    const lines = [...document.querySelectorAll('#log .seg')];
    return {
      shown: !document.getElementById('player').hidden,
      audios: audios.map((a) => ({ time: a.currentTime, paused: a.paused, rate: a.playbackRate, src: a.src })),
      playing: audios.findIndex((a) => !a.paused),
      current: document.getElementById('playerCurrent').textContent,
      total: document.getElementById('playerTotal').textContent,
      seek: { value: Number(seek.value), max: Number(seek.max), valueText: seek.getAttribute('aria-valuetext') },
      toggle: document.getElementById('playerToggle').getAttribute('aria-label'),
      spoken: lines.findIndex((l) => l.classList.contains('spoken')),
      ariaCurrent: lines.findIndex((l) => l.getAttribute('aria-current') === 'true'),
    };
  });

// Waits until recording `index` plays past `seconds`.
export const playedPast = (page, index, seconds) =>
  page.waitForFunction(
    ({ index, seconds }) => {
      const audio = document.querySelectorAll('#player audio')[index];
      return audio && !audio.paused && audio.currentTime > seconds;
    },
    { index, seconds },
  );

// Waits until line `index` (among the lines on the page) is the one marked as spoken.
export const spokenLine = (page, index) =>
  page.waitForFunction((i) => document.querySelectorAll('#log .seg')[i]?.classList.contains('spoken'), index);

// Whether line `index` is wholly inside the transcript's visible area.
export const lineInView = (page, index) =>
  page.evaluate((i) => {
    const log = document.getElementById('log').getBoundingClientRect();
    const line = document.querySelectorAll('#log .seg')[i].getBoundingClientRect();
    return line.top >= log.top - 1 && line.bottom <= log.bottom + 1;
  }, index);

// Scrolls the transcript by `deltaY` with the mouse wheel, as a reader does, and waits until the page
// has received the wheel event. mouse.wheel returns before that: the event reaches a page's (passive)
// listeners later, how much later depends on the machine, and a window in the background gets it later
// still.
export async function wheelTranscript(page, deltaY) {
  await page.evaluate(() => {
    window.__wheeled = false;
    document.getElementById('log').addEventListener(
      'wheel',
      () => {
        window.__wheeled = true;
      },
      { once: true, passive: true },
    );
  });
  const box = await page.locator('#log').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, deltaY);
  await page.waitForFunction(() => window.__wheeled);
}

// The object URLs the page makes and revokes, kept in window.__urls, as an init script for openApp.
export const urlWatch = {
  script: () => {
    const urls = { made: [], revoked: [] };
    window.__urls = urls;
    const make = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (object) => {
      const url = make(object);
      urls.made.push(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      urls.revoked.push(url);
      revoke(url);
    };
  },
};
