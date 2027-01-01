import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { build } from 'esbuild';

// The real save, discard and quit code, with Electron and ffmpeg replaced by stand-ins.
const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(import.meta.url);
const bundle = (await build({
  stdin: {
    contents: `export * from './src/main/mediaLibraryIpc'; export { unsavedClips } from './src/main/unsavedClips';
      export { createQuitGuard } from './src/main/quitGuard';`,
    resolveDir: root, loader: 'ts'
  },
  bundle: true, platform: 'node', format: 'cjs', write: false,
  external: ['electron', 'fluent-ffmpeg', 'ffprobe-static', 'axios', 'form-data'],
  plugins: [{ name: 'no-toast', setup: build => {
    build.onResolve({ filter: /markerToast$/ }, () => ({ path: 'toast', namespace: 'stand' }));
    build.onLoad({ filter: /.*/, namespace: 'stand' }, () => ({ contents: 'export const showMarkerToast = () => {};' }));
  } }]
})).outputFiles[0].text;

async function stream(t, { bytes = 5000 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hd-live-'));
  const handlers = {}, world = { conversion: 'works', asked: [], answers: [], reviews: 0, stayed: 0 };
  const ipcMain = { handle: (name, run) => { handlers[name] = run; }, on: (name, run) => { handlers[name] = run; } };
  const ffmpeg = () => {
    const events = {};
    const command = {
      outputOptions: () => command, output: () => command,
      on: (name, run) => { events[name] = run; return command; },
      run: () => setImmediate(() => world.conversion === 'works' ? events.end() : events.error(new Error('disk full'))),
      kill() {}
    };
    return command;
  };
  ffmpeg.ffprobe = (_file, done) => done(null, { streams: [{ codec_type: 'video', codec_name: 'h264' }] });
  const stand = { electron: { ipcMain, dialog: {}, BrowserWindow: {} }, 'fluent-ffmpeg': ffmpeg, 'ffprobe-static': { path: '' }, axios: {}, 'form-data': class {} };
  const module = { exports: {} };
  vm.runInThisContext(`(function (require, module, exports) {${bundle}\n})`)(name => stand[name] ?? require(name), module, module.exports);
  const main = module.exports, library = [];
  main.registerMediaLibraryIpc({ getClipsDir: () => dir, getLibrary: () => library, saveLibrary() {}, supabase: {}, authorClient: () => ({}), probeVideo: async () => 1, publishJournalFile: path.join(dir, 'publishing.json') });

  const guard = main.createQuitGuard({
    state: () => ({ recording: false, live: false, saving: main.unsavedClips.any(), undecided: main.hasUndecidedLiveRecording() }),
    ask: question => { world.asked.push(question.title); return question.buttons.indexOf(world.answers.shift()); },
    whenSaved: options => main.unsavedClips.whenSaved(options),
    quit() {},
    onStay: () => { world.stayed++; },
    onReviewRecording: () => { world.reviews++; },
    onSaveFailed() {}
  });

  const tempPath = await handlers['live-recording:start'](null, { title: 'stream' });
  handlers['live-recording:chunk'](null, new Uint8Array(bytes).fill(1));
  await handlers['live-recording:stop']();
  t.after(() => { fs.rmSync(tempPath, { force: true }); fs.rmSync(dir, { recursive: true, force: true }); });
  return Object.assign(world, {
    tempPath, library, main,
    save: () => handlers['live-recording:save'](null, { tempPath, title: 'stream', durationSec: 5 }),
    discard: () => handlers['live-recording:discard'](null, tempPath),
    tryQuit: (...answers) => { world.answers.push(...answers); return guard.mayQuit(); }
  });
}

const ASKS = 'Stream recording not saved';

test('after Save there is nothing to ask', async t => {
  const world = await stream(t);
  await world.save();
  assert.equal(world.library.length, 1);
  assert.equal(world.tryQuit(), true);
  assert.deepEqual(world.asked, []);
});

test('after Discard there is nothing to ask', async t => {
  const world = await stream(t);
  await world.discard();
  assert.equal(fs.existsSync(world.tempPath), false);
  assert.equal(world.tryQuit(), true);
  assert.deepEqual(world.asked, []);
});

test('Cancel keeps the app open with the recording still there to save', async t => {
  const world = await stream(t);
  assert.equal(world.tryQuit('Cancel'), false);
  assert.deepEqual([world.asked, world.reviews, world.stayed], [[ASKS], 1, 1]);
  assert.equal(fs.existsSync(world.tempPath), true);
  await world.save();
  assert.equal(world.tryQuit(), true);
});

test('Quit closes the app and leaves the file alone', async t => {
  const world = await stream(t);
  assert.equal(world.tryQuit('Quit'), true);
  assert.deepEqual(world.asked, [ASKS]);
  assert.equal(fs.existsSync(world.tempPath), true);
});

test('a save that fails leaves the recording undecided', async t => {
  const world = await stream(t);
  world.conversion = 'fails';
  await assert.rejects(world.save(), /disk full/);
  assert.equal(world.tryQuit('Cancel'), false);
  assert.deepEqual(world.asked, [ASKS]);
});

test('while it is being saved the saving question is asked instead', async t => {
  const world = await stream(t);
  const saving = world.save();
  assert.equal(world.tryQuit('Cancel'), false);
  assert.deepEqual(world.asked, ['Your clip is still being saved']);
  await saving;
});

test('nothing is asked for a recording too small to be offered, or once its window is gone', async t => {
  assert.equal((await stream(t, { bytes: 10 })).tryQuit(), true);
  const world = await stream(t);
  world.main.forgetLiveRecordingChoice();
  assert.equal(world.tryQuit(), true);
});
