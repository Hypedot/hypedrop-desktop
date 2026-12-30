-- ============================================================================
-- HypeDrop Studio / HypeDrop LIVE - cosmetic entitlement enforcement
-- ============================================================================
-- Idempotent: safe to run repeatedly. Run AFTER
--   20261231160000_fix_profiles_trigger_and_cosmetics.sql
--
-- Schema tolerance (important):
--   public.profiles on the supported project has NO is_pro column - the
--   renderer derives PRO from pro_expires_at only (see profileProgress.ts,
--   which never selects is_pro because PostgREST would answer 400). Every
--   rule below therefore reads privileged values through to_jsonb(OLD/NEW),
--   which yields NULL for columns that do not exist instead of raising
--   "record has no field". The same repair is applied to
--   profiles_protect_privileged_columns(): it is regenerated listing ONLY the
--   privileged columns that actually exist, so an authenticated write can no
--   longer crash on a missing is_pro.
--
-- PRO definition (single source of truth, matches the client):
--   pro_expires_at in the future, OR an unexpired head-mod/developer/
--   moderator role flag, OR a legacy is_pro boolean with NO pro_expires_at
--   recorded (lifetime grant). A stale is_pro=true combined with an EXPIRED
--   pro_expires_at grants nothing - expired PRO passes cannot retain PRO.
--
-- Problem this repairs:
--   Cosmetic columns on public.profiles (active_icon, active_badge,
--   chat_flair, name_glow, name_color, name_aura_*, name_font) are writable
--   through column-level UPDATE grants AND through the
--   update_own_profile_cosmetics RPC. Neither path checked WHO is allowed to
--   equip WHAT, so any signed-in client could:
--     * set active_icon (a PRO perk) without PRO,
--     * equip reward-only values (badges, chat flairs, the VIP name glow)
--       without owning the matching user_rewards redemption,
--     * bypass the level gates the UI enforces (name color L3, aura L5,
--       name font L7).
--
-- Fix:
--   a) public.profile_cosmetic_write_error(...) - shared validator returning
--      NULL when the write is allowed or a human-readable reason otherwise.
--      It only ever sees TRUSTED authority values (the pre-update row for
--      UPDATE, safe defaults for INSERT) so a client cannot smuggle a fake
--      xp / pro state through the same statement.
--   b) profiles_enforce_cosmetic_entitlements trigger - rejects direct
--      INSERT/UPDATE writes from anon/authenticated that fail validation.
--      SECURITY DEFINER paths (redeem_reward, admin RPCs, service_role) are
--      untouched: current_user is not anon/authenticated there, and values
--      that are NOT DISTINCT FROM the stored ones always pass, so existing
--      legitimate cosmetics and moderator-granted items are preserved.
--   c) update_own_profile_cosmetics is re-created with the same validation
--      and returns ok=false + message instead of raising, matching the
--      client's existing payload handling.
--   d) profiles_protect_privileged_columns is regenerated against the actual
--      column set (see above).
--   e) redeem_reward is re-created so PRO passes only extend
--      pro_expires_at (never a stale is_pro boolean) and the VIP name-glow
--      reward writes the boolean name_glow/name_aura_enabled flags instead
--      of the text 'vip' that a boolean column cannot store.
--
-- Level gates mirror the renderer UI: name color L3, name aura L5,
-- name aura color L3, name font L7 (Inter is the free default). Reward fields
-- require a user_rewards row whose rewards_catalog metadata resolves to the
-- same effect/effect_value redeem_reward() would have applied.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- a) shared validator: NULL = allowed, otherwise the rejection reason
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.profile_owns_reward_effect(p_user uuid, p_effect text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF to_regclass('public.user_rewards') IS NULL
     OR to_regclass('public.rewards_catalog') IS NULL THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1
    FROM public.user_rewards ur
    JOIN public.rewards_catalog rc
      ON rc.id::text = ur.reward_id::text
      OR rc.id::text = ur.catalog_id::text
    WHERE ur.user_id = p_user
      AND coalesce(
            nullif(rc.metadata::jsonb ->> 'effect', ''),
            CASE rc.category
              WHEN 'pro_pass' THEN 'pro_pass'
              WHEN 'badge' THEN 'badge'
              ELSE 'chat_flair'
            END
          ) = p_effect
  );
END;
$$;

