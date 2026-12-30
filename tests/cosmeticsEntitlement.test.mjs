import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

// Behavioral tests for
// supabase/migrations/20261231170000_cosmetics_entitlement_enforcement.sql
// running on REAL Postgres (PGlite = Postgres compiled to WASM), against a
// minimal stub of the supported schema - notably profiles WITHOUT is_pro,
// exactly as profileProgress.ts documents production.

const here = dirname(fileURLToPath(import.meta.url));
const migration = readFileSync(
  join(here, '..', 'supabase', 'migrations', '20261231170000_cosmetics_entitlement_enforcement.sql'),
  'utf8'
);

const USER_A = '11111111-1111-1111-1111-111111111111';
const USER_B = '22222222-2222-2222-2222-222222222222';

const SCHEMA_STUB = `
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;

-- Supported schema: NO is_pro column (profileProgress.ts documents this).
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  xp int NOT NULL DEFAULT 0,
  level int NOT NULL DEFAULT 1,
  hype_points int NOT NULL DEFAULT 0,
  pro_expires_at timestamptz,
  spotlight_expires_at timestamptz,
  name_color text,
  name_glow boolean,
  name_font text,
  name_aura_enabled boolean,
  name_aura_color text,
  name_aura_key text,
  active_badge text,
  chat_flair text,
  active_icon text,
  is_beta_tester boolean NOT NULL DEFAULT false,
  is_head_mod boolean NOT NULL DEFAULT false,
  is_developer boolean NOT NULL DEFAULT false,
  is_moderator boolean NOT NULL DEFAULT false
);
CREATE TABLE public.user_rewards (
  user_id uuid NOT NULL,
  reward_id uuid,
  catalog_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.rewards_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  category text NOT NULL,
  hp_cost int NOT NULL DEFAULT 0,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

GRANT USAGE ON SCHEMA public, auth TO authenticated;
GRANT SELECT, INSERT ON public.profiles TO authenticated;
GRANT UPDATE (name_color, name_glow, name_font, name_aura_enabled, name_aura_color,
              name_aura_key, active_badge, chat_flair, active_icon)
  ON public.profiles TO authenticated;
GRANT SELECT ON public.user_rewards, public.rewards_catalog TO authenticated;
`;

async function freshDb({ withIsPro = false } = {}) {
  const db = new PGlite();
  await db.exec(SCHEMA_STUB);
  if (withIsPro) {
    await db.exec('ALTER TABLE public.profiles ADD COLUMN is_pro boolean NOT NULL DEFAULT false;');
  }
  await db.exec(migration);
  return db;
}

async function asUser(db, userId, fn) {
  await db.exec(`SELECT set_config('app.user_id', '${userId}', false)`);
  await db.exec('SET ROLE authenticated');
  try {
    return await fn();
  } finally {
    await db.exec('RESET ROLE');
  }
}

async function asAdmin(db, fn) {
  await db.exec('RESET ROLE');
  return fn();
}

async function profile(db, userId) {
  const { rows } = await db.query('SELECT * FROM public.profiles WHERE id = $1', [userId]);
  return rows[0] || null;
}

async function rpcCosmetics(db, userId, patch) {
  return asUser(db, userId, async () => {
    const { rows } = await db.query(
      'SELECT public.update_own_profile_cosmetics($1::jsonb) AS result',
      [JSON.stringify(patch)]
    );
    return rows[0].result;
  });
}

// Seed the VIP + badge catalog rows mirroring migration 20261231120000.
async function seedRewards(db) {
  await db.exec(`
    INSERT INTO public.rewards_catalog (id, title, category, hp_cost, metadata) VALUES
      ('aaaaaaaa-0000-0000-0000-000000000001', 'HypeDrop VIP', 'chat_perk', 0,
       '{"permanent":true,"effect":"name_glow","effect_value":"vip"}'),
      ('aaaaaaaa-0000-0000-0000-000000000002', 'Founding Bug Hunter', 'badge', 0,
       '{"permanent":true,"effect":"badge","effect_value":"founding_bug_hunter"}');
  `);
}

// ---------------------------------------------------------------------------

