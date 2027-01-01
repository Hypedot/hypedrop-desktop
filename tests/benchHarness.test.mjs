// The benchmark is only useful while it records the way the app does. These tests run the bundled recorder with
// stand-ins for the browser and compare what it asks for with the app's own source.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildBenchmark, buildRecorder, root } from '../bench/build.mjs';

const source = file => readFileSync(join(root, 'src', file), 'utf8');

async function loadRecorder({ encoder = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'bench-recorder-'));
  await buildRecorder(join(dir, 'recorder.js'));
  const code = readFileSync(join(dir, 'recorder.js'), 'utf8');
  rmSync(dir, { recursive: true, force: true });

  const log = { captures: [], recorders: [], api: [], order: [] };
  const track = kind => ({ kind, stop() { this.stopped = true; }, applyConstraints: async () => {} });
  class MediaStream {
    constructor(tracks = []) { this.tracks = [...tracks]; }
    getTracks() { return this.tracks; }
    getVideoTracks() { return this.tracks.filter(item => item.kind === 'video'); }
    getAudioTracks() { return this.tracks.filter(item => item.kind === 'audio'); }
  }
  const node = () => ({ connect() {}, disconnect() {}, gain: { value: 1, setTargetAtTime() {} }, getByteTimeDomainData: list => list.fill(128), fftSize: 256 });
  class AudioContext {
    constructor() { this.currentTime = 0; this.destination = node(); }
    createMediaStreamDestination() { return { ...node(), stream: new MediaStream([track('audio')]) }; }
    createGain() { return node(); } createAnalyser() { return node(); } createMediaStreamSource() { return node(); }
    async resume() {} async close() {}
  }
  class MediaRecorder {
    static isTypeSupported() { return true; }
    constructor(stream, options) { Object.assign(this, { stream, options, mimeType: options.mimeType, state: 'inactive' }); log.recorders.push(this); }
    start(slice) {
      this.slice = slice; this.state = 'recording';
      const chunk = first => { const bytes = new Uint8Array(20000); if (first) bytes.set([0x1a, 0x45, 0xdf, 0xa3]); this.ondataavailable({ data: new Blob([bytes]) }); };
      chunk(true);
      setTimeout(() => chunk(false), 5);
      setTimeout(() => chunk(false), 10);
    }
    stop() { this.state = 'inactive'; setTimeout(() => this.onstop?.(), 0); }
  }
  const storage = new Map();
  const answers = {
    getSources: async () => [{ id: 'window:7:0', name: 'Benchmark reference scene' }, { id: 'screen:0:0', name: 'Screen' }],
    openCaptureFile: async () => 'file', closeCaptureFile: async () => ({ filePath: 'raw_1.webm', size: 9 }), saveVideo: async data => ({ filePath: 'raw_2.webm', duration: data.duration }),
    compressVideo: async data => ({ path: data.outputPath, size: 5 }), saveClip: async data => ({ id: '1', filePath: 'clip.mp4', title: data.title }), listLibrary: async () => []
  };
  const window = {
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    navigator: { mediaDevices: {
      async getDisplayMedia(constraints) { log.captures.push(constraints); return new MediaStream([track('video'), track('audio')]); },
      async getUserMedia(constraints) { return new MediaStream([track('video')]); }
    } },
    electronAPI: new Proxy({}, { get: (_target, name) => (...args) => { log.api.push([name, ...args]); return answers[name]?.(...args); } }),
    MediaStream, AudioContext, MediaRecorder, Blob, Uint8Array, performance, setTimeout, clearTimeout, setInterval, clearInterval, console: { ...console, warn() {} }
  };
  if (encoder) Object.assign(window, {
    VideoFrame: class { close() {} },
    VideoEncoder: class {
      static async isConfigSupported() { return { supported: true }; }
      constructor(handlers) { this.handlers = handlers; }
      configure() {} encode() { this.handlers.output({ byteLength: 1 }); } async flush() {} close() {}
    }
  });
  window.window = window;
  vm.runInNewContext(code, window);
  await window.hypedropBench.selectSource({ id: 'window:7:0', name: 'Benchmark reference scene' });
  return { bench: window.hypedropBench, log, storage };
}
const plain = value => JSON.parse(JSON.stringify(value));
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

test('recording uses the app\'s capture, recorder and conversion settings', async () => {
  const { bench, log, storage } = await loadRecorder();
  await bench.startRecording();
  assert.deepEqual(plain(log.captures[0]), { video: true, audio: true });
  assert.ok(log.api.some(([name, sourceId]) => name === 'setCaptureSource' && sourceId === 'window:7:0'), 'the chosen source is passed to the display media handler');
  assert.equal(log.captures.length, 1, 'no microphone is opened');
  assert.deepEqual(plain(log.recorders[0].options), { mimeType: 'video/webm;codecs=vp8,opus', videoBitsPerSecond: 12000000 });
  assert.equal(log.recorders[0].slice, 1000);
  assert.equal(storage.get('hd_countdown'), 'false');
  await pause(20);
  const result = await bench.stopRecording();
  assert.equal(result.path, 'clip.mp4');
  const convert = plain(log.api.find(([name]) => name === 'compressVideo')[1]);
  assert.deepEqual(convert.quality, { preset: 'high', width: 1920, height: 1080, fps: 60, bitrateKbps: 12000, encoder: 'gpu', gpu: 'Auto', codec: 'h264' });
  assert.equal(convert.outputPath, 'raw_1.mp4');
});

