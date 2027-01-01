import React, { useEffect, useRef, useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { CareerMedal, LevelMedal } from './Medal';
import { medalIcons } from './medalIcons';
import { RANKS, TIERS, rankIndex } from '../lib/progression';
import { pulse, strike } from '../lib/pulse';
import type { Celebration } from '../lib/useProgression';
import { useWindowFocused } from '../lib/useWindowFocused';
import { playReward } from '../utils/gameSounds';

type Props = { items: Celebration[]; onDone: () => void; paused: boolean; quiet: boolean };

/** Shows what was earned, one thing at a time. It waits while a game is being recorded or is in front. */
export default function Celebrations({ items, onDone, paused, quiet }: Props) {
  const focused = useWindowFocused();
  const next = items[0];
  // Several levels at once are one moment, not three.
  const skipped = next?.type === 'level' && items.slice(1).some(item => item.type === 'level');
  const ready = !!next && !paused && focused && !skipped;
  useEffect(() => { if (skipped) onDone(); }, [skipped, next, onDone]);

  if (!ready) return null;
  return next.type === 'level'
    ? <LevelUp key={`level-${next.level}`} level={next.level} hypePoints={next.hypePoints} quiet={quiet} onDone={onDone} />
    : <Toast key={next.type === 'quest' ? next.quest.id : next.type === 'medal' ? `${next.track.metric}${next.tier}` : 'sweep'} item={next} quiet={quiet} onDone={onDone} hurry={items.length > 2} />;
}

function Toast({ item, onDone, quiet, hurry }: { item: Exclude<Celebration, { type: 'level' }>; onDone: () => void; quiet: boolean; hurry: boolean }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const rect = boxRef.current!.getBoundingClientRect();
    pulse({ x: rect.left + 48, y: rect.top + rect.height / 2, power: item.type === 'quest' ? 0.5 : 0.8, tone: 'gold', sparks: item.type === 'quest' ? 24 : 60 });
    if (!quiet) playReward(item.type);
    const started = performance.now();
    let frame = requestAnimationFrame(function count(now) {
      const part = Math.min(1, (now - started - 250) / 700);
      setShown(Math.max(0, Math.round(item.xp * (1 - Math.pow(1 - Math.max(0, part), 3)))));
      if (part < 1) frame = requestAnimationFrame(count);
    });
    const timer = window.setTimeout(onDone, hurry ? 2200 : 3800);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(timer); };
  }, []);

  const title = item.type === 'quest' ? item.quest.title : item.type === 'sweep' ? 'Clean sweep' : `${item.track.name}, ${TIERS[item.tier - 1].toLowerCase()}`;
  const line = item.type === 'quest' ? 'Quest finished' : item.type === 'sweep' ? 'All three quests today' : 'New medal';
  return (
    <div ref={boxRef} role="status" className="reward-in fixed right-6 top-12 z-[105] flex w-[380px] items-center gap-4 rounded-2xl bg-sheet p-4 pr-5" style={{ boxShadow: 'inset 0 0 0 1.5px rgba(255,203,102,.65), 0 24px 60px rgba(0,0,0,.5)' }}>
      <div className="grid h-16 w-16 flex-shrink-0 place-items-center">
        {item.type === 'medal'
          ? <CareerMedal tier={item.tier} icon={medalIcons[item.track.metric]!} />
          : <span className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-300 text-ink">{item.type === 'quest' ? <Check size={26} strokeWidth={3} /> : <Sparkles size={24} strokeWidth={2.4} />}</span>}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-soft">{line}</p>
        <p className="mt-0.5 text-[15px] font-semibold leading-5">{title}</p>
      </div>
      <p className="numerals text-3xl text-amber-300">+{shown}<span className="ml-1 text-xs tracking-normal">XP</span></p>
    </div>
  );
}

function LevelUp({ level, hypePoints, quiet, onDone }: { level: number; hypePoints: number; quiet: boolean; onDone: () => void }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const index = rankIndex(level);
  const newRank = RANKS[index].from === level;
  const nextRank = RANKS[index + 1];

  useEffect(() => {
    if (!quiet) playReward('level');
    buttonRef.current?.focus({ preventScroll: true });
    const middle = { x: window.innerWidth / 2, y: window.innerHeight * 0.4 };
    pulse({ ...middle, power: 0.5 });
    // The hit lands when the last facet locks in.
    const hit = window.setTimeout(() => {
      pulse({ ...middle, power: 1.8, tone: 'gold', sparks: 150 });
      strike();
      window.setTimeout(() => pulse({ ...middle, power: 1.2 }), 170);
    }, 720);
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onDone(); };
    window.addEventListener('keydown', close);
    return () => { window.clearTimeout(hit); window.removeEventListener('keydown', close); };
  }, []);

  return (
    <div role="dialog" aria-modal="true" aria-label={`Level ${level}`} className="veil-in fixed inset-0 z-[108] grid place-items-center" style={{ background: 'radial-gradient(circle at 50% 40%, rgba(30,40,140,.55), rgba(4,8,32,.9) 60%)' }}>
      <div className="grid justify-items-center text-center">
        <div className="medal-land h-[300px] w-[300px]"><LevelMedal level={level} assemble /></div>
        <div className="after-hit">
          <h2 className="display mt-8 text-5xl">{newRank ? `You are ${/^[AEIOU]/.test(RANKS[index].name) ? 'an' : 'a'} ${RANKS[index].name}` : `Level ${level}`}</h2>
          <p className="mt-4 text-lg text-soft">
            <span className="font-semibold text-amber-300">+{hypePoints} HypePoints</span>
            {nextRank && <>, {nextRank.from - level} {nextRank.from - level === 1 ? 'level' : 'levels'} to {nextRank.name}</>}
          </p>
          <button ref={buttonRef} onClick={onDone} className="btn-ice mt-8 h-12 px-8 text-base">Keep going</button>
        </div>
      </div>
    </div>
  );
}
