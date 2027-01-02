import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { currentLibrary, currentPath, moveOldData, settingsFile } from '../src/main/oldName.ts';

const fast = { attempts: 2, pause: 1 };
function pc(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'old-name-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const old = path.join(home, 'hypedrop-desktop'), now = path.join(home, 'bragbolt');
  const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
  return { old, now, write };
}

test('clips, settings and the sign-in move to the new folder', t => {
  const { old, now, write } = pc(t);
  write(path.join(old, 'clips/a.mp4'), 'video');
  write(path.join(old, 'hypedrop-settings.json'), '{"a":1}');
  // Chromium keeps persistent web sign-in state in its profile databases.
  // These representative LevelDB and cookie files must move with the folder.
  write(path.join(old, 'Local Storage/leveldb/CURRENT'), 'MANIFEST-000001');
  write(path.join(old, 'Local Storage/leveldb/LOG'), 'local storage log');
  write(path.join(old, 'Local Storage/leveldb/000005.log'), 'supabase session record');
  write(path.join(old, 'Local Storage/leveldb/MANIFEST-000001'), 'leveldb manifest');
  write(path.join(old, 'Network/Cookies'), 'cookie database');
  // Chromium was faster and already made an empty one.
  write(path.join(now, 'Crashpad/metadata'), '');
  assert.equal(moveOldData(now, fast), now);
  assert.ok(!fs.existsSync(old));
  assert.equal(fs.readFileSync(path.join(now, 'clips/a.mp4'), 'utf8'), 'video');
  assert.equal(fs.readFileSync(path.join(now, 'Local Storage/leveldb/000005.log'), 'utf8'), 'supabase session record');
  assert.equal(fs.readFileSync(path.join(now, 'Local Storage/leveldb/CURRENT'), 'utf8'), 'MANIFEST-000001');
  assert.equal(fs.readFileSync(path.join(now, 'Network/Cookies'), 'utf8'), 'cookie database');
  assert.equal(settingsFile(now), path.join(now, 'bragbolt-settings.json'));
  assert.equal(fs.readFileSync(settingsFile(now), 'utf8'), '{"a":1}');
  assert.equal(moveOldData(now, fast), now, 'a second start changes nothing');
});

test('a folder that is already in use is never replaced', t => {
  const { old, now, write } = pc(t);
  write(path.join(old, 'clips/a.mp4'), 'old');
  write(path.join(now, 'clips/a.mp4'), 'new');
  assert.equal(moveOldData(now, fast), now);
  assert.equal(fs.readFileSync(path.join(now, 'clips/a.mp4'), 'utf8'), 'new');
  assert.equal(fs.readFileSync(path.join(old, 'clips/a.mp4'), 'utf8'), 'old');
});

test('when Windows holds on to the folder, the app uses it as it is', t => {
  const { old, now, write } = pc(t);
  write(path.join(old, 'hypedrop-settings.json'), '{}');
  t.mock.method(fs, 'renameSync', () => { throw Object.assign(new Error('busy'), { code: 'EBUSY' }); });
  t.mock.method(console, 'error', () => {});
  assert.equal(moveOldData(now, fast), old);
  assert.equal(settingsFile(old), path.join(old, 'hypedrop-settings.json'));
  const inside = path.join(old, 'clips', 'a.mp4');
  assert.equal(currentPath(inside, old), inside);
});

test('a new player and a test build get their own folder', t => {
  const { old, now, write } = pc(t);
  assert.equal(moveOldData(now, fast), now);
  write(path.join(old, 'clips/a.mp4'), 'video');
  const other = path.join(path.dirname(now), 'something-else');
  assert.equal(moveOldData(other, fast), other);
  assert.ok(fs.existsSync(old));
});

test('the clip list follows, other folders stay', t => {
  const { old, now } = pc(t);
  const elsewhere = path.join(path.dirname(now), 'Videos', 'b.mp4');
  const clips = [
    { id: '1', title: 'Ace (HypeTrim)', filePath: path.join(old, 'clips', 'a.mp4'), source: 'hypereel', favorite: true },
    { id: '2', title: 'My HypeTrim test', filePath: elsewhere, source: 'replay' }
  ];
  const next = currentLibrary(clips, now);
  assert.deepEqual(next[0], { id: '1', title: 'Ace (BoltCut)', filePath: path.join(now, 'clips', 'a.mp4'), source: 'boltcut', favorite: true });
  assert.deepEqual(next[1], clips[1], 'a title the player typed is not touched');
  assert.equal(currentLibrary(next, now), null, 'nothing is written the second time');
});

const KEY = 'hd_profile_progress';
// It has no exports and runs once when the app starts, so every case runs its code anew.
const start = new Function('localStorage', fs.readFileSync(new URL('../src/renderer/src/lib/oldName.ts', import.meta.url), 'utf8'));
function update(saved) {
  const entries = new Map(Object.entries(saved));
  let writes = 0;
  start({
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => { writes++; entries.set(key, String(value)); },
    removeItem: key => { entries.delete(key); }
  });
  return { entries, writes, progress: entries.get(KEY) ?? null };
}

test('the points of a player without an account survive the update from 1.8.3', () => {
  const old = { xp: 1310, level: 6, hypePoints: 500, nameColor: '#06B6D4', isPro: false };
  const first = update({ [KEY]: JSON.stringify(old), hd_guest: '1' });
  assert.deepEqual(JSON.parse(first.progress), { xp: 1310, level: 6, nameColor: '#06B6D4', isPro: false, volts: 500 });
  const second = update(Object.fromEntries(first.entries));
  assert.equal(second.progress, first.progress);
  assert.equal(second.writes, 0, 'a second start writes nothing');
});

test('points earned under both names are added once', () => {
  const { progress } = update({ [KEY]: JSON.stringify({ xp: 300, volts: 100, hypePoints: 900 }) });
  assert.deepEqual(JSON.parse(progress), { xp: 300, volts: 1000 });
});

test('a new player, a current one and a damaged entry are left alone', () => {
  for (const saved of [{}, { [KEY]: JSON.stringify({ xp: 10, volts: 100 }) }, { [KEY]: '{broken' }, { [KEY]: 'null' }]) {
    const { progress, writes } = update(saved);
    assert.equal(progress, saved[KEY] ?? null);
    assert.equal(writes, 0);
  }
});

test('the old welcome and version marks still move too', () => {
  const { entries } = update({ hypedrop_seen_welcome: 'true', hypedrop_last_seen_version: '1.8.3' });
  assert.deepEqual(Object.fromEntries(entries), { bragbolt_seen_welcome: 'true', bragbolt_last_seen_version: '1.8.3' });
});
