import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// studioCompositor uses extensionless imports, so bundle it for Node and stub
// the DOM pieces the webcam manager touches.
const bundle = await build({
  entryPoints: ['src/renderer/src/lib/studioCompositor.ts'],
  bundle: true, write: false, platform: 'node', format: 'esm',
  plugins: [{
    name: 'stub-file-url',
    setup(plugin) {
      plugin.onResolve({ filter: /^\.\/fileUrl$/ }, () => ({ path: 'fileUrl', namespace: 'stub' }));
      plugin.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
        contents: 'export const fileUrl = path => "file://" + path;'
      }));
    }
  }]
});
const code = 'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64');

function fakeTrack(kind = 'video') {
  return { kind, stopped: false, stop() { this.stopped = true; } };
}
function fakeStream() {
  const tracks = [fakeTrack('video')];
  return { tracks, getTracks: () => tracks, getVideoTracks: () => tracks };
}
function installDom(getUserMedia) {
  const previous = {};
  for (const key of ['navigator', 'document']) {
    previous[key] = Object.getOwnPropertyDescriptor(globalThis, key);
  }
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { mediaDevices: { getUserMedia, enumerateDevices: async () => [] } }
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => ({
        srcObject: null, muted: false, autoplay: false, playsInline: false,
        play: async () => undefined
      })
    }
  });
  return () => {
    for (const key of ['navigator', 'document']) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else delete globalThis[key];
    }
  };
}
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

test('simultaneous acquires of the same camera share one getUserMedia and one stream', async () => {
  let calls = 0;
  let resolveGum;
  const gumPromise = new Promise(res => { resolveGum = res; });
  const restore = installDom(() => { calls += 1; return gumPromise; });
  try {
    const mod = await import(code);
    const stream = fakeStream();
    const p1 = mod.acquireStudioWebcam('cam-1');
    const p2 = mod.acquireStudioWebcam('cam-1'); // in-flight: must dedupe
    const p3 = mod.acquireStudioWebcam('cam-2'); // different device: separate
    resolveGum(stream);
    const [s1, s2] = await Promise.all([p1, p2]);
    void p3; // cam-2 resolves through the same stub; released below for map hygiene
    assert.equal(calls, 2); // cam-1 deduped; cam-2 needed its own request
    assert.equal(s1, s2);
    mod.releaseStudioWebcam('cam-1');
    mod.releaseStudioWebcam('cam-1'); // refs hit zero -> camera released
    mod.releaseStudioWebcam('cam-2'); // keep the shared module map clean for later tests
    const entry = mod.studioWebcamVideo('cam-1');
    assert.equal(entry, null);
    assert.equal(stream.tracks[0].stopped, true);
  } finally {
    restore();
  }
});

test('release during an in-flight acquire stops the stream as soon as it opens', async () => {
  let resolveGum;
  const gumPromise = new Promise(res => { resolveGum = res; });
  const restore = installDom(() => gumPromise);
  try {
    const mod = await import(code);
    const stream = fakeStream();
    const pending = mod.acquireStudioWebcam('cam-x');
    mod.releaseStudioWebcam('cam-x'); // broadcast ends while camera opens
    resolveGum(stream);
    await pending;
    await flush();
    assert.equal(stream.tracks[0].stopped, true);
    assert.equal(mod.studioWebcamVideo('cam-x'), null);
    assert.equal(mod.studioWebcamCount(), 0);
  } finally {
    restore();
  }
});

test('a camera survives until the LAST owner releases it', async () => {
  const streams = [];
  const restore = installDom(async () => { const s = fakeStream(); streams.push(s); return s; });
  try {
    const mod = await import(code);
    await mod.acquireStudioWebcam('cam-shared');   // preview owner
    await mod.acquireStudioWebcam('cam-shared');   // broadcast hold owner
    mod.releaseStudioWebcam('cam-shared');          // broadcast ends
    assert.equal(streams[0].tracks[0].stopped, false); // preview still needs it
    mod.releaseStudioWebcam('cam-shared');          // studio unmounts
    assert.equal(streams[0].tracks[0].stopped, true);
    assert.equal(mod.studioWebcamCount(), 0);
  } finally {
    restore();
  }
});

test('failed getUserMedia releases the slot so a retry can acquire again', async () => {
  let calls = 0;
  const restore = installDom(async () => {
    calls += 1;
    if (calls === 1) throw new Error('denied');
    return fakeStream();
  });
  try {
    const mod = await import(code);
    await assert.rejects(() => mod.acquireStudioWebcam('cam-fail'), /denied/);
    const stream = await mod.acquireStudioWebcam('cam-fail');
    assert.ok(stream);
    assert.equal(calls, 2);
    mod.releaseStudioWebcam('cam-fail');
  } finally {
    restore();
  }
});
