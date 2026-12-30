-- ============================================================================
-- HypeDrop LIVE - server-side enforcement for live chat, moderation and privacy
-- ============================================================================
-- Idempotent: safe to run repeatedly. Every table/policy/function is
-- dropped-if-exists or created-or-replaced before being (re)created.
--
-- WHY: live chat and live-room signaling currently run on Supabase Realtime
-- broadcast channels (live-chat-<uid>, live-room-<uid>) with no server-side
-- checks. Anyone who knows a streamer's user id can join the chat channel and
-- spoof messages, and private streams do not gate chat at all. This migration
-- moves chat writes behind security-definer RPCs and adds the tables needed
-- for bans, timeouts, moderators and viewer sessions.
--
-- BEFORE APPLYING:
--   1. Verify the live_streams column list below against the Supabase
--      dashboard (section A). The table was created outside migrations, so
--      this file only ADDS missing columns and never redefines the table.
--   2. Paste the dashboard definition of verify_stream_password into section B
--      if it differs from the placeholder, or confirm the placeholder matches.
--   3. Apply, then point the renderer at send_live_chat / join_live_stream
--      (see "Client changes" at the bottom).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- A) live_streams - ensure the columns the LIVE settings panel needs exist.
--    ADD COLUMN IF NOT EXISTS is safe: it never alters or drops existing
--    columns. Compare the list with the dashboard before applying.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.live_streams') IS NULL THEN
    RAISE WARNING 'public.live_streams does not exist - create it in the dashboard first; this migration only adds missing columns.';
    RETURN;
  END IF;

  -- Expected existing columns (verify against dashboard, do NOT recreate):
  --   user_id uuid pk, username text, title text, game text, category text,
  --   description text, cover_url text, quality text, is_pro boolean,
  --   is_live boolean, started_at timestamptz, viewer_count integer,
  --   is_private boolean, stream_password text, stream_mode text,
  --   watch_source_mode text, watch_url text, watch_queue jsonb/text[],
  --   allow_viewer_links boolean, sponsor_name text, sponsor_url text
  ALTER TABLE public.live_streams ADD COLUMN IF NOT EXISTS category      text;
  ALTER TABLE public.live_streams ADD COLUMN IF NOT EXISTS description   text;
  ALTER TABLE public.live_streams ADD COLUMN IF NOT EXISTS cover_url     text;
  ALTER TABLE public.live_streams ADD COLUMN IF NOT EXISTS sponsor_name  text;
  ALTER TABLE public.live_streams ADD COLUMN IF NOT EXISTS sponsor_url   text;
END $$;

-- ----------------------------------------------------------------------------
-- B) verify_stream_password - currently dashboard-only. Paste the exact
--    dashboard definition here if it differs from this placeholder.
--    Expected signature (called from the renderer):
--      rpc('verify_stream_password', { p_streamer_username, p_password })
--      returns boolean
-- ----------------------------------------------------------------------------
-- CREATE OR REPLACE FUNCTION public.verify_stream_password(
--   p_streamer_username text,
--   p_password          text
-- ) RETURNS boolean
-- LANGUAGE plpgsql
-- SECURITY DEFINER
-- SET search_path = public
-- AS $$
-- DECLARE
--   v_ok boolean;
-- BEGIN
--   SELECT (s.stream_password IS NOT NULL
--           AND s.stream_password = p_password)
--     INTO v_ok
--     FROM public.live_streams s
--    WHERE s.username = p_streamer_username
--      AND COALESCE(s.is_private, false)
--      AND COALESCE(s.is_live, false);
--   RETURN COALESCE(v_ok, false);
-- END;
-- $$;

DO $$
BEGIN
  IF to_regprocedure('public.verify_stream_password(text,text)') IS NULL THEN
    RAISE WARNING 'verify_stream_password(text,text) not found - paste the dashboard definition into section B of this migration.';
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- C) Enforcement tables
-- ----------------------------------------------------------------------------

