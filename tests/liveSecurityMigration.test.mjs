import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const HOST = '00000000-0000-0000-0000-00000000000a', VIEWER = '00000000-0000-0000-0000-00000000000b';
const sql = fs.readFileSync(new URL('../supabase/migrations/20261231200000_live_security.sql', import.meta.url), 'utf8');

test('kick, timeout and ban end a viewer session', async () => {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    create table profiles (id uuid primary key, username text);
    create table live_streams (user_id uuid primary key, username text, title text, is_live boolean, started_at timestamptz,
      viewer_count int, is_private boolean, stream_password text, stream_mode text);
    create publication supabase_realtime;
    insert into auth.users values ('${HOST}'), ('${VIEWER}');
    insert into live_streams (user_id, username, is_live, is_private) values ('${HOST}', 'host', true, false);`);
  await db.exec(sql);
  await db.exec(sql);
  const as = async (user, query) => { await db.exec(`set app.uid = '${user}'`); return (await db.query(`select ${query} as value`)).rows[0].value; };
  const join = () => as(VIEWER, `join_live_stream('${HOST}')`);
  const moderate = action => as(HOST, `moderate_live_viewer('${HOST}', '${action}', '${VIEWER}')`);
  const sessions = async () => (await db.query('select count(*)::int as n from live_viewer_sessions')).rows[0].n;

  const identity = await db.query("select relreplident as kind from pg_class where relname = 'live_viewer_sessions'");
  assert.equal(identity.rows[0].kind, 'f', 'filtered DELETE events need full replica identity');

  assert.equal(await join(), true);
  await moderate('kick');
  assert.equal(await sessions(), 0);
  assert.equal(await join(), true, 'a kicked viewer may come back');

  await moderate('timeout');
  assert.equal(await sessions(), 0);
  await assert.rejects(join(), /timed out/);
  await db.exec("update live_timeouts set expires_at = now() - interval '1 second'");
  assert.equal(await join(), true);

  await moderate('ban');
  assert.equal(await sessions(), 0);
  await assert.rejects(join(), /banned/);
  await db.close();
});
