import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const id = letter => `00000000-0000-0000-0000-00000000000${letter}`;
const HOST = id('a'), VIEWER = id('b'), MOD = id('c'), FAKE = id('d');
const read = name => fs.readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8');

async function setup() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}', created_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    create schema realtime; create table realtime.messages (id serial, topic text, extension text);
    alter table realtime.messages enable row level security;
    create function realtime.topic() returns text language sql stable as $$ select ''::text $$;
    create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$ select $$;
    create table profiles (id uuid primary key, username text, level int, xp int, name_color text, is_beta_tester boolean);
    create table live_streams (user_id uuid primary key, username text, title text, is_live boolean, started_at timestamptz,
      viewer_count int, is_private boolean, stream_password text, stream_mode text);
    create publication supabase_realtime;
    grant usage on schema auth, public to anon, authenticated;
    grant select on live_streams to anon, authenticated;
    insert into auth.users values ('${HOST}', '{"username":"Host"}', '2026-01-01'), ('${VIEWER}', '{"username":"Vera"}', '2026-01-02'),
      ('${MOD}', '{"username":"Mo"}', '2026-01-03'), ('${FAKE}', '{"username":"vera"}', '2026-01-04');
    insert into profiles values ('${VIEWER}', null, 2, 2600, '#ff0000', true);
    insert into live_streams (user_id, username, is_live, is_private, started_at) values ('${HOST}', 'Host', true, false, now());`);
  await db.exec(read('20261231200000_live_security.sql'));
  await db.exec(read('20261231210000_live_room_private.sql'));
  for (let run = 0; run < 2; run++) await db.exec(read('20261231220000_live_chat_moderation.sql'));
  await db.exec('grant select on live_viewer_sessions to authenticated');
  async function as(user, query) {
    await db.exec(`set app.uid = '${user ?? ''}'; set role ${user ? 'authenticated' : 'anon'};`);
    try { return (await db.query(query)).rows; } finally { await db.exec('reset role'); }
  }
  const call = async (user, expression) => Object.values((await as(user, `select ${expression}`))[0])[0];
  const live = {
    db, as, call,
    join: user => call(user, `join_live_stream('${HOST}')`),
    say: (user, text = 'hi') => call(user, `send_live_chat('${HOST}', '${text}')`),
    act: (user, action, target = VIEWER) => call(user, `moderate_live_viewer('${HOST}', '${action}', '${target}')`),
    makeMod: (grant = true) => call(HOST, `set_live_moderator('${HOST}', '${MOD}', ${grant})`),
    chat: user => as(user, 'select username, text, removed, look from live_chat_messages order by id')
  };
  for (const user of [VIEWER, MOD, FAKE]) await live.join(user);
  return live;
}

test('the server writes name and look, and nobody can write messages directly', async () => {
  const live = await setup();
  await live.say(VIEWER, 'hello');
  await live.say(HOST, 'welcome');
  const chat = await live.chat(VIEWER);
  assert.deepEqual(chat.map(message => [message.username, message.text]), [['Vera', 'hello'], ['Host', 'welcome']]);
  assert.deepEqual(chat[0].look, { level: 11, name_color: '#ff0000', beta_tester: true });
  assert.equal((await live.chat(null)).length, 2, 'guests read a public chat');
  await assert.rejects(live.as(VIEWER, `insert into live_chat_messages (streamer_id, user_id, username, text) values ('${HOST}', '${HOST}', 'Host', 'fake')`), /permission denied|row-level security/);
  await assert.rejects(live.say(null), /permission denied/);
  await assert.rejects(live.say(VIEWER, 'x'.repeat(241)), /too long/);
  await live.db.close();
});

test('a name belongs to the account that had it first', async () => {
  const live = await setup();
  await assert.rejects(live.say(FAKE), /belongs to another account/);
  await live.say(VIEWER);
  const rename = (user, name) => live.db.exec(`update auth.users set raw_user_meta_data = '{"username":"${name}"}' where id = '${user}'`);
  await rename(FAKE, 'Host (Streamer)');
  await assert.rejects(live.say(FAKE), /Set a username/);
  await rename(VIEWER, 'Vera2');
  await live.say(VIEWER);
  await rename(FAKE, 'Vera');
  await live.say(FAKE);
  assert.deepEqual((await live.chat(VIEWER)).map(message => message.username), ['Vera', 'Vera2', 'Vera']);
  await live.db.close();
});

test('kick, timeout and ban silence a viewer, and undoing them works', async () => {
  const live = await setup();
  await live.say(VIEWER, 'one');
  await live.act(HOST, 'kick');
  await assert.rejects(live.say(VIEWER), /Open the stream/);
  assert.equal((await live.chat(HOST))[0].removed, false, 'a kick keeps the messages');
  await live.join(VIEWER);
  for (const [action, undo, reason] of [['timeout', 'end_timeout', /timed out/], ['ban', 'unban', /banned/]]) {
    await live.say(VIEWER, 'rude');
    await live.act(HOST, action);
    await assert.rejects(live.say(VIEWER), reason);
    assert.ok((await live.chat(HOST)).filter(message => message.username === 'Vera').every(message => message.removed && message.text === '-'), action);
    await live.act(HOST, undo);
    assert.equal(await live.join(VIEWER), true);
  }
  await live.db.close();
});

test('moderators have limits', async () => {
  const live = await setup();
  const message = await live.say(VIEWER, 'spam');
  const remove = user => live.call(user, `remove_live_chat_message(${message})`);
  await assert.rejects(live.act(MOD, 'kick'), /Not allowed/);
  await assert.rejects(remove(VIEWER), /Not allowed/);
  await live.makeMod();
  await remove(MOD);
  assert.equal((await live.chat(HOST))[0].text, '-');
  await live.act(MOD, 'timeout');
  await live.act(MOD, 'end_timeout');
  await assert.rejects(live.act(MOD, 'ban'), /Only the broadcaster/);
  await assert.rejects(live.act(MOD, 'kick', HOST), /Cannot moderate the broadcaster/);
  await live.call(HOST, `set_live_moderator('${HOST}', '${FAKE}', true)`);
  await assert.rejects(live.act(MOD, 'kick', FAKE), /Only the streamer/);
  const hosts = await live.say(HOST, 'mine');
  await assert.rejects(live.call(MOD, `remove_live_chat_message(${hosts})`), /Only the streamer/);
  await live.say(MOD, 'hey');
  assert.equal((await live.chat(HOST)).at(-1).look.moderator, true);

  await live.act(HOST, 'ban', MOD);
  await live.act(HOST, 'unban', MOD);
  await live.join(MOD);
  await assert.rejects(live.act(MOD, 'kick'), /Not allowed/, 'a ban ends the role');
  await live.db.close();
});

test('the panel lists viewers and shows bans to the streamer only', async () => {
  const live = await setup();
  await live.makeMod();
  await live.act(HOST, 'ban', FAKE);
  await live.act(HOST, 'timeout');
  const list = async user => Object.fromEntries(Object.entries(await live.call(user, `live_moderation_list('${HOST}')`)).map(([key, people]) => [key, people.map(person => person.name)]));
  assert.deepEqual(await list(HOST), { viewers: ['Mo'], timed_out: ['Vera'], moderators: ['Mo'], banned: ['vera'] });
  assert.deepEqual((await list(MOD)).banned, []);
  await assert.rejects(list(VIEWER), /Not allowed/);
  await live.db.close();
});

test('flooding is stopped, and chat ends with the broadcast', async () => {
  const live = await setup();
  for (let i = 0; i < 6; i++) await live.say(VIEWER);
  await assert.rejects(live.say(VIEWER), /too fast/);
  await live.db.exec("update live_streams set title = 'New title'");
  assert.equal((await live.chat(HOST)).length, 6);
  await live.db.exec('update live_streams set is_live = false');
  assert.equal((await live.chat(HOST)).length, 0);
  await assert.rejects(live.say(HOST), /not live/);
  await live.db.close();
});

test('after the read policy, private chat is closed to everybody outside the stream', async () => {
  const live = await setup();
  // What was set by hand while looking for the 403.
  await live.db.exec(`drop policy live_chat_messages_select on live_chat_messages;
    create policy live_chat_messages_select on live_chat_messages for select to authenticated using (true);
    alter function can_watch_live(uuid) security invoker; revoke execute on function can_watch_live(uuid) from public, anon, authenticated;`);
  for (let run = 0; run < 2; run++) await live.db.exec(read('20261231235000_live_chat_read_policy.sql'));
  const count = async user => (await live.chat(user)).length;
  await live.say(VIEWER);
  assert.deepEqual([await count(HOST), await count(VIEWER), await count(null)], [1, 1, 1], 'public stream');
  await live.db.exec("update live_streams set is_private = true, stream_password = 'x'");
  await live.say(HOST, 'secret');
  assert.deepEqual([await count(HOST), await count(VIEWER), await count(null)], [1, 0, 0], 'private stream');
  await live.db.exec(`insert into live_viewer_sessions (streamer_id, user_id, expires_at) values ('${HOST}', '${VIEWER}', now() + interval '1 hour')`);
  assert.equal(await count(VIEWER), 1);
  await live.act(HOST, 'ban');
  assert.equal(await count(VIEWER), 0, 'banned');
  await live.db.close();
});
