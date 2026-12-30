import { BrowserWindow, screen } from 'electron';

let toast: BrowserWindow | null = null;

/** A short note over the game. It is hidden from screen capture, so viewers and the recording never see it. */
export function showMarkerToast(text: string) {
  try {
    if (toast && !toast.isDestroyed()) toast.close();
    const width = 260;
    const window = new BrowserWindow({
      width, height: 48, transparent: true, backgroundColor: '#00000000', hasShadow: false, frame: false, thickFrame: false, roundedCorners: false,
      alwaysOnTop: true, skipTaskbar: true, focusable: false, resizable: false, show: false,
      webPreferences: { nodeIntegration: false, contextIsolation: true }
    });
    toast = window;
    window.setContentProtection(true);
    const { x, y, width: screenWidth } = screen.getPrimaryDisplay().workArea;
    window.setPosition(Math.floor(x + (screenWidth - width) / 2), y + 20);
    window.setIgnoreMouseEvents(true);
    window.setAlwaysOnTop(true, 'screen-saver');
    window.once('ready-to-show', () => { if (!window.isDestroyed()) window.showInactive(); });
    window.on('closed', () => { if (toast === window) toast = null; });
    setTimeout(() => { if (!window.isDestroyed()) window.close(); }, 2200);
    const safe = text.replace(/[&<>]/g, letter => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[letter]!);
    void window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`<style>
      html, body { margin: 0; height: 100%; overflow: hidden; background: transparent; }
      div { box-sizing: border-box; height: 100%; display: grid; place-items: center; border-radius: 999px; background: rgba(4, 10, 38, .92); border: 1.5px solid #FFCB66; color: #F6F8FF; font: 600 14px 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif; user-select: none; }
    </style><div>${safe}</div>`)}`).catch(err => console.error('[Main] Failed to load the marker note:', err));
  } catch (err) {
    console.error('[Main] Failed to show the marker note:', err);
  }
}
