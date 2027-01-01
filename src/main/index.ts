import { app, BrowserWindow, ipcMain, globalShortcut, desktopCapturer, dialog, Tray, Menu, nativeImage, screen, shell } from 'electron';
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
import { registerMediaLibraryIpc, hasActiveLiveFfmpeg, hasUndecidedLiveRecording, handleRendererGone } from './mediaLibraryIpc';
import { currentLibrary, currentPath, moveOldData, OLD_PROTOCOL, removeOldDownloads, settingsFile } from './oldName';
import { DOWNLOAD_PAGE } from '../shared/serverNames';
import { unsavedClips } from './unsavedClips';
import { createQuitGuard } from './quitGuard';
import { createJobGuard, fileJobs } from './fileJobs';
import { removeUnfinished } from './wholeFile';
import { probeWith } from './importVideo';
import { countdownPage } from './countdownPage';
import { createHotkeys, type HotkeyAction } from './hotkeys';
import { readyToastPage } from './readyToastPage';
import { registerClipUtilsIpc } from './clipUtilsIpc';
import { initDiscordRpc } from './discordRpc';
import { registerLocalMediaScheme, handleLocalMedia } from './localMedia';
import { getUpdateReleaseSummary, type UpdateReleaseSummary } from './updateReleaseNotes';
import { canInstallUpdate } from './updateInstallPolicy';
import { createStartupWindow } from './startupWindow';
import { handOverToInstaller } from './updateHandover';

registerLocalMediaScheme();

const SUPABASE_URL = 'https://tleofeyinfkwdlcfwhtx.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_U66zt7rDIpTYrnWuFZN7LA_KIt1ZyO_';
(global as any).WebSocket = require('ws');
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

if (ffmpegPath) ffmpeg.setFfmpegPath(ffmpegPath.replace('app.asar', 'app.asar.unpacked'));
if (ffprobeStatic) ffmpeg.setFfprobePath(ffprobeStatic.path.replace('app.asar', 'app.asar.unpacked'));

// Before anything reads or opens the data folder.
const DATA_DIR = app.isPackaged ? moveOldData(app.getPath('userData')) : app.getPath('userData');
if (DATA_DIR !== app.getPath('userData')) {
  app.setPath('userData', DATA_DIR);
  app.setPath('sessionData', DATA_DIR);
}
const APP_PROTOCOL = 'bragbolt';
const APP_SETTINGS_FILE = settingsFile(DATA_DIR);
let CLIPS_DIR = join(app.getPath('userData'), 'clips');
let LIBRARY_FILE = join(CLIPS_DIR, 'library.json');

// Where a user can get a fresh build if the app ever fails to start.

// A crash before the window is up must still be recoverable: try to update first, and if that is not
// possible either, offer a direct download link instead of dying silently.
let handlingCrash = false;
async function offerUpdateOnCrash(reason: unknown) {
  console.error('[Main] Uncaught exception:', reason);
  if (handlingCrash) return;
  handlingCrash = true;
  try {
    await autoUpdater.checkForUpdates();
  } catch (err) {
    console.warn('[Main] Update check after a startup crash failed:', err);
  }
  // Many errors are harmless. Only speak up when the window never appears and no update is on its way.
  await new Promise(resolve => setTimeout(resolve, 15000));
  if (userSessionStarted || startupDownloadActive || isQuittingForUpdate) {
    handlingCrash = false;
    return;
  }
  try {
    const { response } = await dialog.showMessageBox({
      type: 'error',
      buttons: ['Open download page', 'Close'],
      defaultId: 0,
      cancelId: 1,
      title: 'Bragbolt failed to start',
      message: 'Bragbolt ran into a problem while starting.',
      detail: 'You can download the latest Bragbolt build from GitHub and try again.'
    });
    if (response === 0) openExternalSafely(DOWNLOAD_PAGE);
  } catch (err) {
    console.error('[Main] Could not show the crash dialog:', err);
  }
}

process.on('uncaughtException', error => { void offerUpdateOnCrash(error); });

