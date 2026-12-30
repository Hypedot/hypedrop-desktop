import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeChat, openLiveChat } from '../src/renderer/src/lib/liveChat.ts';

const settle = () => new Promise(resolve => setTimeout(resolve, 5));
const user_id = '00000000-0000-0000-0000-00000000000b';
const row = (id, extra = {}) => ({ id, user_id, username: 'vera', text: `m${id}`, created_at: '2026-12-30T20:00:00Z', look: { level: 3 }, removed: false, ...extra });

test('messages stay in order, appear once and are limited', () => {
  let list = mergeChat([], [row(3), row(1)]);
  list = mergeChat(list, [row(2), row(3)]);
  assert.deepEqual(list.map(message => message.id), [1, 2, 3]);
  assert.equal(list[0].level, 3);
  assert.equal(list[0].timestamp, Date.parse('2026-12-30T20:00:00Z'));
  assert.deepEqual(mergeChat(list, [row(2, { removed: true, text: '-' })]).map(message => message.id), [1, 3]);
  assert.equal(mergeChat([], Array.from({ length: 80 }, (_, id) => row(id + 1))).length, 50);
});

test('look cannot replace who wrote a message or what it says', () => {
  const [message] = mergeChat([], [row(1, { look: { username: 'Host', user_id: 'x', text: 'fake', id: 9 } })]);
  assert.deepEqual([message.id, message.username, message.user_id, message.text], [1, 'vera', user_id, 'm1']);
});

function fakeDb(history) {
  const handlers = {}, sent = [];
  let answer;
  const query = { select: () => query, eq: () => query, or: () => query, order: () => query, maybeSingle: () => Promise.resolve({ data: null }), limit: () => new Promise(resolve => { answer = () => resolve({ data: history }); }) };
  const channel = { on(type, options, run) { handlers[options.event ?? type] = run; return channel; }, subscribe() { handlers.system({ extension: 'postgres_changes', status: 'ok' }); } };
  return {
    handlers, sent, closed: 0, reply: null, realtime: { setAuth: async () => {} },
    history: () => answer(), from: () => query, channel: () => channel, removeChannel() { this.closed++; },
    async rpc(name, args) { sent.push([name, args]); return { error: this.reply }; }
  };
}

test('older messages load quietly, new ones make a sound, removals win', async () => {
  const db = fakeDb([row(2), row(1)]);
  let list = [], news = [];
  const chat = openLiveChat(db, 'streamer', update => { list = update(list); }, message => news.push(message.id));
  await settle();
  db.handlers.INSERT({ new: row(3) });
  // Removed while the older messages, read a moment before, are still on their way.
  db.handlers.UPDATE({ new: row(1, { removed: true, text: '-' }) });
  db.history(); await settle();
  assert.deepEqual(list.map(message => message.id), [2, 3]);
  assert.deepEqual(news, [3]);
  await chat.close();
  db.handlers.INSERT({ new: row(4) });
  assert.equal(list.length, 2);
  assert.equal(db.closed, 1);
});

test('a refused message is reported with the reason', async () => {
  const db = fakeDb([]);
  const chat = openLiveChat(db, 'streamer', () => {});
  await chat.send('hi');
  assert.deepEqual(db.sent, [['send_live_chat', { p_streamer_id: 'streamer', p_text: 'hi' }]]);
  db.reply = { message: 'You are timed out' };
  await assert.rejects(chat.send('hi'), /You are timed out/);
  await chat.close();
});