REVOKE ALL ON FUNCTION public.profile_owns_reward_effect(uuid, text) FROM public, anon;
REVOKE ALL ON FUNCTION public.profile_owns_reward_effect(uuid, text) FROM authenticated;

CREATE OR REPLACE FUNCTION public.profile_cosmetic_write_error(
  p_user uuid,
  p_field text,
  p_new text,
  p_is_pro boolean,
  p_level int
)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_effect text;
  v_owned boolean;
  v_glow_key text;
BEGIN
  -- The validator is callable by the invoker trigger. Never let direct RPC
  -- callers use it to probe another account's reward ownership.
  IF auth.uid() IS DISTINCT FROM p_user OR p_user IS NULL THEN
    RETURN 'Cosmetic changes must belong to the signed-in account.';
  END IF;
  IF p_field IN ('name_glow', 'name_aura_enabled') AND p_new IS NOT NULL
     AND lower(btrim(p_new)) NOT IN ('true', 't', '1', 'yes', 'on', 'false', 'f', '0', 'no', 'off') THEN
    RETURN 'Name aura flags must be boolean.';
  END IF;
  -- Unequip / clear is always allowed.
  IF p_new IS NULL OR btrim(p_new) = '' THEN
    RETURN NULL;
  END IF;

  IF p_field = 'name_aura_key' THEN
    RETURN 'Custom aura keys are not supported.';
  END IF;

  -- name_glow is a boolean column, never a reward key.
  IF p_field = 'name_glow' THEN
    v_glow_key := lower(btrim(p_new));
    IF v_glow_key IN ('false', 'f', '0', 'no', 'off') THEN
      RETURN NULL;
    END IF;
    IF v_glow_key IN ('true', 't', '1', 'yes', 'on') THEN
      IF coalesce(p_level, 1) >= 5 THEN
        RETURN NULL;
      END IF;
      IF public.profile_owns_reward_effect(p_user, 'name_glow') THEN
        RETURN NULL;
      END IF;
      RETURN 'The name glow unlocks at level 5 or with the VIP reward.';
    END IF;
    RETURN 'Name glow must be a boolean.';
  END IF;

  v_effect := CASE p_field
    WHEN 'active_badge' THEN 'badge'
    WHEN 'chat_flair' THEN 'chat_flair'
    WHEN 'name_glow' THEN 'name_glow'
    ELSE NULL
  END;

  IF v_effect IS NOT NULL THEN
    -- Reward-keyed values must match an owned redemption exactly (same
    -- effect/effect_value resolution redeem_reward applies).
    SELECT EXISTS (
      SELECT 1
      FROM public.user_rewards ur
      JOIN public.rewards_catalog rc
        ON rc.id::text = ur.reward_id::text
        OR rc.id::text = ur.catalog_id::text
      WHERE ur.user_id = p_user
        AND coalesce(
              nullif(rc.metadata::jsonb ->> 'effect', ''),
              CASE rc.category
                WHEN 'pro_pass' THEN 'pro_pass'
                WHEN 'badge' THEN 'badge'
                ELSE 'chat_flair'
              END
            ) = v_effect
        AND coalesce(
              nullif(rc.metadata::jsonb ->> 'effect_value', ''),
              nullif(rc.metadata::jsonb ->> 'badge_key', ''),
              rc.title
            ) = p_new
    ) INTO v_owned;
    IF NOT v_owned THEN
      RETURN format('That %s is a reward you have not unlocked.',
        CASE p_field WHEN 'active_badge' THEN 'badge' WHEN 'chat_flair' THEN 'chat flair' ELSE 'name glow' END);
    END IF;
    RETURN NULL;
  END IF;

  IF p_field = 'active_icon' AND NOT coalesce(p_is_pro, false) THEN
    RETURN 'Animated name icons require HypeDrop PRO.';
  END IF;

  IF p_field = 'name_color' AND coalesce(p_level, 1) < 3
     AND lower(btrim(p_new)) <> '#06b6d4' THEN
    RETURN 'Custom name colors unlock at level 3.';
  END IF;

  IF p_field = 'name_aura_enabled' AND lower(btrim(p_new)) IN ('true', 't', '1', 'yes', 'on') THEN
    IF coalesce(p_level, 1) >= 5 THEN
      RETURN NULL;
    END IF;
    -- A name_glow reward (e.g. the VIP pass) entitles its owner to the aura
    -- it granted, even below level 5.
    IF public.profile_owns_reward_effect(p_user, 'name_glow') THEN
      RETURN NULL;
    END IF;
    RETURN 'The name aura unlocks at level 5.';
  END IF;

  IF p_field = 'name_aura_color' AND coalesce(p_level, 1) < 3 THEN
    -- The default aura color is free; a name_glow reward (VIP pass) also
    -- entitles its owner to pick an aura color below level 3.
    IF lower(btrim(p_new)) = '#06b6d4' THEN
      RETURN NULL;
    END IF;
    IF public.profile_owns_reward_effect(p_user, 'name_glow') THEN
      RETURN NULL;
    END IF;
    RETURN 'Name aura colors unlock at level 3.';
  END IF;

  IF p_field = 'name_font' AND coalesce(p_level, 1) < 7
     AND lower(btrim(p_new)) <> 'inter' THEN
    RETURN 'Name fonts unlock at level 7.';
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.profile_cosmetic_write_error(uuid, text, text, boolean, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.profile_cosmetic_write_error(uuid, text, text, boolean, integer) TO authenticated;

-- ----------------------------------------------------------------------------
-- b) entitlement trigger: same rules for direct table writes
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.profiles_enforce_cosmetic_entitlements()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_row jsonb;
  v_is_pro boolean;
  v_level int;
  v_err text;
