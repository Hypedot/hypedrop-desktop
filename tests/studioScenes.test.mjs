import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STUDIO_LAYOUT_KEY,
  addLayer,
  addScene,
  defaultStudioLayout,
  getActiveScene,
  getLayerRect,
  getStudioLayoutSnapshot,
  horizontalFocusX,
  loadStudioLayout,
  moveLayer,
  removeLayer,
  resetStudioLayout,
  saveStudioLayout,
  setActiveScene,
  setCanvasMode,
  toggleLayerLocked,
  toggleLayerVisible,
  updateLayerImage,
  updateLayerMirror,
  updateLayerRect,
  updateLayerText,
  verticalComposition,
  verticalFocusY,
  webcamDevicesForScenes
} from '../src/renderer/src/lib/studioScenes.ts';

function installStorage() {
  const storage = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key),
      clear: () => storage.clear()
    }
  });
  return () => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  };
}

test('default layout ships the five preset scenes', () => {
  const layout = defaultStudioLayout();
  assert.deepEqual(layout.scenes.map(s => s.name), ['Gameplay', 'Starting Soon', 'BRB', 'Just Chatting', 'Ending']);
  assert.equal(layout.canvasMode, 'landscape');
});

test('landscape and vertical compositions persist independently per scene', () => {
  const restore = installStorage();
  try {
    let layout = defaultStudioLayout();
    const sceneId = layout.activeSceneId;
    const screen = getActiveScene(layout).layers[0];

    // Move the screen layer on 16:9 only.
    layout = updateLayerRect(layout, sceneId, screen.id, 'landscape', { x: 0.1, y: 0.1, w: 0.5, h: 0.5 });
    // Give the 9:16 composition a completely different placement.
    layout = updateLayerRect(layout, sceneId, screen.id, 'vertical', { x: 0.2, y: 0.05, w: 0.6, h: 0.35 });
    saveStudioLayout(layout);

    const reloaded = loadStudioLayout();
    const layer = getActiveScene(reloaded).layers[0];
    assert.deepEqual(getLayerRect(layer, 'landscape'), { x: 0.1, y: 0.1, w: 0.5, h: 0.5 });
    assert.deepEqual(getLayerRect(layer, 'vertical'), { x: 0.2, y: 0.05, w: 0.6, h: 0.35 });

    // The HypeReel vertical composition reflects only the 9:16 rects.
    const composition = verticalComposition(getActiveScene(reloaded));
    assert.equal(composition[0].rect.w, 0.6);
    assert.equal(composition[0].rect.h, 0.35);
  } finally {
    restore();
  }
});

test('scene edits survive a storage wipe + reload cycle', () => {
  const restore = installStorage();
  try {
    let layout = addScene(defaultStudioLayout(), 'My Scene');
    const customId = layout.activeSceneId;
    layout = addLayer(layout, customId, 'webcam');
    const webcam = getActiveScene(layout).layers.at(-1);
    layout = toggleLayerVisible(layout, customId, webcam.id);
    layout = toggleLayerLocked(layout, customId, webcam.id);
    layout = updateLayerText(layout, customId, webcam.id, 'ignored for webcam');
    layout = moveLayer(layout, customId, webcam.id, 'down');
    layout = setCanvasMode(layout, 'dual');
    saveStudioLayout(layout);

    // Simulate app restart: fresh module state, same storage.
    const reloaded = loadStudioLayout();
    const scene = reloaded.scenes.find(s => s.id === customId);
    assert.ok(scene);
    assert.equal(reloaded.canvasMode, 'dual');
    const reloadedWebcam = scene.layers.find(l => l.id === webcam.id);
    assert.equal(reloadedWebcam.visible, false);
    assert.equal(reloadedWebcam.locked, true);
    // moveLayer 'down' swapped it below the screen layer.
    assert.equal(scene.layers[0].id, webcam.id);
  } finally {
    restore();
  }
});

test('removing a layer and resetting layout behave correctly', () => {
  const restore = installStorage();
  try {
    let layout = addLayer(defaultStudioLayout(), 'scene_gameplay', 'text');
    const textLayer = getActiveScene(layout).layers.at(-1);
    layout = removeLayer(layout, 'scene_gameplay', textLayer.id);
    assert.equal(getActiveScene(layout).layers.length, 1);

    const fresh = resetStudioLayout();
    assert.equal(fresh.scenes.length, 5);
    assert.equal(loadStudioLayout().scenes.length, 5);
    assert.equal(localStorage.getItem(STUDIO_LAYOUT_KEY) !== null, true);
  } finally {
    restore();
  }
});

test('compositor snapshot stays fresh after saves (per-frame scene reads)', () => {
  const restore = installStorage();
  try {
    saveStudioLayout(setCanvasMode(defaultStudioLayout(), 'dual'));
    assert.equal(getStudioLayoutSnapshot().canvasMode, 'dual');
    saveStudioLayout(setCanvasMode(defaultStudioLayout(), 'vertical'));
    assert.equal(getStudioLayoutSnapshot().canvasMode, 'vertical');
    // A fresh load also refreshes the snapshot the compositor reads.
    loadStudioLayout();
    assert.equal(getStudioLayoutSnapshot().canvasMode, 'vertical');
  } finally {
    restore();
  }
});

test('mirror flag persists through sanitize and reload', () => {
  const restore = installStorage();
  try {
    let layout = addLayer(defaultStudioLayout(), 'scene_chatting', 'webcam');
    const cam = layout.scenes.find(s => s.id === 'scene_chatting').layers.at(-1);
    layout = updateLayerMirror(layout, 'scene_chatting', cam.id, true);
    saveStudioLayout(layout);
    const reloaded = loadStudioLayout();
    const layer = reloaded.scenes.find(s => s.id === 'scene_chatting').layers.find(l => l.id === cam.id);
    assert.equal(layer.mirror, true);
  } finally {
    restore();
  }
});

