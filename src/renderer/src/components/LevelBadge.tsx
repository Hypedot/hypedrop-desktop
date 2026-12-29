import React, { useEffect, useRef, useState } from 'react';
import { LevelMedal } from './Medal';
import { XP_PER_LEVEL } from '../lib/progression';

/** Your medal in the menu, ringed by the way to the next level. New XP flies out of it. */
export default function LevelBadge({ level, xp, open, onClick }: { level: number; xp: number; open: boolean; onClick: () => void }) {
  const seen = useRef(xp);
  const [gain, setGain] = useState<{ amount: number; id: number } | null>(null);
  useEffect(() => {
    const amount = xp - seen.current;
    seen.current = xp;
    // A large jump is the account loading, not something that was just earned.
    if (amount <= 0 || amount > 1000) return;
    setGain({ amount, id: Date.now() });
    const timer = window.setTimeout(() => setGain(null), 1900);
    return () => window.clearTimeout(timer);
  }, [xp]);

  const inLevel = xp % XP_PER_LEVEL;
  const ring = 2 * Math.PI * 23;
  return (
    <button onClick={onClick} title={`Level ${level}, ${XP_PER_LEVEL - inLevel} XP to the next`} aria-label={`Level ${level}. Open your medals`} className={`relative hidden flex-shrink-0 items-center gap-3 rounded-xl text-left [@media(min-height:720px)]:flex ${open ? 'px-1.5' : 'justify-center'}`}>
      <span className="relative h-[50px] w-[50px] flex-shrink-0">
        <svg viewBox="0 0 50 50" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="2.6" aria-hidden>
          <circle cx="25" cy="25" r="23" stroke="rgba(100,128,235,.28)" />
          <circle cx="25" cy="25" r="23" stroke="#A98BFF" strokeLinecap="round" strokeDasharray={`${(inLevel / XP_PER_LEVEL) * ring} ${ring}`} style={{ transition: 'stroke-dasharray .8s cubic-bezier(.2,.8,.3,1)' }} />
        </svg>
        <span className="absolute inset-[6px]"><LevelMedal level={level} /></span>
      </span>
      {open && <span className="min-w-0"><span className="block text-sm font-semibold">Level {level}</span><span className="block text-xs text-soft">{inLevel} of {XP_PER_LEVEL} XP</span></span>}
      {gain && <span key={gain.id} className="xp-fly pointer-events-none absolute left-1/2 top-0 whitespace-nowrap text-sm font-bold text-amber-300">+{gain.amount} XP</span>}
    </button>
  );
}
