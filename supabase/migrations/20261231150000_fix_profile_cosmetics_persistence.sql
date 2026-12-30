-- ============================================================================
-- HypeDrop Studio / HypeDrop LIVE - profile cosmetics persistence fix
-- ============================================================================
-- Idempotent: safe to run repeatedly. Run AFTER
--   20261231130000_head_mod_user_management.sql
--
-- Root cause this repairs:
--   The app equips cosmetics (active_icon, name aura, badge, chat flair,
--   name font) with PostgREST upserts. An upsert needs INSERT *and* UPDATE
--   privileges, but this project only grants authenticated column-level
--   UPDATE on the cosmetic columns, so every equip write failed with
--   "permission denied for table profiles". The failure was only logged, and
--   the next profile hydration read the still-NULL database values back over
--   localStorage, so equipped cosmetics disappeared on the next reload.
--
-- Scope:
--   a) profiles - make sure every cosmetic column exists (name_aura_key is
--      ensured for forward compatibility; the app reads name_aura_enabled).
--   b) grants   - authenticated may INSERT its own row (RLS still restricts
--      it to auth.uid() = id and the privileged-column trigger sanitizes
--      server-owned fields) and UPDATE each cosmetic column.
--   c) RLS      - re-assert the owner-only write policies.
-- ============================================================================

ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- a) cosmetic columns (IF NOT EXISTS keeps re-runs and partial schemas clean)
-- ----------------------------------------------------------------------------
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
-- b) grants: own-row INSERT + per-column UPDATE on cosmetics only
-- ----------------------------------------------------------------------------
-- INSERT lets upserts create the caller's row; profiles_insert_own and the
-- privileged-column trigger keep it safe. UPDATE stays column-scoped so
-- xp / hype_points / role flags remain untouchable even at the grant level.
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

-- ----------------------------------------------------------------------------
-- c) RLS: cosmetics are world-readable; only the owner writes their row
-- ----------------------------------------------------------------------------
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
