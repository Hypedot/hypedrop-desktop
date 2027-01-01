import { DB } from '../../../shared/serverNames';
import { supabase } from './supabase';

const db = supabase as any;

export type ProfileProgress = {
  xp: number;
  level: number;
  volts: number;
  nameColor: string;
  nameGlow: boolean;
  nameFont: string;
  isPro: boolean;
  proExpiresAt: string | null;
  activeBadge: string | null;
  chatFlair: string | null;
  nameAuraEnabled: boolean;
  nameAuraColor: string;
  isBetaTester: boolean;
  isHeadMod: boolean;
  isDeveloper: boolean;
  isModerator: boolean;
  activeIcon: string | null;
  /**
   * Server-verified ownership of a name_glow reward (e.g. the VIP pass).
   * Only ever set from a live user_rewards/rewards_catalog lookup - the
   * localStorage cache always reports false so a stale or hand-edited cache
   * can never unlock cosmetics.
   */
  nameGlowEntitled: boolean;
};

const emptyProfileProgress = (): ProfileProgress => ({
  xp: 0,
  level: 1,
  volts: 0,
  nameColor: '#06B6D4',
  nameGlow: false,
  nameFont: 'Inter',
  isPro: false,
  proExpiresAt: null,
  activeBadge: null,
  chatFlair: null,
  nameAuraEnabled: false,
  nameAuraColor: '#06B6D4',
  isBetaTester: false,
  isHeadMod: false,
  isDeveloper: false,
  isModerator: false,
  activeIcon: null,
  nameGlowEntitled: false
});

export const getProfileProgress = (): ProfileProgress => {
  try {
    // nameGlowEntitled is deliberately NOT restored from the cache: reward
    // ownership must be re-verified against Supabase on every load.
    return { ...emptyProfileProgress(), ...JSON.parse(localStorage.getItem('hd_profile_progress') || '{}'), nameGlowEntitled: false };
  } catch {
    return emptyProfileProgress();
  }
};

/** Forgets the account on this PC, so the next person never sees its level, badges or roles. */
export const clearProfileProgress = (): ProfileProgress => {
  localStorage.removeItem('hd_profile_progress');
  return emptyProfileProgress();
};

export const saveProfileProgress = (progress: ProfileProgress) => {
  localStorage.setItem('hd_profile_progress', JSON.stringify(progress));
};

/**
 * Writes cosmetic columns on the caller's own profile row.
 *
 * Preferred path is the update_own_profile_cosmetics RPC: a security-definer
 * function that only accepts whitelisted cosmetic columns, so table grants
 * and RLS can never silently drop the write. When the function is not
 * deployed yet, a plain UPDATE goes first (column-level grants cover it),
 * award_xp creates a missing row server-side, and upsert is the last resort.
 * Every path reports failure instead of returning an empty success.
 */
export async function saveProfileColumns(userId: string, patch: Record<string, unknown>) {
  const rpc = await db.rpc('update_own_profile_cosmetics', { p_patch: patch });
  if (!rpc.error) {
    const payload = Array.isArray(rpc.data) ? rpc.data[0] : rpc.data;
    if (payload && payload.ok === false) {
      return { data: null, error: { message: payload.message || 'Could not save profile cosmetics.', code: 'PGRST000' } };
    }
    if (payload?.ok !== true) {
      return { data: null, error: { message: 'The server did not confirm the cosmetic save.', code: 'PGRST000' } };
    }
    return { data: [{ id: userId }], error: null };
  }
  // Only use the legacy path when the RPC is genuinely unavailable.
  if (rpc.error.code !== 'PGRST202' && rpc.error.code !== '42883') {
    return { data: null, error: rpc.error };
  }

  const update = () => db.from('profiles').update(patch).eq('id', userId).select('id');
  const first = await update();
  if (first.error) return first;
  if (first.data?.length) return first;
  const ensured = await db.rpc('award_xp', { p_amount: 0 });
  if (!ensured.error) {
    const retry = await update();
    if (!retry.error && retry.data?.length) return retry;
  }
  const saved = await db
    .from('profiles')
    .upsert({ id: userId, ...patch }, { onConflict: 'id' })
    .select('id');
  if (!saved.error && saved.data?.length) return saved;
  if (!saved.error) {
    return { data: null, error: { message: 'Profile cosmetics were not saved: the profile row is missing or not writable.', code: 'PGRST000' } };
  }
  return saved;
}

