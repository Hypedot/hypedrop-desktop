import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveRecordingSession } from '../src/renderer/src/lib/liveRecordingSession.ts';

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

test('open returns the temp path while the session is current', async () => {
  const session = new LiveRecordingSession();
  const api = { start: async () => '/tmp/live-1.webm', discard: async () => ({ success: true }) };
  assert.equal(await session.open(api, 'stream'), '/tmp/live-1.webm');
});

test('invalidate during a delayed start aborts and discards the temp file', async () => {
  const session = new LiveRecordingSession();
  const pending = deferred();
  const discarded = [];
  const api = {
    start: () => pending.promise,
    discard: async path => { discarded.push(path); return { success: true }; }
  };
  const opening = session.open(api, 'stream');
  // endBroadcast lands while live-recording:start is still in flight.
  session.invalidate();
  pending.resolve('/tmp/live-2.webm');
  assert.equal(await opening, null);
  assert.deepEqual(discarded, ['/tmp/live-2.webm']);
});

test('invalidate only aborts in-flight opens; the next broadcast opens normally', async () => {
  const session = new LiveRecordingSession();
  session.invalidate();
  const api = { start: async () => '/tmp/late.webm', discard: async () => ({ success: true }) };
  // A start that was already in flight when invalidate ran still resolves
  // stale; a NEW open after invalidate is a new broadcast and is allowed.
  assert.equal(await session.open(api, 'stream'), '/tmp/late.webm');
});

test('a stale open cannot discard a newer broadcast\'s temp file', async () => {
  const session = new LiveRecordingSession();
  const first = deferred();
  const discarded = [];
  const api = {
    start: title => title === 'first' ? first.promise : Promise.resolve('/tmp/second.webm'),
    discard: async path => { discarded.push(path); }
  };
  const stale = session.open(api, 'first');
  session.invalidate();               // broadcast 1 ends
  const fresh = session.open(api, 'second'); // broadcast 2 starts
  first.resolve('/tmp/first.webm');   // the OLD start resolves late
  assert.equal(await stale, null);
  assert.equal(await fresh, '/tmp/second.webm');
  // The renderer asks main to discard '/tmp/first.webm'; main rejects it
  // because its current temp path is already the second file - the discard
  // payload is still correct (first.webm), never second.webm.
  assert.deepEqual(discarded, ['/tmp/first.webm']);
});

test('discard failure does not break the abort path', async () => {
  const session = new LiveRecordingSession();
  const pending = deferred();
  const api = {
    start: () => pending.promise,
    discard: async () => { throw new Error('ipc gone'); }
  };
  const opening = session.open(api, 'stream');
  session.invalidate();
  pending.resolve('/tmp/x.webm');
  assert.equal(await opening, null);
});
