import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fakeIpc, mainBundle } from './helpers/mainBundle.mjs';

// The real publish handler against a stand-in server that can lose answers.
const load = await mainBundle(`export { registerMediaLibraryIpc } from './src/main/mediaLibraryIpc'; export { discordFailure } from './src/main/publishClip';`);
const LOST = { message: 'TypeError: fetch failed' };

function online(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hd-publish-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clip = path.join(dir, '1.mp4');
  fs.writeFileSync(clip, 'the clip');
  const world = {
    files: new Map(), rows: [], posts: 0, library: [{ id: '1', filePath: clip, publishedUrl: null }], inserts: 0,
    upload: 'works', insert: 'works', select: 'works', discord: 'works', libraryFails: false
  };
  const url = name => `https://files/${name}`;
  const client = who => ({
    storage: { from: () => ({
      getPublicUrl: name => ({ data: { publicUrl: url(name) } }),
      async upload(name, bytes) {
        if (world.upload === 'refused') return { error: { message: 'not allowed' } };
        if (world.upload !== 'offline') world.files.set(url(name), bytes.length);
        return { error: world.upload === 'works' ? null : LOST };
      }
    }) },
    from: () => ({
      async insert(row) {
        world.inserts++;
        const mode = typeof world.insert === 'function' ? world.insert(who) : world.insert;
        if (mode === 'crash') { world.rows.push(row); return new Promise(() => {}); }
        if (mode === 'refused') return { error: { message: 'row level security' } };
        if (mode !== 'offline') world.rows.push(row);
        return { error: mode === 'works' ? null : LOST };
      },
      select: () => ({ eq: (_column, value) => ({ limit: async () => world.select === 'works'
        ? { data: world.rows.filter(row => row.video_url === value), error: null } : { data: null, error: LOST } }) })
    })
  });
  const axios = {
    async head(target) { if (!world.files.has(target)) throw new Error('404'); return { headers: { 'content-length': String(world.files.get(target)) } }; },
    async post() {
      if (world.discord === 'refused') throw Object.assign(new Error('404'), { response: { status: 404 } });
      world.posts++;
      if (world.discord === 'lost') throw Object.assign(new Error('timeout'), { code: 'ECONNABORTED' });
    }
  };
  /** A fresh process. What it knows comes from the disk. */
  world.start = () => {
    const { ipcMain, call } = fakeIpc();
    load({ electron: { ipcMain, dialog: {}, BrowserWindow: {} }, axios }).registerMediaLibraryIpc({
      getClipsDir: () => dir, getLibrary: () => structuredClone(world.library), supabase: client('guest'), authorClient: () => client('author'),
      saveLibrary: data => { if (world.libraryFails) throw new Error('disk full'); world.library = data; },
      probeVideo: async () => 1, publishJournalFile: path.join(dir, 'publishing.json')
    });
    world.publish = (more = {}) => call('publish-clip', { filePath: clip, clipId: '1', userId: 'me', accessToken: 'token', title: 'Hi', webhookUrl: 'https://discord/hook', ...more });
  };
  world.start();
  return world;
}
const once = world => {
  assert.equal(world.rows.length, 1, 'published more or less than once');
  assert.equal(world.library[0].publishedUrl, world.rows[0].video_url);
  assert.ok(world.files.has(world.rows[0].video_url));
};

test('a clip is uploaded, published, remembered and announced once', async t => {
  const world = online(t);
  const result = await world.publish();
  assert.deepEqual([result.success, result.discord, result.resumed, world.posts, world.inserts], [true, 'sent', false, 1, 1]);
  once(world);
});

test('when only the answer to the upload is lost, publishing carries on', async t => {
  const world = online(t);
  world.upload = 'lost';
  await world.publish();
  once(world);
});

test('a failed upload can be repeated', async t => {
  const world = online(t);
  world.upload = 'offline';
  await assert.rejects(world.publish(), /fetch failed/);
  assert.equal(world.rows.length, 0);
  world.upload = 'works';
  await world.publish();
  once(world);
});

test('when only the answer of the database is lost, the clip is not inserted again', async t => {
  const world = online(t);
  world.insert = 'lost';
  const result = await world.publish();
  assert.equal(result.success, true);
  // Before, the second sign-in was tried right away and the clip was online twice.
  assert.equal(world.inserts, 1);
  once(world);
});

test('when the database cannot be asked either, the player is told so and a retry finds the clip', async t => {
  const world = online(t);
  Object.assign(world, { insert: 'lost', select: 'offline' });
  await assert.rejects(world.publish(), /could not confirm/);
  assert.equal(world.posts, 0);
  await assert.rejects(world.publish(), /could not confirm/);
  Object.assign(world, { insert: 'works', select: 'works' });
  world.start();
  assert.equal((await world.publish()).resumed, true);
  once(world);
  assert.equal(world.posts, 1);
  assert.equal(world.files.size, 1);
});

test('quitting while the clip is being published continues after a restart', async t => {
  const world = online(t);
  world.insert = 'crash';
  void world.publish();
  while (!world.rows.length) await new Promise(resolve => setTimeout(resolve, 5));
  world.insert = 'works';
  world.start();
  assert.equal((await world.publish()).resumed, true);
  once(world);
});

test('a refusal is final for that try, the uploaded file is used again', async t => {
  const world = online(t);
  world.insert = 'refused';
  await assert.rejects(world.publish(), /row level security/);
  assert.equal(world.inserts, 2);
  world.insert = 'works';
  await world.publish();
  once(world);
  assert.equal(world.files.size, 1);
});

test('the second way of signing in still works when the first is refused', async t => {
  const world = online(t);
  world.insert = who => (who === 'author' ? 'refused' : 'works');
  await world.publish();
  once(world);
});

test('a library that cannot be written does not look like a failed publication, and a retry repairs it', async t => {
  const world = online(t);
  world.libraryFails = true;
  assert.equal((await world.publish()).success, true);
  world.libraryFails = false;
  world.start();
  assert.equal((await world.publish()).discord, 'unknown');
  once(world);
  assert.equal(world.posts, 1, 'posted to Discord twice');
});

test('Discord: refused and unconfirmed are told apart, and neither undoes the publication', async t => {
  for (const [mode, expected] of [['refused', 'failed'], ['lost', 'unknown']]) {
    const world = online(t);
    world.discord = mode;
    assert.equal((await world.publish()).discord, expected);
    once(world);
  }
  const { discordFailure } = load();
  assert.equal(discordFailure({ code: 'ENOTFOUND' }), 'failed');
  assert.equal(discordFailure({ response: { status: 502 } }), 'unknown');
});

test('pressing Publish twice at the same time publishes once', async t => {
  const world = online(t);
  const results = await Promise.allSettled([world.publish(), world.publish()]);
  assert.deepEqual(results.map(result => result.status).sort(), ['fulfilled', 'rejected']);
  once(world);
});

test('a damaged note about earlier attempts does not stop anyone from publishing', async t => {
  const world = online(t);
  fs.writeFileSync(path.join(path.dirname(world.library[0].filePath), 'publishing.json'), '{half');
  world.start();
  await world.publish();
  once(world);
});
