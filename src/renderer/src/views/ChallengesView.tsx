import React from 'react';
import { Check } from 'lucide-react';
import { CareerMedal, LevelMedal } from '../components/Medal';
import { medalIcons } from '../components/medalIcons';
import { formatAmount, MEDALS, RANKS, rankIndex, TIERS, tierOf, XP_PER_LEVEL } from '../lib/progression';

export default function ChallengesView({ ctx }: { ctx: any }) {
  const { challengeMilestones, career, profileProgress } = ctx;
  const { level, xp } = profileProgress;
  const index = rankIndex(level);
  const next = RANKS[index + 1];
  const first = Math.max(1, level - 1);
  const inLevel = xp % XP_PER_LEVEL;
  const earned = MEDALS.reduce((sum, track) => sum + tierOf(track, career.totals[track.metric] || 0), 0);

  return (
    <div className="w-full space-y-14">
      <header className="flex flex-wrap items-center gap-8 xl:gap-12">
        <div className="h-[200px] w-[200px] flex-shrink-0 xl:h-[236px] xl:w-[236px]" data-tile><LevelMedal level={level} /></div>
        <div className="min-w-[280px] flex-1">
          <h1 className="display text-5xl">{RANKS[index].name}</h1>
          <p className="mt-3 text-soft">Level {level}{next && `. ${next.name} begins at level ${next.from}.`}</p>
          <div className="mt-7 h-2.5 max-w-[560px] overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-beam transition-[width] duration-700" style={{ width: `${(inLevel / XP_PER_LEVEL) * 100}%` }} /></div>
          <p className="mt-3 text-sm text-soft"><span className="font-semibold text-chalk">{XP_PER_LEVEL - inLevel} XP</span> to level {level + 1}, worth 100 HypePoints</p>
        </div>
      </header>

      <section>
        <h2 className="display text-2xl">Every level has its own medal</h2>
        <ul className="mt-6 grid grid-cols-4 gap-5 lg:grid-cols-8">
          {Array.from({ length: 8 }, (_, offset) => first + offset).map(value => (
            <li key={value} className={`px-1 text-center ${value === level ? '' : 'opacity-90'}`}>
              <div className="aspect-square"><LevelMedal level={value} locked={value > level} /></div>
              <p className={`mt-3 text-xs ${value === level ? 'font-semibold text-chalk' : 'text-dim'}`}>
                {value === level ? 'You' : RANKS[rankIndex(value)].from === value && value > 1 ? RANKS[rankIndex(value)].name : value < level ? 'Earned' : `${((value - 1) * XP_PER_LEVEL - xp).toLocaleString()} XP`}
              </p>
            </li>
          ))}
        </ul>
        <ol className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-sm">
          {RANKS.map((rank, position) => (
            <li key={rank.name} className="flex items-center gap-2">
              <span aria-hidden className="h-2.5 w-2.5 rotate-45 rounded-[2px]" style={{ background: position <= index ? rank.metal[1] : 'rgba(100,128,235,.3)' }} />
              <span className={position === index ? 'font-semibold' : position < index ? 'text-soft' : 'text-dim'}>{rank.name}</span>
              <span className="text-xs text-dim">{rank.from}</span>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="display text-2xl">Career medals</h2>
          <p className="text-sm text-soft">{earned} of {MEDALS.length * TIERS.length} earned</p>
        </div>
        <ul className="mt-6 grid gap-4 lg:grid-cols-2">
          {MEDALS.map(track => {
            const value = career.totals[track.metric] || 0;
            const tier = tierOf(track, value);
            const goal = track.tiers[tier];
            return (
              <li key={track.metric} className="glass flex items-center gap-6 p-5 pr-7">
                <div className="h-[92px] w-[92px] flex-shrink-0"><CareerMedal tier={tier} icon={medalIcons[track.metric]!} /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-lg font-semibold">{track.name}</h3>
                    <p className={`text-sm font-medium ${tier ? 'text-amber-300' : 'text-dim'}`}>{tier ? TIERS[tier - 1] : 'Not earned yet'}</p>
                  </div>
                  <p className="mt-0.5 text-sm text-soft">{goal ? `${track.goal(formatAmount(track.metric, goal))} for ${TIERS[tier].toLowerCase()}` : 'Every tier earned'}</p>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-beam" style={{ width: `${goal ? (value / goal) * 100 : 100}%` }} /></div>
                  <p className="mt-2 text-xs text-dim">{formatAmount(track.metric, value)}{goal ? ` of ${formatAmount(track.metric, goal)}` : ''}</p>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-xs text-dim">Career medals are counted on this PC. Your level and XP are kept with your account.</p>
      </section>

      <section>
        <h2 className="display text-2xl">First steps</h2>
        <ul className="mt-5 grid gap-x-10 md:grid-cols-2">
          {challengeMilestones.map((item: any) => (
            <li key={item.title} className="flex items-center gap-4 border-b border-line py-4">
              <span className={`grid h-8 w-8 flex-shrink-0 place-items-center rounded-full text-xs font-semibold ${item.completed ? 'bg-amber-300 text-ink' : 'bg-raised text-soft'}`}>{item.completed ? <Check size={16} strokeWidth={3} /> : `${item.progress}%`}</span>
              <span className="min-w-0"><span className="block text-[15px] font-semibold">{item.title}</span><span className="block text-sm text-soft">{item.target}</span></span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
