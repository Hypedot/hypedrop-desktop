import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chooseRecorderType, h264Codec, hardwareTestEnabled, probeHardwareH264, setHardwareTest, startRecorder } from '../src/renderer/src/lib/recorderCodec.ts';

// `failedBefore` lasts until the app restarts, so every test that reaches it loads the module again.
let copies = 0;
const fresh = () => import(`../src/renderer/src/lib/recorderCodec.ts?copy=${++copies}`);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
console.info = console.warn = () => {};

/** A computer. `encoder`: none, works, fails, silent or empty. `recorder`: works, throws, silent or error. */
function computer({ encoder = 'works', recorder = 'works', width = 1920, height = 1080, audio = true } = {}) {
  const storage = new Map(), world = { recorders: [], asked: [], open: 0 };
  const timers = { setTimeout: (run, ms) => setTimeout(run, ms / 50), clearTimeout };
  Object.assign(globalThis, {
    window: timers,
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    VideoFrame: class { constructor() { world.open++; } close() { world.open--; } },
    VideoEncoder: class {
      static async isConfigSupported(config) { world.asked.push(config); return { supported: encoder !== 'none' && config.framerate <= 30 }; }
      constructor(handlers) { this.handlers = handlers; this.state = 'configured'; }
      configure() { if (encoder === 'fails') setTimeout(() => this.handlers.error(new Error('driver')), 0); }
      encode() { if (encoder === 'works') this.handlers.output({ byteLength: 100 }); }
      flush() { return encoder === 'works' || encoder === 'empty' ? Promise.resolve() : new Promise(() => {}); }
      close() { this.state = 'closed'; world.closed = true; }
    },
    MediaRecorder: class {
      // The trap: Chromium says yes to H.264 with or without an encoder.
      static isTypeSupported() { return true; }
      constructor(stream, options) {
        this.mimeType = options.mimeType; this.options = options; this.state = 'inactive'; world.recorders.push(this);
        this.hardware = /avc1/.test(options.mimeType);
        if (this.hardware && recorder === 'throws') throw new Error('no session left');
      }
      start() {
        this.state = 'recording';
        const mode = this.hardware ? recorder : 'works';
        if (mode === 'works') setTimeout(() => this.ondataavailable?.({ data: { size: 9 } }), 2);
        if (mode === 'error') setTimeout(() => { this.state = 'inactive'; this.onerror?.({ error: new Error('lost') }); this.onstop?.(); }, 2);
      }
      stop() { this.state = 'inactive'; setTimeout(() => this.onstop?.(), 0); }
    }
  });
  const video = { readyState: 'live', getSettings: () => ({ width, height }) };
  world.video = video;
  world.stream = { getAudioTracks: () => (audio ? [{}] : []), getVideoTracks: () => [video] };
  world.ask = { stream: world.stream, width: 1920, height: 1080, bitrateKbps: 12000 };
  return world;
}
/** Starts like the app and notes what reaches it. */
function record(api, world, choice) {
  const seen = { data: 0, stops: 0, replaced: [], current: null };
  api.startRecorder({
    stream: world.stream, choice, options: { videoBitsPerSecond: 1 }, onReplaced: why => seen.replaced.push(why),
    attach: recorder => { seen.current = recorder; recorder.ondataavailable = () => { seen.data++; }; recorder.onstop = () => { seen.stops++; }; }
  });
  return seen;
}

test('with the test off nothing changes and the graphics card is not touched', async () => {
  const world = computer();
  assert.equal(hardwareTestEnabled(), false);
  assert.equal((await chooseRecorderType(world.ask)).mimeType, 'video/webm;codecs=vp8,opus');
  assert.equal((await chooseRecorderType({ ...world.ask, live: true })).mimeType, 'video/webm;codecs=h264,opus');
  assert.equal(world.asked.length, 0);
});

test('a computer without an encoder keeps VP8, although the recorder claims H.264', async () => {
  const world = computer({ encoder: 'none' });
  setHardwareTest(true);
  assert.equal(MediaRecorder.isTypeSupported('video/webm;codecs=h264'), true);
  for (const live of [false, true]) {
    const choice = await chooseRecorderType({ ...world.ask, live });
    assert.deepEqual([choice.mimeType, choice.hardware], ['video/webm;codecs=vp8,opus', false], 'recordings and streams decide the same way');
  }
});

test('a graphics card that really encodes is used', async () => {
  const world = computer();
  setHardwareTest(true);
  const choice = await chooseRecorderType(world.ask);
  assert.deepEqual([choice.mimeType, choice.hardware], ['video/webm;codecs=avc1.64002a,opus', true]);
  assert.equal(world.asked[0].hardwareAcceleration, 'prefer-hardware');
  assert.ok(world.asked[0].framerate <= 30, 'Chromium refuses 60 on every Windows PC');
  assert.equal(world.open, 0, 'no picture is left in memory');
  assert.equal(world.closed, true);
});

