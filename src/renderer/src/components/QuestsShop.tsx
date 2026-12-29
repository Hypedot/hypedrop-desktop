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
};

const groups: { kind: QuestKind; title: string; description: string; icon: typeof Trophy }[] = [
  { kind: 'daily', title: 'Daily Quests', description: 'Resets every day at 00:00 UTC', icon: Zap },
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
  onSignIn
}: Props) {
  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-cyan-500/30 bg-gradient-to-r from-cyan-500/12 via-[#1A1C23] to-amber-500/10 p-6">
        <div>
          <p className="text-[10px] font-black tracking-[0.24em] text-cyan-300">PLAY · PROGRESS · REDEEM</p>
          <h2 className="mt-2 text-2xl font-black">Quests & Shop</h2>
          <p className="mt-1 text-xs text-[#A1A4B0]">Complete quests, earn HypePoints, and unlock rewards from the shop.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-right">
            <p className="text-[10px] font-bold tracking-wider text-amber-300">YOUR BALANCE</p>
            <p className="text-xl font-black text-amber-300">{hypePoints.toLocaleString()} HP</p>
          </div>
          <button onClick={onRefresh} disabled={loading} className="rounded-lg border border-[#2D3039] bg-[#12141C] px-3 py-2 text-xs font-bold disabled:opacity-50">
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {!signedIn && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#2D3039] bg-[#1A1C23] p-4">
          <p className="text-xs text-[#A1A4B0]">Sign in to track quest progress, claim rewards, and redeem items.</p>
          <button onClick={onSignIn} className="rounded-lg bg-cyan-600 px-4 py-2 text-xs font-bold">Sign In</button>
        </div>
      )}

      <section className="space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-black">Active Quests</h3>
          <span className="text-[10px] text-[#5E626F]">UTC reset schedule</span>
        </div>
        {groups.map(group => {
          const quests = data.quests.filter(quest => quest.kind === group.kind);
          const Icon = group.icon;
          return (
            <div key={group.kind} className="rounded-2xl border border-[#2D3039] bg-[#12141C] p-5">
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-300"><Icon size={18} /></div>
                <div>
                  <h4 className="text-sm font-bold">{group.title}</h4>
                  <p className="text-[10px] text-[#5E626F]">{group.description}</p>
                </div>
              </div>
              {quests.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#2D3039] p-5 text-center text-xs text-[#5E626F]">No quests available right now.</p>
              ) : (
                <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                  {quests.map(quest => {
                    const percent = Math.min(100, (quest.progress / Math.max(1, quest.target)) * 100);
                    const claiming = activeAction === `quest:${quest.id}`;
                    return (
                      <div key={`${quest.kind}:${quest.id}`} className="flex flex-col rounded-xl border border-[#2D3039] bg-[#0D0E12] p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h5 className="truncate text-sm font-bold">{quest.title}</h5>
                            {quest.description && <p className="mt-1 text-[11px] leading-relaxed text-[#8B909D]">{quest.description}</p>}
                          </div>
                          {quest.claimed && <CheckCircle2 size={18} className="shrink-0 text-emerald-400" />}
                        </div>
                        <div className="mt-4 h-2 overflow-hidden rounded-full bg-[#1A1C23]">
                          <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all" style={{ width: `${percent}%` }} />
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[10px] text-[#8B909D]">
                          <span>{quest.progress.toLocaleString()} / {quest.target.toLocaleString()}</span>
                          <span>{Math.floor(percent)}%</span>
                        </div>
                        <div className="mt-4 flex flex-wrap items-center gap-2 text-[10px] font-bold">
                          {quest.xpReward > 0 && <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 text-cyan-300">+{quest.xpReward} XP</span>}
                          {quest.hpReward > 0 && <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-amber-300">+{quest.hpReward} HP</span>}
                        </div>
                        <div className="mt-4 flex gap-2">
                          {quest.kind === 'sponsored' && quest.affiliateUrl && (
                            <button onClick={() => onOpenOffer(quest.affiliateUrl!)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#38404C] bg-[#1A1C23] px-3 py-2 text-xs font-bold hover:border-cyan-500/50">
                              Open Offer <ExternalLink size={13} />
                            </button>
                          )}
                          <button
                            onClick={() => onClaim(quest)}
                            disabled={!signedIn || !quest.completed || quest.claimed || claiming}
                            className="flex-1 rounded-lg bg-cyan-600 px-3 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:bg-[#252832] disabled:text-[#5E626F]"
                          >
                            {quest.claimed ? 'Claimed' : claiming ? 'Claiming...' : quest.completed ? 'Claim Reward' : 'In Progress'}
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
            <h3 className="text-lg font-black">Rewards Shop</h3>
            <p className="mt-1 text-xs text-[#5E626F]">Spend HP on limited-time passes, badges, and chat cosmetics.</p>
          </div>
          <span className="rounded-full border border-[#2D3039] px-3 py-1 text-[10px] font-bold text-[#A1A4B0]">{data.rewards.length} items</span>
        </div>
        {data.rewards.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#2D3039] p-8 text-center text-xs text-[#5E626F]">The shop is being restocked. Check back soon.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.rewards.map(reward => {
              const redeeming = activeAction === `reward:${reward.id}`;
              const unavailable = !signedIn || hypePoints < reward.costHp || (reward.owned && reward.permanent);
              return (
                <div key={reward.id} className="overflow-hidden rounded-2xl border border-[#2D3039] bg-[#1A1C23]">
                  <div className="flex h-28 items-center justify-center bg-gradient-to-br from-cyan-500/15 via-[#12141C] to-amber-500/10">
                    {reward.imageUrl ? <img src={reward.imageUrl} alt="" className="h-20 w-20 rounded-xl object-cover" /> : <Gift size={38} className="text-amber-300" />}
                  </div>
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-bold">{reward.name}</h4>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold ${reward.permanent ? 'bg-cyan-500/10 text-cyan-300' : 'bg-amber-500/10 text-amber-300'}`}>
                        {reward.permanent ? 'PERMANENT' : reward.durationLabel.toUpperCase()}
                      </span>
                    </div>
                    {reward.description && <p className="mt-2 min-h-8 text-[11px] leading-relaxed text-[#8B909D]">{reward.description}</p>}
                    <div className="mt-4 flex items-center justify-between border-t border-[#2D3039] pt-3">
                      <span className="text-sm font-black text-amber-300">{reward.costHp.toLocaleString()} HP</span>
                      <button onClick={() => onRedeem(reward)} disabled={unavailable || redeeming} className="rounded-lg bg-amber-400 px-3 py-2 text-xs font-black text-[#111318] disabled:cursor-not-allowed disabled:bg-[#252832] disabled:text-[#5E626F]">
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
