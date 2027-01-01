import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { registerLocalMediaScheme, handleLocalMedia } from '../src/main/localMedia';
import { registerClipUtilsIpc } from '../src/main/clipUtilsIpc';
import { fileUrl } from '../src/renderer/src/lib/fileUrl';

const dir = process.env.BRAGBOLT_MEDIA_TEST_DIR!;
app.setPath('userData', path.join(dir, 'user-data'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
registerLocalMediaScheme();
const library = ['sample.mp4', 'sample.webm'].map(name => ({ filePath: path.join(dir, name) }));

async function checkVideo(window: BrowserWindow, file: string, portrait = false) {
  const result = await window.webContents.executeJavaScript(`new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.muted = true;
    video.src = ${JSON.stringify(fileUrl(file))};
    document.body.appendChild(video);
    const timer = setTimeout(() => reject(new Error('Video timed out: ' + video.src)), 15000);
    video.onerror = () => { clearTimeout(timer); reject(new Error('Video error ' + video.error?.code + ': ' + video.src)); };
    video.onloadeddata = async () => {
      try {
        await video.play();
        video.currentTime = Math.min(0.2, video.duration / 2);
        video.onseeked = () => {
          clearTimeout(timer);
          const result = { width: video.videoWidth, height: video.videoHeight };
          video.pause();
          video.remove();
          resolve(result);
        };
      } catch (error) { clearTimeout(timer); reject(error); }
    };
  })`);
  if (!result.width || !result.height || (portrait && result.height <= result.width)) {
    throw new Error('Unexpected video dimensions: ' + JSON.stringify(result));
  }
  return result;
}

app.whenReady().then(async () => {
  handleLocalMedia(() => library);
  registerClipUtilsIpc();
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<!doctype html><html><body></body></html>');
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No test server address');
  const window = new BrowserWindow({
    show: false,
    webPreferences: { preload: path.join(dir, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, webSecurity: true, backgroundThrottling: false }
  });
  try {
    for (const origin of [path.join(dir, 'index.html'), `http://127.0.0.1:${address.port}`]) {
      if (origin.startsWith('http:')) await window.loadURL(origin);
      else await window.loadFile(origin);
      for (const entry of library.slice(0, 2)) {
        console.log('PASS playback and seek', origin, path.basename(entry.filePath), await checkVideo(window, entry.filePath));
      }
    }
    for (const mode of ['center', 'blur'] as const) {
      const input = path.join(dir, mode + '.webm');
      fs.copyFileSync(path.join(dir, 'sample.webm'), input);
      const output = await window.webContents.executeJavaScript(
        `window.testApi.trim(${JSON.stringify({ inputPath: input, startSec: 0, endSec: 0.5, mode })})`
      );
      if (!output.ok || !fs.statSync(output.outputPath).size) throw new Error('BoltCut failed');
      library.push({ filePath: output.outputPath });
      console.log('PASS BoltCut 9:16 and local portrait playback', mode, await checkVideo(window, output.outputPath, true));
    }
    const denied = await window.webContents.executeJavaScript(
      `fetch(${JSON.stringify(fileUrl(path.join(dir, 'index.html')))}).then(r => r.status)`
    );
    if (denied !== 403) throw new Error('Non-library media was not denied: ' + denied);
    console.log('PASS library access restriction');
    server.close();
    window.destroy();
    app.exit(0);
  } catch (error) {
    console.error(error);
    server.close();
    window.destroy();
    app.exit(1);
  }
}).catch(error => { console.error(error); app.exit(1); });
