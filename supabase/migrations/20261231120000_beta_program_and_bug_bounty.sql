-- ============================================================================
-- HypeDrop Studio / HypeDrop LIVE - v1.7.0: Beta program + verified bug bounty
-- ============================================================================
-- Idempotent: safe to run repeatedly. Run AFTER
--   20261230120000_harden_public_rls.sql
--   20261231090000_progression.sql
--   20261231100000_harden_profile_insert_and_rewards.sql
-- This file re-creates public.profiles_protect_privileged_columns() and
-- public.get_daily_leaderboard(text), so it must run last.
--
-- Scope:
--   a) beta_keys        - invite-only keys, service_role only.
--   b) profiles         - is_beta_tester flag, protected like the other
--                         privileged columns (clients can never self-grant it).
--   c) redeem_beta_key  - SECURITY DEFINER RPC that validates a key and flips
--                         is_beta_tester for auth.uid().
--   d) bug_reports      - user-submitted reports with RLS (own rows only,
--                         max 5 pending per user, moderators read all).
--   e) verify_bug_report- moderator/service_role RPC; verified reports award
--                         Hype Points atomically, exactly once.
--   f) redeem_reward    - SECURITY DEFINER shop redemption (Hype Points ->
--                         entitlement) + new rewards_catalog seed rows.
--   g) get_daily_leaderboard - now also returns is_beta_tester for the badge.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- a) beta_keys: invite-only, readable/writable by service_role only
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.beta_keys (
  code        text PRIMARY KEY,
  label       text,
  max_uses    integer NOT NULL DEFAULT 1 CHECK (max_uses > 0),
  uses_count  integer NOT NULL DEFAULT 0 CHECK (uses_count >= 0),
  expires_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.beta_keys ENABLE ROW LEVEL SECURITY;
-- No policies for anon/authenticated: the table is invisible to clients.
-- All access goes through redeem_beta_key() (security definer) or the dashboard.
REVOKE ALL ON public.beta_keys FROM anon, authenticated;

-- ----------------------------------------------------------------------------
-- b) profiles.is_beta_tester + privileged-column guard
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS is_beta_tester boolean NOT NULL DEFAULT false;

-- Same rule as before, plus is_beta_tester: only server-side functions
-- (redeem_beta_key, service_role) may change it.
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
    NEW.is_beta_tester := false;
    RETURN NEW;
  END IF;

  NEW.is_pro := OLD.is_pro;
  NEW.pro_expires_at := OLD.pro_expires_at;
  NEW.xp := OLD.xp;
  NEW.hype_points := OLD.hype_points;
  NEW.is_beta_tester := OLD.is_beta_tester;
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
-- c) redeem_beta_key(p_code): validate + redeem an invite key
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.redeem_beta_key(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
  key_row public.beta_keys%rowtype;
BEGIN
  IF me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Sign in to redeem a beta key.');
  END IF;

  SELECT * INTO key_row
  FROM public.beta_keys k
  WHERE upper(k.code) = upper(btrim(coalesce(p_code, '')))
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'message', 'That beta key is not valid.');
  END IF;
  IF key_row.expires_at IS NOT NULL AND key_row.expires_at <= now() THEN
    RETURN jsonb_build_object('ok', false, 'message', 'That beta key has expired.');
  END IF;
  IF key_row.uses_count >= key_row.max_uses THEN
    RETURN jsonb_build_object('ok', false, 'message', 'That beta key has already been fully redeemed.');
  END IF;

  UPDATE public.beta_keys k
  SET uses_count = uses_count + 1
  WHERE k.code = key_row.code;

  INSERT INTO public.profiles (id) VALUES (me) ON CONFLICT (id) DO NOTHING;
  UPDATE public.profiles p SET is_beta_tester = true WHERE p.id = me;

  RETURN jsonb_build_object('ok', true, 'message', 'Beta key redeemed. Welcome to the BETA TESTER program!');
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_beta_key(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.redeem_beta_key(text) TO authenticated;

-- ----------------------------------------------------------------------------
-- d) bug_reports: users file reports, moderators review them
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bug_reports (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  title        text NOT NULL,
  description  text NOT NULL,
  severity     text NOT NULL DEFAULT 'minor' CHECK (severity IN ('minor', 'major', 'critical')),
  diagnostics  jsonb NOT NULL DEFAULT '{}'::jsonb,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
  points_awarded integer NOT NULL DEFAULT 0,
  reviewed_by  uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  reviewed_at  timestamptz
);

