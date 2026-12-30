-- ============================================================================
-- HypeDrop Studio / HypeDrop LIVE - profiles trigger & cosmetics hotfix
-- ============================================================================
-- Idempotent: safe to run repeatedly. Run AFTER
--   20261231150000_fix_profile_cosmetics_persistence.sql
--
-- Root cause this repairs:
--   Cosmetic equips (active_icon, name aura, name font, badge, chat flair)
--   were written with PostgREST UPDATE/UPSERT. When the UPDATE silently
--   matched 0 rows (missing UPDATE grant or RLS policy) the client could not
--   tell the write was dropped, and the next profile hydration read the
--   still-NULL database values back over localStorage - cosmetics reset.
--
-- Fix: public.update_own_profile_cosmetics(jsonb), a SECURITY DEFINER RPC
-- that updates ONLY whitelisted cosmetic columns on auth.uid()'s own row.
-- It cannot be blocked by column grants or RLS, ignores every other key in
-- the payload, and returns ok=false instead of failing silently.
--
-- Diagnostics (run manually in the SQL editor to inspect live state):
--   SELECT tg.tgname, pg_get_triggerdef(tg.oid)
--   FROM pg_trigger tg WHERE tg.tgrelid = 'public.profiles'::regclass;
--   SELECT grantee, privilege_type, column_name
--   FROM information_schema.column_privileges
--   WHERE table_schema='public' AND table_name='profiles' ORDER BY column_name;
--   SELECT policyname, cmd, qual, with_check FROM pg_policies
--   WHERE schemaname='public' AND tablename='profiles';
-- ============================================================================

-- ----------------------------------------------------------------------------
-- a) cosmetic columns (idempotent; keeps this file self-sufficient)
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;

ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS name_color        text,
  ADD COLUMN IF NOT EXISTS name_glow         boolean,
  ADD COLUMN IF NOT EXISTS name_font         text,
  ADD COLUMN IF NOT EXISTS name_aura_enabled boolean,
  ADD COLUMN IF NOT EXISTS name_aura_color   text,
  ADD COLUMN IF NOT EXISTS name_aura_key     text,
  ADD COLUMN IF NOT EXISTS active_badge      text,
  ADD COLUMN IF NOT EXISTS chat_flair        text,
  ADD COLUMN IF NOT EXISTS active_icon       text;

-- ----------------------------------------------------------------------------
-- b) grants + RLS backstop (same posture as the previous fix)
-- ----------------------------------------------------------------------------
GRANT INSERT ON public.profiles TO authenticated;

DO $$
DECLARE
  col text;
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN
    RETURN;
  END IF;
  FOREACH col IN ARRAY ARRAY[
    'name_color', 'name_glow', 'name_font',
    'name_aura_enabled', 'name_aura_color', 'name_aura_key',
    'active_badge', 'chat_flair', 'active_icon'
  ] LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = col
    ) THEN
      EXECUTE format('GRANT UPDATE (%I) ON public.profiles TO authenticated', col);
    END IF;
  END LOOP;
END $$;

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

-- ----------------------------------------------------------------------------
-- c) update_own_profile_cosmetics: the write path that cannot silently drop
-- ----------------------------------------------------------------------------
-- Only the whitelisted cosmetic columns can change; every other key in
-- p_patch is ignored, so xp / hype_points / role flags / pro state can never
-- be touched through this function. A missing key keeps the stored value;
-- an explicit JSON null clears it (unequip).
CREATE OR REPLACE FUNCTION public.update_own_profile_cosmetics(p_patch jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Sign in to save profile cosmetics.');
  END IF;
  IF p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object' THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Invalid cosmetics payload.');
  END IF;

  -- Create the row if the account has none yet (award_xp does the same).
  INSERT INTO public.profiles (id) VALUES (me) ON CONFLICT (id) DO NOTHING;

  UPDATE public.profiles p SET
    name_color        = CASE WHEN p_patch ? 'name_color'        THEN p_patch ->> 'name_color'              ELSE p.name_color        END,
    name_glow         = CASE WHEN p_patch ? 'name_glow'         THEN (p_patch ->> 'name_glow')::boolean     ELSE p.name_glow         END,
    name_font         = CASE WHEN p_patch ? 'name_font'         THEN p_patch ->> 'name_font'               ELSE p.name_font         END,
    name_aura_enabled = CASE WHEN p_patch ? 'name_aura_enabled' THEN (p_patch ->> 'name_aura_enabled')::boolean ELSE p.name_aura_enabled END,
    name_aura_color   = CASE WHEN p_patch ? 'name_aura_color'   THEN p_patch ->> 'name_aura_color'         ELSE p.name_aura_color   END,
    name_aura_key     = CASE WHEN p_patch ? 'name_aura_key'     THEN p_patch ->> 'name_aura_key'           ELSE p.name_aura_key     END,
    active_badge      = CASE WHEN p_patch ? 'active_badge'      THEN p_patch ->> 'active_badge'            ELSE p.active_badge      END,
    chat_flair        = CASE WHEN p_patch ? 'chat_flair'        THEN p_patch ->> 'chat_flair'              ELSE p.chat_flair        END,
    active_icon       = CASE WHEN p_patch ? 'active_icon'       THEN p_patch ->> 'active_icon'             ELSE p.active_icon       END
  WHERE p.id = me;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Profile row could not be updated.');
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.update_own_profile_cosmetics(jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.update_own_profile_cosmetics(jsonb) TO authenticated;
