// Records the captured audio so it can be saved alongside the transcript.

const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];

export const canRecord = () => typeof MediaRecorder !== 'undefined';

export class Recorder {
  // onChunk(blob) is called every few seconds so a reload or crash loses very little.
  constructor(stream, onChunk) {
    const mimeType = MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
    this.rec = new MediaRecorder(stream, { ...(mimeType && { mimeType }), audioBitsPerSecond: 32000 });
    this.mime = this.rec.mimeType || mimeType || 'audio/webm';
    this.rec.ondataavailable = (e) => {
      if (e.data.size) onChunk(e.data);
    };
  }

  start() {
    this.rec.start(5000);
  }

  // Resolves once the last chunk has been delivered.
  stop() {
    return new Promise((resolve) => {
      if (this.rec.state === 'inactive') return resolve();
      this.rec.onstop = resolve;
      this.rec.stop();
    });
  }
}

/**
 * Starts recording run `r`'s audio (`r.capture.stream`) into its session: a new recording { id,
 * startedAt, elapsedStart, durationMs: 0, mime } is added to `r.session.recordings` and kept as
 * `r.recording`, the recorder as `r.recorder`. Each chunk is stored with store.addAudioChunk; a
 * notice (toast(message, ms, variant), t: i18n) says, once per run, that a chunk could not be stored,
 * or that this browser cannot record. markDirty(sess) saves the session.
 */
export function startRecording(r, { id, store, t, toast, markDirty }) {
  const warn = (key) => toast(t(key), 6000, 'warning');
  const sess = r.session;
  const rec = { id, startedAt: r.startedAt, elapsedStart: r.baseMs, durationMs: 0, mime: '' };
  try {
    r.recorder = new Recorder(r.capture.stream, (blob) => {
      store.addAudioChunk(sess.id, rec.id, blob).catch(() => {
        if (!r.recordWarned) warn('toast.recordSaveFailed');
        r.recordWarned = true;
      });
    });
    rec.mime = r.recorder.mime;
    r.recorder.start();
    r.recording = rec;
    sess.recordings.push(rec);
    markDirty(sess);
  } catch {
    warn('toast.recordUnsupported');
  }
}