export async function loadProfileProgress(userId?: string): Promise<ProfileProgress> {
  return (await fetchProgress(userId)) || getProfileProgress();
}

/**
 * Verifies against Supabase whether the user owns a reward whose catalog
 * effect is 'name_glow' (the VIP pass). Mirrors the server-side resolution
 * in redeem_reward / profile_cosmetic_write_error. Any failure means "not
 * entitled" - the level gates stay in force.
 */
async function loadNameGlowEntitlement(userId: string): Promise<boolean> {
  try {
    const owned = await db.from('user_rewards').select('reward_id,catalog_id').eq('user_id', userId);
    if (owned.error || !owned.data?.length) return false;
    const ids = [...new Set(
      owned.data.flatMap((row: any) => [row.reward_id, row.catalog_id]).filter(Boolean)
    )];
    if (!ids.length) return false;
    const catalog = await db.from('rewards_catalog').select('id,category,metadata').in('id', ids);
    if (catalog.error || !catalog.data?.length) return false;
    return catalog.data.some((reward: any) => {
      const meta = reward.metadata && typeof reward.metadata === 'object' ? reward.metadata : {};
      const effect = meta.effect
        || (reward.category === 'pro_pass' ? 'pro_pass' : reward.category === 'badge' ? 'badge' : 'chat_flair');
      return effect === 'name_glow';
    });
  } catch {
    return false;
  }
}

/** Null when the account could not be reached. */
async function fetchProgress(userId?: string): Promise<ProfileProgress | null> {
  const fallback = getProfileProgress();
  if (!userId) return fallback;
  try {
    // Try the widest select first, then narrower ones. PostgREST answers 400
    // for a column that does not exist yet and 403 for a column the role has
    // no grant on, so each tier only names columns known to be granted.
    // public.profiles has no is_pro column on this project: PRO is derived from
    // pro_expires_at only, so no tier may name is_pro (PostgREST -> HTTP 400).
    const attempts = [
      `xp,level,${DB.points},name_color,name_glow,name_font,pro_expires_at,active_badge,chat_flair,name_aura_enabled,name_aura_color,is_beta_tester,is_head_mod,is_developer,is_moderator,active_icon`,
      `xp,level,${DB.points},name_color,name_glow,name_font,pro_expires_at,active_badge,chat_flair,name_aura_enabled,name_aura_color,is_beta_tester`,
      `xp,level,${DB.points},name_color,name_glow,name_font,pro_expires_at,active_badge,chat_flair,name_aura_enabled,name_aura_color`,
      `xp,level,${DB.points},pro_expires_at`
    ];
    let data: any = null;
    let lastError: any = null;
    for (const columns of attempts) {
      const result = await db.from('profiles').select(columns).eq('id', userId).maybeSingle();
      if (!result.error) {
        data = result.data;
        break;
      }
      lastError = result.error;
      console.warn(`[Profile] profiles select failed, retrying narrower: ${result.error?.message || result.error}`);
    }
    if (!data) {
      if (lastError) throw lastError;
      return fallback;
    }
    const xp = Number(data.xp ?? fallback.xp ?? 0);
    const level = Math.max(1, floorLevel(xp), Number(data.level ?? 1));
    const proExpiresAt = data.pro_expires_at || null;
    const nameGlowEntitled = await loadNameGlowEntitlement(userId);
    const has = (key: string) => Object.prototype.hasOwnProperty.call(data, key);
    const progress: ProfileProgress = {
      xp,
      level,
      volts: Number(data[DB.points] ?? fallback.volts ?? 0),
      nameColor: has('name_color') ? data.name_color || fallback.nameColor || '#06B6D4' : fallback.nameColor || '#06B6D4',
      nameGlow: has('name_glow') ? !!data.name_glow : fallback.nameGlow,
      nameFont: has('name_font') ? data.name_font || fallback.nameFont || 'Inter' : fallback.nameFont || 'Inter',
      isPro: !!proExpiresAt && new Date(proExpiresAt).getTime() > Date.now(),
      proExpiresAt,
      activeBadge: has('active_badge') ? data.active_badge || null : fallback.activeBadge,
      chatFlair: has('chat_flair') ? data.chat_flair || null : fallback.chatFlair,
      nameAuraEnabled: data.name_aura_enabled != null
        ? !!data.name_aura_enabled
        : has('name_glow') && data.name_glow != null ? !!data.name_glow : fallback.nameAuraEnabled,
      nameAuraColor: has('name_aura_color')
        ? data.name_aura_color || fallback.nameAuraColor || data.name_color || '#06B6D4'
        : fallback.nameAuraColor || '#06B6D4',
      isBetaTester: has('is_beta_tester') ? !!data.is_beta_tester : fallback.isBetaTester,
      isHeadMod: has('is_head_mod') ? !!data.is_head_mod : fallback.isHeadMod,
      isDeveloper: has('is_developer') ? !!data.is_developer : fallback.isDeveloper,
      isModerator: has('is_moderator') ? !!data.is_moderator : fallback.isModerator,
      activeIcon: has('active_icon') ? data.active_icon || null : fallback.activeIcon,
      nameGlowEntitled
    };
    saveProfileProgress(progress);
    return progress;
  } catch (err) {
    console.warn('[Profile] Could not load profile progress:', err);
    return null;
  }
}