test('schema without is_pro: migration installs and direct cosmetic writes work', async () => {
  const db = await freshDb();
  await asAdmin(db, () => db.query('INSERT INTO public.profiles (id, xp) VALUES ($1, 500)', [USER_A]));

  // Level 3 (500 xp): custom name color allowed through the direct-write path.
  await asUser(db, USER_A, () =>
    db.query(`UPDATE public.profiles SET name_color = '#ff0000' WHERE id = '${USER_A}'`)
  );
  assert.equal((await profile(db, USER_A)).name_color, '#ff0000');

  // Privileged columns are still protected: xp has no column grant, so the
  // write is rejected outright (and the protect trigger would restore it
  // anyway on schemas with a broader UPDATE grant).
  await assert.rejects(
    asUser(db, USER_A, () =>
      db.query(`UPDATE public.profiles SET xp = 99999 WHERE id = '${USER_A}'`)),
    /permission denied/i
  );
  assert.equal((await profile(db, USER_A)).xp, 500);

  // On schemas with a broader UPDATE grant the protect trigger itself must
  // still restore server-owned columns from OLD.
  await asAdmin(db, () => db.exec('GRANT UPDATE ON public.profiles TO authenticated'));
  await asUser(db, USER_A, () =>
    db.query(`UPDATE public.profiles SET xp = 99999, pro_expires_at = now() + interval '99 years' WHERE id = '${USER_A}'`)
  );
  const after = await profile(db, USER_A);
  assert.equal(after.xp, 500);
  assert.equal(after.pro_expires_at, null);
});

test('cosmetics RPC works with no is_pro column and enforces levels', async () => {
  const db = await freshDb();
  await asAdmin(db, () => db.query('INSERT INTO public.profiles (id, xp) VALUES ($1, 0)', [USER_A]));

  // Level 1: custom name color rejected.
  let out = await rpcCosmetics(db, USER_A, { name_color: '#ff0000' });
  assert.equal(out.ok, false);
  assert.match(out.message, /level 3/i);
  assert.equal((await profile(db, USER_A)).name_color, null);

  // Raise xp server-side to level 3, retry -> allowed.
  await asAdmin(db, () => db.query('UPDATE public.profiles SET xp = 500 WHERE id = $1', [USER_A]));
  out = await rpcCosmetics(db, USER_A, { name_color: '#ff0000' });
  assert.equal(out.ok, true);
  assert.equal((await profile(db, USER_A)).name_color, '#ff0000');

  // Non-cosmetic keys are ignored entirely (xp untouched).
  out = await rpcCosmetics(db, USER_A, { xp: 999999, name_font: 'Inter' });
  assert.equal(out.ok, true);
  assert.equal((await profile(db, USER_A)).xp, 500);
});

test('active_icon requires PRO derived from pro_expires_at', async () => {
  const db = await freshDb();
  await asAdmin(db, () => db.query(
    `INSERT INTO public.profiles (id, xp, pro_expires_at) VALUES
       ($1, 5000, now() + interval '30 days'),
       ($2, 5000, now() - interval '1 day')`,
    [USER_A, USER_B]));

  // USER_A: unexpired pass -> allowed.
  let out = await rpcCosmetics(db, USER_A, { active_icon: 'bolt' });
  assert.equal(out.ok, true);
  assert.equal((await profile(db, USER_A)).active_icon, 'bolt');

  // USER_B: EXPIRED pass -> rejected even at high level.
  out = await rpcCosmetics(db, USER_B, { active_icon: 'bolt' });
  assert.equal(out.ok, false);
  assert.match(out.message, /PRO/i);
  assert.equal((await profile(db, USER_B)).active_icon, null);
});

test('stale is_pro boolean cannot retain PRO after pro_expires_at expired', async () => {
  const db = await freshDb({ withIsPro: true });
  await asAdmin(db, () => db.query(
    `INSERT INTO public.profiles (id, xp, is_pro, pro_expires_at) VALUES
       ($1, 5000, true, now() - interval '1 day'),   -- expired pass, stale flag
       ($2, 5000, true, NULL),                       -- lifetime grant, no expiry
       ($3, 5000, false, now() + interval '7 days')`,// normal paid pass
    [USER_A, USER_B, '33333333-3333-3333-3333-333333333333']));

  // Expired pro_expires_at wins over is_pro=true -> no PRO.
  let out = await rpcCosmetics(db, USER_A, { active_icon: 'star' });
  assert.equal(out.ok, false);

  // is_pro with NO recorded expiry is a lifetime grant -> PRO.
  out = await rpcCosmetics(db, USER_B, { active_icon: 'star' });
  assert.equal(out.ok, true);

  // Unexpired pro_expires_at -> PRO regardless of the flag.
  out = await rpcCosmetics(db, '33333333-3333-3333-3333-333333333333', { active_icon: 'star' });
  assert.equal(out.ok, true);
});

