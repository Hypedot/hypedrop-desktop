/**
 * Footage that has been recorded but is not in the library yet. Quitting or updating while there is any
 * would throw it away, so both ask here first.
 */
export function createUnsavedClips() {
  // The value says whether the clip is still being recorded, as opposed to being saved.
  const pending = new Map<string, boolean>();
  const attention = new Set<string>();
  let waiting: { skipRecording: boolean; saved: boolean; run: (saved: boolean) => void }[] = [];
  const blocked = (skipRecording: boolean) => [...pending.values()].some(recording => !(skipRecording && recording));
  const settle = () => {
    const ready = waiting.filter(waiter => !blocked(waiter.skipRecording));
    waiting = waiting.filter(waiter => !ready.includes(waiter));
    ready.forEach(waiter => waiter.run(waiter.saved));
  };
  const fail = () => waiting.forEach(waiter => { waiter.saved = false; });
  return {
    add(path: string, { recording = false } = {}) { attention.delete(path); pending.set(path, recording); },
    /** Recording is over, the clip still has to be saved. */
    finishing(path: string) {
      if (pending.has(path)) pending.set(path, false);
    },
    /** The same clip continues under another file, for example after compressing it. */
    replace(from: string, to: string) {
      attention.delete(from);
      if (pending.delete(from)) pending.set(to, false);
    },
    done(path: string) {
      attention.delete(path);
      if (pending.delete(path)) settle();
    },
    /** Saving did not work. Whoever is waiting must not treat the clip as safe. */
    failed(path: string, recoverable = false) {
      const wasPending = pending.delete(path);
      if (recoverable) attention.add(path);
      if (!wasPending && !recoverable) return;
      fail();
      settle();
    },
    /** Recoverable footage remains on disk but is not in the library. */
    markAttention(path: string) {
      pending.delete(path);
      attention.add(path);
      fail();
      settle();
    },
    attentionExcept(active: Set<string>) {
      for (const path of [...pending.keys()]) {
        if (active.has(path)) continue;
        pending.delete(path);
        attention.add(path);
      }
      fail();
      settle();
    },
    /** Nothing will finish these any more, because the window that was saving them is gone. */
    clear() {
      if (pending.size) fail();
      pending.clear();
      settle();
    },
    any: () => pending.size > 0 || attention.size > 0,
    hasAttention: () => attention.size > 0,
    attentionPaths: () => [...attention],
    has: (path: string) => pending.has(path),
    /** Whether a clip is being saved, not counting one that is still being recorded. */
    saving: () => blocked(true),
    pending: () => pending.size > 0,
    /**
     * Resolves once everything is saved, right away when nothing is pending. False when a save failed meanwhile.
     * `skipRecording` does not wait for a recording that is still running.
     */
    whenSaved: ({ skipRecording = false } = {}) => new Promise<boolean>(resolve => {
      if (!blocked(skipRecording)) return resolve(true);
      waiting.push({ skipRecording, saved: true, run: resolve });
    })
  };
}

export const unsavedClips = createUnsavedClips();
