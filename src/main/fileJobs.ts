import type { QuitQuestion } from './quitGuard';

/**
 * Exports, imports and uploads that run in the main process. Nothing recorded is lost when one is cut short, but
 * half a file or half a publication would be left behind, so quitting and updating ask here first.
 */
export type JobKind = 'export' | 'import' | 'publish';

export type FileJob = {
  cancelled: () => boolean;
  /** Stops the work at once. Runs right away when the job was cancelled already. */
  onCancel: (stop: () => void) => void;
};

/** An export is only finished once the window put it in the library. It gets this long to start doing so. */
const HAND_OFF_MS = 15000;

export function createFileJobs({ handOffMs = HAND_OFF_MS } = {}) {
  const running = new Map<object, { kind: JobKind; cancelled: boolean; stop: (() => void) | null }>();
  // Finished exports the library has not taken yet.
  const handedOff = new Map<string, { timer: ReturnType<typeof setTimeout> | null }>();
  let waiting: { ok: boolean; run: (ok: boolean) => void }[] = [];

  const any = () => running.size > 0 || handedOff.size > 0;
  const ended = (ok: boolean) => {
    if (!ok) waiting.forEach(waiter => { waiter.ok = false; });
    if (any()) return;
    const ready = waiting;
    waiting = [];
    ready.forEach(waiter => waiter.run(waiter.ok));
  };
  const drop = (path: string, ok: boolean) => {
    const entry = handedOff.get(path);
    if (!entry) return;
    if (entry.timer) clearTimeout(entry.timer);
    handedOff.delete(path);
    ended(ok);
  };

  return {
    async run<T>(kind: JobKind, work: (job: FileJob) => Promise<T>): Promise<T> {
      const key = {};
      const state = { kind, cancelled: false, stop: null as (() => void) | null };
      running.set(key, state);
      let ok = false;
      try {
        const result = await work({
          cancelled: () => state.cancelled,
          onCancel(stop) {
            state.stop = stop;
            if (state.cancelled) stop();
          }
        });
        ok = true;
        return result;
      } finally {
        running.delete(key);
        ended(ok);
      }
    },
    /** Call inside run(), so there is no moment in which the export seems finished and is not in the library. */
    handOff(path: string) {
      const timer = setTimeout(() => drop(path, false), handOffMs);
      handedOff.set(path, { timer });
    },
    /** The library starts taking this file. Call the result once it has, or could not. */
    claim(path: string): (ok: boolean) => void {
      const entry = handedOff.get(path);
      if (entry?.timer) clearTimeout(entry.timer);
      if (entry) entry.timer = null;
      return ok => drop(path, ok);
    },
    holds: (path: string) => handedOff.has(path),
    /** The window is gone, so nothing takes the finished exports any more. Running jobs carry on. */
    windowGone() {
      for (const [path, entry] of [...handedOff]) if (entry.timer) drop(path, false);
    },
    any,
    kinds: (): JobKind[] => [...new Set([...running.values()].map(job => job.kind).concat(handedOff.size ? ['export'] : []))],
    /** Resolves once nothing runs, right away when nothing does. False when a job failed meanwhile. */
    idle: () => new Promise<boolean>(resolve => {
      if (!any()) return resolve(true);
      waiting.push({ ok: true, run: resolve });
    }),
    /** HypeDrop closes now. Stops everything without waiting, because the app does not wait either. */
    cancelAll() {
      for (const job of running.values()) {
        job.cancelled = true;
        try { job.stop?.(); } catch (err) { console.warn('[Main] Could not stop a job:', err); }
      }
    }
  };
}

const WHAT: Record<JobKind, { doing: string; lost: string }> = {
  export: { doing: 'exporting a clip', lost: 'The unfinished export is thrown away. The original clip stays in your library.' },
  import: { doing: 'importing a video', lost: 'The unfinished import is thrown away. The original file is not touched.' },
  publish: { doing: 'publishing a clip', lost: 'The clip may or may not be online yet. Publish it again next time, and HypeDrop continues without posting it twice.' }
};

type Deps = {
  jobs: Pick<ReturnType<typeof createFileJobs>, 'any' | 'kinds' | 'idle'>;
  ask: (question: QuitQuestion) => number;
  quit: () => void;
  /** HypeDrop keeps running for now, so the window must work normally. */
  onWait: () => void;
  onStay: () => void;
  onFailed: () => void;
};

/** Asked before the quit guard, which knows about recordings and clips that are being saved. */
export function createJobGuard({ jobs, ask, quit, onWait, onStay, onFailed }: Deps) {
  let waiting: object | null = null;
  const describe = () => jobs.kinds().map(kind => WHAT[kind]);

  return {
    mayQuit(): boolean {
      if (!jobs.any()) return true;
      const now = describe();
      const doing = now.map(item => item.doing).join(' and ');
      const lost = now.map(item => item.lost).join(' ');
      if (waiting) {
        const choice = ask({
          type: 'info', buttons: ['Keep waiting', 'Quit now', 'Do not quit'], defaultId: 0, cancelId: 0,
          title: 'Almost done', message: `HypeDrop is still ${doing} and quits after that. ${lost}`
        });
        if (choice === 1) { waiting = null; return true; }
        if (choice === 2) { waiting = null; onStay(); }
        else onWait();
        return false;
      }
      const choice = ask({
        type: 'info', buttons: ['Finish, then quit', 'Quit now', 'Cancel'], defaultId: 0, cancelId: 2,
        title: 'HypeDrop is still working', message: `HypeDrop is still ${doing}. If you quit now: ${lost}`
      });
      if (choice === 1) return true;
      if (choice !== 0) { onStay(); return false; }
      const wait = waiting = {};
      onWait();
      void jobs.idle().then(ok => {
        if (waiting !== wait) return;
        waiting = null;
        if (ok) return quit();
        onStay();
        onFailed();
      });
      return false;
    }
  };
}

export const fileJobs = createFileJobs();