test('VIP reward redemption writes boolean aura flags and entitles re-equip', async () => {
  const db = await freshDb();
  await seedRewards(db);
  await asAdmin(db, () => db.query('INSERT INTO public.profiles (id, xp, hype_points) VALUES ($1, 0, 100)', [USER_A]));

  // Redeem as USER_A.
  const redeemed = await asUser(db, USER_A, async () => {
    const { rows } = await db.query(
      `SELECT public.redeem_reward('aaaaaaaa-0000-0000-0000-000000000001'::uuid) AS r`);
    return rows[0].r;
  });
  assert.equal(redeemed.ok, true);

  const p = await profile(db, USER_A);
  // Boolean columns get real booleans - never the text 'vip'.
  assert.equal(p.name_glow, true);
  assert.equal(p.name_aura_enabled, true);
  assert.notEqual(p.name_glow, 'vip');

  // Ownership row exists (the entitlement record).
  const owned = await db.query(
    'SELECT count(*)::int AS n FROM public.user_rewards WHERE user_id = $1', [USER_A]);
  assert.equal(owned.rows[0].n, 1);

  // USER_A (level 1, no PRO) can toggle the glow off and back on.
  await asUser(db, USER_A, () =>
    db.query(`UPDATE public.profiles SET name_glow = false WHERE id = '${USER_A}'`));
  assert.equal((await profile(db, USER_A)).name_glow, false);
  await asUser(db, USER_A, () =>
    db.query(`UPDATE public.profiles SET name_glow = true WHERE id = '${USER_A}'`));
  assert.equal((await profile(db, USER_A)).name_glow, true);

  // USER_B has no reward and is level 1 -> glow denied.
  await asAdmin(db, () => db.query('INSERT INTO public.profiles (id, xp) VALUES ($1, 0)', [USER_B]));
  await assert.rejects(
    asUser(db, USER_B, () =>
      db.query(`UPDATE public.profiles SET name_glow = true WHERE id = '${USER_B}'`)),
    /level 5|VIP/i
  );
});

test('badge reward: owner can equip, non-owner cannot', async () => {
  const db = await freshDb();
  await seedRewards(db);
  await asAdmin(db, () => db.query(
    `INSERT INTO public.profiles (id, xp, hype_points) VALUES ($1, 0, 100), ($2, 0, 0)`,
    [USER_A, USER_B]));

  await asUser(db, USER_A, async () => {
    const { rows } = await db.query(
      `SELECT public.redeem_reward('aaaaaaaa-0000-0000-0000-000000000002'::uuid) AS r`);
    assert.equal(rows[0].r.ok, true);
  });
  assert.equal((await profile(db, USER_A)).active_badge, 'founding_bug_hunter');

  // Non-owner direct equip is rejected by the trigger.
  await assert.rejects(
    asUser(db, USER_B, () =>
      db.query(`UPDATE public.profiles SET active_badge = 'founding_bug_hunter' WHERE id = '${USER_B}'`)),
    /reward you have not unlocked/i
  );

  // Owner can clear and re-equip through the RPC.
  let out = await rpcCosmetics(db, USER_A, { active_badge: null });
  assert.equal(out.ok, true);
  assert.equal((await profile(db, USER_A)).active_badge, null);
  out = await rpcCosmetics(db, USER_A, { active_badge: 'founding_bug_hunter' });
  assert.equal(out.ok, true);
  assert.equal((await profile(db, USER_A)).active_badge, 'founding_bug_hunter');
});

test('level gates: name font L7, aura color L3, stored cosmetics preserved', async () => {
  const db = await freshDb();
  await asAdmin(db, () => db.query(
    `INSERT INTO public.profiles (id, xp, name_color, active_badge) VALUES
       ($1, 100, '#123456', 'legacy_badge')`, [USER_A]));

  // L1 (100 xp): font rejected, aura color rejected.
  let out = await rpcCosmetics(db, USER_A, { name_font: 'Orbitron' });
  assert.equal(out.ok, false);
  out = await rpcCosmetics(db, USER_A, { name_aura_color: '#ff00ff' });
  assert.equal(out.ok, false);

  // 'Inter' (the free default) and clearing are always allowed.
  out = await rpcCosmetics(db, USER_A, { name_font: 'Inter', name_aura_color: null });
  assert.equal(out.ok, true);

  // A legacy badge value stored before rewards existed is NOT disturbed:
  // re-saving unrelated cosmetics keeps it, and the stored value itself
  // never re-validates (only changes do).
  out = await rpcCosmetics(db, USER_A, { name_color: '#06b6d4' });
  assert.equal(out.ok, true);
  assert.equal((await profile(db, USER_A)).active_badge, 'legacy_badge');
});

