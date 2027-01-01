/**
 * Whether a track can carry audio now, allowing a brief grace period for a
 * live track that Windows/Chromium temporarily reports as muted during a
 * device or source interruption. Quiet audio is not muted: it still arrives
 * as samples, so this never waits merely because a scene is silent.
 */
export async function waitForAudibleTrack(
  tracks: readonly MediaStreamTrack[],
  timeoutMs = 750
): Promise<boolean> {
  const isAudible = (track: MediaStreamTrack) => track.readyState === 'live' && track.enabled && !track.muted;
  if (tracks.some(isAudible)) return true;
  const candidates = tracks.filter(track => track.readyState === 'live' && track.enabled && track.muted);
  if (!candidates.length || timeoutMs <= 0) return false;

  return new Promise(resolve => {
    let settled = false;
    const finish = (result: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      candidates.forEach(track => {
        track.removeEventListener?.('unmute', check);
        track.removeEventListener?.('ended', check);
      });
      resolve(result);
    };
    const check = () => {
      if (tracks.some(isAudible)) finish(true);
      else if (!candidates.some(track => track.readyState === 'live' && track.enabled && track.muted)) finish(false);
    };
    const timer = setTimeout(() => finish(tracks.some(isAudible)), timeoutMs);
    candidates.forEach(track => {
      track.addEventListener?.('unmute', check);
      track.addEventListener?.('ended', check);
    });
    check();
  });
}
