// Pictures of the demo mode (?mock=1) for the README: the animation at the top, and stills of what it
// does not show (three languages, a recorded session with speaker names) or shows only in passing (a
// summary, two questions).
//
//   node scripts/demo.mjs [out.png] [--frames dir]   the animation; default docs/demo.png. --frames
//                                                    also writes each frame as a PNG into dir
//   node scripts/demo.mjs --stills [dir]             three-languages.png, summary.png, questions.png,
//                                                    recorded-session.png; default docs/
//
// The animation is one loop of the whole use: listening in two languages, stopping, a summary on the
// Summary tab, a question answered on the Questions tab. It and the stills take the same steps.
//
// No API key or microphone is needed. Needs Chrome (set PW_CHANNEL to use another installed
// browser). Animation frames are plain screenshots joined into an APNG here, so no encoder is
// required; a screen that stays the same is one frame shown longer, not repeated frames. Every
// picture starts from the same fixed time and the page's clock only moves when the script moves it,
// so the name of the new session and every date and time shown are the same on every run. The demo
// cannot record, so the recorded session is written into the page's storage the way the app stores
// one: an invented meeting and a silent recording.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';
import { chromium } from 'playwright-core';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const stills = args[0] === '--stills';
const framesAt = args.indexOf('--frames');
const framesDir = framesAt >= 0 ? args.splice(framesAt, 2)[1] : null;
const out = args[stills ? 1 : 0] || join(ROOT, stills ? 'docs' : 'docs/demo.png');
const WIDTH = 1100;
const HEIGHT = 660;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try {
    const file = join(ROOT, path.endsWith('/') ? `${path}index.html` : path);
    res
      .writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' })
      .end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome' });
// The demo in English and the dark theme, ready to start. clock: a fixed start time for the page.
async function openDemo({ scale = 1, clock } = {}) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: scale,
    colorScheme: 'dark',
    locale: 'en-US',
    timezoneId: clock ? 'UTC' : undefined,
  });
  await context.addInitScript(() => localStorage.setItem('rt-settings', JSON.stringify({ uiLang: 'en' })));
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error('page error:', e.message));
  if (clock) await page.clock.install({ time: clock });
  await page.goto(`${origin}/?mock=1`);
  await page.waitForFunction(() => document.querySelector('#toggle')?.onclick);
  return page;
}

// The time every picture starts from.
const START = Date.UTC(2026, 0, 15, 9, 0, 0);

// --- The page every picture is taken from: the demo with its clock stopped once it has loaded, then
// moved on by the script in small steps, so the session starts at the same time on every run and
// every time it shows comes out the same. recorder: takes animation frames as the clock runs.
async function steppedPage({ scale = 2, step = 100, recorder } = {}) {
  const page = await openDemo({ scale, clock: START });
  await page.clock.pauseAt(START + 10_000);
  // Runs the page's clock until the condition holds in the page.
  const until = async (condition, arg) => {
    await recorder?.frame(page);
    for (let ms = 0; !(await page.evaluate(condition, arg)); ms += step) {
      if (ms > 120_000) throw new Error(`timed out waiting for ${condition}`);
      await page.clock.runFor(step);
      await recorder?.tick(page, step);
    }
    await recorder?.frame(page);
  };
  const shoot = async (name) => {
    await page.mouse.move(0, 0);
    await until(() => document.getElementById('toast').hidden);
    await page.screenshot({ path: join(out, name) });
    console.log(join(out, name));
  };
  return { page, until, shoot };
}

// --- The steps through the demo meeting, taken by the animation and the stills alike.

// Listens until each sentence of the demo meeting is written down with its `targets` translations
// (with one, the translation is the segment's text; with more, one line each).
async function listen({ page, until }, targets) {
  await page.click('#toggle');
  await until((n) => {
    const done = [...document.querySelectorAll('.seg:not(.live)')];
    const translated = (seg) =>
      n === 1
        ? seg.querySelector('.tgt:not(.pending)')?.textContent
        : seg.querySelectorAll('.tgt-line:not(.pending)').length === n;
    return done.length >= 5 && done.every(translated);
  }, targets);
}

async function stop({ page, until }) {
  await page.click('#toggle');
  await until(() => document.getElementById('statusText').textContent === 'Stopped');
}

// A summary made with the quick template.
async function summarize({ page, until }) {
  await page.click('#tabSummary');
  await page.selectOption('#summaryTemplate', 'preset:quick');
  await page.click('#summarize');
  await until(
    () =>
      document.getElementById('summarize').getAttribute('aria-busy') === 'false' &&
      document.querySelector('#summaryContent li'),
  );
}

// Questions, each answered with the times of the lines it relies on.
async function ask({ page, until }, questions) {
  await page.click('#tabQuestions');
  for (const [n, question] of questions.entries()) {
    await page.fill('#question', question);
    await page.click('#ask');
    await until(
      (count) =>
        document.querySelectorAll('#questionsList .turn').length === count && document.getElementById('askStop').hidden,
      n + 1,
    );
  }
  await page.locator('#question').blur();
}

