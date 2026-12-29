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
--                         entitlement) reading the live rewards_catalog
--                         (id, title, category, hp_cost, metadata) plus new
--                         seed rows in the allowed categories.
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

-- Users see only their own reports; moderators have a separate read policy.
DROP POLICY IF EXISTS bug_reports_select_own ON public.bug_reports;
CREATE POLICY bug_reports_select_own ON public.bug_reports
  FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS bug_reports_select_moderators ON public.bug_reports;
CREATE POLICY bug_reports_select_moderators ON public.bug_reports
  FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.moderators m WHERE m.user_id = auth.uid()));

-- Users file reports as themselves, always 'pending'. The pending-report cap is
-- enforced by a trigger so the INSERT policy stays non-recursive.
DROP POLICY IF EXISTS bug_reports_insert_own ON public.bug_reports;
CREATE POLICY bug_reports_insert_own ON public.bug_reports
  FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND points_awarded = 0
    AND reviewed_by IS NULL
  );

CREATE OR REPLACE FUNCTION public.bug_reports_enforce_pending_limit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (SELECT count(*) FROM public.bug_reports r
      WHERE r.user_id = NEW.user_id AND r.status = 'pending') >= 5 THEN
    RAISE EXCEPTION 'Too many pending bug reports';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bug_reports_pending_limit ON public.bug_reports;
CREATE TRIGGER bug_reports_pending_limit
  BEFORE INSERT ON public.bug_reports
  FOR EACH ROW EXECUTE FUNCTION public.bug_reports_enforce_pending_limit();

REVOKE UPDATE, DELETE ON public.bug_reports FROM anon, authenticated;
GRANT SELECT, INSERT ON public.bug_reports TO authenticated;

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
-- Live rewards_catalog schema: (id, title, category, hp_cost, metadata jsonb)
-- with category IN ('pro_pass', 'badge', 'chat_perk'). Per-item entitlement
-- details live inside metadata:
--   { "description": "...", "duration_label": "7 days", "days": 7,
--     "permanent": true|false, "effect": "...", "effect_value": "...",
--     "image_url": "..." }
-- ----------------------------------------------------------------------------

-- Enforce the category allow-list (guarded so re-runs stay clean).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'rewards_catalog_category_check'
      AND connamespace = 'public.rewards_catalog'::regnamespace
  ) THEN
    ALTER TABLE public.rewards_catalog
      ADD CONSTRAINT rewards_catalog_category_check
      CHECK (category IN ('pro_pass', 'badge', 'chat_perk'));
  END IF;
END $$;

ALTER TABLE IF EXISTS public.user_rewards
  ADD COLUMN IF NOT EXISTS reward_id  uuid,
  ADD COLUMN IF NOT EXISTS catalog_id uuid,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- Entitlement targets on profiles (used by pro_pass / spotlight effects).
ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS spotlight_expires_at timestamptz;

-- Drop any older uuid-typed overload so PostgREST never sees an ambiguous RPC.
DROP FUNCTION IF EXISTS public.redeem_reward(uuid);

