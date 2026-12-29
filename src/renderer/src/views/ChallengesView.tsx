import React from 'react';
import { Check } from 'lucide-react';

const FILTERS = ['All', 'Active', 'Completed'] as const;

export default function ChallengesView({ ctx }: { ctx: any }) {
  const { challengeMilestones, challengeFilter, setChallengeFilter } = ctx;
  const done = challengeMilestones.filter((item: any) => item.completed).length;
  const visible = challengeMilestones.filter((item: any) =>
    challengeFilter === 'All' || (challengeFilter === 'Completed') === item.completed);

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-4xl">Challenges</h1>
          <p className="mt-2 text-sm text-soft">{done} of {challengeMilestones.length} done, counted from the clips on this PC</p>
        </div>
        <div className="flex rounded-xl bg-well p-1">
          {FILTERS.map(filter => (
            <button
              key={filter}
              aria-pressed={challengeFilter === filter}
              onClick={() => setChallengeFilter(filter)}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${challengeFilter === filter ? 'bg-iris text-white' : 'text-soft hover:text-chalk'}`}
            >
              {filter}
            </button>
          ))}
        </div>
      </div>
      <ul className="mt-10 space-y-2">
        {visible.map((item: any) => (
          // The row is its own progress bar.
          <li key={item.title} className="relative flex items-center gap-6 overflow-hidden rounded-2xl bg-surface px-7 py-6">
            <div className="absolute inset-y-0 left-0 bg-surface" style={{ width: `${item.progress}%` }} />
            <div className="relative min-w-0 flex-1">
              <h2 className="display text-xl">{item.title}</h2>
              <p className="mt-1 text-sm text-soft">{item.target}</p>
            </div>
            {item.completed
              ? <span className="relative flex items-center gap-2 text-sm font-semibold text-amber-300"><Check size={17} /> Done</span>
              : <span className="numerals relative text-3xl">{item.progress}<span className="ml-0.5 text-lg text-soft">%</span></span>}
          </li>
        ))}
        {!visible.length && <li className="py-16 text-center text-sm text-soft">Nothing here yet. Your progress counts up as you save clips.</li>}
      </ul>
    </div>
  );
}
