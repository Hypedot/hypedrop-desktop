// Windows only. Builds two versions, installs the older one and lets it update itself for real, while
// tests/windows-update-watch.ps1 records the screen. Fails if the screen was ever empty, if a console
// window appeared or if the app was started more than once.
// The program file is still called HypeDrop.exe, see tests/brand.test.mjs.
// It closes Bragbolt, clears its update cache and uninstalls it. That is why it refuses to run anywhere but on
// a GitHub-hosted runner or in Windows Sandbox, and there is no switch to override that. Needs `npm run build` first.
// Usage: node tests/windows-update.mjs [--old <project folder>] [--new <project folder>] [--out <folder>]
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

if (process.platform !== 'win32') { console.log('Skipped: this test needs Windows.'); process.exit(0); }
const disposable = (process.env.GITHUB_ACTIONS === 'true' && process.env.RUNNER_ENVIRONMENT === 'github-hosted')
  || os.userInfo().username === 'WDAGUtilityAccount';
if (!disposable) {
  console.error('Refused: this test uninstalls HypeDrop. It only runs on a GitHub-hosted runner or in Windows Sandbox.');
  process.exit(2);
}
const option = (name, fallback) => { const at = process.argv.indexOf(`--${name}`); return path.resolve(at < 0 ? fallback : process.argv[at + 1]); };
const oldApp = option('old', '.'), newApp = option('new', '.'), out = option('out', 'dist/update-test');
const PORT = 8123, OLD = '9.0.0', NEW = '9.0.1';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const programs = path.join(process.env.LOCALAPPDATA, 'Programs');
const cache = path.join(process.env.LOCALAPPDATA, 'hypedrop-desktop-updater');

function build(project, version) {
  const target = path.join(project, 'dist', `test-${version}`);
  if (!fs.existsSync(path.join(target, 'latest.yml'))) {
    const { build: config } = JSON.parse(fs.readFileSync(path.join(project, 'package.json'), 'utf8'));
    const file = path.join(project, `.update-test-${version}.json`);
    fs.writeFileSync(file, JSON.stringify({
      ...config, compression: 'store', npmRebuild: false, extraMetadata: { version }, directories: { output: target },
      publish: { provider: 'generic', url: `http://127.0.0.1:${PORT}` }
    }));
    try {
      execFileSync(process.execPath, [path.join(project, 'node_modules/electron-builder/cli.js'), '--win', 'nsis', '--x64', '--publish', 'never', '--config', file],
        { cwd: project, stdio: 'pipe', maxBuffer: 1e8 });
    } catch (error) {
      throw new Error(`Building ${version} failed\n${String(error.stdout).slice(-4000)}`);
    } finally { fs.rmSync(file, { force: true }); }
  }
  return target;
}

const HANDOVER_FILE = 'update-handover';
const powershell = (...args) => execFileSync('powershell.exe', ['-NoProfile', ...args], { encoding: 'utf8' }).trim();
const installedVersion = () => powershell('-Command',
  "(Get-ItemProperty -ErrorAction SilentlyContinue 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' | Where-Object DisplayName -match '^(HypeDrop|Bragbolt)').DisplayVersion");

const alreadyThere = installedVersion();
if (alreadyThere) { console.error(`Refused: HypeDrop ${alreadyThere} is installed here.`); process.exit(2); }