test('PRO pass redemption extends pro_expires_at and never writes is_pro', async () => {
  const db = await freshDb({ withIsPro: true });
  await db.exec(`INSERT INTO public.rewards_catalog (id, title, category, hp_cost, metadata) VALUES
    ('bbbbbbbb-0000-0000-0000-000000000001', '7-Day HypeDrop PRO Pass', 'pro_pass', 0,
     '{"permanent":false,"days":7,"effect":"pro_pass","effect_value":"7"}')`);
  await asAdmin(db, () => db.query('INSERT INTO public.profiles (id, xp, hype_points) VALUES ($1, 0, 100)', [USER_A]));

  const out = await asUser(db, USER_A, async () => {
    const { rows } = await db.query(
      `SELECT public.redeem_reward('bbbbbbbb-0000-0000-0000-000000000001'::uuid) AS r`);
    return rows[0].r;
  });
  assert.equal(out.ok, true);

  const p = await profile(db, USER_A);
  assert.ok(new Date(p.pro_expires_at).getTime() > Date.now(), 'pro_expires_at extended');
  assert.equal(p.is_pro, false, 'no stale boolean privilege is written');
});

// ---------------------------------------------------------------------------
// redeem_reward concurrency guard + VIP aura controls
// ---------------------------------------------------------------------------

test('permanent reward cannot be charged twice (sequential replay of the locked path)', async () => {
  const db = await freshDb();
  await seedRewards(db);
  await asAdmin(db, () => db.query('INSERT INTO public.profiles (id, xp, hype_points) VALUES ($1, 0, 100)', [USER_A]));

  const redeem = () => asUser(db, USER_A, async () => {
    const { rows } = await db.query(
      `SELECT public.redeem_reward('aaaaaaaa-0000-0000-0000-000000000002'::uuid) AS r`);
    return rows[0].r;
  });

  const first = await redeem();
  assert.equal(first.ok, true);
  assert.equal((await profile(db, USER_A)).hype_points, 100); // badge cost 0 in stub; use VIP-cost check below

  // Second attempt must hit the ownership check behind the row lock.
  const second = await redeem();
  assert.equal(second.ok, false);
  assert.match(second.message, /already own/i);
});

test('permanent reward deducts HypePoints exactly once', async () => {
  const db = await freshDb();
  await db.exec(`INSERT INTO public.rewards_catalog (id, title, category, hp_cost, metadata) VALUES
    ('cccccccc-0000-0000-0000-000000000001', 'Founding Bug Hunter', 'badge', 40,
     '{"permanent":true,"effect":"badge","effect_value":"founding_bug_hunter"}')`);
  await asAdmin(db, () => db.query('INSERT INTO public.profiles (id, xp, hype_points) VALUES ($1, 0, 100)', [USER_A]));

  const redeem = () => asUser(db, USER_A, async () => {
    const { rows } = await db.query(
      `SELECT public.redeem_reward('cccccccc-0000-0000-0000-000000000001'::uuid) AS r`);
    return rows[0].r;
  });
  assert.equal((await redeem()).ok, true);
  assert.equal((await profile(db, USER_A)).hype_points, 60);
  assert.equal((await redeem()).ok, false);
  assert.equal((await profile(db, USER_A)).hype_points, 60, 'no second charge');
});

test('time-limited PRO pass stays repeatable after the row lock', async () => {
  const db = await freshDb();
  await db.exec(`INSERT INTO public.rewards_catalog (id, title, category, hp_cost, metadata) VALUES
    ('dddddddd-0000-0000-0000-000000000001', '7-Day HypeDrop PRO Pass', 'pro_pass', 10,
     '{"permanent":false,"days":7,"effect":"pro_pass","effect_value":"7"}')`);
  await asAdmin(db, () => db.query('INSERT INTO public.profiles (id, xp, hype_points) VALUES ($1, 0, 100)', [USER_A]));

  const redeem = () => asUser(db, USER_A, async () => {
    const { rows } = await db.query(
      `SELECT public.redeem_reward('dddddddd-0000-0000-0000-000000000001'::uuid) AS r`);
    return rows[0].r;
  });
  assert.equal((await redeem()).ok, true);
  const mid = await profile(db, USER_A);
  assert.equal(mid.hype_points, 90);
  const firstExpiry = new Date(mid.pro_expires_at).getTime();

  // Repeat purchase allowed: charged again, expiry extended.
  assert.equal((await redeem()).ok, true);
  const after = await profile(db, USER_A);
  assert.equal(after.hype_points, 80);
  assert.ok(new Date(after.pro_expires_at).getTime() > firstExpiry, 'expiry extended');
});

