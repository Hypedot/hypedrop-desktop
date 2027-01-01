import { supabase } from './supabase';
import { DB } from '../../../shared/serverNames';
import { today } from './progression';

const db = supabase as any;

export type BoardRange = 'today' | 'week' | 'all';
export type BoardRow = { place: number; user_id: string; username: string; level: number; quests: number; xp: number; is_me: boolean; is_beta_tester?: boolean; active_icon?: string | null };
export type HighlightRange = 'day' | 'week' | 'month';
export type Highlight = { clip_id: string; title: string; creator: string; creator_icon?: string | null; video_url: string; created_at: string; zaps: number; zapped: boolean };

/** Null means the server does not have this feature yet (supabase/migrations/20261231090000_progression.sql). */
async function read<T>(name: string, range: string): Promise<T[] | null> {
  const { data, error } = await db.rpc(name, { p_range: range });
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') return null;
    throw error;
  }
  return Array.isArray(data) ? data : null;
}
export const loadBoard = (range: BoardRange) => read<BoardRow>('get_daily_leaderboard', range);
/** The same clip with our own words for the likes. */
export const withZaps = <T extends Record<string, any>>(row: T) => ({ ...row, zaps: Number(row[DB.zaps] ?? row[DB.zapRows]?.[0]?.count ?? 0) || 0, zapped: !!row[DB.zappedByMe] });
export const loadHighlights = async (range: HighlightRange) => (await read<any>('get_clip_highlights', range))?.map(withZaps) as Highlight[] | undefined ?? null;

export async function toggleZap(clipId: string): Promise<boolean> {
  const { data, error } = await db.rpc(DB.toggleZap, { p_clip_id: clipId });
  if (error) throw error;
  return data === true;
}

type Unsent = { questId: string; day: string };
const key = (userId: string) => `hd_board_unsent_${userId}`;
const readUnsent = (userId: string): Unsent[] => {
  try { return JSON.parse(localStorage.getItem(key(userId)) || '[]'); } catch { return []; }
};

let sending: Promise<void> = Promise.resolve();

/** Reports finished quests. Anything that fails is kept and sent the next time, for as long as the day is open. */
export function submitQuests(userId: string, finished: Unsent[] = []) {
  if (finished.length) localStorage.setItem(key(userId), JSON.stringify([...readUnsent(userId), ...finished]));
  sending = sending.then(async () => {
    const yesterday = today(Date.now() - 86400000);
    for (const item of readUnsent(userId)) {
      if (item.day >= yesterday) {
        const { error } = await db.rpc('submit_daily_quest', { p_quest_id: item.questId, p_day: item.day });
        if (error) return;
      }
      localStorage.setItem(key(userId), JSON.stringify(readUnsent(userId).filter(other => other.questId !== item.questId || other.day !== item.day)));
    }
  }).catch(error => console.warn('[Leaderboard] Quest not sent yet:', error));
  return sending;
}
