import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';

// The client is created without a generated schema, so table names are untyped.
const db = supabase as any;

export const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&');

export type FollowState = ReturnType<typeof useFollow>;

const NOT_FOLLOWING = { count: null as number | null, following: false, notify: false };

/** Follower count and the signed-in viewer's follow row for one streamer. */
export function useFollow(username: string | undefined, userId: string | undefined, streamerId?: string) {
  const [state, setState] = useState(NOT_FOLLOWING);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const latestLoad = useRef(0);

  const load = useCallback(async () => {
    const request = ++latestLoad.current;
    if (!username) return;
    const pattern = escapeLike(username);
    const [total, own] = await Promise.all([
      db.from('follows').select('id', { count: 'exact', head: true })
        .or(streamerId
          ? `streamer_id.eq.${streamerId},and(streamer_id.is.null,streamer_username.ilike.${pattern})`
          : `streamer_username.ilike.${pattern}`),
      userId
        ? db.from('follows').select('notify_live').eq('follower_id', userId)
            .or(streamerId
              ? `streamer_id.eq.${streamerId},and(streamer_id.is.null,streamer_username.ilike.${pattern})`
              : `streamer_username.ilike.${pattern}`)
        : Promise.resolve({ data: [] })
    ]);
    if (request !== latestLoad.current) return;
    const rows: any[] = own.data || [];
    setState({
      count: total.error ? null : total.count ?? 0,
      following: rows.length > 0,
      notify: rows.some(row => row.notify_live)
    });
  }, [username, userId, streamerId]);

  useEffect(() => {
    setState(NOT_FOLLOWING);
    setError('');
    void load();
  }, [load]);

  async function save(optimistic: Partial<typeof NOT_FOLLOWING>, write: (pattern: string) => PromiseLike<any>) {
    if (busy || !username || !userId) return;
    setBusy(true);
    setError('');
    setState(current => ({ ...current, ...optimistic }));
    try {
      const { error: writeError } = await write(escapeLike(username));
      // 23505: the row already exists, which is the state the viewer asked for.
      if (writeError && writeError.code !== '23505') throw writeError;
    } catch (err: any) {
      setError(err?.message || 'Could not update follow.');
    } finally {
      await load();
      setBusy(false);
    }
  }

  const step = (delta: number) => (state.count === null ? null : Math.max(0, state.count + delta));

  return {
    ...state,
    busy,
    error,
    toggleFollow: () => state.following
      ? save({ following: false, notify: false, count: step(-1) }, pattern =>
          streamerId
            ? db.from('follows').delete().eq('follower_id', userId).eq('streamer_id', streamerId)
            : db.from('follows').delete().eq('follower_id', userId).ilike('streamer_username', pattern))
      : save({ following: true, count: step(1) }, () =>
          db.from('follows').insert({ follower_id: userId, streamer_id: streamerId, streamer_username: username, notify_live: false })),
    toggleNotify: () => save({ notify: !state.notify }, pattern =>
      (streamerId
        ? db.from('follows').update({ notify_live: !state.notify }).eq('follower_id', userId).eq('streamer_id', streamerId)
        : db.from('follows').update({ notify_live: !state.notify }).eq('follower_id', userId).ilike('streamer_username', pattern)))
  };
}

export async function fetchCreatorClips(username: string, userId: string) {
  // Desktop-published clips carry no user_id, so those are matched on the creator handle.
  const byHandle = /^\w+$/.test(username)
    ? `,and(user_id.is.null,creator_handle.ilike.@${escapeLike(username)})`
    : '';
  const { data, error } = await db.from('clips').select('*')
    .or(`user_id.eq.${userId}${byHandle}`)
    .order('created_at', { ascending: false })
    .limit(24);
  if (error) throw error;
  return (data || []) as any[];
}

/** Calls `onLive` when a streamer the user has the bell on for starts a new broadcast. */
export function watchGoLiveAlerts(userId: string, onLive: (stream: any) => void) {
  // streamer user_id -> start time of the broadcast already seen
  const seen = new Map<string, number>();
  let cancelled = false;
  let channel: any = null;

  void (async () => {
    const { data } = await db.from('live_streams').select('user_id, started_at').eq('is_live', true);
    if (cancelled) return;
    data?.forEach((row: any) => seen.set(row.user_id, Date.parse(row.started_at)));
    channel = db.channel(`go-live-alerts-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_streams' }, async ({ new: row }: any) => {
        if (!row?.is_live || row.is_private === true || row.user_id === userId) return;
        const startedAt = Date.parse(row.started_at);
        if (seen.get(row.user_id) === startedAt) return;
        seen.set(row.user_id, startedAt);
        const { data: follows } = await db.from('follows').select('id')
          .eq('follower_id', userId)
          .eq('notify_live', true)
          .or(`streamer_id.eq.${row.user_id},and(streamer_id.is.null,streamer_username.ilike.${escapeLike(row.username)})`);
        if (!cancelled && follows?.length) onLive(row);
      })
      .subscribe();
  })();

  return () => {
    cancelled = true;
    if (channel) void db.removeChannel(channel);
  };
}