CREATE INDEX IF NOT EXISTS bug_reports_user_created ON public.bug_reports (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS bug_reports_status ON public.bug_reports (status, created_at DESC);

ALTER TABLE public.bug_reports ENABLE ROW LEVEL SECURITY;

-- Users see only their own reports; moderators see everything.
DROP POLICY IF EXISTS bug_reports_select_own ON public.bug_reports;
CREATE POLICY bug_reports_select_own ON public.bug_reports
  FOR SELECT
  USING (
    auth.uid() = user_id
    OR EXISTS (SELECT 1 FROM public.moderators m WHERE m.user_id = auth.uid())
  );

-- Users file reports as themselves, always 'pending', and never hold more
-- than 5 pending reports at once (the bounty would otherwise be farmable).
DROP POLICY IF EXISTS bug_reports_insert_own ON public.bug_reports;
CREATE POLICY bug_reports_insert_own ON public.bug_reports
  FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND points_awarded = 0
    AND reviewed_by IS NULL
    AND (SELECT count(*) FROM public.bug_reports r
         WHERE r.user_id = auth.uid() AND r.status = 'pending') < 5
  );

REVOKE UPDATE, DELETE ON public.bug_reports FROM anon, authenticated;

-- ----------------------------------------------------------------------------
-- e) verify_bug_report: moderator-only review that pays out Hype Points
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_bug_report(
  p_report_id uuid,
  p_status text,
  p_points integer DEFAULT 100
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  report_row public.bug_reports%rowtype;
  is_mod boolean;
  award int := greatest(0, least(coalesce(p_points, 0), 1000));
BEGIN
  -- service_role calls have no auth.uid(); moderators are checked by roster.
  is_mod := auth.role() = 'service_role'
    OR EXISTS (SELECT 1 FROM public.moderators m WHERE m.user_id = auth.uid());
  IF NOT is_mod THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Only moderators can review bug reports.');
  END IF;

  IF p_status NOT IN ('verified', 'rejected') THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Status must be verified or rejected.');
  END IF;

  SELECT * INTO report_row
  FROM public.bug_reports r
  WHERE r.id = p_report_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Report not found.');
  END IF;
  IF report_row.status <> 'pending' THEN
    RETURN jsonb_build_object('ok', false, 'message', 'That report was already reviewed.');
  END IF;

  UPDATE public.bug_reports r
  SET status = p_status,
      points_awarded = CASE WHEN p_status = 'verified' THEN award ELSE 0 END,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  WHERE r.id = p_report_id;

  IF p_status = 'verified' AND award > 0 THEN
    UPDATE public.profiles p
    SET hype_points = coalesce(p.hype_points, 0) + award
    WHERE p.id = report_row.user_id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'status', p_status, 'points_awarded', CASE WHEN p_status = 'verified' THEN award ELSE 0 END);
END;
$$;

