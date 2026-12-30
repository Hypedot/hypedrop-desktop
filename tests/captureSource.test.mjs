import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCaptureSource } from '../src/renderer/src/lib/captureSource.ts';

const SOURCES = [
  { id: 'screen:0', name: 'Entire Screen' },
  { id: 'window:1', name: 'Game.exe' },
  { id: 'window:2', name: 'Browser' }
];

function harness({ sources = SOURCES, selected = null, autoGameCapture = false, keywords = [], confirm = () => true } = {}) {
  const calls = { selected: [], sources: 0, declined: 0, confirmed: [] };
  const hooks = {
    getSources: async () => sources,
    onSources: () => { calls.sources += 1; },
    onSelect: source => calls.selected.push(source.id)
  };
  const options = {
    selectedSource: selected,
    autoGameCapture,
    detectedGameKeywords: keywords,
    confirmScreenFallback: req => { calls.confirmed.push(req); return confirm(req); },
    onFallbackDeclined: () => { calls.declined += 1; }
  };
  return { calls, hooks, options };
}

test('a still-available selected window is reused without confirmation', async () => {
  const { calls, hooks, options } = harness({ selected: SOURCES[1] });
  const result = await resolveCaptureSource(hooks, options);
  assert.equal(result.id, 'window:1');
  assert.deepEqual(calls.selected, ['window:1']);
  assert.equal(calls.confirmed.length, 0);
});

test('auto game capture with a missing selection requires consent before switching windows', async () => {
  const declined = harness({
    selected: { id: 'window:gone', name: 'Old Game' },
    autoGameCapture: true,
    keywords: ['game'],
    confirm: () => false
  });
  assert.equal(await resolveCaptureSource(declined.hooks, declined.options), null);
  assert.equal(declined.calls.confirmed.length, 1);
  assert.equal(declined.calls.confirmed[0].selected, 'Old Game');
  assert.equal(declined.calls.confirmed[0].fallback, 'Game.exe');
  assert.equal(declined.calls.declined, 1);
  assert.deepEqual(declined.calls.selected, []);

  const accepted = harness({
    selected: { id: 'window:gone', name: 'Old Game' },
    autoGameCapture: true,
    keywords: ['game'],
    confirm: () => true
  });
  const result = await resolveCaptureSource(accepted.hooks, accepted.options);
  assert.equal(result.id, 'window:1');
  assert.equal(accepted.calls.confirmed.length, 1);
});

test('auto game capture with a live screen selection may narrow to the game window without consent', async () => {
  // The selected display is still valid; auto-game-capture deliberately
  // narrows to a window - it cannot expose the screen, so no prompt.
  const { calls, hooks, options } = harness({
    selected: SOURCES[0],
    autoGameCapture: true,
    keywords: ['game']
  });
  const result = await resolveCaptureSource(hooks, options);
  assert.equal(result.id, 'window:1');
  assert.equal(calls.confirmed.length, 0);
});

test('auto fallback switching between two present screens requires consent', async () => {
  // Selected display is still present, but with auto-game-capture on and no
  // game match the resolver would silently move to a DIFFERENT screen.
  const twoScreens = [
    { id: 'screen:0', name: 'Display 1' },
    { id: 'screen:1', name: 'Display 2' }
  ];
  const declined = harness({
    sources: twoScreens,
    selected: twoScreens[1],
    autoGameCapture: true,
    keywords: ['no-such-game'],
    confirm: () => false
  });
  assert.equal(await resolveCaptureSource(declined.hooks, declined.options), null);
  assert.equal(declined.calls.confirmed.length, 1);
  assert.equal(declined.calls.confirmed[0].fallback, 'Display 1');

  const accepted = harness({
    sources: twoScreens,
    selected: twoScreens[1],
    autoGameCapture: true,
    keywords: ['no-such-game'],
    confirm: () => true
  });
  const result = await resolveCaptureSource(accepted.hooks, accepted.options);
  assert.equal(result.id, 'screen:0');
});

test('missing selected window requires consent before falling back to full screen', async () => {
  const { calls, hooks, options } = harness({
    selected: { id: 'window:gone', name: 'Closed Game' },
    confirm: () => false
  });
  const result = await resolveCaptureSource(hooks, options);
  assert.equal(result, null);
  assert.equal(calls.confirmed.length, 1);
  assert.equal(calls.confirmed[0].selected, 'Closed Game');
  assert.equal(calls.confirmed[0].fallback, 'Entire Screen');
  assert.equal(calls.declined, 1);
  // The screen source must NOT be selected when consent is refused.
  assert.deepEqual(calls.selected, []);
});

test('missing selected window falls back to screen only after explicit consent', async () => {
  const { calls, hooks, options } = harness({
    selected: { id: 'window:gone', name: 'Closed Game' },
    confirm: () => true
  });
  const result = await resolveCaptureSource(hooks, options);
  assert.equal(result.id, 'screen:0');
  assert.deepEqual(calls.selected, ['screen:0']);
  assert.equal(calls.declined, 0);
});

test('no prior selection picks a source without asking (first-run behavior)', async () => {
  const { calls, hooks, options } = harness({ selected: null });
  const result = await resolveCaptureSource(hooks, options);
  assert.equal(result.id, 'screen:0');
  assert.equal(calls.confirmed.length, 0);
});

test('a missing selected screen also requires consent before switching displays', async () => {
  const { calls, hooks, options } = harness({
    sources: [{ id: 'screen:1', name: 'Second Display' }],
    selected: { id: 'screen:0', name: 'First Display' },
    confirm: () => false
  });
  const result = await resolveCaptureSource(hooks, options);
  assert.equal(result, null);
  assert.equal(calls.confirmed.length, 1);
});

test('empty source list resolves to null without confirmation', async () => {
  const { calls, hooks, options } = harness({ sources: [], selected: { id: 'window:1', name: 'x' } });
  const result = await resolveCaptureSource(hooks, options);
  assert.equal(result, null);
  assert.equal(calls.confirmed.length, 0);
});
