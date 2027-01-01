/** Connects viewers with a streamer. The server checks and signs every signal, see 20261231210000_live_room_private.sql. */
export type Signal = { type: string; [key: string]: any };
type Refused = (reason: string) => void;

const RETRIES = 3;
/** Raised by our own database functions: trying again would get the same answer. */
const isRefusal = (error: any) => error.code === 'P0001' || error.code === 'PGRST202';

/** Sends signals one after the other. What arrives meanwhile goes together in the next call, so the order never changes. */
export function createSignalQueue(send: (signals: Signal[]) => PromiseLike<{ error: any }>, onRefused: Refused, retryMs = 500) {
  let waiting: Signal[] = [];
  let running: Promise<void> | null = null;
  let closed = false;

  async function run() {
    while (waiting.length && !closed) {
      const batch = waiting.splice(0, 50);
      for (let attempt = 1; !closed; attempt++) {
        let error: any;
        try { ({ error } = await send(batch)); } catch (err) { error = err; }
        if (!error) break;
        if (isRefusal(error) || attempt === RETRIES) {
          closed = true;
          waiting = [];
          onRefused(error.code === 'P0001' ? error.message : 'The connection to this stream failed.');
          return;
        }
        await new Promise(resolve => setTimeout(resolve, retryMs * attempt));
      }
    }
  }
  return {
    push(signal: Signal) {
      if (closed) return;
      waiting.push(signal);
      running ??= run().finally(() => { running = null; });
    },
    close() { closed = true; waiting = []; }
  };
}

/** Handles signals strictly in order: a candidate must not overtake the offer it belongs to. */
function inOrder(handle: (from: string, signal: Signal) => unknown) {
  let last: Promise<unknown> = Promise.resolve();
  return ({ payload }: any) => {
    if (!Array.isArray(payload?.signals)) return;
    for (const signal of payload.signals) {
      if (typeof signal?.type !== 'string') continue;
      last = last.then(() => handle(String(payload.from ?? ''), signal))
        .catch(err => console.warn('[Live] Signal could not be handled:', err));
    }
  };
}

/** The room of a stream: the streamer writes, viewers read. */
export const liveRoom = (db: any, streamerId: string) => db.channel(`live-room-${streamerId}`, { config: { private: true } });

type HostOptions = {
  onSignal: (from: string, signal: Signal) => unknown;
  /** The account behind these connections may no longer watch. */
  onEnded: (isEnded: (from: string) => boolean) => void;
  onProblem: Refused;
};

export function openHostSignaling(db: any, hostId: string, { onSignal, onEnded, onProblem }: HostOptions) {
  const queues = new Map<string, ReturnType<typeof createSignalQueue>>();
  let closed = false;
  let warned = false;

  // Looks at the sessions that are left instead of trusting one event: a viewer may have joined again already,
  // and a deletion during a lost connection is never delivered.
  async function endLostSessions() {
    const { data, error } = await db.from('live_viewer_sessions').select('user_id').eq('streamer_id', hostId);
    if (error || closed) return;
    const left = new Set(data.map((row: any) => row.user_id));
    onEnded(from => !from.startsWith('guest_') && !left.has(from.split('_')[0]));
  }
  const channel = db.channel(`live-inbox-${hostId}`, { config: { private: true } })
    .on('broadcast', { event: 'signal' }, inOrder((from, signal) => closed ? undefined : onSignal(from, signal)))
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'live_viewer_sessions', filter: `streamer_id=eq.${hostId}` }, () => void endLostSessions())
    .on('system', {}, (message: any) => {
      if (message?.extension === 'postgres_changes' && message.status === 'ok') void endLostSessions();
    });
  void Promise.resolve(db.realtime.setAuth()).then(() => {
    if (!closed) channel.subscribe((status: string) => {
      if (closed || warned || (status !== 'CHANNEL_ERROR' && status !== 'TIMED_OUT')) return;
      warned = true;
      onProblem('Viewers cannot connect to your stream right now. Bragbolt keeps trying.');
    });
  });

  return {
    send(to: string, signal: Signal) {
      let queue = queues.get(to);
      if (!queue) {
        queue = createSignalQueue(signals => db.rpc('reply_live_signal', { p_viewer: to, p_signals: signals }),
          reason => { queues.delete(to); console.warn('[Live] A viewer could not be answered:', reason); });
        queues.set(to, queue);
      }
      queue.push(signal);
    },
    close() {
      closed = true;
      queues.forEach(queue => queue.close());
      return db.removeChannel(channel);
    }
  };
}

type ViewerOptions = {
  streamerId: string;
  userId?: string;
  clientId: string;
  /** The streamer can answer now. Called again after a lost connection. */
  onReady: () => void;
  onSignal: (signal: Signal) => unknown;
  onRefused: Refused;
};

export function openViewerSignaling(db: any, { streamerId, userId, clientId, onReady, onSignal, onRefused }: ViewerOptions) {
  let closed = false;
  const refuse: Refused = reason => { if (!closed) onRefused(reason); };
  const send = (signals: Signal[]) => db.rpc('send_live_signal', { p_streamer_id: streamerId, p_client_id: clientId, p_signals: signals });
  const queue = createSignalQueue(send, refuse);
  const channel = db.channel(`live-peer-${streamerId}-${userId ?? 'guest'}_${clientId}`, { config: { private: true } })
    .on('broadcast', { event: 'signal' }, inOrder((_from, signal) => closed ? undefined : onSignal(signal)));
  void Promise.resolve(db.realtime.setAuth()).then(() => {
    if (!closed) channel.subscribe((status: string, error?: Error) => {
      if (closed) return;
      if (status === 'SUBSCRIBED') onReady();
      else if (status === 'CHANNEL_ERROR' && /unauthori[sz]ed/i.test(error?.message ?? '')) {
        refuse(userId ? 'You cannot watch this stream.' : 'Sign in to watch this stream.');
      }
    });
  });

  return {
    send: queue.push,
    /** Says goodbye so the streamer does not report a lost connection. */
    async close() {
      closed = true;
      queue.close();
      await Promise.race([Promise.resolve(send([{ type: 'bye' }])).catch(() => {}), new Promise(resolve => setTimeout(resolve, 1000))]);
      await db.removeChannel(channel);
    }
  };
}
