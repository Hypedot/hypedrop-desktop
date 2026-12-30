import fs from 'fs';
import path from 'path';

/** The installer writes this file next to itself once its own window is on screen. */
export const INSTALLER_READY_FILE = 'installer-ready';

type Options = {
  installerPath: string;
  startInstaller: () => boolean;
  /** True when starting the installer failed after all. */
  failed: () => boolean;
  timeoutMs?: number;
  pollMs?: number;
};

/**
 * Starts the installer and waits until its window has taken over, so the screen is never empty.
 * 'timeout' still means it is running: a virus scanner can hold a new installer back for a while.
 */
export async function handOverToInstaller({ installerPath, startInstaller, failed, timeoutMs = 20000, pollMs = 40 }: Options): Promise<'ready' | 'timeout' | 'failed'> {
  const signal = path.join(path.dirname(installerPath), INSTALLER_READY_FILE);
  // One left behind by an earlier update would end the wait too soon.
  fs.rmSync(signal, { force: true });
  if (!startInstaller()) return 'failed';
  for (const end = Date.now() + timeoutMs; Date.now() < end;) {
    if (failed()) return 'failed';
    if (fs.existsSync(signal)) {
      fs.rmSync(signal, { force: true });
      return 'ready';
    }
    await new Promise(resolve => setTimeout(resolve, pollMs));
  }
  return 'timeout';
}
