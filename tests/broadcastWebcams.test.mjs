import test from 'node:test';
import assert from 'node:assert/strict';
import { createBroadcastWebcamHolder } from '../src/renderer/src/lib/broadcastWebcams.ts';
import { webcamDevicesForScenes, defaultStudioLayout, addLayer, addScene, updateLayerImage, getActiveScene } from '../src/renderer/src/lib/studioScenes.ts';

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function harness() {
  const acquired = [];
  const released = [];
  const pending = new Map();
  const deps = {
    devicesForScenes: webcamDevicesForScenes,
    acquire: deviceId => {
      const d = deferred();
      pending.set(deviceId, d);
      acquired.push(deviceId);
      return d.promise;
    },
    release: deviceId => released.push(deviceId)
  };
  return { deps, acquired, released, pending, holder: createBroadcastWebcamHolder(deps) };
}

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

test('broadcast holds acquire every saved scene camera and survive view unmount', async () => {
  const { holder, deps, acquired, pending } = harness();
  let layout = defaultStudioLayout();
  layout = addLayer(layout, 'scene_brb', 'webcam');
  const brbCam = layout.scenes.find(s => s.id === 'scene_brb').layers.at(-1);
  layout = updateLayerImage(layout, 'scene_brb', brbCam.id, 'cam-b');

  // Simulates startBroadcast: the holder is module-scoped, so nothing the
  // Studio view does (unmount, navigate) can release these.
  holder.sync(layout.scenes);
  for (const d of pending.values()) d.resolve();
  await flush();

  // Default 'Just Chatting' webcam uses the default camera; BRB uses cam-b.
  assert.deepEqual([...acquired].sort(), ['', 'cam-b'].sort());
  // A second sync with the same scenes must not re-acquire.
  const before = acquired.length;
  holder.sync(layout.scenes);
  assert.equal(acquired.length, before);
});

test('sync releases cameras no scene needs and acquires newly added ones', async () => {
  const { holder, acquired, released, pending } = harness();
  let layout = defaultStudioLayout();
  layout = addLayer(layout, 'scene_brb', 'webcam');
  const brbCam = layout.scenes.find(s => s.id === 'scene_brb').layers.at(-1);
  layout = updateLayerImage(layout, 'scene_brb', brbCam.id, 'cam-b');

  holder.sync(layout.scenes);
  for (const d of pending.values()) d.resolve();
  await flush();
  released.length = 0;

  // Remove the BRB webcam layer: its camera is no longer needed by any scene.
  const trimmed = {
    ...layout,
    scenes: layout.scenes.map(s => s.id === 'scene_brb'
      ? { ...s, layers: s.layers.filter(l => l.id !== brbCam.id) }
      : s)
  };
  holder.sync(trimmed.scenes);
  await flush();
  assert.deepEqual(released, ['cam-b']);

  // Add a camera to another scene: it gets acquired.
  const grown = addLayer(trimmed, 'scene_ending', 'webcam');
  const endCam = grown.scenes.find(s => s.id === 'scene_ending').layers.at(-1);
  const final = updateLayerImage(grown, 'scene_ending', endCam.id, 'cam-c');
  holder.sync(final.scenes);
  for (const d of pending.values()) d.resolve();
  await flush();
  assert.ok(acquired.includes('cam-c'));
});

test('releaseAll frees held cameras and releases in-flight acquires', async () => {
  const { holder, acquired, released, pending } = harness();
  let layout = defaultStudioLayout();
  layout = addLayer(layout, 'scene_brb', 'webcam');
  const brbCam = layout.scenes.find(s => s.id === 'scene_brb').layers.at(-1);
  layout = updateLayerImage(layout, 'scene_brb', brbCam.id, 'cam-b');

  holder.sync(layout.scenes);
  // Broadcast ends while 'cam-b' is still opening.
  holder.releaseAll();
  for (const d of pending.values()) d.resolve();
  await flush();

  // 'cam-b' resolved after releaseAll -> released immediately, never held.
  assert.deepEqual(released.sort(), ['', 'cam-b'].sort());

  // Syncing again after releaseAll starts fresh.
  holder.sync(layout.scenes);
  for (const d of pending.values()) d.resolve();
  await flush();
  assert.equal(acquired.filter(id => id === 'cam-b').length, 2);
});

test('acquire failures do not wedge the holder', async () => {
  const { holder, acquired, pending } = harness();
  const layout = defaultStudioLayout();
  holder.sync(layout.scenes);
  const firstAttempt = acquired.length;
  for (const d of pending.values()) d.reject(new Error('denied'));
  await flush();
  // A later sync retries the failed camera instead of treating it as held.
  holder.sync(layout.scenes);
  for (const d of pending.values()) d.resolve();
  await flush();
  assert.ok(acquired.length > firstAttempt);
});
