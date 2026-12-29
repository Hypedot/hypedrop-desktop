import { awardProgress, type ProfileProgress } from './profileProgress';

const key = (owner: string) => `hd_xp_pending_${owner}`;
const pending = (owner: string) => Number(localStorage.getItem(key(owner))) || 0;
const setPending = (owner: string, value: number) => localStorage.setItem(key(owner), String(Math.max(0, value)));

let queue: Promise<unknown> = Promise.resolve();

/** XP waits here until it reaches the account, so closing the app or losing the connection does not lose it. */
export const addXp = (userId: string | undefined, amount: number) => setPending(userId || 'guest', pending(userId || 'guest') + amount);

/** Sends waiting XP, one write at a time: two at once would overwrite each other. */
export function flushXp(userId: string | undefined): Promise<{ before: number; progress: ProfileProgress } | null> {
  const owner = userId || 'guest';
  const run = queue.then(async () => {
    const amount = pending(owner);
    if (!amount) return null;
    const result = await awardProgress(userId, amount);
    if (!result) return null;
    setPending(owner, pending(owner) - result.granted);
    return result;
  });
  queue = run.catch(() => null);
  return run;
}
