import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  findGaps,
  GAP_SECONDS,
  LIBRARY,
  opusSeconds,
  probeAudio,
  readAudio,
} from '../../../../src/session/audio-reader.js';

// A stand-in for Mediabunny: an input whose audio track yields `pieces` (each { rate, channels:
// [Float32Array], timestamp }) in order, and that remembers what was opened, closed and disposed.
// packets: the container's [{ timestamp, duration }]; without it the stand-in cannot list packets.
function fakeLibrary({ pieces = [], packets = null, codec = 'aac', decodable = true, track = true, seconds = 1 } = {}) {
  const seen = { formats: null, closed: 0, disposed: 0, yielded: 0, source: null };
  const FORMATS = ['MP4', 'QTFF', 'MATROSKA', 'WEBM', 'WAVE', 'OGG', 'FLAC', 'MP3', 'ADTS', 'HLS', 'MPEG_TS'];
  const lib = Object.fromEntries(FORMATS.map((f) => [f, { name: f }]));
  lib.BlobSource = class {
    constructor(blob) {
      seen.source = blob;
    }
  };
  lib.Input = class {
    constructor({ formats }) {
      seen.formats = formats.map((f) => f.name);
    }
    async getPrimaryAudioTrack() {
      return track
        ? {
            codec,
            canDecode: async () => decodable,
            computeDuration: async () => seconds,
            getFirstTimestamp: async () => pieces[0]?.timestamp ?? 0,
          }
        : null;
    }
    dispose() {
      seen.disposed++;
    }
  };
  lib.AudioSampleSink = class {
    async *samples() {
      for (const p of pieces) {
        seen.yielded++;
        yield {
          sampleRate: p.rate,
          numberOfFrames: p.channels[0].length,
          numberOfChannels: p.channels.length,
          timestamp: p.timestamp,
          copyTo(dest, { planeIndex, format }) {
            assert.equal(format, 'f32-planar');
            dest.set(p.channels[planeIndex]);
          },
          close() {
            seen.closed++;
          },
        };
      }
    }
  };
  if (packets)
    lib.EncodedPacketSink = class {
      async *packets(_start, _end, options) {
        seen.metadataOnly = options?.metadataOnly;
        yield* packets;
      }
    };
  return { seen, load: async () => lib };
}

const constant = (n, v) => new Float32Array(n).fill(v);
const blob = new Blob([new Uint8Array(4)]);

test('the library is loaded from its one bundle under node_modules, beside the app', () => {
  assert.match(LIBRARY, /\/node_modules\/mediabunny\/dist\/bundles\/mediabunny\.mjs$/);
});

test('a file is read piece by piece into 16 kHz mono 16-bit samples; every piece is released', async () => {
  const pieces = [0, 1, 2].map((k) => ({
    rate: 16000,
    channels: [constant(1600, 0.5), constant(1600, 0.25)],
    timestamp: k * 0.1,
  }));
  const { seen, load } = fakeLibrary({ pieces, seconds: 0.3 });
  const { samples, durationMs } = await readAudio(blob, { load });
  assert.equal(seen.source, blob, 'the file itself is the source, read in ranges');
  assert.deepEqual(seen.formats, ['MP4', 'QTFF', 'MATROSKA', 'WEBM', 'WAVE', 'OGG', 'FLAC', 'MP3', 'ADTS']);
  assert.equal(samples.length, 4800);
  assert.equal(durationMs, 300);
  // Mixed to the mean of the channels (0.375), away from the filter's start and end.
  assert.ok(samples.subarray(100, 4700).every((s) => Math.abs(s - Math.round(0.375 * 0x7fff)) <= 2));
  assert.equal(seen.closed, 3);
  assert.equal(seen.disposed, 1);
});

test('audio at another rate is resampled to 16 kHz across pieces as one signal', async () => {
  const pieces = [0, 1, 2, 3].map((k) => ({ rate: 48000, channels: [constant(12000, 0.5)], timestamp: k * 0.25 }));
  const { load } = fakeLibrary({ pieces });
  const { samples } = await readAudio(blob, { load });
  assert.equal(samples.length, 16000);
  assert.ok(
    samples.subarray(100, 15900).every((s) => Math.abs(s - 16384) <= 2),
    'no step where pieces meet',
  );
});

test('audio before time 0, an encoder’s priming, is left out', async () => {
  const pieces = [
    { rate: 16000, channels: [constant(1024, 0.9)], timestamp: -2112 / 16000 },
    { rate: 16000, channels: [constant(1024, 0.9).fill(0, 1088 - 1024)], timestamp: -1088 / 16000 },
    { rate: 16000, channels: [constant(1024, 0)], timestamp: -64 / 16000 },
  ];
  const { seen, load } = fakeLibrary({ pieces });
  const { samples } = await readAudio(blob, { load });
  assert.equal(samples.length, 1024 - 64);
  assert.equal(seen.closed, 3);
});

