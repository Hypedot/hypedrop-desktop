const fs = require('fs');
const path = require('path');

function writeBmp(fileName, width, height, palettePixel) {
  const rowBytes = width * 3;
  const rowStride = (rowBytes + 3) & ~3;
  const pixelBytes = rowStride * height;
  const fileSize = 14 + 40 + pixelBytes;
  const buffer = Buffer.alloc(fileSize);

  buffer.writeUInt16LE(0x4d42, 0);
  buffer.writeUInt32LE(fileSize, 2);
  buffer.writeUInt32LE(54, 10);
  buffer.writeUInt32LE(40, 14);
  buffer.writeInt32LE(width, 18);
  buffer.writeInt32LE(height, 22);
  buffer.writeUInt16LE(1, 26);
  buffer.writeUInt16LE(24, 28);
  buffer.writeUInt32LE(0, 30);
  buffer.writeUInt32LE(pixelBytes, 34);
  buffer.writeInt32LE(2835, 38);
  buffer.writeInt32LE(2835, 42);
  buffer.writeUInt32LE(0, 46);
  buffer.writeUInt32LE(0, 50);

  for (let y = 0; y < height; y++) {
    const sourceY = y;
    for (let x = 0; x < width; x++) {
      const [r, g, b] = palettePixel(x, sourceY, width, height);
      const offset = 54 + y * rowStride + x * 3;
      buffer[offset] = b;
      buffer[offset + 1] = g;
      buffer[offset + 2] = r;
    }
  }

  fs.writeFileSync(path.join(__dirname, fileName), buffer);
}

function hex(value) {
  return [
    parseInt(value.slice(1, 3), 16),
    parseInt(value.slice(3, 5), 16),
    parseInt(value.slice(5, 7), 16)
  ];
}

const slate = hex('#0b0f19');
const cyan = hex('#06b6d4');
const emerald = hex('#10b981');

function blend(a, b, amount) {
  return a.map((value, index) => Math.round(value + (b[index] - value) * amount));
}

function backdrop(x, y, width, height) {
  const horizon = y / Math.max(1, height - 1);
  const glow = Math.max(0, 1 - Math.abs(x / width - 0.68) * 3);
  const base = blend(slate, glow > 0 ? cyan : slate, glow * 0.08 * (1 - horizon));
  return base;
}

function accentBar(x, y, width, height) {
  const [r, g, b] = backdrop(x, y, width, height);
  if (x < 7) {
    const amount = y / height;
    return blend([r, g, b], amount > 0.5 ? emerald : cyan, 0.9);
  }
  return [r, g, b];
}

writeBmp('installerSidebar.bmp', 164, 314, accentBar);
writeBmp('installerHeader.bmp', 150, 57, (x, y, width, height) => {
  const [r, g, b] = backdrop(x, y, width, height);
  const emblem = x > 112 && x < 138 && y > 10 && y < 47;
  if (emblem) {
    const ring = ((x - 125) * (x - 125) + (y - 28) * (y - 28));
    if (ring > 110 && ring < 190) return blend([r, g, b], x < 126 ? cyan : emerald, 0.95);
  }
  return [r, g, b];
});
