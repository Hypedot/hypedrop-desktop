import { app, ipcMain } from 'electron';
import path, { join } from 'path';
import fs from 'fs';
import os from 'os';
import { createHash } from 'crypto';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegPath from 'ffmpeg-static';
import { encodeWithFallback } from './encoding';
import { captionFilter } from './hypereelCaption';
import { hypereelFrameExpressions } from './hypereelFrame';
import { fileJobs } from './fileJobs';
import { writeWhole } from './wholeFile';

const IGNORED_WINDOW_TITLES = [
  'rzmonitorforegroundwindow',
  'nvidia geforce overlay',
  'nvidia geforce overlay dt',
  'program manager',
  'windows input experience',
  'settings',
  'msctfime ui',
  'default ime'
];
/** Our own window. Compared as a whole: a chat or a browser tab about Bragbolt is fine to capture. */
const OWN_TITLE = 'bragbolt';

/** Windows shell icon for the detected game's executable, as a data URL for the ready-to-clip card. */
async function fileIconDataUrl(filePath?: string | null) {
  if (!filePath || typeof filePath !== 'string') return null;
  try {
    const image = await app.getFileIcon(filePath);
    return image.isEmpty() ? null : image.toDataURL();
  } catch {
    return null;
  }
}

// The last finished export per clip and kind. Without a library entry it is only in the way of the next attempt.
const lastExport = new Map<string, string>();

/** Every export gets its own name, so two of the same clip cannot write into each other. */
function nextExport(inputPath: string, kind: 'trimmed' | 'hypereel', ext: string) {
  const key = `${kind}:${inputPath}`;
  const previous = lastExport.get(key);
  lastExport.delete(key);
  if (previous && previous !== inputPath && !fileJobs.holds(previous)) fs.rmSync(previous, { force: true });
  const base = path.basename(inputPath, path.extname(inputPath)).replace(/-(hypereel|trimmed)(-[0-9a-z]+)?$/i, '');
  const outputPath = join(path.dirname(inputPath), `${base}-${kind}-${Date.now().toString(36)}${++exportCounter}${ext}`);
  return { outputPath, finished() { lastExport.set(key, outputPath); fileJobs.handOff(outputPath); } };
}
let exportCounter = 0;

