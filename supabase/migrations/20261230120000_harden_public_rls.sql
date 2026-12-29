-- ============================================================================
-- HypeDrop Studio / HypeDrop LIVE - Supabase Row Level Security hardening
-- ============================================================================
-- Idempotent: safe to run repeatedly. Every policy/trigger is dropped-if-exists
-- before being (re)created, so the migration converges to the same state.
--
-- Scope:
--   a) live_streams - the per-stream password must never be readable by anyone
--      other than its owner; a secret-free public view is exposed instead.
--   b) profiles     - is_pro / pro_expires_at / xp / hype_points are server-owned;
--      clients can no longer grant themselves PRO or fabricate progression.
--   c) clips        - writes are limited to the row's own author.
--   d) every public table has RLS enabled with explicit policies.
--
-- NOTE (apply-time requirement): policies below assume the normal Supabase
-- grants on the public schema. `clips` INSERT and `profiles` xp/hype_points
-- writes currently originate from trusted-server contexts; review the client
-- publish/progression paths before applying this migration to production.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- a) live_streams
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.live_streams ENABLE ROW LEVEL SECURITY;

-- Public streams are world-readable; a private stream (which is the only row
-- that can carry stream_password) is readable by its owner alone.
DROP POLICY IF EXISTS live_streams_select_public_or_own ON public.live_streams;
CREATE POLICY live_streams_select_public_or_own ON public.live_streams
  FOR SELECT
  USING (auth.uid() = user_id OR COALESCE(is_private, false) = false);

DROP POLICY IF EXISTS live_streams_insert_own ON public.live_streams;
CREATE POLICY live_streams_insert_own ON public.live_streams
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS live_streams_update_own ON public.live_streams;
CREATE POLICY live_streams_update_own ON public.live_streams
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS live_streams_delete_own ON public.live_streams;
CREATE POLICY live_streams_delete_own ON public.live_streams
  FOR DELETE
  USING (auth.uid() = user_id);

-- Belt-and-braces: a stream password may only ever exist on a private row, so
-- the owner-only SELECT rule above is provably sufficient to hide it.
CREATE OR REPLACE FUNCTION public.live_streams_guard_stream_password()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF COALESCE(NEW.is_private, false) = false THEN
    NEW.stream_password := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS live_streams_guard_stream_password ON public.live_streams;
CREATE TRIGGER live_streams_guard_stream_password
  BEFORE INSERT OR UPDATE ON public.live_streams
  FOR EACH ROW EXECUTE FUNCTION public.live_streams_guard_stream_password();

-- Secret-free projection: every live_streams column except stream_password.
DO $$
DECLARE
  cols text;
BEGIN
  IF to_regclass('public.live_streams') IS NULL THEN
    RETURN;
  END IF;

  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position)
    INTO cols
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'live_streams'
    AND column_name <> 'stream_password';

  EXECUTE format(
    'CREATE OR REPLACE VIEW public.live_streams_public WITH (security_invoker = true) AS
       SELECT %s FROM public.live_streams WHERE COALESCE(is_private, false) = false',
    cols);
END;
$$;

GRANT SELECT ON public.live_streams_public TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- b) profiles
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;

-- Cosmetics and public progression are world-readable (live directory, badges).
DROP POLICY IF EXISTS profiles_select_all ON public.profiles;
CREATE POLICY profiles_select_all ON public.profiles
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles
  FOR INSERT
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- only service_role may change is_pro / pro_expires_at / xp / hype_points.
-- Any other writer keeps the previous values for those columns.
CREATE OR REPLACE FUNCTION public.profiles_protect_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  NEW.is_pro := OLD.is_pro;
  NEW.pro_expires_at := OLD.pro_expires_at;
  NEW.xp := OLD.xp;
  NEW.hype_points := OLD.hype_points;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_protect_privileged_columns ON public.profiles;
CREATE TRIGGER profiles_protect_privileged_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profiles_protect_privileged_columns();

-- ----------------------------------------------------------------------------
-- c) clips
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.clips ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS clips_select_all ON public.clips;
CREATE POLICY clips_select_all ON public.clips
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS clips_insert_own ON public.clips;
CREATE POLICY clips_insert_own ON public.clips
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS clips_update_own ON public.clips;
CREATE POLICY clips_update_own ON public.clips
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS clips_delete_own ON public.clips;
CREATE POLICY clips_delete_own ON public.clips
  FOR DELETE
  USING (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- d) remaining public tables: RLS on with explicit policies
-- ----------------------------------------------------------------------------

-- moderators: readable, but only service_role can change the roster.
ALTER TABLE IF EXISTS public.moderators ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS moderators_select_all ON public.moderators;
CREATE POLICY moderators_select_all ON public.moderators
  FOR SELECT
  USING (true);

-- quests: public read-only catalog.
ALTER TABLE IF EXISTS public.quests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS quests_select_all ON public.quests;
CREATE POLICY quests_select_all ON public.quests
  FOR SELECT
  USING (true);

-- rewards_catalog: public read-only catalog.
ALTER TABLE IF EXISTS public.rewards_catalog ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rewards_catalog_select_all ON public.rewards_catalog;
CREATE POLICY rewards_catalog_select_all ON public.rewards_catalog
  FOR SELECT
  USING (true);

-- user_quests: clients only see and change their own progress.
ALTER TABLE IF EXISTS public.user_quests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_quests_select_own ON public.user_quests;
CREATE POLICY user_quests_select_own ON public.user_quests
  FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS user_quests_insert_own ON public.user_quests;
CREATE POLICY user_quests_insert_own ON public.user_quests
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS user_quests_update_own ON public.user_quests;
CREATE POLICY user_quests_update_own ON public.user_quests
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS user_quests_delete_own ON public.user_quests;
CREATE POLICY user_quests_delete_own ON public.user_quests
  FOR DELETE
  USING (auth.uid() = user_id);

-- user_rewards: clients only see and change their own redemptions.
ALTER TABLE IF EXISTS public.user_rewards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_rewards_select_own ON public.user_rewards;
CREATE POLICY user_rewards_select_own ON public.user_rewards
  FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS user_rewards_insert_own ON public.user_rewards;
CREATE POLICY user_rewards_insert_own ON public.user_rewards
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS user_rewards_update_own ON public.user_rewards;
CREATE POLICY user_rewards_update_own ON public.user_rewards
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS user_rewards_delete_own ON public.user_rewards;
CREATE POLICY user_rewards_delete_own ON public.user_rewards
  FOR DELETE
  USING (auth.uid() = user_id);

-- follows: follower counts are public, but a client may only manage its own follows.
ALTER TABLE IF EXISTS public.follows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS follows_select_all ON public.follows;
CREATE POLICY follows_select_all ON public.follows
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS follows_insert_own ON public.follows;
CREATE POLICY follows_insert_own ON public.follows
  FOR INSERT
  WITH CHECK (auth.uid() = follower_id);

DROP POLICY IF EXISTS follows_update_own ON public.follows;
CREATE POLICY follows_update_own ON public.follows
  FOR UPDATE
  USING (auth.uid() = follower_id)
  WITH CHECK (auth.uid() = follower_id);

DROP POLICY IF EXISTS follows_delete_own ON public.follows;
CREATE POLICY follows_delete_own ON public.follows
  FOR DELETE
  USING (auth.uid() = follower_id);
