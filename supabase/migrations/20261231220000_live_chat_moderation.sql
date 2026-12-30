-- ============================================================================
-- HypeDrop LIVE - chat and moderation tools
-- ============================================================================
-- Run after 20261231210000_live_room_private.sql. Safe to run repeatedly.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- A) Chat names. Everybody can edit their own account metadata, so that alone
--    would allow chatting under somebody else's name. The first account to use
--    a name keeps it for as long as it uses it.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.live_chat_names (
  name    text PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users (id) ON DELETE CASCADE
);
-- No policies: only the functions below use this table.
ALTER TABLE public.live_chat_names ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.live_account_name(p_user uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT name FROM (
    SELECT COALESCE(NULLIF(btrim(u.raw_user_meta_data ->> 'username'), ''), NULLIF(btrim(p.username), '')) AS name
    FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id
    WHERE u.id = p_user
  ) n WHERE name ~ '^[A-Za-z0-9_.]{2,32}$';
$$;

-- Accounts that exist already: the oldest one has the name.
INSERT INTO public.live_chat_names (name, user_id)
SELECT DISTINCT ON (lower(name)) lower(name), id
FROM (SELECT u.id, u.created_at, public.live_account_name(u.id) AS name FROM auth.users u) accounts
WHERE name IS NOT NULL
ORDER BY lower(name), created_at
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.claim_live_chat_name(p_user uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name  text := public.live_account_name(p_user);
  v_owner uuid;
BEGIN
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'Set a username before chatting';
  END IF;
  SELECT user_id INTO v_owner FROM public.live_chat_names WHERE name = lower(v_name);
  IF v_owner = p_user THEN
    RETURN v_name;
  END IF;
  -- The owner has renamed the account since.
  IF v_owner IS NOT NULL AND lower(public.live_account_name(v_owner)) IS DISTINCT FROM lower(v_name) THEN
    DELETE FROM public.live_chat_names WHERE user_id = v_owner;
    v_owner := NULL;
  END IF;
  IF v_owner IS NULL THEN
    DELETE FROM public.live_chat_names WHERE user_id = p_user;
    INSERT INTO public.live_chat_names (name, user_id) VALUES (lower(v_name), p_user) ON CONFLICT DO NOTHING;
    IF FOUND THEN
      RETURN v_name;
    END IF;
  END IF;
  RAISE EXCEPTION 'This username belongs to another account. Choose a different one in your profile';
END;
$$;

-- ----------------------------------------------------------------------------
-- B) Messages
-- ----------------------------------------------------------------------------
-- look: level, colors and badges, written by the server. removed: taken down by a moderator, text emptied.
ALTER TABLE public.live_chat_messages ADD COLUMN IF NOT EXISTS look    jsonb   NOT NULL DEFAULT '{}';
ALTER TABLE public.live_chat_messages ADD COLUMN IF NOT EXISTS removed boolean NOT NULL DEFAULT false;

DROP POLICY IF EXISTS live_chat_messages_select_guest ON public.live_chat_messages;
CREATE POLICY live_chat_messages_select_guest ON public.live_chat_messages
  FOR SELECT TO anon
  USING (public.can_watch_live(streamer_id));
GRANT SELECT ON public.live_chat_messages TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_watch_live(uuid) TO anon;

-- Chat belongs to one broadcast, like the sessions. Otherwise the chat of a private stream could be read by
-- everybody as soon as the same streamer goes live in public.
CREATE OR REPLACE FUNCTION public.live_streams_end_sessions()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.live_viewer_sessions WHERE streamer_id = NEW.user_id;
  DELETE FROM public.live_chat_messages WHERE streamer_id = NEW.user_id;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.send_live_chat(p_streamer_id uuid, p_text text)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me      uuid := auth.uid();
  v_name    text;
  v_profile jsonb;
  v_id      bigint;
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;
  p_text := btrim(p_text);
  IF p_text IS NULL OR p_text = '' THEN
    RAISE EXCEPTION 'Message is empty';
  END IF;
  IF char_length(p_text) > 240 THEN
    RAISE EXCEPTION 'Message too long (240 characters max)';
  END IF;

  IF v_me = p_streamer_id THEN
    IF NOT EXISTS (SELECT 1 FROM public.live_streams WHERE user_id = v_me AND is_live) THEN
      RAISE EXCEPTION 'Stream is not live';
    END IF;
  ELSIF public.is_live_banned(p_streamer_id, v_me) THEN
    RAISE EXCEPTION 'You are banned from this stream';
  ELSIF public.is_live_timed_out(p_streamer_id, v_me) THEN
    RAISE EXCEPTION 'You are timed out';
  ELSIF NOT public.can_watch_live(p_streamer_id) THEN
    -- Also stops a kicked viewer from writing without opening the stream again.
    RAISE EXCEPTION 'Open the stream to chat';
  END IF;

  IF (SELECT count(*) FROM public.live_chat_messages
      WHERE streamer_id = p_streamer_id AND user_id = v_me AND created_at > now() - interval '10 seconds') >= 6 THEN
    RAISE EXCEPTION 'You are sending messages too fast';
  END IF;

  v_name := public.claim_live_chat_name(v_me);
  -- Through jsonb, because not every project has all of these columns.
  SELECT to_jsonb(p) INTO v_profile FROM public.profiles p WHERE p.id = v_me;

  INSERT INTO public.live_chat_messages (streamer_id, user_id, username, text, look)
  VALUES (p_streamer_id, v_me, v_name, p_text, jsonb_strip_nulls(jsonb_build_object(
    'level',             GREATEST(COALESCE((v_profile ->> 'level')::int, 1), floor(COALESCE((v_profile ->> 'xp')::numeric, 0) / 250)::int + 1),
    'name_color',        v_profile -> 'name_color',
    'name_glow',         v_profile -> 'name_glow',
    'name_font',         v_profile -> 'name_font',
    'name_aura_enabled', v_profile -> 'name_aura_enabled',
    'name_aura_color',   v_profile -> 'name_aura_color',
    'active_badge',      v_profile -> 'active_badge',
    'chat_flair',        v_profile -> 'chat_flair',
    'active_icon',       v_profile -> 'active_icon',
    'beta_tester',       v_profile -> 'is_beta_tester',
    'moderator',         CASE WHEN v_me <> p_streamer_id AND public.is_live_moderator(p_streamer_id, v_me) THEN true END
  )))
  RETURNING id INTO v_id;

  UPDATE public.live_viewer_sessions SET last_seen_at = now(), expires_at = now() + interval '6 hours'
   WHERE streamer_id = p_streamer_id AND user_id = v_me;
  RETURN v_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- C) Moderation
