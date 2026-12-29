import { app, BrowserWindow, ipcMain, globalShortcut, desktopCapturer, dialog, Tray, Menu, nativeImage, shell } from 'electron';
import path, { join } from 'path';
import fs from 'fs';
import http from 'http';
import url from 'url';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegPath from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import os from 'os';
import { createHash } from 'crypto';
import axios from 'axios';
import FormData from 'form-data';
import { createClient } from '@supabase/supabase-js';
import { autoUpdater } from 'electron-updater';
import { spawn } from 'child_process';

const SUPABASE_URL = 'https://tleofeyinfkwdlcfwhtx.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_U66zt7rDIpTYrnWuFZN7LA_KIt1ZyO_';
(global as any).WebSocket = require('ws');
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

if (ffmpegPath) ffmpeg.setFfmpegPath(ffmpegPath.replace('app.asar', 'app.asar.unpacked'));
if (ffprobeStatic) ffmpeg.setFfprobePath(ffprobeStatic.path.replace('app.asar', 'app.asar.unpacked'));

const APP_SETTINGS_FILE = join(app.getPath('userData'), 'hypedrop-settings.json');
let CLIPS_DIR = join(app.getPath('userData'), 'clips');
let LIBRARY_FILE = join(CLIPS_DIR, 'library.json');

