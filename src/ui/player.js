// The player of a session's recording: the bar at the bottom of the Transcript tab (play and pause,
// the time, a seek bar over all the recordings, the speed), one <audio> element per recording fed
// an object URL of its stored chunks, and which lines can be played from their time. Where a line
// is in the recordings, and the one seek bar over them, is the arithmetic of src/session/playback.js.
//
// A recording is read and its length probed once, when a session with recordings is shown (or when
// listening stops and added one): Chrome reports no length for the app's WebM, so the length comes
// from the probe (`probe`, probeAudio of src/session/audio-reader.js), else from the element. Until
// that is done the controls are disabled and every time in the transcript is plain. The URLs are
// revoked and the sound stopped whenever the session on screen changes (another one is opened, it is
// deleted) and when listening starts; the player is hidden while listening and for a session without
// a recording. The transcript view marks the line being spoken and turns times into buttons; the
// player tells it through `showPlayable` and `markSpoken`, and it calls playLine when a time is pressed.

import { formatElapsed } from '../session/exporter.js';
import { fromBar, leadFor, lineAt, lineCues, nextRecording, playbackTimeline, toBar } from '../session/playback.js';

// Playback that is this close to the end of the last recording counts as finished: play starts over.
const END_MS = 250;

/**
 * The length of a recording in ms: what the probe found ({ seconds }, or null when it could not read
 * the file), else what the <audio> element reports (`elementSeconds`; Infinity or NaN for a WebM
 * without its length), else null: the recording cannot be played.
 */
export function lengthMs(probed, elementSeconds) {
  for (const seconds of [probed?.seconds, elementSeconds]) {
    if (Number.isFinite(seconds) && seconds > 0) return Math.round(seconds * 1000);
  }
  return null;
}

/** Where pressing play starts on the seek bar: where playback is, or the start once it has reached the end. */
export const resumeAt = (barMs, totalMs) => (barMs >= totalMs - END_MS ? 0 : Math.max(0, barMs));

/**
 * What the player says about the position: the time played (`current`) and the length (`total`) in
 * the transcript's form (h:mm:ss), and the seek bar's value text for screen readers (`valueText`).
 */
export function positionText(t, barMs, totalMs) {
  const current = formatElapsed(Math.min(barMs, totalMs));
  const total = formatElapsed(totalMs);
  return { current, total, valueText: t('player.position', { current, total }) };
}

