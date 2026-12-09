import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const OUTER_PATH =
  'M87.94,281.81C134.4,124.94,303.72,37.32,459.9,92.78c141.34,50.2,220.56,203.18,180.3,347.66-26.4,94.76-97.38,164.86-183.65,194.57-6.44,2.22-10,9.1-8.06,15.63l14.39,48.57c2.05,6.94,9.47,10.79,16.33,8.47,110.38-37.29,201.25-126.83,234.6-248,51.7-187.87-55.97-385.01-241.96-443.1C278.19-43.89,72.42,66.35,15,260.21c-55.65,187.87,48.31,385.75,232.58,447.63,6.85,2.3,14.26-1.55,16.31-8.48l14.38-48.54c1.94-6.54-1.63-13.43-8.09-15.64-144.68-49.54-226.09-205.39-182.26-353.37Z';
const INNER_PATH =
  'M250.17,382.01c19.29,65.12,90.09,101.22,154.81,77.02,53.91-20.15,85.74-77.53,74.23-133.92-8.34-40.85-36.32-71.77-71.47-86.04-6.05-2.46-9.23-9.12-7.37-15.38l14.41-48.64c2.12-7.16,9.89-10.88,16.88-8.25,55.48,20.91,100.83,66.79,118.43,128.18,29.54,103.04-31.55,211.99-134.85,240.62-101.66,28.18-207.92-30.43-238-131.99-29.09-98.21,23.44-201.54,117.92-236.94,6.99-2.62,14.74,1.1,16.86,8.26l14.42,48.67c1.84,6.22-1.24,12.92-7.25,15.34-55.76,22.47-86.42,84.28-69.01,143.07Z';
const DOT = { cx: 363.37, cy: 683.62, r: 42.96 };

function parsePathToPolygon(d, curveSteps = 48) {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)/g) || [];
  const pts = [];
  let i = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;

  const isNum = (tok) => tok !== undefined && !/^[a-zA-Z]$/.test(tok);

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) {
      cmd = tokens[i++];
      if (cmd === 'Z' || cmd === 'z') {
        cx = sx;
        cy = sy;
        continue;
      }
    }

    if (cmd === 'M' || cmd === 'm') {
      const nx = parseFloat(tokens[i++]) + (cmd === 'm' ? cx : 0);
      const ny = parseFloat(tokens[i++]) + (cmd === 'm' ? cy : 0);
      cx = sx = nx;
      cy = sy = ny;
      pts.push([cx, cy]);
      cmd = cmd === 'm' ? 'l' : 'L';
    } else if (cmd === 'L' || cmd === 'l') {
      while (isNum(tokens[i])) {
        const nx = parseFloat(tokens[i++]) + (cmd === 'l' ? cx : 0);
        const ny = parseFloat(tokens[i++]) + (cmd === 'l' ? cy : 0);
        cx = nx;
        cy = ny;
        pts.push([cx, cy]);
      }
    } else if (cmd === 'C' || cmd === 'c') {
      while (isNum(tokens[i])) {
        const rel = cmd === 'c';
        const x0 = cx;
        const y0 = cy;
        const x1 = parseFloat(tokens[i++]) + (rel ? x0 : 0);
        const y1 = parseFloat(tokens[i++]) + (rel ? y0 : 0);
        const x2 = parseFloat(tokens[i++]) + (rel ? x0 : 0);
        const y2 = parseFloat(tokens[i++]) + (rel ? y0 : 0);
        const x3 = parseFloat(tokens[i++]) + (rel ? x0 : 0);
        const y3 = parseFloat(tokens[i++]) + (rel ? y0 : 0);
        for (let step = 1; step <= curveSteps; step++) {
          const t = step / curveSteps;
          const u = 1 - t;
          const px = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
          const py = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
          pts.push([px, py]);
        }
        cx = x3;
        cy = y3;
      }
    }
  }
  return pts;
}

function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

const outerPoly = parsePathToPolygon(OUTER_PATH, 56);
const innerPoly = parsePathToPolygon(INNER_PATH, 56);

