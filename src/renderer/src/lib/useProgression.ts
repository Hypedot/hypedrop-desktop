import { strike } from './pulse';
import { useCallback, useEffect, useRef, useState } from 'react';
import { submitQuests } from './board';
import type { ProfileProgress } from './profileProgress';
import { advance, loadCareer, reach, saveCareer, seedFromLibrary, type Career, type Metric, type Reward } from './progression';
import { addXp, flushXp } from './xpQueue';

export type Celebration = Reward | { type: 'level'; level: number; hypePoints: number };

type Options = {
  userId: string | undefined;
  /** Null until the library has been read. */
  clips: any[] | null;
  streak: number;
  isRecording: boolean;
  isBroadcasting: boolean;
  replayEnabled: boolean;
  onProgress: (progress: ProfileProgress) => void;
};

const TICK = 15000;
const TICKS_PER_SAVE = 20;

/** Counts what the player does and turns it into quests, medals and XP. */
export function useProgression({ userId, clips, streak, isRecording, isBroadcasting, replayEnabled, onProgress }: Options) {
  const owner = userId || 'guest';
  const store = useRef<{ owner: string; career: Career } | null>(null);
  if (store.current?.owner !== owner) store.current = { owner, career: loadCareer(owner) };
  const [, redraw] = useState(0);
  const [celebrations, setCelebrations] = useState<Celebration[]>([]);
  const ownerRef = useRef(owner);
  ownerRef.current = owner;
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;

  const celebrate = useCallback((items: Celebration[]) => {
    if (items.length) setCelebrations(current => [...current, ...items]);
  }, []);

  const flush = useCallback(async () => {
    const result = await flushXp(userId).catch(error => { console.warn('[XP] Not saved yet:', error); return null; });
    if (!result || ownerRef.current !== owner) return;
    const { before, progress } = result;
    onProgressRef.current(progress);
    if (progress.level > before) celebrate([{ type: 'level', level: progress.level, hypePoints: (progress.level - before) * 100 }]);
  }, [userId, owner, celebrate]);

  const keep = useCallback((career: Career, rewards: Reward[], timeXp = 0) => {
    saveCareer(owner, career);
    if (store.current?.owner === owner) store.current = { owner, career };
    redraw(count => count + 1);
    const xp = rewards.reduce((sum, reward) => sum + reward.xp, timeXp);
    if (xp) addXp(userId, xp);
    if (!rewards.length) return;
    if (ownerRef.current === owner) celebrate(rewards);
    const finished = rewards.flatMap(reward => (reward.type === 'quest' ? [{ questId: reward.quest.id, day: career.day }] : []));
    if (userId && finished.length) void submitQuests(userId, finished);
    void flush();
  }, [userId, owner, flush, celebrate]);

  const current = useCallback(() => (store.current?.owner === owner ? store.current.career : loadCareer(owner)), [owner]);

  const track = useCallback((metric: Metric, amount = 1) => {
    if (metric === 'clips') strike();
    const { career, rewards, timeXp } = advance(current(), metric, amount, !!userId);
    keep(career, rewards, timeXp);
  }, [current, keep, userId]);

  /** Counts a star once per clip per day. */
  const trackStar = useCallback((clipId: string) => {
    const career = current();
    if (career.starred.includes(clipId)) return;
    const next = advance(career, 'favorites', 1, !!userId);
    keep({ ...next.career, starred: [...next.career.starred, clipId] }, next.rewards);
  }, [current, keep, userId]);

  const award = useCallback((amount: number) => {
    addXp(userId, amount);
    return flush();
  }, [userId, flush]);

  useEffect(() => {
    if (!clips) return;
    if (!current().seeded) keep(seedFromLibrary(current(), clips), []);
    const { career, rewards } = reach(current(), 'streak', streak);
    if (career.totals.streak !== current().totals.streak) keep(career, rewards);
  }, [clips, streak, current, keep]);

  useEffect(() => {
    void flush();
    if (userId) void submitQuests(userId);
  }, [flush, userId]);

  useEffect(() => {
    let last = Date.now();
    let ticks = 0;
    const count = () => {
      // A sleeping computer must not count as play time.
      const seconds = Math.min(60, (Date.now() - last) / 1000);
      last = Date.now();
      if (seconds < 0.5) return;
      if (isRecording) track('record', seconds);
      if (isBroadcasting) track('stream', seconds);
      if (replayEnabled || isRecording) track('replayOn', seconds);
      if (isRecording || isBroadcasting || replayEnabled || document.hasFocus()) track('app', seconds);
      if (++ticks % TICKS_PER_SAVE === 0) void flush();
    };
    const timer = window.setInterval(count, TICK);
    return () => {
      window.clearInterval(timer);
      count();
      if (isRecording || isBroadcasting) void flush();
    };
  }, [isRecording, isBroadcasting, replayEnabled, track, flush]);

  const dismiss = useCallback(() => setCelebrations(list => list.slice(1)), []);

  return { career: store.current.career, celebrations, dismiss, track, trackStar, award };
}