test('decoded audio is placed by its timestamps: a gap becomes silence, an overlap is dropped', async () => {
  const pieces = [
    { rate: 16000, channels: [constant(1600, 0.5)], timestamp: 0 },
    // 50 ms missing, then a piece that starts 10 ms before the end of the one before it.
    { rate: 16000, channels: [constant(1600, 0.5)], timestamp: 0.15 },
    { rate: 16000, channels: [constant(1600, 0.25)], timestamp: 0.24 },
  ];
  const { load } = fakeLibrary({ pieces });
  const { samples, source } = await readAudio(blob, { load });
  assert.equal(samples.length, 1600 + 800 + 1600 + 1600 - 160);
  assert.equal(samples[2000], 0, 'the gap is silent');
  assert.equal(samples[2400 + 800], 16384, 'the second piece where it belongs');
  assert.equal(samples[4000 + 100], 8192, 'the third piece after the overlap');
  assert.deepEqual(source, { codec: 'aac', firstTimestamp: 0, firstSample: 0, duration: 1, sampleRate: 16000 });
});

test('audio that starts after time 0 starts the recording, as decodeAudioData has it', async () => {
  const pieces = [
    { rate: 16000, channels: [constant(1600, 0.5)], timestamp: 0.08 },
    { rate: 16000, channels: [constant(1600, 0.5)], timestamp: 0.18 },
  ];
  const { load } = fakeLibrary({ pieces });
  const { samples } = await readAudio(blob, { load });
  assert.equal(samples.length, 3200);
  assert.equal(samples[10], 16384);
});

test('a file the library cannot read, without audio, with audio the platform cannot decode, or in Vorbis, is left to the whole-file decode', async () => {
  assert.equal(await readAudio(blob, { load: async () => Promise.reject(new Error('no library')) }), null);
  assert.equal(await readAudio(blob, fakeLibrary({ track: false })), null);
  const undecodable = fakeLibrary({ decodable: false });
  assert.equal(await readAudio(blob, undecodable), null);
  assert.equal(undecodable.seen.disposed, 1);
  assert.equal(await readAudio(blob, fakeLibrary({ codec: 'vorbis' })), null);
  assert.equal(await readAudio(blob, fakeLibrary({ pieces: [] })), null, 'no audio decoded');
  const broken = fakeLibrary();
  broken.load = async () => ({
    ...(await fakeLibrary().load()),
    Input: class {
      async getPrimaryAudioTrack() {
        throw new Error('unsupported format');
      }
    },
  });
  assert.equal(await readAudio(blob, broken), null);
});

test('the probe says whether a file is read in pieces and how long it is', async () => {
  assert.deepEqual(await probeAudio(blob, fakeLibrary({ seconds: 3600 })), { seconds: 3600 });
  assert.equal(await probeAudio(blob, fakeLibrary({ codec: 'vorbis' })), null);
  assert.equal(await probeAudio(blob, { load: async () => Promise.reject(new Error('no library')) }), null);
});

test('cancelling stops between pieces and releases the piece in hand', async () => {
  const controller = new AbortController();
  const pieces = [0, 1, 2].map((k) => ({ rate: 16000, channels: [constant(160, 0.1)], timestamp: k * 0.01 }));
  const { seen, load } = fakeLibrary({ pieces });
  controller.abort();
  await assert.rejects(readAudio(blob, { load, signal: controller.signal }), { name: 'AbortError' });
  assert.equal(seen.yielded, 1);
  assert.equal(seen.closed, 1);
  assert.equal(seen.disposed, 1);
});

// findGaps' answer rounded to microseconds, so that sums of seconds compare exactly.
const gapsOf = (packets) =>
  findGaps(packets).map(({ at, silence }) => ({
    at: Math.round(at * 1e6) / 1e6,
    silence: Math.round(silence * 1e6) / 1e6,
  }));
const run = (timestamps, duration = 0.25) => timestamps.map((timestamp) => ({ timestamp, duration }));

test('packets back to back need no silence', () => {
  assert.deepEqual(gapsOf(run([0, 0.25, 0.5, 0.75])), []);
});

test('a forward jump in the timestamps is a gap of that length, where the audio before it ends', () => {
  assert.deepEqual(gapsOf(run([0, 0.25, 1, 1.25])), [{ at: 0.5, silence: 0.5 }]);
});

test('several gaps are each filled, counted on the audio decoded back to back', () => {
  assert.deepEqual(gapsOf(run([0, 1, 1.25, 2])), [
    { at: 0.25, silence: 0.75 },
    { at: 0.75, silence: 0.5 },
  ]);
});

test(`timestamps off by up to ${GAP_SECONDS * 1000} ms are rounding, and jitter does not add up`, () => {
  assert.deepEqual(gapsOf(run([0, 0.021, 0.04, 0.059, 0.081], 0.02)), []);
  // Each packet 4 ms late: the first is within the tolerance, the second is 8 ms past the audio.
  assert.deepEqual(gapsOf(run([0, 0.024, 0.048], 0.02)), [{ at: 0.04, silence: 0.008 }]);
});