export function isEffectivePro(progress: Pick<ProfileProgress, 'isPro' | 'proExpiresAt'>, now = Date.now()) {
  return progress.isPro || (!!progress.proExpiresAt && new Date(progress.proExpiresAt).getTime() > now);
}

export function formatProTimeLeft(expiresAt: string | null, now = Date.now()) {
  if (!expiresAt) return null;
  const remainingMs = new Date(expiresAt).getTime() - now;
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return null;
  const totalMinutes = Math.ceil(remainingMs / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${minutes}m left`;
  return `${minutes}m left`;
}

export function floorLevel(xp: number) {
  return Math.max(1, Math.floor(Math.max(0, xp) / 250) + 1);
}

/**
 * Adds XP and says how much of it was accepted. Returns null when it did not reach the account:
 * the caller keeps it and tries again.
 */
export async function awardProgress(userId: string | undefined, xpDelta: number) {
  const current = await fetchProgress(userId);
  if (!current) return null;
  if (userId) {
    const { data, error } = await db.rpc('award_xp', { p_amount: xpDelta });
    const row = Array.isArray(data) ? data[0] : null;
    if (!error && row) {
      const progress: ProfileProgress = { ...current, xp: row.xp, level: row.level, volts: row[DB.points] };
      saveProfileProgress(progress);
      return { before: Number(row.level_before), progress, granted: Number(row.granted) };
    }
    // Only a server without the function may fall back to a direct write.
    if (error && error.code !== 'PGRST202' && error.code !== '42883') return null;
  }
  const xp = current.xp + xpDelta;
  const nextLevel = Math.max(current.level, floorLevel(xp));
  const levelsGained = nextLevel - current.level;
  const progress: ProfileProgress = {
    ...current,
    xp,
    level: nextLevel,
    volts: current.volts + levelsGained * 100
  };
  if (userId) {
    const { data, error } = await db.from('profiles')
      .upsert({ id: userId, xp, [DB.points]: progress.volts }, { onConflict: 'id' }).select('xp').maybeSingle();
    // The server can accept the write and still keep the old XP.
    if (error || Number(data?.xp) !== xp) return null;
    await db.from('profiles').update({ level: nextLevel }).eq('id', userId);
  }
  saveProfileProgress(progress);
  return { before: current.level, progress, granted: xpDelta };
}
