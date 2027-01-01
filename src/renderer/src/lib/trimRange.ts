export type TrimRange = { start: number; end: number };
const MIN = 0.1;
const round = (value: number) => Number(value.toFixed(1));

/** Moves one end. With a longest length the other end follows, so any part of a long clip can be reached. */
export function moveTrim(range: TrimRange, side: keyof TrimRange, value: number, duration: number, longest = Infinity): TrimRange {
  if (side === 'start') {
    const start = Math.max(0, Math.min(value, range.end - MIN));
    return { start: round(start), end: round(Math.min(range.end, start + longest)) };
  }
  const end = Math.min(duration, Math.max(value, range.start + MIN));
  return { start: round(Math.max(range.start, end - longest)), end: round(end) };
}
