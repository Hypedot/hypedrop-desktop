import { supabase } from './supabase';

const db = supabase as any;

export type QuestKind = 'daily' | 'weekly' | 'sponsored';

export type QuestProgress = {
  id: string;
  title: string;
  description: string;
  kind: QuestKind;
  actionType: string;
  target: number;
  progress: number;
  xpReward: number;
  hpReward: number;
  completed: boolean;
  claimed: boolean;
  affiliateUrl: string | null;
  period: string;
};

export type RewardItem = {
  id: string;
  name: string;
  description: string;
  costHp: number;
  durationLabel: string;
  permanent: boolean;
  imageUrl: string | null;
  active: boolean;
  owned: boolean;
};

export type QuestsShopData = {
  quests: QuestProgress[];
  rewards: RewardItem[];
  unclaimedCount: number;
};

const numberValue = (row: any, keys: string[], fallback = 0) => {
  for (const key of keys) {
    const value = Number(row?.[key]);
    if (Number.isFinite(value)) return value;
  }
  return fallback;
};

const textValue = (row: any, keys: string[], fallback = '') => {
  for (const key of keys) {
    if (typeof row?.[key] === 'string' && row[key].trim()) return row[key];
  }
  return fallback;
};

const rowActive = (row: any) =>
  row?.is_active !== false && row?.active !== false && row?.enabled !== false;

export function getQuestPeriods(date = new Date()) {
  const utcDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const daily = utcDate.toISOString().slice(0, 10);
  const thursday = new Date(utcDate);
  const day = thursday.getUTCDay() || 7;
  thursday.setUTCDate(thursday.getUTCDate() + 4 - day);
  const isoYear = thursday.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil((((thursday.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return { daily, weekly: `${isoYear}-W${String(week).padStart(2, '0')}`, sponsored: 'lifetime' } as const;
}

function questKind(row: any): QuestKind {
  const kind = textValue(row, ['period_type', 'cadence', 'frequency', 'quest_type', 'type', 'category']).toLowerCase();
  if (kind.includes('sponsor') || row?.is_sponsored === true) return 'sponsored';
  return kind.includes('week') ? 'weekly' : 'daily';
}

function durationLabel(row: any) {
  const explicit = textValue(row, ['duration_label', 'duration', 'tag']);
  if (explicit) return explicit;
  const days = numberValue(row, ['duration_days', 'days'], 0);
  const hours = numberValue(row, ['duration_hours', 'hours'], 0);
  if (days > 0) return `${days} day${days === 1 ? '' : 's'}`;
  if (hours > 0) return `${hours} hour${hours === 1 ? '' : 's'}`;
  return 'Permanent';
}

export async function loadQuestsShop(userId: string): Promise<QuestsShopData> {
  const [questsResult, progressResult, rewardsResult, ownedResult] = await Promise.all([
    db.from('quests').select('*'),
    db.from('user_quests').select('*').eq('user_id', userId),
    db.from('rewards_catalog').select('*'),
    db.from('user_rewards').select('*').eq('user_id', userId)
  ]);

  const queryError = questsResult.error || progressResult.error || rewardsResult.error || ownedResult.error;
  if (queryError) throw queryError;

  const periods = getQuestPeriods();
  const userQuests = progressResult.data || [];
  const progressByQuest = new Map<string, any>();
  for (const row of userQuests) {
    const questId = String(row.quest_id ?? row.id ?? '');
    const period = String(row.period_key ?? row.period ?? row.cycle ?? row.period_start ?? '');
    const kind = (questsResult.data || []).find((quest: any) => String(quest.id) === questId);
    const expectedPeriod = periods[questKind(kind || {})];
    if (questId && (!period || period === expectedPeriod)) progressByQuest.set(questId, row);
  }

  const quests = (questsResult.data || [])
    .filter(rowActive)
    .map((row: any): QuestProgress => {
      const id = String(row.id);
      const kind = questKind(row);
      const progressRow = progressByQuest.get(id);
      const target = Math.max(1, numberValue(row, ['target_amount', 'target_value', 'target', 'required_amount', 'goal'], 1));
      const progress = numberValue(progressRow, ['progress', 'current_progress', 'amount', 'current_value']);
      const claimed = !!(
        progressRow?.claimed_at ||
        progressRow?.reward_claimed_at ||
        progressRow?.claimed === true ||
        progressRow?.status === 'claimed'
      );
      return {
        id,
        title: textValue(row, ['title', 'name'], 'Untitled Quest'),
        description: textValue(row, ['description', 'details', 'summary']),
        kind,
        actionType: textValue(row, ['action_type', 'action', 'event_type'], 'Complete the quest'),
        target,
        progress: Math.min(target, progress),
        xpReward: numberValue(row, ['xp_reward', 'reward_xp', 'xp_payout', 'xp']),
        hpReward: numberValue(row, ['hp_reward', 'hype_points_reward', 'reward_hp', 'hp_payout', 'hype_points', 'hp']),
        completed: progressRow?.completed === true || progressRow?.status === 'completed' || progress >= target,
        claimed,
        affiliateUrl: textValue(row, ['affiliate_url', 'offer_url', 'url']) || null,
        period: periods[kind]
      };
    });

  const ownedRewardIds = new Set((ownedResult.data || []).map((row: any) => String(row.reward_id ?? row.catalog_id ?? '')));
  const rewards = (rewardsResult.data || [])
    .filter(rowActive)
    .map((row: any): RewardItem => ({
      id: String(row.id),
      name: textValue(row, ['name', 'title'], 'Mystery Reward'),
      description: textValue(row, ['description', 'details']),
      costHp: numberValue(row, ['cost_hp', 'hp_cost', 'cost', 'price_hp', 'price']),
      durationLabel: durationLabel(row),
      permanent: row.is_permanent === true || row.permanent === true || durationLabel(row) === 'Permanent',
      imageUrl: textValue(row, ['image_url', 'icon_url', 'thumbnail_url']) || null,
      active: rowActive(row),
      owned: ownedRewardIds.has(String(row.id))
    }));

  return {
    quests,
    rewards,
    unclaimedCount: quests.filter((quest: QuestProgress) => quest.completed && !quest.claimed).length
  };
}

export async function incrementQuestProgress(actionType: string, amount = 1) {
  const { error } = await db.rpc('increment_quest_progress', {
    p_action_type: actionType,
    p_amount: amount
  });
  if (error) throw error;
}

export async function claimQuestReward(quest: QuestProgress) {
  const result = await db.rpc('claim_quest_reward', {
    p_quest_id: quest.id,
    p_period: quest.period
  });
  if (!result.error) return;

  const periodKeyResult = await db.rpc('claim_quest_reward', {
    p_quest_id: quest.id,
    p_period_key: quest.period
  });
  if (!periodKeyResult.error) return;

  const noPeriodResult = await db.rpc('claim_quest_reward', { p_quest_id: quest.id });
  if (noPeriodResult.error) throw noPeriodResult.error;
}

export async function redeemReward(rewardId: string) {
  const result = await db.rpc('redeem_reward', { p_reward_id: rewardId });
  if (result.error) throw result.error;
  // The RPC reports business failures in its payload instead of raising.
  const payload = Array.isArray(result.data) ? result.data[0] : result.data;
  if (payload && payload.ok === false) throw new Error(payload.message || 'Could not redeem that reward.');
}
