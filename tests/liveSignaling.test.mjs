import test from 'node:test';
import assert from 'node:assert/strict';
import { createSignalQueue, openHostSignaling, openViewerSignaling } from '../src/renderer/src/lib/liveSignaling.ts';

const settle = (ms = 10) => new Promise(resolve => setTimeout(resolve, ms));

/** A server with one streamer. Knows who has a session, and delivers signals like the SQL functions do. */
function fakeServer() {
  const channels = [], server = { sessions: new Set(), calls: [], refuse: null };
  server.client = userId => {
    const db = {
      realtime: { setAuth: async () => {} },
      channel(topic, options) {
        const channel = { topic, options, handlers: {}, on(type, _filter, run) { channel.handlers[type] = run; return channel; }, subscribe(run) { channel.status = run; run?.('SUBSCRIBED'); return channel; } };
        channels.push(channel);
        return channel;
      },
      removeChannel: async channel => { channels.splice(channels.indexOf(channel), 1); },
      from: () => ({ select: () => ({ eq: async () => ({ data: [...server.sessions].map(user_id => ({ user_id })), error: null }) }) }),
      async rpc(name, args) {
        server.calls.push(name);
        if (server.refuse) return { error: { code: 'P0001', message: server.refuse } };
        const send = name === 'send_live_signal';
        const topic = send ? `live-inbox-${args.p_streamer_id}` : `live-peer-${userId}-${args.p_viewer}`;
        const payload = { signals: args.p_signals, ...(send && { from: `${userId ?? 'guest'}_${args.p_client_id}` }) };
        channels.filter(channel => channel.topic === topic).forEach(channel => channel.handlers.broadcast({ payload }));
        return { error: null };
      }
    };
    return db;
  };
  server.end = user => { server.sessions.delete(user); channels.forEach(channel => channel.handlers.postgres_changes?.({})); };
  server.channels = channels;
  return server;
}

test('viewer and streamer reach each other over private channels', async () => {
  const server = fakeServer(), heard = [], refused = [];
  const host = openHostSignaling(server.client('host'), 'host', { onSignal: (from, signal) => { heard.push([from, signal.type]); host.send(from, { type: 'answer' }); }, onEnded() {}, onProblem() {} });
  const viewers = ['one', undefined].map(userId => {
    const viewer = openViewerSignaling(server.client(userId), { streamerId: 'host', userId, clientId: 'v-1', onReady: () => viewer.send({ type: 'offer' }), onSignal: signal => heard.push([userId, signal.type]), onRefused: reason => refused.push(reason) });
    return viewer;
  });
  await settle();
  assert.deepEqual(heard.map(String).sort(), ['guest_v-1,offer', 'one,answer', 'one_v-1,offer', ',answer'].sort());
  assert.ok(server.channels.every(channel => channel.options.config.private));
  await viewers[0].close();
  assert.deepEqual(heard.at(-1), ['one_v-1', 'bye']);
  await viewers[1].close();
  await host.close();
  assert.equal(server.channels.length, 0);
  assert.deepEqual(refused, []);
});

test('signals keep their order while calls overlap, and are sent together', async () => {
  const batches = [];
  const queue = createSignalQueue(async signals => { await settle(5); batches.push(signals.map(signal => signal.n)); return { error: null }; }, assert.fail);
  for (let n = 0; n < 6; n++) queue.push({ type: 'ice', n });
  await settle(40);
  assert.deepEqual(batches.flat(), [0, 1, 2, 3, 4, 5]);
  assert.ok(batches.length <= 2);
});

test('a lost request is repeated, a refusal is not', async () => {
  let calls = 0, reasons = [];
  createSignalQueue(async () => { if (++calls < 3) throw new Error('offline'); return { error: null }; }, reason => reasons.push(reason), 1).push({ type: 'offer' });
  await settle(200); // Windows counts time in steps of up to 16 ms.
  assert.equal(calls, 3);
  assert.deepEqual(reasons, []);
  calls = 0;
  const queue = createSignalQueue(async () => { calls++; return { error: { code: 'P0001', message: 'You cannot watch this stream' } }; }, reason => reasons.push(reason), 1);
  queue.push({ type: 'offer' }); await settle();
  queue.push({ type: 'ice' }); await settle();
  assert.equal(calls, 1);
  assert.deepEqual(reasons, ['You cannot watch this stream']);
});

test('the streamer cuts exactly the connections of viewers without a session', async () => {
  const server = fakeServer();
  ['kicked', 'stays'].forEach(user => server.sessions.add(user));
  let peers = ['kicked_pc', 'kicked_phone', 'stays_pc', 'guest_x'];
  const host = openHostSignaling(server.client('host'), 'host', { onSignal() {}, onEnded: isEnded => { peers = peers.filter(from => !isEnded(from)); }, onProblem() {} });
  await settle();
  server.end('kicked'); await settle();
  assert.deepEqual(peers, ['stays_pc', 'guest_x']);
  await host.close();
});

test('a broken signal does not stop the ones after it', async () => {
  const server = fakeServer(), seen = [];
  const host = openHostSignaling(server.client('host'), 'host', { onSignal(_from, signal) { if (signal.type === 'bad') throw new Error('bad'); seen.push(signal.type); }, onEnded() {}, onProblem() {} });
  await settle();
  const warn = console.warn; console.warn = () => {};
  const inbox = server.channels[0].handlers.broadcast;
  inbox({ payload: null }); inbox({ payload: { signals: 'x' } });
  inbox({ payload: { from: 'a_b', signals: [null, { type: 'bad' }, { type: 'offer' }] } });
  await settle(); console.warn = warn;
  assert.deepEqual(seen, ['offer']);
  await host.close();
});

test('a refused channel tells a guest to sign in', async () => {
  const server = fakeServer(), reasons = [];
  openViewerSignaling(server.client(), { streamerId: 'host', clientId: 'v', onReady() {}, onSignal() {}, onRefused: reason => reasons.push(reason) });
  await settle();
  server.channels[0].status('CHANNEL_ERROR', new Error('Unauthorized: You do not have permissions to read from this Channel topic'));
  assert.deepEqual(reasons, ['Sign in to watch this stream.']);
});
