import { supabase } from './supabase';

const db = supabase as any;

export type ProfileProgress = {
  xp: number;
  level: number;
  hypePoints: number;
  nameColor: string;
  nameGlow: boolean;
  nameFont: string;
  isPro: boolean;
  proExpiresAt: string | null;
  activeBadge: string | null;
  chatFlair: string | null;
  nameAuraEnabled: boolean;
  nameAuraColor: string;
};

const emptyProfileProgress = (): ProfileProgress => ({
  xp: 0,
  level: 1,
  hypePoints: 0,
  nameColor: '#06B6D4',
  nameGlow: false,
  nameFont: 'Inter',
  isPro: false,
  proExpiresAt: null,
  activeBadge: null,
  chatFlair: null,
  nameAuraEnabled: false,
  nameAuraColor: '#06B6D4'
});

export const getProfileProgress = (): ProfileProgress => {
  try {
    return { ...emptyProfileProgress(), ...JSON.parse(localStorage.getItem('hd_profile_progress') || '{}') };
  } catch {
    return emptyProfileProgress();
  }
};

export const saveProfileProgress = (progress: ProfileProgress) => {
  localStorage.setItem('hd_profile_progress', JSON.stringify(progress));
};

export async function loadProfileProgress(userId?: string): Promise<ProfileProgress> {
  return (await fetchProgress(userId)) || getProfileProgress();
}

/** Null when the account could not be reached. */
async function fetchProgress(userId?: string): Promise<ProfileProgress | null> {
  const fallback = getProfileProgress();
  if (!userId) return fallback;
  try {
    const { data, error } = await db.from('profiles').select('xp,level,hype_points,name_color,name_glow,name_font,is_pro,pro_expires_at,active_badge,chat_flair,name_aura_enabled,name_aura_color').eq('id', userId).maybeSingle();
    if (error) throw error;
    if (!data) return fallback;
    const xp = Number(data.xp ?? fallback.xp ?? 0);
    const level = Math.max(1, floorLevel(xp), Number(data.level ?? 1));
    const progress: ProfileProgress = {
      xp,
      level,
      hypePoints: Number(data.hype_points ?? fallback.hypePoints ?? 0),
      nameColor: data.name_color || fallback.nameColor || '#06B6D4',
      nameGlow: !!data.name_glow,
      nameFont: data.name_font || fallback.nameFont || 'Inter',
      isPro: !!data.is_pro,
      proExpiresAt: data.pro_expires_at || null,
      activeBadge: data.active_badge || null,
      chatFlair: data.chat_flair || null,
      nameAuraEnabled: data.name_aura_enabled ?? fallback.nameAuraEnabled ?? !!data.name_glow,
      nameAuraColor: data.name_aura_color || fallback.nameAuraColor || data.name_color || '#06B6D4'
    };
    saveProfileProgress(progress);
    return progress;
  } catch {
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

/** Adds XP. Returns null when the account could not be reached: writing then would replace it with an old copy. */
export async function awardProgress(userId: string | undefined, xpDelta: number) {
  const current = await fetchProgress(userId);
  if (!current) return null;
  const xp = current.xp + xpDelta;
  const nextLevel = Math.max(current.level, floorLevel(xp));
  const levelsGained = nextLevel - current.level;
  const progress: ProfileProgress = {
    ...current,
    xp,
    level: nextLevel,
    hypePoints: current.hypePoints + levelsGained * 100
  };
  if (userId) {
    const row = {
      id: userId,
      xp,
      level: nextLevel,
      hype_points: progress.hypePoints,
      name_color: progress.nameColor,
      name_glow: progress.nameGlow,
      name_font: progress.nameFont
    };
    let result = await db.from('profiles').upsert({
      ...row,
      name_aura_enabled: progress.nameAuraEnabled,
      name_aura_color: progress.nameAuraColor
    }, { onConflict: 'id' });
    if (result.error) result = await db.from('profiles').upsert(row, { onConflict: 'id' });
    if (result.error) return null;
  }
  saveProfileProgress(progress);
  return { before: current.level, progress };
}
