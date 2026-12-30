-- ============================================================================
-- HypeDrop LIVE - private room and signaling
-- ============================================================================
-- Run after 20261231200000_live_security.sql. Safe to run repeatedly, and safe while older app versions are in use.
--
-- Three kinds of private Realtime topics replace the open live-room-<streamer> channel:
--   live-room-<streamer>           the streamer writes, admitted viewers read
--   live-inbox-<streamer>          only the streamer reads
--   live-peer-<streamer>-<viewer>  only that one viewer reads
--
-- Viewers never write to a topic themselves. Realtime checks its policies when somebody joins and remembers the
-- answer until their login token is renewed, so a viewer banned in between could go on writing. Signals therefore
-- go through send_live_signal, which checks every time and stamps who sent it.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- A) A session belongs to one broadcast. Without this, someone let into last
--    night's private stream could enter today's without the new password.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.live_streams_end_sessions()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.live_viewer_sessions WHERE streamer_id = NEW.user_id;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.live_streams_end_sessions() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS live_streams_end_sessions ON public.live_streams;
CREATE TRIGGER live_streams_end_sessions
  AFTER UPDATE ON public.live_streams
  FOR EACH ROW
  WHEN (OLD.started_at IS DISTINCT FROM NEW.started_at
     OR OLD.is_private IS DISTINCT FROM NEW.is_private
     OR OLD.stream_password IS DISTINCT FROM NEW.stream_password
     OR (COALESCE(OLD.is_live, false) AND NOT COALESCE(NEW.is_live, false)))
  EXECUTE FUNCTION public.live_streams_end_sessions();

-- ----------------------------------------------------------------------------
-- B) May the current user watch this stream right now?
--    Signed in: needs a session from join_live_stream. Guests: public streams.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_watch_live(p_streamer_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.live_streams s
    WHERE s.user_id = p_streamer_id
      AND COALESCE(s.is_live, false)
      AND CASE
        WHEN auth.uid() IS NULL THEN COALESCE(s.is_private, false) = false
        ELSE NOT public.is_live_banned(p_streamer_id, auth.uid())
         AND NOT public.is_live_timed_out(p_streamer_id, auth.uid())
         AND EXISTS (
           SELECT 1 FROM public.live_viewer_sessions vs
           WHERE vs.streamer_id = p_streamer_id AND vs.user_id = auth.uid() AND vs.expires_at > now()
         )
      END
  );
$$;

-- ----------------------------------------------------------------------------
-- C) Who may read which topic. See the list at the top.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_read_live_topic(p_topic text)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_parts    text[] := regexp_match(p_topic, '^live-(room|inbox|peer)-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:-(.+))?$');
  v_streamer uuid;
  v_viewer   text;
BEGIN
  IF v_parts IS NULL THEN
    RETURN false;
  END IF;
  v_streamer := v_parts[2]::uuid;
  v_viewer := v_parts[3];

  IF v_parts[1] = 'inbox' THEN
    RETURN v_viewer IS NULL AND COALESCE(v_streamer = auth.uid(), false);
  END IF;
  IF v_parts[1] = 'room' THEN
    RETURN v_viewer IS NULL AND (COALESCE(v_streamer = auth.uid(), false) OR public.can_watch_live(v_streamer));
  END IF;
  -- peer: the name starts with the viewer's account, or with "guest" for somebody without one.
  RETURN v_viewer IS NOT NULL
    AND starts_with(v_viewer, COALESCE(auth.uid()::text, 'guest') || '_')
    AND public.can_watch_live(v_streamer);
END;
$$;

-- realtime.messages already has row level security. Only live-* topics are covered here.
DROP POLICY IF EXISTS live_topics_read ON realtime.messages;
CREATE POLICY live_topics_read ON realtime.messages
  FOR SELECT TO anon, authenticated
  USING (
    realtime.messages.extension = 'broadcast'
    AND (SELECT public.can_read_live_topic((SELECT realtime.topic())))
  );

DROP POLICY IF EXISTS live_room_streamer_writes ON realtime.messages;
CREATE POLICY live_room_streamer_writes ON realtime.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    realtime.messages.extension = 'broadcast'
    AND (SELECT realtime.topic()) = 'live-room-' || (SELECT auth.uid())::text
  );

-- ----------------------------------------------------------------------------
-- D) Signals (WebRTC offers, answers and candidates, and suggested links)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_live_signals(p_client text, p_signals jsonb)
RETURNS void
LANGUAGE plpgsql IMMUTABLE
SET search_path = public
AS $$
BEGIN
  IF p_client IS NULL OR p_client !~ '^[a-z0-9-]{1,100}$' THEN
    RAISE EXCEPTION 'Invalid viewer';
  END IF;
  IF p_signals IS NULL OR jsonb_typeof(p_signals) <> 'array'
     OR jsonb_array_length(p_signals) NOT BETWEEN 1 AND 100
     OR octet_length(p_signals::text) > 65536 THEN
    RAISE EXCEPTION 'Invalid signal';
  END IF;
END;
$$;

-- Viewer to streamer. The streamer receives { from, signals }, with `from` written by the server.
CREATE OR REPLACE FUNCTION public.send_live_signal(p_streamer_id uuid, p_client_id text, p_signals jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.check_live_signals(p_client_id, p_signals);
  IF NOT public.can_watch_live(p_streamer_id) THEN
    RAISE EXCEPTION 'You cannot watch this stream';
  END IF;
  PERFORM realtime.send(
    jsonb_build_object('from', COALESCE(auth.uid()::text, 'guest') || '_' || p_client_id, 'signals', p_signals),
    'signal', 'live-inbox-' || p_streamer_id::text, true);
END;
$$;

-- Streamer to one viewer. A streamer can only write to their own viewers.
CREATE OR REPLACE FUNCTION public.reply_live_signal(p_viewer text, p_signals jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;
  PERFORM public.check_live_signals(replace(p_viewer, '_', '-'), p_signals);
  PERFORM realtime.send(
    jsonb_build_object('signals', p_signals),
    'signal', 'live-peer-' || auth.uid()::text || '-' || p_viewer, true);
END;
$$;

-- ----------------------------------------------------------------------------
-- E) Grants
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.can_watch_live(uuid)                 FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_read_live_topic(text)            FROM PUBLIC;
REVOKE ALL ON FUNCTION public.check_live_signals(text, jsonb)      FROM PUBLIC;
REVOKE ALL ON FUNCTION public.send_live_signal(uuid, text, jsonb)  FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reply_live_signal(text, jsonb)       FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.can_read_live_topic(text)           TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_live_signal(uuid, text, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reply_live_signal(text, jsonb)      TO authenticated;
