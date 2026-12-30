// LIVE source switching.
//
// While broadcasting, the outgoing program is normally the LIVE Studio
// compositor's canvas stream: its video track is what WebRTC senders, the
// live recorder and the clip buffer all point at. Swapping sources must feed
// the compositor a new picture WITHOUT touching that track, or every viewer
// and the recording would freeze on the old (stopped) frame.
//
// Without a stable program feed (raw-stream fallback) the recorded stream's
// video track is the capture track itself, and its track set cannot change
// once MediaRecorder starts. Viewers already connected follow the new source
// through RTCRtpSender.replaceTrack; `onProgramVideoTrack` lets the caller
// rebuild the program stream so viewers joining AFTER the swap also get the
// current source. Because the recorder cannot follow the swap in that mode,
// `onRecordingLimited` fires so the caller can warn explicitly instead of
// silently producing a frozen recording. Game audio follows through
// mixer.setCaptureStream either way.
//
// This module stays dependency-free so it can be unit-tested in plain Node;
// callers pass the desktop capturer in via `capture`.

export interface LiveSwapSender {
  track?: { kind: string } | null;
  replaceTrack(track: any): Promise<void>;
}

export interface LiveSwapPeer {
  getSenders(): LiveSwapSender[];
}

export interface LiveSwapStream {
  getTracks(): { kind?: string; stop(): void }[];
  getVideoTracks?(): { kind?: string; stop(): void }[];
}

export interface LiveSourceSwapOptions {
  sourceId: string;
  width: number;
  height: number;
  fps: number;
  audio: boolean;
  /** Active scene compositor; when present its canvas track is the program feed. */
  compositor?: { attachScreen(stream: any): void } | null;
  /** Live audio mixer; re-plugs game/desktop audio onto the new capture. */
  mixer?: { setCaptureStream?(stream: any): void } | null;
  /** WebRTC peers currently receiving the broadcast. */
  peers?: Iterable<LiveSwapPeer>;
  /** The capture stream being replaced; stopped once the swap succeeds. */
  previousCapture?: LiveSwapStream | null;
  /** Desktop capturer (captureDesktop in the app). */
  capture: (options: { sourceId: string; width: number; height: number; fps: number; audio: boolean }) => Promise<{ stream: any; audioMissing?: boolean }>;
  onAudioMissing?: () => void;
  /**
   * Raw fallback only: the new capture's video track, so the caller can point
   * the program stream (liveStreamRef) at it for viewers joining after the
   * swap. Never invoked on the compositor/passthrough path - there the stable
   * canvas track already shows the new source.
   */
  onProgramVideoTrack?: (track: any) => void;
  /**
   * Raw fallback only, no stable program track: an active MediaRecorder keeps
   * recording the previous (now stopped) video track, so the local recording
   * freezes on the old source. Fired so the caller can warn the streamer
   * explicitly instead of silently producing a frozen file.
   */
  onRecordingLimited?: () => void;
  /**
   * Re-checked after the new capture resolves and before it is applied. When
   * it returns false (a newer swap was requested, or the broadcast ended
   * mid-capture) the fresh stream's tracks are stopped and `null` is returned
   * instead of touching the live program feed.
   */
  shouldApply?: () => boolean;
}

/**
 * Moves every sender in `applied` back onto the track it held before the
 * swap. Returns how many restores failed - those senders are treated as
 * closed peers, but callers surface the count instead of hiding it.
 */
async function restoreSenders(applied: { sender: LiveSwapSender; previous: any }[]): Promise<number> {
  let failures = 0;
  for (const entry of applied) {
    if (!entry.previous) continue;
    try {
      await entry.sender.replaceTrack(entry.previous);
    } catch {
      failures += 1;
    }
  }
  return failures;
}

/**
 * Captures `sourceId` and moves the live broadcast onto it.
 * Returns the new capture stream, or throws when capture fails.
 */