function loadAppSettings() {
  try {
    return JSON.parse(fs.readFileSync(APP_SETTINGS_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

function saveAppSettings(settings: any) {
  fs.writeFileSync(APP_SETTINGS_FILE, JSON.stringify(settings, null, 2));
}

let startupWindow: ReturnType<typeof createStartupWindow> | null = null;


function applyClipsLocation(location?: string) {
  const settings = loadAppSettings();
  const customLocation = currentPath(typeof location === 'string' && location ? location : settings.clipsLocation, DATA_DIR);
  if (typeof customLocation === 'string' && customLocation) {
    CLIPS_DIR = customLocation;
  } else {
    CLIPS_DIR = join(app.getPath('userData'), 'clips');
  }
  try {
    fs.mkdirSync(CLIPS_DIR, { recursive: true });
  } catch (err) {
    // The chosen drive may be unplugged. Use the default folder for now instead of failing to start.
    console.error('[Main] Clips folder is unavailable, using the default one:', err);
    CLIPS_DIR = join(app.getPath('userData'), 'clips');
    fs.mkdirSync(CLIPS_DIR, { recursive: true });
  }
  LIBRARY_FILE = join(CLIPS_DIR, 'library.json');
  if (!fs.existsSync(LIBRARY_FILE)) fs.writeFileSync(LIBRARY_FILE, JSON.stringify([]));
  try {
    const updated = currentLibrary(getLibrary(), DATA_DIR);
    if (updated) saveLibrary(updated);
  } catch (err) {
    console.error('[Main] The clip list could not be updated to the new folder:', err);
  }
}

applyClipsLocation();

function readLibraryFile(file: string): any[] | null {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf-8'));
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

function getLibrary() {
  // The backup covers a library file damaged by a crash or power cut.
  return readLibraryFile(LIBRARY_FILE) ?? readLibraryFile(`${LIBRARY_FILE}.bak`) ?? [];
}

function saveLibrary(data: any) {
  // Write a new file and swap it in, so an interrupted save can never leave a half-written library.
  const temp = `${LIBRARY_FILE}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(data, null, 2));
  if (readLibraryFile(LIBRARY_FILE)) fs.copyFileSync(LIBRARY_FILE, `${LIBRARY_FILE}.bak`);
  fs.renameSync(temp, LIBRARY_FILE);
}

let mainWindow: BrowserWindow;
let isQuitting = false;
let quitFinalizing = false;
let pendingUpdateInstall: object | null = null;
let isQuittingForUpdate = false;

// Update status is cached because the startup check runs before any window exists: a window that
// loads later (or asks on mount) still gets the real state instead of missing the event entirely.
type UpdaterStatus = {
  state: 'idle' | 'available' | 'downloading' | 'downloaded' | 'error';
  version?: string;
  percent?: number;
  message?: string;
  notes?: UpdateReleaseSummary;
  transferred?: number;
  total?: number;
};
let lastUpdateStatus: UpdaterStatus = { state: 'idle' };
let startupCheckRequested = false;
let startupGate = false;
let startupDownloadActive = false;
let mainReadyToShow = false;
// Once the main window has been shown, only an explicit restart may install an update.
let userSessionStarted = false;
let rendererUpdateBusy = false;
let startupCheckTimer: ReturnType<typeof setTimeout> | undefined;

const CHECKING = 'Checking for updates…';

function showMainWhenReady() {
  if (!mainReadyToShow || startupGate || startupDownloadActive || !mainWindow || mainWindow.isDestroyed() || isQuittingForUpdate) return;
  if (userSessionStarted) return;
  userSessionStarted = true;
  mainWindow.maximize();
  mainWindow.show();
}

/** Opens the app without waiting for a download. The update then waits for "Restart to update". */
function openWithoutWaiting() {
  startupDownloadActive = false;
  finishStartupCheck();
}

function finishStartupCheck() {
  clearTimeout(startupCheckTimer);
  startupGate = false;
  showMainWhenReady();
}

const sendUpdateStatus = (status: UpdaterStatus) => {
  lastUpdateStatus = status;
  if (status.message !== CHECKING) startupWindow?.send(status);
  mainWindow?.webContents.send('update:status', status);
};

let tray: Tray | null = null;
let overlayWindow: BrowserWindow | null = null;
// Kept apart from overlayWindow so the "Ready to clip" card never replaces a recording indicator.
let readyToastWindow: BrowserWindow | null = null;
let selectedCaptureSourceId: string | null = null;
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
      // Fully transparent corners: no native background tint or shadow rectangle may peek out
      // beyond the rounded pill.
      backgroundColor: '#00000000',
      hasShadow: false,
      frame: false,
      // No native frame chrome or rounded-corner mask: only the capsule drawn by the page renders.
      thickFrame: false,
      roundedCorners: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      focusable: false,
      resizable: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true
      }
    });

    const display = screen.getPrimaryDisplay();
    const { width } = display.workAreaSize;
    overlayWindow.setPosition(Math.floor(width / 2 - 110), 20);

    overlayWindow.setIgnoreMouseEvents(true);
    overlayWindow.setAlwaysOnTop(true, 'screen-saver');

    void overlayWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`
    <style>
      /* The window is exactly the size of the pill: no margins, no padding and no scrollbars. The
         root stays fully transparent so only the rounded capsule below ever paints pixels. */
      html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: transparent !important; }
      body { display: flex; align-items: center; justify-content: center; }
      .pill {
        box-sizing: border-box;
        width: 100%; height: 100%;
        background: rgba(12, 14, 18, 0.88);
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 999px;
        color: #fff;
        font-family: system-ui, sans-serif;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 14px;
        gap: 8px;
        user-select: none;
      }
      .logo { display: block; width: 22px; height: 22px; border-radius: 6px; object-fit: contain; }
      .dot { display: block; flex: none; width: 8px; height: 8px; background: #FF4D5E; border-radius: 50%; animation: pulse 1.5s infinite; }
      @keyframes pulse { 0% { opacity: 1; } 50% { opacity: 0.3; } 100% { opacity: 1; } }
    </style>
    <div class="pill">
    <img class="logo" src="data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect rx='14' width='64' height='64' fill='%2306121b'/%3E%3Ccircle cx='32' cy='32' r='20' fill='none' stroke='%2306b6d4' stroke-width='7'/%3E%3Ccircle cx='32' cy='32' r='7' fill='%2310b981'/%3E%3C/svg%3E" />
    <div class="dot"></div>
    <div id="timer">00:00</div>
    <div>[${hotkeys.state().record}]</div>
    </div>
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

/** Three, two, one over the game. It is closed before the first frame is recorded. */
function createCountdownWindow() {
  try {
    const size = 260;
    overlayWindow = new BrowserWindow({
      width: size, height: size, transparent: true, frame: false, alwaysOnTop: true,
      skipTaskbar: true, focusable: false, resizable: false, show: false,
      backgroundColor: '#00000000', hasShadow: false,
      webPreferences: { nodeIntegration: false, contextIsolation: true }
    });
    const countdownWindow = overlayWindow;
    const { x, y, width, height } = screen.getPrimaryDisplay().bounds;
    countdownWindow.setPosition(Math.floor(x + (width - size) / 2), Math.floor(y + (height - size) / 2));
    countdownWindow.setIgnoreMouseEvents(true);
    countdownWindow.setAlwaysOnTop(true, 'screen-saver');
    const started = Date.now();
    countdownWindow.once('ready-to-show', () => {
      // The Bragbolt window shows its own countdown, so a second one on top would only be in the way.
      if (!countdownWindow.isDestroyed() && !mainWindow?.isFocused()) countdownWindow.showInactive();
    });
    setTimeout(() => {
      if (countdownWindow.isDestroyed()) return;
      if (overlayWindow === countdownWindow) closeOverlayWindow(); else countdownWindow.close();
    }, 3250);
    void countdownWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(countdownPage(started))}`)
      .catch(err => console.error('[Main] Failed to load the countdown:', err));
  } catch (err) {
    console.error('[Main] Failed to create the countdown:', err);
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

/** How long the "Ready to clip" card lives, counting the fade in and out. */
const READY_TOAST_MS = 5600;

function closeReadyToast() {
  try {
    if (readyToastWindow && !readyToastWindow.isDestroyed()) {
      readyToastWindow.close();
    }
  } catch (err) {
    console.error('[Main] Failed to close the ready-to-clip card:', err);
  } finally {
    readyToastWindow = null;
  }
}

/**
 * A click-through, always-on-top toast that appears for a moment when a game or capture target is
 * detected, showing the user's own hotkeys and the detected game's thumbnail and title.
 */
function createReadyToastWindow(payload: { game?: string; thumbnail?: string; icon?: string; bufferSeconds?: number }) {
  try {
    if (readyToastWindow && !readyToastWindow.isDestroyed()) readyToastWindow.close();
    const card = new BrowserWindow({
      width: 380,
      height: 268,
      transparent: true,
      frame: false,
      thickFrame: false,
      roundedCorners: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      focusable: false,
      resizable: false,
      hasShadow: false,
      backgroundColor: '#00000000',
      show: false,
      webPreferences: { nodeIntegration: false, contextIsolation: true }
    });
    readyToastWindow = card;

    // Top-left corner of the display the user is actually on, clear of the centered recording pill.
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const { x, y } = display.workArea;
    card.setPosition(x + 24, y + 24);
    card.setIgnoreMouseEvents(true);
    card.setAlwaysOnTop(true, 'screen-saver');
    card.once('ready-to-show', () => { if (!card.isDestroyed()) card.showInactive(); });

    const html = readyToastPage({
      game: payload.game,
      thumbnail: payload.thumbnail,
      icon: payload.icon,
      bufferSeconds: payload.bufferSeconds,
      hotkeys: hotkeys.state(),
      holdMs: READY_TOAST_MS - 600
    });
    void card.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
      .catch(err => console.error('[Main] Failed to load the ready-to-clip card:', err));

    setTimeout(() => {
      if (readyToastWindow === card) closeReadyToast();
    }, READY_TOAST_MS);
  } catch (err) {
    console.error('[Main] Failed to create the ready-to-clip card:', err);
    closeReadyToast();
  }
}

function prepareForQuit() {
  isQuitting = true;
  quitFinalizing = true;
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
    // Showing it earlier would flash a window that is not drawn yet.
    if (!userSessionStarted) return openWithoutWaiting();
    mainWindow.show();
    mainWindow.restore();
    mainWindow.focus();
  } catch (err) {
    console.error('[Main] Failed to restore main window:', err);
  }
}

let isRecording = false;
let isLive = false;
let clippingActive = true;

const hotkeys = createHotkeys({
  shortcuts: globalShortcut,
  run(action: HotkeyAction) {
    if (action === 'record') toggleRecording();
    else if (action === 'marker') mainWindow?.webContents.send('hotkey:mark-moment');
    else if (clippingActive) mainWindow?.webContents.send('hotkey:save-replay');
  },
  save: keys => saveAppSettings({ ...loadAppSettings(), hotkeys: keys })
});

function toggleRecording() {
  if (!clippingActive || !mainWindow || mainWindow.isDestroyed()) return;
  if (isLive) {
    // While live, the record key saves a clip of the stream, so the recording state must not change.
    mainWindow.webContents.send('recording-status', true);
    return;
  }
  if (!isRecording) noteActivityStarted();
  isRecording = !isRecording;
  // The window shows the countdown or the timer as soon as it knows which one comes first.
  if (!isRecording) closeOverlayWindow();
  mainWindow.webContents.send('recording-status', isRecording);
}

function openExternalSafely(target: unknown) {
  try {
    const parsed = new URL(String(target));
    if (['https:', 'http:', 'mailto:'].includes(parsed.protocol)) void shell.openExternal(parsed.href);
  } catch {}
}

function openStartupWindow(updated = false) {
  startupWindow = createStartupWindow({
    file: path.join(app.getAppPath(), 'src/main/splash.html'), updated
  });
  return startupWindow;
}

function createWindow() {
  openStartupWindow(process.argv.includes('--updated'));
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
    maximizable: true,
    minimizable: true,
    show: false,
    webPreferences: { 
      preload: join(__dirname, '../preload/index.js'), 
      contextIsolation: true, 
      nodeIntegration: false,
      // Recording, the mic gate and streaming must keep full speed while a game covers the window.
      backgroundThrottling: false
    },
    backgroundColor: '#050A28',
    icon: appIcon
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.on('show', () => {
    userSessionStarted = true;
    if (isQuittingForUpdate) return;
    startupWindow?.close();
    startupWindow = null;
  });
  Menu.setApplicationMenu(null);
  mainWindow.once('ready-to-show', () => {
    mainReadyToShow = true;
    showMainWhenReady();
  });
  // Links open in the user's browser, never in an app window that has no address bar.
  mainWindow.webContents.setWindowOpenHandler(({ url: target }) => {
    openExternalSafely(target);
    return { action: 'deny' };
  });
  // The app loads its own entry point. Block renderer-initiated navigation away from it.
  mainWindow.webContents.on('will-navigate', event => event.preventDefault());
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[Main] Renderer process gone:', details);
    isRecording = false;
    isLive = false;
    hotkeys.setLive(false);
    closeOverlayWindow();
    fileJobs.windowGone();
    void handleRendererGone();
  });
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    console.error('[Main] Renderer failed to load:', {
      errorCode,
      errorDescription,
      validatedURL,
      isMainFrame
    });
  });
  // The startup update check can finish before this window exists, so replay the last status once it loads.
  mainWindow.webContents.on('did-finish-load', () => {
    if (lastUpdateStatus.state !== 'idle') {
      mainWindow.webContents.send('update:status', lastUpdateStatus);
    }
  });
  mainWindow.webContents.session.setDisplayMediaRequestHandler(async (request, callback) => {
    // Refuses cleanly. An empty object throws here instead, although the page gets its answer.
    // @ts-expect-error Electron accepts null, its types do not say so.
    const refuse = () => callback(null);
    try {
      const sources = await desktopCapturer.getSources({
        types: ['window', 'screen'],
        thumbnailSize: { width: 150, height: 100 }
      });
      const source = sources.find(candidate => candidate.id === selectedCaptureSourceId)
        // A window that is gone must fail. Taking the screen instead would show things nobody agreed to share.
        || (selectedCaptureSourceId ? undefined : sources.find(candidate => candidate.id.startsWith('screen:')));
      if (!source) return refuse();
      callback({ video: source, ...(request.audioRequested ? { audio: 'loopback' } : {}) });
    } catch (err) {
      console.error('[Main] Display media selection failed:', err);
      refuse();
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
              <title>Bragbolt Authentication</title>
              <style>
                body { background: #0b0c10; color: #fff; font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; }
                .card { background: #12141c; border: 1px solid #1a1c23; padding: 32px; border-radius: 12px; text-align: center; box-shadow: 0 10px 30px rgba(0,0,0,0.5); }
                h2 { color: #ff4655; margin-top: 0; }
              </style>
            </head>
            <body>
              <div class="card">
                <h2>Authentication Successful</h2>
                <p>Signed in! You can close this browser tab and return to Bragbolt.</p>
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
        // Only our own callback page may hand over a session, not any website open in the browser.
        if (req.headers.origin !== 'http://127.0.0.1:54321') {
          res.writeHead(403);
          res.end();
          return;
        }
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
          try {
            const data = JSON.parse(body);
            const fullUrl = data.url || (data.search || data.hash ? `http://127.0.0.1:54321/callback${data.search || ''}${data.hash || ''}` : null);
            if (fullUrl) {
              mainWindow?.webContents.send('auth:callback', fullUrl);
              if (mainWindow) {
                if (mainWindow.isMinimized()) mainWindow.restore();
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

    // The browser can only hand the sign-in back while this is listening, so do not send anyone there without it.
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(54321, '127.0.0.1', () => resolve());
    }).catch(err => {
      console.error('OAuth server error:', err);
      if (currentOAuthServer === server) currentOAuthServer = null;
      throw new Error('Sign-in could not start because another program is using port 54321.');
    });
    server.on('error', err => console.error('OAuth server error:', err));
    openExternalSafely(oauthUrl);

    return true;
  });

  mainWindow.on('close', (e) => {
    if (!quitFinalizing && !isQuittingForUpdate) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
}

  for (const protocol of [APP_PROTOCOL, OLD_PROTOCOL]) {
    if (process.defaultApp && process.argv.length >= 2) app.setAsDefaultProtocolClient(protocol, process.execPath, [path.resolve(process.argv[1])]);
    else app.setAsDefaultProtocolClient(protocol);
  }

  const startPrimaryInstance = () => {
    app.on('second-instance', (_event, commandLine) => {
      restoreMainWindow();
      const url = commandLine.find(arg => [APP_PROTOCOL, OLD_PROTOCOL].some(protocol => arg.startsWith(`${protocol}://`)));
      if (url) {
        mainWindow?.webContents.send('auth:callback', url);
      }
    });

    ipcMain.on('app:quit', () => {
      isQuitting = true;
      app.quit();
    });

    ipcMain.handle('bug-report:mirror', async (_event, { url, payload }: { url: string; payload: unknown }) => {
      const target = new URL(url);
      if (target.protocol !== 'https:' || target.username || target.password) throw new Error('A secure webhook URL is required.');
      const body = JSON.stringify(payload);
      if (!body || body.length > 16000) throw new Error('Webhook report is too large.');
      await axios.post(target.href, body, { headers: { 'Content-Type': 'application/json' }, timeout: 10000, maxRedirects: 0 });
    });

    ipcMain.handle('app:uninstall', async () => {
      const installDir = path.dirname(process.execPath);
      let uninstallerPath: string | null = null;
      try {
        const entries = fs.readdirSync(installDir);
        const exact = entries.find(name => name.toLowerCase() === 'uninstall bragbolt.exe');
        const fallback = entries.find(name => /^uninstall.*\.exe$/i.test(name));
        uninstallerPath = exact
          ? join(installDir, exact)
          : fallback
            ? join(installDir, fallback)
            : null;
      } catch {}

      if (!uninstallerPath || !fs.existsSync(uninstallerPath)) {
        return { success: false, message: 'Uninstaller not found in this build. Open Windows Settings → Apps → Installed Apps and uninstall Bragbolt there.' };
      }

      // It starts in will-quit, because quitting can still be cancelled or wait for a clip.
      pendingUninstaller = uninstallerPath;
      isQuitting = true;
      app.quit();
      return { success: true };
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

  // A second copy waits here (after an update the old one may still be closing) and opens no window meanwhile.
  const isPrimaryInstance = new Promise<boolean>(resolve => {
    if (app.requestSingleInstanceLock()) return resolve(true);
    setTimeout(() => resolve(app.requestSingleInstanceLock()), 1500);
  }).then(primary => {
    if (primary) startPrimaryInstance();
    else app.quit();
    return primary;
  });
  autoUpdater.autoDownload = false;
  // Electron Updater must never install as a side effect of an unrelated quit.
  autoUpdater.autoInstallOnAppQuit = false;

  // The installer shows its own window in the place of the startup window and opens the new version itself.
  const installUpdate = (automatic = false) => {
    if (!canInstallUpdate({
      automatic, userSessionStarted, recording: isRecording, live: isLive,
      rendererBusy: rendererUpdateBusy, activeEncoder: hasActiveLiveFfmpeg() || unsavedClips.any() || fileJobs.any() || hasUndecidedLiveRecording(),
      installing: isQuittingForUpdate, downloaded: lastUpdateStatus.state === 'downloaded',
      packaged: app.isPackaged
    })) return;
    isQuittingForUpdate = true;
    void replaceApp();
  };

  const replaceApp = async () => {
    const cover = startupWindow ?? openStartupWindow();
    await cover.show({ state: 'installing' });
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.hide();
    // Keep the single-instance lock while UAC is pending; process exit releases it on ready.
    const updater = autoUpdater as unknown as { installerPath: string | null; install(isSilent: boolean, isForceRunAfter: boolean): boolean };
    let result: Awaited<ReturnType<typeof handOverToInstaller>> = 'cancelled';
    try {
      if (updater.installerPath) result = await handOverToInstaller({
        installerPath: updater.installerPath,
        startInstaller: () => updater.install(false, true),
        failed: () => lastUpdateStatus.state === 'error'
      });
    } catch (err) {
      console.error('[Main] Handing over to the installer failed:', err);
    }
    if (result === 'ready') {
      prepareForQuit();
      return app.exit(0);
    }
    // The current version is untouched, so carry on with it.
    isQuittingForUpdate = false;
    if (lastUpdateStatus.state !== 'error') sendUpdateStatus({ state: 'error', message: 'The installer did not start' });
    if (userSessionStarted) restoreMainWindow();
    else openWithoutWaiting();
  };

  autoUpdater.on('checking-for-update', () => {
    sendUpdateStatus({ state: 'idle', message: CHECKING });
  });

  autoUpdater.on('update-available', (info) => {
    const notes = getUpdateReleaseSummary(info.version, info.releaseName, info.releaseNotes);
    const downloadAtStartup = startupCheckRequested;
    startupCheckRequested = false;
    if (downloadAtStartup && !mainWindow?.isVisible() && !isRecording && !isLive && !hasActiveLiveFfmpeg()) {
      startupDownloadActive = true;
    }
    sendUpdateStatus({ state: 'available', version: info.version, notes });
    if (downloadAtStartup) {
      void autoUpdater.downloadUpdate().catch(err => {
        console.error('Startup update download failed:', err);
        sendUpdateStatus({ state: 'error', message: err?.message || 'Could not download update' });
        startupDownloadActive = false;
        finishStartupCheck();
      });
    } else {
      finishStartupCheck();
    }
  });

  autoUpdater.on('download-progress', (progress) => {
    const percent = Math.round(progress.percent || 0);
    mainWindow?.setProgressBar(percent / 100);
    sendUpdateStatus({ state: 'downloading', version: lastUpdateStatus.version, notes: lastUpdateStatus.notes,
      percent, transferred: progress.transferred, total: progress.total });
  });

  autoUpdater.on('update-not-available', () => {
    // Settles the "checking" state: nothing to install, so the renderer can show "Up to date".
    sendUpdateStatus({ state: 'idle' });
    startupCheckRequested = false;
    finishStartupCheck();
  });

  autoUpdater.on('update-downloaded', (info) => {
    mainWindow?.setProgressBar(-1);
    sendUpdateStatus({ state: 'downloaded', version: info.version, percent: 100 });
    // Automatic installation is limited to startup, before the user enters the app.
    // Once the window has been shown, leave the update ready for an explicit restart.
    installUpdate(true);
    startupDownloadActive = false;
    finishStartupCheck();
  });

  autoUpdater.on('error', (err) => {
    const message = err?.message || String(err) || 'Update failed';
    mainWindow?.setProgressBar(-1);
    // Unpackaged builds have no app-update.yml (ENOENT), which is expected. Never let that surface as a
    // red "update failed" banner in local development; only real, packaged update errors are reported.
    if (!app.isPackaged) {
      console.warn('Auto-updater unavailable in development:', message);
      return;
    }
    console.error('Auto-updater error:', message);
    // Never fail silently: surface the exact reason so the renderer can show it and offer a manual download.
    sendUpdateStatus({ state: 'error', message });
    startupCheckRequested = false;
    startupDownloadActive = false;
    finishStartupCheck();
  });

  // Lets a renderer that mounted after the startup check catch up on the current status.
  ipcMain.handle('updater:status', () => lastUpdateStatus);
  ipcMain.handle('updater:check', async () => {
    // Unpackaged builds have nothing to check against: report nothing instead of a false error.
    if (!app.isPackaged) return null;
    try {
      return await autoUpdater.checkForUpdates();
    } catch (err: any) {
      sendUpdateStatus({ state: 'error', message: err?.message || 'Could not check for updates' });
      return null;
    }
  });
  ipcMain.handle('updater:download', async () => {
    // Only an installed build can download an update; development stays silent.
    if (!app.isPackaged) return { ok: false, message: 'Updates are only available in an installed build.' };
    try {
      await autoUpdater.downloadUpdate();
      return { ok: true };
    } catch (err: any) {
      const message = err?.message || 'Could not download the update';
      sendUpdateStatus({ state: 'error', message });
      return { ok: false, message };
    }
  });
  // A clip that is still being saved goes first. A recording that is running refuses the update, as before.
  const installWhenSaved = () => {
    const blocked = isRecording ? 'a recording is still running'
      : isLive ? 'you are still live'
      : hasUndecidedLiveRecording() ? 'your stream recording has not been saved or discarded'
      : unsavedClips.hasAttention() ? `a recovered recording still needs attention:\n${unsavedClips.attentionPaths().join('\n')}`
      : null;
    if (blocked) {
      void dialog.showMessageBox({
        type: 'warning', title: 'Restart to update is not ready',
        message: `Bragbolt cannot restart to update because ${blocked}. Save or discard it first, then try again.`
      });
      return;
    }
    const wait = pendingUpdateInstall = {};
    void Promise.all([unsavedClips.whenSaved(), fileJobs.idle()]).then(done => {
      if (pendingUpdateInstall !== wait) return;
      pendingUpdateInstall = null;
      if (!done.every(Boolean) || hasUndecidedLiveRecording() || unsavedClips.hasAttention()) {
        void dialog.showMessageBox({
          type: 'error', title: 'Restart to update cancelled',
          message: 'Your clip could not be saved, so Bragbolt did not restart to update. Check the recording message in the app, save or discard the recording, then try again.' +
            (unsavedClips.hasAttention() ? `\n\nRecovered recording:\n${unsavedClips.attentionPaths().join('\n')}` : '')
        });
        return;
      }
      installUpdate();
    });
  };
  ipcMain.on('updater:install', installWhenSaved);
  ipcMain.on('update:install-now', installWhenSaved);
  ipcMain.on('updater:activity', (_event, busy: boolean) => { rendererUpdateBusy = !!busy; });

  ipcMain.on('shell:open-external', (_e, url: string) => openExternalSafely(url));
  ipcMain.on('live:set-active', (_e, active: boolean) => {
    if (active && !isLive) noteActivityStarted();
    isLive = !!active;
    const takenKey = hotkeys.setLive(isLive);
    if (takenKey) mainWindow?.webContents.send('hotkey:mark-moment', takenKey);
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

  registerClipUtilsIpc();

  app.whenReady().then(async () => {
    handleLocalMedia(getLibrary);
    if (!(await isPrimaryInstance)) return;
    removeUnfinished(CLIPS_DIR);
    // Later, because the installer that brought this version may still be closing.
    setTimeout(() => removeOldDownloads(process.env.LOCALAPPDATA), 60000);
    // An offline feed must never block app launch.
    // The installer opened this version again because the update could not go on. Do not start it a second time
    // right away. The app still shows that there is an update.
    if (app.isPackaged && !process.argv.includes('--update-stopped')) {
      startupCheckRequested = true;
      startupGate = true;
      startupCheckTimer = setTimeout(finishStartupCheck, 2500);
    }
    createWindow();
    if (app.isPackaged) void autoUpdater.checkForUpdates().catch(() => {
      startupCheckRequested = false;
      startupDownloadActive = false;
      finishStartupCheck();
    });
    tray = new Tray(appIcon);
    const contextMenu = Menu.buildFromTemplate([
      { label: 'Open Bragbolt', click: restoreMainWindow },
      { label: 'Start / Stop Recording', click: toggleRecording },
      { type: 'separator' },
      { label: 'Quit Bragbolt', click: () => { isQuitting = true; app.quit(); } }
    ]);
    tray.setToolTip('Bragbolt');
    tray.setContextMenu(contextMenu);
    tray.on('double-click', restoreMainWindow);
    tray.on('click', restoreMainWindow);

    initDiscordRpc(mainWindow);

    hotkeys.start(loadAppSettings().hotkeys || {});
    ipcMain.handle('hotkeys:get', hotkeys.state);
    ipcMain.handle('hotkeys:set', (_e, { action, accelerator }: { action: HotkeyAction; accelerator: string }) =>
      hotkeys.change(action, String(accelerator)));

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
          // Fully transparent corners: no native background tint or shadow rectangle may peek out
          // beyond the rounded pill.
          backgroundColor: '#00000000',
          hasShadow: false,
          frame: false,
          thickFrame: false,
          roundedCorners: false,
          alwaysOnTop: true,
          skipTaskbar: true,
          focusable: false,
          resizable: false,
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true
          }
        });

        const display = screen.getPrimaryDisplay();
        const { width } = display.workAreaSize;
        overlayWindow.setPosition(Math.floor(width / 2 - 130), 20);
        overlayWindow.setIgnoreMouseEvents(true);
        overlayWindow.setAlwaysOnTop(true, 'screen-saver');

        void overlayWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`
        <style>
          /* The window is exactly the size of the pill: no margins, no padding and no scrollbars. The
             root stays fully transparent so only the rounded capsule below ever paints pixels. */
          html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: transparent !important; }
          body { display: flex; align-items: center; justify-content: center; }
          .pill {
            box-sizing: border-box;
            width: 100%; height: 100%;
            background: rgba(12, 14, 18, 0.92);
            border: 1px solid rgba(255, 255, 255, 0.14);
            border-radius: 999px;
            color: #fff;
            font-family: system-ui, sans-serif;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 14px;
            font-weight: 600;
            gap: 8px;
            user-select: none;
          }
          .badge { color: #EAEEFF; }
        </style>
        <div class="pill"><span class="badge">Last ${seconds} seconds saved</span></div>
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
      if (!isRecording) noteActivityStarted();
      isRecording = true;
      closeOverlayWindow();
      createOverlayWindow();
    });

    ipcMain.on('recording:countdown', () => {
      if (!isRecording) noteActivityStarted();
      isRecording = true;
      closeOverlayWindow();
      createCountdownWindow();
    });
    
    ipcMain.on('recording:stopped', () => {
      isRecording = false;
      closeOverlayWindow();
    });

    // The renderer tells us a game/capture target just came up, along with its thumbnail.
    ipcMain.on('overlay:ready-to-clip', (_e, payload: { game?: string; thumbnail?: string; icon?: string; bufferSeconds?: number }) => {
      // Never draw over an active livestream.
      if (isLive) return;
      createReadyToastWindow(payload || {});
    });
  });

// Set by "Uninstall Bragbolt" until the app has closed or the player decided to stay.
let pendingUninstaller: string | null = null;
let quitApproved = false;
let liveQuitTimer: ReturnType<typeof setTimeout> | null = null;
let liveQuitFinish: (() => void) | null = null;

function cancelLiveQuitDelay() {
  if (liveQuitTimer) clearTimeout(liveQuitTimer);
  liveQuitTimer = null;
  if (liveQuitFinish) ipcMain.removeListener('app:quit-ready', liveQuitFinish);
  liveQuitFinish = null;
}

function noteActivityStarted() {
  pendingUpdateInstall = null;
  cancelLiveQuitDelay();
  quitApproved = false;
  quitGuard.activityStarted();
}

const quitGuard = createQuitGuard({
  state: () => ({
    recording: isRecording,
    live: isLive,
    saving: isRecording ? unsavedClips.saving() : unsavedClips.pending(),
    undecided: hasUndecidedLiveRecording(),
    attention: unsavedClips.hasAttention(),
    attentionPaths: unsavedClips.attentionPaths()
  }),
  ask: question => dialog.showMessageBoxSync(question),
  whenSaved: options => unsavedClips.whenSaved(options),
  quit: () => app.quit(),
  onStay: () => {
    isQuitting = false;
    quitApproved = false;
    pendingUninstaller = null;
    cancelLiveQuitDelay();
  },
  onReviewRecording: () => restoreMainWindow(),
  onSaveFailed: () => {
    restoreMainWindow();
    void dialog.showMessageBox({
      type: 'error',
      title: 'Bragbolt did not quit',
      message: 'Your clip could not be saved, so Bragbolt stayed open. Check the message in the app before you quit.'
    });
  }
});

const jobGuard = createJobGuard({
  jobs: fileJobs,
  ask: question => dialog.showMessageBoxSync(question),
  quit: () => {
    isQuitting = true;
    app.quit();
  },
  // Until the work is done the window only hides when it is closed, or the export could not reach the library.
  onWait: () => { isQuitting = false; },
  onStay: () => {
    isQuitting = false;
    pendingUninstaller = null;
  },
  onFailed: () => {
    restoreMainWindow();
    void dialog.showMessageBox({
      type: 'error',
      title: 'Bragbolt did not quit',
      message: 'Something Bragbolt was still working on did not finish, so it stayed open. Check the message in the app before you quit.'
    });
  }
});

app.on('will-quit', () => {
  fileJobs.cancelAll();
  globalShortcut.unregisterAll();
  if (!pendingUninstaller) return;
  const uninstallerPath = pendingUninstaller;
  pendingUninstaller = null;
  const failed = (err: any) => dialog.showErrorBox('Bragbolt could not be uninstalled', err?.message || String(err));
  try {
    const uninstaller = spawn(uninstallerPath, [], { detached: true, stdio: 'ignore', windowsHide: false });
    uninstaller.on('error', failed);
    uninstaller.unref();
  } catch (err) {
    failed(err);
  }
});
  app.on('before-quit', event => {
    if (quitApproved && liveQuitFinish) {
      const response = dialog.showMessageBoxSync({
        type: 'info', buttons: ['Keep waiting', 'Quit now'], defaultId: 0, cancelId: 0,
        title: 'Still closing your stream',
        message: 'Bragbolt is marking your stream as ended before quitting.'
      });
      if (response === 0) {
        // Only block this second quit attempt. The approved stream shutdown continues:
        // the stream may already be marked ended, so do not cancel its approved state.
        event.preventDefault();
        return;
      }
      cancelLiveQuitDelay();
      prepareForQuit();
      return;
    }
    if (quitApproved || isQuittingForUpdate) {
      prepareForQuit();
      return;
    }
    // Ask before closing anything: cancelling must leave the window, hotkeys and recording untouched.
    if (!jobGuard.mayQuit() || !quitGuard.mayQuit()) {
      event.preventDefault();
      return;
    }
    quitApproved = true;
    if (!isLive || !mainWindow || mainWindow.isDestroyed()) {
      prepareForQuit();
      return;
    }
    // Give the app a moment to mark the stream as ended, or it stays listed as live.
    event.preventDefault();
    const finish = () => {
      if (liveQuitFinish !== finish) return;
      cancelLiveQuitDelay();
      app.quit();
    };
    liveQuitFinish = finish;
    ipcMain.once('app:quit-ready', finish);
    liveQuitTimer = setTimeout(finish, 3000);
    mainWindow.webContents.send('app:before-quit');
  });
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
      return title && title !== OWN_TITLE && !IGNORED_WINDOW_TITLES.some(value => title.includes(value));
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
    title: 'Choose Bragbolt Clips Location',
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths[0]) return { clipsLocation: CLIPS_DIR, changed: false };
  const location = result.filePaths[0];
  const settings = loadAppSettings();
  settings.clipsLocation = location;
  saveAppSettings(settings);
  // Clips stay where they are; carry the list over so they do not disappear from the library.
  const previous = getLibrary();
  applyClipsLocation(location);
  const current = getLibrary();
  const known = new Set(current.map((clip: any) => clip.id));
  saveLibrary([...current, ...previous.filter((clip: any) => !known.has(clip.id))]);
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

registerMediaLibraryIpc({ getClipsDir: () => CLIPS_DIR, getLibrary, saveLibrary, supabase,
  probeVideo: probeWith(ffprobeStatic.path.replace('app.asar', 'app.asar.unpacked')),
  publishJournalFile: join(app.getPath('userData'), 'publishing.json'),
  authorClient: accessToken => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } }
  })
});

