// Runs the app's own go-live and watch actions with stand-ins for the camera, the microphone and the database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const PASSWORD = 'do-not-send-me';
const stand = {
  liveChat: 'export const openLiveChat = () => ({ async close() {} });',
  LiveChat: 'export default () => null;',
  supabase: 'export const supabase = globalThis.__liveDb;',
  username: 'export const ensureUsername = async () => "tester";',
  desktopCapture: 'export const captureDesktop = async () => { globalThis.__liveLog.push(["capture"]); throw new Error("no screen in this test"); };',
  liveAudio: 'export const requestMicrophone = async () => null; export const hasAudibleLiveAudioPath = () => true; export const waitForAudibleTrack = async () => true; export const createLiveMixer = stream => ({ stream, async ready() {}, close() {}, stop() {} });',
  liveSignaling: `const quiet = () => ({ send() {}, async close() {} });
    export const openHostSignaling = quiet, openViewerSignaling = quiet;
    export const liveRoom = () => { const room = { on: () => room, subscribe: () => room, send: async () => {} }; return room; };`
};

const log = [];
globalThis.__liveLog = log;
const answer = { data: null, error: null };
const table = name => {
  const query = new Proxy({}, {
    get: (_, method) => method === 'then' ? undefined : (...args) => {
      log.push([`${name}.${method}`, ...args]);
      return method === 'eq' || method === 'upsert' ? Promise.resolve(answer) : query;
    }
  });
  return query;
};
globalThis.__liveDb = {
  realtime: { setAuth: async () => {} },
  from: table,
  rpc: async (name, args) => { log.push([`rpc.${name}`, args]); return { data: true, error: null }; },
  channel() { const channel = { on: () => channel, subscribe: () => channel, send: async () => {} }; return channel; },
  removeChannel: async () => {}
};

const bundle = await build({
  stdin: {
    contents: `
      export { createLiveStudioActions } from './liveStudioActions';
      export { publicStreamsOnly, PRIVATE_STREAMS_OFF, PRIVATE_WATCH_OFF } from './lib/liveAudience';
      import LiveSetup from './components/LiveSetup';
      import { createElement } from 'react';
      import { renderToStaticMarkup } from 'react-dom/server.browser';
      export const showSetup = ctx => renderToStaticMarkup(createElement(LiveSetup, { ctx, watchLink: '', wide: true }));`,
    resolveDir: 'src/renderer/src', loader: 'ts'
  },
  bundle: true, write: false, platform: 'browser', format: 'esm', jsx: 'automatic', logLevel: 'silent',
  loader: { '.png': 'empty', '.svg': 'empty', '.mp3': 'empty', '.css': 'empty' },
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}' },
  plugins: [{
    name: 'stand-ins',
    setup(plugin) {
      plugin.onResolve({ filter: /\/(supabase|username|desktopCapture|liveAudio|liveSignaling|liveChat|LiveChat)$/ }, args => ({ path: args.path.split('/').pop(), namespace: 'stand-in' }));
      plugin.onLoad({ filter: /.*/, namespace: 'stand-in' }, args => ({ contents: stand[args.path] }));
    }
  }]
});

class FakeStream { getTracks() { return []; } getVideoTracks() { return []; } getAudioTracks() { return []; } }
globalThis.window ??= Object.assign(new EventTarget(), { setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, electronAPI: {} });
globalThis.document ??= { createElement: () => ({ getContext: () => null, captureStream: () => new FakeStream() }) };
globalThis.MediaStream ??= FakeStream;
async function loadBundle() {
  const dir = mkdtempSync(join(tmpdir(), 'live-audience-'));
  const file = join(dir, 'live.mjs');
  writeFileSync(file, bundle.outputFiles[0].text);
  try { return await import(pathToFileURL(file)); } finally { rmSync(dir, { recursive: true, force: true }); }
}
const { createLiveStudioActions, publicStreamsOnly, showSetup, PRIVATE_STREAMS_OFF, PRIVATE_WATCH_OFF } = await loadBundle();

