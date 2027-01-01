import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { handOverToInstaller, HANDOVER_FILE, CANCELLED_FILE } from '../src/main/updateHandover.ts';

async function handOver(make = () => ({})) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hd-update-'));
  const file = path.join(dir, HANDOVER_FILE);
  // What the installer does: create the file, or learn that it exists.
  const claim = () => { if (fs.existsSync(path.join(dir, CANCELLED_FILE))) return false; try { fs.writeFileSync(file, '', { flag: 'wx' }); return true; } catch { return false; } };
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


test('an all-users update claims handover only with administrator privileges', () => {
  const script = fs.readFileSync(new URL('../build/installer.nsh', import.meta.url), 'utf8');
  const init = script.slice(script.indexOf('!macro customInit'), script.indexOf('!macro customInstallMode'));
  assert.match(init, /\$\{if\}\s+\$\{UAC_IsAdmin\}[\s\S]*?Call claimHandover[\s\S]*?Call waitForOldAppToExit/);
  assert.match(init, /UAC_RunElevated[\s\S]*?signalUpdateCancelled/);
  assert.doesNotMatch(init, /UAC_IsInnerInstance/);
});

test('UAC cancellation is signalled promptly and the lock is kept while waiting', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hd-update-'));
  try {
    const started = Date.now();
    const result = await handOverToInstaller({
      installerPath: path.join(dir, 'Bragbolt-Setup.exe'),
      startInstaller: () => { setTimeout(() => fs.writeFileSync(path.join(dir, CANCELLED_FILE), 'cancelled'), 30); return true; },
      failed: () => false, timeoutMs: 5000, pollMs: 5
    });
    assert.equal(result, 'cancelled');
    assert.ok(Date.now() - started < 1000);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const main = fs.readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8');
  const body = main.slice(main.indexOf('const replaceApp'), main.indexOf("autoUpdater.on('checking-for-update'"));
  assert.doesNotMatch(body, /releaseSingleInstanceLock|requestSingleInstanceLock/);
});

test('UAC return values are handled explicitly with bounded credential retry', () => {
  const script = fs.readFileSync(new URL('../build/installer.nsh', import.meta.url), 'utf8');
  assert.match(script, /\$R7 = 3[\s\S]*?\$R5 < 3[\s\S]*?Goto elevationRetry/);
  assert.match(script, /\$R6 = 1223[\s\S]*?uac-cancelled:1223/);
  assert.match(script, /\$R7 = 2[\s\S]*?Call claimHandover/);
  assert.match(script, /uac-elevation-failed/);
  assert.match(script, /uac-non-admin-credentials/);
});

test('handover claim failures wake the app instead of silently continuing', () => {
  const script = fs.readFileSync(new URL('../build/installer.nsh', import.meta.url), 'utf8');
  assert.match(script, /\$1 = 80 ; ERROR_FILE_EXISTS/);
  assert.match(script, /handover-claim-failed:\$1[\s\S]*?Call signalUpdateCancelled[\s\S]*?SetErrorLevel 1/);
  assert.match(script, /Function signalUpdateCancelled[\s\S]*?ifNot.*update-handover/);
});

test('all-users wait targets the initiating PID and never kills another user', () => {
  const script = fs.readFileSync(new URL('../build/installer.nsh', import.meta.url), 'utf8');
  assert.match(script, /update-owner-pid/);
  assert.match(script, /another Windows user/);
  assert.match(script, /Their process was not closed/);
});

test('installer failure after handover offers a recovery path', () => {
  const script = fs.readFileSync(new URL('../build/installer.nsh', import.meta.url), 'utf8');
  assert.match(script, /Function \.onInstFailed/);
  assert.match(script, /If files were already replaced, reinstall Bragbolt to recover/);
});


test('another-user check searches all sessions and both executable names', () => {
  const script = fs.readFileSync(new URL('../build/installer.nsh', import.meta.url), 'utf8');
  assert.match(script, /findProcessOfAnyUser "\$\{APP_EXECUTABLE_FILENAME\}"/);
  assert.match(script, /findProcessOfAnyUser "\$\{OLD_EXECUTABLE\}"/);
  const search = script.slice(script.indexOf('!macro findProcessOfAnyUser'));
  assert.doesNotMatch(search.slice(0, search.indexOf('!macroend')), /USERNAME/);
  // electron-builder leaves out customCheckAppRunning in the copy with administrator rights, so the check must be in customInit.
  const init = script.slice(script.indexOf('!macro customInit'), script.indexOf('!macroend', script.indexOf('!macro customInit')));
  assert.equal(init.match(/Call waitForOldAppToExit\s+Call stopForOtherUser/g)?.length, 2);
});

test('whenever an update stops, the version that is still installed opens again', () => {
  const script = fs.readFileSync(new URL('../build/installer.nsh', import.meta.url), 'utf8');
  const part = (from, to) => script.slice(script.indexOf(from), script.indexOf(to, script.indexOf(from)));
  for (const body of [part('Function .onInstFailed', 'FunctionEnd'), part('Function checkOldUninstaller', 'FunctionEnd'), part('Function stopForOtherUser', 'FunctionEnd')])
    assert.match(body, /Call reopenInstalledApp/);
  // Before 1.8.4 the program had another name and folder.
  assert.match(part('Function reopenInstalledApp', 'FunctionEnd'), /\$oldFolder\\\$\{OLD_EXECUTABLE\}/);
  // The app that was opened like this must not start the same update at once.
  assert.match(fs.readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8'), /!process\.argv\.includes\('--update-stopped'\)/);
  assert.match(script, /"--update-stopped"/);
});
