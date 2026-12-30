// Draws the installer's update window from src/main/splash.html, once for each Windows display scale.
// Run from the project folder: npx electron build/generate-update-artwork.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const WIDTH = 640, HEIGHT = 400;
app.on('window-all-closed', () => {}); // one window per scale
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '1');

/** A 24-bit bitmap, the only picture format the installer can show without extra plugins. */
function bitmap(bgra, width, height) {
  const row = Math.ceil(width * 3 / 4) * 4;
  const file = Buffer.alloc(54 + row * height);
  file.write('BM');
  file.writeUInt32LE(file.length, 2);
  file.writeUInt32LE(54, 10);
  file.writeUInt32LE(40, 14);
  file.writeInt32LE(width, 18);
  file.writeInt32LE(height, 22);
  file.writeUInt16LE(1, 26);
  file.writeUInt16LE(24, 28);
  file.writeUInt32LE(row * height, 34);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    bgra.copy(file, 54 + (height - 1 - y) * row + x * 3, (y * width + x) * 4, (y * width + x) * 4 + 3);
  }
  return file;
}

app.whenReady().then(async () => {
  for (const percent of [100, 125, 150, 175, 200]) {
    const width = WIDTH * percent / 100, height = HEIGHT * percent / 100;
    const window = new BrowserWindow({ width, height, useContentSize: true, show: false, frame: false, webPreferences: { offscreen: true } });
    await window.loadFile(path.join(__dirname, '../src/main/splash.html'), { hash: 'installing' });
    window.webContents.setZoomFactor(percent / 100);
    await window.webContents.executeJavaScript('document.fonts.ready.then(() => 1)');
    await new Promise(resolve => setTimeout(resolve, 600));
    const image = await window.webContents.capturePage();
    const size = image.getSize();
    if (size.width !== width || size.height !== height) throw new Error(`Drew ${size.width}x${size.height} instead of ${width}x${height}`);
    fs.writeFileSync(path.join(__dirname, `updateWindow-${percent}.bmp`), bitmap(image.toBitmap(), width, height));
    window.destroy();
  }
  app.quit();
}).catch(error => { console.error(error); app.exit(1); });