test('saying yes is not enough: it has to deliver', async () => {
  for (const encoder of ['fails', 'silent', 'empty']) {
    const world = computer({ encoder });
    const result = await probeHardwareH264({ width: 1920, height: 1080, bitrateKbps: 12000 });
    assert.equal(result.ok, false, encoder);
    assert.equal(world.open, 0);
    assert.equal(world.closed, true, encoder);
  }
});

test('sizes the graphics card would not get are not promised', async () => {
  for (const [width, height] of [[630, 480], [1280, 470], [1281, 720], [1280, 721]]) {
    computer({ width, height });
    assert.equal((await probeHardwareH264({ width, height, bitrateKbps: 1 })).ok, false, `${width}x${height}`);
  }
  // The real size of the window counts, not the quality setting.
  const world = computer({ width: 1281, height: 720 });
  setHardwareTest(true);
  assert.equal((await chooseRecorderType(world.ask)).hardware, false);
  assert.deepEqual([[1920, 1080], [2560, 1440], [3840, 2160]].map(size => h264Codec(...size)), ['avc1.64002a', 'avc1.640033', 'avc1.640034']);
});

test('choosing the CPU in the settings is respected', async () => {
  const world = computer();
  setHardwareTest(true);
  assert.equal((await chooseRecorderType({ ...world.ask, cpuOnly: true })).hardware, false);
  assert.equal(world.asked.length, 0);
});

for (const recorder of ['throws', 'silent', 'error']) test(`VP8 takes over when the recorder ${recorder}, and stays until a restart`, async () => {
  const api = await fresh(), world = computer({ recorder });
  api.setHardwareTest(true);
  const seen = record(api, world, await api.chooseRecorderType(world.ask));
  await pause(120);
  assert.equal(seen.current.mimeType, 'video/webm;codecs=vp8,opus');
  assert.equal(seen.current.state, 'recording');
  assert.equal(seen.current.options.videoBitsPerSecond, 1);
  assert.equal(seen.data, 1);
  assert.equal(seen.stops, 0, 'the first recorder must not end the recording');
  assert.equal(seen.replaced.length, recorder === 'throws' ? 0 : 1, 'the player is told when seconds are missing');
  assert.equal((await api.chooseRecorderType(world.ask)).hardware, false);
});

test('once something is recorded the format never changes', async () => {
  const api = await fresh(), world = computer();
  api.setHardwareTest(true);
  const seen = record(api, world, await api.chooseRecorderType(world.ask));
  await pause(120);
  seen.current.onerror?.({ error: new Error('later') });
  assert.equal(world.recorders.length, 1);
  assert.deepEqual([seen.data, seen.replaced.length], [1, 0]);
});

test('stopping before the first data does not start VP8', async () => {
  const api = await fresh(), world = computer({ recorder: 'silent' });
  api.setHardwareTest(true);
  const seen = record(api, world, await api.chooseRecorderType(world.ask));
  seen.current.stop();
  await pause(120);
  assert.deepEqual([world.recorders.length, seen.stops], [1, 1]);
  // Streams replace onstop themselves when they end.
  const other = computer({ recorder: 'silent' });
  api.setHardwareTest(true);
  const live = record(api, other, { mimeType: 'video/webm;codecs=avc1.64002a,opus', hardware: true, why: '' });
  live.current.onstop = () => {};
  live.current.stop();
  await pause(120);
  assert.equal(other.recorders.length, 1);
});

test('a window that closes in the same moment ends the recording instead', async () => {
  const api = await fresh(), world = computer({ recorder: 'silent' });
  api.setHardwareTest(true);
  const seen = record(api, world, await api.chooseRecorderType(world.ask));
  world.video.readyState = 'ended';
  await pause(120);
  assert.deepEqual([world.recorders.length, seen.stops], [1, 1]);
});

test('recording, replay and streams all ask the same place', () => {
  const read = file => readFileSync(new URL(`../src/renderer/src/${file}`, import.meta.url), 'utf8');
  for (const file of ['captureActions.tsx', 'liveStudioActions.tsx']) assert.doesNotMatch(read(file), /isTypeSupported|new MediaRecorder|codecs=/, file);
  // Ending a stream must not be able to slip in between the last check and the recorder.
  assert.match(read('liveStudioActions.tsx'), /start: async recordingTitle => \{\s*choice = await chooseRecorderType\(/);
  const after = read('liveStudioActions.tsx').split('if (!tempPath || !choice) return;')[1].split('startRecorder({')[0];
  assert.doesNotMatch(after, /\bawait\b/);
});
