import { BrowserWindow } from 'electron';

/** The installer draws its own window at this size, see build/installer.nsh. */
const SIZE = { width: 640, height: 400 };
/** A window that vanishes sooner than this reads as a flash. */
const MIN_VISIBLE_MS = 600;

type StartupStatus = { state: string } & Record<string, unknown>;
type Options = { file: string; updated: boolean };

/**
 * The window shown while HypeDrop starts, downloads an update and hands over to the installer.
 * It keeps one size and place, and it only appears once its first picture is ready.
 */
export function createStartupWindow({ file, updated }: Options) {
  const window = new BrowserWindow({
    ...SIZE,
    show: false,
    frame: false,
    alwaysOnTop: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    backgroundColor: '#040A26',
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true }
  });
  let shownAt = 0;
  let loaded = false;
  let closing = false;
  let last: StartupStatus | null = null;
  const alive = () => !window.isDestroyed();
  const run = (code: string) => alive() ? window.webContents.executeJavaScript(code).catch(() => undefined) : Promise.resolve(undefined);
  const push = (status: StartupStatus) => run(`setStatus(${JSON.stringify(status)})`);

  const ready = new Promise<void>(resolve => {
    window.once('closed', resolve);
    window.once('ready-to-show', () => {
      if (closing || !alive()) return resolve();
      window.show();
      shownAt = Date.now();
      resolve();
    });
  });
  window.webContents.once('did-finish-load', () => {
    loaded = true;
    if (last) void push(last);
  });
  window.loadFile(file, { hash: updated ? 'updated' : '' }).catch(() => { if (alive()) window.destroy(); });

  return {
    send(status: StartupStatus) {
      last = status;
      if (loaded) void push(status);
    },
    /** Resolves once this status is on screen, or after a second if the window cannot draw. */
    async show(status: StartupStatus) {
      last = status;
      const timeout = new Promise<void>(resolve => setTimeout(resolve, 1000));
      await Promise.race([ready.then(() => push(status)), timeout]);
    },
    /** Goes away once whatever is behind it had time to paint. */
    close() {
      if (closing) return;
      closing = true;
      const destroy = () => { if (alive()) window.destroy(); };
      if (!shownAt) return destroy();
      setTimeout(destroy, Math.max(150, MIN_VISIBLE_MS - (Date.now() - shownAt)));
    }
  };
}
