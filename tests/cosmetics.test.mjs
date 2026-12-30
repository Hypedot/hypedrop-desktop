import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

test('cosmetics survive a profile reload and missing-row initialization', async () => {
  const bundle = await build({
    entryPoints: ['src/renderer/src/lib/profileProgress.ts'],
    bundle: true, write: false, platform: 'node', format: 'esm',
    plugins: [{
      name: 'mock-profile-database',
      setup(plugin) {
        plugin.onResolve({ filter: /^\.\/supabase$/ }, () => ({ path: 'mock-db', namespace: 'test' }));
        plugin.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
          contents: 'export const supabase = globalThis.__testProfileDb;'
        }));
      }
    }]
  });
  let row = null;
  let initializations = 0;
  const storage = new Map();
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value)
  } });
  globalThis.__testProfileDb = {
    from: () => ({
      update: patch => ({ eq: () => ({ select: async () => {
        if (!row) return { data: [], error: null };
        Object.assign(row, patch);
        return { data: [{ id: row.id }], error: null };
      } }) }),
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) })
    }),
    rpc: async () => {
      initializations++;
      row = { id: 'user-1', xp: 0, level: 1, hype_points: 0 };
      return { error: null };
    }
  };
  try {
    const code = Buffer.from(bundle.outputFiles[0].text).toString('base64');
    const profile = await import('data:text/javascript;base64,' + code);
    const result = await profile.saveProfileColumns('user-1', {
      name_aura_enabled: true, name_aura_color: '#FF00AA', name_font: 'Mono', active_icon: 'spark'
    });
    assert.equal(result.error, null);
    assert.equal(initializations, 1);
    storage.clear(); // A new local cache must hydrate from the database.
    const loaded = await profile.loadProfileProgress('user-1');
    assert.equal(loaded.nameAuraEnabled, true);
    assert.equal(loaded.nameAuraColor, '#FF00AA');
    assert.equal(loaded.nameFont, 'Mono');
    assert.equal(loaded.activeIcon, 'spark');
    await profile.saveProfileColumns('user-1', { active_icon: null });
    assert.equal(initializations, 1);
    assert.equal((await profile.loadProfileProgress('user-1')).activeIcon, null);
  } finally {
    delete globalThis.__testProfileDb;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  }
});
