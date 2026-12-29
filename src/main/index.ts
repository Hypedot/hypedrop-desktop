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
import { registerMediaLibraryIpc } from './mediaLibraryIpc';
import { registerClipUtilsIpc } from './clipUtilsIpc';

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
  const { width: screenW, height: screenH } = screen.getPrimaryDisplay().workAreaSize;
  mainWindow = new BrowserWindow({
    x: 0,
    y: 0,
    width: screenW,
    height: screenH,
    frame: false,
    resizable: true,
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

  registerClipUtilsIpc();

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

registerMediaLibraryIpc({ getClipsDir: () => CLIPS_DIR, getLibrary, saveLibrary, supabase });

