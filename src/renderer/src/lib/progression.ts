import { getQuestPeriods } from './quests';

/** Everything the app counts. Times are in seconds. */
export type Metric =
  | 'record' | 'app' | 'replayOn' | 'stream'
  | 'clips' | 'replays' | 'publishes' | 'favorites' | 'trims'
  | 'quests' | 'sweeps' | 'streak';

export type Difficulty = 'easy' | 'medium' | 'hard';
export type DailyQuest = { id: string; difficulty: Difficulty; metric: Metric; target: number; title: string; xp: number; needsAccount?: boolean };

const MINUTE = 60;
export const DAILY_XP: Record<Difficulty, number> = { easy: 40, medium: 70, hard: 120 };
export const SWEEP_XP = 100;

const quest = (difficulty: Difficulty) => (id: string, metric: Metric, target: number, title: string, needsAccount?: boolean): DailyQuest =>
  ({ id, difficulty, metric, target, title, xp: DAILY_XP[difficulty], needsAccount });
const easy = quest('easy'), medium = quest('medium'), hard = quest('hard');

// Pool sizes share no divisor, so the trio takes months to repeat. The ids are also listed in
// supabase/migrations/20261231090000_progression.sql, which decides what each one is worth on the leaderboard.
export const QUEST_POOL: Record<Difficulty, DailyQuest[]> = {
  easy: [
    easy('replay-1', 'replays', 1, 'Save a replay'),
    easy('record-5', 'record', 5 * MINUTE, 'Record 5 minutes'),
    easy('favorite-1', 'favorites', 1, 'Star a clip you love'),
    easy('clips-1', 'clips', 1, 'Save a clip'),
    easy('app-20', 'app', 20 * MINUTE, 'Play for 20 minutes with Bragbolt')
  ],
  medium: [
    medium('replay-on-30', 'replayOn', 30 * MINUTE, 'Keep instant replay on for 30 minutes'),
    medium('clips-3', 'clips', 3, 'Save 3 clips'),
    medium('record-15', 'record', 15 * MINUTE, 'Record 15 minutes'),
    medium('trim-1', 'trims', 1, 'Trim a clip down to the good part'),
    medium('replays-3', 'replays', 3, 'Save 3 replays'),
    medium('app-60', 'app', 60 * MINUTE, 'Play for an hour with Bragbolt'),
    medium('trims-2', 'trims', 2, 'Trim 2 clips')
  ],
  hard: [
    hard('record-45', 'record', 45 * MINUTE, 'Record 45 minutes'),
    hard('publish-1', 'publishes', 1, 'Publish a clip', true),
    hard('replays-5', 'replays', 5, 'Save 5 replays'),
    hard('stream-20', 'stream', 20 * MINUTE, 'Go live for 20 minutes', true),
    hard('clips-6', 'clips', 6, 'Save 6 clips'),
    hard('replay-on-90', 'replayOn', 90 * MINUTE, 'Keep instant replay on for 90 minutes')
  ]
};

export const today = (now = Date.now()) => getQuestPeriods(new Date(now)).daily;
export const msToNextDay = (now = Date.now()) => 86400000 - (now % 86400000);

/** The same three quests for everyone on the same UTC day, never two about the same thing. */
export function dailyQuests(day: string, signedIn: boolean): DailyQuest[] {
  const index = Math.floor(Date.parse(day) / 86400000);
  const picked: DailyQuest[] = [];
  (['hard', 'medium', 'easy'] as const).forEach((difficulty, offset) => {
    const pool = QUEST_POOL[difficulty];
    for (let step = 0; step < pool.length; step++) {
      const option = pool[(index + offset * 2 + step) % pool.length];
      if ((option.needsAccount && !signedIn) || picked.some(other => other.metric === option.metric)) continue;
      picked.push(option);
      break;
    }
  });
  return picked.reverse();
}

