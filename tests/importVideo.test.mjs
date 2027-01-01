import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mainBundle, until } from './helpers/mainBundle.mjs';

const require = createRequire(import.meta.url);
const ffprobe = require('ffprobe-static').path;
const { importVideo, probeWith, createFileJobs, removeUnfinished } = (await mainBundle(`export * from './src/main/importVideo';
  export { createFileJobs } from './src/main/fileJobs'; export { removeUnfinished } from './src/main/wholeFile';`))();

function app(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hd-import-')), clipsDir = path.join(root, 'clips');
  fs.mkdirSync(clipsDir);
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  const world = { clipsDir, input: path.join(root, 'My Game.MP4'), library: [], jobs: createFileJobs(), probe: async () => 3, libraryFails: false };
  world.files = () => fs.readdirSync(clipsDir);
  world.import = () => world.jobs.run('import', job => importVideo(world.input, job, {
    clipsDir, probe: world.probe, getLibrary: () => [...world.library],
    saveLibrary: data => { if (world.libraryFails) throw new Error('disk full'); world.library = data; }
  }));
  return world;
}
const video = file => execFileSync(require('ffmpeg-static'), ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=10', '-t', '2', '-pix_fmt', 'yuv420p', file]);

test('a real video is copied whole, measured and listed', async t => {
  const world = app(t);
  video(world.input);
  world.probe = probeWith(ffprobe);
  const entry = await world.import();
  assert.equal(entry.durationSec, 2);
  assert.equal(entry.title, 'My Game.MP4');
  assert.deepEqual(world.files(), [`${entry.id}.mp4`]);
  assert.deepEqual(fs.readFileSync(entry.filePath), fs.readFileSync(world.input));
  assert.equal(world.library.length, 1);
});

test('a damaged file is refused, and importing a good one afterwards works', async t => {
  const world = app(t);
  world.probe = probeWith(ffprobe);
  fs.writeFileSync(world.input, 'this is no video');
  await assert.rejects(world.import(), /damaged/);
  assert.deepEqual([world.files(), world.library], [[], []]);
  video(world.input);
  await world.import();
  assert.equal(world.library.length, 1);
});

test('a PC where ffprobe cannot start still imports', async t => {
  const world = app(t);
  fs.writeFileSync(world.input, 'x');
  world.probe = probeWith(path.join(world.clipsDir, 'missing.exe'));
  assert.equal((await world.import()).durationSec, 0);
});

test('a copy that breaks off leaves no file and no entry', async t => {
  const world = app(t);
  await assert.rejects(world.import(), { code: 'ENOENT' });
  assert.deepEqual([world.files(), world.library], [[], []]);
});

test('when the library cannot be written the copy is removed, so a retry gives one clip', async t => {
  const world = app(t);
  fs.writeFileSync(world.input, 'x');
  world.libraryFails = true;
  await assert.rejects(world.import(), /disk full/);
  assert.deepEqual(world.files(), []);
  world.libraryFails = false;
  await world.import();
  assert.deepEqual([world.files().length, world.library.length], [1, 1]);
});

test('quitting in the middle of the copy stops it and cleans up', async t => {
  const world = app(t);
  fs.writeFileSync(world.input, '');
  fs.truncateSync(world.input, 3 * 1024 ** 3);
  let probed = false;
  world.probe = async () => { probed = true; return 1; };
  const run = world.import();
  await until(() => world.files().some(name => fs.statSync(path.join(world.clipsDir, name)).size > 0));
  world.jobs.cancelAll();
  await assert.rejects(run);
  assert.equal(probed, false, 'the copy had already finished');
  assert.deepEqual([world.files(), world.library], [[], []]);
});

test('quitting while the video is measured stops that too', async t => {
  const world = app(t);
  fs.writeFileSync(world.input, 'x');
  let measuring = false;
  world.probe = (_file, job) => new Promise(resolve => { measuring = true; job.onCancel(() => resolve(null)); });
  const run = world.import();
  await until(() => measuring);
  world.jobs.cancelAll();
  await assert.rejects(run, /closing/);
  assert.deepEqual([world.files(), world.library], [[], []]);
});

test('the next start removes leftovers of a crash and nothing else', t => {
  const { clipsDir } = app(t);
  const keep = ['1000.mp4', 'library.json', 'my.unfinished.mp4', 'bragbolt-notes.unfinished.mp4'];
  for (const name of [...keep, 'bragbolt-11111111-2222-3333-4444-555555555555.unfinished.mp4']) fs.writeFileSync(path.join(clipsDir, name), 'x');
  removeUnfinished(clipsDir);
  assert.deepEqual(fs.readdirSync(clipsDir).sort(), keep.sort());
  removeUnfinished(path.join(clipsDir, 'missing'));
});