REVOKE ALL ON FUNCTION public.verify_bug_report(uuid, text, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.verify_bug_report(uuid, text, integer) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- f) redeem_reward + rewards_catalog seeds
-- ----------------------------------------------------------------------------
-- Make sure every column the shop UI / RPC can read exists.
ALTER TABLE IF EXISTS public.rewards_catalog
  ADD COLUMN IF NOT EXISTS cost_hp     integer,
  ADD COLUMN IF NOT EXISTS cost        integer,
  ADD COLUMN IF NOT EXISTS price_hp    integer,
  ADD COLUMN IF NOT EXISTS price       integer,
  ADD COLUMN IF NOT EXISTS duration_label text,
  ADD COLUMN IF NOT EXISTS duration_days  integer,
  ADD COLUMN IF NOT EXISTS duration_hours integer,
  ADD COLUMN IF NOT EXISTS is_permanent   boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS permanent      boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS image_url      text,
  ADD COLUMN IF NOT EXISTS is_active      boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS effect         text,
  ADD COLUMN IF NOT EXISTS effect_value   text;

ALTER TABLE IF EXISTS public.user_rewards
  ADD COLUMN IF NOT EXISTS reward_id  uuid,
  ADD COLUMN IF NOT EXISTS catalog_id uuid,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- Entitlement targets on profiles (used by pro_pass / spotlight effects).
ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS spotlight_expires_at timestamptz;

CREATE OR REPLACE FUNCTION public.redeem_reward(p_reward_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
  reward_row public.rewards_catalog%rowtype;
  cost int;
  is_perm boolean;
  days int;
BEGIN
  IF me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Sign in to redeem rewards.');
  END IF;

  SELECT * INTO reward_row
  FROM public.rewards_catalog r
  WHERE r.id::text = p_reward_id::text
    AND coalesce(r.is_active, true)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'message', 'That reward is not available.');
  END IF;

  cost := greatest(
    coalesce(nullif(reward_row.cost_hp, 0), 0),
    coalesce(nullif(reward_row.cost, 0), 0),
    coalesce(nullif(reward_row.price_hp, 0), 0),
    coalesce(nullif(reward_row.price, 0), 0)
  );

  is_perm := coalesce(reward_row.is_permanent, false)
    OR coalesce(reward_row.permanent, false)
    OR (reward_row.duration_days IS NULL
        AND coalesce(reward_row.duration_hours, 0) = 0
        AND coalesce(reward_row.duration_label, '') IN ('', 'Permanent'));

  INSERT INTO public.profiles (id) VALUES (me) ON CONFLICT (id) DO NOTHING;

  -- Permanent rewards can only be owned once.
  IF is_perm AND EXISTS (
    SELECT 1 FROM public.user_rewards ur
    WHERE ur.user_id = me
      AND (ur.reward_id = p_reward_id OR ur.catalog_id = p_reward_id)
  ) THEN
    RETURN jsonb_build_object('ok', false, 'message', 'You already own that reward.');
  END IF;

  -- Atomic balance check + deduction.
  UPDATE public.profiles p
  SET hype_points = coalesce(p.hype_points, 0) - cost
  WHERE p.id = me
    AND coalesce(p.hype_points, 0) >= cost;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Not enough Hype Points for that reward.');
  END IF;

  INSERT INTO public.user_rewards (user_id, reward_id, catalog_id)
  VALUES (me, p_reward_id, p_reward_id);

  -- Apply the entitlement.
  IF reward_row.effect = 'pro_pass' THEN
    days := greatest(1, coalesce(nullif(reward_row.effect_value, '')::int, coalesce(reward_row.duration_days, 7)));
    UPDATE public.profiles p
    SET is_pro = true,
        pro_expires_at = greatest(now(), coalesce(p.pro_expires_at, now())) + make_interval(days => days)
    WHERE p.id = me;
  ELSIF reward_row.effect = 'badge' THEN
    UPDATE public.profiles p SET active_badge = reward_row.effect_value WHERE p.id = me;
  ELSIF reward_row.effect = 'name_glow' THEN
    UPDATE public.profiles p SET name_glow = reward_row.effect_value WHERE p.id = me;
  ELSIF reward_row.effect = 'spotlight' THEN
    UPDATE public.profiles p
    SET spotlight_expires_at = now() + interval '24 hours'
    WHERE p.id = me;
  END IF;

  RETURN jsonb_build_object('ok', true, 'message', 'Reward redeemed.');
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_reward(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.redeem_reward(uuid) TO authenticated;

-- Seed the v1.7.0 shop items (idempotent on name).
INSERT INTO public.rewards_catalog
  (name, description, cost_hp, duration_label, duration_days, is_permanent, permanent, is_active, effect, effect_value)
SELECT * FROM (VALUES
  ('Founding Bug Hunter',
   'Verified bug bounty badge for early contributors to the HypeDrop bug program.',
   500, 'Permanent', NULL::int, true, true, true, 'badge', 'founding_bug_hunter'),
  ('HypeDrop VIP',
   'Exclusive name glow reserved for HypeDrop VIP members.',
   750, 'Permanent', NULL::int, true, true, true, 'name_glow', 'vip'),
  ('7-Day HypeDrop PRO Pass',
   'Seven days of HypeDrop PRO: higher capture quality and premium tools.',
   1200, '7 days', 7, false, false, true, 'pro_pass', '7'),
  ('30-Day HypeDrop PRO Pass',
   'Thirty days of HypeDrop PRO: higher capture quality and premium tools.',
   3500, '30 days', 30, false, false, true, 'pro_pass', '30'),
  ('Featured Clip Spotlight (24h)',
   'Your next published clip is featured in HypeDrop highlights for 24 hours.',
   800, '24 hours', NULL::int, false, false, true, 'spotlight', '24h')
) AS seed(name, description, cost_hp, duration_label, duration_days, is_permanent, permanent, is_active, effect, effect_value)
WHERE NOT EXISTS (
  SELECT 1 FROM public.rewards_catalog rc WHERE rc.name = seed.name
);

-- ----------------------------------------------------------------------------
-- g) Leaderboard returns is_beta_tester for the BETA TESTER badge.
--    (Return type changes, so the function is dropped and recreated.)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_daily_leaderboard(text);