BEGIN
  -- Server-side writers (security definer RPCs, service_role, dashboard)
  -- are trusted: redeem_reward and the admin console must keep working.
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- The privileged-column trigger forces xp/pro/role flags to safe
    -- defaults on INSERT, so evaluate entitlements as a fresh level-1 user.
    v_is_pro := false;
    v_level := 1;
  ELSE
    -- ALWAYS trust OLD, never NEW: the privileged-column trigger restores
    -- server-owned columns from OLD, so NEW could carry client-supplied
    -- values that would fake a higher level or PRO status. to_jsonb keeps
    -- this working on schemas where optional columns (is_pro, role flags)
    -- do not exist.
    v_row := to_jsonb(OLD);
    v_is_pro := coalesce((v_row ->> 'pro_expires_at')::timestamptz > now(), false)
      OR coalesce((v_row ->> 'is_head_mod')::boolean, false)
      OR coalesce((v_row ->> 'is_developer')::boolean, false)
      OR coalesce((v_row ->> 'is_moderator')::boolean, false)
      -- Legacy is_pro only counts while NO expiry is recorded; combined with
      -- an expired pro_expires_at it must not retain PRO privileges.
      OR (coalesce((v_row ->> 'is_pro')::boolean, false)
          AND v_row ->> 'pro_expires_at' IS NULL);
    v_level := greatest(1, floor(coalesce((v_row ->> 'xp')::numeric, 0) / 250) + 1);
  END IF;

  -- Each check only fires when the column actually changes; stored values
  -- (including cosmetics granted before this rule existed) always pass.
  IF (TG_OP = 'INSERT' AND NEW.active_icon IS NOT NULL)
     OR (TG_OP = 'UPDATE' AND NEW.active_icon IS DISTINCT FROM OLD.active_icon) THEN
    v_err := public.profile_cosmetic_write_error(NEW.id, 'active_icon', NEW.active_icon, v_is_pro, v_level);
    IF v_err IS NOT NULL THEN RAISE EXCEPTION '%', v_err; END IF;
  END IF;

  IF (TG_OP = 'INSERT' AND NEW.active_badge IS NOT NULL)
     OR (TG_OP = 'UPDATE' AND NEW.active_badge IS DISTINCT FROM OLD.active_badge) THEN
    v_err := public.profile_cosmetic_write_error(NEW.id, 'active_badge', NEW.active_badge, v_is_pro, v_level);
    IF v_err IS NOT NULL THEN RAISE EXCEPTION '%', v_err; END IF;
  END IF;

  IF (TG_OP = 'INSERT' AND NEW.chat_flair IS NOT NULL)
     OR (TG_OP = 'UPDATE' AND NEW.chat_flair IS DISTINCT FROM OLD.chat_flair) THEN
    v_err := public.profile_cosmetic_write_error(NEW.id, 'chat_flair', NEW.chat_flair, v_is_pro, v_level);
    IF v_err IS NOT NULL THEN RAISE EXCEPTION '%', v_err; END IF;
  END IF;

  IF (TG_OP = 'INSERT' AND NEW.name_glow IS NOT NULL)
     OR (TG_OP = 'UPDATE' AND NEW.name_glow::text IS DISTINCT FROM OLD.name_glow::text) THEN
    v_err := public.profile_cosmetic_write_error(NEW.id, 'name_glow', NEW.name_glow::text, v_is_pro, v_level);
    IF v_err IS NOT NULL THEN RAISE EXCEPTION '%', v_err; END IF;
  END IF;

  IF (TG_OP = 'INSERT' AND NEW.name_color IS NOT NULL)
     OR (TG_OP = 'UPDATE' AND NEW.name_color IS DISTINCT FROM OLD.name_color) THEN
    v_err := public.profile_cosmetic_write_error(NEW.id, 'name_color', NEW.name_color, v_is_pro, v_level);
    IF v_err IS NOT NULL THEN RAISE EXCEPTION '%', v_err; END IF;
  END IF;

  IF (TG_OP = 'INSERT' AND NEW.name_aura_enabled IS NOT NULL)
     OR (TG_OP = 'UPDATE' AND NEW.name_aura_enabled::text IS DISTINCT FROM OLD.name_aura_enabled::text) THEN
    v_err := public.profile_cosmetic_write_error(NEW.id, 'name_aura_enabled', NEW.name_aura_enabled::text, v_is_pro, v_level);
    IF v_err IS NOT NULL THEN RAISE EXCEPTION '%', v_err; END IF;
  END IF;

  IF (TG_OP = 'INSERT' AND NEW.name_aura_color IS NOT NULL)
     OR (TG_OP = 'UPDATE' AND NEW.name_aura_color IS DISTINCT FROM OLD.name_aura_color) THEN
    v_err := public.profile_cosmetic_write_error(NEW.id, 'name_aura_color', NEW.name_aura_color, v_is_pro, v_level);
    IF v_err IS NOT NULL THEN RAISE EXCEPTION '%', v_err; END IF;
  END IF;

  IF (TG_OP = 'INSERT' AND NEW.name_font IS NOT NULL)
     OR (TG_OP = 'UPDATE' AND NEW.name_font IS DISTINCT FROM OLD.name_font) THEN
    v_err := public.profile_cosmetic_write_error(NEW.id, 'name_font', NEW.name_font, v_is_pro, v_level);
    IF v_err IS NOT NULL THEN RAISE EXCEPTION '%', v_err; END IF;
  END IF;

  IF (TG_OP = 'INSERT' AND NEW.name_aura_key IS NOT NULL)
     OR (TG_OP = 'UPDATE' AND NEW.name_aura_key IS DISTINCT FROM OLD.name_aura_key) THEN
    v_err := public.profile_cosmetic_write_error(NEW.id, 'name_aura_key', NEW.name_aura_key, v_is_pro, v_level);
    IF v_err IS NOT NULL THEN RAISE EXCEPTION '%', v_err; END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Only install the trigger when every gated column exists; the cosmetics
