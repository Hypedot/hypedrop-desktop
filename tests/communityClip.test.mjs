import test from 'node:test';
import assert from 'node:assert/strict';
import { clipStoragePath, removeCommunityClip, removePublishedClip } from '../src/renderer/src/lib/communityClip.ts';

const url = 'https://project.supabase.co/storage/v1/object/public/clips/desktop/17.mp4';

function server({ deleted = [{ id: 1 }], sharing = [], removed = [{ name: 'x' }] } = {}) {
  const calls = [];
  const db = {
    from: () => ({
      delete: () => ({ eq: () => ({ select: async () => { calls.push('row'); return { data: deleted, error: null }; } }) }),
      select: () => ({ eq: () => ({ limit: async () => ({ data: sharing, error: null }) }) })
    }),
    storage: { from: () => ({ remove: async paths => { calls.push(paths[0]); return { data: removed, error: null }; } }) }
  };
  return { db, calls };
}

test('the stored video is found from every way a clip can point to it', () => {
  assert.equal(clipStoragePath({ video_url: url }), 'desktop/17.mp4');
  assert.equal(clipStoragePath({ video_url: `${url}?t=1` }), 'desktop/17.mp4');
  assert.equal(clipStoragePath({ file_path: 'desktop/17.mp4' }), 'desktop/17.mp4');
  assert.equal(clipStoragePath({ file_path: url }), 'desktop/17.mp4');
  assert.equal(clipStoragePath({ video_url: 'https://youtu.be/abc' }), null);
  assert.equal(clipStoragePath({}), null);
});

test('removing a clip removes its post and then its video', async () => {
  const { db, calls } = server();
  assert.equal(await removeCommunityClip(db, { id: 1, video_url: url }), true);
  assert.deepEqual(calls, ['row', 'desktop/17.mp4']);
});

test('the video stays when the post could not be removed', async () => {
  const { db, calls } = server({ deleted: [] });
  await assert.rejects(removeCommunityClip(db, { id: 1, video_url: url }), /cannot delete/);
  assert.deepEqual(calls, ['row']);
});

test('a video that another post still shows is kept', async () => {
  const { db, calls } = server({ sharing: [{ id: 2 }] });
  assert.equal(await removeCommunityClip(db, { id: 1, video_url: url }), true);
  assert.deepEqual(calls, ['row']);
});

test('a video the server did not remove is reported', async () => {
  assert.equal(await removeCommunityClip(server({ removed: [] }).db, { id: 1, video_url: url }), false);
});

/** A small table and bucket that behave like the real ones. */
function shop(rows) {
  const files = new Set(rows.map(row => clipStoragePath(row)));
  const match = (key, value) => rows.filter(row => row[key] === value);
  return { files, rows: () => rows, db: {
    from: () => ({
      delete: () => ({ eq: (key, value) => ({ select: async () => { const gone = match(key, value); rows = rows.filter(row => !gone.includes(row)); return { data: gone, error: null }; } }) }),
      select: () => ({ eq: (key, value) => ({ limit: async () => ({ data: match(key, value), error: null }) }) })
    }),
    storage: { from: () => ({ remove: async ([path]) => ({ data: files.delete(path) ? [{ name: path }] : [], error: null }) }) }
  } };
}

test('a player can take their own published clip offline', async () => {
  const { db, files, rows } = shop([{ id: 1, user_id: 'me', video_url: url }, { id: 2, user_id: 'you', video_url: url.replace('17', '18') }]);
  assert.equal(await removePublishedClip(db, url, 'me'), true);
  assert.deepEqual(rows().map(row => row.id), [2]);
  assert.deepEqual([...files], ['desktop/18.mp4']);
});

test('nobody can take down a clip of another account', async () => {
  const { db, files, rows } = shop([{ id: 1, user_id: 'you', video_url: url }]);
  await assert.rejects(removePublishedClip(db, url, 'me'), /another account/);
  assert.equal(rows().length, 1);
  assert.equal(files.size, 1);
});

test('a clip that is gone already is not an error', async () => {
  assert.equal(await removePublishedClip(shop([]).db, url, 'me'), true);
});
