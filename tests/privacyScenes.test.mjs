import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRIVACY_SCENE_IDS,
  defaultStudioLayout,
  getActiveScene,
  hideScreenCaptureInPrivacyScenes,
  privacyScenesExposingScreen,
  sanitizeStudioLayout,
  saveStudioLayout,
  loadStudioLayout,
  STUDIO_LAYOUT_KEY
} from '../src/renderer/src/lib/studioScenes.ts';

// Regression coverage for the release-review fix: saved layouts that still
// show screen capture inside Starting Soon / BRB / Ending must be detectable
// so the UI can warn and offer an explicit hide-screen opt-in. Custom scenes
// and non-privacy presets must be preserved exactly.

function memoryStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
    _map: map
  };
}

test('default layout ships with screen hidden in all privacy scenes', () => {
  const layout = defaultStudioLayout();
  assert.deepEqual(privacyScenesExposingScreen(layout), []);
  for (const id of PRIVACY_SCENE_IDS) {
    const scene = layout.scenes.find(s => s.id === id);
    assert.ok(scene, `missing preset scene ${id}`);
    const screen = scene.layers.find(l => l.kind === 'screen');
    assert.equal(screen?.visible, false, `${id} screen layer should default hidden`);
  }
});

test('privacyScenesExposingScreen flags a legacy saved layout', () => {
  const layout = defaultStudioLayout();
  // Simulate a layout saved before the privacy fix: Starting Soon's screen
  // layer is visible again.
  const starting = layout.scenes.find(s => s.id === 'scene_starting');
  starting.layers = starting.layers.map(l => (l.kind === 'screen' ? { ...l, visible: true } : l));
  const flagged = privacyScenesExposingScreen(layout);
  assert.equal(flagged.length, 1);
  assert.equal(flagged[0].id, 'scene_starting');
});

test('hideScreenCaptureInPrivacyScenes hides only screen layers in privacy scenes', () => {
  const layout = defaultStudioLayout();
  for (const id of PRIVACY_SCENE_IDS) {
    const scene = layout.scenes.find(s => s.id === id);
    scene.layers = scene.layers.map(l => (l.kind === 'screen' ? { ...l, visible: true } : l));
  }
  const gameplay = layout.scenes.find(s => s.id === 'scene_gameplay');
  const chatting = layout.scenes.find(s => s.id === 'scene_chatting');

  const fixed = hideScreenCaptureInPrivacyScenes(layout);
  assert.deepEqual(privacyScenesExposingScreen(fixed), []);
  // Non-privacy scenes untouched.
  assert.equal(fixed.scenes.find(s => s.id === 'scene_gameplay').layers[0].visible, true);
  const fixedChattingScreen = fixed.scenes.find(s => s.id === 'scene_chatting').layers.find(l => l.kind === 'screen');
  assert.equal(fixedChattingScreen.visible, true);
  // Text layers in privacy scenes keep their visibility.
  const brb = fixed.scenes.find(s => s.id === 'scene_brb');
  const text = brb.layers.find(l => l.kind === 'text');
  assert.equal(text.visible, true);
  // Original layout object not mutated.
  assert.equal(layout.scenes.find(s => s.id === 'scene_brb').layers.find(l => l.kind === 'screen').visible, true);
  void gameplay; void chatting;
});

test('custom scenes are never privacy-flagged or modified', () => {
  const layout = defaultStudioLayout();
  layout.scenes.push({
    id: 'scene_custom',
    name: 'My Custom',
    preset: false,
    layers: [
      { id: 'l1', kind: 'screen', name: 'Screen', visible: true, locked: false,
        landscape: { x: 0, y: 0, w: 1, h: 1 }, vertical: { x: 0, y: 0, w: 1, h: 1 } },
      { id: 'l2', kind: 'text', name: 'Text', visible: true, locked: false,
        landscape: { x: 0, y: 0, w: 1, h: 0.2 }, vertical: { x: 0, y: 0, w: 1, h: 0.2 }, text: 'hi' }
    ]
  });
  assert.deepEqual(privacyScenesExposingScreen(layout), []);
  const fixed = hideScreenCaptureInPrivacyScenes(layout);
  const custom = fixed.scenes.find(s => s.id === 'scene_custom');
  assert.equal(custom.layers[0].visible, true); // custom layout preserved
});

test('privacy choice persists through sanitize + storage round-trip', () => {
  const storage = memoryStorage();
  const layout = defaultStudioLayout();
  const starting = layout.scenes.find(s => s.id === 'scene_starting');
  starting.layers = starting.layers.map(l => (l.kind === 'screen' ? { ...l, visible: true } : l));

  saveStudioLayout(layout, storage);
  const loaded = loadStudioLayout(storage);
  // The exposed screen survives sanitization (nothing silently hides it)...
  assert.equal(privacyScenesExposingScreen(loaded).length, 1);
  // ...and the explicit hide option persists too.
  saveStudioLayout(hideScreenCaptureInPrivacyScenes(loaded), storage);
  const reloaded = loadStudioLayout(storage);
  assert.deepEqual(privacyScenesExposingScreen(reloaded), []);
  assert.equal(storage._map.has(STUDIO_LAYOUT_KEY), true);
});

test('sanitizeStudioLayout keeps privacy scene screen visibility as saved', () => {
  const layout = defaultStudioLayout();
  const ending = layout.scenes.find(s => s.id === 'scene_ending');
  ending.layers = ending.layers.map(l => (l.kind === 'screen' ? { ...l, visible: true } : l));
  const clean = sanitizeStudioLayout(JSON.parse(JSON.stringify(layout)));
  assert.equal(clean.scenes.find(s => s.id === 'scene_ending').layers.find(l => l.kind === 'screen').visible, true);
});

test('getActiveScene returns the active privacy scene for warning checks', () => {
  const layout = defaultStudioLayout();
  layout.activeSceneId = 'scene_brb';
  const scene = getActiveScene(layout);
  assert.equal(scene.id, 'scene_brb');
  assert.ok(PRIVACY_SCENE_IDS.includes(scene.id));
});
