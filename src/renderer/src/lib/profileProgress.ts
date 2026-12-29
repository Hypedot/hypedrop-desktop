import { supabase } from './supabase';

const db = supabase as any;

export type ProfileProgress = {
  xp: number;
  level: number;
  hypePoints: number;
  nameColor: string;
  nameGlow: boolean;
  nameFont: string;
};

export const getProfileProgress = (): ProfileProgress => {
  try {
    return JSON.parse(localStorage.getItem('hd_profile_progress') || '{}');
  } catch {
    return { xp: 0, level: 1, hypePoints: 0, nameColor: '#06B6D4', nameGlow: false, nameFont: 'Inter' };
  }
};

export const saveProfileProgress = (progress: ProfileProgress) => {
  localStorage.setItem('hd_profile_progress', JSON.stringify(progress));
};

export async function loadProfileProgress(userId?: string): Promise<ProfileProgress> {
  const fallback = getProfileProgress();
  if (!userId) return fallback;
  try {
    const { data } = await db.from('profiles').select('xp,level,hype_points,name_color,name_glow,name_font').eq('id', userId).maybeSingle();
    if (!data) return fallback;
    const xp = Number(data.xp ?? fallback.xp ?? 0);
    const level = Math.max(1, floorLevel(xp), Number(data.level ?? 1));
    const progress: ProfileProgress = {
      xp,
      level,
      hypePoints: Number(data.hype_points ?? fallback.hypePoints ?? 0),
      nameColor: data.name_color || fallback.nameColor || '#06B6D4',
      nameGlow: !!data.name_glow,
      nameFont: data.name_font || fallback.nameFont || 'Inter'
    };
    saveProfileProgress(progress);
    return progress;
  } catch {
    return fallback;
  }
}

export function floorLevel(xp: number) {
  return Math.max(1, Math.floor(Math.max(0, xp) / 250) + 1);
}

export async function awardProgress(userId: string | undefined, xpDelta: number) {
  const current = await loadProfileProgress(userId);
  const xp = current.xp + xpDelta;
  const nextLevel = floorLevel(xp);
  const levelsGained = Math.max(0, nextLevel - current.level);
  const progress: ProfileProgress = {
    ...current,
    xp,
    level: nextLevel,
    hypePoints: current.hypePoints + levelsGained * 100
  };
  saveProfileProgress(progress);
  if (userId) {
    await db.from('profiles').upsert({
      id: userId,
      xp,
      level: nextLevel,
      hype_points: progress.hypePoints,
      name_color: progress.nameColor,
      name_glow: progress.nameGlow,
      name_font: progress.nameFont
    }, { onConflict: 'id' });
  }
  return progress;
}