--    Streamer: everything. Moderators: kick, time out and remove messages, but
--    not against the streamer or another moderator.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_live_moderation(p_streamer_id uuid, p_target uuid)
RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;
  IF NOT public.is_live_moderator(p_streamer_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not allowed to moderate this stream';
  END IF;
  IF auth.uid() <> p_streamer_id AND p_target <> auth.uid() AND public.is_live_moderator(p_streamer_id, p_target) THEN
    RAISE EXCEPTION 'Only the streamer can do this to the streamer or a moderator';
  END IF;
END;
$$;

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
  IF p_target IS NULL OR p_action IS NULL OR p_action NOT IN ('kick', 'timeout', 'end_timeout', 'ban', 'unban') THEN
    RAISE EXCEPTION 'Unknown moderation action: %', p_action;
  END IF;
  IF p_target = p_streamer_id THEN
    RAISE EXCEPTION 'Cannot moderate the broadcaster';
  END IF;
  IF p_target = auth.uid() THEN
    RAISE EXCEPTION 'Cannot moderate yourself';
  END IF;
  PERFORM public.check_live_moderation(p_streamer_id, p_target);
  IF p_action IN ('ban', 'unban') AND auth.uid() <> p_streamer_id THEN
    RAISE EXCEPTION 'Only the broadcaster can ban viewers';
  END IF;

  IF p_action = 'ban' THEN
    INSERT INTO public.live_bans (broadcaster_id, banned_id, reason)
    VALUES (p_streamer_id, p_target, p_reason)
    ON CONFLICT (broadcaster_id, banned_id) DO UPDATE SET reason = EXCLUDED.reason, created_at = now();
    DELETE FROM public.live_moderators WHERE broadcaster_id = p_streamer_id AND moderator_id = p_target;
  ELSIF p_action = 'unban' THEN
    DELETE FROM public.live_bans WHERE broadcaster_id = p_streamer_id AND banned_id = p_target;
  ELSIF p_action = 'timeout' THEN
    INSERT INTO public.live_timeouts (broadcaster_id, user_id, expires_at, reason)
    VALUES (p_streamer_id, p_target, now() + make_interval(mins => LEAST(GREATEST(COALESCE(p_minutes, 10), 1), 10080)), p_reason)
    ON CONFLICT (broadcaster_id, user_id)
    DO UPDATE SET expires_at = EXCLUDED.expires_at, reason = EXCLUDED.reason, created_at = now();
  END IF;

  IF p_action IN ('ban', 'end_timeout') THEN
    DELETE FROM public.live_timeouts WHERE broadcaster_id = p_streamer_id AND user_id = p_target;
  END IF;
  IF p_action IN ('ban', 'timeout') THEN
    UPDATE public.live_chat_messages SET removed = true, text = '-'
     WHERE streamer_id = p_streamer_id AND user_id = p_target AND NOT removed;
  END IF;
  -- Ending the session cuts the video, see lib/liveSignaling.ts.
  IF p_action IN ('kick', 'ban', 'timeout') THEN
    DELETE FROM public.live_viewer_sessions WHERE streamer_id = p_streamer_id AND user_id = p_target;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_live_moderator(p_streamer_id uuid, p_moderator uuid, p_grant boolean)
RETURNS void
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
    IF public.is_live_banned(p_streamer_id, p_moderator) THEN
      RAISE EXCEPTION 'Unban this viewer first';
    END IF;
    INSERT INTO public.live_moderators (broadcaster_id, moderator_id) VALUES (p_streamer_id, p_moderator) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.live_moderators WHERE broadcaster_id = p_streamer_id AND moderator_id = p_moderator;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_live_chat_message(p_message_id bigint)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_message public.live_chat_messages%ROWTYPE;
BEGIN
  SELECT * INTO v_message FROM public.live_chat_messages WHERE id = p_message_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  PERFORM public.check_live_moderation(v_message.streamer_id, v_message.user_id);
  UPDATE public.live_chat_messages SET removed = true, text = '-' WHERE id = p_message_id;
END;
$$;

-- Everything the moderation panel shows. Bans are for the streamer alone.
CREATE OR REPLACE FUNCTION public.live_moderation_list(p_streamer_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_live_moderator(p_streamer_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not allowed to moderate this stream';
  END IF;
  RETURN jsonb_build_object(
    'viewers', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', v.user_id, 'name', COALESCE(public.live_account_name(v.user_id), 'Viewer'))), '[]')
      FROM (SELECT user_id FROM public.live_viewer_sessions
            WHERE streamer_id = p_streamer_id AND user_id <> p_streamer_id AND expires_at > now()
            ORDER BY joined_at LIMIT 200) v),
    'timed_out', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', t.user_id, 'name', COALESCE(public.live_account_name(t.user_id), 'Viewer'), 'until', t.expires_at)), '[]')
      FROM public.live_timeouts t WHERE t.broadcaster_id = p_streamer_id AND t.expires_at > now()),
    'moderators', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', m.moderator_id, 'name', COALESCE(public.live_account_name(m.moderator_id), 'Viewer'))), '[]')
      FROM public.live_moderators m WHERE m.broadcaster_id = p_streamer_id),
    'banned', CASE WHEN auth.uid() = p_streamer_id THEN
      (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', b.banned_id, 'name', COALESCE(public.live_account_name(b.banned_id), 'Viewer')) ORDER BY b.created_at DESC), '[]')
       FROM public.live_bans b WHERE b.broadcaster_id = p_streamer_id)
      ELSE '[]'::jsonb END
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- D) Grants. Functions that exist already keep theirs.
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.live_account_name(uuid)           FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_live_chat_name(uuid)        FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_live_moderation(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.remove_live_chat_message(bigint)  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.live_moderation_list(uuid)        FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_live_chat_message(bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.live_moderation_list(uuid)       TO authenticated;
