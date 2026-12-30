import type { StreamMarker } from '../../../main/streamMarkers';

/** People press the key just after something happened. */
const BEFORE_SEC = 25;
const AFTER_SEC = 5;
export const MIN_HIGHLIGHT_SEC = 1;
/** How far the ends of a highlight can be moved from its mark. */
const REACH_SEC = 90;

export type Range = { start: number; end: number };
const round = (value: number) => Math.round(value * 10) / 10;

/** The part of the stream suggested for a mark. */
export function rangeForMarker({ t }: StreamMarker, duration: number): Range {
  const end = Math.min(duration, Math.max(t + AFTER_SEC, MIN_HIGHLIGHT_SEC));
  return { start: round(Math.max(0, Math.min(t - BEFORE_SEC, end - MIN_HIGHLIGHT_SEC))), end: round(end) };
}

/** What the sliders cover. A slider over a four-hour stream could not be moved by a single second. */
export const reachOfMarker = ({ t }: StreamMarker, duration: number): Range =>
  ({ start: round(Math.max(0, t - REACH_SEC)), end: round(Math.min(duration, t + REACH_SEC)) });

/** Moves one end, keeping the highlight inside its reach and at least a second long. */
export function moveEnd(range: Range, reach: Range, side: keyof Range, value: number): Range {
  if (side === 'start') return { ...range, start: round(Math.max(reach.start, Math.min(value, range.end - MIN_HIGHLIGHT_SEC))) };
  return { ...range, end: round(Math.min(reach.end, Math.max(value, range.start + MIN_HIGHLIGHT_SEC))) };
}

export function clock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  const two = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(whole / 3600), minutes = Math.floor(whole / 60) % 60;
  return hours ? `${hours}:${two(minutes)}:${two(whole % 60)}` : `${minutes}:${two(whole % 60)}`;
}

type MarkOptions = {
  /** When the recording of the stream began, or null while there is none. */
  startedAt: number | null;
  mark: (seconds: number) => Promise<{ ok: boolean; count: number }>;
  onMarked: (message: string) => void;
  onProblem: (message: string) => void;
  now?: number;
};

export async function markMoment({ startedAt, mark, onMarked, onProblem, now = Date.now() }: MarkOptions) {
  if (!startedAt) return onProblem('This stream is not being recorded, so moments cannot be marked.');
  const seconds = Math.max(0, (now - startedAt) / 1000);
  try {
    // A second press on the same moment is ignored without a message.
    if ((await mark(seconds)).ok) onMarked(`Moment marked at ${clock(seconds)}`);
  } catch {
    onProblem('The moment could not be marked. Your stream is still running.');
  }
}
