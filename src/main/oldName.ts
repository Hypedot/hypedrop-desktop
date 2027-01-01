import fs from 'fs';
import { basename, dirname, join, sep } from 'path';

/**
 * The app had another name until version 1.8.3. This is the only file that still knows it. It moves what belongs to
 * the player once, and can be deleted when nobody updates from those versions any more.
 */
const OLD_DATA = 'hypedrop-desktop', OLD_SETTINGS = 'hypedrop-settings.json', OLD_UPDATES = 'hypedrop-desktop-updater';
/** Links in e-mails that were sent before still open the app. */
export const OLD_PROTOCOL = 'hypedrop';
export const NEW_DATA = 'bragbolt', SETTINGS = 'bragbolt-settings.json';

const sleep = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const inUse = (dir: string) => ['clips', SETTINGS, OLD_SETTINGS].some(name => fs.existsSync(join(dir, name)));

/**
 * Renames the folder with clips, settings and the sign-in. Both names are next to each other, so this moves no data
 * and cannot stop half way. Returns the folder to use, which is the old one when Windows does not let go of it.
 */
export function moveOldData(folder: string, { attempts = 20, pause = 250 } = {}): string {
  const old = join(dirname(folder), OLD_DATA);
  // Only the real app. A test build or a build from source has its own folder and must not take this one.
  if (basename(folder) !== NEW_DATA || !inUse(old)) return folder;
  // Somebody used the new version already. Two sets of clips are not mixed by guessing.
  if (inUse(folder)) return folder;
  for (let attempt = 1; ; attempt++) {
    try {
      // What Chromium may have created a moment ago. There is nothing of the player in it.
      fs.rmSync(folder, { recursive: true, force: true });
      fs.renameSync(old, folder);
      break;
    } catch (err) {
      if (attempt >= attempts) {
        console.error('[Main] The data folder could not be renamed, trying again next time:', err);
        return old;
      }
      sleep(pause);
    }
  }
  return folder;
}

/** Name of the settings file in this folder. */
export function settingsFile(folder: string): string {
  const now = join(folder, SETTINGS), old = join(folder, OLD_SETTINGS);
  if (basename(folder) === OLD_DATA) return old;
  if (!fs.existsSync(now) && fs.existsSync(old)) fs.renameSync(old, now);
  return now;
}

/** Points a saved path to the renamed folder. Safe to repeat, so a crash in between costs nothing. */
export function currentPath(path: unknown, folder: string): any {
  const old = join(dirname(folder), OLD_DATA) + sep;
  return typeof path === 'string' && basename(folder) !== OLD_DATA && path.toLowerCase().startsWith(old.toLowerCase())
    && !fs.existsSync(path) ? join(folder, path.slice(old.length)) : path;
}

/** Updates the entries of a library. Returns null when nothing has to be written. */
export function currentLibrary(clips: any[], folder: string): any[] | null {
  let changed = false;
  const next = clips.map(clip => {
    const filePath = currentPath(clip?.filePath, folder);
    const source = clip?.source === 'hypereel' ? 'boltcut' : clip?.source;
    const title = typeof clip?.title === 'string' ? clip.title.replace(/\(HypeTrim\)$/, '(BoltCut)') : clip?.title;
    if (filePath === clip?.filePath && source === clip?.source && title === clip?.title) return clip;
    changed = true;
    return { ...clip, filePath, source, title };
  });
  return changed ? next : null;
}

/** The downloaded installer of the last update. It may still be closing, then the next start removes it. */
export function removeOldDownloads(localAppData: string | undefined) {
  if (localAppData) fs.rm(join(localAppData, OLD_UPDATES), { recursive: true, force: true }, () => {});
}