test('HypeTrim 9:16 handoff computes focus from the saved composition', () => {
  let layout = defaultStudioLayout();
  const sceneId = layout.activeSceneId;
  const screen = getActiveScene(layout).layers[0];
  layout = updateLayerRect(layout, sceneId, screen.id, 'vertical', { x: 0.1, y: 0, w: 0.8, h: 1 });
  const composition = verticalComposition(getActiveScene(layout));
  // Full-width screen -> focus dead center horizontally, middle vertically.
  assert.ok(Math.abs(horizontalFocusX(composition) - 0.5) < 0.01);
  assert.ok(Math.abs(verticalFocusY(composition) - 0.5) < 0.01);

  // Shift content right and up; focus must follow.
  layout = updateLayerRect(layout, sceneId, screen.id, 'vertical', { x: 0.5, y: 0.1, w: 0.5, h: 0.4 });
  const shifted = verticalComposition(getActiveScene(layout));
  assert.ok(horizontalFocusX(shifted) > 0.6);
  assert.ok(verticalFocusY(shifted) < 0.4);
});

test('reset layout produces a restorable snapshot for the undo banner', () => {
  const restore = installStorage();
  try {
    // The component keeps the pre-reset layout in memory and re-applies it;
    // verify a saved custom layout round-trips exactly like an undo would.
    let layout = addScene(defaultStudioLayout(), 'Undo Me');
    saveStudioLayout(layout);
    const backup = loadStudioLayout();
    const fresh = resetStudioLayout();
    assert.equal(fresh.scenes.length, 5);
    // Simulated undo: re-save the backup.
    saveStudioLayout(backup);
    const restored = loadStudioLayout();
    assert.ok(restored.scenes.some(s => s.name === 'Undo Me'));
    assert.equal(restored.activeSceneId, backup.activeSceneId);
  } finally {
    restore();
  }
});

test('webcam device collection covers every saved scene for broadcast, active scene off-air', () => {
  let layout = defaultStudioLayout();
  // 'Just Chatting' already has a default webcam; give 'BRB' a second camera
  // and a custom scene a third so device coverage is distinguishable.
  layout = addLayer(layout, 'scene_brb', 'webcam');
  const brbCam = layout.scenes.find(s => s.id === 'scene_brb').layers.at(-1);
  layout = updateLayerImage(layout, 'scene_brb', brbCam.id, 'cam-b');
  layout = addScene(layout, 'Podcast');
  const podcastId = layout.activeSceneId;
  layout = addLayer(layout, podcastId, 'webcam');
  const podcastCam = layout.scenes.find(s => s.id === podcastId).layers.at(-1);
  layout = updateLayerImage(layout, podcastId, podcastCam.id, 'cam-c');

  // Off-air: only the active scene's cameras are needed.
  const activeOnly = webcamDevicesForScenes([getActiveScene(layout)]);
  assert.deepEqual(activeOnly, ['cam-c']);

  // Broadcasting: every saved scene can go live, so all cameras stay alive.
  const allScenes = webcamDevicesForScenes(layout.scenes);
  assert.deepEqual(allScenes, ['', 'cam-b', 'cam-c'].sort());

  // Removing a scene's webcam layer drops its device from the broadcast set.
  const trimmed = {
    ...layout,
    scenes: layout.scenes.map(s => s.id === 'scene_brb'
      ? { ...s, layers: s.layers.filter(l => l.id !== brbCam.id) }
      : s)
  };
  assert.deepEqual(webcamDevicesForScenes(trimmed.scenes), ['', 'cam-c'].sort());
});

test('privacy presets hide screen capture by default', () => {
  const layout = defaultStudioLayout();
  for (const name of ['Starting Soon', 'BRB', 'Ending']) {
    const scene = layout.scenes.find(s => s.name === name);
    const screen = scene.layers.find(l => l.kind === 'screen');
    assert.equal(screen.visible, false, `${name} screen should be hidden`);
  }
  const gameplay = layout.scenes.find(s => s.name === 'Gameplay');
  assert.equal(gameplay.layers.find(l => l.kind === 'screen').visible, true);
});

test('existing saved layouts keep screen visibility unchanged on reload', () => {
  const restore = installStorage();
  try {
    let layout = defaultStudioLayout();
    const brb = layout.scenes.find(s => s.name === 'BRB');
    const screen = brb.layers.find(l => l.kind === 'screen');
    // Simulate an older saved layout where the screen was visible.
    layout = {
      ...layout,
      scenes: layout.scenes.map(s => s.id === brb.id
        ? { ...s, layers: s.layers.map(l => l.id === screen.id ? { ...l, visible: true } : l) }
        : s)
    };
    saveStudioLayout(layout);
    const reloaded = loadStudioLayout();
    const reloadedScreen = reloaded.scenes.find(s => s.id === brb.id).layers.find(l => l.id === screen.id);
    assert.equal(reloadedScreen.visible, true);
  } finally {
    restore();
  }
});

test('corrupt storage falls back to defaults', () => {
  const restore = installStorage();
  try {
    localStorage.setItem(STUDIO_LAYOUT_KEY, '{not json');
    const layout = loadStudioLayout();
    assert.equal(layout.scenes.length, 5);
    localStorage.setItem(STUDIO_LAYOUT_KEY, JSON.stringify({ scenes: [], canvasMode: 'bogus' }));
    assert.equal(loadStudioLayout().canvasMode, 'landscape');
  } finally {
    restore();
  }
});