test('a packet that starts before the end of the one before it keeps its audio, and later gaps are measured from it', () => {
  assert.deepEqual(gapsOf(run([0, 0.2, 0.5])), []);
  assert.deepEqual(gapsOf(run([0, 0.2, 1])), [{ at: 0.5, silence: 0.5 }]);
});

test('nothing goes before the first packet, whether it starts after 0 or before it (priming)', () => {
  assert.deepEqual(gapsOf(run([0.5, 0.75])), []);
  assert.deepEqual(gapsOf(run([-0.007, 0.013, 0.033], 0.02)), []);
});

test('a packet whose length is not known leaves the audio back to back, with no gap guessed', () => {
  // As the library reports MediaRecorder's WebM in another codec: 0 for the last packet of a cluster.
  assert.deepEqual(gapsOf([...run([0, 0.06], 0.06), { timestamp: 0.12, duration: 0 }, ...run([0.9], 0.06)]), []);
});

test('an Opus packet’s length is read from its TOC byte', () => {
  assert.equal(opusSeconds(new Uint8Array([(31 << 3) | 0])), 0.02, 'one 20 ms CELT frame');
  assert.equal(opusSeconds(new Uint8Array([(3 << 3) | 0])), 0.06, 'one 60 ms SILK frame');
  assert.equal(opusSeconds(new Uint8Array([(13 << 3) | 1])), 0.04, 'two 20 ms hybrid frames');
  assert.equal(opusSeconds(new Uint8Array([(31 << 3) | 3, 0x80 | 3])), 0.06, 'code 3: three frames');
  assert.equal(opusSeconds(new Uint8Array([(16 << 3) | 2])), 0.005, 'two 2.5 ms frames');
  assert.equal(opusSeconds(new Uint8Array([(31 << 3) | 3])), null);
  assert.equal(opusSeconds(new Uint8Array()), null);
});

test('an Opus recording is placed by the lengths its packets hold, not by the durations the library guesses', async () => {
  const toc = new Uint8Array([(31 << 3) | 3, 3]); // three 20 ms frames: 60 ms
  const pieces = [0, 0.06, 0.12].map((timestamp) => ({ rate: 16000, channels: [constant(960, 0.5)], timestamp }));
  // The library's durations: the time to the next packet (the gap included), and 0 at the end.
  const packets = [
    { timestamp: 0, duration: 0.06, data: toc },
    { timestamp: 0.06, duration: 0.44, data: toc },
    { timestamp: 0.5, duration: 0, data: toc },
  ];
  const { seen, load } = fakeLibrary({ pieces, packets, codec: 'opus' });
  const { samples } = await readAudio(blob, { load });
  assert.equal(seen.metadataOnly, false, 'the packets are read with their data');
  assert.equal(samples.length, 0.56 * 16000);
});

test('a gap in the container’s timestamps becomes silence though the decoder gives its pieces back to back', async () => {
  const pieces = [
    { rate: 16000, channels: [constant(1600, 0.5)], timestamp: 0 },
    { rate: 16000, channels: [constant(1600, 0.5)], timestamp: 0.1 },
    { rate: 16000, channels: [constant(1600, 0.25)], timestamp: 0.2 },
  ];
  const packets = run([0, 0.1, 0.45], 0.1);
  const { seen, load } = fakeLibrary({ pieces, packets });
  const { samples, durationMs } = await readAudio(blob, { load });
  assert.equal(seen.metadataOnly, true, 'the packets are listed without their data');
  assert.equal(samples.length, 3 * 1600 + 4000);
  assert.equal(durationMs, 550, 'as long as the container says');
  assert.equal(samples[3200 + 2000], 0, 'the gap is silent');
  assert.equal(samples[7200 + 800], 8192, 'what follows the gap is at its timestamp');
});

test('a gap that a decoder keeps in its own timestamps is not counted twice', async () => {
  const pieces = [0, 0.1, 0.45].map((timestamp) => ({ rate: 16000, channels: [constant(1600, 0.5)], timestamp }));
  const { load } = fakeLibrary({ pieces, packets: run([0, 0.1, 0.45], 0.1) });
  const { samples } = await readAudio(blob, { load });
  assert.equal(samples.length, 3 * 1600 + 4000);
});

test('a decoded piece that spans a gap of the container is split there', async () => {
  const pieces = [
    { rate: 16000, channels: [new Float32Array(3200).fill(0.5, 0, 1600).fill(0.25, 1600)], timestamp: 0 },
  ];
  const { load } = fakeLibrary({ pieces, packets: run([0, 0.3], 0.1) });
  const { samples } = await readAudio(blob, { load });
  assert.equal(samples.length, 1600 + 3200 + 1600);
  assert.equal(samples[800], 16384);
  assert.equal(samples[1600 + 1600], 0);
  assert.equal(samples[4800 + 800], 8192);
});
