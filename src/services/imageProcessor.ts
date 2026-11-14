/**
 * Image Processing Pipeline for Local In-Browser & Desktop Execution
 * Supports background transparent cutout, color distance feathering, and format conversion.
 */

export interface CutoutOptions {
  tolerance?: number; // 0 to 100
  featherRadius?: number;
  mode?: 'auto-detect-corners' | 'white-removal' | 'dark-removal';
}

export class ImageProcessor {
  /**
   * Intelligently removes background color and generates transparent PNG
   */
  static async removeBackground(imageUrl: string, options: CutoutOptions = {}): Promise<string> {
    const { tolerance = 35, mode = 'auto-detect-corners' } = options;

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width;
          canvas.height = img.naturalHeight || img.height;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) {
            reject(new Error('Cannot get 2D canvas context'));
            return;
          }

          ctx.drawImage(img, 0, 0);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const data = imgData.data;
          const width = canvas.width;
          const height = canvas.height;

          // Determine key background colors to remove
          let bgColors: { r: number; g: number; b: number }[] = [];

          if (mode === 'white-removal') {
            bgColors.push({ r: 255, g: 255, b: 255 });
          } else if (mode === 'dark-removal') {
            bgColors.push({ r: 10, g: 10, b: 12 });
          } else {
            // Auto detect from corners
            const samplePixel = (x: number, y: number) => {
              const idx = (y * width + x) * 4;
              return { r: data[idx], g: data[idx + 1], b: data[idx + 2] };
            };
            bgColors = [
              samplePixel(2, 2),
              samplePixel(width - 3, 2),
              samplePixel(2, height - 3),
              samplePixel(width - 3, height - 3),
            ];
          }

          const tolSq = (tolerance * 2.55) ** 2;
          const featherRange = 25 * 2.55;

          // Iterate through pixels and compute color distance
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];

            let minDistanceSq = Infinity;
            for (const bg of bgColors) {
              const dr = r - bg.r;
              const dg = g - bg.g;
              const db = b - bg.b;
              const distSq = dr * dr + dg * dg + db * db;
              if (distSq < minDistanceSq) {
                minDistanceSq = distSq;
              }
            }

            const dist = Math.sqrt(minDistanceSq);
            const tol = tolerance * 2.55;

            if (dist < tol) {
              // Smooth feathering on edges
              if (dist > tol - featherRange) {
                const alphaFactor = (dist - (tol - featherRange)) / featherRange;
                data[i + 3] = Math.round(data[i + 3] * alphaFactor);
              } else {
                data[i + 3] = 0; // fully transparent
              }
            }
          }

          ctx.putImageData(imgData, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = (e) => reject(new Error('Failed to load image for processing: ' + e));
      img.src = imageUrl;
    });
  }

  /**
   * Copy image to system clipboard
   */
  static async copyImageToClipboard(imageUrl: string): Promise<boolean> {
    try {
      const response = await fetch(imageUrl);
      const blob = await response.blob();
      
      // Convert to png blob if not already
      let pngBlob = blob;
      if (blob.type !== 'image/png') {
        const img = await this.loadImage(imageUrl);
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0);
        pngBlob = await new Promise((res) => canvas.toBlob((b) => res(b!), 'image/png'));
      }

      await navigator.clipboard.write([
        new ClipboardItem({
          'image/png': pngBlob
        })
      ]);
      return true;
    } catch (e) {
      console.warn('Clipboard write failed, falling back:', e);
      return false;
    }
  }

  /**
   * Helper to load Image element
   */
  static loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }

  /**
   * Generates outpainted canvas with directional padding
   */
  static async createOutpaintCanvas(
    imageUrl: string,
    direction: 'left' | 'right' | 'top' | 'bottom' | 'all' = 'right'
  ): Promise<{ dataUrl: string; width: number; height: number }> {
    const img = await this.loadImage(imageUrl);
    const origW = img.naturalWidth || img.width || 800;
    const origH = img.naturalHeight || img.height || 800;

    let targetW = origW;
    let targetH = origH;
    let drawX = 0;
    let drawY = 0;

    if (direction === 'right') {
      targetW = Math.round(origW * 1.6);
      drawX = 0;
      drawY = 0;
    } else if (direction === 'left') {
      targetW = Math.round(origW * 1.6);
      drawX = targetW - origW;
      drawY = 0;
    } else if (direction === 'bottom') {
      targetH = Math.round(origH * 1.6);
      drawX = 0;
      drawY = 0;
    } else if (direction === 'top') {
      targetH = Math.round(origH * 1.6);
      drawX = 0;
      drawY = targetH - origH;
    } else {
      // all directions
      targetW = Math.round(origW * 1.5);
      targetH = Math.round(origH * 1.5);
      drawX = Math.round((targetW - origW) / 2);
      drawY = Math.round((targetH - origH) / 2);
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Draw background pattern/fill in expanded space
      ctx.fillStyle = 'rgba(15, 23, 42, 0.4)';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, drawX, drawY, origW, origH);
    }

    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: targetW,
      height: targetH,
    };
  }

  /**
   * Super-resolution upscale (2x / 4x) with edge-sharpening convolution
   */
  static async upscaleImage(
    imageUrl: string,
    scale: 2 | 4 = 2
  ): Promise<{ dataUrl: string; width: number; height: number }> {
    const img = await this.loadImage(imageUrl);
    const origW = img.naturalWidth || img.width || 1024;
    const origH = img.naturalHeight || img.height || 1024;

    const targetW = origW * scale;
    const targetH = origH * scale;

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Canvas 2D context not available for upscaling');
    }

    // High quality bicubic interpolation
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Apply unsharp mask edge enhancement kernel for crisp details
    try {
      const imgData = ctx.getImageData(0, 0, targetW, targetH);
      const data = imgData.data;
      const copy = new Uint8ClampedArray(data);

      // 3x3 Sharpen kernel
      const kernel = [
        0, -0.35, 0,
        -0.35, 2.4, -0.35,
        0, -0.35, 0
      ];

      for (let y = 1; y < targetH - 1; y++) {
        for (let x = 1; x < targetW - 1; x++) {
          let r = 0, g = 0, b = 0;
          let kIdx = 0;
          for (let ky = -1; ky <= 1; ky++) {
            for (let kx = -1; kx <= 1; kx++) {
              const pIdx = ((y + ky) * targetW + (x + kx)) * 4;
              const weight = kernel[kIdx++];
              r += copy[pIdx] * weight;
              g += copy[pIdx + 1] * weight;
              b += copy[pIdx + 2] * weight;
            }
          }
          const outIdx = (y * targetW + x) * 4;
          data[outIdx] = Math.min(255, Math.max(0, r));
          data[outIdx + 1] = Math.min(255, Math.max(0, g));
          data[outIdx + 2] = Math.min(255, Math.max(0, b));
        }
      }
      ctx.putImageData(imgData, 0, 0);
    } catch {
      // Fallback to high quality smooth scaling
    }

    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: targetW,
      height: targetH,
    };
  }

  /**
   * Download image locally
   */
  static download(url: string, filename: string = 'ai-generation.png') {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
