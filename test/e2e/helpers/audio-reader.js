// Reading audio files a piece at a time (src/session/audio-reader.js) against decoding them whole
// (decodeWhole in src/session/speaker-audio.js), in the app's page: files made here (WAV, a silent
// MP3, Ogg and WebM written by Mediabunny, recordings made by MediaRecorder from the fake microphone,
// a WebM whose timestamps jump forward) and the fixtures in test/fixtures/audio/.

import { readFile } from 'node:fs/promises';

const FIXTURES = new URL('../../fixtures/audio/', import.meta.url);
export const fixture = (name) => readFile(new URL(name, FIXTURES));

// A speech-like signal (a harmonic tone with a moving pitch, syllable-like loudness, a little noise)
// as 16-bit PCM WAV, the source of the fixtures.
export function speechWav({ seconds = 1.5, rate = 44100, channels = 2 } = {}) {
  const n = Math.round(seconds * rate);
  const b = Buffer.alloc(44 + n * channels * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * channels * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(channels, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * channels * 2, 28);
  b.writeUInt16LE(channels * 2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * channels * 2, 40);
  let seed = 1;
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    phase += (2 * Math.PI * (140 + 40 * Math.sin(2 * Math.PI * 0.7 * t))) / rate;
    let v = 0;
    for (let h = 1; h <= 12; h++) v += Math.sin(h * phase) / h;
    seed = (seed * 1103515245 + 12345) % 2147483648;
    v = 0.3 * Math.max(0, Math.sin(2 * Math.PI * 3 * t)) ** 2 * v + 0.01 * ((seed / 2147483648) * 2 - 1);
    for (let c = 0; c < channels; c++)
      b.writeInt16LE(Math.round(8000 * v * (c ? 0.8 : 1)), 44 + (i * channels + c) * 2);
  }
  return b;
}

// MPEG-1 layer III frames of digital silence (44.1 kHz, 128 kbit/s, mono): an MP3 file without an
// encoder, whose every frame decodes to 1152 zero samples.
export function silentMp3({ frames = 60 } = {}) {
  const out = [];
  for (let k = 0; k < frames; k++) {
    // 417 bytes, or 418 with padding, as an encoder spreads them to keep 128 kbit/s.
    const padding = (k * 417.959) % 1 > 0.959 - 1e-9 ? 1 : 0;
    const frame = Buffer.alloc(417 + padding);
    frame[0] = 0xff;
    frame[1] = 0xfb;
    frame[2] = 0x90 | (padding << 1);
    frame[3] = 0xc4;
    out.push(frame);
  }
  return Buffer.concat(out);
}

// In the page: Ogg/Opus and WebM/Opus written by Mediabunny from `wav`, and what MediaRecorder makes of
// `seconds` of the fake microphone in WebM/Opus (as the app records) and, where it can, MP4/AAC.
export const madeInPage = (page, wav, seconds = 1.5) =>
  page.evaluate(
    async ({ bytes, seconds }) => {
      const lib = await import('/node_modules/mediabunny/dist/bundles/mediabunny.mjs');
      const audio = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(new Uint8Array(bytes).buffer);
      const out = {};
      for (const [name, Format] of [
        ['mediabunny.ogg', lib.OggOutputFormat],
        ['mediabunny.webm', lib.WebMOutputFormat],
      ]) {
        const target = new lib.BufferTarget();
        const output = new lib.Output({ format: new Format(), target });
        const source = new lib.AudioBufferSource({ codec: 'opus', bitrate: 64000 });
        output.addAudioTrack(source);
        await output.start();
        await source.add(audio);
        await output.finalize();
        out[name] = [...new Uint8Array(target.buffer)];
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const [name, mime] of [
        ['recorder.webm', 'audio/webm;codecs=opus'],
        ['recorder.mp4', 'audio/mp4'],
      ]) {
        if (!MediaRecorder.isTypeSupported(mime)) continue;
        const rec = new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 32000 });
        const chunks = [];
        rec.ondataavailable = (e) => chunks.push(e.data);
        rec.start(500);
        await new Promise((r) => setTimeout(r, seconds * 1000));
        await new Promise((r) => {
          rec.onstop = r;
          rec.stop();
        });
        out[name] = [...new Uint8Array(await new Blob(chunks).arrayBuffer())];
      }
      for (const t of stream.getTracks()) t.stop();
      return out;
    },
    { bytes: [...wav], seconds },
  );

