// Reads an audio file a piece at a time into 16 kHz mono samples, so that the memory it needs does
// not grow with the file's length (issue #175): the file is read in ranges and demuxed by Mediabunny
// (the project's one runtime dependency, MPL-2.0, see THIRD-PARTY-NOTICES.md), each packet is decoded
// by the platform's decoder (WebCodecs) and released at once, and the audio is mixed to mono and
// resampled as one continuous signal (src/session/resample.js). This is the only module that imports
// the library; it loads it when a file is first read, so the page does not load it at startup.
//
// Decoded audio is placed by its timestamps, so that sample n of the result is time n / rate of the
// recording whichever decoder the platform has: what lies before time 0 (an encoder's priming, which
// the container marks: an MP4 edit list, the LAME tag of an MP3, Opus pre-skip and codec delay) is
// left out, a gap is filled with silence and an overlap of decoded pieces is dropped. A gap in the
// container's timestamps is not in the decoded pieces' own timestamps (Chrome's decoder gives them
// back to back: a WebM whose packets jump from 0.593 s to 1.013 s decodes to pieces at 0.593 s and
// 0.613 s, issue #206), so the packets' timestamps and lengths are read first (a second pass over
// the file; an Opus packet's length from its TOC byte, see packetTimes) and findGaps says where
// silence goes; the decoded audio is counted against them. A packet that starts before the end of
// the one before it (a backward step in the timestamps) keeps all its audio, after what is written.
// Where a packet's length is not known (another codec in WebM) no gap is placed, as before. A recording whose first audio comes after
// time 0 starts with it, as it does when decodeAudioData decodes the whole file. The end is not cut
// to the track's length: the library reports one packet less than there is for WebM as
// MediaRecorder writes it.
//
// What this does not match: an M4A whose priming only iTunes' iTunSMPB tag marks (afconvert and other
// Apple encoders write it so) keeps its priming, because Mediabunny 1.66.2 does not read that tag
// (1.66.5 does): its audio comes 2112 samples at the file's rate later than with decodeAudioData (48 ms
// at 44.1 kHz), the same on every platform, and an AAC encoder's padding at the end is kept (a few tens
// of milliseconds). Vorbis is left to the whole-file decode: placed by its timestamps it still does not
// line up with decodeAudioData. readAudio resolves with null when the library cannot read the file or
// the platform cannot decode its audio: the caller then decodes it whole. DOM-free: the library is
// loaded through `load`, so tests pass a stand-in.

import { createResampler, mixToMono } from './resample.js';
import { SAMPLE_RATE, toInt16 } from './speakers.js';

export const LIBRARY = new URL('../../node_modules/mediabunny/dist/bundles/mediabunny.mjs', import.meta.url).href;
const loadLibrary = () => import(LIBRARY);
const GAP_FRAMES = 2; // a timestamp this far from where the audio has got to is a gap or an overlap
// A packet that starts no more than this after the end of what is written is rounding, not a gap.
// WebM (as MediaRecorder and Mediabunny write it) keeps timestamps in whole milliseconds, so two
// packets back to back can disagree by a millisecond or so; 5 ms is above that and far below a gap
// that moves a word (tens of milliseconds and more). Jitter does not add up: it is measured from
// where the audio has got to, so the result never drifts from the container by more than this.
export const GAP_SECONDS = 0.005;

/**
 * Where silence goes so that audio decoded back to back lands at its packets' timestamps. packets:
 * [{ timestamp, duration }] in seconds, in order. Returns [{ at, silence }] in seconds: `at` counts
 * the audio back to back from the first packet's timestamp (the decoder's own clock), `silence` is
 * how much to insert there. A packet that starts more than `tolerance` after the end of what is
 * written opens a gap; one that starts earlier (an overlap or a backward step) is written after it,
 * none of its audio dropped. Nothing goes before the first packet. A packet whose length is not
 * known (0) leaves the clock unknown from there on, so then there are no gaps at all: the audio stays
 * back to back, as decodeAudioData has it.
 */