function loadAppSettings() {
  try {
    return JSON.parse(fs.readFileSync(APP_SETTINGS_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

function saveAppSettings(settings: any) {
  autoUpdater.on('update-available', (info) => {
    splashWindow?.webContents.send('update-status', { state: 'available', version: info.version });
    mainWindow?.webContents.send('update:status', { state: 'available', version: info.version });
  });

  autoUpdater.on('download-progress', (progress) => {
    const percent = Math.round(progress.percent || 0);
    splashWindow?.webContents.send('update-status', { state: 'downloading', percent });
    mainWindow?.setProgressBar(percent / 100);
    mainWindow?.webContents.send('update:status', { state: 'downloading', percent });
  });

  autoUpdater.on('update-downloaded', async (info) => {
    splashWindow?.webContents.send('update-status', { state: 'downloaded', version: info.version, percent: 100 });
    mainWindow?.setProgressBar(-1);
    mainWindow?.webContents.send('update:status', { state: 'downloaded', version: info.version, percent: 100 });
    setTimeout(() => autoUpdater.quitAndInstall(true, true), 2000);
  });

  fs.writeFileSync(APP_SETTINGS_FILE, JSON.stringify(settings, null, 2));
}

let splashWindow: BrowserWindow | null = null;


function applyClipsLocation(location?: string) {
  const settings = loadAppSettings();
  const customLocation = typeof location === 'string' && location ? location : settings.clipsLocation;
  if (typeof customLocation === 'string' && customLocation) {
    CLIPS_DIR = customLocation;
  } else {
    CLIPS_DIR = join(app.getPath('userData'), 'clips');
  }
  LIBRARY_FILE = join(CLIPS_DIR, 'library.json');
  if (!fs.existsSync(CLIPS_DIR)) fs.mkdirSync(CLIPS_DIR, { recursive: true });
  if (!fs.existsSync(LIBRARY_FILE)) fs.writeFileSync(LIBRARY_FILE, JSON.stringify([]));
}

applyClipsLocation();

function getLibrary() {
  try {
    return JSON.parse(fs.readFileSync(LIBRARY_FILE, 'utf-8'));
  } catch (e) {
    return [];
  }
}

function saveLibrary(data: any) {
  fs.writeFileSync(LIBRARY_FILE, JSON.stringify(data, null, 2));
}

let mainWindow: BrowserWindow;
let isQuitting = false;
let isQuittingForUpdate = false;
let tray: Tray | null = null;
let overlayWindow: BrowserWindow | null = null;
let selectedCaptureSourceId: string | null = null;
let liveRecordingTempPath: string | null = null;
let liveRecordingWriteStream: fs.WriteStream | null = null;
let activeLiveFfmpeg: any = null;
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

function getAppIcon(): ReturnType<typeof nativeImage.createFromPath> {
  const candidates = app.isPackaged
    ? [
        join(process.resourcesPath, 'icon.png'),
        join(process.resourcesPath, 'icon.ico')
      ]
    : [
        join(__dirname, '../../resources/icon.ico'),
        join(__dirname, '../../build/icon.ico'),
        join(__dirname, '../renderer/public/icon.png'),
        join(__dirname, '../../resources/icon.png'),
        join(__dirname, '../../resources/icon.ico')
      ];

  for (const candidate of candidates) {
    const image = nativeImage.createFromPath(candidate);
    if (!image.isEmpty()) return image;
  }

  const fallback = nativeImage.createFromDataURL(
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  );
  return fallback.isEmpty() ? nativeImage.createEmpty() : fallback.resize({ width: 16, height: 16 });
}

const appIcon = getAppIcon();

let currentOAuthServer: http.Server | null = null;

function createOverlayWindow() {
  try {
    if (overlayWindow && !overlayWindow.isDestroyed()) return;
    overlayWindow = new BrowserWindow({
      width: 220,
      height: 48,
      transparent: true,
      frame: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      focusable: false,
      resizable: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true
      }
    });

    const display = require('electron').screen.getPrimaryDisplay();
    const { width } = display.workAreaSize;
    overlayWindow.setPosition(Math.floor(width / 2 - 110), 20);

    overlayWindow.setIgnoreMouseEvents(true);
    overlayWindow.setAlwaysOnTop(true, 'screen-saver');

    void overlayWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`
    <style>
      body {
        margin: 0;
        background: rgba(12, 14, 18, 0.88);
        border: 1px solid rgba(255, 70, 85, 0.5);
        border-radius: 999px;
        color: #fff;
        font-family: system-ui, sans-serif;
        display: flex;
        align-items: center;
        justify-content: center;
        height: 48px;
        font-size: 14px;
        gap: 8px;
        user-select: none;
      }
      .logo { width: 22px; height: 22px; border-radius: 6px; object-fit: contain; }
      .dot { width: 8px; height: 8px; background: #ff4655; border-radius: 50%; animation: pulse 1.5s infinite; }
      @keyframes pulse { 0% { opacity: 1; } 50% { opacity: 0.3; } 100% { opacity: 1; } }
    </style>
    <img class="logo" src="data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect rx='14' width='64' height='64' fill='%2306121b'/%3E%3Ccircle cx='32' cy='32' r='20' fill='none' stroke='%2306b6d4' stroke-width='7'/%3E%3Ccircle cx='32' cy='32' r='7' fill='%2310b981'/%3E%3C/svg%3E" />
    <div class="dot"></div>
    <div id="timer">00:00</div>
    <div>[F8]</div>
    <script>
      let seconds = 0;
      setInterval(() => {
        seconds++;
        const m = Math.floor(seconds / 60).toString().padStart(2, '0');
        const s = (seconds % 60).toString().padStart(2, '0');
        document.getElementById('timer').innerText = \`\${m}:\${s}\`;
      }, 1000);
    </script>
  `)}`).catch(err => console.error('[Main] Failed to load recording overlay:', err));
  } catch (err) {
    console.error('[Main] Failed to create recording overlay:', err);
    closeOverlayWindow();
  }
}

function closeOverlayWindow() {
  try {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.close();
    }
  } catch (err) {
    console.error('[Main] Failed to close recording overlay:', err);
  } finally {
    overlayWindow = null;
  }
}

function prepareForQuit() {
  isQuitting = true;
  globalShortcut.unregisterAll();
  if (tray) {
    tray.destroy();
    tray = null;
  }
  closeOverlayWindow();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.destroy();
  }
}

function restoreMainWindow() {
  try {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.show();
    mainWindow.restore();
    mainWindow.focus();
  } catch (err) {
    console.error('[Main] Failed to restore main window:', err);
  }
}

let isRecording = false;
let clippingActive = true;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000, height: 700,
    minWidth: 960,
    minHeight: 620,
    frame: false,
    resizable: true,
    maximizable: true,
    minimizable: true,
    show: false,
    webPreferences: { 
      preload: join(__dirname, '../preload/index.js'), 
      contextIsolation: true, 
      nodeIntegration: false,
      webSecurity: false 
    },
    backgroundColor: '#0D0E12',
    icon: appIcon
  });
  mainWindow.setMenuBarVisibility(false);
  Menu.setApplicationMenu(null);
  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();

  // Create Splash Window
  splashWindow = new BrowserWindow({
    width: 440,
    height: 180,
    frame: false,
    alwaysOnTop: true,
    resizable: false,
    backgroundColor: '#080a0f',
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });
  splashWindow.loadFile(path.join(app.getAppPath(), 'src/main/splash.html'));

  setTimeout(() => {
    if (!splashWindow?.isDestroyed()) {
      splashWindow?.close();
      splashWindow = null;
    }
  }, 1800);

  });
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[Main] Renderer process gone:', details);
  });
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    console.error('[Main] Renderer failed to load:', {
      errorCode,
      errorDescription,
      validatedURL,
      isMainFrame
    });
  });
  mainWindow.webContents.session.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['window', 'screen'],
        thumbnailSize: { width: 150, height: 100 }
      });
      const source = sources.find(candidate => candidate.id === selectedCaptureSourceId)
        || sources.find(candidate => candidate.id.startsWith('screen:'));
      callback(source ? { video: source, audio: 'loopback' } : {});
    } catch (err) {
      console.error('[Main] Display media selection failed:', err);
      callback({});
    }
  });
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.control && input.shift && input.key.toLowerCase() === 'i') {
      mainWindow.webContents.openDevTools({ mode: 'detach' });
    }
  });
  if (process.env.NODE_ENV === 'development') mainWindow.loadURL('http://localhost:5173');
  else mainWindow.loadFile(join(__dirname, '../renderer/index.html'));

  ipcMain.on('window:minimize', () => mainWindow?.minimize());
  ipcMain.on('window:toggle-maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('window:close', () => mainWindow?.close());
  
  ipcMain.handle('auth:start-oauth', async (_e, oauthUrl: string) => {
    if (currentOAuthServer) {
      try {
        currentOAuthServer.close();
      } catch (e) {}

  // Prevent force-quit during activity
  app.on('before-quit', (event) => {
    if ((isRecording || activeLiveFfmpeg) && !isQuittingForUpdate) {
      const response = dialog.showMessageBoxSync({
        type: 'warning',
        buttons: ['Cancel', 'Quit'],
        title: 'Streaming/Recording Active',
        message: 'You are currently streaming or recording. Are you sure you want to quit?'
      });
      if (response === 0) {
        event.preventDefault();
        return;
      }
    }
  });

      currentOAuthServer = null;
    }

    const server = http.createServer((req, res) => {
      const parsedUrl = url.parse(req.url || '', true);
      if (parsedUrl.pathname === '/callback') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>HypeDrop Authentication</title>
              <style>
                body { background: #0b0c10; color: #fff; font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; }
                .card { background: #12141c; border: 1px solid #1a1c23; padding: 32px; border-radius: 12px; text-align: center; box-shadow: 0 10px 30px rgba(0,0,0,0.5); }
                h2 { color: #ff4655; margin-top: 0; }
              </style>
            </head>
            <body>
              <div class="card">
                <h2>Authentication Successful</h2>
                <p>Signed in! You can close this browser tab and return to HypeDrop.</p>
              </div>
              <script>
                const hash = window.location.hash;
                const search = window.location.search;
                const fullUrl = window.location.href;
                fetch('/token', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ url: fullUrl, hash, search })
                }).catch(() => {});
                setTimeout(() => { window.close(); }, 1500);
              </script>
            </body>
          </html>
        `);
      } else if (parsedUrl.pathname === '/token' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
          try {
            const data = JSON.parse(body);
            const fullUrl = data.url || (data.search || data.hash ? `http://127.0.0.1:54321/callback${data.search || ''}${data.hash || ''}` : null);
            if (fullUrl) {
              console.log('[Main] Sent auth:callback:', fullUrl);
              mainWindow?.webContents.send('auth:callback', fullUrl);
              if (mainWindow) {
                if (mainWindow.isMinimized()) mainWindow.restore();

  autoUpdater.on('checking-for-update', () => {
    splashWindow?.webContents.send('update-status', { state: 'checking' });
  });

  autoUpdater.on('update-available', (info) => {
    splashWindow?.webContents.send('update-status', { state: 'available', version: info.version });
    mainWindow?.webContents.send('update:status', { state: 'available', version: info.version });
  });

  autoUpdater.on('download-progress', (progress) => {
    const percent = Math.round(progress.percent || 0);
    splashWindow?.webContents.send('update-status', { state: 'downloading', percent });
    mainWindow?.setProgressBar(percent / 100);
    mainWindow?.webContents.send('update:status', { state: 'downloading', percent });
  });

  autoUpdater.on('update-downloaded', async (info) => {
    splashWindow?.webContents.send('update-status', { state: 'downloaded', version: info.version, percent: 100 });
    mainWindow?.setProgressBar(-1);
    mainWindow?.webContents.send('update:status', { state: 'downloaded', version: info.version, percent: 100 });
    // Install after a short delay
    setTimeout(() => autoUpdater.quitAndInstall(true, true), 2000);
  });

                mainWindow.focus();
              }
            }
          } catch (e) {}
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true }));
          setTimeout(() => {
            try { server.close(); } catch (e) {}
            if (currentOAuthServer === server) currentOAuthServer = null;
          }, 500);
        });
      } else {
        res.writeHead(404);
        res.end();
      }
    });

    currentOAuthServer = server;

    server.listen(54321, '127.0.0.1', () => {
      shell.openExternal(oauthUrl);
    });

    server.on('error', (err) => {
      console.error('OAuth server error:', err);
    });

    return true;
  });

  mainWindow.on('close', (e) => {
    if (!isQuitting && !isQuittingForUpdate) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
}

  app.setAsDefaultProtocolClient('hypedrop');

  if (process.defaultApp) {
    if (process.argv.length >= 2) {
      app.setAsDefaultProtocolClient('hypedrop', process.execPath, [path.resolve(process.argv[1])]);
    }
  } else {
    app.setAsDefaultProtocolClient('hypedrop');
  }

  const startPrimaryInstance = () => {
    app.on('second-instance', (_event, commandLine) => {
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
      const url = commandLine.find(arg => arg.startsWith('hypedrop://'));
      if (url) {
        mainWindow?.webContents.send('auth:callback', url);
      }
    });

    ipcMain.on('app:quit', () => {
      isQuitting = true;
      app.quit();
    });

    ipcMain.handle('app:uninstall', async () => {
      const installDir = path.dirname(process.execPath);
      let uninstallerPath: string | null = null;
      try {
        const entries = fs.readdirSync(installDir);
        const exact = entries.find(name => name.toLowerCase() === 'uninstall hypedrop.exe');
        const fallback = entries.find(name => /^uninstall.*\.exe$/i.test(name));
        uninstallerPath = exact
          ? join(installDir, exact)
          : fallback
            ? join(installDir, fallback)
            : null;
      } catch {}

      if (!uninstallerPath || !fs.existsSync(uninstallerPath)) {
        return { success: false, message: 'Uninstaller not found in this build. Open Windows Settings → Apps → Installed Apps and uninstall HypeDrop there.' };
      }

      try {
        const uninstaller = spawn(uninstallerPath, [], {
          detached: true,
          stdio: 'ignore',
          windowsHide: false
        });
        uninstaller.unref();
        isQuitting = true;
        if (tray) { tray.destroy(); tray = null; }
        app.quit();
        return { success: true };
      } catch (err: any) {
        return { success: false, message: err?.message || 'Could not start the HypeDrop uninstaller.' };
      }
    });

    app.on('open-url', (event, url) => {
      event.preventDefault();
      if (mainWindow) {
        mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.send('auth:callback', url);
      } else {
        app.once('ready', () => {
          mainWindow?.webContents.send('auth:callback', url);
        });
      }
    });
  };

  const gotTheLock = app.requestSingleInstanceLock();
  if (!gotTheLock) {
    setTimeout(() => {
      if (app.requestSingleInstanceLock()) startPrimaryInstance();
      else app.quit();
    }, 1500);
  } else {
    startPrimaryInstance();
  }
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', (info) => {
    mainWindow?.webContents.send('update:status', { state: 'available', version: info.version });
  });

  autoUpdater.on('download-progress', (progress) => {
    const percent = Math.round(progress.percent || 0);
    mainWindow?.setProgressBar(percent / 100);
    mainWindow?.webContents.send('update:status', { state: 'downloading', percent });
  });

  autoUpdater.on('update-downloaded', async (info) => {
    mainWindow?.setProgressBar(-1);
    mainWindow?.webContents.send('update:status', { state: 'downloaded', version: info.version, percent: 100 });
  });

  autoUpdater.on('error', (err) => {
    console.error('Auto-updater error:', err);
    mainWindow?.setProgressBar(-1);
    mainWindow?.webContents.send('update:status', { state: 'idle', message: err?.message || 'Update failed' });
  });

  ipcMain.handle('updater:check', () => autoUpdater.checkForUpdates().catch(() => null));
  ipcMain.handle('updater:download', () => autoUpdater.downloadUpdate().catch(() => null));
  // Not silent, so Windows shows the installer's progress window; it relaunches HypeDrop when done.
  ipcMain.on('updater:install', () => {
    isQuittingForUpdate = true;
    if (tray) { tray.destroy(); tray = null; }
    app.releaseSingleInstanceLock();
    prepareForQuit();
    const watcher = spawn('cmd.exe', ['/c', `ping 127.0.0.1 -n 5 > nul && start "" "${app.getPath('exe')}"`], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    });
    watcher.unref();
    setTimeout(() => {
      autoUpdater.quitAndInstall(false, true);
      setTimeout(() => app.exit(0), 100);
    }, 250);
  });
  ipcMain.on('update:install-now', () => {
    isQuittingForUpdate = true;
    if (tray) { tray.destroy(); tray = null; }
    app.releaseSingleInstanceLock();
    prepareForQuit();
    const watcher = spawn('cmd.exe', ['/c', `ping 127.0.0.1 -n 5 > nul && start "" "${app.getPath('exe')}"`], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    });
    watcher.unref();
    setTimeout(() => {
      autoUpdater.quitAndInstall(false, true);
      setTimeout(() => app.exit(0), 100);
    }, 250);
  });

  ipcMain.on('shell:open-external', (_e, url: string) => {
    shell.openExternal(url);
  });

  ipcMain.handle('video:get-gpus', async () => {
    try {
      const { execFile } = require('child_process');
      const output = await new Promise<string>((resolve, reject) => {
        execFile('powershell.exe', ['-NoProfile', '-Command', '(Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name) | ForEach-Object { $_ }'], { windowsHide: true }, (error: Error | null, stdout: string) => {
          if (error) reject(error);
          else resolve(stdout);
        });
      });
      return output.split(/\r?\n/).map(name => name.trim()).filter(Boolean);
    } catch (err) {
      console.warn('[Main] Could not detect GPUs:', err);
      return [];
    }
  });

  if (app.isPackaged) {
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 5000);
  }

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
$pid=0
[ForegroundWindowHelper]::GetWindowThreadProcessId($h,[ref]$pid) | Out-Null
$process=Get-Process -Id $pid -ErrorAction SilentlyContinue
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
              'explorer', 'msedge', 'firefox', 'brave', 'opera', 'discord',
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
            ? ['-c:v', 'libx264', '-preset', 'veryfast', '-c:a', 'aac']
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

    try {
      return await runTrim(false);
    } catch (copyError) {
      console.warn('[Main] Fast trim failed; retrying with re-encode:', copyError);
      if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
      return await runTrim(true);
    }
  });

  app.whenReady().then(() => {
    createWindow();
    tray = new Tray(appIcon);
    const contextMenu = Menu.buildFromTemplate([
      { label: 'Open HypeDrop', click: restoreMainWindow },
      { label: 'Start / Stop Recording (F8)', click: () => {
          isRecording = !isRecording;
          if (isRecording) createOverlayWindow(); else closeOverlayWindow();
          mainWindow.webContents.send('recording-status', isRecording);
      }},
      { type: 'separator' },
      { label: 'Quit HypeDrop', click: () => { isQuitting = true; app.quit(); } }
    ]);
    tray.setToolTip('HypeDrop — Press F8 to Record');
    tray.setContextMenu(contextMenu);
    tray.on('double-click', restoreMainWindow);
    tray.on('click', restoreMainWindow);

    globalShortcut.register('F8', () => {
      if (!clippingActive) return;
      isRecording = !isRecording;
      if (isRecording) {
        createOverlayWindow();
      } else {
        closeOverlayWindow();
      }
      mainWindow.webContents.send('recording-status', isRecording);
    });

    globalShortcut.register('F9', () => {
      if (!clippingActive) return;
      mainWindow?.webContents.send('hotkey:save-replay');
    });

    let toastTimeout: NodeJS.Timeout | null = null;
    ipcMain.on('replay:saved-toast', (_e, seconds: number) => {
      if (isRecording) return;
      closeOverlayWindow();
      if (toastTimeout) {
        clearTimeout(toastTimeout);
        toastTimeout = null;
      }

      try {
        overlayWindow = new BrowserWindow({
          width: 260,
          height: 48,
          transparent: true,
          frame: false,
          alwaysOnTop: true,
          skipTaskbar: true,
          focusable: false,
          resizable: false,
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true
          }
        });

        const display = require('electron').screen.getPrimaryDisplay();
        const { width } = display.workAreaSize;
        overlayWindow.setPosition(Math.floor(width / 2 - 130), 20);
        overlayWindow.setIgnoreMouseEvents(true);
        overlayWindow.setAlwaysOnTop(true, 'screen-saver');

        void overlayWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`
        <style>
          body {
            margin: 0;
            background: rgba(12, 14, 18, 0.92);
            border: 1px solid rgba(0, 255, 200, 0.6);
            border-radius: 999px;
            color: #fff;
            font-family: system-ui, sans-serif;
            display: flex;
            align-items: center;
            justify-content: center;
            height: 48px;
            font-size: 14px;
            font-weight: 600;
            gap: 8px;
            user-select: none;
            box-shadow: 0 0 15px rgba(0, 255, 200, 0.3);
          }
          .badge { color: #00ffc8; }
        </style>
        <div>⚡ <span class="badge">REPLAY SAVED (${seconds}s)</span></div>
        `)}`).catch(err => console.error('[Main] Failed to load replay overlay:', err));

        toastTimeout = setTimeout(() => {
          if (overlayWindow && !overlayWindow.isDestroyed() && !isRecording) {
            closeOverlayWindow();
          }
          toastTimeout = null;
        }, 2500);
      } catch (err) {
        console.error('[Main] Failed to create replay overlay:', err);
        closeOverlayWindow();
      }
    });

    ipcMain.on('recording:started', () => {
      isRecording = true;
      if (!overlayWindow || overlayWindow.isDestroyed()) createOverlayWindow();
    });
    
    ipcMain.on('recording:stopped', () => {
      isRecording = false;
      closeOverlayWindow();
    });
  });

app.on('will-quit', () => { globalShortcut.unregisterAll(); });
  app.on('before-quit', prepareForQuit);
  app.on('child-process-gone', (_event, details) => {
    console.error('[Main] Child process gone:', details);
  });


ipcMain.handle('get-sources', async () => {
  const sources = await desktopCapturer.getSources({ types: ['window', 'screen'], thumbnailSize: { width: 150, height: 100 } });
  let screenIndex = 0;
  return sources
    .filter(source => {
      if (!source.id.startsWith('window:')) return true;
      const title = source.name.trim().toLowerCase();
      return title && !IGNORED_WINDOW_TITLES.some(value => title.includes(value));
    })
    .map(source => {
      let name = source.name.trim();
      if (source.id.startsWith('screen:')) {
        screenIndex += 1;
        name = screenIndex === 1 ? `Primary Display (${name || 'Screen'})` : `Display ${screenIndex} (${name || 'Screen'})`;
      }
      return { id: source.id, name, thumbnail: source.thumbnail.toDataURL() };
    });
});

ipcMain.on('capture:set-source', (_event, sourceId: string) => {
  if (typeof sourceId === 'string' && sourceId) {
    selectedCaptureSourceId = sourceId;
  }
});

ipcMain.on('clipping:set-active', (_event, active: boolean) => {
  clippingActive = !!active;
});

ipcMain.handle('clips:get-location', async () => ({ clipsLocation: CLIPS_DIR }));

ipcMain.handle('clips:choose-location', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Choose HypeDrop Clips Location',
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths[0]) return { clipsLocation: CLIPS_DIR, changed: false };
  const location = result.filePaths[0];
  const settings = loadAppSettings();
  settings.clipsLocation = location;
  saveAppSettings(settings);
  applyClipsLocation(location);
  return { clipsLocation: CLIPS_DIR, changed: true };
});

ipcMain.handle('clips:open-location', async (_event, location?: string) => {
  const target = typeof location === 'string' && location ? location : CLIPS_DIR;
  return shell.openPath(target);
});

ipcMain.handle('get-disk-space', async () => {
  const stat = fs.statfsSync(CLIPS_DIR);
  const freeBytes = stat.bfree * stat.bsize;
  const totalBytes = stat.blocks * stat.bsize;
  let clipsBytes = 0;
  try {
    const clips = getLibrary();
    clipsBytes = clips.reduce((total: number, clip: any) => {
      try {
        return total + (fs.existsSync(clip.filePath) ? fs.statSync(clip.filePath).size : 0);
      } catch {
        return total;
      }
    }, 0);
  } catch {}
  return { freeBytes, totalBytes, clipsBytes, clipsLocation: CLIPS_DIR };
});

ipcMain.handle('live-recording:start', async (_event, { title }: { title: string }) => {
  if (liveRecordingWriteStream) {
    liveRecordingWriteStream.close();
    liveRecordingWriteStream = null;
  }
  if (liveRecordingTempPath && fs.existsSync(liveRecordingTempPath)) fs.unlinkSync(liveRecordingTempPath);
  const safeTitle = String(title || 'live').replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  liveRecordingTempPath = join(os.tmpdir(), `hypedrop-live-${Date.now()}-${safeTitle || 'stream'}.webm`);
  liveRecordingWriteStream = fs.createWriteStream(liveRecordingTempPath, { flags: 'w' });
  return liveRecordingTempPath;
});

ipcMain.on('live-recording:chunk', (_event, bytes: number[]) => {
  if (!liveRecordingTempPath || !Array.isArray(bytes) || bytes.length === 0) return;
  try {
    liveRecordingWriteStream?.write(Buffer.from(bytes));
  } catch (err) {
    console.error('[Main] Failed to append live recording chunk:', err);
  }
});

ipcMain.handle('live-recording:stop', async () => {
  const tempPath = liveRecordingTempPath;
  if (!tempPath) return { tempPath: null, size: 0 };
  if (liveRecordingWriteStream) {
    const stream = liveRecordingWriteStream;
    liveRecordingWriteStream = null;
    await new Promise<void>(resolve => {
      stream.end(() => resolve());
    });
  }
  if (!fs.existsSync(tempPath)) return { tempPath: null, size: 0 };
  const stat = fs.statSync(tempPath);
  return { tempPath, size: stat.size };
});

ipcMain.handle('live-recording:discard', async (_event, tempPath: string) => {
  if (liveRecordingWriteStream) {
    liveRecordingWriteStream.destroy();
    liveRecordingWriteStream = null;
  }
  if (typeof tempPath === 'string' && tempPath && fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
  if (tempPath === liveRecordingTempPath) liveRecordingTempPath = null;
  return { success: true };
});

ipcMain.handle('live-recording:cancel-save', async (_event, tempPath: string) => {
  try {
    if (activeLiveFfmpeg) {
      activeLiveFfmpeg.kill?.('SIGKILL');
      activeLiveFfmpeg = null;
    }
  } catch (err) {
    console.warn('[Main] Could not stop live FFmpeg:', err);
  }
  if (typeof tempPath === 'string' && tempPath && fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
  if (tempPath === liveRecordingTempPath) liveRecordingTempPath = null;
  return { success: true };
});

ipcMain.handle('live-recording:save', async (_event, { tempPath, title, durationSec, quality }: { tempPath: string; title: string; durationSec: number; quality?: any }) => {
  try {
    if (typeof tempPath !== 'string' || !fs.existsSync(tempPath)) {
      throw new Error('The temporary stream recording is missing.');
    }
    if (liveRecordingWriteStream) {
      await new Promise<void>(resolve => liveRecordingWriteStream?.end(() => resolve()));
      liveRecordingWriteStream = null;
    }

    const id = `${Date.now()}-live`;
    const mp4Path = join(CLIPS_DIR, `${id}.mp4`);
    const videoCodec = await new Promise<string>((resolve) => {
      ffmpeg.ffprobe(tempPath, (err, metadata) => {
        if (err) return resolve('unknown');
        const codec = metadata?.streams?.find(stream => stream.codec_type === 'video')?.codec_name;
        resolve(codec || 'unknown');
      });
    });

    await new Promise<void>((resolve, reject) => {
      const command = ffmpeg(tempPath).outputOptions([
        '-map', '0:v:0',
        '-map', '0:a?',
        ...(videoCodec === 'h264' && quality?.codec !== 'h265' && quality?.codec !== 'av1'
          ? ['-c:v', 'copy']
          : ['-c:v', quality?.codec === 'h265'
              ? (quality?.encoder === 'gpu' ? 'hevc_nvenc' : 'libx265')
              : quality?.codec === 'av1'
                ? (quality?.encoder === 'gpu' ? 'av1_nvenc' : 'libaom-av1')
                : (quality?.encoder === 'gpu' ? 'h264_nvenc' : 'libx264'),
            '-preset', 'ultrafast',
            '-r', String(quality?.fps || 30),
            '-b:v', `${quality?.bitrateKbps || 12000}k`]),
        '-c:a', 'aac',
        '-b:a', '128k',
        '-movflags', '+faststart'
      ]).output(mp4Path)
        .on('end', () => resolve())
        .on('start', () => {
          activeLiveFfmpeg = (command as any).ffmpegProc || null;
        })
        .on('error', (err: Error) => reject(new Error(`Live recording conversion failed: ${err.message}`)));
      command.run();
    });

    const entry = {
      id,
      title: String(title || 'Live Gameplay'),
      filePath: mp4Path,
      durationSec: Math.max(1, Math.round(durationSec)),
      createdAt: new Date().toISOString(),
      publishedUrl: null,
      favorite: false,
      source: 'live'
    };
    const library = getLibrary();
    library.unshift(entry);
    saveLibrary(library);
    if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    if (tempPath === liveRecordingTempPath) liveRecordingTempPath = null;
    return entry;
  } catch (err: any) {
    throw new Error(err?.message || 'Could not save live recording.');
  } finally {
    activeLiveFfmpeg = null;
  }
});

ipcMain.handle('save-video', async (_, { buffer, fileName, duration }) => {
  const buf = Buffer.from(buffer);
  const hasWebMHeader = buf.length >= 4
    && buf[0] === 0x1a
    && buf[1] === 0x45
    && buf[2] === 0xdf
    && buf[3] === 0xa3;
  if (buf.length < 10240 || !hasWebMHeader) {
    throw new Error('Capture was too short or interrupted — please record for at least 2 seconds.');
  }
  const filePath = join(os.tmpdir(), 'raw_' + Date.now() + '.webm');
  fs.writeFileSync(filePath, buf);
  return { filePath, duration };
});

ipcMain.handle('compress-video', async (_, { inputPath, outputPath, duration, quality }) => {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(inputPath, (err, metadata) => {
      const durationSeconds = (err || !metadata || !metadata.format.duration) ? duration : metadata.format.duration;
      const safeDuration = Number.isFinite(durationSeconds) && durationSeconds > 0.5 ? durationSeconds : 10;
      const defaultBitrate = Math.max(300, Math.min(4000, Math.floor(((9.1 * 8192) / safeDuration) - 128)));
      const targetBitrate = Math.max(300, Number(quality?.bitrateKbps) || defaultBitrate);
      const height = Math.max(360, Number(quality?.height) || 720);
      const fps = Math.max(24, Number(quality?.fps) || 30);
      const codec = quality?.codec === 'h265'
        ? (quality?.encoder === 'gpu' ? 'hevc_nvenc' : 'libx265')
        : quality?.codec === 'av1'
          ? (quality?.encoder === 'gpu' ? 'av1_nvenc' : 'libaom-av1')
          : (quality?.encoder === 'gpu' ? 'h264_nvenc' : 'libx264');
      
      ffmpeg(inputPath)
        .outputOptions([
          '-vf', `scale=-2:${height}`,
          '-r', String(fps),
          '-c:v', codec,
          '-preset', 'veryfast',
          '-pix_fmt', 'yuv420p',
          '-b:v', `${targetBitrate}k`,
          '-maxrate', `${targetBitrate}k`,
          '-bufsize', `${targetBitrate * 2}k`,
          '-c:a', 'aac',
          '-b:a', '128k',
          '-movflags', '+faststart'
        ])
        .output(outputPath)
        .on('end', () => {
          if (fs.existsSync(outputPath)) resolve({ path: outputPath, size: fs.statSync(outputPath).size });
          else reject(new Error('Compression failed'));
        })
        .on('error', (err, _stdout, stderr) => reject(new Error(`FFmpeg error: ${err.message}. Stderr: ${stderr}`)))
        .run();
    });
  });
});

ipcMain.handle('publish-clip', async (_, { filePath, title, discordHandle, region, mode, category, webhookUrl, clipId, userId }) => {
  const fileBuffer = fs.readFileSync(filePath);
  const fileName = `desktop/${Date.now()}.mp4`;

  const { error: uploadError, data: uploadData } = await supabase.storage
    .from('clips')
    .upload(fileName, fileBuffer, { contentType: 'video/mp4', upsert: true });

  if (uploadError) throw new Error(uploadError.message);

  const { data: publicUrlData } = supabase.storage.from('clips').getPublicUrl(fileName);
  const publicUrl = publicUrlData.publicUrl;

  const { error: insertError } = await supabase.from('clips').insert({
    title,
    user_id: typeof userId === 'string' ? userId : null,
    discord_handle: discordHandle,
    creator_handle: discordHandle || '@Anonymous',
    heist_tag: `${region} · ${mode} · ${category}`,
    region,
    mode,
    category,
    video_url: publicUrl,
    upvotes: 0
  });

  if (insertError) throw new Error(insertError.message);

  if (clipId) {
    const library = getLibrary();
    const clip = library.find((c: any) => c.id === clipId);
    if (clip) {
      clip.publishedUrl = publicUrl;
      saveLibrary(library);
    }
  }

  if (webhookUrl) {
    const formData = new FormData();
    formData.append('file', fileBuffer, 'clip.mp4');
    formData.append('payload_json', JSON.stringify({
      embeds: [{
        title: title,
        description: `New clip by ${discordHandle}\nRegion: ${region}\nMode: ${mode}\nCategory: ${category}`,
        url: publicUrl
      }]
    }));

    try {
      await axios.post(webhookUrl, formData, {
        headers: formData.getHeaders()
      });
    } catch (err: any) {
      console.error('Webhook failed:', err.message);
    }
  }

  return { success: true, publicUrl };
});

ipcMain.handle('library:list', async () => {
  const clips = getLibrary();
  let totalSize = 0;
  clips.forEach((c: any) => {
    if (fs.existsSync(c.filePath)) {
      totalSize += fs.statSync(c.filePath).size;
    }
  });
  return {
    clips,
    storageUsedMb: Math.round(totalSize / (1024 * 1024))
  };
});

ipcMain.handle('library:save-clip', async (_, { filePath, title, durationSec, source }) => {
  const id = Date.now().toString();
  const destPath = join(CLIPS_DIR, `${id}.mp4`);
  fs.copyFileSync(filePath, destPath);
  const entry = {
    id,
    title,
    filePath: destPath,
    durationSec,
    createdAt: new Date().toISOString(),
    publishedUrl: null,
    favorite: false,
    source // 'capture' | 'replay' | 'import'
  };
  const library = getLibrary();
  library.push(entry);
  saveLibrary(library);
  return entry;
});

ipcMain.handle('library:toggle-favorite', async (_, id) => {
  const library = getLibrary();
  const clip = library.find((c: any) => c.id === id);
  if (clip) {
    clip.favorite = !clip.favorite;
    saveLibrary(library);
  }
  return getLibrary();
});

ipcMain.handle('library:delete', async (_, id) => {
  const library = getLibrary();
  const index = library.findIndex((c: any) => c.id === id);
  if (index !== -1) {
    const clip = library[index];
    if (fs.existsSync(clip.filePath)) fs.unlinkSync(clip.filePath);
    library.splice(index, 1);
    saveLibrary(library);
  }
  return getLibrary();
});

ipcMain.handle('library:import-dialog', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    filters: [{ name: 'Videos', extensions: ['mp4', 'webm', 'mov'] }],
    properties: ['openFile']
  });
  if (canceled || filePaths.length === 0) return null;
  
  const inputPath = filePaths[0];
  const id = Date.now().toString();
  const destPath = join(CLIPS_DIR, `${id}.mp4`);
  fs.copyFileSync(inputPath, destPath);
  
  const entry = {
    id,
    title: path.basename(inputPath),
    filePath: destPath,
    durationSec: 0,
    createdAt: new Date().toISOString(),
    publishedUrl: null,
    favorite: false,
    source: 'import'
  };

  try {
    const duration: number = await new Promise((resolve) => {
      ffmpeg.ffprobe(destPath, (err, metadata) => {
        if (err) resolve(0);
        else resolve(Math.round(metadata.format.duration || 0));
      });
    });
    entry.durationSec = duration;
  } catch (e) {}

  const library = getLibrary();
  library.push(entry);
  saveLibrary(library);
  return entry;
});

