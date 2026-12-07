import { describe, expect, it } from 'vitest';
import { outpaintGeometry, outpaintOptions } from '../services/outpaint';

describe('Pixel-based outpainting geometry', () => {
  it('extends only the selected direction by the requested pixels', () => {
    expect(outpaintGeometry(1000, 600, { outpaintDirection: 'right', outpaintPixels: 256, outpaintMultiplier: 1 })).toMatchObject({ width: 1256, height: 600, left: 0, top: 0 });
    expect(outpaintGeometry(1000, 600, { outpaintDirection: 'up', outpaintPixels: 128, outpaintMultiplier: 1 })).toMatchObject({ width: 1000, height: 728, left: 0, top: 128 });
  });

  it('applies a multiplier only to full-canvas expansion and adds the selected pixels around it', () => {
    expect(outpaintGeometry(1000, 500, { outpaintDirection: 'all', outpaintPixels: 100, outpaintMultiplier: 2 }))
      .toMatchObject({ width: 2200, height: 1200, left: 600, top: 350 });
  });

  it('ignores old aspect-ratio values rather than treating them as expansion sizes', () => {
    expect(outpaintOptions({ outpaintDirection: 'all', outpaintPixels: 256, outpaintScale: '16:9' }))
      .toEqual({ direction: 'all', pixels: 256, multiplier: 1 });
  });

  it('rejects invalid pixel and multiplier ranges', () => {
    expect(() => outpaintGeometry(1000, 600, { outpaintDirection: 'right', outpaintPixels: 0 })).toThrow('扩展像素');
    expect(() => outpaintGeometry(1000, 600, { outpaintDirection: 'all', outpaintPixels: 256, outpaintMultiplier: 5 })).toThrow('扩展倍率');
  });
});
describe('Outpainting input validation', () => {
  it('rejects unknown directions and invalid source dimensions', () => {
    expect(() => outpaintGeometry(800, 600, { outpaintDirection: '16:9' as any, outpaintPixels: 256 })).toThrow('扩图方向');
    expect(() => outpaintGeometry(0, 600, { outpaintDirection: 'right', outpaintPixels: 256 })).toThrow('原图尺寸');
  });
});
