/**
 * Image Processing Pipeline for Local In-Browser & Desktop Execution
 * Supports background transparent cutout, color distance feathering, and format conversion.
 */

export interface CutoutOptions {
  tolerance?: number; // 0 to 100
  featherRadius?: number;
  mode?: 'auto-detect-corners' | 'white-removal' | 'dark-removal';
}

import { isWebImageAssetRef, WebImageAssetService } from './webImageAssets';
import { outpaintGeometry } from './outpaint';

interface PreparedOutpaint {
  source: HTMLImageElement;
  geometry: ReturnType<typeof outpaintGeometry>;
  renderWidth: number;
  renderHeight: number;
  sourceImageUrl: string;
  maskDataUrl: string;
}

export class ImageProcessor {
  /**
   * Intelligently removes background color and generates transparent PNG
   */
  static async removeBackground(imageUrl: string, options: CutoutOptions = {}): Promise<string> {
    const { tolerance = 35, mode = 'auto-detect-corners' } = options;

    return new Promise((resolve, reject) => {
      void this.loadImage(imageUrl).then((img) => {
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
      }).catch(reject);
    });
  }

  /**
   * Copy image to system clipboard
   */
  static async copyImageToClipboard(imageUrl: string): Promise<boolean> {
    let temporaryUrl: string | null = null;
    try {
      if (isWebImageAssetRef(imageUrl)) temporaryUrl = await WebImageAssetService.createObjectUrl(imageUrl, 'original');
      const resolvedUrl = temporaryUrl || imageUrl;
      const response = await fetch(resolvedUrl);
      const blob = await response.blob();
      
      // Convert to png blob if not already
      let pngBlob = blob;
      if (blob.type !== 'image/png') {
        const img = await this.loadImage(resolvedUrl);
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
    } finally {
      if (temporaryUrl) URL.revokeObjectURL(temporaryUrl);
    }
  }

  /**
   * Helper to load Image element
   */
  static async loadImage(url: string): Promise<HTMLImageElement> {
    const temporaryUrl = isWebImageAssetRef(url)
      ? await WebImageAssetService.createObjectUrl(url, 'original')
      : null;
    const resolvedUrl = temporaryUrl || url;
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (temporaryUrl) URL.revokeObjectURL(temporaryUrl);
        resolve(img);
      };
      img.onerror = (error) => {
        if (temporaryUrl) URL.revokeObjectURL(temporaryUrl);
        reject(error);
      };
      img.src = resolvedUrl;
    });
  }

  static async prepareOutpaint(
    sourceUrl: string,
    options: Parameters<typeof outpaintGeometry>[2],
    alignment = 1,
    signal?: AbortSignal,
  ): Promise<PreparedOutpaint> {
    const source = await this.loadImage(sourceUrl);
    signal?.throwIfAborted();
    const geometry = outpaintGeometry(source.naturalWidth, source.naturalHeight, options);
    const { width, height, left, top } = geometry;

    // The local VAE works on blocks of 8 pixels. Trim that extra padding on export.
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width / alignment) * alignment;
    canvas.height = Math.ceil(height / alignment) * alignment;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('无法创建扩图画布。');

    context.drawImage(source, left, top);
    const sourceImageUrl = canvas.toDataURL('image/png');

    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#000';
    context.fillRect(left, top, source.naturalWidth, source.naturalHeight);

    return {
      source, geometry, renderWidth: canvas.width, renderHeight: canvas.height,
      sourceImageUrl,
      maskDataUrl: canvas.toDataURL('image/png'),
    };
  }

  static async finishOutpaint(resultUrl: string, prepared: PreparedOutpaint, signal?: AbortSignal): Promise<string> {
    const generated = await this.loadImage(resultUrl);
    signal?.throwIfAborted();
    const { width, height, left, top, sourceWidth, sourceHeight } = prepared.geometry;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('无法合成扩图结果。');
    context.drawImage(generated, 0, 0, prepared.renderWidth, prepared.renderHeight);
    context.clearRect(left, top, sourceWidth, sourceHeight);
    context.drawImage(prepared.source, left, top);
    return canvas.toDataURL('image/png');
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
   * Download image locally, preserving genuine format (GIF, SVG, WEBP, JPG, PNG)
   */
  static async download(url: string, filename: string = 'ai-generation.png') {
    let resolvedUrl = url;
    let temporaryUrl: string | null = null;
    if (isWebImageAssetRef(url)) {
      temporaryUrl = await WebImageAssetService.createObjectUrl(url, 'original');
      if (!temporaryUrl) throw new Error('找不到图片原图');
      resolvedUrl = temporaryUrl;
    }
    let finalFilename = filename;
    let detectedExt: string | null = null;
    if (resolvedUrl.startsWith('data:image/gif') || /\.gif(\?.*)?$/i.test(resolvedUrl)) detectedExt = 'gif';
    else if (resolvedUrl.startsWith('data:image/svg') || /\.svg(\?.*)?$/i.test(resolvedUrl)) detectedExt = 'svg';
    else if (resolvedUrl.startsWith('data:image/webp') || /\.webp(\?.*)?$/i.test(resolvedUrl)) detectedExt = 'webp';
    else if (resolvedUrl.startsWith('data:image/jpeg') || /\.(jpg|jpeg)(\?.*)?$/i.test(resolvedUrl)) detectedExt = 'jpg';

    if (detectedExt) {
      if (/\.(png|jpe?g|webp|svg|gif)$/i.test(finalFilename)) {
        finalFilename = finalFilename.replace(/\.(png|jpe?g|webp|svg|gif)$/i, `.${detectedExt}`);
      } else {
        finalFilename = `${finalFilename}.${detectedExt}`;
      }
    }

    const link = document.createElement('a');
    link.href = resolvedUrl;
    link.download = finalFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (temporaryUrl) window.setTimeout(() => URL.revokeObjectURL(temporaryUrl!), 1000);
  }

  /**
   * Render and export the canvas topology into a high-resolution poster image
   */
  static async exportCanvasAsImage(
    nodes: any[],
    edges: any[],
    options: {
      scale?: number;
      backgroundMode?: 'dark' | 'transparent' | 'light';
      projectName?: string;
    } = {}
  ): Promise<{ dataUrl: string; width: number; height: number; filename: string }> {
    const { scale = 1, backgroundMode = 'dark', projectName = 'AI-Canvas-Workbench' } = options;
    if (nodes.length === 0) {
      throw new Error('画布中没有可供导出的节点');
    }

    // Calculate bounding box of all nodes
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    nodes.forEach((n) => {
      const w = (n.data?.width as number) || (n.style?.width as number) || 420;
      const h = (n.data?.height as number) || (n.style?.height as number) || 480;
      const x = n.position.x;
      const y = n.position.y;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + w);
      maxY = Math.max(maxY, y + h);
    });

    const padding = 100;
    const canvasWidth = Math.round((maxX - minX + padding * 2) * scale);
    const canvasHeight = Math.round((maxY - minY + padding * 2 + 60) * scale); // 60px for footer watermark

    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Cannot get 2D canvas context');

    ctx.scale(scale, scale);

    // 1. Draw Background
    if (backgroundMode === 'dark') {
      ctx.fillStyle = '#0a0c10';
      ctx.fillRect(0, 0, canvasWidth / scale, canvasHeight / scale);

      // Subtle dot pattern
      ctx.fillStyle = '#1e293b';
      for (let x = 0; x < canvasWidth / scale; x += 32) {
        for (let y = 0; y < canvasHeight / scale; y += 32) {
          ctx.beginPath();
          ctx.arc(x, y, 1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (backgroundMode === 'light') {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, canvasWidth / scale, canvasHeight / scale);
    }

    const offsetX = padding - minX;
    const offsetY = padding - minY;

    // Helper to draw rounded rectangle
    const drawRoundedRect = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    };

    // 2. Draw Edges
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    edges.forEach((edge) => {
      const source = nodeMap.get(edge.source);
      const target = nodeMap.get(edge.target);
      if (!source || !target) return;

      const sw = (source.data?.width as number) || 420;
      const sh = (source.data?.height as number) || 480;
      const th = (target.data?.height as number) || 480;

      const startX = source.position.x + sw + offsetX;
      const startY = source.position.y + sh / 2 + offsetY;
      const endX = target.position.x + offsetX;
      const endY = target.position.y + th / 2 + offsetY;

      ctx.save();
      ctx.strokeStyle = '#6366f1';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      const midX = (startX + endX) / 2;
      ctx.bezierCurveTo(midX, startY, midX, endY, endX, endY);
      ctx.stroke();

      // If edge has a label, draw label pill
      if (edge.label) {
        ctx.font = '11px sans-serif';
        const labelText = String(edge.label);
        const textWidth = ctx.measureText(labelText).width;
        const lx = (startX + endX) / 2 - textWidth / 2 - 8;
        const ly = (startY + endY) / 2 - 10;

        ctx.fillStyle = '#1e1b4b';
        drawRoundedRect(lx, ly, textWidth + 16, 20, 6);
        ctx.fill();
        ctx.strokeStyle = '#4338ca';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#c7d2fe';
        ctx.fillText(labelText, lx + 8, ly + 14);
      }
      ctx.restore();
    });

    // 3. Draw Nodes (Frames first, then Notes, then Images)
    const sortedNodes = [...nodes].sort((a, b) => {
      if (a.type === 'groupFrameNode') return -1;
      if (b.type === 'groupFrameNode') return 1;
      return 0;
    });

    for (const n of sortedNodes) {
      const nx = n.position.x + offsetX;
      const ny = n.position.y + offsetY;
      const nw = (n.data?.width as number) || (n.style?.width as number) || 420;
      const nh = (n.data?.height as number) || (n.style?.height as number) || 480;

      ctx.save();
      if (n.type === 'groupFrameNode') {
        // Frame container
        ctx.fillStyle = 'rgba(30, 27, 75, 0.4)';
        drawRoundedRect(nx, ny, nw, nh, 20);
        ctx.fill();
        ctx.strokeStyle = '#8b5cf6';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.stroke();

        // Frame header pill
        ctx.fillStyle = '#6b21a8';
        drawRoundedRect(nx + 16, ny + 12, Math.min(nw - 32, 260), 26, 8);
        ctx.fill();
        ctx.fillStyle = '#f3e8ff';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(String(n.data?.title || '画框容器'), nx + 26, ny + 29);
      } else if (n.type === 'stickyNoteNode') {
        // Sticky Note
        ctx.fillStyle = 'rgba(120, 53, 15, 0.85)';
        drawRoundedRect(nx, ny, nw, nh, 16);
        ctx.fill();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#fef3c7';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(String(n.data?.title || '灵感便签'), nx + 14, ny + 26);

        ctx.font = '11px sans-serif';
        ctx.fillStyle = '#fde68a';
        const contentText = String(n.data?.content || '');
        const lines = contentText.split('\n').slice(0, 8);
        lines.forEach((line, i) => {
          ctx.fillText(line, nx + 14, ny + 50 + i * 18);
        });
      } else {
        // Image Node
        ctx.fillStyle = '#0f172a';
        drawRoundedRect(nx, ny, nw, nh, 16);
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Node title
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(String(n.data?.title || '生图框'), nx + 16, ny + 24);

        // Aspect ratio label
        const ratioText = String(n.data?.params?.aspectRatio || '1:1');
        ctx.font = '10px monospace';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(ratioText, nx + nw - 45, ny + 24);

        // Load image if available
        const imgUrl = n.data?.resultImageUrl || n.data?.params?.sourceImageUrl;
        if (imgUrl) {
          try {
            const img = await Promise.race([
              this.loadImage(imgUrl),
              new Promise<null>((resolve) => setTimeout(() => resolve(null), 800)),
            ]);
            if (img) {
              ctx.save();
              drawRoundedRect(nx + 14, ny + 38, nw - 28, nh - 110, 12);
              ctx.clip();
              ctx.drawImage(img, nx + 14, ny + 38, nw - 28, nh - 110);
              ctx.restore();
            }
          } catch {
            // Continue if image load fails
          }
        }

        // Draw prompt snippet
        const prompt = String(n.data?.params?.prompt || '');
        if (prompt) {
          ctx.fillStyle = '#94a3b8';
          ctx.font = '11px sans-serif';
          const truncated = prompt.length > 50 ? prompt.slice(0, 47) + '...' : prompt;
          ctx.fillText(truncated, nx + 16, ny + nh - 20);
        }
      }
      ctx.restore();
    }

    // 4. Draw Footer Watermark
    ctx.save();
    const footerY = canvasHeight / scale - 24;
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.fillText(
      `🎨 ${projectName} · ${nodes.length} 个创意节点 · 导出时间: ${new Date().toLocaleDateString()}`,
      padding,
      footerY
    );
    ctx.fillText('应象', canvasWidth / scale - padding - 180, footerY);
    ctx.restore();

    const dataUrl = canvas.toDataURL('image/png');
    const filename = `${projectName.toLowerCase().replace(/\s+/g, '-')}-poster-${Date.now()}.png`;

    return {
      dataUrl,
      width: canvasWidth,
      height: canvasHeight,
      filename,
    };
  }
}
