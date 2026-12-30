import test from 'node:test';
import assert from 'node:assert/strict';
import { scaleAudioMeter } from '../src/renderer/src/lib/liveAudio.ts';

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
