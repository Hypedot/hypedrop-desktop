const SHOWN = 50;
/** How often to ask for new messages while they do not arrive by themselves, and as a safety net when they do. */
const POLL_MS = 2500, POLL_CONNECTED_MS = 20000;
const COLUMNS = 'id,user_id,username,text,created_at,look,removed';
type SetMessages = (update: (messages: any[]) => any[]) => void;

const toMessage = ({ id, user_id, username, text, created_at, look }: any) =>
  ({ ...look, id, user_id, username, text, timestamp: Date.parse(created_at) });

/** Adds new rows, replaces known ones and drops those a moderator removed. Rows may arrive twice and in any order. */
export function mergeChat(messages: any[], rows: any[]) {
  const byId = new Map(messages.map(message => [message.id, message]));
  for (const row of rows) {
    if (row.removed) byId.delete(row.id);
    else byId.set(row.id, toMessage(row));
  }
  return [...byId.values()].sort((a, b) => a.id - b.id).slice(-SHOWN);
}

/** The chat of one stream. `onNew` is called for messages that arrive while it is open, not for older ones. */
export function openLiveChat(db: any, streamerId: string, setMessages: SetMessages, onNew?: (message: any) => void) {
  let closed = false;
  // Removals that arrive before the message itself, for example while older messages are still loading.
  const removed = new Set<number>();
  // Highest message id seen, so the poll only asks for rows it has not merged yet.
  let lastId = 0;
  let connected = false;
  let nextPoll = 0;
  const track = (rows: any[]) => {
    for (const row of rows) if (typeof row?.id === 'number') lastId = Math.max(lastId, row.id);
  };
  const add = (rows: any[]) => {
    track(rows);
    rows.forEach(row => { if (row.removed) removed.add(row.id); });
    if (!closed) setMessages(messages => mergeChat(messages, rows.map(row => removed.has(row.id) ? { ...row, removed: true } : row)));
  };
  const load = async () => {
    const { data } = await db.from('live_chat_messages').select(COLUMNS)
      .eq('streamer_id', streamerId).order('id', { ascending: false }).limit(SHOWN);
    if (data) add(data);
  };
  // Fallback for when postgres_changes is slow or never subscribed: picks up
  // rows newer than the last seen id plus moderator removals, merged by id.
  const poll = async () => {
    const { data } = await db.from('live_chat_messages').select(COLUMNS)
      .eq('streamer_id', streamerId)
      .or(`id.gt.${lastId},removed.eq.true`)
      .order('id', { ascending: false }).limit(SHOWN);
    if (!data || closed) return;
    // Oldest first, and before add() moves lastId on.
    const fresh = lastId ? data.filter((row: any) => row.id > lastId && !row.removed).reverse() : [];
    add(data);
    fresh.forEach((row: any) => onNew?.(row));
  };
  // unref so the poll never keeps a Node test process alive; browsers ignore it.
  const timer: any = setInterval(() => {
    if (closed || Date.now() < nextPoll) return;
    nextPoll = Date.now() + (connected ? POLL_CONNECTED_MS : 0);
    void poll().catch(() => {});
  }, POLL_MS);
  timer.unref?.();
  const rows = { schema: 'public', table: 'live_chat_messages', filter: `streamer_id=eq.${streamerId}` };
  const channel = db.channel(`live-chat-${streamerId}`)
    .on('postgres_changes', { event: 'INSERT', ...rows }, ({ new: row }: any) => {
      if (closed) return;
      // The poll may have been faster.
      const known = row.id <= lastId;
      add([row]);
      if (!known) onNew?.(row);
    })
    .on('postgres_changes', { event: 'UPDATE', ...rows }, ({ new: row }: any) => add([row]))
    // Also after a lost connection, to catch up on what was missed.
    .on('system', {}, (message: any) => {
      if (message?.extension !== 'postgres_changes') return;
      connected = message.status === 'ok';
      if (connected) void load();
    });
  void Promise.resolve(db.realtime.setAuth()).then(() => { if (!closed) channel.subscribe((status: string) => { if (status !== 'SUBSCRIBED') connected = false; }); });
  void load();

  return {
     async send(text: string) {
       const { data, error } = await db.rpc('send_live_chat', { p_streamer_id: streamerId, p_text: text });
       if (error) throw new Error(error.message || 'The server did not answer');
       // The RPC returns only the new id (or the row on older versions). Fetch
       // the stamped row so the sender sees their message immediately even if
       // the realtime delivery is delayed or unavailable.
       if (data && typeof data === 'object') { add(Array.isArray(data) ? data : [data]); return; }
       const id = Number(data);
       if (!id) return;
       const { data: row } = await db.from('live_chat_messages').select(COLUMNS).eq('id', id).maybeSingle();
       if (row) add([row]);
     },
    close() {
      closed = true;
      clearInterval(timer);
      return db.removeChannel(channel);
    }
  };
}
