-- ============================================================================
-- HypeDrop Studio / HypeDrop LIVE - RLS edge cases (profiles INSERT, user_rewards)
-- ============================================================================
-- Idempotent: safe to run repeatedly.
--
-- Run ORDER (important): after
--   20261230120000_harden_public_rls.sql
--   20261231090000_progression.sql
-- This file re-creates public.profiles_protect_privileged_columns(), so it must be the last of the
-- three. Re-running the earlier files afterwards would revert the guard to the older definition.
--
-- Scope:
--   a) profiles  - the privileged columns (is_pro / pro_expires_at / xp / hype_points) are also
--      forced to safe defaults on INSERT, so a client cannot create its own row as PRO with XP.
--   b) user_rewards - clients can no longer fabricate redemptions with a direct INSERT/UPDATE;
--      redemptions happen only through the server-side redeem_reward() function.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- a) profiles: guard privileged columns on INSERT as well as UPDATE
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;

-- Only service_role (and other server contexts) may set the privileged columns. Anonymous and
-- authenticated writers keep the previous values on UPDATE and get safe defaults on INSERT.
CREATE OR REPLACE FUNCTION public.profiles_protect_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.is_pro := false;
    NEW.pro_expires_at := NULL;
    NEW.xp := 0;
    NEW.hype_points := 0;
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

DROP TRIGGER IF EXISTS profiles_protect_privileged_columns_insert ON public.profiles;
CREATE TRIGGER profiles_protect_privileged_columns_insert
  BEFORE INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profiles_protect_privileged_columns();

-- ----------------------------------------------------------------------------
-- b) user_rewards: redemptions only via the server RPC
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.user_rewards ENABLE ROW LEVEL SECURITY;

-- Clients may still read their own redemptions...
DROP POLICY IF EXISTS user_rewards_select_own ON public.user_rewards;
CREATE POLICY user_rewards_select_own ON public.user_rewards
  FOR SELECT
  USING (auth.uid() = user_id);

-- ...but they can neither create nor mutate them directly. Remove the earlier self-write policies
-- and withdraw the write privileges so only the server (service_role / security definer functions
-- such as redeem_reward) can insert or update a redemption.
DROP POLICY IF EXISTS user_rewards_insert_own ON public.user_rewards;
DROP POLICY IF EXISTS user_rewards_update_own ON public.user_rewards;
DROP POLICY IF EXISTS user_rewards_delete_own ON public.user_rewards;

REVOKE INSERT, UPDATE, DELETE ON public.user_rewards FROM anon, authenticated;
