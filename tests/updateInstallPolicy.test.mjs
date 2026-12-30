import test from 'node:test';
import assert from 'node:assert/strict';
import { canInstallUpdate } from '../src/main/updateInstallPolicy.ts';

const ready = {
  automatic: true, userSessionStarted: false, recording: false, live: false,
  rendererBusy: false, activeEncoder: false, installing: false, downloaded: true, packaged: true
};

test('automatic updates can install only before the main window has been shown', () => {
  assert.equal(canInstallUpdate(ready), true);
  assert.equal(canInstallUpdate({ ...ready, userSessionStarted: true }), false);
});

test('explicit restart is blocked during recording, live, watching or saving', () => {
  const manual = { ...ready, automatic: false, userSessionStarted: true };
  assert.equal(canInstallUpdate(manual), true);
  for (const busy of ['recording', 'live', 'rendererBusy', 'activeEncoder', 'installing']) {
    assert.equal(canInstallUpdate({ ...manual, [busy]: true }), false, busy);
  }
  assert.equal(canInstallUpdate({ ...manual, downloaded: false }), false);
  assert.equal(canInstallUpdate({ ...manual, packaged: false }), false);
});
