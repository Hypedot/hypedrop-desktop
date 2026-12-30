// Live recording file lifecycle.
//
// startLiveRecording is asynchronous: the renderer asks the main process to
// open a temp .webm, then builds a MediaRecorder on the program stream. If the
// broadcast ends while that IPC is still in flight, stopLiveRecording has
// already run (it saw no recorder) and releaseLiveMedia is about to kill the
// stream - yet the late start would still resolve, create a recorder on dead
// tracks and leave an orphaned temp file nobody ever stops or saves.
//
// LiveRecordingSession is a generation guard around that open: endBroadcast /
// releaseLiveMedia call invalidate() FIRST, so any in-flight open notices the
// stale generation when it resolves, discards the temp file it just created
// and reports failure instead of starting a recorder. Opens that resolve
// before invalidation are the only ones allowed to proceed, and because the
// check and the MediaRecorder creation are synchronous there is no window
// where a "valid" open can be orphaned.

export interface LiveRecordingFileApi {
  /** Opens the temp recording file; resolves with its path (null when unavailable). */
  start(title: string): Promise<string | null>;
  /** Best-effort removal of an abandoned temp file. */
  discard?(tempPath: string): Promise<unknown>;
}

export class LiveRecordingSession {
  private generation = 0;

  /**
   * Invalidates every in-flight open(). Call BEFORE stopping the recorder /
   * releasing broadcast media so a late startLiveRecording resolution aborts
   * instead of racing the teardown.
   */
  invalidate(): void {
    this.generation += 1;
  }

  /**
   * Opens the temp file for a new recording. Returns the temp path when the
   * session is still current, or null when the broadcast ended (or was
   * superseded) while the file was opening - in that case the temp file is
   * discarded so nothing is left behind.
   */
  async open(api: LiveRecordingFileApi, title: string): Promise<string | null> {
    const generation = this.generation;
    const tempPath = await api.start(title);
    if (generation !== this.generation) {
      if (tempPath) {
        try {
          await api.discard?.(tempPath);
        } catch {
          // Discard is best-effort; the main process also drops stale temps.
        }
      }
      return null;
    }
    return tempPath;
  }
}
