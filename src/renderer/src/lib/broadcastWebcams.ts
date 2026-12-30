// Broadcast-scoped webcam ownership.
//
// Scene switches are instant while live, so every saved scene's cameras must
// stay acquired for the whole broadcast - independent of which view is
// mounted. The holder lives at module scope (owned by the broadcast
// lifecycle, not the Studio view), shares the refcounted camera map with
// preview acquires, and is released when the broadcast ends.
//
// Dependency-injected so the reconciliation logic is unit-testable in Node.

import type { StudioScene } from './studioScenes';

export interface BroadcastWebcamDeps {
  /** Camera device ids ('': default) needed by webcam layers across scenes. */
  devicesForScenes(scenes: readonly StudioScene[]): string[];
  acquire(deviceId: string): Promise<unknown>;
  release(deviceId: string): void;
}

export interface BroadcastWebcamHolder {
  /** Reconciles held cameras with the scenes that can currently go live. */
  sync(scenes: readonly StudioScene[]): void;
  /** Releases every held camera. In-flight acquires release on resolve. */
  releaseAll(): void;
}

export function createBroadcastWebcamHolder(deps: BroadcastWebcamDeps): BroadcastWebcamHolder {
  const held = new Set<string>();
  const pending = new Set<string>();
  let wanted = new Set<string>();

  return {
    sync(scenes) {
      wanted = new Set(deps.devicesForScenes(scenes));
      for (const id of held) {
        if (!wanted.has(id)) {
          deps.release(id);
          held.delete(id);
        }
      }
      for (const id of wanted) {
        if (held.has(id) || pending.has(id)) continue;
        pending.add(id);
        deps.acquire(id)
          .then(() => {
            if (!wanted.has(id)) {
              // The layout changed while the camera was still opening.
              deps.release(id);
              return;
            }
            held.add(id);
          })
          .catch(() => undefined)
          .finally(() => pending.delete(id));
      }
    },
    releaseAll() {
      wanted = new Set();
      for (const id of held) deps.release(id);
      held.clear();
      // In-flight acquires resolve into deps.release via the wanted check
      // in the .then handler above.
    }
  };
}
