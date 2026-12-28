import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const sizes = [16, 24, 32, 48, 64, 128, 256];
const supersampling = 4;

function clamp(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function roundedRectDistance(x, y, left, top, right, bottom, radius) {
  const qx = Math.max(left + radius, Math.min(right - radius, x));
  const qy = Math.max(top + radius, Math.min(bottom - radius, y));
  return Math.hypot(x - qx, y - qy) - radius;
}

function insidePolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    if ((a[1] > y) !== (b[1] > y) &&
      x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside;
}

function renderIcon(size) {
  const scale = supersampling;
  const width = size * scale;
  const pixels = new Uint8Array(width * width * 4);
  const inset = size * 0.08;
  const radius = size * 0.22;
  const border = Math.max(1, size * 0.055);
  const cx = size * 0.5;
  const cy = size * 0.5;

  for (let py = 0; py < width; py++) {
    for (let px = 0; px < width; px++) {
      const x = (px + 0.5) / scale;
      const y = (py + 0.5) / scale;
      const distance = roundedRectDistance(x, y, inset, inset, size - inset, size - inset, radius);
      let alpha = 0;
      let r = 13;
      let g = 14;
      let b = 18;

      if (distance <= 0) {
        alpha = 255;
        const edge = Math.abs(distance);
        if (edge < border) {
          const t = edge / border;
          r = 6 + (13 - 6) * t;
          g = 182 + (14 - 182) * t;
          b = 212 + (18 - 212) * t;
        }
      } else if (distance < size * 0.09) {
        const glow = 1 - distance / (size * 0.09);
        alpha = Math.round(glow * 90);
        r = 6;
        g = 182;
        b = 212;
      }

      const emblemLeft = size * 0.25;
      const emblemRight = size * 0.75;
      const emblemTop = size * 0.24;
      const emblemBottom = size * 0.76;
      const bar = Math.max(1.4, size * 0.13);
      const hShape =
        (x >= emblemLeft && x <= emblemLeft + bar && y >= emblemTop && y <= emblemBottom) ||
        (x >= emblemRight - bar && x <= emblemRight && y >= emblemTop && y <= emblemBottom) ||
        (x >= emblemLeft && x <= emblemRight && y >= cy - bar * 0.48 && y <= cy + bar * 0.48);
      const bolt = insidePolygon(x, y, [
        [size * 0.56, size * 0.20],
        [size * 0.40, size * 0.51],
        [size * 0.53, size * 0.51],
        [size * 0.43, size * 0.80],
        [size * 0.70, size * 0.43],
        [size * 0.57, size * 0.43]
      ]);
      const drop = insidePolygon(x, y, [
        [size * 0.68, size * 0.24],
        [size * 0.61, size * 0.36],
        [size * 0.61, size * 0.43],
        [size * 0.68, size * 0.49],
        [size * 0.75, size * 0.43],
        [size * 0.75, size * 0.36]
      ]);

      if (alpha > 0 && (hShape || bolt || drop)) {
        const gradient = Math.max(0, Math.min(1, (x - emblemLeft) / (emblemRight - emblemLeft)));
        r = 6 + (251 - 6) * gradient;
        g = 182 + (191 - 182) * gradient;
        b = 212 + (36 - 212) * gradient;
        alpha = 255;
      }

      const index = (py * width + px) * 4;
      pixels[index] = clamp(r);
      pixels[index + 1] = clamp(g);
      pixels[index + 2] = clamp(b);
      pixels[index + 3] = clamp(alpha);
    }
  }

  const output = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const accum = [0, 0, 0, 0];
      for (let oy = 0; oy < scale; oy++) {
        for (let ox = 0; ox < scale; ox++) {
          const source = ((y * scale + oy) * width + (x * scale + ox)) * 4;
          for (let c = 0; c < 4; c++) accum[c] += pixels[source + c];
        }
      }
      const target = (y * size + x) * 4;
      for (let c = 0; c < 4; c++) output[target + c] = clamp(accum[c] / (scale * scale));
    }
  }
  return output;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(size, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const scanlines = Buffer.alloc((size * 4 + 1) * size);
  const rgbaBuffer = Buffer.from(rgba);
  for (let y = 0; y < size; y++) {
    scanlines[y * (size * 4 + 1)] = 0;
    rgbaBuffer.copy(scanlines, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }

  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(scanlines)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function encodeIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  let offset = 6 + entries.length * 16;
  const directory = entries.map(({ size, png }) => {
    const entry = Buffer.alloc(16);
    entry[0] = size === 256 ? 0 : size;
    entry[1] = size === 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
  });
  return Buffer.concat([header, ...directory, ...entries.map(entry => entry.png)]);
}

function writeFile(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, data);
}

const pngBySize = new Map(sizes.map(size => [size, encodePng(size, renderIcon(size))]));
const iconPng = pngBySize.get(256);
const ico = encodeIco(sizes.map(size => ({ size, png: pngBySize.get(size) })));

writeFile(path.join(root, 'resources', 'icon.png'), iconPng);
writeFile(path.join(root, 'resources', 'icon.ico'), ico);
writeFile(path.join(root, 'src', 'renderer', 'public', 'icon.png'), iconPng);
if (fs.existsSync(path.join(root, 'build'))) {
  writeFile(path.join(root, 'build', 'icon.ico'), ico);
}

console.log(`Generated HypeDrop icons: ${sizes.join(', ')}px`);
