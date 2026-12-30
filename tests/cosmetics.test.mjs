import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: ['src/renderer/src/lib/profileProgress.ts'],
  bundle: true, write: false, platform: 'node', format: 'esm',
  plugins: [{
    name: 'mock-profile-database',
    setup(plugin) {
      plugin.onResolve({ filter: /^\.\/supabase$/ }, () => ({ path: 'mock-db', namespace: 'test' }));
      plugin.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
        // Delegate at call time so each test can swap the mock database.
        contents: 'export const supabase = new Proxy({}, { get: (_, prop) => globalThis.__testProfileDb[prop] });'
      }));
    }
  }]
});
const code = 'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64');

function installStorage() {
  const storage = new Map();
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
    clear: () => storage.clear()
  } });
  return () => {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  };
}

test('cosmetics persist through the RPC write path and a storage-free reload', async () => {
  const restoreStorage = installStorage();
  let row = null;
  let awardXpCalls = 0;
  globalThis.__testProfileDb = {
    from: () => ({
      update: patch => ({ eq: () => ({ select: async () => {
        if (!row) return { data: [], error: null };
        Object.assign(row, patch);
        return { data: [{ id: row.id }], error: null };
      } }) }),
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) })
    }),
    rpc: async (name, args) => {
      if (name === 'update_own_profile_cosmetics') {
        if (!row) row = { id: 'user-1', xp: 0, level: 1, hype_points: 0 };
        Object.assign(row, args?.p_patch || {});
        return { data: { ok: true }, error: null };
      }
      awardXpCalls++;
      row = row || { id: 'user-1', xp: 0, level: 1, hype_points: 0 };
      return { data: [{ xp: 0, level: 1, hype_points: 0, level_before: 1, granted: 0 }], error: null };
    }
  };
  try {
    const profile = await import(code);
    const patch = {
      name_aura_enabled: true, name_aura_color: '#FF00AA', name_font: 'Mono',
      active_icon: 'spark', active_badge: 'founding_bug_hunter', chat_flair: 'gold'
    };
    const result = await profile.saveProfileColumns('user-1', patch);
    assert.equal(result.error, null);
    assert.equal(awardXpCalls, 0); // The RPC creates the row itself.
    localStorage.clear(); // A new local cache must hydrate from the database.
    const loaded = await profile.loadProfileProgress('user-1');
    assert.equal(loaded.nameAuraEnabled, true);
    assert.equal(loaded.nameAuraColor, '#FF00AA');
    assert.equal(loaded.nameFont, 'Mono');
    assert.equal(loaded.activeIcon, 'spark');
    assert.equal(loaded.activeBadge, 'founding_bug_hunter');
    assert.equal(loaded.chatFlair, 'gold');
    // Unequipping writes an explicit null through the same path.
    await profile.saveProfileColumns('user-1', { active_icon: null, chat_flair: null });
    const cleared = await profile.loadProfileProgress('user-1');
    assert.equal(cleared.activeIcon, null);
    assert.equal(cleared.chatFlair, null);
    assert.equal(cleared.nameAuraEnabled, true); // Untouched cosmetics survive.
  } finally {
    delete globalThis.__testProfileDb;
    restoreStorage();
  }
});

test('cosmetics still persist when the RPC is not deployed (direct update fallback)', async () => {
  const restoreStorage = installStorage();
  let row = { id: 'user-1', xp: 0, level: 1, hype_points: 0 };
  globalThis.__testProfileDb = {
    from: () => ({
      update: patch => ({ eq: () => ({ select: async () => {
        Object.assign(row, patch);
        return { data: [{ id: row.id }], error: null };
      } }) }),
      upsert: values => ({ select: async () => {
        row = { ...row, ...values };
        return { data: [{ id: row.id }], error: null };
      } }),
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) })
    }),
    rpc: async name => {
      if (name === 'update_own_profile_cosmetics') {
        return { data: null, error: { code: 'PGRST202', message: 'function not found' } };
      }
      return { data: [{ xp: 0, level: 1, hype_points: 0, level_before: 1, granted: 0 }], error: null };
    }
  };
  try {
    const profile = await import(code);
    const result = await profile.saveProfileColumns('user-1', {
      name_aura_enabled: true, name_aura_color: '#FF00AA', active_icon: 'spark'
    });
    assert.equal(result.error, null);
    localStorage.clear();
    const loaded = await profile.loadProfileProgress('user-1');
    assert.equal(loaded.nameAuraEnabled, true);
    assert.equal(loaded.nameAuraColor, '#FF00AA');
    assert.equal(loaded.activeIcon, 'spark');
  } finally {
    delete globalThis.__testProfileDb;
    restoreStorage();
  }
});

test('a silently empty update is reported as an error instead of fake success', async () => {
  const restoreStorage = installStorage();
  globalThis.__testProfileDb = {
    from: () => ({
      // RLS silently filters every row: update "succeeds" with zero rows.
      update: () => ({ eq: () => ({ select: async () => ({ data: [], error: null }) }) }),
      upsert: () => ({ select: async () => ({ data: [], error: null }) }),
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) })
    }),
    rpc: async name => {
      if (name === 'update_own_profile_cosmetics') {
        return { data: null, error: { code: 'PGRST202', message: 'function not found' } };
      }
      return { data: [{ xp: 0, level: 1, hype_points: 0, level_before: 1, granted: 0 }], error: null };
    }
  };
  try {
    const profile = await import(code);
    const result = await profile.saveProfileColumns('user-1', { active_icon: 'spark' });
    assert.ok(result.error, 'expected an error when no row can be written');
  } finally {
    delete globalThis.__testProfileDb;
    restoreStorage();
  }
});

