/**
 * Footage that has been recorded but is not in the library yet. Quitting or updating while there is any
 * would throw it away, so both ask here first.
 */
export function createUnsavedClips() {
  const pending = new Set<string>();
  let waiting: (() => void)[] = [];
  const settle = () => {
    if (pending.size) return;
    const ready = waiting;
    waiting = [];
    ready.forEach(run => run());
  };
  return {
    add(path: string) { pending.add(path); },
    /** The same clip continues under another file, for example after compressing it. */
    replace(from: string, to: string) {
      if (pending.delete(from)) pending.add(to);
    },
    done(path: string) {
      if (pending.delete(path)) settle();
    },
    /** Nothing will finish these any more, because the window that was saving them is gone. */
    clear() {
      pending.clear();
      settle();
    },
    any: () => pending.size > 0,
    /** Resolves once everything is saved, right away when nothing is pending. */
    whenSaved: () => new Promise<void>(resolve => {
      if (!pending.size) return resolve();
      waiting.push(resolve);
    })
  };
}

export const unsavedClips = createUnsavedClips();
