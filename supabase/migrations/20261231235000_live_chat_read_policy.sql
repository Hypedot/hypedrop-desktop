-- ============================================================================
-- HypeDrop LIVE - chat can be read by its streamer and its viewers only
-- ============================================================================
-- Replaces the temporary USING (true) for signed-in users, which let any account read the chat of private
-- streams. Safe to run repeatedly.
-- ============================================================================

-- The policy runs with the reader's rights, so the reader has to be allowed to call the function. The function
-- itself is SECURITY DEFINER: it looks up sessions and bans that the reader cannot see.
ALTER FUNCTION public.can_watch_live(uuid) SECURITY DEFINER;
GRANT EXECUTE ON FUNCTION public.can_watch_live(uuid) TO anon, authenticated;
GRANT SELECT ON public.live_chat_messages TO anon, authenticated;

DROP POLICY IF EXISTS live_chat_messages_select ON public.live_chat_messages;
CREATE POLICY live_chat_messages_select ON public.live_chat_messages
  FOR SELECT TO authenticated
  USING (streamer_id = (SELECT auth.uid()) OR public.can_watch_live(streamer_id));

DROP POLICY IF EXISTS live_chat_messages_select_guest ON public.live_chat_messages;
CREATE POLICY live_chat_messages_select_guest ON public.live_chat_messages
  FOR SELECT TO anon
  USING (public.can_watch_live(streamer_id));