export function registerClipUtilsIpc() {
  ipcMain.handle('game:detect', async () => {
    try {
      const { execFile } = require('child_process');
      const detectForegroundGame = () => new Promise<any>((resolve) => {
        const script = `
$ErrorActionPreference='Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public class ForegroundWindowHelper {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern int GetWindowTextLength(IntPtr hWnd);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int nIndex);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
}
'@
$h=[ForegroundWindowHelper]::GetForegroundWindow()
if ($h -eq [IntPtr]::Zero -or ![ForegroundWindowHelper]::IsWindowVisible($h)) { '{}'; exit }
$len=[ForegroundWindowHelper]::GetWindowTextLength($h)
if ($len -le 0) { '{}'; exit }
$sb=New-Object System.Text.StringBuilder($len+1)
[ForegroundWindowHelper]::GetWindowText($h,$sb,$sb.Capacity) | Out-Null
$rect=New-Object ForegroundWindowHelper+RECT
if (![ForegroundWindowHelper]::GetWindowRect($h,[ref]$rect)) { '{}'; exit }
[uint32]$ownerId=0
[ForegroundWindowHelper]::GetWindowThreadProcessId($h,[ref]$ownerId) | Out-Null
$process=Get-Process -Id $ownerId -ErrorAction SilentlyContinue
@{
  title=$sb.ToString()
  processName=if($process){$process.ProcessName}else{'unknown'}
  processPath=if($process -and $process.Path){$process.Path}else{$null}
  width=$rect.Right-$rect.Left
  height=$rect.Bottom-$rect.Top
  screenWidth=[ForegroundWindowHelper]::GetSystemMetrics(0)
  screenHeight=[ForegroundWindowHelper]::GetSystemMetrics(1)
} | ConvertTo-Json -Compress
`;
        const encodedScript = Buffer.from(script, 'utf16le').toString('base64');
        execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodedScript], { windowsHide: true, timeout: 2500 }, async (err: any, stdout: string) => {
          if (err || !stdout?.trim()) {
            resolve({ detected: false, game: 'Desktop', keywords: [] });
            return;
          }
          try {
            const foreground = JSON.parse(stdout.trim());
            const processName = String(foreground.processName || '').toLowerCase();
            const title = String(foreground.title || '').trim();
            const ignoredProcesses = new Set([
              'explorer', 'chrome', 'msedge', 'firefox', 'brave', 'opera', 'discord',
              'code', 'devenv', 'hypedrop', 'bragbolt', 'electron', 'taskmgr', 'applicationframehost',
              'searchhost', 'shellexperiencehost', 'dwm', 'cmd', 'powershell', 'windowsterminal'
            ]);
            const ignoredTitle = title.trim().toLowerCase() === OWN_TITLE || IGNORED_WINDOW_TITLES.some(value =>
              title.toLowerCase().includes(value)
            );
            const width = Number(foreground.width) || 0;
            const height = Number(foreground.height) || 0;
            const screenWidth = Number(foreground.screenWidth) || 0;
            const screenHeight = Number(foreground.screenHeight) || 0;
            const foregroundGame = processName === 'robloxplayerbeta'
              ? 'Roblox'
              : title;
            if (
              title &&
              !ignoredTitle &&
              !ignoredProcesses.has(processName) &&
              width > 0 &&
              height > 0 &&
              (width >= screenWidth * 0.82 || height >= screenHeight * 0.82)
            ) {
              resolve({
                detected: true,
                game: foregroundGame,
                keywords: [title.toLowerCase(), processName],
                processPath: foreground.processPath || null,
                icon: await fileIconDataUrl(foreground.processPath)
              });
              return;
            }
          } catch (parseError) {
            console.error('[Main] Failed to parse foreground game:', parseError);
          }
          resolve({ detected: false, game: 'Desktop', keywords: [] });
        });
      });

      return new Promise((resolve) => {
        execFile('tasklist', ['/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 3000 }, (err: any, stdout: string) => {
          if (err || !stdout) {
            void detectForegroundGame().then(resolve);
            return;
          }
          const games: Record<string, { game: string; keywords: string[] }> = {
            'valorant-win64-shipping.exe': { game: 'VALORANT', keywords: ['valorant-win64-shipping.exe', 'valorant'] },
            'fortniteclient-win64-shipping.exe': { game: 'Fortnite', keywords: ['fortniteclient-win64-shipping.exe', 'fortnite'] },
            'cs2.exe': { game: 'Counter-Strike 2', keywords: ['cs2.exe', 'counter-strike'] },
            'minecraft.windows.exe': { game: 'Minecraft', keywords: ['minecraft.windows.exe', 'minecraft'] },
            'javaw.exe': { game: 'Minecraft', keywords: ['javaw.exe', 'minecraft'] },
            'r5apex.exe': { game: 'Apex Legends', keywords: ['r5apex.exe', 'apex'] },
            'rocketleague.exe': { game: 'Rocket League', keywords: ['rocketleague.exe', 'rocket league'] },
            'overwatch.exe': { game: 'Overwatch 2', keywords: ['overwatch.exe', 'overwatch'] },
            'league of legends.exe': { game: 'League of Legends', keywords: ['league of legends.exe', 'league of legends'] },
            'gta5.exe': { game: 'GTA V / FiveM', keywords: ['gta5.exe', 'grand theft auto v', 'grand theft auto'] },
            'fivem.exe': { game: 'GTA V / FiveM', keywords: ['fivem.exe', 'fivem'] },
            'rustclient.exe': { game: 'Rust', keywords: ['rustclient.exe', 'rust'] },
            'deadbydaylight-win64-shipping.exe': { game: 'Dead by Daylight', keywords: ['deadbydaylight-win64-shipping.exe', 'dead by daylight', 'deadbydaylight'] },
            'tslgame.exe': { game: 'PUBG', keywords: ['tslgame.exe', 'pubg'] },
            'cod.exe': { game: 'Call of Duty', keywords: ['cod.exe', 'call of duty'] },
            'osu!.exe': { game: 'osu!', keywords: ['osu!.exe', 'osu'] },
            'geometrydash.exe': { game: 'Geometry Dash', keywords: ['geometrydash.exe', 'geometry dash'] }
          };

          const processNames = stdout
            .split(/\r?\n/)
            .map(line => line.match(/^"([^"]+)"/)?.[1]?.toLowerCase())
            .filter((name): name is string => !!name);

          for (const processName of processNames) {
            const known = games[processName];
            if (known) {
              resolve({ detected: true, game: known.game, keywords: known.keywords });
              return;
            }
            if (processName.endsWith('-win64-shipping.exe')) {
              resolve({ detected: true, game: 'Unreal Engine Game', keywords: [processName, processName.replace('-win64-shipping.exe', '')] });
              return;
            }
          }
          void detectForegroundGame().then(resolve);
        });
      });
    } catch (e) {
      return { detected: false, game: 'Desktop', keywords: [] };
    }
  });

  ipcMain.handle('app:getVersion', () => app.getVersion());

  ipcMain.handle('clip:thumbnail', async (_e, filePath: string) => {
    try {
      filePath = filePath.replace(/^file:\/\//i, '');
      if (!filePath || !fs.existsSync(filePath)) return null;
      const stat = fs.statSync(filePath);
      const cacheDir = join(app.getPath('userData'), 'thumbnails');
      fs.mkdirSync(cacheDir, { recursive: true });
      const hash = createHash('md5').update(`${filePath}:${stat.mtimeMs}:${stat.size}`).digest('hex');
      const thumbnailPath = join(cacheDir, `${hash}.jpg`);

      if (fs.existsSync(thumbnailPath)) {
        return `data:image/jpeg;base64,${fs.readFileSync(thumbnailPath).toString('base64')}`;
      }

      await new Promise<void>((resolve, reject) => {
        const command = ffmpeg(filePath);
        const ffmpegBinary = ffmpegPath ? ffmpegPath.replace('app.asar', 'app.asar.unpacked') : undefined;
        if (ffmpegBinary) command.setFfmpegPath(ffmpegBinary);
        command
          .frames(1)
          .outputOptions(['-vf', 'scale=480:-1', '-q:v', '4'])
          .output(thumbnailPath)
          .on('end', () => resolve())
          .on('error', (err) => reject(err))
          .run();
      });

      if (!fs.existsSync(thumbnailPath)) {
        throw new Error('FFmpeg produced no thumbnail');
      }
      return `data:image/jpeg;base64,${fs.readFileSync(thumbnailPath).toString('base64')}`;
    } catch (err) {
      console.error(
        '[Main] Failed to create clip thumbnail:',
        'filePath:', filePath,
        'error:', err instanceof Error ? err.message : String(err)
      );
      return null;
    }
  });

  ipcMain.handle('clip:trim', (_e, { inputPath, startSec, endSec }) => fileJobs.run('export', async job => {
    const duration = Math.max(0.1, endSec - startSec);
    const ffmpegBinary = ffmpegPath ? ffmpegPath.replace('app.asar', 'app.asar.unpacked') : undefined;

    const runTrim = async (reencode: boolean) => {
      // H.264 does not fit in a WebM file, so only the copy keeps the original format.
      const target = nextExport(inputPath, 'trimmed', reencode ? '.mp4' : path.extname(inputPath));
      await writeWhole(target.outputPath, job, unfinished => new Promise<void>((resolve, reject) => {
        const command = ffmpeg()
          .input(inputPath)
          .inputOptions(['-ss', String(startSec)]);
        if (ffmpegBinary) command.setFfmpegPath(ffmpegBinary);
        command
          .outputOptions([
            '-t', String(duration),
            ...(reencode
              ? ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k']
              : ['-c', 'copy']),
            '-movflags', '+faststart'
          ])
          .output(unfinished)
          .on('end', () => resolve())
          .on('error', (err, _stdout, stderr) => {
            reject(new Error(`FFmpeg trim error: ${err.message}. ${String(stderr || '').slice(-500)}`));
          })
          .run();
        job.onCancel(() => command.kill('SIGKILL'));
      }));
      target.finished();
      return { ok: true as const, outputPath: target.outputPath };
    };

    // Stream copy can only cut on keyframes (seconds apart), so re-encode to honour the exact times.
    try {
      return await runTrim(true);
    } catch (encodeError) {
      if (job.cancelled()) throw encodeError;
      console.warn('[Main] Exact trim failed; falling back to a keyframe cut:', encodeError);
      return await runTrim(false);
    }
  }));

  /**
   * One-tap HypeTrim (9:16) export: reframes a clip to 1080x1920 either by zoom-cropping the
   * center ("Action Center Zoom") or by filling the frame with a blurred copy of itself
   * ("Blurred Backdrop"), with an optional caption burned in via drawtext.
   */
  ipcMain.handle('clip:hypereel', (_e, { inputPath, startSec, endSec, mode, caption, focusX, focusY }: {
    inputPath: string;
    startSec?: number;
    endSec?: number;
    mode?: 'center' | 'blur';
    caption?: string;
    focusX?: number;
    focusY?: number;
  }) => fileJobs.run('export', async job => {
    if (typeof inputPath !== 'string' || !fs.existsSync(inputPath)) {
      throw new Error('The source clip is missing.');
    }
    const target = nextExport(inputPath, 'hypereel', '.mp4');
    const ffmpegBinary = ffmpegPath ? ffmpegPath.replace('app.asar', 'app.asar.unpacked') : undefined;
    if (ffmpegBinary) ffmpeg.setFfmpegPath(ffmpegBinary);

    const trim: string[] = [];
    const start = Number(startSec);
    const end = Number(endSec);
    if (Number.isFinite(start) && start > 0.05) trim.push('-ss', start.toFixed(3));
    if (Number.isFinite(end) && Number.isFinite(start) && end - start > 0.1) {
      trim.push('-t', (end - start).toFixed(3));
    }

    const captionText = typeof caption === 'string' ? caption.trim().slice(0, 120) : '';
    const drawtextFor = (withCaption: boolean) => (withCaption ? captionFilter(captionText) : '');

    const useBlur = mode === 'blur';
    // Bragbolt LIVE Studio handoff: when the clip carries a saved 9:16 scene
    // composition, bias the crop/overlay toward where the creator placed their
    // content on BOTH axes instead of always centering. Vertical focus matters:
    // horizontal focusX alone cannot reproduce every vertical composition.
    const frame = hypereelFrameExpressions(focusX, focusY);
    const encode = (withCaption: boolean, outputPath: string) => {
      const drawtext = drawtextFor(withCaption);
      const blurFilter =
        '[0:v]split=2[bg][fg];' +
        `[bg]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920:${frame.cropX}:${frame.cropY},boxblur=20:2[bgb];` +
        '[fg]scale=1080:1920:force_original_aspect_ratio=decrease[fgs];' +
        `[bgb][fgs]overlay=x=${frame.overlayX}:y=${frame.overlayY}${drawtext ? ',' + drawtext : ''}[v]`;
      const centerFilter =
        `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920:${frame.cropX}:${frame.cropY}${drawtext ? ',' + drawtext : ''}`;
      return encodeWithFallback({
        inputPath,
        outputPath,
        quality: { encoder: 'gpu', height: 1920, fps: 30, bitrateKbps: 12000 },
        beforeVideo: useBlur
          ? [...trim, '-filter_complex', blurFilter, '-map', '[v]', '-map', '0:a?']
          : [...trim, '-vf', centerFilter],
        afterVideo: [
          '-b:v', '12000k',
          '-maxrate', '14000k',
          '-bufsize', '24000k',
          '-c:a', 'aac',
          '-b:a', '160k',
          '-movflags', '+faststart'
        ],
        onCommand: command => job.onCancel(() => command.kill('SIGKILL')),
        isCancelled: job.cancelled
      });
    };

    await writeWhole(target.outputPath, job, async unfinished => {
      try {
        await encode(true, unfinished);
      } catch (captionError) {
        if (!captionText || job.cancelled()) throw captionError;
        // A missing font or unsupported drawtext must not lose the export: retry clean.
        console.warn('[Main] HypeTrim caption failed, exporting without it:', captionError);
        await encode(false, unfinished);
      }
    });
    target.finished();
    return { ok: true, outputPath: target.outputPath };
  }));
}