export function findGaps(packets, tolerance = GAP_SECONDS) {
  const gaps = [];
  let written = null; // where the written audio ends, in the container's time
  let clock = null; // the same point, counting the audio back to back from the first packet
  for (const { timestamp, duration } of packets) {
    if (!(duration > 0)) return [];
    if (written === null) written = clock = timestamp;
    if (timestamp - written > tolerance) {
      gaps.push({ at: clock, silence: timestamp - written });
      written = timestamp;
    }
    written += duration;
    clock += duration;
  }
  return gaps;
}

/**
 * How long an Opus packet is, in seconds, from its TOC byte (RFC 6716, section 3.1): the frame size
 * its configuration gives times the number of frames; null when the packet is too short to say.
 */
export function opusSeconds(data) {
  if (!data?.length) return null;
  const config = data[0] >> 3;
  const ms =
    config < 12 ? [10, 20, 40, 60][config % 4] : config < 16 ? [10, 20][config % 2] : [2.5, 5, 10, 20][config % 4];
  const code = data[0] & 3;
  if (code === 3 && data.length < 2) return null;
  const frames = code === 0 ? 1 : code < 3 ? 2 : data[1] & 0x3f;
  return (frames * ms) / 1000;
}

// The packets' { timestamp, duration }, or [] when the library cannot list them (the audio is then
// placed by the decoded pieces' timestamps alone). The library gives a WebM packet as MediaRecorder
// writes it the time to the next packet as its duration (a gap included) and 0 for the last one of
// a cluster, so an Opus packet's length is read from the packet itself; for other codecs the
// library's duration is taken, read without the packets' data.
// signal: stops the pass (the decoding that follows then stops at once).
async function packetTimes(track, lib, signal) {
  const times = [];
  const opus = track.codec === 'opus';
  try {
    const sink = new lib.EncodedPacketSink(track);
    for await (const p of sink.packets(undefined, undefined, { metadataOnly: !opus })) {
      if (signal?.aborted) break;
      times.push({ timestamp: p.timestamp, duration: (opus && opusSeconds(p.data)) || p.duration });
    }
  } catch {
    return [];
  }
  return times;
}

// The containers read: no playlists (HLS would fetch other files) and no transport streams.
const FORMATS = ['MP4', 'QTFF', 'MATROSKA', 'WEBM', 'WAVE', 'OGG', 'FLAC', 'MP3', 'ADTS'];

// Opens `blob` and finds its audio: { input, track, seconds (its length, NaN when not known) } or
// null when there is none the platform can decode.
async function open(blob, lib) {
  const input = new lib.Input({ source: new lib.BlobSource(blob), formats: FORMATS.map((f) => lib[f]) });
  try {
    const track = await input.getPrimaryAudioTrack();
    // Vorbis is decoded whole: placed by its timestamps it still does not line up with decodeAudioData.
    if (!track || track.codec === 'vorbis' || !(await track.canDecode())) {
      input.dispose?.();
      return null;
    }
    const seconds = await track.computeDuration().catch(() => Number.NaN);
    return { input, track, seconds };
  } catch {
    input.dispose?.();
    return null;
  }
}

/**
 * Whether `blob` can be read a piece at a time, and its length: { seconds } (NaN when it does not
 * say), or null when it must be decoded whole.
 */
export async function probeAudio(blob, { load = loadLibrary } = {}) {
  let lib;
  try {
    lib = await load();
  } catch {
    return null;
  }
  const opened = await open(blob, lib);
  if (!opened) return null;
  opened.input.dispose?.();
  return { seconds: opened.seconds };
}

/**
 * Decodes `blob` into { samples: Int16Array at `rate`, mono, durationMs, source }, a piece at a time,
 * or resolves with null when it must be decoded whole. source: what the library reported ({ codec,
 * firstTimestamp, firstSample, duration, sampleRate }), for telling why two decodes differ. signal: stops between pieces. Rejects when the
 * file turns out to be damaged after part of it was decoded.
 */