const setup = files => fs.readdirSync(files).find(name => /^(HypeDrop|Bragbolt)-Setup\.exe$/i.test(name));
const oldFiles = build(oldApp, OLD), newFiles = build(newApp, NEW);
fs.rmSync(out, { recursive: true, force: true });
fs.rmSync(cache, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const server = http.createServer((request, response) => {
  const file = path.join(newFiles, path.basename(new URL(request.url, 'http://x').pathname));
  if (!fs.existsSync(file)) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Length': fs.statSync(file).size });
  fs.createReadStream(file).pipe(response);
});

// Version 1.7.5 and older sometimes crash during a first installation, hence the attempts.
for (let attempt = 1; !installedVersion(); attempt++) {
  try { execFileSync(path.join(oldFiles, setup(oldFiles)), ['/S']); } catch (error) {
    console.log(`The installer crashed (${error.status.toString(16)})`);
    if (oldApp === newApp && attempt === 1) process.exitCode = 1;
    if (attempt > 15) throw error;
  }
}
const appDir = fs.readdirSync(programs).map(name => path.join(programs, name)).find(dir => fs.existsSync(path.join(dir, 'HypeDrop.exe')));
console.log('Installed', installedVersion(), 'in', path.basename(appDir));
await wait(5000);

// An installer that turns up after the app called the update off must leave the running app alone.
const lateProblems = [];
if (oldApp === newApp) {
  const late = path.join(out, 'late');
  fs.mkdirSync(late);
  fs.copyFileSync(path.join(newFiles, setup(newFiles)), path.join(late, setup(newFiles)));
  fs.writeFileSync(path.join(late, HANDOVER_FILE), 'cancelled');
  const running = spawn(path.join(appDir, 'HypeDrop.exe'), [], { detached: true, stdio: 'ignore' });
  await wait(6000);
  const result = spawnSync(path.join(late, setup(newFiles)), ['--updated', '--force-run'], { timeout: 60000 });
  if (result.status !== 0) lateProblems.push(`A late installer ended with ${result.status}`);
  if (running.exitCode !== null || running.signalCode !== null) lateProblems.push('A late installer closed the running app');
  if (installedVersion() !== OLD) lateProblems.push('A late installer replaced the app');
  console.log('Late installer:', lateProblems.length ? 'FAILED' : 'left the running app alone');
}
try { execFileSync('taskkill', ['/f', '/im', 'HypeDrop.exe'], { stdio: 'ignore' }); } catch { /* it was not started */ }
await wait(1500);
// What a player would miss: clips, settings, and the shortcuts to start the app with.
const data = path.join(process.env.APPDATA, 'hypedrop-desktop');
const kept = { 'clips/library.json': '[{"id":"1","title":"Keep me","filePath":"C:\\\\none.mp4","durationSec":5,"createdAt":"2027-01-01T00:00:00.000Z"}]', 'keep-me.txt': 'mine' };
for (const [name, text] of Object.entries(kept)) {
  fs.mkdirSync(path.dirname(path.join(data, name)), { recursive: true });
  fs.writeFileSync(path.join(data, name), text);
}
const shortcuts = () => powershell('-Command', "$s=New-Object -ComObject WScript.Shell; foreach($d in [Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs')){ Get-ChildItem $d -Filter *.lnk | Where-Object BaseName -match '^(HypeDrop|Bragbolt)' | ForEach-Object { $_.BaseName + '>' + (Test-Path $s.CreateShortcut($_.FullName).TargetPath) } }").split(/\r?\n/).filter(Boolean);
console.log('Shortcuts before:', shortcuts().join(', '));
// Only now, or the first start would already update itself.
server.listen(PORT, '127.0.0.1');

const stop = path.join(out, 'stop'), log = path.join(out, 'watch.tsv');
const watcher = spawn('powershell.exe', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', 'tests/windows-update-watch.ps1', '-Out', out, '-StopFile', stop], { stdio: 'inherit' });
while (!fs.existsSync(log)) await wait(100);
await wait(1000);
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
spawn(path.join(appDir, 'HypeDrop.exe'), [], { detached: true, stdio: 'ignore', env }).unref();

const read = () => fs.readFileSync(log, 'utf8').trim().split(/\r?\n/).map(line => line.split('\t'));
const isMain = ([, , , size]) => Number(size?.split('x')[0]) > 900;
let finished = false;
for (const end = Date.now() + 240000; Date.now() < end && !finished; await wait(500)) {
  const lines = read();
  const installer = lines.findLastIndex(line => line[1] === 'process' && /^(HypeDrop|Bragbolt)-Setup/i.test(line[2]));
  finished = installer >= 0 && lines.slice(installer).some(line => line[1] === 'open' && line[2] === 'HypeDrop.exe' && isMain(line));
}
await wait(8000);
fs.writeFileSync(stop, '');
await new Promise(resolve => watcher.on('exit', resolve));
server.close();

const lines = read(), problems = [...lateProblems];
console.log(lines.map(line => line.join('  ')).join('\n'));
const version = installedVersion();
if (!finished) problems.push('The new version never showed its main window');
if (version !== NEW) problems.push(`Version ${version} is installed instead of ${NEW}`);
const installerAt = lines.findIndex(line => line[1] === 'process' && /^(HypeDrop|Bragbolt)-Setup/i.test(line[2]));
const starts = lines.slice(installerAt).filter(line => line[1] === 'process' && line[2] === 'HypeDrop.exe' && line[3] !== 'from HypeDrop.exe');
if (starts.length !== 1) problems.push(`The new version was started ${starts.length} times`);
if (lines.slice(installerAt).some(line => line[1] === 'process' && line[2] === 'powershell.exe' && !/HypeDrop\.exe/.test(line[3]))) problems.push('The installer ran PowerShell');
const consoles = lines.slice(installerAt).filter(line => line[1] === 'open' && /^(powershell|cmd|conhost|WindowsTerminal|OpenConsole)/i.test(line[2]));
if (consoles.length) problems.push(`A console window appeared: ${consoles.map(line => line[2]).join(', ')}`);

// From the first moment the startup window covers its place, that place may never be empty again.
const cover = lines.filter(line => line[1] === 'backdrop').map(line => [Number(line[0]), Number(line[2])]);
const first = cover.findIndex(([, percent]) => percent < 5);
let empty = 0, longest = 0, gaps = 0;
for (let i = Math.max(first, 0); i < cover.length; i++) {
  if (cover[i][1] < 50) continue;
  const length = (cover[i + 1]?.[0] ?? Number(lines.at(-1)[0])) - cover[i][0];
  if (cover[i - 1]?.[1] < 50) gaps++;
  empty += length;
  longest = Math.max(longest, length);
}
const places = new Set(lines.filter(line => ['open', 'change'].includes(line[1]) && /^(HypeDrop|Bragbolt)/i.test(line[2]) && !isMain(line)).map(line => line[3]));
console.log(`Empty screen: ${gaps} times, ${empty} ms in total, longest ${longest} ms. Startup window places: ${[...places].join(', ')}`);
if (first < 0) problems.push('The startup window was never seen');
if (gaps) problems.push(`The screen was empty ${gaps} times, up to ${longest} ms`);
if (places.size > 1) problems.push(`The window jumped between ${[...places].join(' and ')}`);

const links = shortcuts(), product = JSON.parse(fs.readFileSync(path.join(newApp, 'package.json'), 'utf8')).build.productName;
console.log('Shortcuts after:', links.join(', '));
if (links.length !== 2 || links.some(link => link !== `${product}>True`)) problems.push(`The shortcuts are ${links.join(', ') || 'gone'}`);
for (const [name, text] of Object.entries(kept)) {
  const now = fs.existsSync(path.join(data, name)) ? fs.readFileSync(path.join(data, name), 'utf8') : '';
  if (name.endsWith('.json') ? !now.includes('Keep me') : now !== text) problems.push(`${name} did not survive the update`);
}
try { execFileSync('taskkill', ['/f', '/im', 'HypeDrop.exe'], { stdio: 'ignore' }); } catch { /* already closed */ }
await wait(1500);
execFileSync(path.join(appDir, 'Uninstall HypeDrop.exe'), ['/S', '/currentuser', `_?=${appDir}`]);
console.log(problems.length ? `FAILED\n- ${problems.join('\n- ')}` : 'PASSED: the update was seamless');
process.exit(problems.length ? 1 : process.exitCode);
