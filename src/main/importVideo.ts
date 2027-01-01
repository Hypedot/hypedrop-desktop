import fs from 'fs';
import { execFile } from 'child_process';
import { pipeline } from 'stream/promises';
import { basename, extname, join } from 'path';
import { writeWhole } from './wholeFile';
import type { FileJob } from './fileJobs';

const PROBE_TIMEOUT_MS = 30000;

/** Seconds, 0 when the length is unknown, or null when this is not a video at all. */
export type Probe = (filePath: string, job: FileJob) => Promise<number | null>;

export const probeWith = (ffprobe: string): Probe => (filePath, job) => new Promise(resolve => {
  const args = ['-v', 'error', '-show_entries', 'stream=codec_type:format=duration', '-of', 'json', filePath];
  const child = execFile(ffprobe, args, { windowsHide: true, timeout: PROBE_TIMEOUT_MS }, (err, stdout) => {
    // ffprobe looked at the file and refused it. When it could not run at all, the file gets the benefit of the doubt.
    if (err) return resolve(typeof err.code === 'number' ? null : 0);
    try {
      const { streams = [], format = {} } = JSON.parse(stdout);
      if (!streams.some((stream: any) => stream.codec_type === 'video')) return resolve(null);
      resolve(Math.round(Number(format.duration) || 0));
    } catch {
      resolve(0);
    }
  });
  job.onCancel(() => child.kill('SIGKILL'));
});

type Deps = { clipsDir: string; probe: Probe; getLibrary: () => any[]; saveLibrary: (library: any[]) => void };

/** Copies a video into the clips folder. The library only ever hears about a complete, playable file. */
export async function importVideo(inputPath: string, job: FileJob, { clipsDir, probe, getLibrary, saveLibrary }: Deps) {
  const ext = extname(inputPath).toLowerCase();
  let stamp = Date.now();
  while (fs.existsSync(join(clipsDir, `${stamp}${ext}`))) stamp++;
  const id = String(stamp);
  const filePath = join(clipsDir, `${id}${ext}`);
  let durationSec = 0;

  await writeWhole(filePath, job, async unfinished => {
    const stop = new AbortController();
    job.onCancel(() => stop.abort());
    await pipeline(
      fs.createReadStream(inputPath, { highWaterMark: 1 << 20 }),
      fs.createWriteStream(unfinished, { flags: 'wx', highWaterMark: 1 << 20 }),
      { signal: stop.signal }
    );
    const length = await probe(unfinished, job);
    if (length === null && !job.cancelled()) throw new Error('This file is damaged or is not a video.');
    durationSec = length ?? 0;
  });

  const entry = {
    id, title: basename(inputPath), filePath, durationSec, createdAt: new Date().toISOString(),
    publishedUrl: null, favorite: false, source: 'import'
  };
  try {
    const library = getLibrary();
    library.push(entry);
    saveLibrary(library);
  } catch (err) {
    // The player still has the original, so trying again starts from nothing.
    await fs.promises.rm(filePath, { force: true }).catch(() => {});
    throw err;
  }
  return entry;
}
