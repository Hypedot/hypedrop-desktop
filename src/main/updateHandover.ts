import fs from 'fs';
import path from 'path';

/**
 * Decides who goes on: the installer creates this file next to itself once its window is on screen, the app
 * creates it to call the update off. Only the first can, so they never both stay or both leave.
 */
export const HANDOVER_FILE = 'update-handover';
export const CANCELLED_FILE = 'update-cancelled';
export const OWNER_PID_FILE = 'update-owner-pid';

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
export async function handOverToInstaller({ installerPath, startInstaller, failed, timeoutMs = 300000, pollMs = 40 }: Options): Promise<'ready' | 'cancelled'> {
  const dir = path.dirname(installerPath);
  const file = path.join(dir, HANDOVER_FILE);
  const cancelled = path.join(dir, CANCELLED_FILE);
  const ownerPid = path.join(dir, OWNER_PID_FILE);
  // Ones left behind by an earlier update would decide this one.
  fs.rmSync(file, { force: true });
  fs.rmSync(cancelled, { force: true });
  fs.writeFileSync(ownerPid, String(process.pid));
  if (!startInstaller()) return 'cancelled';
  for (const end = Date.now() + timeoutMs; Date.now() < end && !failed();) {
    if (fs.existsSync(file)) return 'ready';
    if (fs.existsSync(cancelled)) return 'cancelled';
    await new Promise(resolve => setTimeout(resolve, pollMs));
  }
  if (fs.existsSync(file)) return 'ready';
  try {
    fs.writeFileSync(cancelled, 'cancelled', { flag: 'wx' });
  } catch { /* The installer or its cancellation signal was first after all. */ }
  return fs.existsSync(file) ? 'ready' : 'cancelled';
}