// In the page: `wav` encoded to WebM/Opus by Mediabunny, then written again packet by packet with
// every packet from `at` seconds on moved `gap` seconds later, as a recording whose timestamps jump
// forward with no frame missing. { bytes, seconds (the container's length), moved (the new time of
// the first packet moved) }.
export const withGap = (page, wav, { at = 0.6, gap = 0.4 } = {}) =>
  page.evaluate(
    async ({ bytes, at, gap }) => {
      const lib = await import('/node_modules/mediabunny/dist/bundles/mediabunny.mjs');
      const audio = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(new Uint8Array(bytes).buffer);
      const first = new lib.BufferTarget();
      const encoding = new lib.Output({ format: new lib.WebMOutputFormat(), target: first });
      const encoder = new lib.AudioBufferSource({ codec: 'opus', bitrate: 64000 });
      encoding.addAudioTrack(encoder);
      await encoding.start();
      await encoder.add(audio);
      await encoding.finalize();
      const input = new lib.Input({ source: new lib.BufferSource(first.buffer), formats: [lib.WEBM] });
      const track = await input.getPrimaryAudioTrack();
      const decoderConfig = await track.getDecoderConfig();
      const target = new lib.BufferTarget();
      const output = new lib.Output({ format: new lib.WebMOutputFormat(), target });
      const source = new lib.EncodedAudioPacketSource('opus');
      output.addAudioTrack(source);
      await output.start();
      let moved = null;
      let meta = { decoderConfig };
      for await (const packet of new lib.EncodedPacketSink(track).packets()) {
        const late = packet.timestamp >= at;
        if (late) moved ??= packet.timestamp + gap;
        await source.add(late ? packet.clone({ timestamp: packet.timestamp + gap }) : packet, meta);
        meta = undefined;
      }
      await output.finalize();
      input.dispose?.();
      const check = new lib.Input({ source: new lib.BufferSource(target.buffer), formats: [lib.WEBM] });
      const seconds = await (await check.getPrimaryAudioTrack()).computeDuration();
      check.dispose?.();
      return { bytes: [...new Uint8Array(target.buffer)], seconds, moved };
    },
    { bytes: [...wav], at, gap },
  );

// Decodes `bytes` (a file whose audio jumps `gap` seconds forward at `at` seconds, as withGap makes
// it) both ways in the page: { length (read in pieces, 16 kHz samples), wholeLength (decodeAudioData,
// which gives the audio back to back), gapPeak (the loudest sample well inside the gap), snrBeforeDb,
// snrAfterDb (the audio read in pieces against the whole decode: before the gap at the same time,
// after it `gap` seconds later) }.
export const decodeAcrossGap = (page, bytes, { at, gap }) =>
  page.evaluate(
    async ({ bytes, at, gap }) => {
      const { readAudio } = await import('/src/session/audio-reader.js');
      const { decodeWhole } = await import('/src/session/speaker-audio.js');
      const blob = new Blob([new Uint8Array(bytes)]);
      const b = (await readAudio(blob)).samples;
      const a = (await decodeWhole(blob)).samples;
      const rate = 16000;
      const snr = (from, to, lag) => {
        let err = 0;
        let sig = 0;
        for (let i = Math.round(from * rate); i < Math.round(to * rate); i++) {
          err += (a[i] - (b[i + lag] ?? 0)) ** 2;
          sig += a[i] ** 2;
        }
        return 10 * Math.log10(sig / Math.max(err, 1e-9));
      };
      let gapPeak = 0;
      for (let i = Math.round((at + 0.05) * rate); i < Math.round((at + gap - 0.05) * rate); i++)
        gapPeak = Math.max(gapPeak, Math.abs(b[i]));
      return {
        length: b.length,
        wholeLength: a.length,
        gapPeak,
        snrBeforeDb: snr(0.1, at - 0.05, 0),
        snrAfterDb: snr(at + 0.05, a.length / rate - 0.1, Math.round(gap * rate)),
      };
    },
    { bytes, at, gap },
  );