-- migration above guarantees they do, this keeps partial schemas safe.
-- is_pro / role flags are intentionally NOT required: they are read through
-- to_jsonb and simply evaluate as absent on schemas without them.
DO $$
DECLARE
  missing text;
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN
    RETURN;
  END IF;
  SELECT string_agg(col, ', ') INTO missing
  FROM (VALUES
    ('active_icon'), ('active_badge'), ('chat_flair'), ('name_glow'),
    ('name_color'), ('name_aura_enabled'), ('name_aura_color'), ('name_aura_key'), ('name_font'),
    ('xp'), ('pro_expires_at')
  ) AS needed(col)
  WHERE NOT EXISTS (
    SELECT 1 FROM information_schema.columns c
    WHERE c.table_schema = 'public' AND c.table_name = 'profiles' AND c.column_name = needed.col
  );
  IF missing IS NOT NULL THEN
    RAISE NOTICE 'profiles cosmetic trigger skipped; missing columns: %', missing;
    RETURN;
  END IF;

  DROP TRIGGER IF EXISTS profiles_enforce_cosmetic_entitlements ON public.profiles;
  CREATE TRIGGER profiles_enforce_cosmetic_entitlements
    BEFORE INSERT OR UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.profiles_enforce_cosmetic_entitlements();
END $$;

