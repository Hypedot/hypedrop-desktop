import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const dir = mkdtempSync(join(process.cwd(), '.media-check-'));
try {
  mkdirSync(join(dir, 'user-data'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><html><body></body></html>');
  writeFileSync(join(dir, 'preload.cjs'), `
    const { contextBridge, ipcRenderer } = require('electron');
    contextBridge.exposeInMainWorld('testApi', { trim: data => ipcRenderer.invoke('clip:boltcut', data) });
  `);
  const ffmpeg = require('ffmpeg-static');
  for (const [name, codec] of [['sample.mp4', 'libx264'], ['sample.webm', 'libvpx']]) {
    execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi',
      '-i', 'testsrc2=size=320x180:rate=10', '-t', '0.8', '-c:v', codec, '-pix_fmt', 'yuv420p', join(dir, name)]);
  }
  const entry = join(dir, 'main.cjs');
  await build({ entryPoints: ['tests/electron-media-main.ts'], outfile: entry, bundle: true,
    platform: 'node', format: 'cjs', packages: 'external' });
  const flags = process.env.BRAGBOLT_TEST_NO_SANDBOX === '1' ? ['--disable-gpu', '--no-sandbox'] : [];
  const result = spawnSync(require('electron'), ['--enable-logging', ...flags, entry], {
    env: { ...process.env, BRAGBOLT_MEDIA_TEST_DIR: dir }, stdio: 'inherit', timeout: 240000
  });
  console.log('Electron test exit', { status: result.status, signal: result.signal, error: result.error?.message });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exitCode = result.status || 1;
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