test('VIP owner below L5 can toggle the aura on and off through the RPC', async () => {
  const db = await freshDb();
  await seedRewards(db);
  await asAdmin(db, () => db.query('INSERT INTO public.profiles (id, xp, hype_points) VALUES ($1, 0, 100)', [USER_A]));
  await asUser(db, USER_A, async () => {
    await db.query(`SELECT public.redeem_reward('aaaaaaaa-0000-0000-0000-000000000001'::uuid)`);
  });

  // Off -> on -> off -> on cycle all permitted for the reward owner.
  for (const value of [false, true, false, true]) {
    const out = await rpcCosmetics(db, USER_A, { name_aura_enabled: value, name_aura_color: '#06B6D4' });
    assert.equal(out.ok, true, `toggle to ${value} should succeed`);
    assert.equal((await profile(db, USER_A)).name_aura_enabled, value);
  }
});

test('non-owner below L5 still cannot enable the aura', async () => {
  const db = await freshDb();
  await asAdmin(db, () => db.query('INSERT INTO public.profiles (id, xp) VALUES ($1, 0)', [USER_A]));
  const out = await rpcCosmetics(db, USER_A, { name_aura_enabled: true, name_aura_color: '#06b6d4' });
  assert.equal(out.ok, false);
  assert.match(out.message, /level 5/i);
});

test('default aura color is free for everyone; custom colors stay gated', async () => {
  const db = await freshDb();
  await asAdmin(db, () => db.query('INSERT INTO public.profiles (id, xp) VALUES ($1, 0)', [USER_A]));
  let out = await rpcCosmetics(db, USER_A, { name_aura_color: '#06B6D4' });
  assert.equal(out.ok, true);
  out = await rpcCosmetics(db, USER_A, { name_aura_color: '#ff00ff' });
  assert.equal(out.ok, false);
  assert.match(out.message, /level 3/i);
});

test('reward and cosmetic inputs reject inactive, duplicate and forged values', async () => {
  const db = await freshDb();
  await db.exec(`
    ALTER TABLE public.rewards_catalog ADD COLUMN is_active boolean DEFAULT true;
    INSERT INTO public.rewards_catalog (id, title, category, hp_cost, metadata, is_active) VALUES
      ('eeeeeeee-0000-0000-0000-000000000001', 'VIP', 'chat_perk', 10, '{"effect":"name_glow"}', true),
      ('eeeeeeee-0000-0000-0000-000000000002', 'Hidden', 'badge', 10, '{"effect":"badge"}', false),
      ('eeeeeeee-0000-0000-0000-000000000003', 'Short pass', 'pro_pass', 10,
       '{"effect":"pro_pass","duration_hours":12,"permanent":false}', true);
    INSERT INTO public.profiles (id, xp, hype_points) VALUES ('${USER_A}', 0, 100);
  `);
  const redeem = id => asUser(db, USER_A, async () => {
    const { rows } = await db.query('SELECT public.redeem_reward($1::uuid) AS r', [id]);
    return rows[0].r;
  });
  assert.equal((await redeem('eeeeeeee-0000-0000-0000-000000000002')).ok, false);
  assert.equal((await redeem('eeeeeeee-0000-0000-0000-000000000001')).ok, true);
  assert.equal((await redeem('eeeeeeee-0000-0000-0000-000000000001')).ok, false);
  assert.equal((await profile(db, USER_A)).hype_points, 90);
  assert.equal((await rpcCosmetics(db, USER_A, { name_aura_key: 'forged' })).ok, false);
  assert.equal((await rpcCosmetics(db, USER_A, { name_glow: 'vip' })).ok, false);
  await assert.rejects(asUser(db, USER_A, () => db.query(
    `UPDATE public.profiles SET name_aura_key = 'forged' WHERE id = '${USER_A}'`
  )), /not supported/i);
  await assert.rejects(asUser(db, USER_B, () => db.query(
    `SELECT public.profile_owns_reward_effect('${USER_A}', 'name_glow')`
  )), /permission denied/i);
  const probe = await asUser(db, USER_B, () => db.query(
    `SELECT public.profile_cosmetic_write_error('${USER_A}', 'name_glow', 'true', false, 1) AS r`
  ));
  assert.match(probe.rows[0].r, /signed-in account/i);
  assert.equal((await redeem('eeeeeeee-0000-0000-0000-000000000003')).ok, true);
  const duration = await db.query(`SELECT extract(epoch FROM (pro_expires_at - now()))::int AS seconds
    FROM public.profiles WHERE id = $1`, [USER_A]);
  assert.ok(Math.abs(duration.rows[0].seconds - 12 * 3600) < 10);
  await db.close();
});