let minX = DOT.cx - DOT.r;
let maxX = DOT.cx + DOT.r;
let minY = DOT.cy - DOT.r;
let maxY = DOT.cy + DOT.r;
for (const [px, py] of outerPoly) {
  if (px < minX) minX = px;
  if (px > maxX) maxX = px;
  if (py < minY) minY = py;
  if (py > maxY) maxY = py;
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.writeUInt8(8, 8);
  ihdr.writeUInt8(6, 9);
  ihdr.writeUInt8(0, 10);
  ihdr.writeUInt8(0, 11);
  ihdr.writeUInt8(0, 12);

  const raw = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function encodeBmpDib(size, rgba) {
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(size, 4);
  header.writeInt32LE(size * 2, 8);
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(32, 14);
  header.writeUInt32LE(0, 16);

  const xorPixels = Buffer.alloc(size * size * 4);
  const andRowStride = Math.ceil(size / 32) * 4;
  const andMask = Buffer.alloc(andRowStride * size);

  for (let y = 0; y < size; y++) {
    const bmpY = size - 1 - y;
    for (let x = 0; x < size; x++) {
      const src = (y * size + x) * 4;
      const dst = (bmpY * size + x) * 4;
      const alpha = rgba[src + 3];
      xorPixels[dst] = rgba[src + 2];     // B
      xorPixels[dst + 1] = rgba[src + 1]; // G
      xorPixels[dst + 2] = rgba[src];     // R
      xorPixels[dst + 3] = alpha;         // A
      if (alpha === 0) {
        const byteIdx = bmpY * andRowStride + (x >> 3);
        andMask[byteIdx] |= 0x80 >> (x & 7);
      }
    }
  }
  header.writeUInt32LE(xorPixels.length + andMask.length, 20);
  return Buffer.concat([header, xorPixels, andMask]);
}

function squircleDistance(nx, ny, halfSize, radius) {
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const qx = ax - (halfSize - radius);
  const qy = ay - (halfSize - radius);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
}

function renderIconRgba(size) {
  const supersample = size <= 48 ? 6 : 4;
  const rgba = Buffer.alloc(size * size * 4);
  // Match standard Windows desktop app icon footprint (~95% fill) while preserving
  // clean anti-aliased corner clearance across 16px-256px frames.
  const bgMargin = size * 0.025;
  const halfTile = size * 0.5 - bgMargin;
  const cornerRadius = halfTile * 2 * 0.22;

  const contentWidth = maxX - minX;
  const contentHeight = maxY - minY;
  const contentSpan = Math.max(contentWidth, contentHeight);
  const contentCx = (minX + maxX) * 0.5;
  const contentCy = (minY + maxY) * 0.5;
  const markTargetSpan = halfTile * 2 * 0.65;
  const invScale = contentSpan / markTargetSpan;
  const centerPx = size * 0.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;
      const totalSamples = supersample * supersample;

      for (let sy = 0; sy < supersample; sy++) {
        for (let sx = 0; sx < supersample; sx++) {
          const px = x + (sx + 0.5) / supersample;
          const py = y + (sy + 0.5) / supersample;
          const dist = squircleDistance(px - centerPx, py - centerPx, halfTile, cornerRadius);
          if (dist > 0) continue;

          let cr = 17;
          let cg = 19;
          let cb = 23;
          if (dist > -Math.max(1.0, size * 0.012)) {
            cr = 38;
            cg = 41;
            cb = 48;
          }

          const mx = (px - centerPx) * invScale + contentCx;
          const my = (py - centerPx) * invScale + contentCy;
          const inDot = (mx - DOT.cx) ** 2 + (my - DOT.cy) ** 2 <= DOT.r * DOT.r;
          const inMark =
            inDot ||
            (mx >= minX - 2 &&
              mx <= maxX + 2 &&
              my >= minY - 2 &&
              my <= maxY + 2 &&
              (pointInPolygon(mx, my, outerPoly) || pointInPolygon(mx, my, innerPoly)));

          if (inMark) {
            cr = 244;
            cg = 243;
            cb = 239;
          }

          rSum += cr;
          gSum += cg;
          bSum += cb;
          aSum += 255;
        }
      }

      const idx = (y * size + x) * 4;
      if (aSum === 0) {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
      } else {
        rgba[idx] = Math.round((rSum / aSum) * 255);
        rgba[idx + 1] = Math.round((gSum / aSum) * 255);
        rgba[idx + 2] = Math.round((bSum / aSum) * 255);
        rgba[idx + 3] = Math.round(aSum / totalSamples);
      }
    }
  }
  return rgba;
}

const sizes = [16, 24, 32, 48, 64, 96, 128, 256];
const frameBuffers = sizes.map((size) => {
  const rgba = renderIconRgba(size);
  // Use universal 32-bit BGRA DIB for <= 128px (legacy/Win32 rcedit + Explorer) and PNG for 256px
  return size >= 256 ? encodePng(size, size, rgba) : encodeBmpDib(size, rgba);
});

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);

const entries = [];
let offset = 6 + sizes.length * 16;
for (let idx = 0; idx < sizes.length; idx++) {
  const size = sizes[idx];
  const frame = frameBuffers[idx];
  const entry = Buffer.alloc(16);
  entry.writeUInt8(size >= 256 ? 0 : size, 0);
  entry.writeUInt8(size >= 256 ? 0 : size, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(frame.length, 8);
  entry.writeUInt32LE(offset, 12);
  entries.push(entry);
  offset += frame.length;
}

const ico = Buffer.concat([header, ...entries, ...frameBuffers]);
fs.writeFileSync(path.join(root, 'icon.ico'), ico);
fs.writeFileSync(path.join(root, 'public', 'icon.ico'), ico);
const scratchDir = process.env.ICON_PREVIEW_PATH;
if (scratchDir) {
  fs.mkdirSync(path.dirname(scratchDir), { recursive: true });
  fs.writeFileSync(scratchDir, frameBuffers[frameBuffers.length - 1]);
}
console.log(`Generated icon.ico and public/icon.ico (${ico.length} bytes, frames: ${sizes.join(',')})`);