test('the replay buffer runs and saves the way the app does it', async () => {
  const { bench, log } = await loadRecorder();
  await bench.startReplay();
  assert.deepEqual(plain(log.recorders[0].options), { mimeType: 'video/webm;codecs=vp8,opus', videoBitsPerSecond: 12000000, videoKeyFrameIntervalDuration: 1000 });
  await pause(40);
  await bench.saveReplay();
  const convert = plain(log.api.find(([name]) => name === 'compressVideo')[1]);
  assert.ok(convert.tailSec > 0);
  assert.equal(plain(log.api.find(([name]) => name === 'saveClip')[1]).source, 'replay');
  bench.stopReplay();
  assert.equal(log.recorders[0].state, 'inactive');
});

test('the H.264 test records through the same code, with the graphics card checked first', async () => {
  const { bench, log } = await loadRecorder({ encoder: true });
  assert.equal((await bench.checkHardware()).ok, true);
  await bench.useHardware(true);
  await bench.startRecording();
  assert.deepEqual(plain(log.recorders[0].options), { mimeType: 'video/webm;codecs=avc1.64002a,opus', videoBitsPerSecond: 12000000 });
  assert.equal(bench.choice().hardware, true);
  await pause(20);
  await bench.stopRecording();
  await bench.startReplay();
  assert.deepEqual(plain(log.recorders[1].options), { mimeType: 'video/webm;codecs=avc1.64002a,opus', videoBitsPerSecond: 12000000, videoKeyFrameIntervalDuration: 1000 });
  bench.stopReplay();
  await bench.useHardware(false);
  await bench.startRecording();
  assert.equal(log.recorders[2].options.mimeType, 'video/webm;codecs=vp8,opus', 'the baseline stays the app as it is');
});

test('without an encoder the benchmark is told so', async () => {
  const { bench } = await loadRecorder();
  const result = await bench.checkHardware();
  assert.equal(result.ok, false);
  assert.ok(result.why);
});

test('recording and replay can run together in the experiment', async () => {
  const { bench, log } = await loadRecorder();
  await bench.startReplay();
  await bench.startRecording();
  assert.deepEqual(log.recorders.map(item => item.state), ['recording', 'recording']);
  await pause(30);
  await bench.stopRecording();
  assert.equal(log.recorders[0].state, 'recording');
  await bench.saveReplay();
  bench.stopReplay();
});

test('failures are reported instead of measured', async () => {
  const { bench } = await loadRecorder();
  bench.context.systemAudioEnabled = false;
  delete bench.context.isRecordingRef;
  await assert.rejects(bench.startRecording(), /does not provide "isRecordingRef"/);
});

test('every value the recorder needs is supplied', async () => {
  const { bench } = await loadRecorder();
  const names = source('renderer/src/captureActions.tsx').match(/type CaptureBindings = Pick<AppBindings,([\s\S]*?)>;/)[1].match(/'(\w+)'/g).map(name => name.slice(1, -1));
  assert.ok(names.length > 60);
  // Only used while live streaming.
  assert.deepEqual(names.filter(name => !(name in bench.context)), []);
});

test('the app still behaves the way the benchmark assumes', () => {
  const app = source('renderer/src/App.tsx'), state = source('renderer/src/useAppState.ts'), main = source('main/index.ts');
  assert.match(app, /if \(replayEnabled && !isRecording\) \{\s*startReplayBuffer\(\);\s*\} else \{\s*stopReplayBuffer\(\);/, 'recording and replay may now run together: mode D is no longer an experiment');
  assert.match(state, /replayDurationSec, setReplayDurationSec\] = useState<number>\(30\)/, 'the default replay length changed');
  assert.match(source('renderer/src/components/CaptureFrame.tsx'), /const picture = focused \? stream : null/, 'the preview may now run behind a game');
  assert.match(main, /callback\(\{ video: source, \.\.\.\(request\.audioRequested \? \{ audio: 'loopback' \} : \{\}\) \}\)/, 'the app answers capture requests differently: update answerCaptureRequests in bench/main.ts');
  // Without an answer the benchmark cannot record anything. That was the case from v1.8.2 on.
  assert.match(readFileSync(join(root, 'bench/main.ts'), 'utf8'), /setDisplayMediaRequestHandler/);
  assert.match(main, /contextIsolation: true,\s*nodeIntegration: false,[\s\S]{0,160}backgroundThrottling: false/, 'the main window settings changed');
  assert.doesNotMatch(main, /commandLine\.appendSwitch/, 'the app now starts with switches that the benchmark does not use');
});

test('the benchmark bundles, contacts no account and stays out of the installer', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bench-build-'));
  try {
    const entry = await buildBenchmark(dir);
    assert.doesNotMatch(readFileSync(join(dir, 'recorder.js'), 'utf8') + readFileSync(entry, 'utf8'), /supabase\.co/);
    assert.doesNotMatch(readFileSync(join(dir, 'scene.html'), 'utf8'), /__LAYOUT__|__ENCODE__/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const { files } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).build;
  assert.ok(!files.some(pattern => pattern.startsWith('bench') || pattern.startsWith('**')));
});