export async function readAudio(blob, { rate = SAMPLE_RATE, signal, load = loadLibrary } = {}) {
  let lib;
  try {
    lib = await load();
  } catch {
    return null;
  }
  const opened = await open(blob, lib);
  if (!opened) return null;
  const { input, track, seconds } = opened;
  const firstTimestamp = await track.getFirstTimestamp().catch(() => Number.NaN);
  let out = new Int16Array(Number.isFinite(seconds) ? Math.ceil(seconds * rate) + rate : rate * 60);
  let length = 0;
  const append = (floats) => {
    if (length + floats.length > out.length) {
      const grown = new Int16Array(Math.max(out.length * 2, length + floats.length));
      grown.set(out.subarray(0, length));
      out = grown;
    }
    out.set(toInt16(floats), length);
    length += floats.length;
  };
  let resampler = null;
  let sourceRate = 0;
  let shift = null; // added to every timestamp: a recording whose first audio comes after 0 starts there
  let placed = 0; // source frames placed so far, from time 0
  let firstSample = null;
  const gapsInSeconds = findGaps(await packetTimes(track, lib, signal));
  let gaps = []; // the same in source frames
  let clock = 0; // the decoded audio counted back to back from the first piece, in source frames
  let added = 0; // silence for the container's gaps passed so far, in source frames
  // Writes `mono` (source frames) where it belongs: `at` (source frames, from time 0 of the decoder's
  // clock) moved by `shift`.
  const place = (mono, at) => {
    at += shift;
    if (Math.abs(at - placed) <= GAP_FRAMES) at = placed; // rounding, not a gap
    if (at > placed) {
      // A gap in the recording: silence, so that what follows stays at its time.
      append(resampler.push(new Float32Array(at - placed)));
      placed = at;
    }
    // What lies before time 0 (priming) or before what is placed already is left out.
    const from = Math.max(0, placed - at);
    if (from < mono.length) {
      append(resampler.push(mono.subarray(from)));
      placed = at + mono.length;
    }
  };
  try {
    for await (const sample of new lib.AudioSampleSink(track).samples()) {
      try {
        signal?.throwIfAborted();
        const decodedAt = Math.round(sample.timestamp * sample.sampleRate); // in source frames
        if (!resampler) {
          sourceRate = sample.sampleRate;
          resampler = createResampler(sourceRate, rate);
          firstSample = sample.timestamp;
          gaps = gapsInSeconds.map((g) => ({
            at: Math.round(g.at * sourceRate),
            silence: Math.round(g.silence * sourceRate),
          }));
          clock = decodedAt;
        }
        shift ??= Math.min(0, -decodedAt);
        const frames = sample.numberOfFrames;
        const channels = [];
        for (let c = 0; c < sample.numberOfChannels; c++) {
          const plane = new Float32Array(frames);
          sample.copyTo(plane, { planeIndex: c, format: 'f32-planar' });
          channels.push(plane);
        }
        const mono = mixToMono(channels);
        // The piece is split where a gap of the container falls inside it. Each part goes where its
        // packets' timestamps put it (clock + added) or, when a decoder keeps the gap in its own
        // timestamps, where those put it: the later of the two, so a gap is never counted twice.
        for (let offset = 0; offset < frames; ) {
          while (gaps.length && gaps[0].at <= clock + GAP_FRAMES) added += gaps.shift().silence;
          const end = gaps.length ? Math.min(frames, offset + gaps[0].at - clock) : frames;
          place(mono.subarray(offset, end), Math.max(decodedAt + offset, clock + added));
          clock += end - offset;
          offset = end;
        }
      } finally {
        sample.close();
      }
    }
    if (resampler) append(resampler.end());
  } finally {
    input.dispose?.();
  }
  const diagnostics = { codec: track.codec, firstTimestamp, firstSample, duration: seconds, sampleRate: sourceRate };
  if (!length) return null;
  const samples = out.length === length ? out : out.slice(0, length);
  return { samples, durationMs: (length * 1000) / rate, source: diagnostics };
}
