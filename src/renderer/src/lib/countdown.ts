import { COUNTDOWN_TAIL, playCountdown } from '../utils/gameSounds';

export const countdownEnabled = () => localStorage.getItem('hd_countdown') !== 'false';

/** Counts 3, 2, 1, 0 and finishes when the last sound has faded. Resolves to false when cancelled. */
export function startCountdown(onValue: (value: number | null) => void, sound: boolean, volume: number) {
  const timers: number[] = [];
  const silence = sound ? playCountdown(volume) : () => {};
  let finish: (completed: boolean) => void = () => {};
  const done = new Promise<boolean>(resolve => { finish = resolve; });
  onValue(3);
  [2, 1, 0].forEach((value, index) => timers.push(window.setTimeout(() => onValue(value), (index + 1) * 1000)));
  timers.push(window.setTimeout(() => { onValue(null); finish(true); }, 3000 + COUNTDOWN_TAIL * 1000 + 40));
  return {
    done,
    cancel() {
      timers.forEach(window.clearTimeout);
      silence();
      onValue(null);
      finish(false);
    }
  };
}
