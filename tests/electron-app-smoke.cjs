// Run after npm run build. Uses a temporary Electron profile.
const fs = require('node:fs');
const path = require('node:path');

if (!process.versions.electron) {
  const { spawnSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(process.cwd(), '.app-smoke-'));
  try {
    const flags = process.env.HYPE_TEST_NO_SANDBOX === '1' ? ['--no-sandbox', '--disable-gpu'] : [];
    const result = spawnSync(require('electron'), [...flags, __filename], {
      env: { ...process.env, HYPE_SMOKE_DIR: dir, NODE_ENV: 'production' },
      stdio: 'inherit', timeout: 60000
    });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
} else {
  const { app } = require('electron');
  app.setPath('userData', process.env.HYPE_SMOKE_DIR);
  app.setAppPath(process.cwd());
  const timeout = setTimeout(() => { console.error('App smoke test timed out'); app.exit(1); }, 45000);
  app.on('browser-window-created', (_event, window) => {
    window.webContents.on('did-finish-load', async () => {
      if (!window.webContents.getURL().includes('/renderer/index.html')) return;
      try {
        const run = code => window.webContents.executeJavaScript(code);
        const wait = () => new Promise(resolve => setTimeout(resolve, 500));
        await wait();
        await run(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Skip and record as a guest'))?.click()`);
        for (let i = 0; i < 10 && !(await run(`!!document.querySelector('nav[aria-label="Main"]')`)); i++) await wait();
        for (const label of ['Settings', 'Recorder', 'Library', 'Live', 'HypeReel']) {
          const clicked = await run(`(() => { const b = document.querySelector('nav[aria-label="Main"] button[title="${label}"]'); if (!b) return false; b.click(); return true; })()`);
          if (!clicked) throw new Error('Navigation button missing: ' + label);
          await wait();
          const active = await run(`!!document.querySelector('nav[aria-label="Main"] button[title="${label}"][aria-current="page"]')`);
          if (!active) throw new Error('Navigation failed: ' + label);
          console.log('PASS app navigation', label);
        }
        clearTimeout(timeout);
        app.exit(0);
      } catch (error) {
        console.error(error);
        clearTimeout(timeout);
        app.exit(1);
      }
    });
  });
  require(path.join(process.cwd(), 'out/main/index.js'));
}
