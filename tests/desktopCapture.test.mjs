import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { captureDesktop } from '../src/renderer/src/lib/desktopCapture.ts';

function fakeScreen({ audio = 'live', constraintsFail = false, noVideo = false } = {}) {
  const calls = { setSource: [], getDisplayMedia: [], getUserMedia: [], constraints: [], stopped: [] };
  const track = (kind, state = {}) => {
    const listeners = new Map();
    return {
      kind,
      readyState: state.readyState ?? 'live',
      muted: state.muted ?? false,
      enabled: true,
      addEventListener(type, listener) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(listener);
      },
      removeEventListener(type, listener) {
        listeners.get(type)?.delete(listener);
      },
      emit(type) {
        listeners.get(type)?.forEach(listener => listener());
      },
      stop() { this.stopped = true; calls.stopped.push(this); },
      async applyConstraints(constraints) {
        calls.constraints.push(constraints);
        if (constraintsFail) throw new Error('Constraint not supported');
      }
    };
  };
  const tracks = [...(noVideo ? [] : [track('video')])];
  if (audio === 'live') tracks.push(track('audio'));
  if (audio === 'ended') tracks.push(track('audio', { readyState: 'ended' }));
  if (audio === 'muted') tracks.push(track('audio', { muted: true }));
  if (audio === 'muted-then-live') {
    const audioTrack = track('audio', { muted: true });
    tracks.push(audioTrack);
    setTimeout(() => {
      audioTrack.muted = false;
      audioTrack.emit('unmute');
    }, 5);
  }
  const stream = {
    getTracks: () => tracks,
    getVideoTracks: () => tracks.filter(item => item.kind === 'video'),
    getAudioTracks: () => tracks.filter(item => item.kind === 'audio')
  };
  const previous = globalThis.navigator;
  const previousApi = globalThis.window?.electronAPI;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      mediaDevices: {
        async getDisplayMedia(constraints) { calls.getDisplayMedia.push(constraints); return stream; },
        async getUserMedia(constraints) { calls.getUserMedia.push(constraints); return stream; }
      }
    }
  });
  globalThis.window = { electronAPI: { setCaptureSource: id => calls.setSource.push(id) } };
  return {
    calls,
    stream,
    restore() {
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: previous });
      if (previousApi) globalThis.window.electronAPI = previousApi;
      else globalThis.window = undefined;
    }
  };
}

test('capture uses getDisplayMedia with loopback audio and tells main which source to pick', async () => {
  const screen = fakeScreen();
  try {
    const result = await captureDesktop({ sourceId: 'window:7:0', width: 1920, height: 1080, fps: 60, audio: true });
    assert.deepEqual(screen.calls.setSource, ['window:7:0']);
    assert.deepEqual(screen.calls.getDisplayMedia, [{ video: true, audio: true }]);
    assert.deepEqual(screen.calls.getUserMedia, []);
    assert.equal(result.stream, screen.stream);
    assert.equal(result.audioMissing, false);
    assert.deepEqual(screen.calls.constraints, [{ width: { ideal: 1920, max: 1920 }, height: { ideal: 1080, max: 1080 }, frameRate: { max: 60 } }]);
  } finally {
    screen.restore();
  }
});

test('a track that rejects resolution constraints still records', async () => {
  const screen = fakeScreen({ constraintsFail: true });
  try {
    const result = await captureDesktop({ sourceId: 'screen:0:0', width: 1280, height: 720, fps: 30, audio: true });
    assert.equal(result.audioMissing, false);
    assert.equal(screen.calls.constraints.length, 1);
  } finally {
    screen.restore();
  }
});

test('audioMissing is set when sound was asked for but no live, unmuted track exists', async () => {
  for (const audio of ['none', 'ended', 'muted']) {
    const screen = fakeScreen({ audio });
    try {
      const result = await captureDesktop({ sourceId: 'window:7:0', width: 1920, height: 1080, fps: 60, audio: true });
      assert.equal(result.audioMissing, true, `${audio} audio track is not usable`);
      assert.ok(screen.stream.getAudioTracks().every(track => track.stopped), 'dead audio tracks are stopped');
      assert.equal(screen.stream.getVideoTracks()[0].stopped, undefined, 'video keeps running');
    } finally {
      screen.restore();
    }
  }
});

test('temporarily muted desktop audio is kept when it unmutes during the grace period', async () => {
  const screen = fakeScreen({ audio: 'muted-then-live' });
  try {
    const result = await captureDesktop({ sourceId: 'window:7:0', width: 1920, height: 1080, fps: 60, audio: true });
    assert.equal(result.audioMissing, false);
    assert.equal(screen.stream.getAudioTracks()[0].stopped, undefined);
  } finally {
    screen.restore();
  }
});

test('audio: false does not request loopback audio or warn about missing sound', async () => {
  const screen = fakeScreen({ audio: 'none' });
  try {
    const result = await captureDesktop({ sourceId: 'window:7:0', width: 1920, height: 1080, fps: 60, audio: false });
    assert.deepEqual(screen.calls.getDisplayMedia, [{ video: true, audio: false }]);
    assert.equal(result.audioMissing, false);
  } finally {
    screen.restore();
  }
});

test('a stream without video stops its tracks and fails', async () => {
  const screen = fakeScreen({ noVideo: true, audio: 'live' });
  try {
    await assert.rejects(captureDesktop({ sourceId: 'window:7:0', width: 1920, height: 1080, fps: 60, audio: true }), /did not provide a video track/);
    assert.ok(screen.calls.stopped.length >= 1);
  } finally {
    screen.restore();
  }
});

async function mainHandler(request, selectedCaptureSourceId = 'window:7:0') {
  const main = fs.readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8');
  const start = main.indexOf('  mainWindow.webContents.session.setDisplayMediaRequestHandler(');
  const end = main.indexOf("  mainWindow.webContents.on('before-input-event'", start);
  assert.ok(start > 0 && end > start, 'the display media handler is present');
  const sources = [{ id: 'window:7:0', name: 'Game' }, { id: 'screen:0:0', name: 'Screen' }];
  const context = {
    mainWindow: { webContents: { session: { setDisplayMediaRequestHandler(handler) { context.handler = handler; } } } },
    desktopCapturer: { getSources: async () => sources },
    selectedCaptureSourceId,
    console
  };
  vm.runInNewContext(main.slice(start, end), context);
  return new Promise(resolve => context.handler(request, resolve));
}

test('only audio-requesting display media gets loopback audio', async () => {
  const withAudio = await mainHandler({ audioRequested: true });
  assert.equal(withAudio.video.id, 'window:7:0');
  assert.equal(withAudio.audio, 'loopback');
  const withoutAudio = await mainHandler({ audioRequested: false });
  assert.equal(withoutAudio.video.id, 'window:7:0');
  assert.equal('audio' in withoutAudio, false);
});

test('a window that is gone is refused, never replaced by the whole screen', async () => {
  assert.equal(await mainHandler({ audioRequested: true }, 'window:missing'), null);
  assert.equal((await mainHandler({ audioRequested: true }, null)).video.id, 'screen:0:0', 'nothing chosen yet');
});
