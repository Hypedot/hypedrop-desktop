import fs from 'fs';
import { execFile } from 'child_process';
import ffmpeg from 'fluent-ffmpeg';
import ffprobeStatic from 'ffprobe-static';

export type EncodeQuality = {
  codec?: 'h264' | 'h265' | 'av1';
  encoder?: 'gpu' | 'cpu';
  gpu?: string;
  height?: number;
  fps?: number;
  bitrateKbps?: number;
};

type Candidate = { name: string; args: string[] };

const HARDWARE: Record<string, Record<string, string>> = {
  nvidia: { h264: 'h264_nvenc', h265: 'hevc_nvenc', av1: 'av1_nvenc' },
  amd: { h264: 'h264_amf', h265: 'hevc_amf', av1: 'av1_amf' },
  intel: { h264: 'h264_qsv', h265: 'hevc_qsv', av1: 'av1_qsv' }
};

// Every encoder family has its own preset names: x264's "veryfast" is an error for NVENC.
// yuv420p is accepted by all three GPU families and matches the scale filter's output, so the
// encoder never rejects the frame format with EINVAL.
const HARDWARE_ARGS: Record<string, string[]> = {
  nvidia: ['-preset', 'p4', '-pix_fmt', 'yuv420p'],
  amd: ['-quality', 'balanced', '-pix_fmt', 'yuv420p'],
  intel: ['-preset', 'veryfast', '-pix_fmt', 'yuv420p']
};

function vendorOf(gpu?: string) {
  if (/nvidia|geforce|quadro|rtx|gtx/i.test(gpu || '')) return 'nvidia';
  if (/amd|radeon/i.test(gpu || '')) return 'amd';
  if (/intel|arc|iris|uhd/i.test(gpu || '')) return 'intel';
  return null;
}

/** Encoders to try in order. The last one is always x264 on the CPU, which works on every PC. */
export function encoderCandidates(quality?: EncodeQuality): Candidate[] {
  const codec = quality?.codec || 'h264';
  const list: Candidate[] = [];
  if (quality?.encoder === 'gpu') {
    const preferred = vendorOf(quality.gpu);
    const vendors = ['nvidia', 'amd', 'intel'].sort((a, b) => Number(b === preferred) - Number(a === preferred));
    for (const vendor of vendors) list.push({ name: HARDWARE[vendor][codec], args: HARDWARE_ARGS[vendor] });
  }
  if (codec === 'h265') list.push({ name: 'libx265', args: ['-preset', 'veryfast', '-pix_fmt', 'yuv420p'] });
  if (codec === 'av1') list.push({ name: 'libaom-av1', args: ['-cpu-used', '8', '-row-mt', '1', '-pix_fmt', 'yuv420p'] });
  list.push({ name: 'libx264', args: ['-preset', 'veryfast', '-pix_fmt', 'yuv420p'] });
  return list;
}

// Encoders this PC does not have, so later clips skip straight to one that works.
const unavailable = new Set<string>();

type EncodeJob = {
  inputPath: string;
  outputPath: string;
  quality?: EncodeQuality;
  beforeVideo?: string[];
  afterVideo?: string[];
  /** Receives every encoder that is started, also the fallback ones. */
  onCommand?: (command: any) => void;
  isCancelled?: () => boolean;
};

export async function encodeWithFallback(job: EncodeJob): Promise<string> {
  const candidates = encoderCandidates(job.quality);
  const usable = candidates.filter(candidate => !unavailable.has(candidate.name));
  const failed: string[] = [];
  let lastError: Error = new Error('No video encoder is available.');

  for (const candidate of usable) {
    if (job.isCancelled?.()) throw new Error('Saving was cancelled.');
    try {
      await new Promise<void>((resolve, reject) => {
        const command = ffmpeg(job.inputPath)
          // Separate arguments, not one array: fluent-ffmpeg splits array items that contain exactly one space,
          // which tore every two-word caption apart.
          .outputOptions(
            ...(job.beforeVideo || []),
            '-c:v', candidate.name,
            ...candidate.args,
            ...(job.afterVideo || [])
          )
          .output(job.outputPath)
          .on('end', () => resolve())
          .on('error', (err: Error, _stdout: any, stderr: any) => {
            // FFmpeg's banner (build/copyright header) fills the top of stderr; the real error is at the end.
            reject(new Error(`FFmpeg error: ${err.message}. ${String(stderr || '').slice(-500)}`));
          });
        job.onCommand?.(command);
        command.run();
      });
      if (!fs.existsSync(job.outputPath) || fs.statSync(job.outputPath).size === 0) {
        throw new Error('The encoder produced an empty file.');
      }
      // Only blame the encoders once another one handled the same file.
      failed.filter(name => name !== 'libx264').forEach(name => unavailable.add(name));
      return candidate.name;
    } catch (err: any) {
      fs.rmSync(job.outputPath, { force: true });
      if (job.isCancelled?.()) throw new Error('Saving was cancelled.');
      console.warn(`[Main] Encoder ${candidate.name} failed, trying the next one:`, err?.message);
      failed.push(candidate.name);
      lastError = err;
    }
  }
  throw lastError;
}

/** Timestamp of the last video frame. Recorded WebM files carry no duration of their own. */
export function lastVideoTimestamp(filePath: string): Promise<number | null> {
  const ffprobe = ffprobeStatic.path.replace('app.asar', 'app.asar.unpacked');
  const args = ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', filePath];
  return new Promise(resolve => {
    execFile(ffprobe, args, { windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, (_err, stdout) => {
      let last = -1;
      for (const line of String(stdout || '').split('\n')) {
        const time = parseFloat(line);
        if (time > last) last = time;
      }
      resolve(last >= 0 ? last : null);
    });
  });
}
