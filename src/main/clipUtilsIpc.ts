import { app, ipcMain } from 'electron';
import path, { join } from 'path';
import fs from 'fs';
import os from 'os';
import { createHash } from 'crypto';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegPath from 'ffmpeg-static';

const IGNORED_WINDOW_TITLES = [
  'rzmonitorforegroundwindow',
  'nvidia geforce overlay',
  'nvidia geforce overlay dt',
  'program manager',
  'windows input experience',
  'settings',
  'msctfime ui',
  'default ime',
  'hypedrop'
];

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
  width=$rect.Right-$rect.Left
  height=$rect.Bottom-$rect.Top
  screenWidth=[ForegroundWindowHelper]::GetSystemMetrics(0)
  screenHeight=[ForegroundWindowHelper]::GetSystemMetrics(1)
} | ConvertTo-Json -Compress
`;
        const encodedScript = Buffer.from(script, 'utf16le').toString('base64');
        execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodedScript], { windowsHide: true, timeout: 2500 }, (err: any, stdout: string) => {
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
              'code', 'devenv', 'hypedrop', 'electron', 'taskmgr', 'applicationframehost',
              'searchhost', 'shellexperiencehost', 'dwm', 'cmd', 'powershell', 'windowsterminal'
            ]);
            const ignoredTitle = IGNORED_WINDOW_TITLES.some(value =>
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
                keywords: [title.toLowerCase(), processName]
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
            'league of legends.exe': { game: 'League of Legends', keywords: ['league of legends.exe', 'league'] },
            'gta5.exe': { game: 'GTA V / FiveM', keywords: ['gta5.exe', 'gta'] },
            'fivem.exe': { game: 'GTA V / FiveM', keywords: ['fivem.exe', 'fivem'] },
            'rustclient.exe': { game: 'Rust', keywords: ['rustclient.exe', 'rust'] },
            'deadbydaylight-win64-shipping.exe': { game: 'Dead by Daylight', keywords: ['deadbydaylight-win64-shipping.exe', 'dead by daylight'] },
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
              resolve({ detected: true, game: 'Unreal Engine Game', keywords: [processName, 'unreal'] });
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

  ipcMain.handle('clip:trim', async (_e, { inputPath, startSec, endSec }) => {
    const dir = path.dirname(inputPath);
    const ext = path.extname(inputPath);
    const base = path.basename(inputPath, ext);
    const outputPath = join(dir, `${base}-trimmed${ext}`);
    const duration = Math.max(0.1, endSec - startSec);
    const ffmpegBinary = ffmpegPath ? ffmpegPath.replace('app.asar', 'app.asar.unpacked') : undefined;

    const runTrim = (reencode: boolean) => new Promise<{ ok: true; outputPath: string }>((resolve, reject) => {
      if (fs.existsSync(outputPath)) {
        try {
          fs.unlinkSync(outputPath);
        } catch (err) {
          reject(err);
          return;
        }
      }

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
        .output(outputPath)
        .on('end', () => {
          if (fs.existsSync(outputPath)) resolve({ ok: true, outputPath });
          else reject(new Error('Trimmed file not created'));
        })
        .on('error', (err, _stdout, stderr) => {
          reject(new Error(`FFmpeg trim error: ${err.message}. Stderr: ${stderr}`));
        })
        .run();
    });

    // Stream copy can only cut on keyframes (seconds apart), so re-encode to honour the exact times.
    try {
      return await runTrim(true);
    } catch (encodeError) {
      console.warn('[Main] Exact trim failed; falling back to a keyframe cut:', encodeError);
      fs.rmSync(outputPath, { force: true });
      return await runTrim(false);
    }
  });
}
