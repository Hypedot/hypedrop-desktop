import fs from 'fs';
import { dirname, extname, join } from 'path';
import { randomUUID } from 'crypto';
import type { FileJob } from './fileJobs';

const UNFINISHED = /^bragbolt-[0-9a-f-]{36}\.unfinished\.\w+$/;

/**
 * Writes a file under a temporary name next to its destination and renames it once it is complete. Whatever goes
 * wrong, nothing half-written ever carries the real name.
 */
export async function writeWhole(target: string, job: FileJob, write: (unfinished: string) => Promise<void>): Promise<void> {
  const unfinished = join(dirname(target), `bragbolt-${randomUUID()}.unfinished${extname(target)}`);
  try {
    await write(unfinished);
    if (job.cancelled()) throw new Error('Cancelled because Bragbolt is closing.');
    if (!fs.existsSync(unfinished) || fs.statSync(unfinished).size === 0) throw new Error('The new file is empty.');
    await rename(unfinished, target);
  } catch (err) {
    // A program that was just stopped can hold the file a moment longer. What stays is removed at the next start.
    await fs.promises.rm(unfinished, { force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
    throw err;
  }
}

/** Virus scanners open new files for a moment, and Windows refuses to rename a file that is open. */
async function rename(from: string, to: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fs.promises.rename(from, to);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code || '';
      if (attempt >= 8 || !['EPERM', 'EACCES', 'EBUSY'].includes(code)) throw err;
      await new Promise(resolve => setTimeout(resolve, 100 * attempt));
    }
  }
}

/** Removes what a crash or a forced quit left behind. Only for when no other Bragbolt is running. */
export function removeUnfinished(dir: string) {
  let names: string[] = [];
  try { names = fs.readdirSync(dir).filter(name => UNFINISHED.test(name)); } catch { return; }
  for (const name of names) {
    try { fs.rmSync(join(dir, name), { force: true }); } catch (err) { console.warn('[Main] Could not remove', name, err); }
  }
}
