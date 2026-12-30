/** Moments marked during a live stream, in seconds from the start of its recording. */
export type StreamMarker = { t: number };

const SAME_MOMENT_SEC = 2;
const MAX_MARKERS = 500;

/** Returns the new list, or null when there is nothing to add: a bad time, a double press or a full list. */
export function addMarker(markers: StreamMarker[], seconds: unknown): StreamMarker[] | null {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0 || markers.length >= MAX_MARKERS) return null;
  if (markers.some(marker => Math.abs(marker.t - seconds) < SAME_MOMENT_SEC)) return null;
  return [...markers, { t: Math.round(seconds * 10) / 10 }].sort((a, b) => a.t - b.t);
}

/** The markers that belong to a finished recording. */
export const markersWithin = (markers: StreamMarker[], durationSec: number) => markers.filter(marker => marker.t <= durationSec);
