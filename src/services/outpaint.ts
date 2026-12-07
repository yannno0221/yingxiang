import type { ImageGenerationParams } from '../types';

export const DEFAULT_OUTPAINT_PIXELS = 256;
export const OUTPAINT_PIXEL_PRESETS = [128, 256, 512, 1024];
export const MAX_OUTPAINT_PIXELS = 4096;
export const MAX_OUTPAINT_MULTIPLIER = 4;

type OutpaintParams = Pick<ImageGenerationParams, 'outpaintDirection' | 'outpaintPixels' | 'outpaintMultiplier' | 'outpaintScale'>;

export function outpaintOptions(params: OutpaintParams) {
  const legacyMultiplier = params.outpaintScale?.endsWith('x') ? Number.parseFloat(params.outpaintScale) : undefined;
  return {
    direction: params.outpaintDirection ?? 'all',
    pixels: params.outpaintPixels ?? DEFAULT_OUTPAINT_PIXELS,
    multiplier: params.outpaintMultiplier ?? legacyMultiplier ?? 1,
  };
}

export function outpaintGeometry(sourceWidth: number, sourceHeight: number, params: OutpaintParams) {
  const { direction, pixels, multiplier } = outpaintOptions(params);
  if (!['all', 'left', 'right', 'up', 'down'].includes(direction)) throw new Error('扩图方向无效。');
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth < 1 || sourceHeight < 1) throw new Error('原图尺寸无效。');
  if (!Number.isInteger(pixels) || pixels < 1 || pixels > MAX_OUTPAINT_PIXELS) {
    throw new Error(`扩展像素需为 1–${MAX_OUTPAINT_PIXELS} 的整数。`);
  }
  if (direction === 'all' && (!Number.isFinite(multiplier) || multiplier < 1 || multiplier > MAX_OUTPAINT_MULTIPLIER)) {
    throw new Error(`全向扩展倍率需在 1–${MAX_OUTPAINT_MULTIPLIER} 之间。`);
  }

  const horizontal = direction === 'left' || direction === 'right';
  const all = direction === 'all';
  const width = all ? Math.round(sourceWidth * multiplier) + pixels * 2 : sourceWidth + (horizontal ? pixels : 0);
  const height = all ? Math.round(sourceHeight * multiplier) + pixels * 2 : sourceHeight + (horizontal ? 0 : pixels);
  if (width > 8192 || height > 8192 || width * height > 32_000_000) {
    throw new Error('扩展后的画布过大，请减小像素数或倍率。');
  }

  return {
    width,
    height,
    sourceWidth,
    sourceHeight,
    left: all ? Math.floor((width - sourceWidth) / 2) : direction === 'left' ? pixels : 0,
    top: all ? Math.floor((height - sourceHeight) / 2) : direction === 'up' ? pixels : 0,
  };
}