export async function swapLiveCaptureSource(options: LiveSourceSwapOptions): Promise<any | null> {
  // A swap that was superseded or outlived its broadcast must not even open a
  // capture: doing so would briefly light up a source the user already left.
  if (options.shouldApply && !options.shouldApply()) return null;
  const { stream, audioMissing } = await options.capture({
    sourceId: options.sourceId,
    width: options.width,
    height: options.height,
    fps: options.fps,
    audio: options.audio
  });
  if (options.shouldApply && !options.shouldApply()) {
    // The broadcast ended (or a newer swap won) while the desktop capturer
    // was opening. Release the fresh capture so no abandoned stream stays live.
    stream?.getTracks?.().forEach((track: any) => track.stop());
    return null;
  }
  if (audioMissing) options.onAudioMissing?.();

  const compositor = options.compositor ?? null;
  const mixer = options.mixer ?? null;

  if (compositor) {
    // The program feed is a stable canvas track (scene compositor or the
    // raw-fallback passthrough): hand it the new picture and leave the
    // canvas/WebRTC/recording tracks completely untouched. Viewers already
    // connected AND viewers joining later both see the new source, and the
    // MediaRecorder keeps recording live frames.
    //
    // The mixer is re-plugged FIRST: if it throws (e.g. the AudioContext died),
    // the program feed was never touched and the mixer's audio bus is restored
    // to the confirmed capture before the abandoned stream is released.
    try {
      mixer?.setCaptureStream?.(stream);
      compositor.attachScreen(stream);
    } catch (err) {
      try {
        if (options.previousCapture) mixer?.setCaptureStream?.(options.previousCapture);
      } catch {
        // Mixer rollback is best-effort; the error below still propagates.
      }
      stream?.getTracks?.().forEach((track: any) => track.stop());
      throw err;
    }
  } else {
    // Degraded raw fallback: no stable track exists, so the recorded stream
    // cannot follow the swap. Existing viewers move via replaceTrack; the
    // callback lets the caller repoint the program stream for future joins.
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      // Senders we already moved, with the track each held before - needed to
      // roll back when the swap is superseded, the broadcast ends, or a
      // replaceTrack call fails part-way through.
      const applied: { sender: LiveSwapSender; previous: any }[] = [];
      let aborted = false;
      let failure: any = null;
      for (const peer of options.peers ?? []) {
        for (const sender of peer.getSenders()) {
          // Broadcast teardown or a newer swap can land between replaceTrack
          // awaits; stop pushing the new source once it is no longer current.
          if (options.shouldApply && !options.shouldApply()) { aborted = true; break; }
          if (sender.track?.kind !== 'video') continue;
          const previousTrack = sender.track;
          try {
            await sender.replaceTrack(videoTrack);
          } catch (err) {
            failure = err;
            break;
          }
          applied.push({ sender, previous: previousTrack });
          if (options.shouldApply && !options.shouldApply()) { aborted = true; break; }
        }
        if (aborted || failure) break;
      }

      if (aborted || failure) {
        // The mixer has not been touched yet. Avoid re-plugging it during
        // cancellation, which can itself fail if the audio context closed.
        const failures = await restoreSenders(applied);
        stream?.getTracks?.().forEach((track: any) => track.stop());
        if (failures) {
          throw new Error(`${failure instanceof Error ? failure.message : failure ? String(failure) : 'Source switch cancelled'} (${failures} viewer sender(s) could not be restored)`);
        }
        if (failure) throw failure;
        return null;
      }

      // All senders are on the new track. If re-plugging the mixer's audio
      // bus throws now, the swap must not be left half-applied: roll the
      // senders back, restore the mixer's audio to the confirmed capture and
      // release the abandoned stream before propagating the error.
      try {
        mixer?.setCaptureStream?.(stream);
      } catch (err) {
        const failures = await restoreSenders(applied);
        try {
          if (options.previousCapture) mixer?.setCaptureStream?.(options.previousCapture);
        } catch {
          // Mixer rollback is best-effort; the error below still propagates.
        }
        stream?.getTracks?.().forEach((track: any) => track.stop());
        if (failures > 0) {
          // A sender that could not be restored is treated as a closed peer;
          // surface that explicitly instead of silently diverging viewers.
          throw new Error(
            `${err instanceof Error ? err.message : String(err)} ` +
            `(${failures} viewer sender(s) could not be restored)`
          );
        }
        throw err;
      }
      options.onProgramVideoTrack?.(videoTrack);
      options.onRecordingLimited?.();
    } else {
      stream?.getTracks?.().forEach((track: any) => track.stop());
      throw new Error('The selected source did not provide a video track.');
    }
  }

  // The old capture is fully detached now (compositor video element, mixer
  // audio nodes and sender tracks are all off it), so release it.
  options.previousCapture?.getTracks().forEach(track => track.stop());
  return stream;
}

// ---------------------------------------------------------------------------
// Serialized swap queue
// ---------------------------------------------------------------------------
// Source picks can arrive faster than the desktop capturer opens a stream.
// Running them concurrently lets an older, slower capture resolve last and
// overwrite the newer source. The queue runs one swap at a time and only the
// newest enqueued swap is allowed to apply; `invalidate()` (broadcast end)
// aborts everything queued and in flight.

export interface LiveSwapQueue {
  /**
   * Enqueue a swap. `task` receives `isCurrent()` - false once a newer swap
   * was enqueued or the queue was invalidated. Resolves with the task's
   * result, or null when the swap was superseded before it could run.
   */
  enqueue<T>(task: (isCurrent: () => boolean) => Promise<T>): Promise<T | null>;
  /** Aborts every queued and in-flight swap. Call when the broadcast ends. */
  invalidate(): void;
}

export function createLiveSwapQueue(): LiveSwapQueue {
  let chain: Promise<void> = Promise.resolve();
  let latest = 0;
  return {
    enqueue(task) {
      const run = ++latest;
      const isCurrent = () => run === latest;
      const result = chain.then(async () => {
        if (!isCurrent()) return null;
        return task(isCurrent);
      });
      // A failed swap must not wedge the queue for the next source pick.
      chain = result.then(() => undefined, () => undefined);
      return result;
    },
    invalidate() {
      latest += 1;
    }
  };
}
