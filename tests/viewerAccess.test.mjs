import test from 'node:test';
import assert from 'node:assert/strict';
import { joinStream, removalReason, watchForRemoval } from '../src/renderer/src/lib/viewerAccess.ts';

const settle = () => new Promise(resolve => setTimeout(resolve, 5));

/** Stands in for the database. `row` is the viewer's session. */
function fakeDb(row = { user_id: 'me' }) {
  const db = { row, handlers: {}, options: null, removedChannels: 0, failing: false };
  const query = { select: () => query, eq: () => query, maybeSingle: async () => db.failing ? { data: null, error: { message: 'offline' } } : { data: db.row, error: null } };
  const channel = { on(type, options, run) { db.handlers[type] = run; if (type === 'postgres_changes') db.options = options; return channel; }, subscribe: () => channel };
  return Object.assign(db, {
    from: () => query, channel: () => channel, removeChannel() { db.removedChannels++; },
    remove: old => db.handlers.postgres_changes({ old }),
    connected: () => db.handlers.system({ extension: 'postgres_changes', status: 'ok' })
  });
}

test('joining tells apart allowed, refused and a database without the migration', async () => {
  const join = answer => joinStream({ rpc: async () => answer }, 'streamer');
  assert.deepEqual(await join({ data: true }), { ok: true, hasSession: true });
  assert.deepEqual(await join({ error: { code: 'PGRST202', message: 'not found' } }), { ok: true, hasSession: false });
  assert.deepEqual(await join({ error: { code: 'P0001', message: 'You are banned from this stream' } }), { ok: false, reason: 'You are banned from this stream' });
  assert.equal((await join({ data: false })).ok, false);
});

test('a deleted session removes the viewer once, and only from that stream', async () => {
  const db = fakeDb();
  let removed = 0;
  watchForRemoval(db, 'streamer', 'me', () => removed++);
  assert.equal(db.options.event, 'DELETE');
  assert.equal(db.options.filter, 'user_id=eq.me');
  db.remove({ streamer_id: 'other', user_id: 'me' });
  db.remove({ streamer_id: 'streamer', user_id: 'someone' });
  db.remove({});
  await settle();
  assert.equal(removed, 0);
  db.remove({ streamer_id: 'streamer', user_id: 'me' });
  await settle();
  assert.equal(removed, 0, 'the viewer has joined again already');
  db.row = null;
  db.remove({ streamer_id: 'streamer', user_id: 'me' });
  db.remove({ streamer_id: 'streamer', user_id: 'me' });
  await settle();
  assert.equal(removed, 1);
});

test('a kick during a lost connection counts, a failed look does not', async () => {
  const db = fakeDb();
  let removed = 0;
  watchForRemoval(db, 'streamer', 'me', () => removed++);
  db.connected(); await settle();
  assert.equal(removed, 0);
  db.failing = true; db.connected(); await settle();
  assert.equal(removed, 0);
  db.failing = false; db.row = null; db.connected(); await settle();
  assert.equal(removed, 1);
});

test('nothing happens after leaving the stream', async () => {
  const db = fakeDb();
  let removed = 0;
  const stop = watchForRemoval(db, 'streamer', 'me', () => removed++);
  db.row = null; db.connected();
  stop(); await settle();
  db.remove({ streamer_id: 'streamer', user_id: 'me' });
  await settle();
  assert.equal(removed, 0);
  assert.equal(db.removedChannels, 1);
});

test('the end of a stream is not called a removal', async () => {
  const say = is_live => removalReason({ rpc: async () => ({ data: is_live === undefined ? null : { is_live } }) }, 'streamer');
  assert.match(await say(false), /ended/);
  assert.match(await say(true), /removed/);
  assert.match(await say(), /removed/);
});