CREATE FUNCTION public.get_daily_leaderboard(p_range text default 'today')
RETURNS TABLE (
  place bigint,
  user_id uuid,
  username text,
  level int,
  quests bigint,
  xp bigint,
  is_me boolean,
  is_beta_tester boolean
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  WITH span AS (
    SELECT CASE p_range
      WHEN 'today' THEN (now() AT TIME ZONE 'utc')::date
      WHEN 'week' THEN date_trunc('week', now() AT TIME ZONE 'utc')::date
      ELSE date '2000-01-01' END AS since
  ), days AS (
    SELECT s.user_id, s.day, count(*) AS quests, sum(s.xp) + CASE WHEN count(*) = 3 THEN 100 ELSE 0 END AS xp, max(s.finished_at) AS last
    FROM public.daily_quest_scores s, span WHERE s.day >= span.since
    GROUP BY s.user_id, s.day
  ), people AS (
    SELECT d.user_id, sum(d.quests)::bigint AS quests, sum(d.xp)::bigint AS xp, max(d.last) AS last FROM days d GROUP BY d.user_id
  ), ranked AS (
    SELECT row_number() OVER (ORDER BY p.xp DESC, p.last, p.user_id) AS place, p.* FROM people p
  )
  SELECT r.place, r.user_id, coalesce(nullif(u.raw_user_meta_data ->> 'username', ''), 'Player'),
    (coalesce(f.xp, 0) / 250 + 1)::int, r.quests, r.xp, r.user_id = auth.uid(),
    coalesce(f.is_beta_tester, false)
  FROM ranked r
  JOIN auth.users u ON u.id = r.user_id
  LEFT JOIN public.profiles f ON f.id = r.user_id
  WHERE r.place <= 25 OR r.user_id = auth.uid()
  ORDER BY r.place
$$;

REVOKE ALL ON FUNCTION public.get_daily_leaderboard(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_daily_leaderboard(text) TO anon, authenticated;
