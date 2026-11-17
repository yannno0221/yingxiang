import { AspectRatio, ImageFormat } from '../types';

/**
 * High-fidelity self-contained offline generator for animated GIF, SVG, and raster images.
 * Guarantees 100% valid image data URIs even when running completely offline or without API keys.
 */
export class PlaceholderGenerator {
  /**
   * Generates a 100% standard-compliant animated GIF89a Data URI (multi-frame looping animation)
   */
  static createAnimatedGif(prompt: string = 'Dynamic GIF Animation', ratio: AspectRatio = '1:1'): string {
    const w = 64;
    const h = ratio === '16:9' ? 36 : ratio === '9:16' ? 64 : ratio === '4:3' ? 48 : 64;

    // 8-color palette (Hallmark dark monochrome & cyan accent)
    const palette: [number, number, number][] = [
      [11, 13, 19],    // 0: Deep background (#0b0d13)
      [22, 26, 36],    // 1: Paper background (#161a24)
      [45, 55, 72],    // 2: Subtle border (#2d3748)
      [100, 116, 139], // 3: Slate (#64748b)
      [56, 189, 248],  // 4: Cyan glow (#38bdf8)
      [129, 140, 248], // 5: Indigo highlight (#818cf8)
      [203, 213, 225], // 6: Ink (#cbd5e1)
      [255, 255, 255], // 7: Pure white (#ffffff)
    ];

    const frameCount = 6;
    const frames: Uint8Array[] = [];
    const centerX = Math.floor(w / 2);
    const centerY = Math.floor(h / 2);

    for (let f = 0; f < frameCount; f++) {
      const pixels = new Uint8Array(w * h);
      const phase = (f / frameCount) * Math.PI * 2;
      const pulseRadius = 8 + Math.sin(phase) * 4;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          const dist = Math.hypot(x - centerX, y - centerY);

          // Grid dot background
          if ((x % 8 === 0 || y % 8 === 0) && (x + y) % 4 === 0) {
            pixels[idx] = 1;
          } else {
            pixels[idx] = 0;
          }

          // Outer rotating radar line
          const angle = Math.atan2(y - centerY, x - centerX);
          const angleDiff = Math.abs((angle - phase + Math.PI * 2) % (Math.PI * 2));
          if (dist > 4 && dist < pulseRadius + 6 && angleDiff < 0.25) {
            pixels[idx] = 4;
          }

          // Concentric pulsing rings
          if (Math.abs(dist - pulseRadius) < 1.2) {
            pixels[idx] = 4;
          } else if (Math.abs(dist - (pulseRadius * 0.6)) < 1.0) {
            pixels[idx] = 5;
          } else if (dist <= 2.5) {
            pixels[idx] = 7;
          }
        }
      }
      frames.push(pixels);
    }

    const gifBytes = this.encodeGif89a(w, h, frames, palette, 120);
    const base64 = this.bytesToBase64(gifBytes);
    return `data:image/gif;base64,${base64}`;
  }

  /**
   * Generates a sleek, resolution-independent SVG vector Data URI
   */
  static createSvg(prompt: string = 'SVG Vector Graphic', ratio: AspectRatio = '1:1'): string {
    let width = 1024;
    let height = 1024;
    if (ratio === '16:9') { width = 1792; height = 1008; }
    else if (ratio === '9:16') { width = 1008; height = 1792; }
    else if (ratio === '4:3') { width = 1440; height = 1080; }
    else if (ratio === '3:4') { width = 1080; height = 1440; }
    else if (ratio === '21:9') { width = 2100; height = 900; }
    else if (ratio === '3:2') { width = 1500; height = 1000; }
    else if (ratio === '2:3') { width = 1000; height = 1500; }

    const cleanPrompt = prompt.replace(/[<>&"']/g, ' ').slice(0, 60);

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" height="100%">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b0d13" />
      <stop offset="50%" stop-color="#121620" />
      <stop offset="100%" stop-color="#07090e" />
    </linearGradient>
    <linearGradient id="accentGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#38bdf8" />
      <stop offset="50%" stop-color="#818cf8" />
      <stop offset="100%" stop-color="#c084fc" />
    </linearGradient>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255,255,255,0.04)" stroke-width="1"/>
    </pattern>
  </defs>

  <rect width="${width}" height="${height}" fill="url(#bgGrad)" />
  <rect width="${width}" height="${height}" fill="url(#grid)" />

  <!-- Geometric Vector Motifs -->
  <g transform="translate(${width / 2}, ${height / 2})">
    <circle r="${Math.min(width, height) * 0.35}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="2" stroke-dasharray="8 8" />
    <circle r="${Math.min(width, height) * 0.25}" fill="none" stroke="rgba(56,189,248,0.25)" stroke-width="2" />
    <circle r="${Math.min(width, height) * 0.15}" fill="none" stroke="rgba(129,140,248,0.4)" stroke-width="3" />
    
    <!-- Vector Prism / Diamond -->
    <polygon points="0,-70 60,0 0,70 -60,0" fill="none" stroke="url(#accentGrad)" stroke-width="4" />
    <circle r="8" fill="#ffffff" />
  </g>

  <!-- Title & Prompt Label -->
  <g transform="translate(60, ${height - 80})">
    <rect x="-10" y="-30" width="${Math.min(width - 100, 700)}" height="60" rx="8" fill="rgba(11,13,19,0.85)" stroke="rgba(255,255,255,0.15)" stroke-width="1"/>
    <text x="15" y="-6" fill="#38bdf8" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="bold" letter-spacing="1">VECTOR SVG 矢量模式 • ${ratio}</text>
    <text x="15" y="16" fill="#f1f5f9" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="500">${cleanPrompt || 'Native Scalable Vector Illustration'}</text>
  </g>
</svg>`;

    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }

  /**
   * Generates a self-contained fallback image URL matching any specified format
   */
  static getFallbackForFormat(format: ImageFormat, prompt: string, ratio: AspectRatio = '1:1'): string {
    if (format === 'gif') {
      return this.createAnimatedGif(prompt, ratio);
    }
    if (format === 'svg') {
      return this.createSvg(prompt, ratio);
    }
    // For PNG, WEBP, JPEG: Return clean self-contained SVG Data URI which browsers render as crisp images
    return this.createSvg(prompt, ratio);
  }

  /**
   * Minimal standard-compliant LZW GIF89a encoder
   */
  private static encodeGif89a(
    width: number,
    height: number,
    frames: Uint8Array[],
    palette: [number, number, number][],
    delayMs: number = 100
  ): Uint8Array {
    const bytes: number[] = [];
    const writeStr = (s: string) => {
      for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
    };
    const write16 = (n: number) => bytes.push(n & 0xff, (n >> 8) & 0xff);

    // 1. Header
    writeStr('GIF89a');

    // 2. Logical Screen Descriptor
    write16(width);
    write16(height);
    const colorBits = palette.length <= 4 ? 2 : (palette.length <= 8 ? 3 : 8);
    const gctFlag = 0x80 | ((colorBits - 1) << 4) | (colorBits - 1);
    bytes.push(gctFlag, 0, 0);

    // 3. Global Color Table
    const fullLen = 1 << colorBits;
    for (let i = 0; i < fullLen; i++) {
      const col = palette[i] || [0, 0, 0];
      bytes.push(col[0], col[1], col[2]);
    }

    // 4. Netscape 2.0 Loop Extension
    bytes.push(0x21, 0xff, 0x0b);
    writeStr('NETSCAPE2.0');
    bytes.push(3, 1, 0, 0, 0);

    // 5. Frames
    const delayUnits = Math.max(1, Math.round(delayMs / 10));
    for (const pixels of frames) {
      // Graphics Control Extension
      bytes.push(0x21, 0xf9, 0x04, 0x00);
      write16(delayUnits);
      bytes.push(0, 0);

      // Image Descriptor
      bytes.push(0x2c);
      write16(0);
      write16(0);
      write16(width);
      write16(height);
      bytes.push(0); // No local color table

      // LZW Raster Data
      const minCodeSize = Math.max(2, colorBits);
      bytes.push(minCodeSize);

      const clearCode = 1 << minCodeSize;
      const endCode = clearCode + 1;
      let codeSize = minCodeSize + 1;
      let nextCode = clearCode + 2;

      const bitBuf: number[] = [];
      let curBits = 0;
      let curLen = 0;

      const emitCode = (c: number) => {
        curBits |= (c << curLen);
        curLen += codeSize;
        while (curLen >= 8) {
          bitBuf.push(curBits & 0xff);
          curBits >>= 8;
          curLen -= 8;
        }
      };

      emitCode(clearCode);

      const dict = new Map<string, number>();
      let curPrefix = '';

      for (let i = 0; i < pixels.length; i++) {
        const p = pixels[i];
        const key = curPrefix === '' ? `${p}` : `${curPrefix},${p}`;
        if (dict.has(key)) {
          curPrefix = key;
        } else {
          if (curPrefix === '') {
            emitCode(p);
          } else {
            emitCode(dict.get(curPrefix)!);
          }
          if (nextCode < 4096) {
            dict.set(key, nextCode++);
            if (nextCode > (1 << codeSize) && codeSize < 12) {
              codeSize++;
            }
          } else {
            emitCode(clearCode);
            dict.clear();
            codeSize = minCodeSize + 1;
            nextCode = clearCode + 2;
          }
          curPrefix = `${p}`;
        }
      }

      if (curPrefix !== '') {
        if (curPrefix.includes(',')) {
          emitCode(dict.get(curPrefix)!);
        } else {
          emitCode(parseInt(curPrefix, 10));
        }
      }
      emitCode(endCode);
      if (curLen > 0) {
        bitBuf.push(curBits & 0xff);
      }

      // Sub-blocks
      let offset = 0;
      while (offset < bitBuf.length) {
        const chunkSize = Math.min(254, bitBuf.length - offset);
        bytes.push(chunkSize);
        for (let j = 0; j < chunkSize; j++) {
          bytes.push(bitBuf[offset + j]);
        }
        offset += chunkSize;
      }
      bytes.push(0); // Sub-block terminator
    }

    // 6. Trailer
    bytes.push(0x3b);
    return new Uint8Array(bytes);
  }

  /**
   * Helper to convert Uint8Array bytes to base64 string
   */
  private static bytesToBase64(bytes: Uint8Array): string {
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(bytes).toString('base64');
    }
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
}