// Decodes `bytes` both ways in the page and compares them: { pieces (null: not read in pieces),
// source (what the library reported: codec, first timestamp, first decoded sample, duration, rate),
// gaps (where the container's timestamps jump forward: [{ at, silence }] in seconds, as findGaps
// gives them), wholeLength (decodeAudioData), silence (the gaps' total, in 16 kHz samples),
// piecesLength, lagStart, lagEnd (the shift that matches best near the start and near the end, in
// 16 kHz samples), snrDb (the reference against the difference over the middle, at the shift found
// at the start) }.
// The reference is the whole decode with the container's gaps put in as silence: decodeAudioData
// gives the audio back to back, while the reader keeps it at the container's time (issue #206). A
// file without gaps is compared with the whole decode as it is. A recording made by MediaRecorder can
// have one, and its bytes differ from run to run: in CI an MP4 once was 10 ms longer by its
// timestamps than its audio, with the jump near the start, so the audio read in pieces was 160
// samples later than the whole decode from the start to the end (issue #213).
export const compareDecodes = (page, bytes, type = '') =>
  page.evaluate(
    async ({ bytes, type }) => {
      const { findGaps, opusSeconds, readAudio } = await import('/src/session/audio-reader.js');
      const { decodeWhole } = await import('/src/session/speaker-audio.js');
      const lib = await import('/node_modules/mediabunny/dist/bundles/mediabunny.mjs');
      const blob = new Blob([new Uint8Array(bytes)], { type });
      const pieces = await readAudio(blob);
      const whole = await decodeWhole(blob);
      if (!pieces) return { pieces: null, wholeLength: whole.samples.length };
      const source = pieces.source;
      // The packets' times as the container gives them (an Opus packet's length from the packet).
      const input = new lib.Input({ source: new lib.BlobSource(blob), formats: lib.ALL_FORMATS });
      const track = await input.getPrimaryAudioTrack();
      const packets = [];
      for await (const p of new lib.EncodedPacketSink(track).packets())
        packets.push({
          timestamp: p.timestamp,
          duration: (track.codec === 'opus' && opusSeconds(p.data)) || p.duration,
        });
      input.dispose?.();
      const gaps = findGaps(packets);
      // Whole-decode sample m is the audio back to back from the first audio kept (what lies before
      // time 0 is left out by both): a gap at `at` falls at m = at - that start.
      const start = Math.max(0, source.firstSample);
      let a = whole.samples;
      let silence = 0;
      for (const g of [...gaps].reverse()) {
        const at = Math.max(0, Math.round((g.at - start) * 16000));
        const n = Math.round(g.silence * 16000);
        const gapped = new Int16Array(a.length + n);
        gapped.set(a.subarray(0, at));
        gapped.set(a.subarray(at), at + n);
        a = gapped;
        silence += n;
      }
      const b = pieces.samples;
      const n = Math.min(a.length, b.length);
      // The shift with the least difference; for a periodic signal (the fake microphone's tone) several
      // shifts match as well, and the smallest of them is taken.
      const lagAt = (from, to) => {
        let best = 0;
        let bestErr = Infinity;
        for (let k = 0; k <= 3200; k++) {
          const lag = k % 2 ? (k + 1) / 2 : k ? -k / 2 : 0;
          let e = 0;
          for (let i = from; i < to; i++) e += (a[i] - (b[i + lag] ?? 0)) ** 2;
          if (e < bestErr * 0.99) [best, bestErr] = [lag, e];
        }
        return best;
      };
      const lagStart = lagAt(Math.floor(n * 0.05), Math.floor(n * 0.3));
      const lagEnd = lagAt(Math.floor(n * 0.7), Math.floor(n * 0.95));
      // The difference over the middle, at the shift found at the start.
      let err = 0;
      let sig = 0;
      for (let i = Math.floor(n * 0.1); i < Math.floor(n * 0.9); i++) {
        err += (a[i] - (b[i + lagStart] ?? 0)) ** 2;
        sig += a[i] ** 2;
      }
      return {
        pieces: true,
        source,
        gaps,
        wholeLength: whole.samples.length,
        silence,
        piecesLength: b.length,
        lagStart,
        lagEnd,
        snrDb: sig ? 10 * Math.log10(sig / Math.max(err, 1e-9)) : null,
        silent: sig === 0 && b.every((v) => v === 0),
      };
    },
    { bytes: [...bytes], type },
  );