// --- The animation. Frames are taken as the page's clock runs: one every `every` ms of page time,
// each shown for `show` ms, plus one when a step starts waiting and one when it is done. A frame the
// same as the one before it lengthens that one instead of being added.
function recorder() {
  const frames = [];
  let pace;
  let since = 0;
  return {
    frames,
    pace(every, show) {
      pace = { every, show };
    },
    async frame(page) {
      await page.mouse.move(0, 0);
      const png = await page.screenshot({ type: 'png' });
      const last = frames.at(-1);
      if (last?.png.equals(png)) last.ms += pace.show;
      else frames.push({ png, ms: pace.show });
      since = 0;
    },
    async tick(page, ms) {
      since += ms;
      if (since >= pace.every) await this.frame(page);
    },
    // How long the last frame stays before what comes next.
    hold(ms) {
      frames.at(-1).ms = ms;
    },
  };
}

async function record() {
  const rec = recorder();
  const session = await steppedPage({ scale: 1, step: 50, recorder: rec });
  // Ready to start; then each sentence growing as it is spoken, its translation following, a little
  // slower than it happens.
  rec.pace(250, 400);
  await rec.frame(session.page);
  rec.hold(1500);
  await listen(session, 1);
  rec.hold(1500);
  await stop(session);
  rec.hold(1500);
  // The summary and the answer seen arriving, then each held long enough to read.
  rec.pace(100, 200);
  await summarize(session);
  rec.hold(3500);
  await ask(session, ['How is load testing going?']);
  await rec.frame(session.page);
  rec.hold(4000);

  const apng = toApng(rec.frames);
  await writeFile(out, apng);
  if (framesDir) {
    await mkdir(framesDir, { recursive: true });
    for (const [i, { png }] of rec.frames.entries()) {
      await writeFile(join(framesDir, `${String(i).padStart(3, '0')}.png`), png);
    }
  }
  const seconds = rec.frames.reduce((sum, f) => sum + f.ms, 0) / 1000;
  console.log(`${out}: ${rec.frames.length} frames, ${seconds} s, ${(apng.length / 1e6).toFixed(1)} MB`);
  console.log(`frame times (ms): ${rec.frames.map((f) => f.ms).join(' ')}`);
}

// --- Stills: one demo session with three languages, then its summary and two questions about it.
async function takeStills() {
  const session = await steppedPage();
  const { page, shoot } = session;

  // Three languages: each sentence of the demo meeting, translated into the other two.
  await page.click('#listenChoices'); // the languages are chosen in the bottom bar's popover
  await page.selectOption('#langC', 'cmn-Hans-CN');
  await page.click('#listenChoices');
  await listen(session, 2);
  await stop(session);
  await shoot('three-languages.png');

  await summarize(session);
  await shoot('summary.png');

  await ask(session, ['How is load testing going?', 'When is the report due?']);
  await shoot('questions.png');
}

// --- A recorded session as users see it: earlier sessions in the sidebar, the speakers' names on the
// lines, and the session's actions in the header. Invented content; the recording is silence.
const HOUR = 3_600_000;
const EARLIER = [
  {
    title: 'Design review',
    at: START - 2 * 24 * HOUR + 5 * HOUR,
    lines: [
      ['en-US', 'The new settings page is ready for review.', '新しい設定画面のレビューの準備ができました。'],
      ['ja-JP', '色のコントラストを確認しておきます。', 'I will check the color contrast.'],
    ],
  },
  {
    title: 'Vendor call',
    at: START - 24 * HOUR + 1.5 * HOUR,
    lines: [
      ['en-US', 'Can you confirm the delivery date?', '納品日を確認していただけますか。'],
      ['ja-JP', '来月の十日でお願いします。', 'The tenth of next month, please.'],
    ],
  },
];
const RECORDED = {
  title: 'Release planning',
  at: START - HOUR,
  speakers: [
    { id: 's1', name: 'Maya' },
    { id: 's2', name: 'Kenji' },
  ],
  // [speaker, language, elapsed ms, what was said, its translation]
  lines: [
    ['s1', 'en-US', 2000, "Let's go over the release plan for next week.", '来週のリリース計画を確認しましょう。'],
    [
      's2',
      'ja-JP',
      8000,
      'テストはほぼ終わっていて、残りは決済画面だけです。',
      'Testing is almost done; only the payment screen is left.',
    ],
    ['s1', 'en-US', 15000, 'How long do you need for the payment screen?', '決済画面にはどれくらい必要ですか。'],
    [
      's2',
      'ja-JP',
      21000,
      '二日あれば終わります。水曜日には共有できます。',
      'Two days should do it. I can share it on Wednesday.',
    ],
    [
      's1',
      'en-US',
      28000,
      'Good. Then we freeze the build on Thursday.',
      'いいですね。では木曜日にビルドを確定します。',
    ],
    ['s2', 'ja-JP', 34000, '了解です。リリースノートは私が書きます。', 'Understood. I will write the release notes.'],
  ],
  recordingMs: 40_000,
};