export const TIERS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'] as const;
const TIER_XP = [50, 100, 200, 350, 500];
export type MedalTrack = { metric: Metric; name: string; goal: (amount: string) => string; tiers: number[] };
const HOUR = 3600;
export const MEDALS: MedalTrack[] = [
  { metric: 'record', name: 'Reel Time', goal: amount => `Record for ${amount}`, tiers: [1, 5, 20, 50, 150].map(h => h * HOUR) },
  { metric: 'replays', name: 'Quick Draw', goal: amount => `Save ${amount} replays`, tiers: [5, 25, 100, 300, 1000] },
  { metric: 'clips', name: 'Clip Vault', goal: amount => `Save ${amount} clips`, tiers: [5, 25, 100, 300, 1000] },
  { metric: 'publishes', name: 'Crowd Pleaser', goal: amount => `Publish ${amount} clips`, tiers: [1, 5, 20, 60, 200] },
  { metric: 'stream', name: 'On Air', goal: amount => `Stream for ${amount}`, tiers: [1, 5, 20, 50, 150].map(h => h * HOUR) },
  { metric: 'streak', name: 'Unbroken', goal: amount => `Play ${amount} days in a row`, tiers: [3, 7, 14, 30, 60] },
  { metric: 'quests', name: 'Quest Hunter', goal: amount => `Finish ${amount} daily quests`, tiers: [3, 20, 60, 150, 400] },
  { metric: 'sweeps', name: 'Clean Sweep', goal: amount => `Finish all three quests on ${amount} days`, tiers: [1, 7, 20, 50, 150] }
];

const isTime = (metric: Metric) => ['record', 'app', 'replayOn', 'stream'].includes(metric);
export function formatAmount(metric: Metric, value: number) {
  if (!isTime(metric)) return Math.floor(value).toLocaleString();
  if (value < HOUR) return `${Math.floor(value / 60)} min`;
  const hours = value / HOUR;
  return `${hours < 10 ? Math.floor(hours * 10) / 10 : Math.floor(hours)} h`;
}
export const tierOf = (track: MedalTrack, value: number) => track.tiers.filter(tier => value >= tier).length;

export type Career = {
  totals: Partial<Record<Metric, number>>;
  day: string;
  today: Partial<Record<Metric, number>>;
  /** Quests finished today. */
  done: string[];
  /** Clips starred today, so starring one clip repeatedly counts once. */
  starred: string[];
  /** XP earned from time today, which is capped. */
  timeXp: Partial<Record<'record' | 'app', number>>;
  seeded: boolean;
};

export type Reward =
  | { type: 'quest'; quest: DailyQuest; xp: number }
  | { type: 'sweep'; xp: number }
  | { type: 'medal'; track: MedalTrack; tier: number; xp: number };

export const newCareer = (day = today()): Career => ({ totals: {}, day, today: {}, done: [], starred: [], timeXp: {}, seeded: false });

/** XP for time: per minute, with a daily limit so leaving the app open is not a strategy. */
export const TIME_XP = { record: { perMinute: 5, cap: 900 }, app: { perMinute: 1, cap: 60 } } as const;

export function rollDay(career: Career, day: string): Career {
  return career.day === day ? career : { ...career, day, today: {}, done: [], starred: [], timeXp: {} };
}

function addTotal(career: Career, metric: Metric, amount: number, rewards: Reward[]) {
  const before = career.totals[metric] || 0;
  const after = before + amount;
  career.totals = { ...career.totals, [metric]: after };
  const track = MEDALS.find(item => item.metric === metric);
  if (!track) return;
  for (let tier = tierOf(track, before) + 1; tier <= tierOf(track, after); tier++) {
    rewards.push({ type: 'medal', track, tier, xp: TIER_XP[tier - 1] });
  }
}

