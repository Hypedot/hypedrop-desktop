// Draws every fixed picture of the Bragbolt brand from src/renderer/src/brand/outlines.ts: the app icon, the
// startup window's name, the ready card's B, and the installer's pictures.
// Run from the project folder after changing the outlines or the startup window: npx electron scripts/generate-brand.cjs
const { app, BrowserWindow } = require('electron');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const at = (...parts) => path.join(ROOT, ...parts);
app.on('window-all-closed', () => {});
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '1');

function loadOutlines() {
  const { outputFiles } = require('esbuild').buildSync({ entryPoints: [at('src/renderer/src/brand/outlines.ts')], bundle: true, format: 'cjs', write: false });
  const module = { exports: {} };
  new Function('module', 'exports', outputFiles[0].text)(module, module.exports);
  return module.exports;
}

function fill(file, open, close, content) {
  const text = fs.readFileSync(file, 'utf8');
  const from = text.indexOf(open) + open.length, to = text.indexOf(close);
  if (from < open.length || to < from) throw new Error(`No place for the brand in ${file}`);
  fs.writeFileSync(file, text.slice(0, from) + content + text.slice(to));
}

async function draw(html, width, height) {
  const window = new BrowserWindow({ width, height, useContentSize: true, show: false, frame: false, transparent: true, webPreferences: { offscreen: true } });
  await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`<style>*{box-sizing:border-box;animation:none!important}html,body{margin:0;overflow:hidden;background:transparent}svg{display:block;overflow:visible}</style>${html}`)}`);
  await new Promise(resolve => setTimeout(resolve, 350));
  const image = await window.webContents.capturePage();
  window.destroy();
  const size = image.getSize();
  if (size.width !== width || size.height !== height) throw new Error(`Drew ${size.width}x${size.height} instead of ${width}x${height}`);
  return image;
}

function ico(images) {
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, index) => {
    const entry = 6 + index * 16;
    header[entry] = header[entry + 1] = size === 256 ? 0 : size;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images.map(image => image.png)]);
}

/** A 24-bit bitmap, the only picture format the installer can show. */
function bmp(image) {
  const { width, height } = image.getSize(), bgra = image.toBitmap(), row = Math.ceil(width * 3 / 4) * 4;
  const file = Buffer.alloc(54 + row * height);
  file.write('BM');
  [[2, file.length], [10, 54], [14, 40], [18, width], [22, height], [34, row * height]].forEach(([place, value]) => file.writeUInt32LE(value, place));
  file.writeUInt16LE(1, 26);
  file.writeUInt16LE(24, 28);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    bgra.copy(file, 54 + (height - 1 - y) * row + x * 3, (y * width + x) * 4, (y * width + x) * 4 + 3);
  }
  return file;
}

/** The B on a tile with two cut corners. In the smallest sizes the B fills more of it. */
const tile = (mark, size) => {
  const cut = Math.round(size * 0.2), room = size <= 32 ? 0.96 : 0.84;
  return `<div style="width:${size}px;height:${size}px;display:grid;place-items:center;background:linear-gradient(155deg,#2338b8,#0a1248 62%,#2a1a7c);clip-path:polygon(0 0,calc(100% - ${cut}px) 0,100% ${cut}px,100% 100%,${cut}px 100%,0 calc(100% - ${cut}px))"><div style="width:${size * room * 0.845}px;height:${size * room}px">${mark}</div></div>`;
};

app.whenReady().then(async () => {
  const { markSvg, wordmarkSvg } = loadOutlines();
  fill(at('src/main/splash.html'), '<!--brand-->', '<!--/brand-->', wordmarkSvg('name'));
  const toast = at('src/main/readyToastPage.ts');
  fs.writeFileSync(toast, fs.readFileSync(toast, 'utf8').replace(/const MARK = `[^`]*`;/, () => `const MARK = \`${markSvg('mark')}\`;`));

  const icons = [];
  for (const size of [16, 24, 32, 48, 64, 128, 256]) icons.push({ size, png: (await draw(tile(markSvg('i'), size), size, size)).toPNG() });
  const large = icons.at(-1).png;
  for (const file of ['resources/icon.png', 'build/icon.png', 'src/renderer/public/icon.png']) fs.writeFileSync(at(file), large);
  for (const file of ['resources/icon.ico', 'build/icon.ico']) fs.writeFileSync(at(file), ico(icons));
  fs.writeFileSync(at('src/renderer/src/assets/logo.svg'), markSvg('logo').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace(' aria-hidden="true"', '') + '\n');

  // The side and the top of the installer's pages.
  const sky = 'background:radial-gradient(circle at 50% 32%,#23389f,#0a1248 46%,#050a28 78%)';
  fs.writeFileSync(at('build/installerSidebar.bmp'), bmp(await draw(
    `<div style="width:164px;height:314px;${sky};position:relative"><div style="position:absolute;left:39px;top:50px;width:86px;height:102px">${markSvg('s')}</div><div style="position:absolute;left:12px;top:196px;width:140px">${wordmarkSvg('w')}</div></div>`, 164, 314)));
  fs.writeFileSync(at('build/installerHeader.bmp'), bmp(await draw(
    `<div style="width:150px;height:57px;background:#050a28;display:grid;place-items:center"><div style="width:130px">${wordmarkSvg('h')}</div></div>`, 150, 57)));
  app.quit();
}).then(() => {
  // The update window is a picture of the startup window that was just filled in.
  execFileSync(process.execPath, [...process.argv.slice(1).filter(arg => arg.startsWith('--')), at('build/generate-update-artwork.cjs')], { cwd: ROOT, stdio: 'inherit' });
}).catch(error => { console.error(error); app.exit(1); });
