import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ensureAudioContextRunning,
  hasAudibleLiveAudioPath,
  normalizeAudioLevel,
  scaleAudioMeter,
  waitForAudibleTrack
} from '../src/renderer/src/lib/liveAudio.ts';

test('zero gain silences the meter even with a loud input', () => {
  assert.equal(scaleAudioMeter(0.8, 0), 0);
});

test('meter follows channel gain before display saturation', () => {
  assert.equal(scaleAudioMeter(0.5, 0.25), 0.4);
  assert.equal(scaleAudioMeter(0.5, 1), 1);
});

test('invalid and silent inputs display zero', () => {
  for (const [rms, gain] of [[NaN, 1], [1, NaN], [0, 1], [1, -1]]) {
    assert.equal(scaleAudioMeter(rms, gain), 0);
  }
});

const audioSettings = (levels, enabledSources = { game: true, microphone: true }) => ({
  levels: { game: 100, microphone: 50, clipSound: 100, discord: 100, ...levels },
  enabledSources
});

test('live audio safeguard detects both channels at zero', () => {
  assert.equal(hasAudibleLiveAudioPath(audioSettings({ game: 0, microphone: 0 })), false);
  assert.equal(hasAudibleLiveAudioPath(audioSettings({ game: 1, microphone: 0 })), true);
  assert.equal(hasAudibleLiveAudioPath(audioSettings({ game: 0, microphone: 1 })), true);
});

test('live audio safeguard respects disabled and unavailable sources', () => {
  const settings = audioSettings({ game: 100, microphone: 100 });
  assert.equal(hasAudibleLiveAudioPath(settings, {
    desktopAudioAvailable: false,
    microphoneAvailable: false
  }), false);
  assert.equal(hasAudibleLiveAudioPath(
    audioSettings({ game: 100, microphone: 100 }, { game: false, microphone: false })
  ), false);
  assert.equal(hasAudibleLiveAudioPath(settings, {
    desktopAudioAvailable: false,
    microphoneAvailable: true
  }), true);
});

test('invalid persisted levels cannot create a silent or inverted mix', () => {
  assert.equal(normalizeAudioLevel(undefined, 100), 100);
  assert.equal(normalizeAudioLevel(NaN, 50), 50);
  assert.equal(normalizeAudioLevel(-25, 100), 0);
  assert.equal(normalizeAudioLevel(125, 100), 100);
  assert.equal(hasAudibleLiveAudioPath(audioSettings({ game: NaN, microphone: 0 })), true);
});

test('audio context safeguard accepts a context that resumes', async () => {
  const context = {
    state: 'suspended',
    async resume() { this.state = 'running'; }
  };
  await ensureAudioContextRunning(context, 10);
  assert.equal(context.state, 'running');
});

test('audio context safeguard rejects a context that stays suspended', async () => {
  const context = {
    state: 'suspended',
    async resume() {}
  };
  await assert.rejects(
    ensureAudioContextRunning(context, 10),
    /viewers would hear silence/
  );
});

test('audio context safeguard times out instead of starting silently', async () => {
  const context = {
    state: 'suspended',
    resume: () => new Promise(() => {})
  };
  await assert.rejects(
    ensureAudioContextRunning(context, 1),
    /did not start in time/
  );
});

function fakeAudioTrack({ muted = false, readyState = 'live', enabled = true } = {}) {
  const listeners = new Map();
  return {
    muted,
    readyState,
    enabled,
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    emit(type) {
      listeners.get(type)?.forEach(listener => listener());
    }
  };
}

test('temporarily muted live track gets a grace period to unmute', async () => {
  const track = fakeAudioTrack({ muted: true });
  const waiting = waitForAudibleTrack([track], 100);
  setTimeout(() => {
    track.muted = false;
    track.emit('unmute');
  }, 5);
  assert.equal(await waiting, true);
});

test('persistently muted or ended tracks are not audible', async () => {
  assert.equal(await waitForAudibleTrack([fakeAudioTrack({ muted: true })], 5), false);
  assert.equal(await waitForAudibleTrack([fakeAudioTrack({ readyState: 'ended' })], 5), false);
  assert.equal(await waitForAudibleTrack([fakeAudioTrack({ enabled: false })], 5), false);
});
