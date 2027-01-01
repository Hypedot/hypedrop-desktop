import test from 'node:test';
import assert from 'node:assert/strict';
import { clipStoragePath, removeCommunityClip } from '../src/renderer/src/lib/communityClip.ts';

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
