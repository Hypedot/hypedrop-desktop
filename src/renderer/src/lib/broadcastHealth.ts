export type BroadcastHealth = {
  level: 'smooth' | 'waiting' | 'lagging' | 'stuck';
  label: string;
  detail: string;
  viewers: number;
};

const STALL_MS = 3000;

type Sample = {
  frames: number;
  bytes: number;
  time: number;
  advancedAt: number;
  count: number;
  fps: number;
  kbps: number;
  baseline: number;
  dropped: boolean;
};

const health = (level: BroadcastHealth['level'], detail: string, viewers = 0): BroadcastHealth => ({
  level,
  detail,
  viewers,
  label: level === 'smooth' ? 'LIVE • Broadcasting Smoothly'
    : level === 'waiting' ? 'LIVE • Waiting for Viewers'
    : level === 'lagging' ? 'Stream Lagging'
    : 'Stream Stuck — Check Capture'
});

/** Returns a check to run every couple of seconds against the viewer connections and capture track. */
export function createHealthMonitor() {
  const samples = new WeakMap<RTCPeerConnection, Sample>();

  async function sample(peer: RTCPeerConnection): Promise<Sample | undefined> {
    const previous = samples.get(peer);
    const now = performance.now();
    // Too soon for a meaningful frame rate (e.g. a check triggered by an ICE change).
    if (previous && now - previous.time < 1000) return previous;
    let video: any;
    (await peer.getStats()).forEach(report => {
      if (report.type === 'outbound-rtp' && report.kind === 'video') video = report;
    });
    if (!video) return previous;

    const frames = video.framesEncoded ?? 0;
    const bytes = video.bytesSent ?? 0;
    const next: Sample = previous
      ? { ...previous, frames, bytes, time: now, count: previous.count + 1 }
      : { frames, bytes, time: now, advancedAt: now, count: 0, fps: 0, kbps: 0, baseline: 0, dropped: false };
    if (previous) {
      const seconds = (now - previous.time) / 1000;
      next.fps = (frames - previous.frames) / seconds;
      next.kbps = ((bytes - previous.bytes) * 8) / seconds / 1000;
      if (frames > previous.frames) next.advancedAt = now;
      // The first interval is the encoder ramping up, so it is not judged.
      next.dropped = next.count > 1 && next.fps < Math.max(8, previous.baseline * 0.5);
      if (next.count > 1 && !next.dropped) {
        next.baseline = previous.baseline ? previous.baseline * 0.7 + next.fps * 0.3 : next.fps;
      }
    }
    samples.set(peer, next);
    return next;
  }

  return async function check(peers: RTCPeerConnection[], track: MediaStreamTrack | undefined) {
    const connected = peers.filter(peer => ['connected', 'completed'].includes(peer.iceConnectionState));
    const viewers = connected.length;
    if (!track || track.readyState === 'ended') return health('stuck', 'The capture source closed.', viewers);
    if (track.muted) return health('stuck', 'The capture source stopped producing frames.', viewers);

    const failed = peers.filter(peer => peer.iceConnectionState === 'failed').length;
    const lost = failed + peers.filter(peer => peer.iceConnectionState === 'disconnected').length;
    const lostDetail = `${lost} of ${peers.length} viewer connection${peers.length === 1 ? '' : 's'} ${failed ? 'failed' : 'interrupted'}.`;

    if (!connected.length) {
      if (failed) return health('stuck', lostDetail);
      if (lost) return health('lagging', lostDetail);
      return health('waiting', 'Capture is running.');
    }

    // The healthiest connection reflects the capture; one viewer's bad network should not look like a freeze.
    const best = (await Promise.all(connected.map(sample)))
      .filter((entry): entry is Sample => !!entry)
      .sort((a, b) => b.fps - a.fps)[0];
    const stalledFor = best ? performance.now() - best.advancedAt : 0;
    if (stalledFor > STALL_MS) return health('stuck', `No new video frames for ${Math.round(stalledFor / 1000)}s.`, viewers);
    if (best?.dropped) return health('lagging', `Down to ${Math.round(best.fps)} fps (a completely still screen can also cause this).`, viewers);
    if (lost) return health('lagging', lostDetail, viewers);
    return health('smooth', best && best.count > 0 ? `${Math.round(best.fps)} fps · ${Math.round(best.kbps)} kbps` : 'Measuring…', viewers);
  };
}
