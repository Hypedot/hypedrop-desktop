import React, { useCallback, useEffect, useState } from 'react';
import { moderationList, type ModerationAction, type ModerationList, type Person } from '../lib/liveModeration';

type Props = {
  streamerId: string;
  isStreamer: boolean;
  userId?: string;
  run: (action: ModerationAction, person: Person) => Promise<void>;
};

const small = 'rounded-lg px-2 py-1 text-2xs font-semibold';

/** Who is watching, timed out, banned or a moderator. */
export default function ModerationPanel({ streamerId, isStreamer, userId, run }: Props) {
  const [list, setList] = useState<ModerationList | null>(null);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState('');
  const load = useCallback(() => moderationList(streamerId).then(
    next => { setList(next); setError(''); },
    err => setError(err.message)
  ), [streamerId]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(load, 10000);
    return () => window.clearInterval(timer);
  }, [load]);

  const act = async (action: ModerationAction, person: Person) => {
    setConfirming('');
    await run(action, person);
    await load();
  };
  const button = (label: string, action: ModerationAction, person: Person, danger = false) => (
    <button key={action} type="button" onClick={() => void act(action, person)} aria-label={`${label}: ${person.name}`}
      className={`${small} ${danger ? 'bg-red-500/15 text-red-300 hover:bg-red-500/25' : 'bg-raised text-chalk hover:bg-lift'}`}>{label}</button>
  );
  if (error && !list) return <p role="alert" className="flex-1 p-4 text-xs text-red-300">{error}</p>;
  if (!list) return <p className="flex-1 p-4 text-xs text-dim">Loading viewers…</p>;

  const moderators = new Set(list.moderators.map(person => person.id));
  const section = (title: string, people: Person[], empty: string | null, actions: (person: Person) => React.ReactNode) =>
    people.length || empty ? (
      <section key={title} className="mb-5">
        <h4 className="text-xs font-semibold text-soft">{title} {people.length > 0 && <span className="text-dim">{people.length}</span>}</h4>
        {people.length ? (
          <ul className="mt-2 space-y-1.5">
            {people.map(person => (
              <li key={person.id} className="rounded-xl bg-well px-3 py-2">
                <p className="truncate text-xs font-semibold">{person.name}{moderators.has(person.id) && title === 'Watching' && <span className="ml-1.5 font-normal text-cyan-300">Moderator</span>}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden">{actions(person)}</div>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-xs text-dim">{empty}</p>}
      </section>
    ) : null;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      {section('Watching', list.viewers, 'No signed-in viewers right now. Guests are not listed.', person => {
        if (person.id === userId || (!isStreamer && moderators.has(person.id))) return null;
        if (confirming === person.id) return <>
          {button('Yes, ban', 'ban', person, true)}
          <button type="button" onClick={() => setConfirming('')} className={`${small} bg-raised hover:bg-lift`}>Cancel</button>
        </>;
        return <>
          {button('Kick', 'kick', person)}
          {button('Time out', 'timeout', person)}
          {isStreamer && !moderators.has(person.id) && button('Make moderator', 'add_moderator', person)}
          {isStreamer && <button type="button" onClick={() => setConfirming(person.id)} className={`${small} bg-red-500/15 text-red-300 hover:bg-red-500/25`}>Ban</button>}
        </>;
      })}
      {section('Timed out', list.timed_out, null, person => button('End timeout', 'end_timeout', person))}
      {section('Moderators', list.moderators, null, person => isStreamer && button('Remove', 'remove_moderator', person))}
      {isStreamer && section('Banned', list.banned, null, person => button('Unban', 'unban', person))}
    </div>
  );
}
