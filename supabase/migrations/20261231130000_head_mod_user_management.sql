-- ============================================================================
-- HypeDrop Studio / HypeDrop LIVE - v1.7.1: Head moderator console
-- ============================================================================
-- Idempotent: safe to run repeatedly. Run AFTER
--   20261231120000_beta_program_and_bug_bounty.sql
--
-- Scope:
--   a) profiles         - is_head_mod / is_developer / is_moderator role flags
--                         (server-owned, added to the privileged-column guard)
--                         and active_icon (user-owned animated name icon).
--   b) founder grant    - hypeab / benelab4222@gmail.com becomes HEAD MOD + MOD.
--   c) admin RPCs       - SECURITY DEFINER head-mod console:
--                           admin_search_users, admin_set_user_roles,
--                           admin_generate_beta_keys, admin_list_beta_keys.
--   d) leaderboards     - get_daily_leaderboard / get_clip_highlights now also
--                         return the equipped active_icon for name flair.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- a) profiles: role flags + animated name icon
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS is_head_mod   boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_developer  boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_moderator  boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS active_icon   text;

-- Column-level grants can leave newer table columns unreadable (PostgREST
-- answers 403). Grant table-level SELECT so quests/rewards/profile columns are
-- all readable by clients.
GRANT SELECT ON public.profiles, public.quests, public.rewards_catalog,
              public.user_quests, public.user_rewards
  TO anon, authenticated;

-- Cosmetic columns stay user-writable even where table-level UPDATE was never
-- granted. Privileged columns are still protected by the trigger below.
DO $$
DECLARE
  col text;
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN
    RETURN;
  END IF;
  FOREACH col IN ARRAY ARRAY[
    'name_color', 'name_glow', 'name_font',
    'name_aura_enabled', 'name_aura_color',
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

-- RLS backstop: even if these tables have RLS enabled without a read policy,
-- catalogs stay publicly readable and per-user rows stay owner-readable so
-- clients never 403. Policy DDL is wrapped in to_regclass checks because
-- DROP/CREATE POLICY abort on a missing table.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['public.quests', 'public.rewards_catalog'] LOOP
    IF to_regclass(t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON %s', 'Public read ' || split_part(t, '.', 2), t);
      EXECUTE format('CREATE POLICY %I ON %s FOR SELECT TO anon, authenticated USING (true)',
                     'Public read ' || split_part(t, '.', 2), t);
    END IF;
  END LOOP;

  FOREACH t IN ARRAY ARRAY['public.user_quests', 'public.user_rewards'] LOOP
    IF to_regclass(t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON %s', 'Own read ' || split_part(t, '.', 2), t);
      EXECUTE format(
        'CREATE POLICY %I ON %s FOR SELECT TO authenticated USING (auth.uid() = user_id)',
        'Own read ' || split_part(t, '.', 2), t);
    END IF;
  END LOOP;
END $$;

-- Quest/reward RPCs live outside the repo migrations; make sure clients can
-- still execute them (Postgres defaults EXECUTE to PUBLIC, this is a no-op
-- safeguard if that was ever revoked). Signatures are checked first because a
-- GRANT on a missing function aborts the script.
DO $$
DECLARE
  fn record;
BEGIN
  FOR fn IN
    SELECT n.nspname AS schema, p.proname AS name,
           pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('increment_quest_progress', 'claim_quest_reward', 'redeem_reward')
  LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.%I(%s) TO authenticated',
                   fn.schema, fn.name, fn.args);
  END LOOP;
END $$;

-- Same guard as the beta migration, plus the new role flags: clients can never
-- grant themselves roles. active_icon stays user-writable on purpose.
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
    NEW.is_head_mod := false;
    NEW.is_developer := false;
    NEW.is_moderator := false;
    RETURN NEW;
  END IF;

  NEW.is_pro := OLD.is_pro;
  NEW.pro_expires_at := OLD.pro_expires_at;
  NEW.xp := OLD.xp;
  NEW.hype_points := OLD.hype_points;
  NEW.is_beta_tester := OLD.is_beta_tester;
  NEW.is_head_mod := OLD.is_head_mod;
  NEW.is_developer := OLD.is_developer;
  NEW.is_moderator := OLD.is_moderator;
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- b) founder account becomes HEAD MOD + moderator
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  founder uuid;
BEGIN
  SELECT u.id INTO founder
  FROM auth.users u
  WHERE lower(coalesce(u.email, '')) = 'benelab4222@gmail.com'
     OR lower(coalesce(u.raw_user_meta_data ->> 'username', '')) = 'hypeab'
  LIMIT 1;

  IF founder IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.profiles (id) VALUES (founder) ON CONFLICT (id) DO NOTHING;
  UPDATE public.profiles p
  SET is_head_mod = true, is_moderator = true
  WHERE p.id = founder;

  -- Keep the legacy moderators roster in sync so existing mod checks still pass.
  IF to_regclass('public.moderators') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'moderators' AND column_name = 'user_id'
     ) THEN
    INSERT INTO public.moderators (user_id)
    VALUES (founder)
    ON CONFLICT DO NOTHING;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- c) admin RPCs (head-mod only, SECURITY DEFINER)
