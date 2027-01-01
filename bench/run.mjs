import { spawnSync, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statfsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { buildBenchmark, root } from './build.mjs';
import { HELP, parseOptions } from './options.mjs';

const stop = message => { console.error(message); process.exit(1); };
const command = (program, args) => { try { return execFileSync(program, args, { cwd: root, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };

if (process.platform !== 'win32') stop('This benchmark measures Windows recording, so it only runs on Windows.');
// Documents is often moved to OneDrive or another drive.
const documents = command('powershell.exe', ['-NoProfile', '-Command', "[Console]::OutputEncoding=[Text.Encoding]::UTF8; [Environment]::GetFolderPath('MyDocuments')"]) || join(homedir(), 'Documents');
let options;
try { options = parseOptions(process.argv.slice(2), documents); } catch (error) { stop(`${error.message}\n\n${HELP}`); }
if (options.help) { console.log(HELP); process.exit(0); }
if (options.prototype && !existsSync(options.prototype)) stop(`The prototype is not at ${options.prototype}`);
if (options.presentmon && !existsSync(options.presentmon)) stop(`PresentMon is not at ${options.presentmon}`);

const PREFIX = '.bench-';
for (const name of readdirSync(root)) if (name.startsWith(PREFIX)) rmSync(join(root, name), { recursive: true, force: true });
const disk = statfsSync(root);
if (disk.bavail * disk.bsize < 4e9) stop('The benchmark needs 4 GB of free space for its temporary recordings.');

const dir = mkdtempSync(join(root, PREFIX));
let code = 1;
try {
  const entry = await buildBenchmark(dir);
  const temp = join(dir, 'temp');
  mkdirSync(temp);
  const job = {
    dir, entry, options,
    version: JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version,
    commit: command('git', ['rev-parse', '--short', 'HEAD']) || 'unknown commit',
    sourceChanged: !!command('git', ['status', '--porcelain', '--untracked-files=no', '--', 'src'])
  };
  console.log(`Close HypeDrop and other programs first, and do not use the computer until it is done.\nTemporary recordings are deleted at the end.\n`);
  const electron = createRequire(import.meta.url)('electron');
  const result = spawnSync(electron, [entry], {
    // The app writes raw recordings to the temp folder. Giving it this one keeps them together.
    env: { ...process.env, HYPE_BENCH_JOB: JSON.stringify(job), TEMP: temp, TMP: temp }, stdio: 'inherit'
  });
  if (result.error) throw result.error;
  code = result.status ?? 1;
} catch (error) {
  console.error(error);
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 });
}
process.exitCode = code;