-- ----------------------------------------------------------------------------
-- c) update_own_profile_cosmetics: validate before writing, report ok=false
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_own_profile_cosmetics(p_patch jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
  cur jsonb;
  v_key text;
  v_new text;
  v_err text;
  v_is_pro boolean;
  v_level int;
BEGIN
  IF me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Sign in to save profile cosmetics.');
  END IF;
  IF p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object' THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Invalid cosmetics payload.');
  END IF;

  -- Create the row if the account has none yet (award_xp does the same).
  INSERT INTO public.profiles (id) VALUES (me) ON CONFLICT (id) DO NOTHING;
  SELECT to_jsonb(p) INTO cur FROM public.profiles p WHERE p.id = me;

  -- Entitlement checks run against the STORED row: xp / pro / role flags are
  -- server-owned, so the caller cannot fake them through the patch. to_jsonb
  -- keeps this working when optional columns (is_pro, role flags) are absent.
  v_is_pro := coalesce((cur ->> 'pro_expires_at')::timestamptz > now(), false)
    OR coalesce((cur ->> 'is_head_mod')::boolean, false)
    OR coalesce((cur ->> 'is_developer')::boolean, false)
    OR coalesce((cur ->> 'is_moderator')::boolean, false)
    OR (coalesce((cur ->> 'is_pro')::boolean, false)
        AND cur ->> 'pro_expires_at' IS NULL);
  v_level := greatest(1, floor(coalesce((cur ->> 'xp')::numeric, 0) / 250) + 1);

  FOR v_key IN SELECT jsonb_object_keys(p_patch) LOOP
    IF v_key IN ('active_icon', 'active_badge', 'chat_flair', 'name_glow',
                 'name_color', 'name_aura_enabled', 'name_aura_color', 'name_aura_key', 'name_font') THEN
      v_new := p_patch ->> v_key;
      IF v_new IS DISTINCT FROM (cur ->> v_key) THEN
        v_err := public.profile_cosmetic_write_error(me, v_key, v_new, v_is_pro, v_level);
        IF v_err IS NOT NULL THEN
          RETURN jsonb_build_object('ok', false, 'message', v_err);
        END IF;
      END IF;
    END IF;
  END LOOP;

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

