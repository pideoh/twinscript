// When the sentence being spoken is translated, and what is shown for it. DOM-free: the clock and
// timers are injected, so the same code runs in the app, in Node (scripts/tuning/replay.mjs) and in
// tests with fake timers.
//
// One pacer serves one line of in-progress text (the sentence being spoken) for a whole session:
//   update(text)  the in-progress text changed (the whole sentence so far)
//   finish(finalText)  the sentence was finished (finalText: its finished text); a result still on
//                 its way for it is not shown. Returns what its final translation can use:
//                   previous(line)  what was last shown for the sentence;
//                   settled  null, or answer(line): the answers of the sentence's last request, when
//                            it was made from the same text as the finished one (sameText) and has
//                            been answered. They are the final translation: no other request is needed;
//                   pending  null, or a promise of answer(line) (null when it fails) for that
//                            request when it is still on its way.
//                 A settled translation may lack the closing punctuation of the source, since the
//                 text it was made from did; nothing patches it in.
//   cancel()      the sentence was dropped, or the session stopped; a result on its way is not shown
// `line` is a target's code, or omitted for the single translation.
// The caller supplies
//   translate(text, { sentence, isCurrent, previous, keep, answer }) -> Promise<result>  sends the
//       request(s). With several targets it may send one per target and show each line itself,
//       checking isCurrent(); a falsy result then means there is nothing more for the pacer to show.
//       previous(line): what is shown for the sentence, for the model to continue; keep(line, out):
//       the caller showed `out` on that line itself; answer(line, out): the caller got `out` for that
//       line, whether or not the sentence is still being spoken.
//   show(result, { text, sentence })  shows a result for the sentence still being spoken; it
//       replaces whatever was shown for it before.
//   onRateLimit(err)  told when a request was refused for the rate limit.
import { RateLimitError } from './translator.js';

const value = (v) => (typeof v === 'function' ? v() : v);

// Commas and full stops, which the recognizer adds or moves between an in-progress result and the
// final one without changing what was said. A stop or comma between digits (3.5, 1,000) stays.
const NEUTRAL =
  /(?<!\p{Nd})[、。，,.｡､](?!\p{Nd})|(?<=\p{Nd})[、。，,.｡､](?!\p{Nd})|(?<!\p{Nd})[、。，,.｡､](?=\p{Nd})/gu;

// Whether two texts of a sentence say the same thing: equal after trimming, collapsing whitespace,
// and ignoring case, commas and full stops. The recognizer's final result often differs from its
// last in-progress one only by a closing full stop. Marks that change the meaning count as a
// difference: a question or exclamation mark, a percent or currency sign, an apostrophe. Empty
// texts are never the same. Pure.
export function sameText(a, b) {
  const norm = (s) =>
    String(s ?? '')
      .normalize('NFKC')
      .replace(/[’‘]/gu, "'")
      .replace(NEUTRAL, '')
      .replace(/\s+/gu, ' ')
      .trim()
      .toLowerCase();
  const x = norm(a);
  return x !== '' && x === norm(b);
}

// A request at most every `interval` seconds while the text keeps changing, never two at once for
// the same sentence, none for text shorter than `minLength` or already sent, and none for `pauseMs`
// after a rate-limit error. The timing is per sentence: a new sentence's first request goes out at
// once, whatever is still on its way or was sent for the one before.
export function createPacer({
  translate,
  show,
  onRateLimit,
  isRateLimit = (err) => err instanceof RateLimitError,
  now = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  options: { interval = 1.5, minLength = 4, pauseMs = 60_000, enabled = true } = {},
}) {
  const sentence = (id) => ({
    id,
    text: '',
    sent: null,
    lastAt: null,
    busy: false,
    timer: null,
    shown: new Map(),
    last: null, // the latest request: { text, answers, done, ok, result }
  });
  let cur = sentence(0);
  let pausedUntil = 0;

  // Showing a line replaces the single translation, and the other way round.
  const previousOf = (c) => (line) => c.shown.get(line ?? '');
  const answersOf = (req) => (line) => req.answers.get(line ?? '');
  function keep(c, line, out) {
    if (line == null) c.shown.clear();
    else c.shown.delete('');
    c.shown.set(line ?? '', out);
  }

  function schedule() {
    const c = cur;
    if (c.timer !== null) return; // the waiting request takes the text as it is then
    if (!value(enabled) || c.busy) return;
    const t = now();
    if (t < pausedUntil || c.text === c.sent || c.text.length < minLength) return;
    const due = c.lastAt === null ? t : c.lastAt + value(interval) * 1000;
    c.timer = setTimer(() => fire(c), Math.max(0, due - t));
  }

  async function fire(c) {
    c.timer = null;
    const { text } = c;
    if (cur !== c || text.length < minLength || text === c.sent) return;
    const isCurrent = () => cur === c;
    c.busy = true;
    c.sent = text;
    c.lastAt = now();
    // What this request answers is kept for the sentence even when it arrives after the sentence was
    // finished, so finish() can hand it over as the final translation.
    const req = { text, answers: new Map(), done: false, ok: false };
    let resolve = null;
    req.result = new Promise((r) => {
      resolve = r;
    });
    c.last = req;
    const answer = (line, out) => {
      if (out) req.answers.set(line ?? '', out);
    };
    try {
      const out = await translate(text, {
        sentence: c.id,
        isCurrent,
        previous: previousOf(c),
        keep: (line, shown) => {
          if (isCurrent() && shown) keep(c, line, shown);
        },
        answer,
      });
      answer(undefined, out);
      req.ok = true;
      if (isCurrent() && out) {
        show(out, { text, sentence: c.id });
        keep(c, undefined, out);
      }
    } catch (err) {
      if (isRateLimit(err)) {
        pausedUntil = now() + pauseMs;
        onRateLimit?.(err);
      }
    } finally {
      c.busy = false;
      req.done = true;
      resolve(req.ok ? answersOf(req) : null);
      if (isCurrent()) schedule();
    }
  }

  function end() {
    const c = cur;
    if (c.timer !== null) clearTimer(c.timer);
    c.timer = null;
    cur = sentence(c.id + 1);
    return c;
  }

  return {
    update(text) {
      cur.text = text;
      schedule();
    },
    finish(finalText) {
      const c = end();
      const req = c.last;
      const same = !!req && sameText(req.text, finalText);
      return {
        previous: previousOf(c),
        settled: same && req.done && req.ok ? answersOf(req) : null,
        pending: same && !req.done ? req.result : null,
      };
    },
    cancel() {
      end();
    },
  };
}