CREATE OR REPLACE FUNCTION public.redeem_reward(p_reward_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
  reward_row public.rewards_catalog%rowtype;
  meta jsonb;
  cost int;
  perm_flag text;
  is_perm boolean;
  v_effect text;
  v_effect_value text;
  v_days int;
BEGIN
  IF me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Sign in to redeem rewards.');
  END IF;

  SELECT * INTO reward_row
  FROM public.rewards_catalog r
  WHERE r.id::text = p_reward_id::text
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'message', 'That reward is not available.');
  END IF;

  meta := coalesce(reward_row.metadata::jsonb, '{}'::jsonb);
  cost := greatest(0, coalesce(reward_row.hp_cost, 0));

  -- metadata.permanent wins; otherwise badges are permanent, everything else is not.
  perm_flag := meta ->> 'permanent';
  v_effect := coalesce(
    nullif(meta ->> 'effect', ''),
    CASE reward_row.category
      WHEN 'pro_pass' THEN 'pro_pass'
      WHEN 'badge' THEN 'badge'
      ELSE 'chat_flair'
    END
  );
  v_effect_value := coalesce(
    nullif(meta ->> 'effect_value', ''),
    nullif(meta ->> 'badge_key', ''),
    reward_row.title
  );
  v_days := greatest(1, coalesce(
    CASE WHEN meta ->> 'days' ~ '^\d+$' THEN (meta ->> 'days')::int END,
    CASE WHEN meta ->> 'duration_days' ~ '^\d+$' THEN (meta ->> 'duration_days')::int END,
    CASE WHEN meta ->> 'duration_hours' ~ '^\d+$' THEN ((meta ->> 'duration_hours')::int / 24) END,
    7
  ));
  is_perm := CASE
    WHEN perm_flag IS NOT NULL THEN perm_flag = 'true'
    ELSE reward_row.category = 'badge' AND v_effect <> 'spotlight'
  END;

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
  IF v_effect = 'pro_pass' THEN
    UPDATE public.profiles p
    SET is_pro = true,
        pro_expires_at = greatest(now(), coalesce(p.pro_expires_at, now())) + make_interval(days => v_days)
    WHERE p.id = me;
  ELSIF v_effect = 'badge' THEN
    UPDATE public.profiles p SET active_badge = v_effect_value WHERE p.id = me;
  ELSIF v_effect = 'name_glow' THEN
    UPDATE public.profiles p SET name_glow = v_effect_value WHERE p.id = me;
  ELSIF v_effect = 'chat_flair' THEN
    UPDATE public.profiles p SET chat_flair = v_effect_value WHERE p.id = me;
  ELSIF v_effect = 'spotlight' THEN
    UPDATE public.profiles p
    SET spotlight_expires_at = now() + interval '24 hours'
    WHERE p.id = me;
  END IF;

  RETURN jsonb_build_object('ok', true, 'message', 'Reward redeemed.');
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_reward(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.redeem_reward(uuid) TO authenticated;

-- Seed the v1.7.0 shop items (idempotent on title).
INSERT INTO public.rewards_catalog (title, category, hp_cost, metadata)
SELECT seed.title, seed.category, seed.hp_cost, seed.metadata::jsonb
FROM (VALUES
  ('Founding Bug Hunter', 'badge', 500,
   '{"description":"Verified bug bounty badge for early contributors to the HypeDrop bug program.","permanent":true,"duration_label":"Permanent","effect":"badge","effect_value":"founding_bug_hunter"}'),
  ('HypeDrop VIP', 'chat_perk', 750,
   '{"description":"Exclusive name glow reserved for HypeDrop VIP members.","permanent":true,"duration_label":"Permanent","effect":"name_glow","effect_value":"vip"}'),
  ('7-Day HypeDrop PRO Pass', 'pro_pass', 1200,
   '{"description":"Seven days of HypeDrop PRO: higher capture quality and premium tools.","permanent":false,"duration_label":"7 days","days":7,"effect":"pro_pass","effect_value":"7"}'),
  ('30-Day HypeDrop PRO Pass', 'pro_pass', 3500,
   '{"description":"Thirty days of HypeDrop PRO: higher capture quality and premium tools.","permanent":false,"duration_label":"30 days","days":30,"effect":"pro_pass","effect_value":"30"}'),
  ('Featured Clip Spotlight (24h)', 'badge', 800,
   '{"description":"Your next published clip is featured in HypeDrop highlights for 24 hours.","permanent":false,"duration_label":"24 hours","effect":"spotlight","effect_value":"24h"}')
) AS seed(title, category, hp_cost, metadata)
WHERE NOT EXISTS (
  SELECT 1 FROM public.rewards_catalog rc WHERE rc.title = seed.title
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
