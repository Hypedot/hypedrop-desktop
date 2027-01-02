// Windows only. Builds two versions, installs the older one and lets it update itself for real, while
// tests/windows-update-watch.ps1 records the screen. Fails if the screen was ever empty, if a console
// window appeared or if the app was started more than once.
// Version 1.8.3 and older were called HypeDrop, so the update also has to rename everything on the PC.
// It closes Bragbolt, clears its update cache and uninstalls it. That is why it refuses to run anywhere but on
// a GitHub-hosted runner or in Windows Sandbox, and there is no switch to override that. Needs `npm run build` first.
// Usage: node tests/windows-update.mjs [--old <project folder>] [--new <project folder>] [--out <folder>] [--all-users]
// With --all-users the app is in Program Files. Windows asks for permission then, so that update has no window of its own.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

if (process.platform !== 'win32') { console.log('Skipped: this test needs Windows.'); process.exit(0); }
const disposable = (process.env.GITHUB_ACTIONS === 'true' && process.env.RUNNER_ENVIRONMENT === 'github-hosted')
  || os.userInfo().username === 'WDAGUtilityAccount';
if (!disposable) {
  console.error('Refused: this test uninstalls Bragbolt. It only runs on a GitHub-hosted runner or in Windows Sandbox.');
  process.exit(2);
}
const option = (name, fallback) => { const at = process.argv.indexOf(`--${name}`); return path.resolve(at < 0 ? fallback : process.argv[at + 1]); };
const oldApp = option('old', '.'), newApp = option('new', '.'), out = option('out', 'dist/update-test');
const allUsers = process.argv.includes('--all-users'), scope = allUsers ? '/allusers' : '/currentuser', HIVE = allUsers ? 'HKLM' : 'HKCU';
const PORT = 8123, OLD = '9.0.0', NEW = '9.0.1';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const programs = allUsers ? process.env.ProgramFiles : path.join(process.env.LOCALAPPDATA, 'Programs');
const packageOf = project => JSON.parse(fs.readFileSync(path.join(project, 'package.json'), 'utf8'));
const names = project => { const { name, build } = packageOf(project); return { folder: name, exe: `${build.win.executableName || build.productName}.exe`, programs: build.productName }; };
const before = names(oldApp), after = names(newApp);
const caches = [before, after].map(({ folder }) => path.join(process.env.LOCALAPPDATA, `${folder}-updater`));
const dataOf = ({ folder }) => path.join(process.env.APPDATA, folder);
const close = exe => { try { execFileSync('taskkill', ['/f', '/im', exe], { stdio: 'ignore' }); } catch { /* it was not started */ } };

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
  "(Get-ItemProperty -ErrorAction SilentlyContinue '" + HIVE + ":\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' | Where-Object DisplayName -match '^(HypeDrop|Bragbolt)').DisplayVersion");

const alreadyThere = installedVersion();
if (alreadyThere) { console.error(`Refused: version ${alreadyThere} is installed here.`); process.exit(2); }