/** The app's state, with a stand-in for everything a test does not name. */
function setup(state = {}) {
  log.length = 0;
  const calls = {}, refs = { liveSwapQueueRef: { current: { invalidate() {}, reset() {} } }, latestRef: { current: { allowViewerLinks: false } }, liveRecordingSessionRef: { current: { invalidate() {}, begin: () => 1, isCurrent: () => false } }, liveChunkQueueRef: { current: Promise.resolve() } };
  const values = {
    session: { user: { id: 'user-1' } }, isGuest: false, isBroadcasting: false, isStartingStream: false, isPro: false,
    streamMode: 'watch_together', watchSourceMode: 'link', streamQuality: '720p', liveTitle: 'Title', liveGame: 'Game',
    watchQueue: [], allowViewerLinks: false, audioSettings: {}, livePrivacy: 'public', livePassword: '',
    privateWatchPassword: '', pendingPrivateStream: null, watchingStream: null,
    truncateError: error => String(error?.message ?? error), ...state
  };
  const getContext = () => new Proxy({ ...values }, {
    get(target, name) {
      if (name in target) return target[name];
      if (String(name).endsWith('Ref')) return refs[name] ??= { current: /Peers/.test(name) ? new Map() : /Viewers/.test(name) ? new Set() : null };
      return (...args) => { (calls[name] ??= []).push(args[0]); };
    }
  });
  return { getContext, calls };
}
const guarded = getContext => publicStreamsOnly(getContext, createLiveStudioActions);
const savedStreams = () => log.filter(([name]) => name === 'live_streams.upsert').map(([, row]) => row);
const nothingSent = () => assert.deepEqual(log, [], 'nothing is captured and nothing reaches the database');

test('a private stream cannot be started, with or without a password', async () => {
  for (const livePassword of [PASSWORD, '']) {
    const { getContext, calls } = setup({ livePrivacy: 'private', livePassword });
    await guarded(getContext).startBroadcast();
    nothingSent();
    assert.deepEqual(calls.setErrorBanner, [PRIVATE_STREAMS_OFF]);
    assert.equal(calls.setIsStartingStream, undefined);
    assert.equal(calls.setIsBroadcasting, undefined);
  }
});

test('a public stream still starts, and a leftover password is not submitted', async () => {
  const { getContext, calls } = setup({ livePassword: PASSWORD });
  await guarded(getContext).startBroadcast();
  const rows = savedStreams();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].is_live, true);
  assert.equal(rows[0].is_private, false);
  assert.equal(rows[0].stream_password, null);
  assert.ok(calls.setIsBroadcasting.includes(true));
  assert.doesNotMatch(JSON.stringify(log), new RegExp(PASSWORD));
});

test('a password for watching is never submitted', async () => {
  const stream = { user_id: 'host', username: 'host', is_private: true };
  const { getContext, calls } = setup({ pendingPrivateStream: stream, privateWatchPassword: PASSWORD });
  const live = guarded(getContext);
  await live.unlockPrivateStream();
  await live.watchStream(stream);
  await live.watchStream({ ...stream, is_private: false, joinPassword: PASSWORD });
  nothingSent();
  assert.deepEqual(calls.setErrorBanner, [PRIVATE_WATCH_OFF, PRIVATE_WATCH_OFF, PRIVATE_WATCH_OFF]);
  assert.deepEqual(calls.setPendingPrivateStream, [null], 'the password window closes and does not open again');
});

test('the actions behind the guard never receive a password', () => {
  const { getContext } = setup({ livePrivacy: 'private', livePassword: PASSWORD, privateWatchPassword: PASSWORD });
  let inner;
  publicStreamsOnly(getContext, context => { inner = context(); return {}; });
  assert.equal(inner.livePassword, '');
  assert.equal(inner.privateWatchPassword, '');
});

test('without the guard the same check does find the password, so these tests can fail', async () => {
  const { getContext } = setup({ livePrivacy: 'private', livePassword: PASSWORD });
  await createLiveStudioActions(getContext).startBroadcast();
  assert.match(JSON.stringify(log), new RegExp(PASSWORD));
});

test('the app uses the guarded actions', () => {
  const app = readFileSync('src/renderer/src/App.tsx', 'utf8');
  assert.match(app, /publicStreamsOnly\(getContext, createLiveStudioActions\)/);
  assert.doesNotMatch(app, /createLiveStudioActions\(getContext\)/);
});

test('the go-live form offers no private choice and no password field', () => {
  const html = showSetup({
    liveTitle: '', liveGame: '', sources: [], streamMode: 'stream', streamQuality: '720p', livePrivacy: 'private', livePassword: PASSWORD, session: { user: {} }
  });
  assert.match(html, /Go live/);
  assert.doesNotMatch(html, /password|private/i);
});
