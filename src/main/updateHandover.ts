import fs from 'fs';
import path from 'path';

/**
 * Decides who goes on: the installer creates this file next to itself once its window is on screen, the app
 * creates it to call the update off. Only the first can, so they never both stay or both leave.
 */
export const HANDOVER_FILE = 'update-handover';

type Options = {
  installerPath: string;
  startInstaller: () => boolean;
  /** True when starting the installer failed after all. */
  failed: () => boolean;
  timeoutMs?: number;
  pollMs?: number;
};

/**
 * Starts the installer and waits until its window has taken over. The app may only close on 'ready'.
 * After 'cancelled' an installer that still turns up, held back by a virus scanner for example, quits by itself.
 */
export async function handOverToInstaller({ installerPath, startInstaller, failed, timeoutMs = 45000, pollMs = 40 }: Options): Promise<'ready' | 'cancelled'> {
  const file = path.join(path.dirname(installerPath), HANDOVER_FILE);
  // One left behind by an earlier update would decide this one.
  fs.rmSync(file, { force: true });
  if (!startInstaller()) return 'cancelled';
  for (const end = Date.now() + timeoutMs; Date.now() < end && !failed();) {
    if (fs.existsSync(file)) return 'ready';
    await new Promise(resolve => setTimeout(resolve, pollMs));
  }
  try {
    fs.writeFileSync(file, 'cancelled', { flag: 'wx' });
    return 'cancelled';
  } catch (error) {
    // The installer was first after all. Any other problem means the folder is gone, and the installer with it.
    return (error as NodeJS.ErrnoException).code === 'EEXIST' ? 'ready' : 'cancelled';
  }
}