// ---------------------------------------------------------------------------
// VIP name-glow entitlement: verified server-side, never from localStorage
// ---------------------------------------------------------------------------

const VIP_REWARD_ID = 'aaaaaaaa-0000-0000-0000-000000000001';

test('legacy aura uses the stored glow when the new flag is null', async () => {
  const restoreStorage = installStorage();
  globalThis.__testProfileDb = {
    from: table => table === 'profiles'
      ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({
        data: { id: 'user-1', xp: 0, level: 1, name_glow: true, name_aura_enabled: null }, error: null
      }) }) }) }
      : { select: () => ({ eq: async () => ({ data: [], error: null }) }) }
  };
  try {
    const profile = await import(code);
    const loaded = await profile.loadProfileProgress('user-1');
    assert.equal(loaded.nameAuraEnabled, true);
  } finally {
    delete globalThis.__testProfileDb;
    restoreStorage();
  }
});

test('a rejected or unconfirmed RPC never falls through to a direct cosmetic write', async () => {
  let directWrites = 0;
  globalThis.__testProfileDb = {
    rpc: async () => ({ data: null, error: { code: '42501', message: 'denied' } }),
    from: () => { directWrites++; throw new Error('unexpected direct write'); }
  };
  try {
    const profile = await import(code);
    assert.equal((await profile.saveProfileColumns('user-1', { name_font: 'Mono' })).error.code, '42501');
    globalThis.__testProfileDb.rpc = async () => ({ data: null, error: null });
    assert.ok((await profile.saveProfileColumns('user-1', { name_font: 'Mono' })).error);
    assert.equal(directWrites, 0);
  } finally {
    delete globalThis.__testProfileDb;
  }
});

function vipDb({ owned = true } = {}) {
  const state = { row: { id: 'user-1', xp: 0, level: 1, hype_points: 0, name_aura_enabled: false } };
  return {
    state,
    from(table) {
      if (table === 'user_rewards') {
        return { select: () => ({ eq: async () => ({
          data: owned ? [{ reward_id: VIP_REWARD_ID, catalog_id: VIP_REWARD_ID }] : [],
          error: null
        }) }) };
      }
      if (table === 'rewards_catalog') {
        return { select: () => ({ in: async () => ({
          data: [{ id: VIP_REWARD_ID, category: 'chat_perk', metadata: { effect: 'name_glow', effect_value: 'vip' } }],
          error: null
        }) }) };
      }
      // profiles
      return {
        update: patch => ({ eq: () => ({ select: async () => {
          Object.assign(state.row, patch);
          return { data: [{ id: state.row.id }], error: null };
        } }) }),
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.row, error: null }) }) })
      };
    },
    rpc: async (name, args) => {
      if (name === 'update_own_profile_cosmetics') {
        Object.assign(state.row, args?.p_patch || {});
        return { data: { ok: true }, error: null };
      }
      return { data: [{ xp: 0, level: 1, hype_points: 0, level_before: 1, granted: 0 }], error: null };
    }
  };
}

test('VIP owner below L5 loads nameGlowEntitled from Supabase', async () => {
  const restoreStorage = installStorage();
  globalThis.__testProfileDb = vipDb({ owned: true });
  try {
    const profile = await import(code);
    const loaded = await profile.loadProfileProgress('user-1');
    assert.equal(loaded.level, 1);
    assert.equal(loaded.nameGlowEntitled, true);
  } finally {
    delete globalThis.__testProfileDb;
    restoreStorage();
  }
});

test('non-owner gets nameGlowEntitled=false even if localStorage claims it', async () => {
  const restoreStorage = installStorage();
  const db = vipDb({ owned: false });
  globalThis.__testProfileDb = db;
  try {
    const profile = await import(code);
    // Forge the cache: entitlement must NOT survive from localStorage.
    profile.saveProfileProgress({ ...profile.getProfileProgress(), nameGlowEntitled: true });
    assert.equal(profile.getProfileProgress().nameGlowEntitled, false, 'cache must not prove ownership');
    const loaded = await profile.loadProfileProgress('user-1');
    assert.equal(loaded.nameGlowEntitled, false);
  } finally {
    delete globalThis.__testProfileDb;
    restoreStorage();
  }
});

test('VIP aura toggle off/on persists across reloads for the owner', async () => {
  const restoreStorage = installStorage();
  const db = vipDb({ owned: true });
  globalThis.__testProfileDb = db;
  try {
    const profile = await import(code);
    // "Restart": clear the in-memory/local cache, reload from the db.
    localStorage.clear();
    let loaded = await profile.loadProfileProgress('user-1');
    assert.equal(loaded.nameAuraEnabled, false);
    assert.equal(loaded.nameGlowEntitled, true);

    // Toggle on -> save -> simulated restart -> still on.
    await profile.saveProfileColumns('user-1', { name_aura_enabled: true, name_aura_color: '#06B6D4' });
    localStorage.clear();
    loaded = await profile.loadProfileProgress('user-1');
    assert.equal(loaded.nameAuraEnabled, true);
    assert.equal(loaded.nameGlowEntitled, true);

    // Toggle off -> save -> restart -> off; entitlement survives for re-enable.
    await profile.saveProfileColumns('user-1', { name_aura_enabled: false });
    localStorage.clear();
    loaded = await profile.loadProfileProgress('user-1');
    assert.equal(loaded.nameAuraEnabled, false);
    assert.equal(loaded.nameGlowEntitled, true);
  } finally {
    delete globalThis.__testProfileDb;
    restoreStorage();
  }
});