const setup = files => fs.readdirSync(files).find(name => /^(HypeDrop|Bragbolt)-Setup\.exe$/i.test(name));
const oldFiles = build(oldApp, OLD), newFiles = build(newApp, NEW);
fs.rmSync(out, { recursive: true, force: true });
for (const cache of caches) fs.rmSync(cache, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const server = http.createServer((request, response) => {
  const file = path.join(newFiles, path.basename(new URL(request.url, 'http://x').pathname));
  if (!fs.existsSync(file)) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Length': fs.statSync(file).size });
  fs.createReadStream(file).pipe(response);
});

// Version 1.7.5 and older sometimes crash during a first installation, hence the attempts.
for (let attempt = 1; !installedVersion(); attempt++) {
  try { execFileSync(path.join(oldFiles, setup(oldFiles)), ['/S', scope]); } catch (error) {
    console.log(`The installer crashed (${error.status.toString(16)})`);
    if (oldApp === newApp && attempt === 1) process.exitCode = 1;
    if (attempt > 15) throw error;
  }
}
const appDir = fs.readdirSync(programs).map(name => path.join(programs, name)).find(dir => fs.existsSync(path.join(dir, before.exe)));
console.log('Installed', installedVersion(), 'in', path.basename(appDir));
await wait(5000);

// An installer that turns up after the app called the update off must leave the running app alone.
const lateProblems = [];
if (oldApp === newApp && !allUsers) {
  const late = path.join(out, 'late');
  fs.mkdirSync(late);
  fs.copyFileSync(path.join(newFiles, setup(newFiles)), path.join(late, setup(newFiles)));
  fs.writeFileSync(path.join(late, HANDOVER_FILE), 'cancelled');
  const running = spawn(path.join(appDir, before.exe), [], { detached: true, stdio: 'ignore' });
  await wait(6000);
  const result = spawnSync(path.join(late, setup(newFiles)), ['--updated', '--force-run'], { timeout: 60000 });
  if (result.status !== 0) lateProblems.push(`A late installer ended with ${result.status}`);
  if (running.exitCode !== null || running.signalCode !== null) lateProblems.push('A late installer closed the running app');
  if (installedVersion() !== OLD) lateProblems.push('A late installer replaced the app');
  console.log('Late installer:', lateProblems.length ? 'FAILED' : 'left the running app alone');
}
close(before.exe);
await wait(1500);
// What a player would miss: clips, settings, and the shortcuts to start the app with.
const data = dataOf(before);
const clip = { id: '1', title: 'Keep me', filePath: path.join(data, 'clips', 'mine.mp4'), durationSec: 5, createdAt: '2027-01-01T00:00:00.000Z' };
const settings = before.folder === 'hypedrop-desktop' ? 'hypedrop-settings.json' : 'bragbolt-settings.json';
const kept = { 'clips/library.json': JSON.stringify([clip]), 'clips/mine.mp4': 'video', 'keep-me.txt': 'mine', [settings]: '{"keepMe":"yes"}' };
for (const [name, text] of Object.entries(kept)) {
  fs.mkdirSync(path.dirname(path.join(data, name)), { recursive: true });
  fs.writeFileSync(path.join(data, name), text);
}
const shortcuts = () => powershell('-Command', "$s=New-Object -ComObject WScript.Shell; foreach($d in 'Desktop','Programs','CommonDesktopDirectory','CommonPrograms' | ForEach-Object { [Environment]::GetFolderPath($_) }){ Get-ChildItem $d -Filter *.lnk | Where-Object BaseName -match '^(HypeDrop|Bragbolt)' | ForEach-Object { $_.BaseName + '>' + (Test-Path $s.CreateShortcut($_.FullName).TargetPath) } }").split(/\r?\n/).filter(Boolean);
console.log('Shortcuts before:', shortcuts().join(', '));
// Only now, or the first start would already update itself.
server.listen(PORT, '127.0.0.1');

const stop = path.join(out, 'stop'), log = path.join(out, 'watch.tsv');
const watcher = spawn('powershell.exe', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', 'tests/windows-update-watch.ps1', '-Out', out, '-StopFile', stop], { stdio: 'inherit' });
while (!fs.existsSync(log)) await wait(100);
await wait(1000);
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
spawn(path.join(appDir, before.exe), [], { detached: true, stdio: 'ignore', env }).unref();

const read = () => fs.readFileSync(log, 'utf8').trim().split(/\r?\n/).map(line => line.split('\t'));
const isMain = ([, , , size]) => Number(size?.split('x')[0]) > 900;
let finished = false;
for (const end = Date.now() + 240000; Date.now() < end && !finished; await wait(500)) {
  const lines = read();
  const installer = lines.findLastIndex(line => line[1] === 'process' && /^(HypeDrop|Bragbolt)-Setup/i.test(line[2]));
  finished = installer >= 0 && lines.slice(installer).some(line => line[1] === 'open' && line[2] === after.exe && isMain(line));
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
const starts = lines.slice(installerAt).filter(line => line[1] === 'process' && line[2] === after.exe && line[3] !== `from ${after.exe}`);
if (starts.length !== 1) problems.push(`The new version was started ${starts.length} times`);
if (lines.slice(installerAt).some(line => line[1] === 'process' && line[2] === 'powershell.exe' && ![before.exe, after.exe].some(exe => line[3].includes(exe)))) problems.push('The installer ran PowerShell');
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
if (gaps && !allUsers) problems.push(`The screen was empty ${gaps} times, up to ${longest} ms`);
if (places.size > 1 && !allUsers) problems.push(`The window jumped between ${[...places].join(' and ')}`);

const links = shortcuts(), product = packageOf(newApp).build.productName;
console.log('Shortcuts after:', links.join(', '));
if (links.length !== 2 || links.some(link => link !== `${product}>True`)) problems.push(`The shortcuts are ${links.join(', ') || 'gone'}`);
const newData = dataOf(after), readNew = name => { try { return fs.readFileSync(path.join(newData, name), 'utf8'); } catch { return ''; } };
for (const name of ['clips/mine.mp4', 'keep-me.txt']) if (readNew(name) !== kept[name]) problems.push(`${name} did not survive the update`);
if (!readNew('bragbolt-settings.json').includes('"keepMe"')) problems.push('The settings did not survive the update');
const listed = JSON.parse(readNew('clips/library.json') || '[]').find(item => item.title === 'Keep me');
if (!listed) problems.push('The clip is gone from the list');
else if (path.dirname(listed.filePath).toLowerCase() !== path.join(newData, 'clips').toLowerCase() || !fs.existsSync(listed.filePath)) problems.push(`The clip points to ${listed.filePath}`);

// One app, in one folder, and nothing on the PC that still has the old name.
const entries = powershell('-Command', "Get-ItemProperty -ErrorAction SilentlyContinue 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' | Where-Object DisplayName -match '^(HypeDrop|Bragbolt)' | ForEach-Object { $_.DisplayName + '>' + $_.UninstallString }; exit 0").split(/\r?\n/).filter(Boolean);
console.log('Installed apps:', entries.join(', '));
if (entries.length !== 1) problems.push(`Windows lists ${entries.length} apps`);
const newDir = path.join(programs, after.programs);
if (!fs.existsSync(path.join(newDir, after.exe))) problems.push(`${after.exe} is not in ${newDir}`);
const leftovers = [programs, process.env.APPDATA, newDir, newData].filter(dir => fs.existsSync(dir))
  .flatMap(dir => fs.readdirSync(dir).filter(name => /hypedrop/i.test(name)).map(name => { const left = path.join(dir, name); return fs.statSync(left).isDirectory() ? `${left} (${fs.readdirSync(left).join(', ') || 'empty'})` : left; }));
if (leftovers.length || /hypedrop/i.test(entries.join())) problems.push(`The old name is still at ${[...leftovers, ...entries].join(', ')}`);
close(after.exe);
await wait(1500);
const uninstaller = path.join(newDir, `Uninstall ${after.exe}`);
if (fs.existsSync(uninstaller)) execFileSync(uninstaller, ['/S', scope, `_?=${newDir}`]);
else problems.push(`Cleanup uninstaller is missing: ${uninstaller}`);
console.log(problems.length ? `FAILED\n- ${problems.join('\n- ')}` : `PASSED: the update ${allUsers ? 'for all users kept everything' : 'was seamless'}`);
process.exit(problems.length ? 1 : process.exitCode);