-- Per-stream moderators. Writes only happen through moderate_live_viewer /
-- set_live_moderator RPCs (security definer), so no INSERT/UPDATE/DELETE
-- policies exist - direct client writes are denied by RLS.
CREATE TABLE IF NOT EXISTS public.live_moderators (
  broadcaster_id uuid        NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  moderator_id   uuid        NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  added_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (broadcaster_id, moderator_id)
);
ALTER TABLE public.live_moderators ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS live_moderators_select ON public.live_moderators;
CREATE POLICY live_moderators_select ON public.live_moderators
  FOR SELECT TO authenticated
  USING (
    moderator_id = auth.uid()
    OR broadcaster_id = auth.uid()
  );

-- Per-stream bans. A banned user can read their own ban row so the client can
-- explain why they were removed; the broadcaster reads the rows they issued.
CREATE TABLE IF NOT EXISTS public.live_bans (
  broadcaster_id uuid        NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  banned_id      uuid        NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  reason         text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (broadcaster_id, banned_id)
);
ALTER TABLE public.live_bans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS live_bans_select ON public.live_bans;
CREATE POLICY live_bans_select ON public.live_bans
  FOR SELECT TO authenticated
  USING (banned_id = auth.uid() OR broadcaster_id = auth.uid());

-- Temporary timeouts. expires_at in the past means the timeout is over; rows
-- are cleaned up lazily (or by an optional pg_cron job).
CREATE TABLE IF NOT EXISTS public.live_timeouts (
  broadcaster_id uuid        NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  user_id        uuid        NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  expires_at     timestamptz NOT NULL,
  reason         text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (broadcaster_id, user_id)
);
ALTER TABLE public.live_timeouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS live_timeouts_select ON public.live_timeouts;
CREATE POLICY live_timeouts_select ON public.live_timeouts
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR broadcaster_id = auth.uid());

-- Viewer sessions: proof that join_live_stream (or send_live_chat) accepted
-- this user for this stream. Required for private streams; also gives real
-- viewer counts for the stream-health panel instead of the self-reported
-- live_streams.viewer_count.
CREATE TABLE IF NOT EXISTS public.live_viewer_sessions (
  streamer_id  uuid        NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  user_id      uuid        NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  joined_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  PRIMARY KEY (streamer_id, user_id)
);
CREATE INDEX IF NOT EXISTS live_viewer_sessions_expiry
  ON public.live_viewer_sessions (expires_at);
ALTER TABLE public.live_viewer_sessions ENABLE ROW LEVEL SECURITY;
-- Realtime can only filter DELETE events on a table with full replica identity.
-- Viewers use such a filter to learn that their session was removed.
ALTER TABLE public.live_viewer_sessions REPLICA IDENTITY FULL;

DROP POLICY IF EXISTS live_viewer_sessions_select ON public.live_viewer_sessions;
CREATE POLICY live_viewer_sessions_select ON public.live_viewer_sessions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR streamer_id = auth.uid());

-- Chat messages. Written ONLY by send_live_chat (security definer), which
-- stamps username server-side so clients cannot spoof names or cosmetics.
CREATE TABLE IF NOT EXISTS public.live_chat_messages (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  streamer_id uuid        NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  user_id     uuid        NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  username    text        NOT NULL,
  text        text        NOT NULL CHECK (char_length(text) BETWEEN 1 AND 500),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS live_chat_messages_stream
  ON public.live_chat_messages (streamer_id, created_at);
ALTER TABLE public.live_chat_messages ENABLE ROW LEVEL SECURITY;

-- Public streams: any signed-in user may read chat. Private streams: the
-- broadcaster plus users holding a live_viewer_sessions row (i.e. they passed
-- join_live_stream with the password).
DROP POLICY IF EXISTS live_chat_messages_select ON public.live_chat_messages;
CREATE POLICY live_chat_messages_select ON public.live_chat_messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.live_streams s
      WHERE s.user_id = live_chat_messages.streamer_id
        AND COALESCE(s.is_private, false) = false
    )
    OR live_chat_messages.streamer_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.live_viewer_sessions vs
      WHERE vs.streamer_id = live_chat_messages.streamer_id
        AND vs.user_id = auth.uid()
        AND vs.expires_at > now()
    )
  );

-- ----------------------------------------------------------------------------
-- D) Helper functions
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_live_banned(p_broadcaster uuid, p_user uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.live_bans
    WHERE broadcaster_id = p_broadcaster AND banned_id = p_user
  );
$$;

