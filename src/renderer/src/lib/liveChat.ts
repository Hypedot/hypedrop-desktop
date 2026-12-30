const SHOWN = 50;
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
  const add = (rows: any[]) => {
    rows.forEach(row => { if (row.removed) removed.add(row.id); });
    if (!closed) setMessages(messages => mergeChat(messages, rows.map(row => removed.has(row.id) ? { ...row, removed: true } : row)));
  };
  const load = async () => {
    const { data } = await db.from('live_chat_messages').select('id,user_id,username,text,created_at,look,removed')
      .eq('streamer_id', streamerId).order('id', { ascending: false }).limit(SHOWN);
    if (data) add(data);
  };
  const rows = { schema: 'public', table: 'live_chat_messages', filter: `streamer_id=eq.${streamerId}` };
  const channel = db.channel(`live-chat-${streamerId}`)
    .on('postgres_changes', { event: 'INSERT', ...rows }, ({ new: row }: any) => {
      if (closed) return;
      add([row]);
      onNew?.(row);
    })
    .on('postgres_changes', { event: 'UPDATE', ...rows }, ({ new: row }: any) => add([row]))
    // Also after a lost connection, to catch up on what was missed.
    .on('system', {}, (message: any) => {
      if (message?.extension === 'postgres_changes' && message.status === 'ok') void load();
    });
  void Promise.resolve(db.realtime.setAuth()).then(() => { if (!closed) channel.subscribe(); });

  return {
     async send(text: string) {
       const { data, error } = await db.rpc('send_live_chat', { p_streamer_id: streamerId, p_text: text });
       if (error) throw new Error(error.message || 'The server did not answer');
       if (data) add(Array.isArray(data) ? data : [data]);
     },
    close() {
      closed = true;
      return db.removeChannel(channel);
    }
  };
}
