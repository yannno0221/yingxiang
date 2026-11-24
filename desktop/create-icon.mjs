import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const size = 256;
const pixels = Buffer.alloc(size * size * 4);
const insideRoundRect = (x, y, left, top, right, bottom, radius) => {
  const cx = Math.max(left + radius, Math.min(x, right - radius));
  const cy = Math.max(top + radius, Math.min(y, bottom - radius));
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
};
const segmentDistance = (x, y, x1, y1, x2, y2) => {
  const dx = x2 - x1; const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lengthSq)) : 0;
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
};
const nodes = [{ x: 88, y: 91 }, { x: 169, y: 128 }, { x: 96, y: 176 }];
const segments = [[nodes[0], nodes[1]], [nodes[0], nodes[2]], [nodes[2], nodes[1]]];
const samples = 4;

for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    let red = 0, green = 0, blue = 0, alpha = 0;
    for (let sy = 0; sy < samples; sy++) for (let sx = 0; sx < samples; sx++) {
      const px = x + (sx + 0.5) / samples;
      const py = y + (sy + 0.5) / samples;
      if (!insideRoundRect(px, py, 18, 18, 238, 238, 48)) continue;
      let color = [18, 20, 24, 255];
      const borderDistance = Math.min(px - 18, py - 18, 238 - px, 238 - py);
      if (borderDistance < 3.5) color = [244, 246, 248, 255];
      for (const [a, b] of segments) {
        const dx = b.x - a.x, dy = b.y - a.y;
        const length = Math.hypot(dx, dy) || 1;
        const start = { x: a.x + dx / length * 19, y: a.y + dy / length * 19 };
        const end = { x: b.x - dx / length * 19, y: b.y - dy / length * 19 };
        if (segmentDistance(px, py, start.x, start.y, end.x, end.y) <= 4.5) color = [192, 198, 205, 255];
      }
      for (const node of nodes) {
        const distance = Math.hypot(px - node.x, py - node.y);
        if (distance <= 21) color = [248, 249, 250, 255];
        if (distance <= 7) color = [18, 20, 24, 255];
      }
      red += color[0]; green += color[1]; blue += color[2]; alpha += color[3];
    }
    const offset = ((size - 1 - y) * size + x) * 4;
    pixels[offset] = Math.round(blue / (samples * samples));
    pixels[offset + 1] = Math.round(green / (samples * samples));
    pixels[offset + 2] = Math.round(red / (samples * samples));
    pixels[offset + 3] = Math.round(alpha / (samples * samples));
  }
}

const header = Buffer.alloc(40);
header.writeUInt32LE(40, 0);
header.writeInt32LE(size, 4);
header.writeInt32LE(size * 2, 8);
header.writeUInt16LE(1, 12);
header.writeUInt16LE(32, 14);
header.writeUInt32LE(0, 16);
header.writeUInt32LE(pixels.length + size * (size / 8), 20);
const mask = Buffer.alloc(size * (size / 8));
const image = Buffer.concat([header, pixels, mask]);
const directory = Buffer.alloc(22);
directory.writeUInt16LE(0, 0);
directory.writeUInt16LE(1, 2);
directory.writeUInt16LE(1, 4);
directory.writeUInt8(0, 6);
directory.writeUInt8(0, 7);
directory.writeUInt8(0, 8);
directory.writeUInt8(0, 9);
directory.writeUInt16LE(1, 10);
directory.writeUInt16LE(32, 12);
directory.writeUInt32LE(image.length, 14);
directory.writeUInt32LE(directory.length, 18);
fs.writeFileSync(path.join(root, 'icon.ico'), Buffer.concat([directory, image]));