async function takeRecordedStill() {
  const { page, until, shoot } = await steppedPage();
  await page.evaluate(
    ({ earlier, recorded }) => {
      // A silent WAV as long as the recording.
      const rate = 8000;
      const n = (rate * recorded.recordingMs) / 1000;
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
      const blob = new Blob([bytes.buffer], { type: 'audio/wav' });

      const session = (id, title, at, lines, extra) => ({
        session: {
          id,
          title,
          customTitle: true,
          createdAt: at,
          updatedAt: at + lines.at(-1).elapsed,
          langA: 'en-US',
          langB: 'ja-JP',
          activeMs: lines.at(-1).elapsed + 5000,
          usage: { version: 1, transcription: {}, translation: {}, summary: {} },
          segmentCount: lines.length,
          ...extra,
        },
        segments: lines.map((line, pos) => ({
          sessionId: id,
          pos,
          id: `${id}-${pos}`,
          at: at + line.elapsed,
          ...line,
        })),
      });
      const all = [
        ...earlier.map((s, i) =>
          session(
            `earlier-${i}`,
            s.title,
            s.at,
            s.lines.map(([lang, src, tgt], j) => ({ elapsed: 2000 + j * 6000, lang, src, tgt })),
          ),
        ),
        session(
          'recorded',
          recorded.title,
          recorded.at,
          recorded.lines.map(([speaker, lang, elapsed, src, tgt]) => ({ elapsed, lang, src, tgt, speaker })),
          {
            activeMs: recorded.recordingMs,
            recordings: [
              {
                id: 'rec-1',
                startedAt: recorded.at,
                elapsedStart: 0,
                durationMs: recorded.recordingMs,
                mime: 'audio/wav',
              },
            ],
            speakerLabels: { speakers: recorded.speakers, madeAt: recorded.at + 1_800_000, uncertain: false },
          },
        ),
      ];
      return new Promise((resolve, reject) => {
        const open = indexedDB.open('twinscript');
        open.onsuccess = () => {
          const tx = open.result.transaction(['sessions', 'segments', 'audio'], 'readwrite');
          for (const { session, segments } of all) {
            tx.objectStore('sessions').put(session);
            for (const seg of segments) tx.objectStore('segments').put(seg);
          }
          tx.objectStore('audio').add({ sessionId: 'recorded', recId: 'rec-1', blob });
          tx.oncomplete = () => {
            open.result.close();
            localStorage.setItem('rt-current', 'recorded');
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    },
    { earlier: EARLIER, recorded: RECORDED },
  );
  await page.reload();
  await until(
    (n) =>
      document.querySelectorAll('#log .seg .speaker').length === n &&
      !document.getElementById('rebuild').hidden &&
      !document.getElementById('playerToggle').disabled,
    RECORDED.lines.length,
  );
  await shoot('recorded-session.png');
}

// --- APNG: the first frame's header, then every frame's image data as an animation frame shown for
// its own time. frames: [{ png, ms }].
function chunks(png) {
  const list = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    list.push({ type: png.toString('latin1', at + 4, at + 8), data: png.subarray(at + 8, at + 8 + length) });
    at += 12 + length;
  }
  return list;
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(body) >>> 0);
  return Buffer.concat([head, body, tail]);
}
const u32 = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
};

function toApng(frames) {
  const first = chunks(frames[0].png);
  const header = first.find((c) => c.type === 'IHDR').data;
  const parts = [
    frames[0].png.subarray(0, 8),
    chunk('IHDR', header),
    chunk('acTL', Buffer.concat([u32(frames.length), u32(0)])),
  ];
  let seq = 0;
  frames.forEach(({ png, ms }, i) => {
    const list = chunks(png);
    if (!list.find((c) => c.type === 'IHDR').data.equals(header)) throw new Error(`frame ${i} has another format`);
    const control = Buffer.alloc(26);
    control.writeUInt32BE(seq++, 0);
    control.writeUInt32BE(WIDTH, 4);
    control.writeUInt32BE(HEIGHT, 8);
    control.writeUInt16BE(ms, 20);
    control.writeUInt16BE(1000, 22);
    parts.push(chunk('fcTL', control));
    for (const c of list.filter((c) => c.type === 'IDAT')) {
      parts.push(i === 0 ? chunk('IDAT', c.data) : chunk('fdAT', Buffer.concat([u32(seq++), c.data])));
    }
  });
  parts.push(chunk('IEND', Buffer.alloc(0)));
  return Buffer.concat(parts);
}

if (stills) {
  await mkdir(out, { recursive: true });
  await takeStills();
  await takeRecordedStill();
} else await record();
await browser.close();
server.close();