-- ----------------------------------------------------------------------------

-- Caller must be a head moderator.
CREATE OR REPLACE FUNCTION public.is_head_mod()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.is_head_mod
  )
$$;

REVOKE ALL ON FUNCTION public.is_head_mod() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_head_mod() TO authenticated;

-- Search users by username or email. Returns up to 30 recent matches.
CREATE OR REPLACE FUNCTION public.admin_search_users(p_query text DEFAULT '')
RETURNS TABLE (
  id uuid,
  username text,
  email text,
  level int,
  hype_points int,
  is_head_mod boolean,
  is_developer boolean,
  is_moderator boolean,
  is_beta_tester boolean,
  created_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  q text := lower(btrim(coalesce(p_query, '')));
BEGIN
  IF NOT public.is_head_mod() THEN
    RAISE EXCEPTION 'Head moderator access required';
  END IF;

  RETURN QUERY
  SELECT
    u.id,
    coalesce(nullif(u.raw_user_meta_data ->> 'username', ''), 'Player'),
    u.email::text,
    greatest(1, coalesce(f.xp, 0) / 250 + 1)::int,
    coalesce(f.hype_points, 0)::int,
    coalesce(f.is_head_mod, false),
    coalesce(f.is_developer, false),
    coalesce(f.is_moderator, false),
    coalesce(f.is_beta_tester, false),
    u.created_at
  FROM auth.users u
  LEFT JOIN public.profiles f ON f.id = u.id
  WHERE q = ''
     OR lower(coalesce(u.raw_user_meta_data ->> 'username', '')) LIKE '%' || q || '%'
     OR lower(coalesce(u.email, '')) LIKE '%' || q || '%'
  ORDER BY u.created_at DESC
  LIMIT 30;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_search_users(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_search_users(text) TO authenticated;

-- Toggle moderator / developer roles on a profile. Head-mod only.
CREATE OR REPLACE FUNCTION public.admin_set_user_roles(
  p_target_user_id uuid,
  p_is_moderator boolean,
  p_is_developer boolean
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  updated public.profiles%rowtype;
BEGIN
  IF NOT public.is_head_mod() THEN
    RAISE EXCEPTION 'Head moderator access required';
  END IF;
  IF p_target_user_id IS NULL THEN
    RAISE EXCEPTION 'Target user is required';
  END IF;

  INSERT INTO public.profiles (id) VALUES (p_target_user_id) ON CONFLICT (id) DO NOTHING;

  UPDATE public.profiles p
  SET is_moderator = coalesce(p_is_moderator, false),
      is_developer = coalesce(p_is_developer, false)
  WHERE p.id = p_target_user_id
  RETURNING * INTO updated;

  RETURN jsonb_build_object(
    'id', updated.id,
    'is_moderator', updated.is_moderator,
    'is_developer', updated.is_developer,
    'is_head_mod', updated.is_head_mod
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_user_roles(uuid, boolean, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_roles(uuid, boolean, boolean) TO authenticated;

-- Generate invite beta keys. Head-mod only. Count clamps to 1..25.
CREATE OR REPLACE FUNCTION public.admin_generate_beta_keys(
  p_count int DEFAULT 1,
  p_max_uses int DEFAULT 1,
  p_note text DEFAULT NULL
)
RETURNS TABLE (
  code text,
  label text,
  max_uses int,
  uses_count int,
  expires_at timestamptz,
  created_at timestamptz
)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  total int := greatest(1, least(coalesce(p_count, 1), 25));
  uses int := greatest(1, coalesce(p_max_uses, 1));
  i int;
  j int;
  attempt int;
  v_code text;
  v_part text;
BEGIN
  IF NOT public.is_head_mod() THEN
    RAISE EXCEPTION 'Head moderator access required';
  END IF;

  FOR i IN 1..total LOOP
    attempt := 0;
    LOOP
      attempt := attempt + 1;
      v_code := 'HD-BETA-';
      FOR j IN 1..8 LOOP
        v_part := substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
        v_code := v_code || CASE WHEN j = 5 THEN '-' ELSE '' END || v_part;
      END LOOP;
      EXIT WHEN attempt > 10 OR NOT EXISTS (SELECT 1 FROM public.beta_keys k WHERE k.code = v_code);
    END LOOP;
    IF EXISTS (SELECT 1 FROM public.beta_keys k WHERE k.code = v_code) THEN
      RAISE EXCEPTION 'Could not allocate a unique beta key';
    END IF;

    INSERT INTO public.beta_keys (code, label, max_uses)
    VALUES (v_code, nullif(btrim(coalesce(p_note, '')), ''), uses);

    code := v_code;
    label := nullif(btrim(coalesce(p_note, '')), '');
    max_uses := uses;
    uses_count := 0;
    expires_at := NULL;
    created_at := now();
    RETURN NEXT;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_generate_beta_keys(int, int, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_generate_beta_keys(int, int, text) TO authenticated;

-- Recent beta keys with usage info. Head-mod only.
CREATE OR REPLACE FUNCTION public.admin_list_beta_keys()
RETURNS TABLE (
  code text,
  label text,
  max_uses int,
  uses_count int,
  remaining_uses int,
  expires_at timestamptz,
  created_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_head_mod() THEN
    RAISE EXCEPTION 'Head moderator access required';
  END IF;

  RETURN QUERY
  SELECT k.code, k.label, k.max_uses, k.uses_count,
    greatest(k.max_uses - k.uses_count, 0),
    k.expires_at, k.created_at
  FROM public.beta_keys k
  ORDER BY k.created_at DESC
  LIMIT 50;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_beta_keys() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_beta_keys() TO authenticated;

-- ----------------------------------------------------------------------------
-- d) leaderboards/highlights carry the equipped animated name icon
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
  is_beta_tester boolean,
  active_icon text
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
    coalesce(f.is_beta_tester, false),
    nullif(f.active_icon, '')
  FROM ranked r
  JOIN auth.users u ON u.id = r.user_id
  LEFT JOIN public.profiles f ON f.id = r.user_id
  WHERE r.place <= 25 OR r.user_id = auth.uid()
  ORDER BY r.place
$$;

REVOKE ALL ON FUNCTION public.get_daily_leaderboard(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_daily_leaderboard(text) TO anon, authenticated;

DROP FUNCTION IF EXISTS public.get_clip_highlights(text);

CREATE FUNCTION public.get_clip_highlights(p_range text default 'week')
RETURNS TABLE (
  clip_id text,
  title text,
  creator text,
  creator_icon text,
  video_url text,
  created_at timestamptz,
  hypes bigint,
  hyped_by_me boolean
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT c.id::text, c.title::text, c.creator_handle::text,
    (SELECT nullif(p.active_icon, '') FROM public.profiles p
      WHERE p.id::text = c.user_id::text
      LIMIT 1),
    c.video_url::text, c.created_at::timestamptz,
    count(h.user_id), coalesce(bool_or(h.user_id = auth.uid()), false)
  FROM public.clips c
  LEFT JOIN public.clip_hypes h ON h.clip_id = c.id::text
  WHERE c.video_url is not null
    AND c.created_at >= now() - CASE p_range WHEN 'day' THEN interval '1 day' WHEN 'month' THEN interval '30 days' ELSE interval '7 days' END
  GROUP BY c.id, c.title, c.creator_handle, c.video_url, c.created_at, c.user_id
  ORDER BY 7 DESC, 6 DESC
  LIMIT 6
$$;

REVOKE ALL ON FUNCTION public.get_clip_highlights(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_clip_highlights(text) TO anon, authenticated;