/** Counts something the player did. Returns the new record, what it earned, and the XP for time spent. */
export function advance(current: Career, metric: Metric, amount: number, signedIn: boolean, now = Date.now()) {
  const career = { ...rollDay(current, today(now)) };
  const rewards: Reward[] = [];
  let timeXp = 0;

  addTotal(career, metric, amount, rewards);
  career.today = { ...career.today, [metric]: (career.today[metric] || 0) + amount };

  if (metric === 'record' || metric === 'app') {
    const { perMinute, cap } = TIME_XP[metric];
    const earned = Math.min(cap, Math.floor(career.today[metric]! / 60) * perMinute);
    timeXp = Math.max(0, earned - (career.timeXp[metric] || 0));
    career.timeXp = { ...career.timeXp, [metric]: Math.max(earned, career.timeXp[metric] || 0) };
  }

  const quests = dailyQuests(career.day, signedIn);
  for (const item of quests) {
    if (item.metric !== metric || career.done.includes(item.id) || career.today[metric]! < item.target) continue;
    career.done = [...career.done, item.id];
    rewards.push({ type: 'quest', quest: item, xp: item.xp });
    addTotal(career, 'quests', 1, rewards);
    if (quests.every(other => career.done.includes(other.id))) {
      rewards.push({ type: 'sweep', xp: SWEEP_XP });
      addTotal(career, 'sweeps', 1, rewards);
    }
  }
  return { career, rewards, timeXp };
}

/** Raises a best-ever value, such as the longest streak. */
export function reach(current: Career, metric: Metric, value: number) {
  const career = { ...current };
  const rewards: Reward[] = [];
  const before = career.totals[metric] || 0;
  if (value > before) addTotal(career, metric, value - before, rewards);
  return { career, rewards };
}

/** Clips that were already in the library count towards medals, without replaying a celebration for each. */
export function seedFromLibrary(current: Career, clips: any[]): Career {
  if (current.seeded) return current;
  const sum = (list: any[]) => list.reduce((total, clip) => total + (Number(clip.durationSec) || 0), 0);
  const found: Partial<Record<Metric, number>> = {
    clips: clips.length,
    replays: clips.filter(clip => clip.source === 'replay').length,
    publishes: clips.filter(clip => clip.publishedUrl).length,
    record: sum(clips.filter(clip => clip.source === 'capture')),
    stream: sum(clips.filter(clip => clip.source === 'live'))
  };
  const totals = { ...current.totals };
  (Object.keys(found) as Metric[]).forEach(metric => { totals[metric] = Math.max(totals[metric] || 0, found[metric]!); });
  return { ...current, totals, seeded: true };
}

const key = (owner: string) => `hd_career_${owner}`;
export function loadCareer(owner: string): Career {
  try {
    return rollDay({ ...newCareer(), ...JSON.parse(localStorage.getItem(key(owner)) || '{}') }, today());
  } catch {
    return newCareer();
  }
}
export const saveCareer = (owner: string, career: Career) => localStorage.setItem(key(owner), JSON.stringify(career));

export type Rank = { from: number; name: string; metal: [string, string, string] };
export const XP_PER_LEVEL = 250;
export const RANKS: Rank[] = [
  { from: 1, name: 'Rookie', metal: ['#C9D4F5', '#7487C4', '#2C3A73'] },
  { from: 5, name: 'Spark', metal: ['#FFD9B0', '#D98A4E', '#6B3417'] },
  { from: 10, name: 'Striker', metal: ['#FFFFFF', '#AEBBDD', '#4E5A86'] },
  { from: 15, name: 'Vanguard', metal: ['#BFF7E2', '#3FC79A', '#0E5C4A'] },
  { from: 20, name: 'Phantom', metal: ['#E2D3FF', '#9A74F5', '#3B2390'] },
  { from: 30, name: 'Elite', metal: ['#FFF3C9', '#F2B632', '#7E4A08'] },
  { from: 40, name: 'Apex', metal: ['#E4F6FF', '#6FB6FF', '#1D4BB0'] },
  { from: 50, name: 'Mythic', metal: ['#FFD6F1', '#E565C0', '#6E1D78'] },
  { from: 75, name: 'Immortal', metal: ['#FFD9D2', '#FF5B5B', '#7B1230'] },
  { from: 100, name: 'Legend', metal: ['#FFFFFF', '#C6B4FF', '#3B55E0'] }
];
export const rankIndex = (level: number) => RANKS.reduce((found, rank, index) => (level >= rank.from ? index : found), 0);
