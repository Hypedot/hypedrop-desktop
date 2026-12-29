import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import TickEdge from './TickEdge';
import { dailyQuests, formatAmount, msToNextDay, rollDay, SWEEP_XP, today, type Career, type Metric } from '../lib/progression';

const WHERE: Partial<Record<Metric, string>> = {
  record: 'capture', replayOn: 'capture', replays: 'capture', clips: 'capture', favorites: 'library', trims: 'library', publishes: 'library', stream: 'live'
};

/** Today's three quests. The edge of each one lights up as it gets done. */
export default function DailyBoard({ career, signedIn, openView }: { career: Career; signedIn: boolean; openView: (view: string) => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 20000);
    return () => window.clearInterval(timer);
  }, []);
  const record = rollDay(career, today(now));
  const quests = dailyQuests(record.day, signedIn);
  const done = quests.filter(quest => record.done.includes(quest.id)).length;
  const left = Math.ceil(msToNextDay(now) / 60000);

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="display text-2xl">Today</h2>
        <p className="text-sm text-soft">New quests in <span className="font-semibold text-chalk">{Math.floor(left / 60)} h {left % 60} min</span></p>
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        {quests.map(quest => {
          const finished = record.done.includes(quest.id);
          const amount = Math.min(quest.target, record.today[quest.metric] || 0);
          const where = WHERE[quest.metric];
          return (
            <button
              key={quest.id}
              data-tile
              disabled={!where || finished}
              onClick={() => where && openView(where)}
              className={`relative flex min-h-[196px] flex-col justify-between rounded-3xl p-7 text-left transition-colors ${finished ? 'bg-amber-300/10' : 'bg-surface enabled:hover:bg-raised'}`}
            >
              <TickEdge marks={40} filled={finished ? 1 : amount / quest.target} tone={finished ? 'gold' : 'beam'} />
              <span className="display text-xl">{quest.title}</span>
              <span className="flex items-end justify-between gap-3">
                {finished
                  ? <span className="flex items-center gap-2 text-sm font-semibold text-amber-300"><Check size={18} strokeWidth={2.6} /> Done</span>
                  : <span className="text-sm text-soft">{formatAmount(quest.metric, amount)} of {formatAmount(quest.metric, quest.target)}</span>}
                <span className={`numerals text-3xl ${finished ? 'text-amber-300' : ''}`}>+{quest.xp}<span className="ml-1 text-sm tracking-normal text-soft">XP</span></span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-5 text-sm text-soft">
        {done === 3 ? <span className="font-semibold text-amber-300">Clean sweep. +{SWEEP_XP} XP earned.</span> : <>Finish all three for <span className="font-semibold text-amber-300">+{SWEEP_XP} XP</span> more. Recording also earns 5 XP a minute.</>}
      </p>
    </section>
  );
}