// els: the page's elements (player, playerToggle, playerCurrent, playerTotal, playerSeek, playerRate);
// t: i18n; toast(message, ms, variant); store: the session store (getAudioChunks); probe(blob): a
// recording's length ({ seconds }) or null; getCurrent(): the session on screen; isRunning(): whether
// listening; showPlayable(indices): the lines (by index in the session) whose time plays them, null for
// none; markSpoken(index, follow): marks the line being spoken (null: none), follow: keep it in view
// again from now on.
export function createPlayer({ els, t, toast, store, probe, getCurrent, isRunning, showPlayable, markSpoken }) {
  let loaded = null; // { sess, key, recs: [{ audio, url }], timeline, cues, ready } for the session shown
  let at = { recording: 0, positionMs: 0 }; // where playback is
  let playing = false;
  let rate = 1;
  let moved = false; // whether playback was started or moved since the session was shown

  const keyOf = (sess) => sess.recordings.map((r) => r.id).join();
  const barMs = () => (loaded?.ready ? (toBar(loaded.timeline, at.recording, at.positionMs) ?? 0) : 0);
  const active = () => loaded?.recs[at.recording]?.audio;

  function render() {
    const ready = !!loaded?.ready;
    const total = ready ? loaded.timeline.totalMs : 0;
    const bar = barMs();
    els.player.hidden = !loaded;
    els.player.classList.toggle('playing', playing);
    for (const el of [els.playerToggle, els.playerSeek, els.playerRate]) el.disabled = !ready;
    const label = t(playing ? 'player.pause' : 'player.play');
    els.playerToggle.setAttribute('aria-label', label);
    els.playerToggle.title = label;
    const text = positionText(t, bar, total);
    els.playerCurrent.textContent = text.current;
    els.playerTotal.textContent = text.total;
    els.playerSeek.max = String(total);
    els.playerSeek.value = String(bar);
    els.playerSeek.setAttribute('aria-valuetext', text.valueText);
  }

  // The line being spoken at the playback position, marked in the transcript once playback was
  // started or moved (a session just opened has no line marked).
  const mark = (follow = false) => markSpoken(loaded?.ready && moved ? lineAt(loaded.cues, barMs()) : null, follow);

  function unload() {
    playing = false;
    if (loaded) {
      for (const { audio, url } of loaded.recs) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load(); // lets go of the URL's data
        audio.remove();
        if (url) URL.revokeObjectURL(url);
      }
    }
    loaded = null;
    moved = false;
    at = { recording: 0, positionMs: 0 };
    showPlayable(null);
    markSpoken(null);
    render();
  }

  // An <audio> element for one recording, in the player (it has no controls, so it is not shown).
  function element(url, index) {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    audio.dataset.recording = String(index);
    audio.playbackRate = rate;
    audio.ontimeupdate = () => {
      if (loaded?.recs[at.recording]?.audio !== audio) return;
      at = { recording: at.recording, positionMs: audio.currentTime * 1000 };
      render();
      mark();
    };
    audio.onended = () => {
      if (loaded?.recs[at.recording]?.audio !== audio || !playing) return;
      const next = nextRecording(loaded.timeline, at.recording);
      if (next === null) {
        playing = false;
        at = { recording: at.recording, positionMs: loaded.timeline.recordings[at.recording].durationMs };
        render();
        return;
      }
      at = { recording: next, positionMs: 0 };
      start();
    };
    // Paused from outside the player (the system's media controls): the player says so.
    audio.onpause = () => {
      if (active() !== audio || !playing || audio.ended) return;
      playing = false;
      render();
    };
    if (url) audio.src = url;
    els.player.append(audio);
    return audio;
  }

  // What the element says the recording's length is, once it has read the start of it.
  const elementSeconds = (audio) =>
    new Promise((resolve) => {
      if (audio.readyState >= 1) return resolve(audio.duration);
      audio.addEventListener('loadedmetadata', () => resolve(audio.duration), { once: true });
      audio.addEventListener('error', () => resolve(Number.NaN), { once: true });
    });

  async function load(sess) {
    const mine = { sess, key: keyOf(sess), recs: [], timeline: null, cues: [], ready: false };
    loaded = mine;
    render();
    const lengths = [];
    const failed = [];
    for (const [i, rec] of sess.recordings.entries()) {
      const chunks = await store.getAudioChunks(sess.id, rec.id).catch(() => null);
      if (loaded !== mine) return;
      const blob = chunks?.length ? new Blob(chunks, rec.mime ? { type: rec.mime } : {}) : null;
      const url = blob ? URL.createObjectURL(blob) : null;
      const audio = element(url, i);
      mine.recs.push({ audio, url });
      // Nothing stored for a recording: nothing to play there, and nothing to say.
      let length = chunks && !blob ? 0 : null;
      if (blob) {
        const probed = await probe(blob).catch(() => null);
        if (loaded !== mine) return;
        length = lengthMs(probed, Number.isFinite(probed?.seconds) ? undefined : await elementSeconds(audio));
        if (loaded !== mine) return;
      }
      if (length === null) failed.push(i + 1);
      lengths.push(length ?? 0);
    }
    mine.timeline = playbackTimeline(sess.recordings, lengths);
    if (failed.length) toast(t('player.unreadable', { numbers: failed.join(', ') }), 6000, 'warning');
    if (!(mine.timeline.totalMs > 0)) return unload();
    mine.ready = true;
    at = fromBar(mine.timeline, 0);
    cues();
  }

  // Which lines can be played and where, for the transcript shown (again after it was rebuilt or
  // restored: the lead differs).
  function cues() {
    if (!loaded?.ready) return render();
    loaded.cues = lineCues(loaded.sess.segments ?? [], loaded.timeline, { leadMs: leadFor(loaded.sess) });
    showPlayable(new Set(loaded.cues.map((c) => c.index)));
    render();
    mark();
  }

  async function start() {
    const audio = active();
    if (!audio) return;
    for (const { audio: other } of loaded.recs) if (other !== audio) other.pause();
    playing = true;
    moved = true;
    audio.playbackRate = rate;
    if (Math.abs(audio.currentTime * 1000 - at.positionMs) > 50) audio.currentTime = at.positionMs / 1000;
    render();
    try {
      await audio.play();
    } catch (err) {
      if (err?.name === 'AbortError') return; // paused, or moved on, before it started
      playing = false;
      render();
      toast(t('player.unreadable', { numbers: String(at.recording + 1) }), 6000, 'warning');
    }
  }

  function pause() {
    playing = false;
    const audio = active();
    audio?.pause();
    if (audio) at = { recording: at.recording, positionMs: audio.currentTime * 1000 };
    render();
  }

  // Moves playback to seek bar position `ms`, playing on from there if it was playing.
  function seek(ms) {
    const to = fromBar(loaded.timeline, ms);
    if (!to) return;
    const other = to.recording !== at.recording;
    if (other) active()?.pause();
    at = to;
    moved = true;
    const audio = active();
    if (playing && other) start();
    else audio.currentTime = to.positionMs / 1000;
    render();
    mark();
  }

  els.playerToggle.onclick = () => {
    if (!loaded?.ready) return;
    if (playing) return pause();
    at = fromBar(loaded.timeline, resumeAt(barMs(), loaded.timeline.totalMs));
    moved = true;
    mark(true);
    start();
  };
  els.playerSeek.oninput = () => loaded?.ready && seek(Number(els.playerSeek.value));
  els.playerRate.onchange = () => {
    rate = Number(els.playerRate.value) || 1;
    for (const { audio } of loaded?.recs ?? []) audio.playbackRate = rate;
  };

  return {
    // Brings the player in line with the session on screen and whether listening: hidden and silent
    // while listening or without a recording, read again when its recordings changed, else its
    // lines' cues made again (the transcript was put on the page anew).
    refresh() {
      const sess = getCurrent();
      if (isRunning() || !sess?.recordings?.length) return unload();
      if (loaded?.sess === sess && loaded.key === keyOf(sess)) return cues();
      unload();
      load(sess);
    },
    // Plays from the line of the session's segment `index` (its time was pressed).
    playLine(index) {
      const cue = loaded?.ready && loaded.cues.find((c) => c.index === index);
      if (!cue) return;
      at = { recording: cue.recording, positionMs: cue.positionMs };
      markSpoken(index, true);
      start();
    },
    // The display language changed: the labels again.
    render() {
      render();
      if (loaded?.ready) showPlayable(new Set(loaded.cues.map((c) => c.index)));
    },
  };
}
