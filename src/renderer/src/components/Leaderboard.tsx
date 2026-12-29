import React, { useEffect, useState } from 'react';
import { LevelMedal } from './Medal';
import BetaBadge from './BetaBadge';
import { UserAnimatedBadge } from './AnimatedIcon';
import { Segmented } from './Controls';
import { loadBoard, type BoardRange, type BoardRow } from '../lib/board';

const RANGES = [{ value: 'today', label: 'Today' }, { value: 'week', label: 'This week' }, { value: 'all', label: 'All time' }] as const;

/** Everyone's daily quests. `finished` changes when you finish one, so your own row moves. */
export default function Leaderboard({ signedIn, finished, onSignIn }: { signedIn: boolean; finished: number; onSignIn: () => void }) {
  const [range, setRange] = useState<BoardRange>('today');
  const [rows, setRows] = useState<BoardRow[] | null | undefined>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    const load = () => loadBoard(range).then(
      data => { if (current) { setRows(data); setFailed(false); } },
      () => { if (current) setFailed(true); }
    );
    // A quest that was just finished needs a moment to arrive.
    const first = window.setTimeout(load, finished ? 900 : 0);
    const timer = window.setInterval(load, 60000);
    return () => { current = false; window.clearTimeout(first); window.clearInterval(timer); };
  }, [range, finished, signedIn]);

  const top = rows?.[0]?.xp || 1;
  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <h2 className="display text-2xl">Quest leaderboard</h2>
        <div className="w-[300px]"><Segmented label="Leaderboard period" options={RANGES} value={range} onChange={value => { setRange(value); setRows(undefined); }} isPro /></div>
      </div>
      {rows?.length ? (
        <ol className="space-y-1.5">
          {rows.map(row => (
            <li key={row.user_id} className={`relative flex h-[60px] items-center gap-4 overflow-hidden rounded-xl pl-5 pr-6 ${row.is_me ? 'bg-iris' : 'bg-panel'}`}>
              {/* Each row is as long as its score. */}
              <span aria-hidden className={`board-bar absolute inset-y-0 left-0 ${row.is_me ? 'bg-white/10' : 'bg-surface'}`} style={{ width: `${(row.xp / top) * 100}%` }} />
              <span className={`numerals relative w-10 text-2xl ${row.place <= 3 ? 'text-amber-300' : row.is_me ? 'text-chalk' : 'text-dim'}`}>{row.place}</span>
              <span className="relative h-10 w-10 flex-shrink-0"><LevelMedal level={row.level} /></span>
              <span className="relative min-w-0 flex-1 truncate text-[15px] font-semibold"><UserAnimatedBadge icon={row.active_icon} size={15} className="mr-1" />{row.username}{row.is_beta_tester && <BetaBadge className="ml-2" />}{row.is_me && <span className="ml-2 font-medium text-soft">You</span>}</span>
              <span className="relative hidden text-sm text-soft sm:inline">{row.quests} {Number(row.quests) === 1 ? 'quest' : 'quests'}</span>
              <span className="numerals relative w-24 text-right text-2xl">{Number(row.xp).toLocaleString()}<span className="ml-1 text-xs tracking-normal text-soft">XP</span></span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="rounded-2xl bg-panel p-7 text-sm text-soft">
          {failed ? 'The leaderboard could not be reached. It tries again every minute.'
            : rows === undefined ? 'Loading the leaderboard…'
            : rows === null ? 'The leaderboard is not open yet. Your finished quests still earn XP and medals.'
            : 'Nobody has finished a quest in this period yet. First place is free.'}
        </p>
      )}
      {!signedIn && rows !== null && <p className="mt-4 text-sm text-soft"><button onClick={onSignIn} className="font-semibold text-cyan-300 hover:text-chalk">Sign in</button> to put your name on it.</p>}
    </section>
  );
}
