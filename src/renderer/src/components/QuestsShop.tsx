import React from 'react';
import { CheckCircle2, ExternalLink, Gift, Sparkles, Trophy, Zap } from 'lucide-react';
import type { QuestKind, QuestProgress, QuestsShopData, RewardItem } from '../lib/quests';

type Props = {
  data: QuestsShopData;
  loading: boolean;
  signedIn: boolean;
  hypePoints: number;
  activeAction: string | null;
  onRefresh: () => void;
  onClaim: (quest: QuestProgress) => void;
  onRedeem: (reward: RewardItem) => void;
  onOpenOffer: (url: string) => void;
  onSignIn: () => void;
  children?: React.ReactNode;
};

const groups: { kind: QuestKind; title: string; description: string; icon: typeof Trophy }[] = [
  { kind: 'daily', title: 'Bonus Daily Quests', description: 'Resets every day at 00:00 UTC', icon: Zap },
  { kind: 'weekly', title: 'Weekly Quests', description: 'A fresh challenge every Monday', icon: Trophy },
  { kind: 'sponsored', title: 'Sponsored Game Drops', description: 'Limited sponsored offers and rewards', icon: Sparkles }
];

export default function QuestsShop({
  data,
  loading,
  signedIn,
  hypePoints,
  activeAction,
  onRefresh,
  onClaim,
  onRedeem,
  onOpenOffer,
  onSignIn,
  children
}: Props) {
  return (
    <div className="w-full space-y-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-4xl">Quests & Shop</h1>
          <p className="mt-2 text-sm text-soft">Finish quests to earn HypePoints, then spend them on rewards.</p>
        </div>
        <div className="flex items-end gap-6">
          <p className="text-right"><span className="numerals text-5xl text-amber-300">{hypePoints.toLocaleString()}</span><span className="ml-2 text-sm text-soft">HypePoints</span></p>
          <button onClick={onRefresh} disabled={loading} className="btn-glass">{loading ? 'Refreshing…' : 'Refresh'}</button>
        </div>
      </div>

      {!signedIn && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
          <p className="text-xs text-soft">Sign in to track quest progress, claim rewards, and redeem items.</p>
          <button onClick={onSignIn} className="rounded-lg bg-ice text-ink px-4 py-2 text-xs font-bold">Sign in</button>
        </div>
      )}

      {children}

      <section className="space-y-5">
        {groups.map(group => {
          const quests = data.quests.filter(quest => quest.kind === group.kind);
          if (!quests.length && group.kind === 'daily') return null;
          return (
            <div key={group.kind} className="pt-4">
              <div className="mb-4 flex items-baseline gap-3">
                <h2 className="display text-xl">{group.title}</h2>
                <p className="text-sm text-soft">{group.description}</p>
              </div>
              {quests.length === 0 ? (
                <p className="rounded-2xl bg-panel p-6 text-sm text-soft">No quests available right now.</p>
              ) : (
                <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                  {quests.map(quest => {
                    const percent = Math.min(100, (quest.progress / Math.max(1, quest.target)) * 100);
                    const claiming = activeAction === `quest:${quest.id}`;
                    return (
                      <div key={`${quest.kind}:${quest.id}`} className="glass flex flex-col p-6">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h5 className="truncate text-lg font-semibold">{quest.title}</h5>
                            {quest.description && <p className="mt-1 text-sm text-soft">{quest.description}</p>}
                          </div>
                          {quest.claimed && <CheckCircle2 size={18} className="shrink-0 text-emerald-400" />}
                        </div>
                        <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface">
                          <div className="h-full rounded-full bg-beam transition-all" style={{ width: `${percent}%` }} />
                        </div>
                        <div className="mt-2 flex items-center justify-between text-2xs text-dim">
                          <span>{quest.progress.toLocaleString()} / {quest.target.toLocaleString()}</span>
                          <span>{Math.floor(percent)}%</span>
                        </div>
                        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm font-semibold">
                          {quest.xpReward > 0 && <span className="text-cyan-300">+{quest.xpReward} XP</span>}
                          {quest.hpReward > 0 && <span className="text-amber-300">+{quest.hpReward} HP</span>}
                        </div>
                        <div className="mt-4 flex gap-2">
                          {quest.kind === 'sponsored' && quest.affiliateUrl && (
                            <button onClick={() => onOpenOffer(quest.affiliateUrl!)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-bold hover:border-cyan-500/50">
                              Open Offer <ExternalLink size={13} />
                            </button>
                          )}
                          <button
                            onClick={() => onClaim(quest)}
                            disabled={!signedIn || !quest.completed || quest.claimed || claiming}
                            className="flex-1 rounded-lg bg-ice text-ink px-3 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:bg-raised disabled:text-dim"
                          >
                            {quest.claimed ? 'Claimed' : claiming ? 'Claiming...' : quest.completed ? 'Claim reward' : 'In progress'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="display text-xl">Shop</h2>
            <p className="mt-1 text-sm text-soft">Passes, badges and chat styles.</p>
          </div>
        </div>
        {data.rewards.length === 0 ? (
          <p className="rounded-2xl bg-panel p-8 text-center text-sm text-soft">The shop is being restocked. Check back soon.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.rewards.map(reward => {
              const redeeming = activeAction === `reward:${reward.id}`;
              const unavailable = !signedIn || hypePoints < reward.costHp || (reward.owned && reward.permanent);
              return (
                <div key={reward.id} className="glass overflow-hidden">
                  {reward.imageUrl && <img src={reward.imageUrl} alt="" className="h-32 w-full object-cover" />}
                                    <div className="p-6">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-lg font-semibold">{reward.name}</h4>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-2xs font-bold ${reward.permanent ? 'bg-cyan-500/10 text-cyan-300' : 'bg-amber-500/10 text-amber-300'}`}>
                        {reward.permanent ? 'Yours to keep' : reward.durationLabel}
                      </span>
                    </div>
                    {reward.description && <p className="mt-2 min-h-8 text-sm text-soft">{reward.description}</p>}
                    <div className="mt-4 flex items-center justify-between pt-2">
                      <span className="text-sm font-bold text-amber-300">{reward.costHp.toLocaleString()} HP</span>
                      <button onClick={() => onRedeem(reward)} disabled={unavailable || redeeming} className="rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-ink disabled:cursor-not-allowed disabled:bg-raised disabled:text-dim">
                        {reward.owned && reward.permanent ? 'Owned' : redeeming ? 'Redeeming...' : 'Redeem'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
