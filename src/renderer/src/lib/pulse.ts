/** Every press sends a wave of light through the app. This is the wire between what is pressed and what lights up. */
export type Tone = 'beam' | 'signal' | 'gold';
export type Pulse = { x: number; y: number; power: number; tone: Tone; sparks?: number };

export const WAVE_SPEED = 3.2; // pixels per millisecond

type Listener = (pulse: Pulse) => void;
const listeners = new Set<Listener>();
let lastPress = { x: 0, y: 0, at: -Infinity };

export const onPulse = (listener: Listener) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const notePress = (x: number, y: number) => { lastPress = { x, y, at: performance.now() }; };

/** Where the player just pressed, or the middle of the window for a hotkey. */
export function pressPoint() {
  const recent = performance.now() - lastPress.at < 700;
  return recent ? { x: lastPress.x, y: lastPress.y } : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

export const effectsEnabled = () => localStorage.getItem('hd_effects') !== 'false';
export function motionAllowed() {
  return effectsEnabled() && document.hasFocus() && !document.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function pulse(options: Partial<Pulse> = {}) {
  if (!motionAllowed()) return;
  const next: Pulse = { ...pressPoint(), power: 1, tone: 'beam', ...options };
  listeners.forEach(listener => listener(next));
}

const strikes = new Set<() => void>();
/** Lightning strikes the name when something real happens: a saved clip, a new level, a recording that begins. */
export const onStrike = (listener: () => void) => {
  strikes.add(listener);
  return () => { strikes.delete(listener); };
};
export const strike = () => strikes.forEach(listener => listener());

const TILES = 'article, .glass, li, [data-tile]';

/** Builds the page outwards from the press, at the speed of the wave that is lighting it. */
export function revealFrom(page: HTMLElement) {
  if (!motionAllowed()) return;
  const { x, y } = pressPoint();
  const box = page.getBoundingClientRect();
  const height = window.innerHeight;
  const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, height - y));
  const at = `${x - box.left}px ${y - box.top}px`;
  page.animate(
    [{ clipPath: `circle(0px at ${at})`, scale: 0.985 }, { clipPath: `circle(${reach}px at ${at})`, scale: 1 }],
    { duration: reach / WAVE_SPEED, easing: 'cubic-bezier(.3,.1,.5,1)' }
  );
  let moved = 0;
  for (const tile of page.querySelectorAll<HTMLElement>(TILES)) {
    if (moved >= 40) break;
    if (tile.parentElement?.closest(TILES)) continue; // its container already moves
    const rect = tile.getBoundingClientRect();
    if (!rect.width || rect.top > height || rect.bottom < 0) continue;
    const dx = rect.left + rect.width / 2 - x;
    const dy = rect.top + rect.height / 2 - y;
    const distance = Math.hypot(dx, dy) || 1;
    moved++;
    tile.animate(
      [
        { translate: `${(-dx / distance) * 46}px ${(-dy / distance) * 46}px`, scale: 0.86, opacity: 0 },
        { translate: `${(dx / distance) * 5}px ${(dy / distance) * 5}px`, scale: 1.012, opacity: 1, offset: 0.62 },
        { translate: '0px 0px', scale: 1, opacity: 1 }
      ],
      { duration: 520, delay: Math.max(0, distance / WAVE_SPEED - 60), easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' }
    );
  }
}
