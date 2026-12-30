import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { handOverToInstaller, INSTALLER_READY_FILE } from '../src/main/updateHandover.ts';

async function handOver(options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hd-update-'));
  const signal = path.join(dir, INSTALLER_READY_FILE);
  try {
    const result = await handOverToInstaller({
      installerPath: path.join(dir, 'HypeDrop-Setup.exe'), startInstaller: () => true, failed: () => false,
      timeoutMs: 300, pollMs: 5, ...options.make?.(signal)
    });
    return { result, left: fs.existsSync(signal) };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('waits for the installer window before the app may close', async () => {
  let waited = 0;
  const done = await handOver({ make: signal => ({ startInstaller() {
    const started = Date.now();
    setTimeout(() => { waited = Date.now() - started; fs.writeFileSync(signal, ''); }, 60);
    return true;
  } }) });
  assert.deepEqual(done, { result: 'ready', left: false });
  assert.ok(waited >= 50);
});

test('a signal left by an earlier update does not count', async () => {
  assert.equal((await handOver({ make: signal => { fs.writeFileSync(signal, ''); return {}; } })).result, 'timeout');
});

test('an installer that cannot start is reported', async () => {
  assert.equal((await handOver({ make: () => ({ startInstaller: () => false }) })).result, 'failed');
  assert.equal((await handOver({ make: () => ({ failed: () => true }) })).result, 'failed');
});

test('the installer script and the app agree', () => {
  const script = fs.readFileSync(new URL('../build/installer.nsh', import.meta.url), 'utf8');
  const page = fs.readFileSync(new URL('../src/main/splash.html', import.meta.url), 'utf8');
  assert.ok(script.includes(INSTALLER_READY_FILE));
  assert.doesNotMatch(script, /powershell|onInstSuccess/i, 'the installer must not start the app a second time');
  const [, left, top, width, height] = page.match(/#bar \{[^}]*left: (\d+)px; top: (\d+)px; width: (\d+)px; height: (\d+)px/);
  const used = [...script.matchAll(/updatePixels \$\d (\d+)/g)].map(match => match[1]);
  assert.deepEqual(used.slice(-4), [left, top, width, height], 'the bar must stay in the same place');
});
