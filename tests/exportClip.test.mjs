import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fakeIpc, mainBundle, until } from './helpers/mainBundle.mjs';

// The real export handlers with the real ffmpeg. Only Electron is replaced.
const require = createRequire(import.meta.url);
const ffmpeg = require('ffmpeg-static');
const load = await mainBundle(`export { registerClipUtilsIpc } from './src/main/clipUtilsIpc'; export { registerMediaLibraryIpc } from './src/main/mediaLibraryIpc';
  export { fileJobs } from './src/main/fileJobs'; export { unsavedClips } from './src/main/unsavedClips';`);
const source = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hd-export-src-')), 'source.mp4');
execFileSync(ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30', '-t', '20', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', source]);
test.after(() => fs.rmSync(path.dirname(source), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

function app(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hd-export-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  const { ipcMain, call } = fakeIpc(), library = [];
  const world = { dir, call, library, libraryFails: false };
  const main = load({ electron: { ipcMain, app: { getPath: () => dir, getVersion: () => '' }, dialog: {}, BrowserWindow: {} } });
  main.registerClipUtilsIpc();
  main.registerMediaLibraryIpc({
    getClipsDir: () => dir, getLibrary: () => [...library], supabase: {}, authorClient: () => ({}), probeVideo: async () => 1, publishJournalFile: path.join(dir, 'publishing.json'),
    saveLibrary: data => { if (world.libraryFails) throw new Error('disk full'); library.splice(0, library.length, ...data); }
  });
  world.input = path.join(dir, '1000.mp4');
  fs.copyFileSync(source, world.input);
  world.jobs = main.fileJobs;
  world.unsaved = main.unsavedClips;
  world.files = () => fs.readdirSync(dir).filter(name => name !== '1000.mp4').sort();
  world.save = filePath => call('library:save-clip', { filePath, title: 'x', durationSec: 1, source: 'import', temporary: true });
  return world;
}
/** Decodes the whole file, so a cut-off one fails. */
const playable = file => execFileSync(ffmpeg, ['-v', 'error', '-xerror', '-i', file, '-f', 'null', '-'], { stdio: 'pipe' });
const unfinished = name => name.includes('.unfinished.');

test('a trim appears under its real name only when it is complete', async t => {
  const world = app(t);
  let early = [];
  const poll = setInterval(() => { early.push(...world.files()); }, 5);
  const { outputPath } = await world.call('clip:trim', { inputPath: world.input, startSec: 1, endSec: 6 });
  clearInterval(poll);
  playable(outputPath);
  const seen = [...new Set(early)];
  assert.ok(seen.some(unfinished), 'the unfinished file was never seen');
  assert.ok(!world.files().some(unfinished));
  assert.equal(world.jobs.any(), true, 'the library does not have it yet');
  await world.save(outputPath);
  assert.equal(world.jobs.any(), false);
  assert.equal(world.library.length, 1);
  assert.equal(world.files().length, 1);
});

for (const [name, channel, data] of [
  ['a trim', 'clip:trim', {}],
  ['a HypeTrim', 'clip:hypereel', { mode: 'blur' }],
  ['a HypeTrim with a caption', 'clip:hypereel', { mode: 'blur', caption: 'INSANE CLUTCH' }]
]) test(`quitting during ${name} stops ffmpeg and leaves nothing behind`, async t => {
  const world = app(t);
  const run = world.call(channel, { inputPath: world.input, startSec: 0, endSec: 20, ...data });
  // Real bytes on the disk, so this is in the middle of the work.
  await until(() => world.files().some(file => unfinished(file) && fs.statSync(path.join(world.dir, file)).size > 0));
  const before = world.files()[0];
  world.jobs.cancelAll();
  // Not merely thrown away after running to the end.
  await assert.rejects(run, /SIGKILL|cancelled/);
  assert.deepEqual(world.files(), [], `${before} or a second attempt was left`);
  assert.equal(world.jobs.any(), false);
  playable(world.input);
});

test('two exports of the same clip at once do not write into each other', async t => {
  const world = app(t);
  const trim = (startSec, endSec) => world.call('clip:trim', { inputPath: world.input, startSec, endSec });
  const [a, b] = await Promise.all([trim(0, 3), trim(5, 10)]);
  assert.notEqual(a.outputPath, b.outputPath);
  playable(a.outputPath); playable(b.outputPath);
});

test('a source that cannot be read fails without leaving a file', async t => {
  const world = app(t);
  fs.writeFileSync(world.input, 'not a video');
  await assert.rejects(world.call('clip:trim', { inputPath: world.input, startSec: 0, endSec: 1 }));
  await assert.rejects(world.call('clip:hypereel', { inputPath: world.input, startSec: 0, endSec: 1 }));
  assert.deepEqual(world.files(), []);
  assert.equal(world.jobs.any(), false);
});

test('when the library cannot take an export, trying again works and does not pile up files', async t => {
  const world = app(t);
  const once = async () => world.save((await world.call('clip:trim', { inputPath: world.input, startSec: 0, endSec: 1 })).outputPath);
  world.libraryFails = true;
  await assert.rejects(once());
  assert.equal(world.jobs.any(), false);
  assert.equal(world.unsaved.any(), false, 'the clip is still there, so nothing needs attention');
  world.libraryFails = false;
  await once();
  assert.equal(world.library.length, 1);
  assert.ok(!world.files().some(name => name.includes('-trimmed-')));
});
