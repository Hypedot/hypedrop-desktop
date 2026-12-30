import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const id = letter => `00000000-0000-0000-0000-00000000000${letter}`;
const HOST = id('a'), VIEWER = id('b'), OTHER = id('c');
const read = name => fs.readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8');
const OFFER = `'[{"type":"offer"}]'::jsonb`;

/** Both migrations on a small copy of the live database, with Realtime's own objects imitated. */
async function setup() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    create schema realtime;
    create table realtime.messages (id serial, topic text, extension text, event text, payload jsonb, private boolean);
    alter table realtime.messages enable row level security;
    create function realtime.topic() returns text language sql stable as $$ select current_setting('app.topic', true) $$;
    create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as
      $$ insert into realtime.messages (topic, extension, event, payload, private) values (topic, 'broadcast', event, payload, private) $$;
    create table profiles (id uuid primary key, username text);
    create table live_streams (user_id uuid primary key, username text, title text, is_live boolean, started_at timestamptz,
      viewer_count int, is_private boolean, stream_password text, stream_mode text);
    create publication supabase_realtime;
    grant usage on schema auth, public, realtime to anon, authenticated;
    grant select, insert on realtime.messages to anon, authenticated;
    grant usage on all sequences in schema realtime to anon, authenticated;
    insert into auth.users values ('${HOST}'), ('${VIEWER}'), ('${OTHER}');
    insert into live_streams (user_id, username, is_live, is_private, started_at) values ('${HOST}', 'host', true, false, now());`);
  await db.exec(read('20261231200000_live_security.sql'));
  for (let run = 0; run < 2; run++) await db.exec(read('20261231210000_live_room_private.sql'));

  /** Runs a query with the rights of that person: an account, or null for a guest. */
  async function as(user, query) {
    await db.exec(`set app.uid = '${user ?? ''}'; set role ${user ? 'authenticated' : 'anon'};`);
    try { return (await db.query(query)).rows; } finally { await db.exec('reset role'); }
  }
  const call = async (user, expression) => Object.values((await as(user, `select ${expression}`))[0])[0];
  return {
    db, call,
    join: (user, password) => call(user, `join_live_stream('${HOST}', ${password ? `'${password}'` : 'null'})`),
    signal: (user, client = 'viewer-1') => call(user, `send_live_signal('${HOST}', '${client}', ${OFFER})`),
    moderate: (action, target = VIEWER) => call(HOST, `moderate_live_viewer('${HOST}', '${action}', '${target}')`),
    sent: async () => (await db.query('select topic, payload, private from realtime.messages order by id')).rows,
    /** What Realtime does when somebody joins a private channel. */
    async canRead(user, topic) {
      await db.exec(`insert into realtime.messages (topic, extension) values ('probe', 'broadcast'); set app.topic = '${topic}'`);
      return (await as(user, "select 1 from realtime.messages where topic = 'probe'")).length > 0;
    },
    async canWrite(user, topic) {
      await db.exec(`set app.topic = '${topic}'`);
      try { await as(user, "insert into realtime.messages (topic, extension) values ('w', 'broadcast')"); return true; } catch { return false; }
    }
  };
}

test('each topic is open to the right people only', async () => {
  const live = await setup();
  const room = `live-room-${HOST}`, inbox = `live-inbox-${HOST}`, peer = `live-peer-${HOST}-${VIEWER}_viewer-1`;
  assert.equal(await live.canRead(VIEWER, room), false, 'needs to join first');
  await live.join(VIEWER);
  await live.join(OTHER);
  for (const [topic, readers] of [[room, [HOST, VIEWER, OTHER, null]], [inbox, [HOST]], [peer, [VIEWER]], [`live-peer-${HOST}-guest_viewer-2`, [null]]]) {
    for (const user of [HOST, VIEWER, OTHER, null]) assert.equal(await live.canRead(user, topic), readers.includes(user), `${user} reads ${topic}`);
    for (const user of [HOST, VIEWER, null]) assert.equal(await live.canWrite(user, topic), topic === room && user === HOST, `${user} writes ${topic}`);
  }
  for (const topic of ['other', 'live-room-x', `${room}-more`, `live-inbox-${HOST}-x`, `live-chat-${HOST}`]) assert.equal(await live.canRead(HOST, topic), false, topic);
  await live.db.close();
});

test('signals carry the real sender and reach only the streamer or that viewer', async () => {
  const live = await setup();
  await assert.rejects(live.signal(VIEWER), /cannot watch/, 'without joining');
  await live.join(VIEWER);
  await live.signal(VIEWER);
  await live.signal(null, 'viewer-2');
  await live.call(HOST, `reply_live_signal('${VIEWER}_viewer-1', ${OFFER})`);
  assert.deepEqual(await live.sent(), [
    { topic: `live-inbox-${HOST}`, payload: { from: `${VIEWER}_viewer-1`, signals: [{ type: 'offer' }] }, private: true },
    { topic: `live-inbox-${HOST}`, payload: { from: 'guest_viewer-2', signals: [{ type: 'offer' }] }, private: true },
    { topic: `live-peer-${HOST}-${VIEWER}_viewer-1`, payload: { signals: [{ type: 'offer' }] }, private: true }
  ]);
  await assert.rejects(live.signal(VIEWER, `x_${OTHER}`), /Invalid viewer/);
  await assert.rejects(live.call(VIEWER, `send_live_signal('${HOST}', 'a', '{}'::jsonb)`), /Invalid signal/);
  await assert.rejects(live.call(null, `reply_live_signal('guest_a', ${OFFER})`), /permission denied/);
  await live.db.close();
});

test('kick, timeout and ban stop signals at once, even on an open channel', async () => {
  const live = await setup();
  for (const [action, back] of [['kick', true], ['timeout', false], ['ban', false]]) {
    await live.db.exec('delete from live_timeouts');
    await live.join(VIEWER);
    await live.signal(VIEWER);
    await live.moderate(action);
    await assert.rejects(live.signal(VIEWER), /cannot watch/, action);
    assert.equal(await live.join(VIEWER).catch(() => false), back, action);
  }
  await live.db.close();
});

test('a private stream needs its own password every time', async () => {
  const live = await setup();
  const goLive = password => live.db.exec(`update live_streams set is_live = true, is_private = true, stream_password = '${password}', started_at = clock_timestamp()`);
  await goLive('first');
  assert.equal(await live.canRead(null, `live-room-${HOST}`), false);
  await assert.rejects(live.signal(null), /cannot watch/);
  assert.equal(await live.join(VIEWER, 'wrong'), false);
  assert.equal(await live.join(VIEWER, 'first'), true);
  await live.signal(VIEWER);
  await live.db.exec('update live_streams set viewer_count = 5, title = \'New title\'');
  await live.signal(VIEWER);
  await goLive('second');
  await assert.rejects(live.signal(VIEWER), /cannot watch/, 'the session of the stream before must not count');
  assert.equal(await live.join(VIEWER, 'second'), true);
  await live.db.exec('update live_streams set is_live = false');
  await assert.rejects(live.signal(VIEWER), /cannot watch/);
  await live.db.close();
});