-- ----------------------------------------------------------------------------
-- d) profiles_protect_privileged_columns: regenerate against the columns that
--    actually exist. The previous definition assigned NEW.is_pro /
--    OLD.is_pro unconditionally; on the supported schema (no is_pro column)
--    every anon/authenticated INSERT or UPDATE on profiles raised
--    "record \"new\" has no field \"is_pro\"", breaking the client's direct
--    write fallback. The generated body only touches privileged columns
--    present in information_schema, preserving the same protection.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_insert text := '';
  v_update text := '';
  v_default text;
  r record;
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN
    RETURN;
  END IF;

  FOR r IN
    SELECT c.column_name, c.data_type
    FROM information_schema.columns c
    WHERE c.table_schema = 'public' AND c.table_name = 'profiles'
      AND c.column_name IN (
        'is_pro', 'pro_expires_at', 'xp', 'hype_points',
        'is_beta_tester', 'is_head_mod', 'is_developer', 'is_moderator'
      )
    ORDER BY c.column_name
  LOOP
    v_default := CASE r.data_type
      WHEN 'boolean' THEN 'false'
      WHEN 'timestamp with time zone' THEN 'NULL'
      WHEN 'timestamp without time zone' THEN 'NULL'
      ELSE '0'
    END;
    v_insert := v_insert || format('NEW.%I := %s;', r.column_name, v_default);
    v_update := v_update || format('NEW.%I := OLD.%I;', r.column_name, r.column_name);
  END LOOP;

  EXECUTE format(
    'CREATE OR REPLACE FUNCTION public.profiles_protect_privileged_columns()
     RETURNS trigger LANGUAGE plpgsql SET search_path = ''''
     AS %L',
    'BEGIN'
    || ' IF current_user NOT IN (''anon'',''authenticated'') THEN RETURN NEW; END IF;'
    || ' IF TG_OP = ''INSERT'' THEN ' || v_insert || ' RETURN NEW; END IF;'
    || v_update || ' RETURN NEW; END;'
  );
END $$;

-- Re-create both triggers so the regenerated function is what actually runs.
DO $$
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN
    RETURN;
  END IF;
  DROP TRIGGER IF EXISTS profiles_protect_privileged_columns ON public.profiles;
  CREATE TRIGGER profiles_protect_privileged_columns
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.profiles_protect_privileged_columns();
  DROP TRIGGER IF EXISTS profiles_protect_privileged_columns_insert ON public.profiles;
  CREATE TRIGGER profiles_protect_privileged_columns_insert
    BEFORE INSERT ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.profiles_protect_privileged_columns();
END $$;

-- ----------------------------------------------------------------------------
-- e) redeem_reward: PRO passes extend pro_expires_at only (a stale is_pro
--    boolean must never outlive the pass), and the VIP name-glow reward
--    writes the boolean aura flags - name_glow is boolean, it cannot store
--    the text 'vip'. Ownership still lives in user_rewards, which is what
--    the entitlement validator checks for re-equipping.
-- ----------------------------------------------------------------------------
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
  v_duration interval;
BEGIN
  IF me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Sign in to redeem rewards.');
  END IF;

  SELECT * INTO reward_row
  FROM public.rewards_catalog r
  WHERE r.id::text = p_reward_id::text
  LIMIT 1;

  IF NOT FOUND OR coalesce(to_jsonb(reward_row) ->> 'is_active', 'true') = 'false'
     OR coalesce(to_jsonb(reward_row) ->> 'active', 'true') = 'false'
     OR coalesce(to_jsonb(reward_row) ->> 'enabled', 'true') = 'false' THEN
    RETURN jsonb_build_object('ok', false, 'message', 'That reward is not available.');
  END IF;

  meta := coalesce(reward_row.metadata::jsonb, '{}'::jsonb);
  cost := greatest(0, coalesce(reward_row.hp_cost, 0));

  -- Name glow has no expiry. Other rewards use the catalog permanence flag.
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
  v_duration := CASE
    WHEN meta ->> 'days' ~ '^[1-9][0-9]{0,5}$' THEN make_interval(days => (meta ->> 'days')::int)
    WHEN meta ->> 'duration_days' ~ '^[1-9][0-9]{0,5}$' THEN make_interval(days => (meta ->> 'duration_days')::int)
    WHEN meta ->> 'duration_hours' ~ '^[1-9][0-9]{0,7}$' THEN make_interval(hours => (meta ->> 'duration_hours')::int)
    WHEN v_effect = 'spotlight' THEN interval '24 hours'
    ELSE interval '7 days'
  END;
  is_perm := CASE
    WHEN v_effect = 'name_glow' THEN true
    WHEN perm_flag IS NOT NULL THEN perm_flag = 'true'
    ELSE reward_row.category = 'badge' AND v_effect <> 'spotlight'
  END;

  INSERT INTO public.profiles (id) VALUES (me) ON CONFLICT (id) DO NOTHING;

  -- Serialize concurrent redemptions for this account. The permanent-reward
  -- ownership check and the HypePoints deduction below must observe each
  -- other's commits: without this row lock two parallel requests could both
  -- pass the ownership check and charge twice for the same permanent reward.
  -- Time-limited rewards (PRO passes) stay repeatable - the lock only
  -- serializes, it does not block the second purchase.
  PERFORM 1 FROM public.profiles p WHERE p.id = me FOR UPDATE;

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

  -- Apply the entitlement. PRO is represented ONLY by pro_expires_at (the
  -- client and the cosmetic validator both derive it from there); writing a
  -- boolean is_pro as well would leave a stale privilege behind after the
  -- pass expires. name_glow/name_aura_enabled are boolean columns, so the
  -- VIP reward enables the aura flags - the 'vip' effect_value stays in the
  -- catalog metadata and the user_rewards row as the entitlement record.
  IF v_effect = 'pro_pass' THEN
    UPDATE public.profiles p
    SET pro_expires_at = greatest(now(), coalesce(p.pro_expires_at, now())) + v_duration
    WHERE p.id = me;
  ELSIF v_effect = 'badge' THEN
    UPDATE public.profiles p SET active_badge = v_effect_value WHERE p.id = me;
  ELSIF v_effect = 'name_glow' THEN
    UPDATE public.profiles p
    SET name_glow = true,
        name_aura_enabled = true
    WHERE p.id = me;
  ELSIF v_effect = 'chat_flair' THEN
    UPDATE public.profiles p SET chat_flair = v_effect_value WHERE p.id = me;
  ELSIF v_effect = 'spotlight' THEN
    UPDATE public.profiles p
    SET spotlight_expires_at = now() + v_duration
    WHERE p.id = me;
  END IF;

  RETURN jsonb_build_object('ok', true, 'message', 'Reward redeemed.');
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_reward(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.redeem_reward(uuid) TO authenticated;
