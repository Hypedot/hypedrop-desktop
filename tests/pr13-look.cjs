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
          if (label === 'Live') {
            await run(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'Go live')?.click()`);
            await wait();
            const press = text => run(`(() => { const b = Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim().toLowerCase() === '${text}'); b?.click(); return !!b; })()`);
            const pressed = await press('watch together');
            await wait();
            const form = await run(`(() => { const t = document.body.innerText; return { goLiveForm: /Quality/.test(t) && /Title/.test(t), whoCanWatch: /Who can watch/i.test(t), withPassword: /With password/i.test(t), passwordField: !!document.querySelector('input[aria-label="Stream password"]') }; })()`);
            form.pressed = pressed; console.log('LOOK', JSON.stringify(form));
            await press('go live');
            await wait();
            const originalSize = window.getSize();
            const wasMaximized = window.isMaximized();
            if (wasMaximized) window.unmaximize();
            for (const [width, height] of [[1280, 720], [960, 620]]) {
              window.setSize(width, height);
              await wait();
              if (width === 960) {
                const toolsVisible = await run(`(() => {
                  const tools = document.querySelector('.studio-compact-tools');
                  return !!tools && getComputedStyle(tools).display !== 'none';
                })()`);
                if (!toolsVisible) throw new Error('Compact Studio tools missing');
                for (const key of ['scenes', 'audio', 'chat']) {
                  await run(`document.querySelector('.studio-compact-tools button:nth-child(${['scenes', 'audio', 'chat'].indexOf(key) + 1})')?.click()`);
                  await wait();
                  const visible = await run(`(() => {
                    const panel = document.querySelector('[data-studio-column="${key}"]');
                    return !!panel && getComputedStyle(panel).display !== 'none';
                  })()`);
                  if (!visible) throw new Error('Compact Studio panel did not open: ' + key);
                }
                await run(`document.querySelector('.studio-compact-tools button[aria-pressed="true"]')?.click()`);
                await wait();
                console.log('PASS compact Studio panels');
              }
              for (const mode of ['16:9 Landscape', '9:16 Vertical', 'Side-by-Side']) {
                const selected = await run(`(() => { const b = Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === '${mode}'); if (!b) return false; b.click(); return true; })()`);
                if (!selected) throw new Error('Studio mode missing: ' + mode);
                await wait();
                const fits = await run(`(() => {
                  const viewport = document.querySelector('[data-page-viewport]');
                  const studio = document.querySelector('[data-studio-workspace]');
                  const dock = document.querySelector('[data-studio-dock]');
                  const canvases = [...document.querySelectorAll('[data-canvas]')];
                  if (!viewport || !studio || !dock || !canvases.length) return false;
                  const rect = dock.getBoundingClientRect();
                  return viewport.scrollHeight <= viewport.clientHeight + 1 &&
                    rect.bottom <= innerHeight + 1 && rect.right <= innerWidth + 1 &&
                    canvases.every(c => { const r = c.getBoundingClientRect(); return r.width > 20 && r.height > 20; }) &&
                    dock.querySelectorAll('[role="meter"]').length === 2;
                })()`);
                if (!fits) throw new Error('Studio does not fit ' + width + 'x' + height + ' in ' + mode);
                console.log('PASS Studio fit', width, height, mode);
              }
            }
            await run(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === '16:9 Landscape')?.click()`);
            window.setSize(...originalSize);
            if (wasMaximized) window.maximize();
            await wait();
          }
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
