import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { handOverToInstaller, HANDOVER_FILE } from '../src/main/updateHandover.ts';

async function handOver(make = () => ({})) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hd-update-'));
  const file = path.join(dir, HANDOVER_FILE);
  // What the installer does: create the file, or learn that it exists.
  const claim = () => { try { fs.writeFileSync(file, '', { flag: 'wx' }); return true; } catch { return false; } };
  try {
    const result = await handOverToInstaller({
      installerPath: path.join(dir, 'Bragbolt-Setup.exe'), startInstaller: () => true, failed: () => false,
      timeoutMs: 200, pollMs: 5, ...make(claim)
    });
    return { result, lateInstallerContinues: claim() };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('the app closes only after the installer window is there', async () => {
  let waited = 0;
  const { result } = await handOver(claim => ({ startInstaller() {
    const started = Date.now();
    setTimeout(() => { waited = Date.now() - started; claim(); }, 60);
    return true;
  } }));
  assert.equal(result, 'ready');
  assert.ok(waited >= 50);
});

test('a silent installer never closes the app, and quits if it turns up later', async () => {
  assert.deepEqual(await handOver(), { result: 'cancelled', lateInstallerContinues: false });
});

test('an installer that fails to start is called off too', async () => {
  assert.equal((await handOver(() => ({ startInstaller: () => false }))).result, 'cancelled');
  assert.deepEqual(await handOver(() => ({ failed: () => true })), { result: 'cancelled', lateInstallerContinues: false });
});

test('an installer that is ready at the very last moment wins', async () => {
  // Claims between the last look and the app calling it off.
  const { result } = await handOver(claim => ({ failed: () => { claim(); return true; } }));
  assert.equal(result, 'ready');
});

test('a file left by an earlier update decides nothing', async () => {
  const late = await handOver(claim => { claim(); return {}; });
  assert.deepEqual(late, { result: 'cancelled', lateInstallerContinues: false });
});

test('the app closes for an update on ready alone', () => {
  const main = fs.readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8');
  const body = main.slice(main.indexOf('const replaceApp'), main.indexOf("autoUpdater.on('checking-for-update'"));
  assert.equal(body.match(/app\.exit\(/g).length, 1);
  assert.match(body, /if \(result === 'ready'\) \{\s*prepareForQuit\(\);\s*return app\.exit\(0\);/);
});

test('the installer script and the app agree', () => {
  const script = fs.readFileSync(new URL('../build/installer.nsh', import.meta.url), 'utf8');
  const page = fs.readFileSync(new URL('../src/main/splash.html', import.meta.url), 'utf8');
  assert.ok(script.includes(HANDOVER_FILE));
  assert.doesNotMatch(script, /powershell|onInstSuccess/i, 'the installer must not start the app a second time');
  const [, left, top, width, height] = page.match(/#bar \{[^}]*left: (\d+)px; top: (\d+)px; width: (\d+)px; height: (\d+)px/);
  const used = [...script.matchAll(/updatePixels \$\d (\d+)/g)].map(match => match[1]);
  assert.deepEqual(used.slice(-4), [left, top, width, height], 'the bar must stay in the same place');
});


test('an all-users update claims handover only after UAC elevation', () => {
  const script = fs.readFileSync(new URL('../build/installer.nsh', import.meta.url), 'utf8');
  const init = script.slice(script.indexOf('!macro customInit'), script.indexOf('!macro customInstallMode'));
  assert.match(init, /\$\{if\}\s+\$\{UAC_IsInnerInstance\}[\s\S]*?Call claimHandover/);
  assert.doesNotMatch(init, /\$\{ifNot\}\s+\$\{UAC_IsInnerInstance\}[\s\S]*?Call claimHandover/);
});