CREATE OR REPLACE FUNCTION public.is_live_moderator(p_broadcaster uuid, p_user uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_broadcaster = p_user OR EXISTS (
    SELECT 1 FROM public.live_moderators
    WHERE broadcaster_id = p_broadcaster AND moderator_id = p_user
  );
$$;

CREATE OR REPLACE FUNCTION public.is_live_timed_out(p_broadcaster uuid, p_user uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.live_timeouts
    WHERE broadcaster_id = p_broadcaster
      AND user_id = p_user
      AND expires_at > now()
  );
$$;

-- ----------------------------------------------------------------------------
-- E) join_live_stream - call before opening WebRTC or chat.
--    Returns true when the user may watch/chat. Raises a readable exception
--    for banned users and wrong passwords so the client can show the reason.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.join_live_stream(
  p_streamer_id uuid,
  p_password    text DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_stream public.live_streams%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;

  SELECT * INTO v_stream
    FROM public.live_streams
   WHERE user_id = p_streamer_id;

  IF NOT FOUND OR COALESCE(v_stream.is_live, false) = false THEN
    RETURN false;  -- stream offline or unknown
  END IF;

  IF p_streamer_id = auth.uid() THEN
    RETURN true;  -- broadcaster always has access to their own stream
  END IF;

  IF public.is_live_banned(p_streamer_id, auth.uid()) THEN
    RAISE EXCEPTION 'You are banned from this stream';
  END IF;

  -- Otherwise a timed out viewer could simply open the stream again.
  IF public.is_live_timed_out(p_streamer_id, auth.uid()) THEN
    RAISE EXCEPTION 'You are timed out from this stream';
  END IF;

  IF COALESCE(v_stream.is_private, false) THEN
    IF v_stream.stream_password IS NULL
       OR v_stream.stream_password IS DISTINCT FROM p_password THEN
      RETURN false;  -- wrong or missing password
    END IF;
  END IF;

  INSERT INTO public.live_viewer_sessions (streamer_id, user_id, expires_at)
  VALUES (p_streamer_id, auth.uid(), now() + interval '6 hours')
  ON CONFLICT (streamer_id, user_id)
  DO UPDATE SET last_seen_at = now(),
                expires_at   = now() + interval '6 hours';

  RETURN true;
END;
$$;

-- ----------------------------------------------------------------------------
-- F) send_live_chat - the ONLY way chat messages should be written.
--    Server-stamps username from auth user metadata; clients send just the text.
--    Returns the new message id. The client then relies on a
--    postgres_changes subscription on live_chat_messages for delivery.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.send_live_chat(
  p_streamer_id uuid,
  p_text        text
) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_stream   public.live_streams%ROWTYPE;
  v_username text;
  v_id       bigint;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;

  p_text := btrim(p_text);
  IF p_text IS NULL OR char_length(p_text) = 0 THEN
    RAISE EXCEPTION 'Message is empty';
  END IF;
  IF char_length(p_text) > 500 THEN
    RAISE EXCEPTION 'Message too long (500 characters max)';
  END IF;

  SELECT * INTO v_stream
    FROM public.live_streams
   WHERE user_id = p_streamer_id;

  IF NOT FOUND OR COALESCE(v_stream.is_live, false) = false THEN
    RAISE EXCEPTION 'Stream is not live';
  END IF;

  IF public.is_live_banned(p_streamer_id, auth.uid()) THEN
    RAISE EXCEPTION 'You are banned from this stream';
  END IF;

  IF public.is_live_timed_out(p_streamer_id, auth.uid()) THEN
    RAISE EXCEPTION 'You are timed out';
  END IF;

  -- Private streams require a session issued by join_live_stream.
  IF COALESCE(v_stream.is_private, false)
     AND NOT EXISTS (
       SELECT 1 FROM public.live_viewer_sessions vs
       WHERE vs.streamer_id = p_streamer_id
         AND vs.user_id = auth.uid()
         AND vs.expires_at > now()
     ) THEN
    RAISE EXCEPTION 'Password required';
  END IF;

  -- Canonical username is auth.users.raw_user_meta_data->>'username'
  -- (what saveUsername writes); profiles.username is only a fallback in
  -- case a dashboard trigger hasn't synced it.
  SELECT coalesce(
           nullif(btrim(u.raw_user_meta_data ->> 'username'), ''),
           nullif(btrim(p.username), '')
         )
    INTO v_username
    FROM auth.users u
    LEFT JOIN public.profiles p ON p.id = u.id
   WHERE u.id = auth.uid();
  IF v_username IS NULL THEN
    RAISE EXCEPTION 'Set a username before chatting';
  END IF;

  -- Record/refresh the session for every accepted message: keeps viewer
  -- counts honest and slides the expiry forward for private viewers.
  INSERT INTO public.live_viewer_sessions (streamer_id, user_id, expires_at)
  VALUES (p_streamer_id, auth.uid(), now() + interval '6 hours')
  ON CONFLICT (streamer_id, user_id)
  DO UPDATE SET last_seen_at = now(),
                expires_at   = now() + interval '6 hours';

  INSERT INTO public.live_chat_messages (streamer_id, user_id, username, text)
  VALUES (p_streamer_id, auth.uid(), v_username, p_text)
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- G) moderate_live_viewer - broadcaster or listed moderator only.
--    p_action: 'kick' | 'ban' | 'unban' | 'timeout'
--    'kick'    drops the viewer session (they must re-join / re-enter password)
--    'ban'     permanent until 'unban'
--    'timeout' defaults to 10 minutes; pass p_minutes to override
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.moderate_live_viewer(
  p_streamer_id uuid,
  p_action      text,
  p_target      uuid,
  p_reason      text DEFAULT NULL,
  p_minutes     integer DEFAULT 10
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;

  IF p_target = p_streamer_id THEN
    RAISE EXCEPTION 'Cannot moderate the broadcaster';
  END IF;
  IF p_target = auth.uid() THEN
    RAISE EXCEPTION 'Cannot moderate yourself';
  END IF;

  IF NOT public.is_live_moderator(p_streamer_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not allowed to moderate this stream';
  END IF;

  -- Moderators may kick/timeout; only the broadcaster may ban/unban or
  -- manage the moderator list (keeps ban power with the owner).
  IF p_action IN ('ban', 'unban') AND auth.uid() <> p_streamer_id THEN
    RAISE EXCEPTION 'Only the broadcaster can ban viewers';
  END IF;

  IF p_action = 'kick' THEN
    DELETE FROM public.live_viewer_sessions
     WHERE streamer_id = p_streamer_id AND user_id = p_target;

  ELSIF p_action = 'ban' THEN
    INSERT INTO public.live_bans (broadcaster_id, banned_id, reason)
    VALUES (p_streamer_id, p_target, p_reason)
    ON CONFLICT (broadcaster_id, banned_id)
    DO UPDATE SET reason = EXCLUDED.reason, created_at = now();
    DELETE FROM public.live_viewer_sessions
     WHERE streamer_id = p_streamer_id AND user_id = p_target;
    DELETE FROM public.live_timeouts
     WHERE broadcaster_id = p_streamer_id AND user_id = p_target;

  ELSIF p_action = 'unban' THEN
    DELETE FROM public.live_bans
     WHERE broadcaster_id = p_streamer_id AND banned_id = p_target;

  ELSIF p_action = 'timeout' THEN
    INSERT INTO public.live_timeouts (broadcaster_id, user_id, expires_at, reason)
    VALUES (p_streamer_id, p_target, now() + make_interval(mins => GREATEST(COALESCE(p_minutes, 10), 1)), p_reason)
    ON CONFLICT (broadcaster_id, user_id)
    DO UPDATE SET expires_at = EXCLUDED.expires_at,
                  reason     = EXCLUDED.reason,
                  created_at = now();
    DELETE FROM public.live_viewer_sessions
     WHERE streamer_id = p_streamer_id AND user_id = p_target;

  ELSE
    RAISE EXCEPTION 'Unknown moderation action: %', p_action;
  END IF;
END;
$$;

-- Manage the moderator list. Broadcaster only.
CREATE OR REPLACE FUNCTION public.set_live_moderator(
  p_streamer_id uuid,
  p_moderator   uuid,
  p_grant       boolean
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_streamer_id THEN
    RAISE EXCEPTION 'Only the broadcaster can manage moderators';
  END IF;
  IF p_moderator = p_streamer_id THEN
    RAISE EXCEPTION 'The broadcaster is already a moderator';
  END IF;

  IF p_grant THEN
    INSERT INTO public.live_moderators (broadcaster_id, moderator_id)
    VALUES (p_streamer_id, p_moderator)
    ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.live_moderators
     WHERE broadcaster_id = p_streamer_id AND moderator_id = p_moderator;
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- H) live_stream_stats - real numbers for the stream-health panel.
--    viewer_count here counts unexpired viewer sessions, NOT the
--    self-reported live_streams.viewer_count.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.live_stream_stats(p_streamer_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_stream public.live_streams%ROWTYPE;
  v_viewers integer;
BEGIN
  SELECT * INTO v_stream FROM public.live_streams WHERE user_id = p_streamer_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT count(*) INTO v_viewers
    FROM public.live_viewer_sessions
   WHERE streamer_id = p_streamer_id
     AND expires_at > now();

  -- Only the broadcaster or their moderators may see session counts.
  IF auth.uid() IS DISTINCT FROM p_streamer_id
     AND NOT public.is_live_moderator(p_streamer_id, auth.uid()) THEN
    v_viewers := NULL;
  END IF;

  RETURN jsonb_build_object(
    'is_live',      COALESCE(v_stream.is_live, false),
    'started_at',   v_stream.started_at,
    'uptime_sec',   CASE WHEN v_stream.started_at IS NOT NULL
                      THEN EXTRACT(EPOCH FROM (now() - v_stream.started_at))::int
                      ELSE NULL END,
    'viewers',      v_viewers,
    -- live_streams.viewer_count is the broadcaster's self-reported CURRENT
    -- count (syncLiveViewerCount), not a peak - the real peak is only kept
    -- in client memory (livePeakViewersRef) and is never persisted.
    'reported_viewers', COALESCE(v_stream.viewer_count, 0),
    'is_private',   COALESCE(v_stream.is_private, false),
    'stream_mode',  v_stream.stream_mode
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- I) Realtime publication - clients subscribe via postgres_changes, so both
--    tables must be in the supabase_realtime publication. Guarded so the
--    migration stays idempotent (ADD TABLE errors if already published).
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'live_chat_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.live_chat_messages;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'live_viewer_sessions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.live_viewer_sessions;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- J) Grants: RPCs are for signed-in users only; anon gets nothing.
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.is_live_banned(uuid, uuid)              FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_live_moderator(uuid, uuid)           FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_live_timed_out(uuid, uuid)           FROM PUBLIC;
REVOKE ALL ON FUNCTION public.join_live_stream(uuid, text)            FROM PUBLIC;
REVOKE ALL ON FUNCTION public.send_live_chat(uuid, text)              FROM PUBLIC;
REVOKE ALL ON FUNCTION public.moderate_live_viewer(uuid, text, uuid, text, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_live_moderator(uuid, uuid, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.live_stream_stats(uuid)                 FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.is_live_banned(uuid, uuid)              TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_live_moderator(uuid, uuid)           TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_live_timed_out(uuid, uuid)           TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_live_stream(uuid, text)            TO authenticated;
GRANT EXECUTE ON FUNCTION public.send_live_chat(uuid, text)              TO authenticated;
GRANT EXECUTE ON FUNCTION public.moderate_live_viewer(uuid, text, uuid, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_live_moderator(uuid, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.live_stream_stats(uuid)                 TO authenticated;

-- ----------------------------------------------------------------------------
-- Client changes required (renderer, separate PR):
--   * Replace channel.send({event:'chat'}) with
--       supabase.rpc('send_live_chat', { p_streamer_id, p_text })
--     and subscribe with postgres_changes on live_chat_messages
--     filtered by streamer_id instead of the live-chat-* broadcast channel.
--     Also subscribe to DELETE events on live_viewer_sessions for the
--     current user: kick/ban/timeout delete the session row, which is the
--     signal to call stopWatching().
--   * DONE in lib/viewerAccess.ts: every signed-in viewer calls
--     join_live_stream(streamer_id, password?) before WebRTC, on public
--     streams too. Without a session row there is nothing for a kick to delete.
--   * Stop writing live_streams.viewer_count from the client; read
--     live_stream_stats for the health panel instead.
--   * WebRTC signaling (live-room-* broadcast) is unchanged: SDP/ICE payloads
--     are already peer-addressed. If desired later, move those channels to
--     private channels + realtime.messages policies.
-- ============================================================================
