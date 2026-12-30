import test from 'node:test';
import assert from 'node:assert/strict';
import { parseByteRange } from '../src/main/byteRange.ts';
import { fileUrl } from '../src/renderer/src/lib/fileUrl.ts';
import { isChatMessage, chatFlairStyle } from '../src/renderer/src/lib/chatPresentation.ts';
import { openCaptureFile } from '../src/renderer/src/lib/captureFile.ts';
import { settingsGroups, settingsItems } from '../src/renderer/src/lib/settingsNavigation.ts';

test('video ranges support seeking, suffixes and invalid requests', () => {
  assert.equal(parseByteRange(null, 100), null);
  assert.deepEqual(parseByteRange('bytes=10-19', 100), { start: 10, end: 19 });
  assert.deepEqual(parseByteRange('bytes=90-', 100), { start: 90, end: 99 });
  assert.deepEqual(parseByteRange('bytes=-12', 100), { start: 88, end: 99 });
  assert.deepEqual(parseByteRange('bytes=90-999', 100), { start: 90, end: 99 });
  for (const value of ['bytes=100-', 'bytes=20-10', 'bytes=-0', 'bytes=0-1,4-5', 'bytes=-']) {
    assert.equal(parseByteRange(value, 100), false);
  }
});

test('clip URLs preserve Windows paths and reserved characters', () => {
  const path = 'C:\\Clips\\100% win #1.mp4';
  const url = new URL(fileUrl(path));
  assert.equal(url.protocol, 'hype-media:');
  assert.equal(url.hostname, 'library');
  assert.equal(url.searchParams.get('path'), path);
});

test('chat rejects malformed and guest messages', () => {
  const message = { user_id: '12345678-1234-1234-1234-123456789abc', username: 'player', text: 'hello' };
  assert.equal(isChatMessage(message), true);
  assert.equal(isChatMessage({ ...message, username: 'Guest' }), false);
  assert.equal(isChatMessage({ ...message, text: 'x'.repeat(241) }), false);
  assert.equal(isChatMessage(null), false);
  assert.equal(chatFlairStyle('gold').color, '#FCD34D');
});

test('settings navigation IDs are unique and flattened consistently', () => {
  const ids = settingsItems.map(item => item.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(settingsItems.length, settingsGroups.reduce((count, group) => count + group.items.length, 0));
});

test('capture writes in order and reports partial recordings after disk errors', async () => {
  const writes = [];
  globalThis.window = { electronAPI: {
    openCaptureFile: async () => 'capture',
    writeCaptureFile: async (_id, bytes) => {
      if (bytes[0] === 2) throw new Error('disk full');
      writes.push(bytes[0]);
    },
    closeCaptureFile: async () => ({ filePath: 'recording.webm' })
  } };
  try {
    const capture = await openCaptureFile();
    capture.write(new Blob([Uint8Array.of(1)]));
    capture.write(new Blob([Uint8Array.of(2)]));
    capture.write(new Blob([Uint8Array.of(3)]));
    assert.deepEqual(await capture.finish(), { filePath: 'recording.webm', incomplete: true });
    assert.deepEqual(writes, [1]);
  } finally {
    delete globalThis.window;
  }
});
