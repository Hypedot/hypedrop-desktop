type Access = { ok: true; hasSession: boolean } | { ok: false; reason: string };

/** Asks the server for a viewer session. Kick, ban and timeout work by deleting that session. */
export async function joinStream(db: any, streamerId: string, password?: string): Promise<Access> {
  const { data, error } = await db.rpc('join_live_stream', { p_streamer_id: streamerId, p_password: password ?? null });
  // The database does not have the LIVE security migration yet: watch the way it worked before.
  if (error?.code === 'PGRST202') return { ok: true, hasSession: false };
  if (error) return { ok: false, reason: error.message || 'Could not join this stream.' };
  return data === true ? { ok: true, hasSession: true } : { ok: false, reason: 'This stream has ended or its password changed.' };
}

/** Calls `onRemoved` once when the viewer's session for this stream is deleted. Returns a function that stops watching. */
export function watchForRemoval(db: any, streamerId: string, userId: string, onRemoved: () => void) {
  let done = false;
  const removed = () => {
    if (done) return;
    done = true;
    onRemoved();
  };
  // A deletion during a lost connection is never delivered, so look at the table whenever the connection is (back) up.
  const check = async () => {
    const { data, error } = await db.from('live_viewer_sessions').select('user_id')
      .eq('streamer_id', streamerId).eq('user_id', userId).maybeSingle();
    if (!error && !data) removed();
  };
  const channel = db.channel(`viewer-session-${streamerId}-${userId}`)
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'live_viewer_sessions', filter: `user_id=eq.${userId}` }, ({ old }: any) => {
      // The same account may have a session with another streamer.
      if (old?.streamer_id === streamerId && old?.user_id === userId) removed();
    })
    // Database changes only start to arrive after this message, a little later than SUBSCRIBED.
    .on('system', {}, (message: any) => {
      if (message?.extension === 'postgres_changes' && message.status === 'ok') void check();
    })
    .subscribe();
  return () => {
    done = true;
    void db.removeChannel(channel);
  };
}
